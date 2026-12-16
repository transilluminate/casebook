/** The JSON contract between the build (scripts/lib/build-content.ts) and the player. */
import type { Outcome, Tier } from './tags.ts';

export type CaseStatus = 'draft' | 'review' | 'published';

export interface ManifestCase {
  id: string;
  title: string;
  tier: Tier;
  est_minutes: number;
  /** `under-review` means the clinical review lapsed: the case is withheld until it is re-reviewed. */
  status: CaseStatus | 'under-review';
}

export interface PathwayManifest {
  schema: 1;
  course: string;
  topic: string;
  title: string;
  summary: string;
  status: CaseStatus;
  roles: { id: string; label: string }[];
  cases: ManifestCase[];
  /** Old case id → current case id, so old links keep working. */
  aliases: Record<string, string>;
}

export interface CaseFile {
  schema: 1;
  id: string;
  title: string;
  status: CaseStatus;
  /** Compiled Ink JSON. */
  ink: unknown;
  /** Speaker id → display name, from case.yaml. */
  speakers: Record<string, string>;
  /** Only the asides, pearls and references this case uses, so nothing unused is deployed. */
  asides: Record<string, Aside>;
  pearls: Record<string, Pearl>;
  refs: Record<string, Ref>;
  /** The case's own references, from case.yaml. */
  caseRefs: string[];
  /** Stage names in story order, from `# stage:` tags. */
  stages: string[];
  map: StoryMap;
}

export interface Aside {
  title: string;
  /** Rendered from Markdown at build time; raw HTML in the source is escaped. */
  html: string;
  refs: string[];
}

export interface Pearl {
  title: string;
  fact: string;
  flavour?: string | undefined;
  refs: string[];
}

export interface Ref {
  title: string;
  url: string;
}

/** The story's knots and the diverts between them, for the branch map. */
export interface StoryMap {
  start: string | null;
  nodes: { id: string; label: string; outcomes: Outcome[] }[];
  edges: [from: string, to: string][];
}

export interface SiteIndex {
  schema: 1;
  pathways: { course: string; topic: string; title: string; summary: string; status: CaseStatus; path: string }[];
}

/** URL path (relative to the site base) for a pathway. `v1` versions the URL schema, not the content. */
export const pathwayPath = (course: string, topic: string) => `v1/${course}/${topic}/`;
export const casePath = (id: string) => `cases/${id}.json`;
