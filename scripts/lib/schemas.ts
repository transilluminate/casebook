/** zod schemas for every YAML file. Each field comment is the documentation. */
import { z } from 'zod';
import { TIERS } from '../../engine/src/tags.ts';

export const id = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'use a kebab-case id, e.g. "af-renal-doac"');
const isoDate = z.iso.date('use a YYYY-MM-DD date');

export const caseSchema = z
  .strictObject({
    /** Permanent. Must match the folder name. */
    id,
    title: z.string().min(1),
    tier: z.enum(TIERS),
    /** draft → review → published. Only published cases are ever deployed. */
    status: z.enum(['draft', 'review', 'published']),
    /** GitHub handle of the clinical reviewer. Required once published. */
    reviewer: z.string().min(1).nullable(),
    reviewed_on: isoDate.nullable(),
    review_interval_months: z.int().min(1).max(36).default(12),
    /** Module learning outcomes, e.g. V300-LO3. */
    outcomes: z.array(z.string()).default([]),
    /** RPS competency framework ids, e.g. RPS-1. */
    competencies: z.array(z.string()).default([]),
    /** Ids from content/refs.yaml. */
    refs: z.array(id).default([]),
    est_minutes: z.int().min(1).max(60),
    /** Who speaks, for `# speaker: <id>` tags: id → display name, e.g. patient: Mrs Hale. */
    speakers: z.record(id, z.string().min(1)).default({}),
  })
  .superRefine((c, ctx) => {
    if (c.status === 'published' && (!c.reviewer || !c.reviewed_on)) {
      ctx.addIssue({
        code: 'custom',
        path: [c.reviewer ? 'reviewed_on' : 'reviewer'],
        message: 'a published case needs a reviewer and a reviewed_on date',
      });
    }
  });
export type CaseYaml = z.infer<typeof caseSchema>;

export const pathwaySchema = z.strictObject({
  title: z.string().min(1),
  summary: z.string().min(1),
  /** A published pathway may list only published cases. A draft pathway is never deployed. */
  status: z.enum(['draft', 'review', 'published']),
  /** Role ids from content/roles.yaml. Omit to offer every role. */
  roles: z.array(id).optional(),
  /** Case ids in play order. Tiers come from each case's case.yaml. */
  cases: z.array(id).min(1),
});
export type PathwayYaml = z.infer<typeof pathwaySchema>;

export const refsSchema = z.record(
  id,
  z.strictObject({
    title: z.string().min(1),
    url: z.url(),
    /** When a person last opened the link and checked it still says what we cite it for. */
    last_checked: isoDate.nullable(),
  }),
);

export const rolesSchema = z.array(z.strictObject({ id, label: z.string().min(1) })).min(1);

export const idsSchema = z.strictObject({
  /** Every case id ever published. Never delete one. */
  cases: z
    .array(id)
    .nullish()
    .transform((v) => v ?? []),
  /** Every pathway ever published, as course/topic. Never delete one. */
  pathways: z
    .array(z.string().regex(/^[a-z0-9-]+\/[a-z0-9-]+$/, 'use course/topic'))
    .nullish()
    .transform((v) => v ?? []),
  aliases: z
    .strictObject({
      cases: z.record(id, id).default({}),
      pathways: z.record(z.string(), z.string()).default({}),
    })
    .default({ cases: {}, pathways: {} }),
});

export const asideFrontmatter = z.strictObject({
  title: z.string().min(1),
  refs: z.array(id).default([]),
});

export const pearlSchema = z.strictObject({
  title: z.string().min(1),
  /** The clinical fact. Plain, checkable, referenced. */
  fact: z.string().min(1),
  /** Optional joke. Hidden in straight mode. Never at the patient's expense. */
  flavour: z.string().optional(),
  refs: z.array(id).default([]),
});
