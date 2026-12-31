/**
 * The gate. Turns checked content into the JSON the player loads.
 * Published, in-date cases deploy, and cases in review (bannered in the player): each at its own address (4271/), and in
 * the pathways that list it. Drafts never do. A review pathway stays off the home page: colleagues get its link.
 */
import { FRAMEWORKS, parseCompetency } from './competencies.ts';
import {
  casePagePath,
  casePath,
  FRAMEWORK_IDS,
  medicinePagePath,
  pathwayPath,
  type CaseFile,
  type InReview,
  type ManifestCase,
  type PathwayManifest,
  type Ref,
  type SiteIndex,
} from '../../engine/src/manifest.ts';
import { idealWeight } from '../../engine/src/player/questions/calculator.ts';
import { medicineKey, parseBedside, parseMedicineArg, parsePairs, parseTag, parseVisualArg } from '../../engine/src/tags.ts';
import { CASE_ID } from './case-ids.ts';
import type { Content, LoadedCase } from './loaded-content.ts';
import { catalogue } from './catalogue.ts';
import { authoredHtml } from './markdown.ts';
import { learnerSearch } from './medicines.ts';
import { optionsFor } from '../../engine/src/player/prescribing/prescription-pad.ts';
import { formularyPages } from './formulary-pages.ts';
import { drawnPath, ecgPath, mediaPath } from './media.ts';
import { DIFFERENTIAL_TAGS, resolveDifferential } from './differentials.ts';
import { NON_CLINICAL } from './checks/context.ts';
import { collectTags, compileInk, stagesOf, storyMap } from './ink.ts';

export interface BuildOptions {
  /** Local preview of everything, watermarked. Never used for a deploy. */
  drafts: boolean;
}

export interface BuiltContent {
  /** Site-relative path → file contents. */
  files: Map<string, string>;
  /** Site-relative path → an image to copy there, repository-relative: only those a deployed case shows. */
  media: Map<string, string>;
  /** Pathway page paths, e.g. v1/demo/hello/ */
  pages: string[];
  /** Each case's own page, e.g. 4271/ */
  casePages: string[];
  /** Each medicine's own page, e.g. formulary/apixaban/ */
  medicinePages: string[];
  redirects: { from: string; to: string }[];
  /** Case ids that exist in the repo but were not deployed. */
  withheld: { id: string; title: string }[];
}

/** A reference as the player shows it: a link or, for the BNF, a name alone. */
const refOf = (ref: { title: string; url?: string | undefined }): Ref => ({ title: ref.title, url: ref.url ?? null });

/** A synthetic pathway listing every case, for previewing with --drafts. */
export const ALL_CASES = { course: 'drafts', topic: 'all-cases' };

/** A synthetic case in that pathway: every visual, at every step, to browse by eye. */
export const GALLERY_ID = 'visual-gallery';

/** Where a showcase case's files can be read and copied from. */
const REPO = 'https://github.com/transilluminate/casebook';

/**
 * The frameworks a pathway's cases cite, and in each the competencies they practise, named, in the framework's order,
 * each with the cases that cite it (in the pathway's order) and the statements each case cites. A case that cites the
 * competency whole has none.
 */
function frameworksOf(cases: LoadedCase[]): PathwayManifest['frameworks'] {
  const cited = cases.map((c) => ({
    title: c.meta?.title ?? '',
    codes: (c.meta?.competencies ?? []).flatMap((code) => parseCompetency(code) ?? []),
  }));
  const byStatement = (a: string, b: string) => Number(a.split('.')[1]) - Number(b.split('.')[1]);
  const used = FRAMEWORK_IDS.filter((id) => cited.some((c) => c.codes.some((p) => p.framework === id)));
  return used.map((id) => {
    const f = FRAMEWORKS[id];
    const items = Object.keys(f.competencies).filter((item) =>
      cited.some((c) => c.codes.some((p) => p.framework === id && p.item === item)),
    );
    return {
      id,
      prefix: f.prefix,
      name: f.name,
      citation: f.citation,
      url: f.url,
      competencies: items.map((item) => {
        const code = `${f.prefix}-${item}`;
        const mine = (c: (typeof cited)[number]) => c.codes.filter((p) => p.competency === code);
        return {
          code,
          item,
          name: f.competencies[item]!.name,
          cases: cited
            .filter((c) => mine(c).length > 0)
            .map((c) => ({
              title: c.title,
              statements: [...new Set(mine(c).flatMap((p) => p.statement ?? []))].sort(byStatement),
            })),
        };
      }),
    };
  });
}

/**
 * A case's medicines, as dm+d medicines (VTMs): those on its record, in its plan (and its or:), on its pads, and any
 * the story starts, finds, changes, holds or stops. A product counts as its medicine; a bare name, as the medicine it names. One
 * dm+d doesn't know is left out: `pnpm check` has its say on names elsewhere.
 */
export function caseMedicines(content: Pick<Content, 'formulary'>, c: LoadedCase): { code: string; name: string }[] {
  const f = content.formulary;
  if (!f || !c.meta) return [];
  const byName = new Map([...f.vtms].map(([code, name]) => [medicineKey(name), code]));
  const told = c.ink.json
    ? collectTags(c.ink.json).flatMap((t) => {
        const parsed = parseTag(t.text);
        const acts = ['start', 'found', 'change', 'hold', 'stop'];
        return parsed.ok && acts.includes(parsed.tag.name) && parsed.tag.arg ? [parseMedicineArg(parsed.tag.arg).drug] : [];
      })
    : [];
  const names = [
    ...c.meta.medicines.map((m) => m.drug),
    ...c.meta.plan.flatMap((p) => [p.drug, ...(p.or ?? []).map((o) => o.drug)]),
    ...[...c.prescriptions.values()].flatMap(({ prescription }) => optionsFor(prescription, 'drug', undefined)),
    ...told,
    ...c.meta.mentions,
  ];
  const codes = new Set(names.flatMap((n) => f.vtmOf.get(n) ?? byName.get(medicineKey(n)) ?? []));
  return [...codes]
    .flatMap((code) => (f.vtms.has(code) ? [{ code, name: f.vtms.get(code)! }] : []))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function buildContent(content: Content, { drafts }: BuildOptions): BuiltContent {
  const files = new Map<string, string>();
  const pages: string[] = [];
  const casePages: string[] = [];
  const deployed = new Set<string>();
  const json = (value: unknown) => JSON.stringify(value);

  const byId = new Map(content.cases.filter((c) => !c.isExample).map((c) => [c.id, c]));
  const deployable = (c: LoadedCase) =>
    drafts || (c.meta?.status === 'published' && !c.review?.lapsed) || c.meta?.status === 'review';

  const entry = (c: LoadedCase): ManifestCase => ({
    id: c.id,
    title: c.meta!.title,
    tier: c.meta!.tier,
    kind: c.meta!.kind,
    est_minutes: c.meta!.est_minutes,
    status: c.meta!.status === 'published' && c.review?.lapsed && !drafts ? 'under-review' : c.meta!.status,
    review_due: c.review?.due ?? null,
    conditions: c.meta!.conditions.flatMap((id) => (content.conditions[id] ? [{ id, name: content.conditions[id] }] : [])),
    medicines: caseMedicines(content, c),
  });

  for (const c of byId.values()) {
    if (!c.meta || !c.ink.json || (c.meta.status === 'draft' && !drafts)) continue;
    if (deployable(c)) {
      deployed.add(c.id);
      files.set(casePath(c.id), json(caseFile(content, c)));
    }
    // A case whose review has lapsed keeps its page, which says so: a Canvas page may be showing it.
    const path = casePagePath(c.id);
    const alone: PathwayManifest = {
      schema: 1,
      path,
      title: c.meta.title,
      summary: '',
      status: c.meta.status,
      cases: [entry(c)],
      takeaways: [],
      frameworks: [],
      aliases: content.aliases.cases,
    };
    files.set(`${path}manifest.json`, json(alone));
    casePages.push(path);
  }

  const index: SiteIndex = { schema: 1, pathways: [] };
  const emitPathway = (course: string, topic: string, meta: Omit<PathwayManifest, 'schema' | 'path' | 'aliases'>) => {
    const path = pathwayPath(course, topic);
    const manifest: PathwayManifest = { schema: 1, path, aliases: content.aliases.cases, ...meta };
    files.set(`${path}manifest.json`, json(manifest));
    pages.push(path);
    // In review, it is reached by its link alone: the home page lists what is ready for teaching.
    if (drafts || meta.status === 'published')
      index.pathways.push({ course, topic, title: meta.title, summary: meta.summary, status: meta.status, path });
  };

  for (const p of content.pathways) {
    if (p.isExample || !p.meta) continue;
    if (!drafts && p.meta.status === 'draft') continue;
    const listed = p.meta.cases
      .map(({ id }) => byId.get(id))
      .filter((c): c is LoadedCase => !!c?.meta && (drafts || c.meta.status !== 'draft'));
    emitPathway(p.course, p.topic, {
      title: p.meta.title,
      summary: p.meta.summary,
      status: p.meta.status,
      cases: listed.map(entry),
      frameworks: frameworksOf(listed),
      takeaways: p.meta.takeaways.map((t) => ({
        text: t.text,
        refs: t.refs.flatMap((r) => (content.refs[r] ? [refOf(content.refs[r])] : [])),
      })),
    });
  }

  if (drafts) {
    const all = content.cases.filter((c) => c.meta && c.ink.json);
    for (const c of all) if (c.isExample) files.set(casePath(c.id), json(caseFile(content, c)));
    const gallery = galleryFile(content);
    if (gallery) files.set(casePath(GALLERY_ID), json(gallery));
    emitPathway(ALL_CASES.course, ALL_CASES.topic, {
      title: 'All cases (drafts preview)',
      summary: 'Every case in the repo, whatever its status, and a gallery of every visual. Only with pnpm dev --drafts.',
      status: 'draft',
      takeaways: [],
      frameworks: [],
      cases: [
        ...all.map(entry),
        ...(gallery
          ? [
              {
                id: GALLERY_ID,
                title: gallery.title,
                tier: 'foundation' as const,
                kind: 'case' as const,
                est_minutes: 1,
                status: 'draft' as const,
                review_due: null,
                conditions: [],
                medicines: [],
              },
            ]
          : []),
      ],
    });
  }

  // The medicines to search, once, if any case here has a searchable pad.
  const uses = (path: string) => [...files.values()].some((f) => f.includes(`"formulary":"${path}"`));
  if (content.formulary && uses(content.formulary.path)) files.set(content.formulary.path, json(content.formulary.names));
  // An order pad searches the learner formulary only: the medicines the course has written up.
  const learner = learnerSearch(content.medicines);
  if (uses(learner.path)) files.set(learner.path, json(learner.names));

  files.set('pathways.json', json(index));
  files.set('in-review.json', json(inReview(content)));

  const judged = formularyPages(
    content,
    [...byId.values()].filter((c) => deployed.has(c.id)),
    drafts,
  );
  files.set('formulary.json', json(judged.index));
  for (const [path, medicine] of judged.files) files.set(path, json(medicine));

  const redirects = [
    ...Object.entries(content.aliases.pathways).map(([from, to]) => ({ from: `v1/${from}/`, to: `v1/${to}/` })),
    // A retired case's number leads to what replaced it, if that has a page. The names cases had before never had one.
    ...Object.entries(content.aliases.cases)
      .map(([from, to]) => ({ from: casePagePath(from), to: casePagePath(to) }))
      .filter(({ from, to }) => CASE_ID.test(from.slice(0, -1)) && casePages.includes(to)),
  ];

  const withheld = content.cases
    .filter((c) => !c.isExample && !deployed.has(c.id))
    .map((c) => ({ id: c.id, title: c.meta?.title ?? c.folder }));

  // The images deployed cases show, and nothing else.
  const media = new Map<string, string>();
  for (const [id, m] of content.media) {
    const path = mediaPath(id, m);
    if (![...files.values()].some((f) => f.includes(`"src":"${path}"`))) continue;
    media.set(path, m.path);
    if (m.drawn) media.set(drawnPath(id, m)!, m.drawn.path);
  }
  for (const [id, e] of content.ecgs) {
    const path = ecgPath(id, e);
    if ([...files.values()].some((f) => f.includes(`"src":"${path}"`))) media.set(path, e.path);
  }

  const medicinePages = judged.index.medicines.map((m) => medicinePagePath(m.id));
  return { files, media, pages, casePages, medicinePages, redirects, withheld };
}

/** What is out for review: pathways in review with their cases, then the cases in review that none of those lists. */
function inReview(content: Content): InReview {
  const byId = new Map(content.cases.filter((c) => !c.isExample && c.meta?.status === 'review').map((c) => [c.id, c.meta!]));
  const entry = (id: string) => {
    const meta = byId.get(id);
    return meta ? [{ id, title: meta.title, tier: meta.tier, est_minutes: meta.est_minutes }] : [];
  };
  const pathways = content.pathways
    .filter((p) => !p.isExample && p.meta?.status === 'review')
    .map((p) => ({
      title: p.meta!.title,
      summary: p.meta!.summary,
      path: pathwayPath(p.course, p.topic),
      cases: p.meta!.cases.flatMap((c) => entry(c.id)),
    }));
  const listed = new Set(pathways.flatMap((p) => p.cases.map((c) => c.id)));
  const others = [...byId.keys()].filter((id) => !listed.has(id)).flatMap(entry);
  return { schema: 1, pathways, cases: others.sort((a, b) => a.title.localeCompare(b.title)) };
}

/** One case, bundled with only the asides, pearls and references it uses. */
export function caseFile(content: Content, c: LoadedCase): CaseFile {
  const meta = c.meta!;
  const file: CaseFile = {
    schema: 1,
    id: c.id,
    title: meta.title,
    status: meta.status,
    kind: meta.kind,
    formulary: null,
    ink: c.ink.json,
    speakers: Object.fromEntries(
      Object.entries(meta.speakers).map(([id, label]) => {
        const member = label === 'cast' ? content.cast[id] : undefined;
        return [id, member ? `${member.called}, ${member.role}` : label];
      }),
    ),
    asides: {},
    pearls: {},
    refs: {},
    caseRefs: meta.refs,
    stages: stagesOf(c.inkSource),
    map: storyMap(c.ink.json, c.inkSource),
    patient: meta.patient ?? null,
    reports: {},
    visuals: {},
    medicines: meta.medicines,
    plan: meta.plan,
    prescriptions: {},
    picks: {},
    lists: {},
    images: {},
    quizzes: {},
    calculators: {},
    versions: Object.entries(meta.versions ?? {}).map(([id, label]) => ({ id, label })),
    ...(meta.random && { random: true as const }),
    ...(meta.twelve_lead && { twelveLead: true as const }),
    ...(meta.marks_at_end && { marksAtEnd: true as const }),
    ...(!NON_CLINICAL.has(c.topic) &&
      collectTags(c.ink.json).some((t) => /^outcome\s*:\s*harm$/.test(t.text.trim())) && { endsBadly: true as const }),
    ...(meta.prebrief && { prebrief: { ...meta.prebrief, minutes: meta.est_minutes } }),
    ...(meta.make && { make: { ask: `${meta.make} Follow how ${c.dir}/ does it.`, files: `${REPO}/tree/main/${c.dir}` } }),
  };
  const addRef = (id: string) => {
    const ref = content.refs[id];
    if (ref) file.refs[id] = refOf(ref);
  };
  meta.refs.forEach(addRef);
  for (const tag of collectTags(c.ink.json)) {
    const parsed = parseTag(tag.text);
    if (parsed.ok && parsed.tag.name === 'prealert' && meta.prealert) file.prealert = meta.prealert;
    if (!parsed.ok || !parsed.tag.arg) continue;
    const { name, arg } = parsed.tag;
    if (name === 'ref') addRef(arg);
    if (name === 'why') {
      const aside = content.asides.get(arg);
      if (aside) {
        file.asides[arg] = { title: aside.title, html: authoredHtml(aside.body), refs: aside.refs };
        aside.refs.forEach(addRef);
      }
    }
    if (name === 'pearl') {
      const pearl = content.pearls.get(arg);
      if (pearl) {
        file.pearls[arg] = { title: pearl.title, fact: pearl.fact, flavour: pearl.flavour, refs: pearl.refs };
        pearl.refs.forEach(addRef);
      }
    }
    if (name === 'visual') {
      const { id } = parseVisualArg(arg);
      const visual = content.visuals.get(id);
      if (visual) file.visuals[id] = visual.visual;
    }
    if (name === 'prescribe') {
      const pad = c.prescriptions.get(arg);
      if (pad) file.prescriptions[arg] = pad.prescription;
      if (pad?.prescription.searchable && content.formulary)
        file.formulary = pad.prescription.order ? learnerSearch(content.medicines).path : content.formulary.path;
    }
    if (name === 'pick') {
      // case.yaml's, or a patient list's "who do you see first?", by the list's name.
      const pick = meta.picks[arg] ?? c.lists.get(arg)?.pick;
      if (pick) file.picks[arg] = pick;
    }
    if (DIFFERENTIAL_TAGS.has(name)) {
      const mine = meta.differentials[arg];
      if (mine && !file.differentials?.[arg]) {
        const d = resolveDifferential(mine, content.findings, content.conditions);
        (file.differentials ??= {})[arg] = d;
        for (const q of d.questions)
          for (const a of Object.values(q.answers)) Object.values(a.shifts).forEach((s) => addRef(s.ref));
      }
    }
    if (name === 'image' || name === 'spot') {
      const m = content.media.get(arg);
      if (m) file.images[arg] = { ...m.image, src: mediaPath(arg, m), drawn: drawnPath(arg, m) };
    }
    const bedside = name === 'bedside' ? parseBedside(arg) : null;
    if (bedside && typeof bedside !== 'string') {
      file.bedside = true;
      if (bedside.co2) file.capnograph = true;
    }
    const ecg = name === 'ecg' || name === 'monitor' ? arg : bedside && typeof bedside !== 'string' ? bedside.ecg : null;
    if (ecg) {
      const e = content.ecgs.get(ecg);
      if (e) (file.ecgs ??= {})[ecg] = { ...e.ecg, src: ecgPath(ecg, e) };
    }
    if (name === 'labs') {
      for (const { name: test } of parsePairs(arg)) {
        // The first of the name: "pH" is a blood gas before it is a urine dip, as ranges.yaml is ordered.
        const range = Object.values(content.ranges).find((r) => r.name.toLowerCase() === test.toLowerCase());
        if (range)
          (file.labRanges ??= {})[test.toLowerCase()] = {
            ...{ low: range.low ?? null, high: range.high ?? null, normal: range.normal ?? null },
            unit: range.unit ?? '',
          };
      }
    }
    if (name === 'list') {
      const list = c.lists.get(arg);
      if (list) file.lists[arg] = list.list;
    }
    if (name === 'quiz') {
      const quiz = meta.quizzes[arg];
      if (quiz) {
        file.quizzes[arg] = quiz;
        quiz.questions.forEach((q) => q.refs.forEach(addRef));
      }
    }
    if (name === 'widget') {
      const calc = meta.calculators[arg];
      const { age, sex } = meta.patient ?? {};
      if (calc && age !== undefined && sex !== undefined) {
        const height = calc.height ?? null;
        file.calculators[arg] = {
          formula: calc.formula,
          title: calc.title,
          age,
          sex,
          weight: calc.weight,
          height,
          ideal: height === null ? null : idealWeight(sex, height),
          creatinine: calc.creatinine,
          egfr: calc.egfr ?? null,
          use: calc.use,
          why: calc.why ?? null,
        };
      }
    }
    if (name === 'report') {
      const report = c.reports.get(arg);
      if (report) file.reports[arg] = report.report;
    }
  }
  return file;
}

/** The gallery: a list of every visual by subject; each leads to a scene showing it at every step. */
export function galleryFile(content: Content): CaseFile | null {
  const entries = catalogue(content);
  if (!entries.length) return null;
  // Titles go into Ink, so anything Ink reads as markup is dropped.
  const plain = (s: string) =>
    s
      .replace(/[[\]{}#|<>~]|\/\/|->/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  const knot = (id: string) => `v_${id.replace(/-/g, '_')}`;
  const source = [
    '-> start',
    '=== start ===',
    'Every visual in content/visuals/, by subject. Choose one to see it at every step. pnpm visuals lists them too.',
    ...entries.map((e) => `+ [${e.subject}: ${plain(e.title)} (${e.id})] -> ${knot(e.id)}`),
    ...entries.flatMap((e) => [
      `=== ${knot(e.id)} ===`,
      `${plain(e.title)}. A ${e.kind}, in ${e.file}. Used by: ${e.usedBy.join(', ') || 'no case yet'}.`,
      ...e.steps.map((s) => `Step ${s}: # visual: ${e.id} ${s}`),
      '+ [Back to the list] -> start',
    ]),
  ].join('\n');
  const ink = compileInk(source, 'gallery.ink');
  if (!ink.json) throw new Error(`the visual gallery did not compile: ${JSON.stringify(ink.errors)}`);
  return {
    schema: 1,
    id: GALLERY_ID,
    title: 'Visual gallery',
    status: 'draft',
    kind: 'case',
    formulary: null,
    ink: ink.json,
    speakers: {},
    asides: {},
    pearls: {},
    refs: {},
    caseRefs: [],
    stages: [],
    map: storyMap(ink.json, source),
    patient: null,
    reports: {},
    visuals: Object.fromEntries(entries.map((e) => [e.id, content.visuals.get(e.id)!.visual])),
    medicines: [],
    plan: [],
    prescriptions: {},
    picks: {},
    lists: {},
    images: {},
    quizzes: {},
    calculators: {},
    versions: [],
  };
}
