/** The JSON contract between the build (scripts/lib/build-content.ts) and the player. */
import type { Tier } from './tags.ts';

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
}

export interface SiteIndex {
  schema: 1;
  pathways: { course: string; topic: string; title: string; summary: string; status: CaseStatus; path: string }[];
}

/** URL path (relative to the site base) for a pathway. `v1` versions the URL schema, not the content. */
export const pathwayPath = (course: string, topic: string) => `v1/${course}/${topic}/`;
export const casePath = (id: string) => `cases/${id}.json`;
