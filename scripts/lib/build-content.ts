/**
 * The gate. Turns checked content into the JSON the player loads.
 * Only published pathways, and only published, in-date cases they list, are ever emitted.
 */
import {
  casePath,
  pathwayPath,
  type CaseFile,
  type ManifestCase,
  type PathwayManifest,
  type SiteIndex,
} from '../../engine/src/manifest.ts';
import type { Content, LoadedCase } from './content.ts';

export interface BuildOptions {
  /** Local preview of everything, watermarked. Never used for a deploy. */
  drafts: boolean;
}

export interface BuiltContent {
  /** Site-relative path → file contents. */
  files: Map<string, string>;
  /** Pathway page paths, e.g. v1/demo/hello/ */
  pages: string[];
  redirects: { from: string; to: string }[];
  /** Case ids that exist in the repo but were not deployed. */
  withheld: { id: string; title: string }[];
}

/** A synthetic pathway listing every case, for previewing with --drafts. */
export const ALL_CASES = { course: 'drafts', topic: 'all-cases' };

export function buildContent(content: Content, { drafts }: BuildOptions): BuiltContent {
  const files = new Map<string, string>();
  const pages: string[] = [];
  const deployed = new Set<string>();
  const json = (value: unknown) => JSON.stringify(value);

  const byId = new Map(content.cases.filter((c) => !c.isExample).map((c) => [c.id, c]));
  const deployable = (c: LoadedCase) => drafts || (c.meta?.status === 'published' && !c.review?.lapsed);

  const entry = (c: LoadedCase): ManifestCase => ({
    id: c.id,
    title: c.meta!.title,
    tier: c.meta!.tier,
    est_minutes: c.meta!.est_minutes,
    status: c.meta!.status === 'published' && c.review?.lapsed && !drafts ? 'under-review' : c.meta!.status,
  });

  const emitCase = (c: LoadedCase) => {
    if (!deployable(c) || !c.meta || !c.ink.json || deployed.has(c.id)) return;
    deployed.add(c.id);
    const file: CaseFile = { schema: 1, id: c.id, title: c.meta.title, status: c.meta.status, ink: c.ink.json };
    files.set(casePath(c.id), json(file));
  };

  const index: SiteIndex = { schema: 1, pathways: [] };
  const emitPathway = (course: string, topic: string, meta: Omit<PathwayManifest, 'schema' | 'course' | 'topic' | 'aliases'>) => {
    const path = pathwayPath(course, topic);
    const manifest: PathwayManifest = { schema: 1, course, topic, aliases: content.aliases.cases, ...meta };
    files.set(`${path}manifest.json`, json(manifest));
    pages.push(path);
    index.pathways.push({ course, topic, title: meta.title, summary: meta.summary, status: meta.status, path });
  };

  for (const p of content.pathways) {
    if (p.isExample || !p.meta) continue;
    if (!drafts && p.meta.status !== 'published') continue;
    const listed = p.meta.cases.map((id) => byId.get(id)).filter((c): c is LoadedCase => !!c?.meta);
    listed.forEach(emitCase);
    const roles = p.meta.roles ? content.roles.filter((r) => p.meta!.roles!.includes(r.id)) : content.roles;
    emitPathway(p.course, p.topic, {
      title: p.meta.title,
      summary: p.meta.summary,
      status: p.meta.status,
      roles,
      cases: listed.map(entry),
    });
  }

  if (drafts) {
    const all = content.cases.filter((c) => c.meta && c.ink.json);
    all.forEach((c) => {
      if (c.isExample) {
        files.set(casePath(c.id), json({ schema: 1, id: c.id, title: c.meta!.title, status: c.meta!.status, ink: c.ink.json }));
      } else emitCase(c);
    });
    emitPathway(ALL_CASES.course, ALL_CASES.topic, {
      title: 'All cases (drafts preview)',
      summary: 'Every case in the repo, whatever its status. Only visible with pnpm dev --drafts.',
      status: 'draft',
      roles: content.roles,
      cases: all.map(entry),
    });
  }

  files.set('pathways.json', json(index));

  const redirects = Object.entries(content.aliases.pathways).map(([from, to]) => ({
    from: `v1/${from}/`,
    to: `v1/${to}/`,
  }));

  const withheld = content.cases
    .filter((c) => !c.isExample && !deployed.has(c.id))
    .map((c) => ({ id: c.id, title: c.meta?.title ?? c.id }));

  return { files, pages, redirects, withheld };
}
