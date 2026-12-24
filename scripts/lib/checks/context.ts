/**
 * What the checks are given. `Library` is everything shared by the cases; `CaseCheck` is one case, with the library
 * beside it. Each file here checks one subject, and reports what it finds to `problems`.
 */
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { collectTags } from '../ink.ts';
import type { Content, LoadedCase } from '../loaded-content.ts';
import type { Problems } from '../problems.ts';
import type { CaseYaml } from '../schemas.ts';
import { medicineKey, parseMedicineArg, parseTag } from '../../../engine/src/tags.ts';

export interface Library extends Omit<Content, 'cases' | 'pathways' | 'aliases'> {
  problems: Problems;
  /** A file's text, by its repo-relative path. */
  read: (file: string) => string;
  /** The formulary's names. */
  inFormulary: ReadonlySet<string>;
  /** Reference id → the file it is in. */
  refFile: ReadonlyMap<string, string>;
  /** An error unless content/refs/ has this reference. */
  checkRef: (refId: string, file: string, line?: number) => void;
  /** Refs cited by published cases, directly or through their asides and pearls: only these need a person to check them. */
  citedByPublished: Set<string>;
}

export interface CaseCheck {
  c: LoadedCase;
  /** Its case.yaml, or null if that has errors. */
  meta: CaseYaml | null;
  yamlFile: string;
  inkFile: string;
  lib: Library;
  /** Files with errors of their own, by name: not also "missing" when the story shows them. */
  broken: { reports: Set<string>; pads: Set<string>; lists: Set<string> };
  /** Notes a reference as cited, if the case is published. */
  cite: (refId: string) => void;
}

/**
 * A published case shows only what a clinician has reviewed: an error if this file of content/ still says it hasn't been.
 * Everything a case brings in from a file of its own goes through here.
 */
export function mustBeReviewed({ c, meta, lib }: CaseCheck, file: string | undefined) {
  if (meta?.status !== 'published' || file === undefined || !lib.read(file).includes('UNREVIEWED')) return;
  lib.problems.error({
    code: 'unreviewed-in-published',
    file,
    message: `the published case "${c.folder}" shows this, and it still says it is unreviewed`,
    fix: 'have the clinical lead review it, then delete the UNREVIEWED line; or take it out of the case',
  });
}

/**
 * Topics with nothing clinical in them: the coffee machine demo, and the showcase of building blocks. Rules that keep
 * clinical cases honest (sources cited, observations said aloud, pads named as in dm+d) don't apply.
 */
export const NON_CLINICAL: ReadonlySet<string> = new Set(['demo', 'showcase']);

export function listDirs(path: string): string[] {
  if (!existsSync(path)) return [];
  return readdirSync(path)
    .filter((name) => !name.startsWith('.') && statSync(join(path, name)).isDirectory())
    .sort();
}

export function listFiles(path: string, ext: string): string[] {
  if (!existsSync(path)) return [];
  return readdirSync(path)
    .filter((name) => name.endsWith(ext))
    .sort();
}

/** The medicines a tag or the plan may name, and where each comes from. */
export function medicinesOf({ c, meta }: CaseCheck) {
  // Those on the GP record, and any the story starts or finds with a dose.
  const onRecord = (meta?.medicines ?? []).map((m) => m.drug);
  const startedWithDose = collectTags(c.ink.json).flatMap((t) => {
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
  return { onRecord, startedWithDose, onPads, knownMedicines };
}
