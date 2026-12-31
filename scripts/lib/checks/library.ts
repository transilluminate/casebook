import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import type { Visual } from '../../../engine/src/manifest.ts';
import { loadFormulary } from '../formulary.ts';
import type { LoadedAside } from '../loaded-content.ts';
import { loadEcgs, loadMedia, loadRhythms } from '../media.ts';
import { ICD11, loadMedicines } from '../medicines.ts';
import { EXAMPLES, type Problems } from '../problems.ts';
import {
  asideFrontmatter,
  pearlSchema,
  rangesSchema,
  conditionsSchema,
  icd11Schema,
  findingsSchema,
  castSchema,
  refsSchema,
  visualSchema,
} from '../schemas.ts';
import { resolveVisual } from '../visuals.ts';
import { parseYaml, splitFrontmatter } from '../yaml.ts';
import { type Library, listFiles } from './context.ts';
import type { z } from 'zod';

/**
 * Folders for content/visuals/, so thousands stay findable: our own subjects, in plain words. Add one here when a visual
 * needs it. Ids stay unique across them all, so a case's # visual: never names a folder and moving a file breaks nothing.
 */
export const VISUAL_SUBJECTS = [
  'principles', // what crosses subjects: how the body handles a medicine, and what a medicine does to the body
  'blood-and-clotting',
  'brain-and-nerves',
  'breathing',
  'gut-and-liver',
  'heart-and-circulation',
  'hormones-and-diabetes',
  'infection',
  'kidneys-and-fluids',
  'pain',
  'demo',
] as const;

/** Reads and checks the files cases share: references, asides, pearls, visuals, images, medicines and the rest. */
export function loadLibrary(root: string, today: string, problems: Problems): Library {
  const read = (file: string) => readFileSync(join(root, file), 'utf8');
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
  const icd11 = existsSync(join(root, ICD11)) ? (parseYaml(root, ICD11, icd11Schema, problems)?.codes ?? {}) : {};
  const medicines = loadMedicines(root, problems, formulary ? inFormulary : null, formulary ?? undefined, { conditions, icd11 });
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
  // And arrest rhythms, one lead, for a bedside monitor: content/media/rhythm/<id>/.
  for (const [id, r] of loadRhythms(root, problems, (id) => media.has(id) || ecgs.has(id))) ecgs.set(id, r);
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
        fix: `use one of: ${VISUAL_SUBJECTS.join(', ')}; or add a subject to VISUAL_SUBJECTS in scripts/lib/checks/library.ts`,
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

  return {
    root,
    today,
    problems,
    read,
    refs,
    refFile,
    checkRef,
    citedByPublished,
    ranges,
    conditions,
    findings,
    cast,
    formulary,
    inFormulary,
    medicines,
    icd11,
    asides,
    pearls,
    visuals,
    media,
    ecgs,
  };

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
    return { ...meta, body: parts.body.replace(/<!--[^]*?-->\s*/g, '') };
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
}

/** Every reference a published case cites has been read by a person. Once all the cases are loaded. */
export function checkRefsChecked({ citedByPublished, refs, refFile, problems }: Library) {
  for (const refId of citedByPublished) {
    if (refs[refId] && !refs[refId].last_checked) {
      problems.warn({
        code: 'ref-unchecked',
        file: refFile.get(refId) ?? EXAMPLES.refs,
        message: `reference "${refId}" is cited by a published case but has never been checked`,
        fix: 'open the page, confirm it still says what cases cite it for, then set last_checked to today',
      });
    }
  }
}
