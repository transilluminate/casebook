/**
 * The visuals catalogue: every visual, by subject, with its steps and the cases that show it. Pure, so it is
 * tested directly (tests/validator/catalogue.test.ts). `pnpm visuals` prints it; the drafts gallery is built from it.
 */
import { parseTag, parseVisualArg } from '../../engine/src/tags.ts';
import type { Visual } from '../../engine/src/manifest.ts';
import type { Content } from './loaded-content.ts';
import { collectTags } from './ink.ts';

export interface CatalogueEntry {
  id: string;
  subject: string;
  file: string;
  kind: Visual['kind'];
  title: string;
  steps: string[];
  /** The cases that show it, by folder name, the example's included. */
  usedBy: string[];
}

export function catalogue(content: Content, search = ''): CatalogueEntry[] {
  const usedBy = new Map<string, Set<string>>();
  for (const c of content.cases) {
    if (!c.ink.json) continue;
    for (const t of collectTags(c.ink.json)) {
      const p = parseTag(t.text);
      if (!p.ok || p.tag.name !== 'visual' || !p.tag.arg) continue;
      const { id } = parseVisualArg(p.tag.arg);
      if (!usedBy.has(id)) usedBy.set(id, new Set());
      usedBy.get(id)!.add(c.folder);
    }
  }
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  return [...content.visuals.entries()]
    .map(([id, v]) => ({
      id,
      subject: v.subject,
      file: v.file,
      kind: v.visual.kind,
      title: v.visual.title,
      steps: v.visual.steps.map((s) => s.id),
      usedBy: [...(usedBy.get(id) ?? [])].sort(),
    }))
    .filter((e) => words.every((w) => `${e.id} ${e.subject} ${e.kind} ${e.title}`.toLowerCase().includes(w)))
    .sort((a, b) => a.subject.localeCompare(b.subject) || a.id.localeCompare(b.id));
}
