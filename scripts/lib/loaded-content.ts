/** What `checkContent` hands on: every file in content/ and pathways/, read and resolved. */
import type { PatientList, Pick, Prescription, Report, Visual } from '../../engine/src/manifest.ts';
import type { Formulary } from './formulary.ts';
import type { CompiledInk } from './ink.ts';
import type { LoadedEcg, LoadedMedia } from './media.ts';
import type { LearnerMedicine } from './medicines.ts';
import type { CastYaml, CaseYaml, FindingsYaml, Icd11Yaml, PathwayYaml, pearlSchema, RangesYaml, refsSchema } from './schemas.ts';
import type { z } from 'zod';

export interface LoadedCase {
  /** Its number (4271), for ever: scripts/lib/case-ids.ts. An example's is its name (example-case). */
  id: string;
  /** Its folder's name, the number and its words (4271-a-fall-on-warfarin): what to call it to an author. */
  folder: string;
  topic: string;
  /** Repo-relative folder, e.g. content/cases/demo/5781-coffee-machine */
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
  /** ICD-11 code → WHO's title and address for it, from content/formulary/icd11.yaml. */
  icd11: Icd11Yaml['codes'];
  /** Visual building blocks from content/visuals/, by id. */
  visuals: Map<string, { file: string; visual: Visual; subject: string }>;
  /** Images from content/media/, by id. */
  media: Map<string, LoadedMedia>;
  /** ECGs from content/media/ecg/, by id. */
  ecgs: Map<string, LoadedEcg>;
  pathways: LoadedPathway[];
  aliases: { cases: Record<string, string>; pathways: Record<string, string> };
}
