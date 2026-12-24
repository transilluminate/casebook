/**
 * Loads every case, pathway and supporting file, and checks them.
 * This file is the spec: if a rule is not enforced here, it is not a rule.
 */
import { loadFormulary, nearest, type Formulary } from './formulary.ts';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import {
  TAGS,
  isTagName,
  medicineKey,
  parseMedicineArg,
  parsePairs,
  parseTag,
  parseVisualArg,
  type ArgKind,
} from '../../engine/src/tags.ts';
import {
  collectTags,
  compileInk,
  knotNames,
  lineOfKnot,
  linesOfTag,
  referencedKnots,
  tagContext,
  type CompiledInk,
} from './ink.ts';
import { EXAMPLES, Problems } from './problems.ts';
import {
  asideFrontmatter,
  caseSchema,
  idsSchema,
  pathwaySchema,
  pearlSchema,
  rangesSchema,
  conditionsSchema,
  findingsSchema,
  type FindingsYaml,
  castSchema,
  type CastYaml,
  refsSchema,
  prescriptionSchema,
  orderPadSchema,
  chartPadSchema,
  patientListSchema,
  reportSchema,
  visualSchema,
  type RangesYaml,
  type CaseYaml,
  type PathwayYaml,
} from './schemas.ts';
import type { z } from 'zod';
import { parseYaml, splitFrontmatter } from './yaml.ts';
import { resolveReport } from './reports.ts';
import { resolveVisual } from './visuals.ts';
import { resolvePrescription, type RxProblem } from './prescriptions.ts';
import { resolveList } from './lists.ts';
import { DIFFERENTIAL_TAGS } from './differentials.ts';
import { loadEcgs, loadMedia, type LoadedEcg, type LoadedMedia } from './media.ts';
import { loadMedicines, resolveChartPad, resolveOrderPad, type LearnerMedicine } from './medicines.ts';
import { optionsFor, sameDose, writableDoses } from '../../engine/src/player/prescription.ts';
import { parseOrder } from '../../engine/src/player/dosing.ts';
import { allCodes, parseCompetency } from './competencies.ts';
import { strayMarks } from '../../engine/src/player/markup.ts';
import { practiceStart, stretchStart } from '../../engine/src/player/stretch.ts';
import type { PatientList, Pick, Prescription, Report, Visual } from '../../engine/src/manifest.ts';

export const DRAFT_HEADER = 'UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.';
const REVIEW_WARNING_DAYS = 30;

export interface LoadedCase {
  id: string;
  topic: string;
  /** Repo-relative folder, e.g. content/cases/demo/coffee-machine */
  dir: string;
  isExample: boolean;
  meta: CaseYaml | null;
  inkSource: string;
  ink: CompiledInk;
  review: ReviewState | null;
  /** File name (without .yaml) → the report, resolved, from the case's reports/ folder. */
  reports: Map<string, { file: string; report: Report }>;
  /** File name (without .yaml) → the prescription pad, from the case's prescriptions/ folder. */
  prescriptions: Map<string, { file: string; prescription: Prescription }>;
  /** File name (without .yaml) → the patient list and its "who first?", from the case's sources/ folder. */
  lists: Map<string, { file: string; list: PatientList; pick: Pick | null }>;
}

export interface ReviewState {
  due: string;
  lapsed: boolean;
  dueSoon: boolean;
}

export interface LoadedPathway {
  course: string;
  topic: string;
  file: string;
  isExample: boolean;
  meta: PathwayYaml | null;
}

export interface LoadedAside {
  title: string;
  refs: string[];
  /** Markdown body, without HTML comments: they are notes for authors, and the player would print them as text. */
  body: string;
  /** Opens with the UNREVIEWED draft comment. */
  unreviewed: boolean;
}

export interface Content {
  root: string;
  today: string;
  cases: LoadedCase[];
  asides: Map<string, LoadedAside>;
  pearls: Map<string, z.infer<typeof pearlSchema>>;
  refs: z.infer<typeof refsSchema>;
  ranges: RangesYaml;
  /** Condition id → its name, from content/conditions.yaml. */
  conditions: Record<string, string>;
  /** What each finding is worth, by diagnosis, from content/findings.yaml. */
  findings: FindingsYaml;
  /** The colleagues who recur across cases, from content/cast.yaml. */
  cast: CastYaml;
  /** The medicines learners can search for on a pad; null until `pnpm dmd` has been run. */
  formulary: Formulary | null;
  /** The learner formulary (content/formulary/medicines/), by file name: what order pads draw on. */
  medicines: Map<string, LearnerMedicine>;
  /** Visual building blocks from content/visuals/, by id. */
  visuals: Map<string, { file: string; visual: Visual; subject: string }>;
  /** Images from content/media/, by id. */
  media: Map<string, LoadedMedia>;
  /** ECGs from content/media/ecg/, by id. */
  ecgs: Map<string, LoadedEcg>;
  pathways: LoadedPathway[];
  aliases: { cases: Record<string, string>; pathways: Record<string, string> };
}

export interface CheckOptions {
  /** YYYY-MM-DD. Defaults to today. */
  today?: string;
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function addMonths(iso: string, months: number): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return target.toISOString().slice(0, 10);
}

function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
}

function listDirs(path: string): string[] {
  if (!existsSync(path)) return [];
  return readdirSync(path)
    .filter((name) => !name.startsWith('.') && statSync(join(path, name)).isDirectory())
    .sort();
}

/**
 * Folders for content/visuals/, so thousands stay findable: the BNF's chapters, which prescribers know, plus
 * principles (pharmacokinetics, pharmacodynamics, physiology that crosses chapters) and demo. Ids stay unique across
 * them all, so a case's # visual: never names a folder and moving a file breaks nothing.
 */
export const VISUAL_SUBJECTS = [
  'principles',
  'gastro-intestinal',
  'cardiovascular',
  'respiratory',
  'nervous-system',
  'infection',
  'endocrine',
  'genito-urinary',
  'malignant-disease',
  'blood-and-nutrition',
  'musculoskeletal',
  'eye',
  'ear-nose-oropharynx',
  'skin',
  'vaccines',
  'anaesthesia',
  'poisoning',
  'demo',
] as const;

/**
 * Topics with nothing clinical in them: the coffee machine demo, and the showcase of building blocks. Rules that keep
 * clinical cases honest (sources cited, observations said aloud, pads named as in dm+d) don't apply.
 */
const NON_CLINICAL: ReadonlySet<string> = new Set(['demo', 'showcase']);

function listFiles(path: string, ext: string): string[] {
  if (!existsSync(path)) return [];
  return readdirSync(path)
    .filter((name) => name.endsWith(ext))
    .sort();
}

export function checkContent(root: string, options: CheckOptions = {}): { content: Content; problems: Problems } {
  const today = options.today ?? todayIso();
  const problems = new Problems();
  const read = (file: string) => readFileSync(join(root, file), 'utf8');

  // ── Shared files ───────────────────────────────────────────────────────────
  // References: one file per topic in content/refs/, plus general.yaml for what any topic might cite. Ids are unique
  // across them all, so a reference can move between files without any case changing.
  const refs: z.infer<typeof refsSchema> = {};
  const refFile = new Map<string, string>();
  if (existsSync(join(root, 'content/refs.yaml'))) {
    problems.error({
      code: 'refs-moved',
      file: 'content/refs.yaml',
      message: 'references now live in content/refs/, one file per topic',
      fix: 'move each entry into content/refs/<topic>.yaml (or general.yaml if any topic might cite it), then delete this file',
      example: EXAMPLES.refs,
    });
  }
  for (const name of listFiles(join(root, EXAMPLES.refs), '.yaml')) {
    const file = `${EXAMPLES.refs}${name}`;
    for (const [id, ref] of Object.entries(parseYaml(root, file, refsSchema, problems) ?? {})) {
      if (refFile.has(id)) {
        problems.error({
          code: 'duplicate-ref',
          file,
          message: `reference "${id}" is also in ${refFile.get(id)}`,
          fix: 'keep it in one file: ids are shared across all of content/refs/',
        });
        continue;
      }
      refs[id] = ref;
      refFile.set(id, file);
    }
  }
  const ranges = existsSync(join(root, EXAMPLES.ranges)) ? (parseYaml(root, EXAMPLES.ranges, rangesSchema, problems) ?? {}) : {};
  const conditions = existsSync(join(root, EXAMPLES.conditions))
    ? (parseYaml(root, EXAMPLES.conditions, conditionsSchema, problems) ?? {})
    : {};
  const findings = existsSync(join(root, EXAMPLES.findings))
    ? (parseYaml(root, EXAMPLES.findings, findingsSchema, problems) ?? {})
    : {};
  checkFindings();
  const cast = existsSync(join(root, EXAMPLES.cast)) ? (parseYaml(root, EXAMPLES.cast, castSchema, problems) ?? {}) : {};
  const formulary = loadFormulary(root, problems);
  const inFormulary = new Set(formulary?.names);
  const medicines = loadMedicines(root, problems, formulary ? inFormulary : null, formulary ?? undefined);
  const ids = parseYaml(root, EXAMPLES.ids, idsSchema, problems, EXAMPLES.ids) ?? {
    cases: [],
    pathways: [],
    aliases: { cases: {}, pathways: {} },
  };

  // Refs cited by published cases, directly or through their asides and pearls: only these need a person to check them.
  const citedByPublished = new Set<string>();

  const asides = new Map<string, LoadedAside>();
  for (const name of listFiles(join(root, 'content/asides'), '.md')) {
    const file = `content/asides/${name}`;
    const aside = checkAside(file);
    if (aside) asides.set(basename(name, '.md'), aside);
  }
  const pearls = new Map<string, z.infer<typeof pearlSchema>>();
  for (const name of listFiles(join(root, 'content/pearls'), '.yaml')) {
    const file = `content/pearls/${name}`;
    const pearl = parseYaml(root, file, pearlSchema, problems, EXAMPLES.pearl);
    pearl?.refs.forEach((r) => checkRef(r, file));
    if (pearl) pearls.set(basename(name, '.yaml'), pearl);
  }
  // Images: content/media/<subject>/<id>/, each from an allowlisted source, with its licence and credit.
  const media = loadMedia(root, problems);
  // ECGs: content/media/ecg/<id>/, from PTB-XL, their samples beside them.
  const ecgs = loadEcgs(root, problems, media);
  const visuals = new Map<string, { file: string; visual: Visual; subject: string }>();
  const visualDir = join(root, 'content/visuals');
  for (const name of listFiles(visualDir, '.yaml')) {
    problems.error({
      code: 'visual-folder',
      file: `content/visuals/${name}`,
      message: 'a visual goes in a subject folder, not loose in content/visuals/',
      fix: `move it to one of: ${VISUAL_SUBJECTS.map((s) => `content/visuals/${s}/`).join(', ')}`,
    });
  }
  const subjects = existsSync(visualDir)
    ? readdirSync(visualDir)
        .filter((d) => statSync(join(visualDir, d)).isDirectory())
        .sort()
    : [];
  const visualFiles = subjects.flatMap((subject) => {
    if (!(VISUAL_SUBJECTS as readonly string[]).includes(subject)) {
      problems.error({
        code: 'visual-folder',
        file: `content/visuals/${subject}/`,
        message: `"${subject}" is not one of the subject folders`,
        fix: `use one of: ${VISUAL_SUBJECTS.join(', ')} (the BNF's chapters, plus principles and demo)`,
      });
      return [];
    }
    return listFiles(join(visualDir, subject), '.yaml').map((name) => ({ subject, name }));
  });
  for (const { subject, name } of visualFiles) {
    const file = `content/visuals/${subject}/${name}`;
    const id = basename(name, '.yaml');
    const twin = visuals.get(id);
    if (twin) {
      problems.error({
        code: 'visual-id',
        file,
        message: `there is already a visual called "${id}", in ${twin.file}`,
        fix: 'ids are shared by every folder: give this one another name, or use the one that exists (pnpm visuals lists them)',
      });
      continue;
    }
    const raw = parseYaml(root, file, visualSchema, problems, EXAMPLES.visual);
    if (!raw) continue;
    const resolved = resolveVisual(raw);
    for (const p of resolved.problems) {
      const lines = read(file).split('\n');
      const at = p.near ? lines.findIndex((l) => l.includes(p.near!)) : -1;
      problems.error({
        code: 'visual',
        file,
        line: at < 0 ? undefined : at + 1,
        message: p.message,
        fix: p.fix,
        example: EXAMPLES.visual,
      });
    }
    visuals.set(id, { file, visual: resolved.visual, subject });
  }

  if (existsSync(join(root, EXAMPLES.aside))) checkAside(EXAMPLES.aside);
  if (existsSync(join(root, EXAMPLES.pearl))) parseYaml(root, EXAMPLES.pearl, pearlSchema, problems, EXAMPLES.pearl);

  /** Every figure in content/findings.yaml is for a condition we name, and from a reference we have. */
  function checkFindings() {
    const source = Object.keys(findings).length ? read(EXAMPLES.findings).split('\n') : [];
    for (const [id, f] of Object.entries(findings)) {
      const line = source.findIndex((l) => l.startsWith(`${id}:`)) + 1 || undefined;
      const figures = Object.values(f.answers).flatMap((a) => Object.entries(a.shifts));
      for (const condition of new Set(figures.map(([c]) => c))) {
        if (Object.hasOwn(conditions, condition)) continue;
        problems.error({
          code: 'unknown-condition',
          file: EXAMPLES.findings,
          line,
          message: `"${id}" shifts "${condition}", which is not in ${EXAMPLES.conditions}`,
          fix: 'use an id from there, or add the condition',
          example: EXAMPLES.conditions,
        });
      }
      for (const ref of new Set(figures.map(([, s]) => s.ref))) {
        if (Object.hasOwn(refs, ref)) continue;
        problems.error({
          code: 'missing-ref',
          file: EXAMPLES.findings,
          line,
          message: `"${id}" takes a figure from "${ref}", which is not in ${EXAMPLES.refs}`,
          fix: 'add the reference there, or fix the spelling: a figure with no source is not used',
          example: EXAMPLES.refs,
        });
      }
    }
  }

  function checkAside(file: string): LoadedAside | null {
    const parts = splitFrontmatter(read(file));
    if (!parts) {
      problems.error({
        code: 'aside-frontmatter',
        file,
        line: 1,
        message: 'an aside must start with a --- frontmatter block containing its title',
        fix: 'copy the frontmatter block from the example',
        example: EXAMPLES.aside,
      });
      return null;
    }
    const meta = parseYaml(root, file, asideFrontmatter, problems, EXAMPLES.aside, parts.frontmatter);
    meta?.refs.forEach((r) => checkRef(r, file));
    if (!meta) return null;
    const unreviewed = /<!--[^]*?UNREVIEWED[^]*?-->/.test(parts.body);
    return { ...meta, body: parts.body.replace(/<!--[^]*?-->\s*/g, ''), unreviewed };
  }

  function checkRef(refId: string, file: string, line?: number) {
    if (!Object.hasOwn(refs, refId)) {
      problems.error({
        code: 'missing-ref',
        file,
        line,
        message: `reference "${refId}" is not in content/refs/`,
        fix: `add "${refId}" to content/refs/<topic>.yaml with its title, url and last_checked date, or fix the spelling`,
        example: EXAMPLES.refs,
      });
    }
  }

  // ── Cases ──────────────────────────────────────────────────────────────────
  const cases: LoadedCase[] = [];
  const caseDirs: { dir: string; topic: string; id: string; isExample: boolean }[] = [];
  for (const topic of listDirs(join(root, 'content/cases'))) {
    for (const id of listDirs(join(root, 'content/cases', topic))) {
      caseDirs.push({ dir: `content/cases/${topic}/${id}`, topic, id, isExample: false });
    }
  }
  if (existsSync(join(root, EXAMPLES.case))) {
    caseDirs.push({ dir: 'content/_examples/case', topic: '_examples', id: 'example-case', isExample: true });
  }
  if (existsSync(join(root, EXAMPLES.practice))) {
    caseDirs.push({ dir: 'content/_examples/practice', topic: '_examples', id: 'example-practice', isExample: true });
  }
  if (existsSync(join(root, EXAMPLES.primer))) {
    caseDirs.push({ dir: 'content/_examples/primer', topic: '_examples', id: 'example-primer', isExample: true });
  }

  for (const { dir, topic, id, isExample } of caseDirs) {
    const yamlFile = `${dir}/case.yaml`;
    const inkFile = `${dir}/case.ink`;
    if (!existsSync(join(root, yamlFile)) || !existsSync(join(root, inkFile))) {
      problems.error({
        code: 'case-files',
        file: dir,
        message: 'a case folder needs both case.yaml and case.ink',
        fix: `create it with \`pnpm new:case ${topic}/${id}\`, or delete the folder`,
        example: EXAMPLES.case,
      });
      continue;
    }
    const meta = parseYaml(root, yamlFile, caseSchema, problems, EXAMPLES.case);
    const inkSource = read(inkFile);
    const ink = compileInk(inkSource, 'case.ink');
    const c: LoadedCase = {
      id,
      topic,
      dir,
      isExample,
      meta,
      inkSource,
      ink,
      review: null,
      reports: new Map(),
      prescriptions: new Map(),
      lists: new Map(),
    };
    cases.push(c);

    // Reports: results, microbiology and text reports, shown with `# report: <name>`.
    const brokenReports = new Set<string>(); // already reported; not also "missing"
    for (const name of listFiles(join(root, dir, 'reports'), '.yaml')) {
      const file = `${dir}/reports/${name}`;
      const raw = parseYaml(root, file, reportSchema, problems, EXAMPLES.report);
      if (!raw) {
        brokenReports.add(basename(name, '.yaml'));
        continue;
      }
      const resolved = resolveReport(raw, ranges);
      c.reports.set(basename(name, '.yaml'), { file, report: resolved.report });
      const lineOf = (key: string) => {
        const i = read(file)
          .split('\n')
          .findIndex((l) => new RegExp(`^\\s+${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}:`).test(l));
        return i < 0 ? undefined : i + 1;
      };
      for (const key of resolved.unknownTests) {
        problems.error({
          code: 'unknown-test',
          file,
          line: lineOf(key),
          message: `"${key}" is not a test in content/ranges.yaml`,
          fix: `fix the spelling, add it to content/ranges.yaml, or define it in the row: ${key}: { value: 1, unit: mmol/L, low: 0, high: 2 }`,
          example: EXAMPLES.report,
        });
      }
    }

    // Prescription pads, shown with `# prescribe: <name>`.
    const brokenPads = new Set<string>();
    for (const name of listFiles(join(root, dir, 'prescriptions'), '.yaml')) {
      const file = `${dir}/prescriptions/${name}`;
      // An order pad (order:) takes its orders from the learner formulary, judged for this case's patient.
      const orderPad = /^order:/m.test(read(file));
      // A medicines chart (chart:): a decision on each medicine, and blank lines to start one, as on an order pad.
      const chartPad = /^chart:/m.test(read(file));
      let resolved: { prescription: Prescription | null; problems: RxProblem[] };
      if (orderPad || chartPad) {
        let ids: string[] = [];
        if (chartPad) {
          const raw = parseYaml(root, file, chartPadSchema, problems, EXAMPLES.chart);
          resolved = raw ? resolveChartPad(raw, medicines, meta?.patient ?? {}) : { prescription: null, problems: [] };
          ids = raw ? (raw.chart.medicines ?? (raw.chart.medicine ? [raw.chart.medicine] : [])) : [];
        } else {
          const raw = parseYaml(root, file, orderPadSchema, problems, EXAMPLES.orderPad);
          resolved = raw ? resolveOrderPad(raw, medicines, meta?.patient ?? {}) : { prescription: null, problems: [] };
          ids = raw ? (raw.order.medicines ?? [raw.order.medicine!]) : [];
        }
        // Doses go out no further than their own review: a published case needs published medicines, a review case
        // medicines at least in review.
        const rank = { draft: 0, review: 1, published: 2 } as const;
        for (const id of ids) {
          const med = medicines.get(id)?.medicine;
          if (meta && med && rank[med.status] < rank[meta.status]) {
            problems.error({
              code: 'medicine-status',
              file,
              message: `this ${meta.status} case uses ${med.name}, whose doses are still ${med.status}`,
              fix: `have ${EXAMPLES.medicine.replace('paracetamol', id)} reviewed, and set its status: to ${meta.status}`,
              example: EXAMPLES.medicine,
            });
          }
        }
      } else {
        const raw = parseYaml(root, file, prescriptionSchema, problems, EXAMPLES.prescription);
        resolved = raw ? resolvePrescription(raw) : { prescription: null, problems: [] };
      }
      const lines = read(file).split('\n');
      for (const p of resolved.problems) {
        const at = p.near ? lines.findIndex((l) => l.includes(p.near!)) : -1;
        problems.error({
          code: 'prescription',
          file,
          line: at < 0 ? undefined : at + 1,
          message: p.message,
          fix: p.fix,
          example: chartPad ? EXAMPLES.chart : orderPad ? EXAMPLES.orderPad : EXAMPLES.prescription,
        });
      }
      if (!resolved.prescription) {
        brokenPads.add(basename(name, '.yaml'));
        continue;
      }
      const pad = resolved.prescription;
      // A chart that can start nothing tells the learner nothing new is needed: the Add row is the question.
      if (pad.chart && pad.chart.most === 0) {
        problems.warn({
          code: 'chart-starts-nothing',
          file,
          message: 'this medicines chart has no way to start a medicine, which tells learners nothing new is needed',
          fix: "give it medicines: (from the learner formulary) and indication:, even if the plan starts nothing: starting one it doesn't then leads to the second-worst outcome",
          example: EXAMPLES.chart,
        });
      }
      // A local: medicine (one dm+d has no generic for) is named as in the BNF on purpose, and order pads search the
      // learner formulary, which has its products: so they count as found.
      const local = (d: string) => {
        const id = pad.order?.products[d];
        return id !== undefined && Boolean(medicines.get(id)?.medicine.id.startsWith('local:'));
      };
      // Searchable when every medicine on it is named as in dm+d (or local:): then a learner who searches can find it.
      const drugs = pad.fields.find((f) => f.key === 'drug')?.options;
      const unknown = Array.isArray(drugs) ? drugs.filter((d) => !inFormulary.has(d) && !local(d)) : [];
      pad.searchable = formulary !== null && Array.isArray(drugs) && drugs.length > 0 && unknown.length === 0;
      // Capsules for tablets, fizzy for plain: the same medicine to take, so the same path through the case.
      if (formulary && Array.isArray(drugs)) {
        const listed = new Map<string, string>();
        for (const d of drugs) {
          const g = formulary.groups.get(d);
          if (!g) continue;
          const twin = listed.get(g);
          if (twin) {
            problems.warn({
              code: 'pad-equivalent-forms',
              file,
              line:
                read(file)
                  .split('\n')
                  .findIndex((l) => /^\s*drug:/.test(l)) + 1 || undefined,
              message: `${twin} and ${d} are the same medicine and strength in equivalent forms, and learners who search find either as the same`,
              fix: `list just one of them (${twin}); a learner who searches for the other gets its outcomes`,
              example: EXAMPLES.prescription,
            });
          } else listed.set(g, d);
        }
        const equivalents: Record<string, string> = {};
        for (const [name, g] of formulary.groups) {
          const to = listed.get(g);
          if (to && !drugs.includes(name)) equivalents[name] = to;
        }
        if (pad.searchable) pad.equivalents = equivalents;
      }
      const misnamed = unknown;
      if (formulary && misnamed.length && !NON_CLINICAL.has(topic)) {
        const lines = read(file).split('\n');
        problems.warn({
          code: 'pad-not-in-dmd',
          file,
          line: lines.findIndex((l) => /^\s*drug:/.test(l)) + 1 || undefined,
          message: `not named as in dm+d, so this pad stays a list even when learners should search: ${misnamed.join(', ')}`,
          fix: misnamed
            .map((d) => {
              const near = nearest(d, formulary.names);
              return near.length
                ? `for "${d}" use one of: ${near.join(' | ')}`
                : `"${d}" is not in content/formulary (check scope.yaml)`;
            })
            .join('; '),
        });
      }
      // A medicine on the list that no outcome names reaches only the catch-all: say so, in case that is a slip.
      const outcomes = pad.outcomes;
      const named = new Set(outcomes.slice(0, -1).flatMap((o) => o.when.drug ?? []));
      const pathless = Array.isArray(drugs) ? drugs.filter((d) => !named.has(d)) : [];
      if (!orderPad && !chartPad && pathless.length && outcomes.length > 1) {
        const lines = read(file).split('\n');
        problems.warn({
          code: 'pad-catch-all',
          file,
          line: lines.findIndex((l) => /^\s*drug:/.test(l)) + 1 || undefined,
          message: `no outcome names ${pathless.join(', ')}, so ${pathless.length === 1 ? 'it reaches' : 'they reach'} only the last, catch-all one ("${outcomes.at(-1)!.rx}")`,
          fix: `a shared path is fine if you meant it: say so with an outcome before the last, e.g. "- rx: ${outcomes.at(-1)!.rx}" with "when: { drug: ${pathless[0]} }"; or give ${pathless.length === 1 ? 'it' : 'each'} a path of ${pathless.length === 1 ? 'its' : 'their'} own`,
          example: EXAMPLES.prescription,
        });
      }
      c.prescriptions.set(basename(name, '.yaml'), { file, prescription: pad });
    }

    // Sources: patient lists for now, shown with `# list: <name>`; their "who first?" with `# pick: <name>`.
    const brokenLists = new Set<string>();
    for (const name of listFiles(join(root, dir, 'sources'), '.yaml')) {
      const file = `${dir}/sources/${name}`;
      const raw = parseYaml(root, file, patientListSchema, problems, EXAMPLES.list);
      if (!raw) {
        brokenLists.add(basename(name, '.yaml'));
        continue;
      }
      const resolved = resolveList(raw, meta?.patient ?? null);
      const lines = read(file).split('\n');
      for (const p of resolved.problems) {
        const at = p.near ? lines.findIndex((l) => l.includes(p.near!)) : -1;
        problems.error({
          code: 'patient-list',
          file,
          line: at < 0 ? undefined : at + 1,
          message: p.message,
          fix: p.fix,
          example: EXAMPLES.list,
        });
      }
      for (const p of resolved.order) {
        const at = p.near ? lines.findIndex((l) => l.includes(p.near!)) : -1;
        problems.warn({
          code: 'patient-list-order',
          file,
          line: at < 0 ? undefined : at + 1,
          message: p.message,
          fix: p.fix,
          example: EXAMPLES.list,
        });
      }
      c.lists.set(basename(name, '.yaml'), { file, list: resolved.list, pick: resolved.pick });
    }

    if (meta && meta.id !== id) {
      problems.error({
        code: 'id-folder',
        file: yamlFile,
        line: 1,
        message: `id "${meta.id}" does not match its folder name "${id}"`,
        fix: `set id: ${id} (ids are permanent; to rename a published case, add an alias in content/ids.yaml)`,
      });
    }

    // Draft header: nobody should mistake an unreviewed file for guidance.
    if (meta) {
      const reviewed = meta.status === 'published';
      for (const [file, text, comment] of [
        [inkFile, inkSource, '//'],
        [yamlFile, read(yamlFile), '#'],
        ...[...c.reports.values(), ...c.prescriptions.values()].map(({ file }) => [file, read(file), '#'] as const),
      ] as const) {
        const hasHeader = (text.split('\n')[0] ?? '').includes('UNREVIEWED');
        if (!reviewed && !hasHeader) {
          problems.error({
            code: 'draft-header',
            file,
            line: 1,
            message: `a ${meta.status} file must open with the unreviewed warning`,
            fix: `make the first line: ${comment} ${DRAFT_HEADER}`,
            example: EXAMPLES.case,
          });
        } else if (reviewed && hasHeader) {
          problems.warn({
            code: 'draft-header',
            file,
            line: 1,
            message: 'this case is published but still opens with the unreviewed warning',
            fix: 'delete the first line',
          });
        }
      }
    }

    meta?.refs.forEach((r) => checkRef(r, yamlFile));
    const caseSource = read(yamlFile).split('\n');
    for (const condition of meta?.conditions ?? []) {
      if (Object.hasOwn(conditions, condition)) continue;
      const line = caseSource.findIndex((l) => /^conditions:/.test(l));
      problems.error({
        code: 'unknown-condition',
        file: yamlFile,
        line: line === -1 ? undefined : line + 1,
        message: `condition "${condition}" is not in content/conditions.yaml`,
        fix: `use one there, or add it, one name for each condition (${condition}: <its name>)`,
        example: EXAMPLES.conditions,
      });
    }
    // Speakers: one from the cast by its id; anyone else must not borrow a cast member's name.
    for (const [sid, label] of Object.entries(meta?.speakers ?? {})) {
      const line = caseSource.findIndex((l) => new RegExp(`^\\s+${sid}:`).test(l)) + 1 || undefined;
      if (label === 'cast') {
        if (!Object.hasOwn(cast, sid))
          problems.error({
            code: 'unknown-cast',
            file: yamlFile,
            line,
            message: `"${sid}: cast", but there is no "${sid}" in content/cast.yaml`,
            fix: `use one of: ${Object.keys(cast).join(', ') || '(none yet)'}; or add them to content/cast.yaml`,
            example: EXAMPLES.cast,
          });
        continue;
      }
      const said = label.split(',')[0]!.trim();
      const member = Object.entries(cast).find(([, m]) => m.called === said || m.name === said);
      if (member)
        problems.warn({
          code: 'cast-clash',
          file: yamlFile,
          line,
          message: `"${said}" is in the cast: ${member[1].name}, ${member[1].role}`,
          fix:
            sid === member[0]
              ? `if it is them, write "${sid}: cast"; if not, give this person another name`
              : `if it is them, write "${member[0]}: cast" in place of "${sid}", and use # speaker: ${member[0]}; if not, give this person another name`,
          example: EXAMPLES.cast,
        });
    }
    if (formulary?.vtms.size) {
      const vtmNames = [...formulary.vtms.values()];
      const known = new Set(vtmNames.map(medicineKey));
      for (const name of meta?.mentions ?? []) {
        if (known.has(medicineKey(name))) continue;
        const near = nearest(name, vtmNames);
        problems.error({
          code: 'unknown-mention',
          file: yamlFile,
          line: caseSource.findIndex((l) => /^mentions:/.test(l)) + 1 || undefined,
          message: `"${name}" in mentions: is not a dm+d medicine`,
          fix: near.length ? `use its dm+d name: ${near.join(' | ')}` : 'name the medicine (not a product) as dm+d does',
        });
      }
    }
    if (meta && !isExample && topic !== 'demo' && meta.status !== 'draft' && meta.conditions.length === 0) {
      problems.warn({
        code: 'no-conditions',
        file: yamlFile,
        message: 'this case names no conditions, so no one can find it by what it is about',
        fix: 'add conditions: [<id>, …] from content/conditions.yaml, adding any it lacks',
        example: `${EXAMPLES.case}case.yaml`,
      });
    }
    const quizRefs = Object.values(meta?.quizzes ?? {}).flatMap((q) => q.questions.flatMap((x) => x.refs));
    quizRefs.forEach((r) => checkRef(r, yamlFile));
    for (const code of meta?.competencies ?? []) {
      if (parseCompetency(code)) continue;
      problems.warn({
        code: 'unknown-competency',
        file: yamlFile,
        line:
          read(yamlFile)
            .split('\n')
            .findIndex((l) => /^competencies:/.test(l)) + 1 || undefined,
        message: `"${code}" is not a competency or statement in any framework here, so the pathway summary can't name it`,
        fix: `use a competency, e.g. RPS-7, or one of its numbered statements, e.g. RPS-7.2: ${allCodes().join('; ')}`,
        example: EXAMPLES.case,
      });
    }
    const cite = (r: string) => {
      if (meta?.status === 'published') citedByPublished.add(r);
    };
    meta?.refs.forEach(cite);
    quizRefs.forEach(cite);

    // Ink compile errors, including dead diverts.
    for (const e of ink.errors) {
      const dead = /Divert target not found/i.test(e.message);
      problems.error({
        code: dead ? 'dead-divert' : 'ink',
        file: inkFile,
        line: e.line,
        message: e.message,
        fix: dead
          ? 'check the knot name spelling; knots are declared as === name === and diverted to with -> name'
          : 'fix the Ink syntax (see https://github.com/inkle/ink/blob/master/Documentation/WritingWithInk.md)',
        example: `${EXAMPLES.case}case.ink`,
      });
    }
    for (const w of ink.warnings) {
      problems.warn({ code: 'ink', file: inkFile, line: w.line, message: w.message, fix: 'see the Ink warning above' });
    }
    if (!ink.json) continue;

    // Tags: only those declared in engine/src/tags.ts.
    const occurrences = new Map<string, number>();
    const usedReports = new Set<string>();
    // Medicines a tag may name: those on the GP record, and any the story starts or finds with a dose.
    const onRecord = (meta?.medicines ?? []).map((m) => m.drug);
    const startedWithDose = collectTags(ink.json).flatMap((t) => {
      const p = parseTag(t.text);
      if (!p.ok || (p.tag.name !== 'start' && p.tag.name !== 'found') || !p.tag.arg) return [];
      const m = parseMedicineArg(p.tag.arg);
      return m.dose ? [m.drug] : [];
    });
    // A pad's medicines can be prescribed, so they can be named too.
    const onPads = [...c.prescriptions.values()].flatMap(({ prescription }) =>
      prescription.fields.flatMap((f) => (f.key === 'drug' && Array.isArray(f.options) ? f.options : [])),
    );
    const knownMedicines = new Set([...onRecord, ...startedWithDose, ...onPads].map(medicineKey));
    let compared = false;
    const usedPads = new Set<string>();
    const usedLists = new Set<string>();
    const usedListPicks = new Set<string>();
    const usedPicks = new Set<string>();
    const usedQuizzes = new Set<string>();
    const usedDifferentials: Record<string, Set<string>> = {};
    const usedCalcs = new Set<string>();
    const rxChoices = new Map<string, number | undefined>(); // rx id → a line it is on
    for (const tag of collectTags(ink.json)) {
      const lines = linesOfTag(inkSource, tag.text);
      const nth = occurrences.get(tag.text) ?? 0;
      occurrences.set(tag.text, nth + 1);
      if (nth > 0 && lines.length <= 1) continue; // same tag text, same source line: report it once
      const at = { file: inkFile, line: lines[nth] ?? lines[0], example: EXAMPLES.tags };
      if (tag.dynamic) {
        problems.error({
          ...at,
          code: 'dynamic-tag',
          message: `tag "${tag.text}" contains Ink logic, which the player cannot render`,
          fix: 'move the logic outside the tag: use a conditional around the whole line instead',
        });
        continue;
      }
      const parsed = parseTag(tag.text);
      if (!parsed.ok) {
        const name = tag.text.split(':')[0]!.trim();
        const known = Object.keys(TAGS).join(', ');
        problems.error({
          ...at,
          code: isTagName(name) ? 'tag-argument' : 'unknown-tag',
          message: `# ${tag.text}: ${parsed.error}`,
          fix: isTagName(name)
            ? `write it like: ${TAGS[name].example}`
            : `use one of: ${known} (run \`pnpm tags\`). New tags are added in engine/src/tags.ts`,
        });
        continue;
      }
      const { name, arg } = parsed.tag;
      const spec: ArgKind = TAGS[name].arg;
      if (spec.kind === 'visual' && arg) {
        const v = parseVisualArg(arg);
        const found = visuals.get(v.id);
        if (!found) {
          problems.error({
            ...at,
            code: 'missing-visual',
            message: `visual "${v.id}" does not exist`,
            fix: `use one of: ${[...visuals.keys()].join(', ')} (pnpm visuals describes them); or add content/visuals/<subject>/${v.id}.yaml by copying one`,
            example: EXAMPLES.visual,
          });
        } else if (v.step && !found.visual.steps.some((s) => s.id === v.step)) {
          problems.error({
            ...at,
            code: 'visual-step',
            message: `visual "${v.id}" has no step "${v.step}"`,
            fix: `use one of its steps: ${found.visual.steps.map((s) => s.id).join(', ')}`,
            example: found.file,
          });
        }
      }
      // History is what was found: a pertinent negative belongs in the story, where it rules a choice in or out.
      if (name === 'history' && arg && /^(no|not|nil|denies|never|without)\b/i.test(arg.trim())) {
        problems.warn({
          ...at,
          code: 'history-negative',
          message: `# history: "${arg.trim()}" is a negative; History in the notes holds what was found`,
          fix: 'say it in the story, where it rules a choice in or out, and leave it out of # history:; or note the positive finding instead',
        });
      }
      if (spec.kind === 'medicine' && arg && meta) {
        const { drug, dose } = parseMedicineArg(arg);
        if (!((name === 'start' || name === 'found') && dose) && !knownMedicines.has(medicineKey(drug))) {
          problems.error({
            ...at,
            code: 'unknown-medicine',
            message: `# ${name}: "${drug}" is not on the patient's medicines list`,
            fix: onRecord.length
              ? `use one of: ${[...new Set([...onRecord, ...startedWithDose, ...onPads])].join(', ')}; or add it under medicines: in ${yamlFile}`
              : `list the patient's medicines under medicines: in ${yamlFile}, or start it with a dose: # start: ${drug}, <dose>`,
            example: EXAMPLES.case,
          });
        }
      }
      if (name === 'rx' && arg && !rxChoices.has(arg)) rxChoices.set(arg, at.line);
      if (name === 'prescribe' && arg) {
        usedPads.add(arg);
        if (!c.prescriptions.has(arg) && !brokenPads.has(arg)) {
          problems.error({
            ...at,
            code: 'missing-prescription',
            message: `prescription "${arg}" does not exist`,
            fix: `create ${dir}/prescriptions/${arg}.yaml by copying the example case's, or fix the spelling`,
            example: EXAMPLES.prescription,
          });
        }
        if (c.prescriptions.get(arg)?.prescription.chart && meta) {
          compared = true;
          if (meta.plan.length === 0) {
            problems.error({
              ...at,
              code: 'no-plan',
              message: `medicines chart "${arg}" is judged against an expert's plan, but this case has no plan`,
              fix: `add plan: to ${yamlFile}: for each medicine on the chart, what an expert would do (keep, start, stop, hold, change), and else: <rx> where differing leads somewhere worse`,
              example: EXAMPLES.chart,
            });
          }
        }
      }
      if ((name === 'image' || name === 'spot') && arg) {
        const m = media.get(arg);
        if (!m) {
          problems.error({
            ...at,
            code: 'missing-image',
            message: `image "${arg}" is not in content/media/`,
            fix: `add it with pnpm media add <file> --from <url> --id ${arg}, or fix the spelling`,
            example: EXAMPLES.media,
          });
        } else if (name === 'spot' && !m.image.spot) {
          problems.error({
            ...at,
            code: 'missing-image',
            message: `image "${arg}" has no spot: to ask what to find`,
            fix: `add spot: to ${m.file}, or show it with "# image: ${arg}"`,
            example: EXAMPLES.media,
          });
        }
      }
      if ((name === 'ecg' || name === 'monitor') && arg && !ecgs.has(arg)) {
        problems.error({
          ...at,
          code: 'missing-ecg',
          message: `ECG "${arg}" is not in content/media/ecg/`,
          fix: `choose one in the ECG picker (pnpm dev --drafts, then /casebook/v1/drafts/ecg/) and bring it in with pnpm media ecg ptb-xl:<number> --id ${arg}, or fix the spelling`,
        });
      }
      if (name === 'list' && arg) {
        usedLists.add(arg);
        if (!c.lists.has(arg) && !brokenLists.has(arg)) {
          problems.error({
            ...at,
            code: 'missing-list',
            message: `patient list "${arg}" does not exist`,
            fix: `create ${dir}/sources/${arg}.yaml by copying ${EXAMPLES.list}, or fix the spelling`,
            example: EXAMPLES.list,
          });
        }
      }
      if (name === 'pick' && arg && c.lists.has(arg)) {
        usedListPicks.add(arg);
        if (!c.lists.get(arg)!.pick) {
          problems.error({
            ...at,
            code: 'missing-pick',
            message: `patient list "${arg}" has no first: to ask who to see first`,
            fix: `add first: to ${c.lists.get(arg)!.file}, or show the list alone with "# list: ${arg}"`,
            example: EXAMPLES.list,
          });
        }
      } else if (name === 'pick' && arg && meta) {
        usedPicks.add(arg);
        if (!Object.hasOwn(meta.picks, arg)) {
          problems.error({
            ...at,
            code: 'missing-pick',
            message: `pick list "${arg}" is not in case.yaml`,
            fix: `add it under picks: in ${yamlFile}, copying the example case's, or fix the spelling`,
            example: `${EXAMPLES.case}case.yaml`,
          });
        }
      }
      if (name === 'patients' && meta && !meta.random) {
        problems.error({
          ...at,
          code: 'patients-random',
          message: '# patients shows which patient was drawn, but this case draws none',
          fix: `add random: true to ${yamlFile}, with a version for each patient; or take the tag out`,
          example: EXAMPLES.differential,
        });
      }
      if (name === 'test' && arg && meta && !Object.values(meta.differentials).some((d) => Object.hasOwn(d.tests, arg))) {
        const known = Object.values(meta.differentials).flatMap((d) => Object.keys(d.tests));
        problems.error({
          ...at,
          code: 'missing-test',
          message: `test "${arg}" is not under tests: in a differential`,
          fix: known.length
            ? `use one of: ${known.join(', ')}; or add it in ${yamlFile}`
            : `add tests: to the differential in ${yamlFile}`,
          example: EXAMPLES.differential,
        });
      }
      if (DIFFERENTIAL_TAGS.has(name) && arg && meta) {
        (usedDifferentials[name] ??= new Set()).add(arg);
        const mine = meta.differentials[arg];
        if (!mine) {
          problems.error({
            ...at,
            code: 'missing-differential',
            message: `differential "${arg}" is not in case.yaml`,
            fix: `add it under differentials: in ${yamlFile}, copying ${EXAMPLES.differential}, or fix the spelling`,
            example: EXAMPLES.differential,
          });
        } else {
          for (const q of Object.keys(Object.values(mine.patients)[0] ?? {}))
            for (const a of Object.values(findings[q]?.answers ?? {}))
              for (const [c, s] of Object.entries(a.shifts)) if (mine.diagnoses.includes(c)) cite(s.ref);
        }
      }
      if (name === 'quiz' && arg && meta) {
        usedQuizzes.add(arg);
        if (!Object.hasOwn(meta.quizzes, arg)) {
          problems.error({
            ...at,
            code: 'missing-quiz',
            message: `quiz "${arg}" is not in case.yaml`,
            fix: `add it under quizzes: in ${yamlFile}, copying the example primer's, or fix the spelling`,
            example: `${EXAMPLES.primer}case.yaml`,
          });
        }
        // One decision per moment, in a case: a quiz is for teaching (a primer) or exam practice.
        if (meta.kind === 'case') {
          problems.error({
            ...at,
            code: 'quiz-in-case',
            message: 'a quiz asks several questions at once, and a case asks one decision at a time',
            fix: 'use an Ink choice or a # pick here; or, if this teaches first, set kind: primer (or kind: practice for exam practice) in case.yaml',
            example: `${EXAMPLES.primer}case.ink`,
          });
        }
      }
      if (name === 'widget' && arg && meta) {
        usedCalcs.add(arg);
        if (!Object.hasOwn(meta.calculators, arg)) {
          problems.error({
            ...at,
            code: 'missing-calculator',
            message: `calculator "${arg}" is not in case.yaml`,
            fix: `add it under calculators: in ${yamlFile} (see the end of the example case's), or fix the spelling`,
            example: `${EXAMPLES.case}case.yaml`,
          });
        } else if (!new RegExp(`^\\s*VAR\\s+${arg.replace(/-/g, '_')}\\b`, 'm').test(inkSource)) {
          problems.warn({
            ...at,
            code: 'calculator-var',
            message: `the story never reads the learner's result: there is no VAR ${arg.replace(/-/g, '_')}`,
            fix: `declare it at the top of case.ink, e.g. VAR ${arg.replace(/-/g, '_')} = 0, then respond to the learner's answer, e.g. {${arg.replace(/-/g, '_')} < 30: …}`,
          });
        }
      }
      if (name === 'compare' && meta) {
        compared = true;
        if (meta.plan.length === 0) {
          problems.error({
            ...at,
            code: 'no-plan',
            message: "# compare shows the learner's medicines beside an expert's plan, but this case has no plan",
            fix: `add plan: to ${yamlFile}: for each medicine, what an expert would do (keep, start, restart, stop, hold, change) and why`,
            example: `${EXAMPLES.case}case.yaml`,
          });
        }
      }
      if (name === 'medicines' && meta && meta.medicines.length === 0) {
        problems.error({
          ...at,
          code: 'no-medicines',
          message: '# medicines shows the GP record, but this case lists no medicines',
          fix: `list them under medicines: in ${yamlFile}, with the patient's allergies under patient:`,
          example: `${EXAMPLES.case}case.yaml`,
        });
      }
      if (spec.kind === 'id' && spec.resolves && arg) {
        if (spec.resolves === 'ref') cite(arg);
        if (spec.resolves === 'report') {
          usedReports.add(arg);
          if (!c.reports.has(arg) && !brokenReports.has(arg)) {
            problems.error({
              ...at,
              code: 'missing-report',
              message: `report "${arg}" does not exist`,
              fix: `create ${dir}/reports/${arg}.yaml by copying one from the example case, or fix the spelling`,
              example: EXAMPLES.report,
            });
          }
        }
        if (spec.resolves === 'aside') asides.get(arg)?.refs.forEach(cite);
        if (spec.resolves === 'aside' && meta?.status === 'published' && asides.get(arg)?.unreviewed) {
          problems.warn({
            code: 'draft-header',
            file: `content/asides/${arg}.md`,
            message: `this aside is shown in a published case (${meta.id}) but still says it is unreviewed`,
            fix: 'once a clinician has reviewed it, delete the <!-- UNREVIEWED ... --> line',
          });
        }
        if (spec.resolves === 'pearl') pearls.get(arg)?.refs.forEach(cite);
        if (spec.resolves === 'ref') checkRef(arg, inkFile, at.line);
        if (spec.resolves === 'aside' && !asides.has(arg)) {
          problems.error({
            ...at,
            code: 'missing-aside',
            message: `aside "${arg}" does not exist`,
            fix: `create content/asides/${arg}.md by copying the example, or fix the spelling`,
            example: EXAMPLES.aside,
          });
        }
        if (spec.resolves === 'speaker' && meta && !Object.hasOwn(meta.speakers, arg)) {
          problems.error({
            ...at,
            code: 'unknown-speaker',
            message: `speaker "${arg}" is not declared in case.yaml`,
            fix: `add it under speakers: in ${yamlFile}, e.g. "  ${arg}: Mrs Hale", or fix the spelling`,
            example: EXAMPLES.case,
          });
        }
        if (spec.resolves === 'pearl' && !pearls.has(arg)) {
          problems.error({
            ...at,
            code: 'missing-pearl',
            message: `pearl "${arg}" does not exist`,
            fix: `create content/pearls/${arg}.yaml by copying the example, or fix the spelling`,
            example: EXAMPLES.pearl,
          });
        }
      }
    }

    // Every outcome of a pad needs its choice, and every # rx an outcome to come from.
    const outcomes = new Set<string>();
    for (const name of usedPads) {
      const pad = c.prescriptions.get(name);
      if (!pad) continue;
      for (const rx of new Set(pad.prescription.outcomes.map((o) => o.rx))) {
        outcomes.add(rx);
        if (!rxChoices.has(rx)) {
          problems.error({
            code: 'rx-choice',
            file: inkFile,
            message: `prescription "${name}" can lead to "${rx}", but no choice is tagged # rx: ${rx}`,
            fix: `after the pad, add a choice: * [Issue it # rx: ${rx}] -> <knot>`,
            example: EXAMPLES.prescription,
          });
        }
      }
    }
    for (const [rx, line] of rxChoices) {
      if (outcomes.has(rx)) continue;
      problems.error({
        code: 'rx-choice',
        file: inkFile,
        line,
        message: `# rx: ${rx} is not an outcome of any prescription pad this case shows`,
        fix: `use one of: ${[...outcomes].join(', ') || '(no pads shown)'}; or add it under outcomes: in the pad's YAML`,
        example: EXAMPLES.prescription,
      });
    }
    // A pad's scene offers only its # rx choices: a button beside the pad would race it (sign, or click away?).
    {
      let pad = false;
      let others: number[] = [];
      const flush = () => {
        if (pad) {
          for (const line of others) {
            problems.error({
              code: 'pad-alone',
              file: inkFile,
              line,
              message: "this choice is a button beside a prescription pad; a pad's scene offers only its # rx choices",
              fix: "move it to the scene before, beside a choice that leads to the pad, e.g. * [Write a prescription] -> <the pad's knot>",
              example: `${EXAMPLES.case}case.ink`,
            });
          }
        }
        pad = false;
        others = [];
      };
      inkSource.split('\n').forEach((text, i) => {
        // Without its comments: one may name a tag ("set by # gather:").
        const line = text.replace(/(?<!:)\/\/.*$/, '').trim();
        if (!line) return;
        if (/^=+\s*\w/.test(line)) flush();
        else if (/#\s*prescribe\s*:/.test(line)) pad = true;
        else if (/^[*+]/.test(line) && !/#\s*rx\s*:/.test(line)) others.push(i + 1);
      });
      flush();
    }
    // Versions: by setting or patient, declared in case.yaml, read in Ink as VAR version. Professions are gone.
    {
      const lines = inkSource.split('\n');
      const lineOf = (re: RegExp) => {
        const i = lines.findIndex((l) => re.test(l));
        return i === -1 ? undefined : i + 1;
      };
      const roleLine = lineOf(/^\s*VAR\s+role\b/);
      if (roleLine) {
        problems.error({
          code: 'role-retired',
          file: inkFile,
          line: roleLine,
          message: 'cases no longer vary by profession, so nothing sets VAR role',
          fix: `to vary the setting or patient, declare versions: in ${yamlFile} (e.g. community: In the community) and read VAR version in Ink`,
          example: `${EXAMPLES.case}case.yaml`,
        });
      }
      const versions = Object.keys(meta?.versions ?? {});
      const versionLine = lineOf(/^\s*VAR\s+version\b/);
      if (versions.length && !versionLine) {
        problems.error({
          code: 'version-var',
          file: inkFile,
          message: `${yamlFile} declares versions, but case.ink has no VAR version to read them`,
          fix: `add near the top: VAR version = "${versions[0]}"   // set by the player from ?version=`,
          example: `${EXAMPLES.case}case.ink`,
        });
      }
      if (meta && !versions.length && versionLine) {
        problems.error({
          code: 'version-var',
          file: inkFile,
          line: versionLine,
          message: 'case.ink reads VAR version, but the case declares no versions',
          fix: `declare them under versions: in ${yamlFile}, default first; or remove VAR version`,
          example: `${EXAMPLES.case}case.yaml`,
        });
      }
      if (versions.length) {
        lines.forEach((text, i) => {
          if (text.trim().startsWith('//')) return;
          for (const m of text.matchAll(/\bversion\s*[!=]=\s*"([^"]*)"/g)) {
            if (versions.includes(m[1]!)) continue;
            problems.error({
              code: 'unknown-version',
              file: inkFile,
              line: i + 1,
              message: `"${m[1]}" is not one of this case's versions`,
              fix: `use one of: ${versions.join(', ')}; or add it under versions: in ${yamlFile}`,
              example: `${EXAMPLES.case}case.yaml`,
            });
          }
        });
      }
    }
    // A pick's choices appear once the learner is done, so its scene needs one: the story waits for them.
    {
      let pick: number | null = null;
      let what = 'pick list';
      let choices: number[] = [];
      /** Knots the scene goes straight on to: a menu several scenes share holds their choices. */
      let onTo: string[] = [];
      const withChoices = new Set(
        inkSource
          .split(/^=+\s*(?=\w)/m)
          .flatMap((k) => (/^\s*[*+]/m.test(k.slice(k.indexOf('\n'))) ? [/^\w+/.exec(k)?.[0] ?? ''] : [])),
      );
      const flush = () => {
        if (pick !== null && choices.length === 0 && !onTo.some((k) => withChoices.has(k))) {
          problems.error({
            code: 'pick-choice',
            file: inkFile,
            line: pick,
            message: `a ${what}'s scene has no choices, so the story would run on before the learner is done with it`,
            fix: `end the scene with a choice that appears once they are done, e.g. ${what === 'quiz' ? '* [On to the summary]' : '* [Send her home]'} -> <next knot>`,
            example: `${EXAMPLES.case}case.ink`,
          });
        }
        pick = null;
        choices = [];
        onTo = [];
      };
      inkSource.split('\n').forEach((text, i) => {
        // Without its comments: one may name a tag ("set by # gather:").
        const line = text.replace(/(?<!:)\/\/.*$/, '').trim();
        if (!line) return;
        if (!/^[*+]/.test(line)) onTo.push(...[...line.matchAll(/->\s*(\w+)/g)].map((m) => m[1]!));
        if (/^=+\s*\w/.test(line)) flush();
        else if (/#\s*(pick|widget|quiz|gather|stand|commit)\s*:/.test(line)) {
          pick = i + 1;
          what = /#\s*widget\s*:/.test(line)
            ? 'calculator'
            : /#\s*quiz\s*:/.test(line)
              ? 'quiz'
              : /#\s*gather\s*:/.test(line)
                ? 'history and examination'
                : /#\s*(stand|commit)\s*:/.test(line)
                  ? 'question of where they stand'
                  : 'pick list';
        } else if (/^[*+]/.test(line)) choices.push(i + 1);
      });
      flush();
    }
    for (const name of Object.keys(meta?.calculators ?? {})) {
      if (!usedCalcs.has(name)) {
        const line = read(yamlFile)
          .split('\n')
          .findIndex((l) => new RegExp(`^\\s+${name}:`).test(l));
        problems.warn({
          code: 'unused-calculator',
          file: yamlFile,
          line: line === -1 ? undefined : line + 1,
          message: `calculator "${name}" is never shown`,
          fix: `show it with "# widget: ${name}" at the end of a line in case.ink, or delete it`,
        });
      }
    }
    // One patient, one creatinine: the dose rules and the calculator read the same blood test.
    for (const [name, calc] of Object.entries(meta?.calculators ?? {})) {
      const theirs = meta?.patient?.creatinine;
      if (theirs !== undefined && theirs !== calc.creatinine) {
        const line = read(yamlFile)
          .split('\n')
          .findIndex((l) => /^\s+creatinine:/.test(l));
        problems.error({
          code: 'creatinine-disagrees',
          file: yamlFile,
          line: line === -1 ? undefined : line + 1,
          message: `the patient's creatinine (${theirs} µmol/L) and calculator "${name}"'s (${calc.creatinine}) disagree`,
          fix: 'make them the same blood test: one number in both',
        });
      }
    }
    for (const name of Object.keys(meta?.quizzes ?? {})) {
      if (!usedQuizzes.has(name)) {
        const line = read(yamlFile)
          .split('\n')
          .findIndex((l) => new RegExp(`^\\s+${name}:`).test(l));
        problems.warn({
          code: 'unused-quiz',
          file: yamlFile,
          line: line === -1 ? undefined : line + 1,
          message: `quiz "${name}" is never shown`,
          fix: `show it with "# quiz: ${name}" at the end of a line in case.ink, or delete it`,
        });
      }
    }
    for (const [name, d] of Object.entries(meta?.differentials ?? {})) {
      const source = read(yamlFile).split('\n');
      const line = source.findIndex((l) => new RegExp(`^\\s+${name}:`).test(l)) + 1 || undefined;
      const where = { file: yamlFile, line, example: EXAMPLES.differential };
      const uses = (tag: 'gather' | 'commit' | 'trail' | 'reasoning') => usedDifferentials[tag]?.has(name) ?? false;
      if (!uses('gather')) {
        problems.warn({
          ...where,
          code: 'unused-differential',
          message: `differential "${name}" is never used`,
          fix: `take a history with "# gather: ${name}" at the end of a line in case.ink, or delete it`,
        });
      } else if ((uses('reasoning') || uses('trail')) && !uses('commit')) {
        problems.error({
          ...where,
          code: 'differential-order',
          message: `# ${uses('reasoning') ? 'reasoning' : 'trail'}: ${name} looks back at what they committed to, but nothing asks them to`,
          fix: `add "# commit: ${name}" to a scene between # gather and it`,
        });
      }
      for (const c of d.diagnoses) {
        if (Object.hasOwn(conditions, c)) continue;
        problems.error({
          ...where,
          code: 'unknown-condition',
          message: `differential "${name}" has a diagnosis "${c}", which is not in ${EXAMPLES.conditions}`,
          fix: 'use an id from there, or add the condition',
          example: EXAMPLES.conditions,
        });
      }
      const patients = Object.keys(d.patients);
      const versions = Object.keys(meta?.versions ?? {});
      const wrong = versions.length
        ? [...versions.filter((v) => !patients.includes(v)), ...patients.filter((p) => !versions.includes(p))]
        : patients.slice(1);
      if (wrong.length) {
        problems.error({
          ...where,
          code: 'differential-patients',
          message: versions.length
            ? `differential "${name}" needs one patient for each version, by its id: ${wrong.join(', ')} ${wrong.length > 1 ? 'do' : 'does'} not match`
            : `differential "${name}" has ${patients.length} patients, but the case has no versions to choose between them`,
          fix: versions.length
            ? `use the ids under versions: ${versions.join(', ')}`
            : 'declare a version for each patient, or keep one',
        });
      }
      const listed = Object.keys(d.patients[patients[0]!]!);
      const questions = listed.filter((q) => !d.given.includes(q));
      const untold = Object.entries(d.patients).flatMap(([p, a]) =>
        Object.entries(a).flatMap(([q, { result }]) => (result || d.given.includes(q) ? [] : [`${p}: ${q}`])),
      );
      const odd = d.given.filter((q) => !listed.includes(q));
      if (odd.length || untold.length) {
        problems.error({
          ...where,
          code: 'differential-given',
          message: odd.length
            ? `given: has ${odd.join(', ')}, which no patient answers`
            : `nothing says what the learner is told: ${untold.join(', ')}`,
          fix: odd.length
            ? `use one of: ${listed.join(', ')}`
            : 'add its result:, or list the question under given: if the story tells it',
        });
      }
      if (d.looks >= questions.length) {
        problems.error({
          ...where,
          code: 'differential-looks',
          message: `looks: ${d.looks} lets them ask all ${questions.length} questions, so there is nothing to choose`,
          fix: 'give fewer looks, or more questions',
        });
      }
      // For every patient, each of the dangerous ones and nothing else; or for none.
      const settled = Object.keys(d.settled);
      const strays = settled.filter((p) => !Object.hasOwn(d.patients, p));
      const partly = Object.entries(d.settled).filter(
        ([, why]) =>
          new Set([...Object.keys(why), ...d.dangerous]).size > d.dangerous.length ||
          Object.keys(why).length < d.dangerous.length,
      );
      const without = settled.length ? patients.filter((p) => !d.settled[p]) : [];
      if (strays.length || partly.length || without.length) {
        problems.error({
          ...where,
          code: 'differential-settled',
          message: strays.length
            ? `settled: has "${strays.join(', ')}", who is not one of the patients`
            : without.length
              ? `settled: says nothing about: ${without.join(', ')}`
              : `settled: does not match dangerous: for: ${partly.map(([p]) => p).join(', ')}`,
          fix: `for every patient, say what settled each of: ${d.dangerous.join(', ')}; or leave settled: out`,
        });
      }
      // One good way for every patient, that a learner could have taken: or for none.
      const modelled = Object.entries(d.model);
      const off = modelled.flatMap(([p, m]) => {
        const asks = [...m.back, ...m.clear];
        const bad = [
          ...(Object.hasOwn(d.patients, p) ? [] : ['is not one of the patients']),
          ...(d.diagnoses.includes(m.had) ? [] : [`had "${m.had}", which is not in diagnoses:`]),
          ...(d.dangerous.includes(m.exclude) ? [] : [`excludes "${m.exclude}", which is not in dangerous:`]),
          ...asks.filter((q) => !questions.includes(q)).map((q) => `asks "${q}", which can't be asked`),
          ...(new Set(asks).size < asks.length ? ['asks something twice'] : []),
          ...(asks.length > d.looks ? [`asks ${asks.length} things, with time for ${d.looks}`] : []),
          ...m.also
            .filter((x) => !d.given.includes(x) && !Object.hasOwn(d.tests, x))
            .map((x) => `also: has "${x}", which is in neither given: nor tests:`),
        ];
        return bad.map((x) => `${p} ${x}`);
      });
      const unmodelled = modelled.length ? patients.filter((p) => !d.model[p]) : [];
      if (off.length || unmodelled.length) {
        problems.error({
          ...where,
          code: 'differential-model',
          message: off.length ? `model: ${off.join('; ')}` : `model: says nothing about: ${unmodelled.join(', ')}`,
          fix: 'for every patient, give had:, back:, exclude: and clear:, using questions they could ask and no more than looks: allows; or leave model: out',
        });
      }
      // What mattered most is chosen from questions and tests together, so an id is one or the other.
      const both = Object.keys(d.tests).filter((t) => listed.includes(t));
      if (both.length) {
        problems.error({
          ...where,
          code: 'differential-tests',
          message: `tests: has ${both.join(', ')}, which is a question too`,
          fix: 'give the test an id of its own',
        });
      }
      for (const q of listed) {
        if (Object.hasOwn(findings, q)) continue;
        problems.error({
          ...where,
          code: 'unknown-finding',
          message: `question "${q}" is not in ${EXAMPLES.findings}`,
          fix: `use one of: ${Object.keys(findings).join(', ')}; or add it there, with where its figures come from`,
          example: EXAMPLES.findings,
        });
      }
      for (const [p, answers] of Object.entries(d.patients)) {
        const odd = [...listed.filter((q) => !answers[q]), ...Object.keys(answers).filter((q) => !listed.includes(q))];
        if (odd.length) {
          problems.error({
            ...where,
            code: 'differential-patients',
            message: `patient "${p}" does not answer the same questions as "${patients[0]}": ${odd.join(', ')}`,
            fix: 'give every patient an answer to every question, so what can be asked gives nothing away',
          });
        }
        for (const [q, mine] of Object.entries(answers)) {
          const known = findings[q];
          if (known && !Object.hasOwn(known.answers, mine.answer)) {
            problems.error({
              ...where,
              code: 'unknown-finding',
              message: `patient "${p}" answers "${q}" with "${mine.answer}", which is not one of its answers`,
              fix: `use one of: ${Object.keys(known.answers).join(', ')}; or add it in ${EXAMPLES.findings}`,
              example: EXAMPLES.findings,
            });
          }
          if (mine.obs && parsePairs(mine.obs).some((x) => !x.value)) {
            problems.error({
              ...where,
              code: 'tag-argument',
              message: `obs: "${mine.obs}" on "${q}" is not "name value; name value"`,
              fix: 'write it as in # obs:, e.g. HR 110',
            });
          }
        }
      }
    }
    for (const name of Object.keys(meta?.picks ?? {})) {
      if (!usedPicks.has(name)) {
        const source = read(yamlFile).split('\n');
        const line = source.findIndex((l) => new RegExp(`^\\s+${name}:`).test(l));
        problems.warn({
          code: 'unused-pick',
          file: yamlFile,
          line: line === -1 ? undefined : line + 1,
          message: `pick list "${name}" is never shown`,
          fix: `show it with "# pick: ${name}" at the end of a line in case.ink, or delete it`,
        });
      }
    }
    for (const [name, { file, pick }] of c.lists) {
      if (!usedLists.has(name)) {
        problems.warn({
          code: 'unused-list',
          file,
          message: `patient list "${name}" is never shown`,
          fix: `show it with "# list: ${name}" at the end of a line in case.ink, or delete the file`,
        });
      } else if (pick && !usedListPicks.has(name)) {
        problems.warn({
          code: 'unused-pick',
          file,
          message: `patient list "${name}" asks who to see first, but its first: is never shown`,
          fix: `ask it with "# pick: ${name}" at the end of a line in case.ink, or delete first:`,
        });
      }
    }
    for (const [name, { file }] of c.prescriptions) {
      if (!usedPads.has(name)) {
        problems.warn({
          code: 'unused-prescription',
          file,
          message: `prescription "${name}" is never shown`,
          fix: `show it with "# prescribe: ${name}" at the end of a line in case.ink, or delete the file`,
        });
      }
    }

    if (meta?.plan.length) {
      const source = read(yamlFile).split('\n');
      const planAt = source.findIndex((l) => /^plan:/.test(l));
      // Each item's drug, and the others it would count the same (or:), done the same way.
      const planDrugs = meta.plan.flatMap((p) => [
        p,
        ...(p.or ?? []).map((o) => ({ ...p, drug: o.drug, dose: o.dose, do: o.do ?? p.do })),
      ]);
      for (const p of planDrugs) {
        // An expert may start something no branch of the story does; anything else must be on the chart.
        if (knownMedicines.has(medicineKey(p.drug)) || p.do[0] === 'start') continue;
        const line = source.findIndex((l, i) => i > planAt && l.includes(`drug: ${p.drug}`));
        problems.error({
          code: 'unknown-medicine',
          file: yamlFile,
          line: line === -1 ? undefined : line + 1,
          message: `the plan says to ${p.do[0] ?? 'keep'} "${p.drug}", which is not on the medicines list`,
          fix: `use one of: ${[...new Set([...onRecord, ...startedWithDose, ...onPads])].join(', ')}; or, for a new medicine, begin with "do: start"`,
          example: `${EXAMPLES.case}case.yaml`,
        });
      }
      // An expert's dose must be one the learner can reach, from a pad or the story, or "Same" can never be earned.
      const storyDoses = collectTags(ink.json).flatMap((t) => {
        const parsed = parseTag(t.text);
        if (!parsed.ok || (parsed.tag.name !== 'start' && parsed.tag.name !== 'change') || !parsed.tag.arg) return [];
        const m = parseMedicineArg(parsed.tag.arg);
        return m.dose ? [{ drug: m.drug, dose: m.dose }] : [];
      });
      // A chart's outcome when a row differs: one of the outcomes of a chart the case shows.
      const charts = [...usedPads].flatMap((n) => c.prescriptions.get(n)?.prescription.chart ?? []);
      const chartOutcomes = new Set(charts.flatMap((ch) => ch.outcomes));
      for (const p of meta.plan) {
        const unknown = [...new Set(Object.values(p.else ?? {}))].filter((rx) => !charts.length || !chartOutcomes.has(rx));
        for (const rx of unknown) {
          const line = source.findIndex((l, i) => i > planAt && /^\s*else:/.test(l) && new RegExp(`\\b${rx}\\b`).test(l));
          problems.error({
            code: 'plan-else',
            file: yamlFile,
            line: line === -1 ? undefined : line + 1,
            message: charts.length
              ? `the plan's else: for "${p.drug}" leads to "${rx}", which is not an outcome of the medicines chart`
              : `the plan's else: for "${p.drug}" leads to "${rx}", but this case shows no medicines chart`,
            fix: charts.length
              ? `use one of: ${[...chartOutcomes].join(', ')}`
              : 'else: is for a medicines chart (a pad with chart:): show one, or delete else:',
            example: EXAMPLES.chart,
          });
        }
        for (const o of (p.or ?? []).filter((o) => o.rx && (!charts.length || !chartOutcomes.has(o.rx)))) {
          const line = source.findIndex((l, i) => i > planAt && l.includes(o.drug) && /\brx:/.test(l));
          problems.error({
            code: 'plan-else',
            file: yamlFile,
            line: line === -1 ? undefined : line + 1,
            message: charts.length
              ? `the plan's or: "${o.drug}" leads to "${o.rx}", which is not an outcome of the medicines chart`
              : `the plan's or: "${o.drug}" has rx: "${o.rx}", but this case shows no medicines chart`,
            fix: charts.length
              ? `use one of: ${[...chartOutcomes].join(', ')}`
              : 'rx: is for a medicines chart (a pad with chart:): show one, or delete rx:',
            example: EXAMPLES.chart,
          });
        }
      }
      for (const p of planDrugs) {
        if (p.dose === null) continue;
        // On a chart, a medicine changed, or started from its list, is written in the order pad's form: any order the
        // form can write is reachable, so the plan's must read as one.
        const onChart =
          charts.length > 0 &&
          (p.do.includes('change') ||
            [...usedPads].some((n) => {
              const pad = c.prescriptions.get(n)?.prescription;
              return pad?.chart && optionsFor(pad, 'drug', undefined).some((d) => medicineKey(d) === medicineKey(p.drug));
            }));
        if (onChart) {
          const order = parseOrder(p.dose);
          if (typeof order !== 'string') continue;
          const line = source.findIndex((l, i) => i > planAt && /^\s*dose:/.test(l) && l.includes(p.dose!));
          problems.error({
            code: 'unreachable-dose',
            file: yamlFile,
            line: line === -1 ? undefined : line + 1,
            message: `the plan's dose for "${p.drug}", "${p.dose}", is not one the chart's form can write, so no learner can match it`,
            fix: `${order}; e.g. "5 mg oral once a day"`,
            example: EXAMPLES.chart,
          });
          continue;
        }
        const reachable = [
          ...[...c.prescriptions.values()].flatMap(({ prescription }) =>
            optionsFor(prescription, 'drug', undefined).some((d) => medicineKey(d) === medicineKey(p.drug))
              ? writableDoses(prescription, p.drug)
              : [],
          ),
          ...storyDoses.filter((s) => medicineKey(s.drug) === medicineKey(p.drug)).map((s) => s.dose),
        ];
        if (reachable.some((d) => sameDose(d, p.dose!))) continue;
        const line = source.findIndex((l, i) => i > planAt && /^\s*dose:/.test(l) && l.includes(p.dose!));
        const some = [...new Set(reachable)].slice(0, 6);
        problems.error({
          code: 'unreachable-dose',
          file: yamlFile,
          line: line === -1 ? undefined : line + 1,
          message: `the plan's dose for "${p.drug}", "${p.dose}", is not one the learner can give, so they can never match it`,
          fix: some.length
            ? `write it as the pad or story writes it, e.g. ${some.map((d) => `"${d}"`).join(', ')}`
            : `put ${p.drug} on a pad, or give its dose in the story with "# start: ${p.drug}, <dose>"; or leave dose: out and discuss doses in why:`,
          example: `${EXAMPLES.case}case.yaml`,
        });
      }
      if (!compared) {
        problems.warn({
          code: 'unused-plan',
          file: yamlFile,
          line: planAt + 1,
          message: 'the plan is never shown',
          fix: 'show it at the debrief with "# compare" at the end of a line in case.ink, or delete plan:',
        });
      }
    }

    for (const [name, { file }] of c.reports) {
      if (!usedReports.has(name) && ink.json) {
        problems.warn({
          code: 'unused-report',
          file,
          message: `report "${name}" is never shown`,
          fix: `show it with "# report: ${name}" at the end of a line in case.ink, or delete the file`,
        });
      }
    }

    // Placement: Ink attaches a tag on its own line to the next line, so some tags must sit at a line's end.
    inkSource.split('\n').forEach((sourceLine, i) => {
      const ctx = tagContext(sourceLine);
      if (ctx.tagIndex === -1) return;
      for (const m of sourceLine
        .slice(ctx.tagIndex)
        .replace(/\/\/.*$/, '')
        .matchAll(/#\s*([a-z]+)/g)) {
        const name = m[1]!;
        if (!isTagName(name)) continue;
        const placement = TAGS[name].placement;
        const at = { code: 'tag-placement', file: inkFile, line: i + 1, example: EXAMPLES.tags };
        if (placement === 'line-end' && !ctx.content) {
          problems.error({
            ...at,
            message: `# ${name} is on a line of its own, so Ink would attach it to the next line of text`,
            fix: `move it to the end of the line it belongs to, like: ${TAGS[name].example}`,
          });
        }
        if (placement === 'choice' && !(ctx.isChoice && (!ctx.hasBrackets || ctx.inBrackets))) {
          problems.error({
            ...at,
            message: ctx.isChoice
              ? `# ${name} is outside the choice's [brackets], so it is not attached to the choice`
              : `# ${name} only works on a choice`,
            fix: `put it inside the square brackets, like: ${TAGS[name].example}`,
          });
        }
      }
    });

    // Observations reach the story, not only the case notes, which learners may keep folded. The demo is not clinical.
    if (!NON_CLINICAL.has(topic)) {
      for (const { line, missing } of obsOnlyInNotes(inkSource)) {
        problems.warn({
          code: 'obs-notes-only',
          file: inkFile,
          line,
          message: `${missing.join(', ')} ${missing.length === 1 ? 'reaches' : 'reach'} only the case notes, which learners may keep folded`,
          fix: `if ${missing.length === 1 ? 'it matters' : 'they matter'} to the decision, say ${missing.length === 1 ? 'it' : 'them'} in the scene too (e.g. "Her BP is 128/76."); if not, leave ${missing.length === 1 ? 'it' : 'them'} out`,
          example: `${EXAMPLES.case}case.ink`,
        });
      }
    }

    // A primer teaches first: the basics, before the cases. It has no outcome and no referral route, and it's foundation.
    if (meta?.kind === 'primer') {
      if (meta.tier !== 'foundation') {
        problems.error({
          code: 'primer-tier',
          file: yamlFile,
          line:
            read(yamlFile)
              .split('\n')
              .findIndex((l) => /^tier:/.test(l)) + 1 || undefined,
          message: `a primer is the basics before the cases, so it's foundation, not ${meta.tier}`,
          fix: 'set tier: foundation, or kind: case if it plays out a decision',
        });
      }
    }
    // Neither a primer nor exam practice plays out a decision, so neither has an outcome or a referral route.
    if (meta && meta.kind !== 'case') {
      const caseOnly = collectTags(ink.json).filter((t) => /^(outcome|scope)\s*:/.test(t.text));
      if (caseOnly.length) {
        problems.error({
          code: `${meta.kind}-outcome`,
          file: inkFile,
          message: `${meta.kind === 'primer' ? 'a primer' : 'exam practice'} has no outcome and no referral route, but this one has # ${caseOnly[0]!.text}`,
          fix: `take the tag out${meta.kind === 'primer' ? ', and answer its check-yourself questions in a # quiz' : ''}; or set kind: case in case.yaml if it plays out a decision`,
        });
      }
    }
    // Exam practice is a page built round a quiz.
    if (meta?.kind === 'practice' && !collectTags(ink.json).some((t) => /^quiz\s*:/.test(t.text))) {
      problems.error({
        code: 'practice-quiz',
        file: inkFile,
        message: 'exam practice shows its questions in a quiz, but this one has no # quiz',
        fix: 'add the questions under quizzes: in case.yaml and show them with # quiz: <id>, copying the example practice',
        example: `${EXAMPLES.practice}case.ink`,
      });
    }

    // Every case has a route where the right answer is "outside my scope, refer". A primer teaches; it doesn't decide.
    const referChoices = collectTags(ink.json).filter((t) => /^scope\s*:\s*refer$/.test(t.text)).length;
    if (meta && meta.kind === 'case' && meta.status !== 'draft' && referChoices === 0) {
      problems.error({
        code: 'no-refer-route',
        file: inkFile,
        message: 'this case has no choice marked # scope: refer',
        fix: 'add a route where the right answer is "outside my scope, refer", and mark its choice # scope: refer',
        example: `${EXAMPLES.case}case.ink`,
      });
    }

    // "Make one like this" is for authors, so it stays out of the cases learners play.
    if (meta?.make && !NON_CLINICAL.has(topic)) {
      problems.error({
        code: 'make-not-showcase',
        file: `${dir}/case.yaml`,
        message: 'make: is only for showcase cases; learners would see it at the end of this one',
        fix: 'take make: out of case.yaml',
      });
    }

    // Every clinical case beyond draft cites a source, so a learner can check what it teaches. The demo is not clinical.
    const citations =
      (meta?.refs.length ?? 0) + quizRefs.length + collectTags(ink.json).filter((t) => /^ref\s*:/.test(t.text)).length;
    if (meta && meta.status !== 'draft' && !NON_CLINICAL.has(topic) && citations === 0) {
      problems.error({
        code: 'no-refs',
        file: `${dir}/case.yaml`,
        message: 'this case cites no references',
        fix: 'list the guidance it follows under refs: in case.yaml, or tag the line it supports with # ref: <id> (ids from content/refs/)',
        example: `${EXAMPLES.case}case.yaml`,
      });
    }

    // Unreferenced knots: dead story nobody can reach.
    const referenced = referencedKnots(ink.json);
    for (const knot of knotNames(ink.json)) {
      if (!referenced.has(knot)) {
        problems.error({
          code: 'unreferenced-knot',
          file: inkFile,
          line: lineOfKnot(inkSource, knot),
          message: `knot "${knot}" is never diverted to, so no player can reach it`,
          fix: `add a choice or divert that leads to it (-> ${knot}), or delete it`,
        });
      }
    }

    // Clinical review dates.
    if (meta?.status === 'published' && meta.reviewed_on) {
      const due = addMonths(meta.reviewed_on, meta.review_interval_months);
      const left = daysBetween(today, due);
      c.review = { due, lapsed: left < 0, dueSoon: left >= 0 && left <= REVIEW_WARNING_DAYS };
      if (c.review.lapsed) {
        problems.warn({
          code: 'review-lapsed',
          file: yamlFile,
          message: `clinical review lapsed on ${due}; the case is withheld from the site until it is re-reviewed`,
          fix: 'review the case against current guidance, then update reviewer and reviewed_on',
        });
      } else if (c.review.dueSoon) {
        problems.warn({
          code: 'review-due',
          file: yamlFile,
          message: `clinical review due on ${due} (${left} days); after that the case is withheld from the site`,
          fix: 'review the case against current guidance, then update reviewer and reviewed_on',
        });
      }
    }
  }

  const realCases = cases.filter((c) => !c.isExample);
  const seen = new Map<string, string>();
  for (const c of realCases) {
    const other = seen.get(c.id);
    if (other) {
      problems.error({
        code: 'duplicate-id',
        file: c.dir,
        message: `case id "${c.id}" is also used by ${other}`,
        fix: 'case ids are unique across all topics: rename one of the folders',
      });
    }
    seen.set(c.id, c.dir);
  }
  const byId = new Map(realCases.map((c) => [c.id, c]));

  // ── Patients across cases ──────────────────────────────────────────────────
  // The NHS number says who a patient is: the same number, the same person, in every case. Two people never share a
  // full name by accident, and no case keeps the example's patient. `pnpm names` lists them all.
  const examplePatients = cases.flatMap((c) => (c.isExample && c.meta?.patient ? [c.meta.patient] : []));
  const patients = realCases
    .filter((c) => c.meta?.patient && !NON_CLINICAL.has(c.topic))
    .sort((a, b) => a.dir.localeCompare(b.dir))
    .map((c) => ({ c, p: c.meta!.patient!, file: `${c.dir}/case.yaml` }));
  const nameLine = (file: string) =>
    read(file)
      .split('\n')
      .findIndex((l) => /^\s+name:/.test(l)) + 1 || undefined;
  for (const [i, { p, file }] of patients.entries()) {
    if (examplePatients.some((e) => e.name === p.name || (p.nhs && e.nhs === p.nhs))) {
      problems.warn({
        code: 'example-patient',
        file,
        line: nameLine(file),
        message: `${p.name} (${p.nhs ?? 'no NHS number'}) is, or shares a name or number with, the example case's patient`,
        fix: 'give this case its own patient: a new name, and a new 999 test NHS number (`pnpm names` lists those in use)',
      });
    }
    for (const { c: o, p: q } of patients.slice(0, i)) {
      const same = Boolean(p.nhs && p.nhs === q.nhs);
      if (same && (p.name !== q.name || (p.sex && q.sex && p.sex !== q.sex))) {
        problems.error({
          code: 'patient-mismatch',
          file,
          line: nameLine(file),
          message: `NHS number ${p.nhs} is ${q.name}${q.sex ? ` (${q.sex})` : ''} in ${o.id}, but ${p.name}${p.sex ? ` (${p.sex})` : ''} here`,
          fix: `the same number is the same person: if it is them, use their name and sex; if not, give a new 999 test NHS number`,
        });
        break;
      }
      if (!same && p.name === q.name) {
        problems.warn({
          code: 'patient-name-reused',
          file,
          line: nameLine(file),
          message: `${p.name} is also the patient in ${o.id}, with ${q.nhs ? `NHS number ${q.nhs}` : 'no NHS number'}`,
          fix: `if it is the same person, give the same NHS number (${q.nhs ?? 'and one there'}); if not, choose another name`,
        });
        break;
      }
    }
  }

  // ── Pathways ───────────────────────────────────────────────────────────────
  const pathways: LoadedPathway[] = [];
  const pathwayFiles: { file: string; course: string; topic: string; isExample: boolean }[] = [];
  for (const course of listDirs(join(root, 'pathways'))) {
    for (const name of listFiles(join(root, 'pathways', course), '.yaml')) {
      pathwayFiles.push({ file: `pathways/${course}/${name}`, course, topic: basename(name, '.yaml'), isExample: false });
    }
  }
  if (existsSync(join(root, EXAMPLES.pathway))) {
    pathwayFiles.push({ file: EXAMPLES.pathway, course: '_examples', topic: 'pathway', isExample: true });
  }

  for (const { file, course, topic, isExample } of pathwayFiles) {
    const meta = parseYaml(root, file, pathwaySchema, problems, EXAMPLES.pathway);
    pathways.push({ course, topic, file, isExample, meta });
    if (!meta) continue;
    if (!isExample && !/^[a-z0-9-]+$/.test(course + topic)) {
      problems.error({
        code: 'pathway-id',
        file,
        message: `"${course}/${topic}" must be kebab-case`,
        fix: 'rename the folder or file using lowercase letters, numbers and hyphens',
      });
    }
    const lines = read(file).split('\n');
    meta.takeaways.forEach((t, i) => {
      // The line of the i-th "- text:" under takeaways:, near enough to find it.
      const start = lines.findIndex((l) => /^takeaways:/.test(l));
      const items = start < 0 ? [] : lines.map((l, n) => (n > start && /^\s*- /.test(l) ? n + 1 : 0)).filter(Boolean);
      const line = items[i];
      for (const r of t.refs) {
        if (!refs[r]) {
          problems.error({
            code: 'missing-ref',
            file,
            line,
            message: `takeaway ${i + 1} cites "${r}", which is not in content/refs/`,
            fix: `add "${r}" to content/refs/<topic>.yaml with its title, url and last_checked date, or fix the spelling`,
            example: EXAMPLES.refs,
          });
        } else if (meta.status === 'published') citedByPublished.add(r);
      }
      if (t.text.length > 140) {
        problems.warn({
          code: 'takeaway-long',
          file,
          line,
          message: `takeaway ${i + 1} runs to ${t.text.length} characters: a takeaway is one line to remember`,
          fix: 'cut it to one rule, under about 100 characters; the reason belongs in the case',
        });
      }
    });
    if (meta.takeaways.length > 7) {
      problems.warn({
        code: 'takeaways-many',
        file,
        line: lines.findIndex((l) => /^takeaways:/.test(l)) + 1,
        message: `${meta.takeaways.length} takeaways: more than 7 is hard to remember`,
        fix: 'keep the 5–7 that matter most',
      });
    }
    const lineOf = (caseId: string) => {
      const i = lines.findIndex((l) => new RegExp(`(^|[\\s\\[,-])${caseId}([\\s\\],]|$)`).test(l));
      return i === -1 ? undefined : i + 1;
    };
    const listed = new Set<string>();
    const targets: LoadedCase[] = []; // the cases that exist, in play order
    let caseBefore: string | null = null; // the first case listed, as against a primer
    let practiceBefore: string | null = null; // the first exam practice listed: only more practice may follow it
    for (const caseId of meta.cases) {
      const line = lineOf(caseId);
      if (listed.has(caseId)) {
        problems.error({ code: 'duplicate-case', file, line, message: `"${caseId}" is listed twice`, fix: 'remove one' });
      }
      listed.add(caseId);
      const target = isExample ? cases.find((c) => c.isExample && c.id === caseId) : byId.get(caseId);
      if (!target) {
        problems.error({
          code: 'unknown-case',
          file,
          line,
          message: `case "${caseId}" does not exist`,
          fix: `create it with \`pnpm new:case <topic>/${caseId}\`, or fix the spelling`,
          example: EXAMPLES.pathway,
        });
        continue;
      }
      targets.push(target);
      if (target.meta?.kind === 'primer' && caseBefore) {
        problems.error({
          code: 'primer-not-first',
          file,
          line,
          message: `"${caseId}" is a primer, the basics before the cases, but it comes after "${caseBefore}"`,
          fix: `move "${caseId}" to the top of the list`,
        });
      }
      if (target.meta?.kind === 'case') caseBefore ??= caseId;
      if (target.meta?.kind !== 'practice' && practiceBefore) {
        problems.error({
          code: 'practice-not-last',
          file,
          line,
          message: `"${caseId}" comes after "${practiceBefore}", which is exam practice, offered once the cases are done`,
          fix: `move "${practiceBefore}" to the end of the list`,
        });
      }
      if (target.meta?.kind === 'practice') practiceBefore ??= caseId;
      if (meta.status === 'review' && target.meta?.status === 'draft') {
        problems.error({
          code: 'pathway-draft-case',
          file,
          line,
          message: `this pathway is in review, so it deploys, but case "${caseId}" is a draft, which never does`,
          fix: `set "${caseId}" to status: review once it is ready for colleagues to try, or remove it from the list`,
        });
      }
      if (meta.status === 'published' && target.meta && target.meta.status !== 'published') {
        problems.error({
          code: 'pathway-unpublished-case',
          file,
          line,
          message: `this pathway is published but case "${caseId}" is ${target.meta.status}`,
          fix: `get "${caseId}" clinically reviewed and set status: published, or remove it from the list, or set this pathway to status: review (deployed by link, for peer review) or draft`,
        });
      }
    }
    checkTopicOutcomes(file, lines, meta, targets, lineOf, problems, read);
  }

  for (const refId of citedByPublished) {
    if (refs[refId] && !refs[refId].last_checked) {
      problems.warn({
        code: 'ref-unchecked',
        file: refFile.get(refId) ?? EXAMPLES.refs,
        message: `reference "${refId}" is cited by a published case but has never been checked`,
        fix: 'open the link, confirm it still says what cases cite it for, then set last_checked to today',
      });
    }
  }

  // ── Permanent ids ──────────────────────────────────────────────────────────
  const lockedCases = new Set(ids.cases);
  const lockedPathways = new Set(ids.pathways);
  const realPathways = pathways.filter((p) => !p.isExample);
  const pathwayKeys = new Set(realPathways.map((p) => `${p.course}/${p.topic}`));

  for (const c of realCases) {
    if (c.meta?.status === 'published' && !lockedCases.has(c.id)) {
      problems.error({
        code: 'id-not-locked',
        file: `${c.dir}/case.yaml`,
        message: `published case "${c.id}" is not recorded in content/ids.yaml`,
        fix: `add "- ${c.id}" under cases: in content/ids.yaml. Once published, an id is permanent`,
        example: EXAMPLES.ids,
      });
    }
  }
  for (const p of realPathways) {
    const key = `${p.course}/${p.topic}`;
    if (p.meta?.status === 'published' && !lockedPathways.has(key)) {
      problems.error({
        code: 'id-not-locked',
        file: p.file,
        message: `published pathway "${key}" is not recorded in content/ids.yaml`,
        fix: `add "- ${key}" under pathways: in content/ids.yaml. Once published, a pathway URL is permanent`,
        example: EXAMPLES.ids,
      });
    }
  }
  for (const caseId of lockedCases) {
    if (!byId.has(caseId) && !ids.aliases.cases[caseId]) {
      problems.error({
        code: 'id-removed',
        file: EXAMPLES.ids,
        message: `case "${caseId}" was published but no longer exists, so old links to it would break`,
        fix: `restore the case, or add "${caseId}: <new-id>" under aliases.cases in content/ids.yaml`,
      });
    }
  }
  for (const key of lockedPathways) {
    if (!pathwayKeys.has(key) && !ids.aliases.pathways[key]) {
      problems.error({
        code: 'id-removed',
        file: EXAMPLES.ids,
        message: `pathway "${key}" was published but no longer exists, so embedded links to it would break`,
        fix: `restore the pathway, or add "${key}: <course>/<topic>" under aliases.pathways in content/ids.yaml`,
      });
    }
  }
  for (const [from, to] of Object.entries(ids.aliases.cases)) {
    if (!byId.has(to)) {
      problems.error({
        code: 'alias',
        file: EXAMPLES.ids,
        message: `alias ${from} → ${to}: "${to}" does not exist`,
        fix: 'point the alias at an existing case',
      });
    }
    if (byId.has(from)) {
      problems.error({
        code: 'alias',
        file: EXAMPLES.ids,
        message: `alias source "${from}" is still a case`,
        fix: 'an alias is only for ids that no longer exist',
      });
    }
  }
  for (const [from, to] of Object.entries(ids.aliases.pathways)) {
    if (!pathwayKeys.has(to)) {
      problems.error({
        code: 'alias',
        file: EXAMPLES.ids,
        message: `alias ${from} → ${to}: "${to}" does not exist`,
        fix: 'point the alias at an existing pathway',
      });
    }
  }

  // ── Inline markup: **bold** and *italic* in story lines, captions, pearls and takeaways ─────────────────────────
  {
    const walk = (dir: string, ext: string): string[] =>
      !existsSync(join(root, dir))
        ? []
        : readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) =>
            e.isDirectory()
              ? e.name === 'reports' || e.name === 'prescriptions'
                ? []
                : walk(`${dir}/${e.name}`, ext)
              : e.name.endsWith(ext)
                ? [`${dir}/${e.name}`]
                : [],
          );
    const files = [
      ...walk('content/cases', '.ink'),
      ...walk('content/pearls', '.yaml'),
      ...walk('content/visuals', '.yaml'),
      ...walk('pathways', '.yaml'),
    ];
    for (const file of files) {
      read(file)
        .split('\n')
        .forEach((text, i) => {
          const line = text.trim();
          if (line.startsWith('//') || line.startsWith('#') || !strayMarks(line)) return;
          problems.warn({
            code: 'stray-markup',
            file,
            line: i + 1,
            message: 'a ** here is not closed, so it will show as typed',
            fix: 'close it with no space inside: api**Xa**ban for bold, *word* or _word_ for italic',
          });
        });
    }
  }

  return {
    content: {
      root,
      today,
      cases,
      asides,
      pearls,
      refs,
      ranges,
      conditions,
      findings,
      cast,
      formulary,
      medicines,
      visuals,
      media,
      ecgs,
      pathways,
      aliases: ids.aliases,
    },
    problems,
  };
}

/** Verbs that name no behaviour anyone could watch or assess: an outcome starting with one says too little. */
const VAGUE_VERBS = ['understand', 'know', 'be aware', 'appreciate', 'have knowledge', 'learn about', 'be familiar'];

/**
 * Verbs whose activity the engine can see in a case: an outcome starting with one, served by no case that has the
 * learner do it, is out of line with its cases (constructive alignment). Other verbs are left to the reviewer.
 */
const VERB_ACTIVITY: { verb: RegExp; tag: RegExp; doing: string; building: string }[] = [
  { verb: /^calculat/i, tag: /#\s*widget:/, doing: 'calculate', building: 'a calculator (# widget:)' },
  { verb: /^prescrib/i, tag: /#\s*prescribe:/, doing: 'prescribe', building: 'a prescription pad (# prescribe:)' },
];

/**
 * A pathway's topic outcomes against its cases: each outcome served by a case, each case serving an outcome, and each
 * worded as something a learner does. A pathway without any yet is left alone (pnpm topic asks for them), and its
 * cases may keep module codes.
 */
function checkTopicOutcomes(
  file: string,
  lines: string[],
  meta: PathwayYaml,
  targets: LoadedCase[],
  lineOf: (caseId: string) => number | undefined,
  problems: Problems,
  read: (file: string) => string,
) {
  const start = lines.findIndex((l) => /^outcomes:/.test(l));
  if (!meta.outcomes.length) return; // pnpm topic asks for them
  const outcomeLine = (id: string) => {
    const i = lines.findIndex((l, n) => n > start && new RegExp(`^\\s*-?\\s*id:\\s*${id}\\s*$`).test(l));
    return i === -1 ? undefined : i + 1;
  };
  const ids = meta.outcomes.map((o) => o.id);
  const seen = new Set<string>();
  for (const o of meta.outcomes) {
    if (seen.has(o.id)) {
      problems.error({
        code: 'duplicate-outcome',
        file,
        line: outcomeLine(o.id),
        message: `outcome ${o.id} is listed twice`,
        fix: 'give each outcome its own id',
      });
    }
    seen.add(o.id);
    const vague = VAGUE_VERBS.find((v) => o.text.toLowerCase().startsWith(v));
    if (vague) {
      problems.warn({
        code: 'outcome-vague',
        file,
        line: outcomeLine(o.id),
        message: `${o.id} starts with "${o.text.split(' ').slice(0, vague.split(' ').length).join(' ')}", which names nothing a learner does that anyone could see`,
        fix: 'a nudge, not a rule: what would a learner do to show it? Try identify, interpret, calculate, select, explain, counsel or weigh up',
      });
    }
  }
  if (meta.outcomes.length > 8) {
    problems.warn({
      code: 'outcomes-many',
      file,
      line: start + 1,
      message: `${meta.outcomes.length} topic outcomes: more than 8 is more than one topic can serve well`,
      fix: 'merge the ones that overlap, or split the topic',
    });
  }

  // A case that didn't load has its own error; coverage would only add noise.
  if (targets.some((t) => !t.meta)) return;
  const practice = practiceStart(targets.map((t) => ({ kind: t.meta?.kind ?? 'case' })));
  const main = stretchStart(targets.slice(0, practice).map((t) => ({ tier: t.meta?.tier ?? 'core' })));
  const servedBy = new Map<string, number[]>(ids.map((id) => [id, []]));
  targets.forEach((t, i) => {
    if (!t.meta) return;
    const yamlFile = `${t.dir}/case.yaml`;
    const line =
      read(yamlFile)
        .split('\n')
        .findIndex((l) => /^outcomes:/.test(l)) + 1 || undefined;
    for (const code of t.meta.outcomes) {
      if (servedBy.has(code)) servedBy.get(code)!.push(i);
      else {
        problems.error({
          code: 'unknown-topic-outcome',
          file: yamlFile,
          line,
          message: `"${code}" is not one of the topic outcomes in ${file} (${ids.join(', ')})`,
          fix: /^LO/i.test(code)
            ? `module codes now go on the pathway's topic outcomes, under serves:; here, cite the topic outcomes this case serves, e.g. outcomes: [${ids.slice(0, 2).join(', ')}]`
            : `use one of ${ids.join(', ')}, or add it to the pathway's outcomes:`,
        });
      }
    }
    if (!t.meta.outcomes.some((c) => servedBy.has(c))) {
      problems.error({
        code: 'case-no-outcome',
        file,
        line: lineOf(t.id),
        message: `"${t.id}" serves none of this topic's outcomes`,
        fix: `cite the ones it serves in ${yamlFile}, outcomes: [${ids[0]}]; if it serves none, ask whether it belongs in this topic, or whether the outcomes have fallen behind the cases`,
      });
    }
  });
  for (const o of meta.outcomes) {
    const served = servedBy.get(o.id)!;
    const activity = VERB_ACTIVITY.find((a) => a.verb.test(o.text));
    if (!activity || !served.length || served.some((i) => activity.tag.test(targets[i]!.inkSource))) continue;
    problems.warn({
      code: 'outcome-not-practised',
      file,
      line: outcomeLine(o.id),
      message: `${o.id} says learners ${activity.doing}, but none of the cases that serve it has them ${activity.doing}`,
      fix: `add ${activity.building} to a case that serves ${o.id}, or reword the outcome to say what the cases have learners do`,
    });
  }
  for (const [id, served] of servedBy) {
    if (!served.length) {
      problems.error({
        code: 'outcome-unserved',
        file,
        line: outcomeLine(id),
        message: `no case serves ${id}`,
        fix: `cite ${id} in the outcomes: of each case that teaches it; if none does, write one, or drop the outcome`,
      });
    } else if (served.every((i) => i >= main)) {
      problems.warn({
        code: 'outcome-only-optional',
        file,
        line: outcomeLine(id),
        message: `only cases a learner can skip serve ${id} (going further, or exam practice)`,
        fix: `serve it in a main case too, or ask whether it is an outcome for everyone`,
      });
    }
  }
}

/**
 * Each `# obs:` whose values the story never says: not on its own line, nor in the scene's text after it (up to the
 * next choice, knot or divert). A value counts as said when its numbers appear ("BP 128/76" → 128/76), or, with no
 * numbers, its words ("Display SERVICE" → SERVICE).
 */
export function obsOnlyInNotes(inkSource: string): { line: number; missing: string[] }[] {
  const lines = inkSource.split('\n');
  const textOf = (l: string) =>
    l
      .replace(/\/\/.*$/, '')
      .split('#')[0]!
      .trim();
  const out: { line: number; missing: string[] }[] = [];
  lines.forEach((sourceLine, i) => {
    const m = /#\s*obs\s*:([^#]*)/.exec(sourceLine.replace(/\/\/.*$/, ''));
    if (!m) return;
    let scene = textOf(sourceLine);
    for (const next of lines.slice(i + 1)) {
      const t = next.trim();
      if (/^(\*|\+|=|->|<-)/.test(t)) break;
      if (t.startsWith('//')) continue;
      scene += ' ' + textOf(next);
    }
    const said = scene.toLowerCase();
    const missing = m[1]!
      .split(';')
      .map((v) => v.trim())
      .filter(Boolean)
      .filter((v) => {
        const numbers = v.match(/\d+(?:[.,/]\d+)*/g);
        const words = numbers ? numbers : v.split(/\s+/).slice(1);
        return !words.every((w) => said.includes(w.toLowerCase()));
      });
    if (missing.length) out.push({ line: i + 1, missing });
  });
  return out;
}
