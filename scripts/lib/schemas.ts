/** zod schemas for every YAML file. Each field comment is the documentation. */
import { z } from 'zod';
import { TIERS } from '../../engine/src/tags.ts';

export const id = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'use a kebab-case id, e.g. "af-renal-doac"');
const isoDate = z.iso.date('use a YYYY-MM-DD date');

/** NHS numbers from 999 000 0000 upwards are reserved for testing and never issued, so a fake one can't be anyone's. */
export function isTestNhsNumber(nhs: string): boolean {
  const digits = nhs.replace(/ /g, '');
  if (!/^999\d{7}$/.test(digits)) return false;
  const sum = [...digits.slice(0, 9)].reduce((acc, d, i) => acc + Number(d) * (10 - i), 0);
  const check = (11 - (sum % 11)) % 11;
  return check !== 10 && check === Number(digits[9]);
}

/** The case's patient, shown on every report. Fictional. */
export const patientSchema = z.strictObject({
  name: z.string().min(1),
  age: z.int().min(0).max(120).optional(),
  sex: z.enum(['F', 'M']).optional(),
  /** A test NHS number (999 range, valid check digit), e.g. "999 000 0018". */
  nhs: z
    .string()
    .refine(isTestNhsNumber, 'use a test NHS number: 999, then 7 digits with a valid check digit, e.g. "999 000 0018"')
    .optional(),
});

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
    /** The patient shown on reports. Fictional; the NHS number must be a 999 test number. */
    patient: patientSchema.optional(),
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

/** One reference range, in content/ranges.yaml. Lab ranges vary, so each needs a person to check it. */
const bound = z.number().nullable();
export const rangesSchema = z.record(
  id,
  z.strictObject({
    name: z.string().min(1),
    unit: z.string().default(''),
    low: z.number().optional(),
    high: z.number().optional(),
    /** Sex-specific range, [low, high]; null for no bound. Used when the case's patient has that sex. */
    F: z.tuple([bound, bound]).optional(),
    M: z.tuple([bound, bound]).optional(),
    /** For text results, e.g. [Negative]: anything else is flagged A (abnormal). */
    normal: z.array(z.string()).optional(),
    /** Decimal places to show, so 3.9 prints as 3.90 when dp is 2. */
    dp: z.int().min(0).max(4).optional(),
    /** When the clinical lead checked this range. A published case may only use checked ranges. */
    reviewed_on: isoDate.nullable(),
  }),
);
export type RangesYaml = z.infer<typeof rangesSchema>;

const resultValue = z.union([z.number(), z.string().min(1)]);
const resultRow = z.union([
  resultValue,
  z.strictObject({
    value: resultValue,
    /** The previous result, shown in the Previous column. */
    was: resultValue.optional(),
    /** Only for tests not in content/ranges.yaml, or to override a range (shown with a dagger). */
    name: z.string().optional(),
    unit: z.string().optional(),
    low: z.number().optional(),
    high: z.number().optional(),
    normal: z.array(z.string()).optional(),
    dp: z.int().min(0).max(4).optional(),
    /** Force the flag: H, L, A, or "" for none. */
    flag: z.enum(['H', 'L', 'A', '']).optional(),
  }),
]);
export type ResultRowYaml = z.infer<typeof resultRow>;

const reportBase = {
  /** The slip's label, e.g. "Bloods". */
  title: z.string().min(1),
  /** When it was taken, in story time, e.g. "Tue 09:10". */
  taken: z.string().optional(),
  /** Which fictional site the report comes from. */
  from: z.enum(['hospital', 'practice']).default('hospital'),
};

/** A report in a case's reports/ folder, shown with `# report: <file name>`. */
export const reportSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    ...reportBase,
    kind: z.literal('results'),
    department: z.string().min(1).default('Pathology'),
    /** When the Previous column was taken, e.g. "March". */
    was_taken: z.string().optional(),
    /** Section name → test id (from content/ranges.yaml) → result. */
    sections: z.record(z.string(), z.record(z.string(), resultRow)),
  }),
  z.strictObject({
    ...reportBase,
    kind: z.literal('micro'),
    department: z.string().min(1).default('Microbiology'),
    specimen: z.string().min(1),
    microscopy: z.record(z.string(), z.string()).default({}),
    organisms: z
      .array(
        z.strictObject({
          name: z.string().min(1),
          count: z.string().optional(),
          /** Antibiotic → S (sensitive), I (susceptible, increased exposure) or R (resistant). */
          sensitivities: z.record(z.string(), z.enum(['S', 'I', 'R'])).default({}),
        }),
      )
      .default([]),
    comment: z.string().optional(),
  }),
  z.strictObject({
    ...reportBase,
    kind: z.literal('text'),
    department: z.string().min(1),
    /** Markdown. */
    body: z.string().min(1),
  }),
]);
export type ReportYaml = z.infer<typeof reportSchema>;
