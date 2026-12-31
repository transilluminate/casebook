/** zod schemas for every YAML file. Each field comment is the documentation. */
import { z } from 'zod';
import { CASE_KINDS, TIERS } from '../../engine/src/tags.ts';
import { ECG_LEADS, LIST_FIELDS, LOOK_HOW } from '../../engine/src/manifest.ts';
import { WEIGHT_LINE, weightLines } from '../../engine/src/player/visuals/wrap-label.ts';
import { HEPATIC, KIDNEYS, ROUTES, UNITS, VERDICTS, parseOrder } from '../../engine/src/player/prescribing/dosing.ts';

export const id = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'use a kebab-case id, e.g. "af-renal-doac"');
/** A case's number, as YAML reads it (4271) or as text; or an example's name. */
const caseId = z.preprocess((v) => (typeof v === 'number' ? String(v) : v), id);
/** A field that has moved: says where to. */
const moved = (to: string) => z.never({ error: to }).optional();
const isoDate = z.iso.date('use a YYYY-MM-DD date');
/** A link a learner can open: a page on the web, never a script or a file on someone's machine. */
/** Whether a source is the BNF or BNFC, by its title: "BNF: Warfarin interactions", "BNF, Apixaban". */
export const namesBnf = (title: string) => /^BNFC?\b/i.test(title);

/** Where the BNF and BNFC are: its publisher asks for a licence to link to them, which we haven't got (Sources.tsx). */
const BNF_SITES = /(^|\.)(bnfc?\.nice\.org\.uk|bnfc?\.org|medicinescomplete\.com)$/i;
const webAddress = z
  .url({ protocol: /^https?$/, error: 'use a web address, starting https://' })
  .refine((url) => !URL.canParse(url) || !BNF_SITES.test(new URL(url).hostname), {
    error: 'name the BNF, never link to it (its publisher asks for a licence): leave url: out, with a title starting "BNF"',
  });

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
  /** Allergies and what happened, e.g. "Penicillin (rash)". An empty list means none known. */
  allergies: z
    .array(
      z
        .string()
        .min(1)
        .refine(
          (a) => a.split('(').length === a.split(')').length,
          'unmatched bracket: a comma inside [ ] splits the list, so put each allergy on its own "- " line, or drop the comma',
        ),
    )
    .optional(),
  /**
   * The GP record's problem list, as written there, e.g. [High blood pressure (2015), Type 2 diabetes]. Shown on the
   * record (`# medicines`), then at the head of History in the case notes. What the story finds out: `# history:`.
   */
  problems: z.array(z.string().min(1)).optional(),
  /** Weight in kg, as on the drug chart: weight-based dose rules (a learner-formulary `when: weight_kg`) need it. */
  weight_kg: z.number().positive().max(400).optional(),
  /** Creatinine clearance, mL/min, for kidney-based dose rules (`when: crcl`). */
  crcl: z.number().positive().max(250).optional(),
  /** eGFR, mL/min/1.73 m², for kidney-based dose rules written on it (`when: egfr`): the one on the case's bloods. */
  egfr: z.number().positive().max(200).optional(),
  /**
   * Which of the two a dose rule on eGFR is read by. Absent: eGFR, and creatinine clearance from age 75 (MHRA). Say crcl
   * for someone younger at an extreme of build, or egfr to hold an older patient to their eGFR.
   */
  kidneys_by: z.enum(KIDNEYS).optional(),
  /** Serum creatinine, µmol/L, for dose rules written on it (`when: creatinine`), as apixaban's in AF is. */
  creatinine: z.number().positive().max(2000).optional(),
  /** Liver impairment, for liver-based dose rules (`when: hepatic`). Absent means none. */
  hepatic: z.enum(HEPATIC).optional(),
});

/** One medicine on the patient's GP record. */
export const medicineSchema = z.strictObject({
  drug: z
    .string()
    .regex(/^[^,]+$/, "a medicine's name cannot contain a comma")
    .min(1),
  /** As the label would say it, e.g. "5 mg twice a day". */
  dose: z.string().min(1),
  /** What it is for, in plain words, e.g. "Stroke prevention (AF)". */
  for: z.string().min(1).optional(),
  /** Anything the learner should notice, e.g. "Last issued 4 months ago". */
  note: z.string().min(1).optional(),
});

export const PICK_EXPERT = ['essential', 'useful', 'unneeded', 'harmful'] as const;

/** A list the learner picks from, then sees beside an expert's view, for `# pick:` (e.g. safety-netting advice). */
export const pickSchema = z
  .strictObject({
    /** On the tab, e.g. "Safety-netting". */
    title: z.string().min(1),
    /** What the learner is to do, e.g. "What do you make sure she knows before she goes?" */
    ask: z.string().min(1),
    /** At most this many, to make them choose. Leave out to let them pick any number. */
    choose: z.int().min(1).optional(),
    /** true: getting ready for a patient. Nothing is marked when they are done; an expert's view waits for the end. */
    prepare: z.boolean().optional(),
    options: z
      .array(
        z.strictObject({
          text: z.string().min(1),
          /** For the story to respond to: VAR <pick>_<id> is 1 if it was ticked (- becomes _). */
          id: id.optional(),
          /** What an expert makes of it: essential, useful, unneeded or harmful. */
          expert: z.enum(PICK_EXPERT, { error: `say what an expert makes of it: ${PICK_EXPERT.join(', ')}` }),
          /** Why, in a sentence: shown once they are done. */
          why: z.string().min(1).optional(),
          /** For a score (e.g. CHA₂DS₂-VASc): what ticking it adds. Give every option points, or none. */
          points: z.number().multipleOf(0.5, 'points go up in halves, as in the Wells score').min(0).max(10).optional(),
        }),
      )
      .min(3, 'give at least 3 options, or there is nothing to weigh up')
      .max(12, 'give at most 12 options: more is a reading test'),
  })
  .superRefine((p, ctx) => {
    const essential = p.options.filter((o) => o.expert === 'essential').length;
    if (p.choose !== undefined && p.choose < essential) {
      ctx.addIssue({
        code: 'custom',
        path: ['choose'],
        message: `choose: ${p.choose} is fewer than the ${essential} essential options, so no one could pick them all`,
      });
    }
    if (p.choose !== undefined && p.choose >= p.options.length) {
      ctx.addIssue({ code: 'custom', path: ['choose'], message: 'choose: lets them pick every option; leave it out instead' });
    }
    const scored = p.options.filter((o) => o.points !== undefined).length;
    if (scored && scored < p.options.length) {
      ctx.addIssue({
        code: 'custom',
        path: ['options'],
        message: `${scored} of ${p.options.length} options have points: give every option points (0 is fine), or none`,
      });
    }
    const seen = new Set<string>();
    for (const [i, o] of p.options.entries()) {
      if (seen.has(o.text))
        ctx.addIssue({ code: 'custom', path: ['options', i, 'text'], message: `"${o.text}" is listed twice` });
      seen.add(o.text);
      if (o.id && p.options.findIndex((x) => x.id === o.id) < i)
        ctx.addIssue({ code: 'custom', path: ['options', i, 'id'], message: `id "${o.id}" is used twice` });
    }
  })
  .transform((p) => ({
    title: p.title,
    ask: p.ask,
    choose: p.choose ?? null,
    ...(p.prepare && { prepare: true }),
    options: p.options.map((o) => ({
      text: o.text,
      expert: o.expert,
      why: o.why ?? null,
      points: o.points ?? null,
      ...(o.id && { id: o.id }),
    })),
  }));

const clockTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'write the time as 10:06, in quotes');

/**
 * The ambulance's pre-alert call, for `# prealert`, as the UK pre-alert guideline (July 2025) sets one out: the headline
 * and arrival time first, in case the call is cut off, then ATMIST.
 */
export const prealertSchema = z.strictObject({
  /** "Medical alert for resus, please." */
  headline: z.string().min(1),
  arriving: clockTime,
  /** "24-year-old woman" */
  age: z.string().min(1),
  /** When it started, or the 999 call. */
  time: z.string().min(1),
  problem: z.string().min(1),
  /** About the problem: "Known asthma. One nebuliser this morning." */
  information: z.string().min(1),
  signs: z.string().min(1),
  signs_at: clockTime,
  treatment: z.string().min(1),
});

/**
 * What a learner is told before an intense case (a resus, a death), so nobody meets it by surprise. The player adds what
 * is true of every case: no countdown, start again at any point, no score, and who to talk to.
 */
export const prebriefSchema = z.strictObject({
  /** Who you are, and what you are walking into. "You’re in charge of resus tonight, …" */
  role: z.string().min(1),
  /** What’s in it that could upset someone, plainly, and whether it is one for children. */
  contains: z.string().min(1),
  /** Can it end badly? "Yes. She can die, …" */
  badly: z.string().min(1),
  /** Does that happen whatever I do? Without giving away what decides it. */
  decided: z.string().min(1),
});

/** Single-best-answer questions on one page, for `# quiz:`: answered together, then each option marked, with why. */
export const quizSchema = z
  .strictObject({
    /** On the tab, e.g. "Check yourself" or "Exam practice". */
    title: z.string().min(1),
    /** A line above the questions, e.g. "Choose the best answer to each." */
    ask: z.string().min(1).optional(),
    questions: z
      .array(
        z
          .strictObject({
            ask: z.string().min(1),
            /** What to look up in the BNF to answer it, e.g. "warfarin: interactions". Shown above the options. */
            bnf: z.string().min(1).optional(),
            /** Sources, by id from content/refs/: shown under the question once it is marked. */
            refs: z.array(id).default([]),
            options: z
              .array(
                z.strictObject({
                  text: z.string().min(1),
                  /** The single best answer: exactly one option per question. */
                  best: z.literal(true).optional(),
                  /** Would do harm if acted on: marked so once the quiz is marked. */
                  harmful: z.literal(true).optional(),
                  /** Why it is, or isn't, the best answer, in a sentence or two: every option has one. */
                  why: z.string().min(1, 'say why, in a sentence: every option gets one'),
                }),
              )
              .min(3, 'give 3 to 5 options: fewer is a guess')
              .max(5, 'give 3 to 5 options: more is a reading test'),
          })
          .superRefine((q, ctx) => {
            const best = q.options.filter((o) => o.best).length;
            if (best !== 1) {
              ctx.addIssue({
                code: 'custom',
                path: ['options'],
                message: `mark exactly one option best: true (this question has ${best})`,
              });
            }
            q.options.forEach((o, i) => {
              if (o.best && o.harmful)
                ctx.addIssue({ code: 'custom', path: ['options', i], message: 'the best answer cannot be harmful' });
            });
            const seen = new Set<string>();
            q.options.forEach((o, i) => {
              if (seen.has(o.text))
                ctx.addIssue({ code: 'custom', path: ['options', i, 'text'], message: `"${o.text}" is listed twice` });
              seen.add(o.text);
            });
          }),
      )
      .min(2, 'give at least 2 questions; for one, use an Ink choice')
      .max(12, 'give at most 12 questions: split a longer set'),
  })
  .transform((q) => ({
    title: q.title,
    ask: q.ask ?? null,
    questions: q.questions.map((x) => ({
      ask: x.ask,
      bnf: x.bnf ?? null,
      refs: x.refs,
      options: x.options.map((o) => ({ text: o.text, best: o.best === true, harmful: o.harmful === true, why: o.why })),
    })),
  }));

const PLAN_ACTIONS = ['keep', 'start', 'restart', 'stop', 'hold', 'change', 'avoid'] as const;
const DIFFERENCES = ['missing', 'over', 'under', 'doubled', 'other'] as const;

/**
 * What an expert does, in order, e.g. "hold, restart". "keep" leaves it as it is. "avoid" is keep for a medicine the
 * patient isn't on: one an expert wouldn't start (warfarin where a DOAC is right), so that starting it can lead
 * somewhere (else:).
 */
const planActions = z.preprocess(
  (v) => (Array.isArray(v) ? v.join(',') : v),
  z
    .string()
    .transform((s) => s.split(',').map((t) => t.trim()))
    .pipe(z.array(z.enum(PLAN_ACTIONS, { error: `write what an expert does as one or more of: ${PLAN_ACTIONS.join(', ')}` })))
    .refine((a) => !a.includes('keep') || a.length === 1, '"keep" means no change, so it goes on its own')
    .refine((a) => !a.includes('avoid') || a.length === 1, '"avoid" means not started, so it goes on its own'),
);
const doable = (a: (typeof PLAN_ACTIONS)[number][]) =>
  a.filter((x): x is Exclude<(typeof PLAN_ACTIONS)[number], 'keep' | 'avoid'> => x !== 'keep' && x !== 'avoid');
const dosed = (a: readonly string[]) => a.some((x) => x === 'start' || x === 'restart' || x === 'change');

/** What an expert would do with one medicine, for `# compare`. */
export const planItemSchema = z
  .strictObject({
    drug: z
      .string()
      .regex(/^[^,]+$/, "a medicine's name cannot contain a comma")
      .min(1),
    do: planActions,
    /** The dose an expert would give, written as the learner would write it, e.g. "1 g up to four times a day". */
    dose: z.string().min(1).optional(),
    /**
     * Others an expert would count the same, done the same way: any one DOAC at its right dose, e.g.
     * or: [{ drug: Rivaroxaban 15mg tablets, dose: 15 mg oral once a day }]. A learner who does two of them differs.
     * On a medicines chart, one with rx: does the item's job but is not an expert's choice, and leads to that outcome:
     * { drug: Warfarin 3mg tablets, rx: partial } in place of a DOAC is different, but not missing.
     * One with do: is another decision an expert would count the same, on the same medicine unless it names another:
     * or: [{ do: hold }] where stopping and holding are equally right.
     */
    or: z
      .array(
        z
          .strictObject({
            drug: z
              .string()
              .regex(/^[^,]+$/, "a medicine's name cannot contain a comma")
              .min(1)
              .optional(),
            do: planActions.optional(),
            dose: z.string().min(1).optional(),
            rx: id.optional(),
          })
          .refine((o) => o.drug || o.do || o.dose, 'say what differs: another drug:, do: or dose:'),
      )
      .min(1)
      .optional(),
    /** Why, in a sentence: shown under the expert's choice. */
    why: z.string().min(1).optional(),
    /**
     * On a medicines chart: the outcome (its `# rx:`) when the learner's row for this differs from the expert's, e.g.
     * else: harm for an anti-inflammatory left on. Or by how it differs: { missing: stroke, over: bleed, other: partial }.
     * missing: not on it at the end where an expert would have it on (never started, or stopped or held); over and
     * under: on it at a dose the chart's rules judge too much or too little; doubled: started two of the item's own
     * medicines (two DOACs); other: any other difference. A way left
     * out leads to other:, then to the chart's second-worst outcome.
     */
    else: z
      .union([
        id,
        z
          .strictObject(
            Object.fromEntries(DIFFERENCES.map((d) => [d, id.optional()])) as Record<
              (typeof DIFFERENCES)[number],
              z.ZodOptional<typeof id>
            >,
          )
          .refine((e) => Object.values(e).some(Boolean), `give one or more of: ${DIFFERENCES.join(', ')}`),
      ])
      .optional(),
  })
  .refine((p) => (!p.dose || dosed(p.do)) && (p.or ?? []).every((o) => !o.dose || dosed(o.do ?? p.do)), {
    message: 'a dose goes with start, restart or change',
    path: ['dose'],
  })
  .transform((p) => ({
    drug: p.drug,
    do: doable(p.do),
    dose: p.dose ?? null,
    ...(p.or && {
      or: p.or.map((o) => ({
        drug: o.drug ?? p.drug,
        // The same medicine, done the same way at another dose, or done another way: its dose is the item's if dosed.
        dose: o.dose ?? (!o.drug && dosed(o.do ?? p.do) ? (p.dose ?? null) : null),
        ...(o.do && { do: doable(o.do) }),
        ...(o.rx && { rx: o.rx }),
      })),
    }),
    why: p.why ?? null,
    ...(p.else && {
      else:
        typeof p.else === 'string'
          ? Object.fromEntries(DIFFERENCES.map((d) => [d, p.else as string]))
          : Object.fromEntries(Object.entries(p.else).filter(([, rx]) => rx)),
    }),
  }));

/**
 * Who has peer-reviewed it, and when: the audit trail for status: review, recorded by the clinical lead. The repo is
 * public, so `by` is initials or a role ("AB", "community pharmacist"), never a colleague's name.
 */
const peerReviewSchema = z
  .array(z.strictObject({ by: z.string().min(1), on: isoDate, note: z.string().min(1).optional() }))
  .default([]);

/** A calculator for `# widget: <id>`. Age and sex come from patient:. */
const calculatorSchema = z
  .strictObject({
    formula: z.literal('cockcroft-gault'),
    title: z.string().min(1).default('Creatinine clearance (Cockcroft–Gault)'),
    /** Actual body weight, kg. */
    weight: z.number().positive().max(400),
    /** Height, cm: gives ideal body weight. */
    height: z.number().positive().max(250).optional(),
    /** Serum creatinine, µmol/L. */
    creatinine: z.number().positive(),
    /** The eGFR the case shows, if any: entered for creatinine, it is named as the trap it is. */
    egfr: z.number().positive().optional(),
    /** Which weight this case expects. */
    use: z.enum(['actual', 'ideal']).default('actual'),
    /** Why that weight, in a sentence, e.g. "The DOAC SmPCs use actual body weight." Shown if the other is used. */
    why: z.string().min(1).optional(),
  })
  .refine((c) => c.use !== 'ideal' || c.height !== undefined, {
    path: ['height'],
    message: 'ideal body weight needs a height: add height: <cm>',
  });

/**
 * A differential, for `# stand: <id>`, `# gather: <id>`, `# commit: <id>`, `# trail: <id>` and `# reasoning: <id>`: what
 * the learner thinks it is and whether they are certain, what they ask and examine, and what each answer is worth. The questions, their answers and the figures come from
 * content/findings.yaml; here, only what is true of each patient. That is fixed: it never depends on what is asked.
 */
export const differentialSchema = z
  .strictObject({
    /** On the tab where they say what they think it is, e.g. "What could it be?" */
    title: z.string().min(1),
    /** How many questions they have time for: fewer than there are, so they have to choose. */
    looks: z.int().min(2).max(15),
    /** The diagnoses to choose from, by id from content/conditions.yaml. Give plenty: a short list is a hint. */
    diagnoses: z
      .array(id)
      .min(5, 'give at least 5 diagnoses, or the list gives the answer away')
      .max(14)
      .refine((l) => new Set(l).size === l.length, 'a diagnosis is listed twice'),
    /** The one that means nobody knows, e.g. unexplained-chest-pain: "Not sure what it is", first on the list. */
    unsure: id,
    /** Those too dangerous to miss: at # commit, each is marked unlikely enough, or possible. */
    dangerous: z.array(id).default([]),
    /** Questions whose answers the story tells everyone from the start (e.g. their observations), so they can't be asked. */
    given: z.array(id).default([]),
    /**
     * The tests they can have, by the id on their choice (`# test: film`), for saying what mattered most at # commit:.
     * name: what it is called there, never its result. given: everyone has it before they start.
     */
    tests: z.record(id, z.strictObject({ name: z.string().min(1), given: z.boolean().default(false) })).default({}),
    /**
     * Each patient's answers, by the case's version ids (or one, by any name, if it has none). Every patient answers the
     * same questions, by id from content/findings.yaml, in the order the first one gives.
     */
    patients: z.record(
      id,
      z.record(
        id,
        z.strictObject({
          /** One of the question's answers there. */
          answer: id,
          /** What the learner is told, e.g. “It catches at the top of every breath.” Not needed if it is given:. */
          result: z.string().min(1).optional(),
          /** For the case notes, once they are done: a line of History, or observations as in # obs:. */
          history: z.string().min(1).optional(),
          obs: z.string().min(1).optional(),
        }),
      ),
    ),
    /**
     * By patient, what settled each of the dangerous ones: everything that made it unlikely enough, or what it was,
     * taken together. Shown with the evidence (# reasoning), each with what they had marked it.
     */
    settled: z.record(id, z.record(id, z.string().min(1).max(240, 'keep it to 240 characters: a sentence or two'))).default({}),
    /**
     * By patient, one good way to spend the questions, shown when they look back (# reasoning): what she had and the
     * questions that back it up, then the dangerous one most worth excluding and the questions that make it unlikely.
     * also: what else counts, from given: and tests:. Someone who says none of these mattered most had no good reason.
     */
    model: z
      .record(
        id,
        z
          .strictObject({
            had: id,
            back: z.array(id).min(1),
            exclude: id,
            clear: z.array(id).min(1),
            also: z.array(id).default([]),
          })
          .refine((m) => m.had !== m.exclude, {
            path: ['exclude'],
            message: 'exclude something other than what she had',
          }),
      )
      .default({}),
  })
  .refine((d) => d.dangerous.every((x) => d.diagnoses.includes(x)), {
    path: ['dangerous'],
    message: 'every dangerous diagnosis has to be in diagnoses: too',
  })
  .refine((d) => d.diagnoses.includes(d.unsure) && !d.dangerous.includes(d.unsure), {
    path: ['unsure'],
    message: 'unsure: has to be in diagnoses: too, and not in dangerous:',
  })
  .refine((d) => Object.keys(d.patients).length > 0, { path: ['patients'], message: 'give at least one patient' });

export const caseSchema = z
  .strictObject({
    id: moved("the folder's number is the case's id: delete this line"),
    title: z.string().min(1),
    tier: z.enum(TIERS),
    /** case (the default), or primer: the basics before the cases, taught first. See CASE_KINDS in engine/src/tags.ts. */
    kind: z.enum(CASE_KINDS).default('case'),
    /**
     * draft → review → published. Drafts stay local. Review deploys, bannered, and is listed at /in-review/ for
     * colleagues to try. Published deploys as ready for teaching, and only the clinical lead publishes.
     */
    status: z.enum(['draft', 'review', 'published']),
    peer_review: peerReviewSchema,
    /** GitHub handle of the clinical reviewer. Required once published. */
    reviewer: z.string().min(1).nullable(),
    reviewed_on: isoDate.nullable(),
    review_interval_months: z.int().min(1).max(36).default(12),
    outcomes: moved(
      'the outcomes a case serves now go beside it in the pathway, since another pathway may use it for others: under cases:, 4271-its-words: [T1, T3]',
    ),
    /**
     * What the case is about, by id from content/conditions.yaml (atrial-fibrillation): for finding cases by condition.
     * Its medicines need no list: the build reads them from its record, plan, pads and story, by their dm+d medicine.
     */
    conditions: z.array(id).default([]),
    /**
     * Medicines it is about that it never lists, on a record, plan, pad or tag (the advice line's warfarin, a primer's
     * subject): by their dm+d medicine name, e.g. [Warfarin], for finding cases by medicine.
     */
    mentions: z.array(z.string().min(1)).default([]),
    /**
     * Competency codes, from a framework in scripts/lib/competencies.ts: for prescribing, the RPS one, a competency,
     * RPS-7, or one of its numbered statements, RPS-7.2; for emergency medicine, RCEM's, an item of its syllabus,
     * RCEM-ResC1, or an outcome, RCEM-SLO3.
     */
    competencies: z.array(z.string()).default([]),
    /** Ids from content/refs/. */
    refs: z.array(id).default([]),
    est_minutes: z.int().min(1).max(60),
    /**
     * Showcase cases only: what an author asks Claude for to make one like it. Shown at the end of the case, with a link
     * to this case's files on GitHub to copy.
     */
    make: z.string().min(1).optional(),
    /**
     * Versions of the case, by setting or patient, e.g. { community: In the community, postnatal: Postnatal }. The
     * first is the default; a link's ?version= picks another. Ink reads it as VAR version. Not by profession.
     */
    versions: z
      .record(id, z.string().min(1))
      .refine((v) => Object.keys(v).length >= 2, 'give at least two versions, or leave versions: out')
      .optional(),
    /**
     * true if the versions are different patients behind the same opening line: one is drawn at random, a new one each
     * time, unless the link names one. Learners and tutors see the versions' names, so keep them neutral: Patient 1.
     */
    random: z.boolean().default(false),
    /** true: every ECG in the case is the 12-lead at every level, where a rhythm strip could not show the point. */
    twelve_lead: z.boolean().default(false),
    /**
     * true: the marks on its ECGs and images wait for the end of the story, not just for the next choice, where what they
     * show is what the whole case is asking. The debrief can show one again (# ecg: or # image:), its marks already on;
     * any it leaves out come last. (A case with a differential holds its marks by itself.)
     */
    marks_at_end: z.boolean().default(false),
    /**
     * Who speaks, for `# speaker: <id>` tags: id → display name, e.g. patient: Mrs Hale. A colleague from the cast
     * (content/cast.yaml) is `kemi: cast`, and is shown as the cast names them, the same in every case.
     */
    speakers: z.record(id, z.string().min(1)).default({}),
    /** The patient shown on reports. Fictional; the NHS number must be a 999 test number. */
    patient: patientSchema.optional(),
    /** The patient's medicines as on their GP record when the case starts. Tags like `# stop:` change them. */
    medicines: z.array(medicineSchema).default([]),
    /** What an expert would do with each medicine. `# compare` shows it beside what the learner did. */
    plan: z.array(planItemSchema).default([]),
    /** Said before the story starts, in an intense case. A case with a pre-alert needs one. */
    prebrief: prebriefSchema.optional(),
    /** The ambulance's call, for `# prealert`. */
    prealert: prealertSchema.optional(),
    /** Lists the learner picks from, by id, for `# pick: <id>`. */
    picks: z.record(id, pickSchema).default({}),
    /** Differentials, by id, for `# stand:`, `# gather:`, `# commit:`, `# trail:` and `# reasoning:`. */
    differentials: z.record(id, differentialSchema).default({}),
    /** Single-best-answer quizzes, by id, for `# quiz: <id>`: a primer's check-yourself, or exam practice. */
    quizzes: z.record(id, quizSchema).default({}),
    /** Calculators the learner works through, by id, for `# widget: <id>`. */
    calculators: z.record(id, calculatorSchema).default({}),
  })
  .superRefine((c, ctx) => {
    if (c.medicines.length && c.patient?.allergies === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: c.patient ? ['patient'] : ['medicines'],
        message:
          'a case with medicines must record allergies: add "allergies: [Penicillin (rash)]" under patient:, or "allergies: []" for none known',
      });
    }
    if (c.random && !c.versions) {
      ctx.addIssue({
        code: 'custom',
        path: ['random'],
        message: 'random: true draws one of the versions: declare them under versions:, one for each patient',
      });
    }
    if (Object.keys(c.calculators).length && (c.patient?.age === undefined || c.patient.sex === undefined)) {
      ctx.addIssue({
        code: 'custom',
        path: c.patient ? ['patient'] : ['calculators'],
        message: 'a calculator takes age and sex from the patient: add "age: 78" and "sex: F" under patient:',
      });
    }
    if (c.status === 'published' && (!c.reviewer || !c.reviewed_on)) {
      ctx.addIssue({
        code: 'custom',
        path: [c.reviewer ? 'reviewed_on' : 'reviewer'],
        message: 'a published case needs a reviewer and a reviewed_on date',
      });
    }
  });
export type CaseYaml = z.infer<typeof caseSchema>;

/** `4271-a-fall-on-warfarin`, or `4271-a-fall-on-warfarin: [T1, T3]`. */
const pathwayCase = z
  .union([caseId.transform((name) => ({ [name]: [] as string[] })), z.record(id, z.array(z.string()))], {
    error: "a case's folder name, with the outcomes it serves if any: 4271-a-fall-on-warfarin: [T1, T3]",
  })
  .refine((entry) => Object.keys(entry).length === 1, 'one case to a line: start each with "- "')
  .transform((entry) => {
    const [name, outcomes] = Object.entries(entry)[0]!;
    return { id: /^\d+(?=-|$)/.exec(name)?.[0] ?? name, name, outcomes };
  });

export const pathwaySchema = z.strictObject({
  title: z.string().min(1),
  summary: z.string().min(1),
  /**
   * A published pathway may list only published cases. A review pathway deploys (off the home page, by its link) with
   * its review and published cases, bannered for peer review. A draft pathway is never deployed.
   */
  status: z.enum(['draft', 'review', 'published']),
  peer_review: peerReviewSchema,
  /**
   * Its cases, in play order, each by its folder's name (4271-a-fall-on-warfarin); with outcomes, the ones it serves
   * here, `4271-a-fall-on-warfarin: [T1, T3]`. The number finds the case; the words are for whoever reads this file.
   */
  cases: z.array(pathwayCase).min(1),
  /**
   * The unit's rules to remember, one line each (5–7 is plenty), with their references: shown at the end of the last
   * case, in the list of cases, and on the pathway's printable summary (/v1/<course>/<topic>/summary/).
   */
  takeaways: z.array(z.strictObject({ text: z.string().min(1), refs: z.array(id).default([]) })).default([]),
  /**
   * What a learner should be able to do after the topic, 4–8 of them, for authors and reviewers: never shown to
   * learners. Each case under `cases:` is followed by the ones it serves, and the check keeps the two in step.
   * `serves:` names the course's outcome codes, neutral in public files (LO2, not a module code).
   */
  outcomes: z
    .array(
      z.strictObject({
        id: z.string().regex(/^[A-Z][A-Za-z0-9]*$/, 'a short id, e.g. T1'),
        text: z.string().min(1),
        serves: z.array(z.string().min(1)).default([]),
      }),
    )
    .default([]),
});
export type PathwayYaml = z.infer<typeof pathwaySchema>;

export const refsSchema = z.record(
  id,
  z
    .strictObject({
      title: z.string().min(1),
      /** Left out only for the BNF, which is named and never linked. */
      url: webAddress.optional(),
      /** When a person last opened the page and checked it still says what we cite it for. */
      last_checked: isoDate.nullable(),
    })
    .refine((r) => r.url !== undefined || namesBnf(r.title), {
      path: ['url'],
      error: 'add its web address (only the BNF goes without one, with a title starting "BNF")',
    }),
);

const pathwayId = z.string().regex(/^[a-z0-9-]+\/[a-z0-9-]+$/, 'use course/topic');

export const idsSchema = z.strictObject({
  /** Every case id ever deployed, for review or published. Never delete one. */
  cases: z
    .array(caseId)
    .nullish()
    .transform((v) => v ?? []),
  /** Every pathway ever published, as course/topic. Never delete one. */
  pathways: z
    .array(pathwayId)
    .nullish()
    .transform((v) => v ?? []),
  aliases: z
    .strictObject({
      cases: z.record(id, caseId).default({}),
      pathways: z.record(pathwayId, pathwayId).default({}),
    })
    .default({ cases: {}, pathways: {} }),
});

export const asideFrontmatter = z.strictObject({
  title: z.string().min(1),
  refs: z.array(id).default([]),
});

/**
 * content/formulary/scope.yaml: which dm+d products learners can search for. Every one with a VTM code (a medicine),
 * then two lists of our own. Never the BNF's chapters or codes: its publisher asks for a licence to use its structure.
 */
export const formularyScopeSchema = z.strictObject({
  /** Medicines dm+d gives no VTM code, by their full names. */
  also: z.array(z.string().min(1)).default([]),
  /** Products to leave out, by words in the name. */
  leave_out: z.array(z.string().min(1)).default([]),
});

export const pearlSchema = z.strictObject({
  title: z.string().min(1),
  /** The clinical fact. Plain, checkable, referenced. */
  fact: z.string().min(1),
  /** Optional joke. Hidden in straight mode. Never at the patient's expense. */
  flavour: z.string().optional(),
  refs: z.array(id).default([]),
});

/** One teaching range, in content/ranges.yaml: plausible and simplified, not any one lab's. */
/**
 * content/cast.yaml: the colleagues at Casebook General Hospital, Casebook Health Centre and in the community who
 * recur across cases, by id. A case brings one in with `speakers: { kemi: cast }`.
 */
export const castSchema = z.record(
  id,
  z.strictObject({
    /** In full, e.g. Kemi Adebayo, Dr Ama Mensah. */
    name: z.string().min(1),
    /** As the story names them, and on their lines with their role: Kemi, Dr Mensah. */
    called: z.string().min(1),
    /** What they do, e.g. anticoagulation nurse specialist. */
    role: z.string().min(1),
    at: z.enum(['hospital', 'practice', 'community']),
    /** So every case says the same. */
    pronouns: z.enum(['she/her', 'he/him', 'they/them']),
  }),
);
export type CastYaml = z.infer<typeof castSchema>;

/** content/conditions.yaml: each condition cases can be about, by a kebab-case id, with the name shown for it. */
export const conditionsSchema = z.record(id, z.string().min(1));

const ratio = z.number().positive('a likelihood ratio is more than 0');
/** Where a figure is from: a reference, and the table or page, with how the study defined it if that differs. */
const figureFrom = { ref: id, where: z.string().min(1) };
/** What one answer is worth to one diagnosis: { lr, ci: [low, high] }, or { range: [low, high] } if that is all there is. */
const likelihoodRatio = z
  .union([
    z.strictObject({ lr: ratio, ci: z.tuple([ratio, ratio]), ...figureFrom }),
    z.strictObject({ range: z.tuple([ratio, ratio]), ...figureFrom }),
  ])
  .refine((r) => ('range' in r ? r.range[0] <= r.range[1] : r.ci[0] <= r.lr && r.lr <= r.ci[1]), {
    message: 'write it low first, with the ratio between the two',
  });

/**
 * content/findings.yaml: what can be asked or examined, the answers it can have, and what each is worth. Each figure is
 * from a paper, by a reference and a place in it; one we have not found is left out, never guessed. A differential
 * (differentials: in case.yaml) draws on it.
 */
export const findingsSchema = z.record(
  id,
  z.strictObject({
    /** symptom, background or examine: which heading its button goes under. */
    how: z.enum(LOOK_HOW),
    /** On the button, e.g. "How did it start?" It must not hint at an answer. */
    ask: z.string().min(1).max(40, 'keep it to 40 characters: it is a button'),
    answers: z
      .record(
        id,
        z.strictObject({
          /** In a few words, e.g. "Started suddenly": on the button once asked, and beside its arrow. */
          name: z.string().min(1).max(40, 'keep it to 40 characters: it is on a button'),
          /** By condition: what this answer is worth. */
          shifts: z.record(id, likelihoodRatio).default({}),
        }),
      )
      .refine((a) => Object.keys(a).length >= 2, 'give at least two answers, or the question can tell nothing apart'),
  }),
);
export type FindingsYaml = z.infer<typeof findingsSchema>;

export const rangesSchema = z.record(
  id,
  z.strictObject({
    name: z.string().min(1),
    unit: z.string().default(''),
    low: z.number().optional(),
    high: z.number().optional(),
    /** For text results, e.g. [Negative]: anything else is flagged A (abnormal). */
    normal: z.array(z.string()).optional(),
    /** Decimal places to show, so 3.9 prints as 3.90 when dp is 2. */
    dp: z.int().min(0).max(4).optional(),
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
  /** Asks the learner to guess before the report unrolls: committing to a guess makes the answer stick. */
  predict: z
    .strictObject({
      /** e.g. "Before you look: what has his kidney function done since last month?" */
      question: z.string().min(1),
      options: z
        .array(z.string().min(1))
        .min(2, 'give two to four options')
        .max(4, 'give two to four options')
        .refine((o) => new Set(o).size === o.length, 'the options must all be different'),
      /** One of the options, word for word. */
      answer: z.string().min(1),
      /** Why, in a sentence: shown with the answer. */
      why: z.string().min(1).optional(),
      /** The scene's choices wait for the guess, and there is no "Just show me". Only where the guess matters. */
      required: z.boolean().default(false),
    })
    .refine((p) => p.options.includes(p.answer), {
      path: ['answer'],
      message: 'the answer must be one of the options, word for word',
    })
    .optional(),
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

/** A loop's link: `from -> to`. */
export const EDGE = /^\s*([a-z0-9]+(?:-[a-z0-9]+)*)\s*->\s*([a-z0-9]+(?:-[a-z0-9]+)*)\s*(?::\s*(.+?))?\s*$/;
/** YAML reads `- a -> b: label` as a one-key map, so accept that too. */
const oneKeyMap = (v: unknown) => {
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    const entries = Object.entries(v);
    if (entries.length === 1) return `${entries[0]![0]}: ${String(entries[0]![1])}`;
  }
  return v;
};
/**
 * A pathway's arrow: `from -> to` (leads to), or `from -| to` (holds it back: a brake, drawn with a flat head),
 * either with an optional `: label`.
 */
export const ARROW = /^\s*([a-z0-9]+(?:-[a-z0-9]+)*)\s*(->|-\|)\s*([a-z0-9]+(?:-[a-z0-9]+)*)\s*(?::\s*(.+?))?\s*$/;
const arrow = z.preprocess(
  oneKeyMap,
  z.string().regex(ARROW, 'write an arrow as "from -> to" (leads to) or "from -| to" (holds it back), optionally ": label"'),
);

const axis = z.strictObject({
  label: z.string().min(1),
  unit: z.string().default(''),
  min: z.number(),
  max: z.number(),
  /** Decimal places to show. */
  dp: z.number().int().min(0).max(3).default(0),
});

/**
 * A visual building block in content/visuals/, shown with `# visual: <id> <step>`. Shared across cases,
 * so learners meet the same pictures again and again.
 */
export const visualSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    /** Boxes and arrows, revealed step by step; a drug blocks an arrow and everything downstream fades. */
    kind: z.literal('pathway'),
    title: z.string().min(1),
    /** Node id → the words in its box. Keep them short. */
    nodes: z.record(id, z.string().min(1)),
    edges: z.array(arrow).min(1),
    /**
     * Nodes that sit beside the one they act on, not above it: a helper or a brake, e.g. antithrombin beside factor
     * Xa. Each has one arrow, out to its neighbour, drawn from the side. It acts on the chain; it doesn't feed it.
     */
    side: z.array(id).optional(),
    /**
     * Node id → how it combines its arrows in, where two or more meet: `any` (the default) one live arrow in is
     * enough, at full strength; `all` every one is needed, so losing any turns it off, e.g. prothrombinase needs Xa
     * and Va; `adds` losing some makes it weaker, losing all turns it off, e.g. a clot with one half blocked.
     */
    gates: z.record(id, z.enum(['any', 'all', 'adds'])).default({}),
    /** In story order. Each step is one state of the picture. */
    steps: z.record(
      id,
      z.strictObject({
        caption: z.string().min(1),
        /** Nodes to add at this step. The first step shows every node if it lists none. Later steps keep what came before. */
        show: z.array(id).optional(),
        /** Drug name → the arrow(s) it blocks, e.g. Warfarin: "vit-k -> factors". Only for this step. */
        block: z.record(z.string().min(1), z.union([arrow, z.array(arrow).min(1)])).optional(),
        /** As block:, but each starts off: a comparison the learner turns on, e.g. Warfarin beside Apixaban. */
        compare: z.record(z.string().min(1), z.union([arrow, z.array(arrow).min(1)])).optional(),
        /**
         * As compare:, but labelled plainly ("-gatran: off", not "Compare -gatran: off"), for "turn each one on to
         * see where it works". The buttons go in the order written: write them down the chain, top to bottom.
         */
        toggle: z.record(z.string().min(1), z.union([arrow, z.array(arrow).min(1)])).optional(),
        /** Nodes to draw attention to at this step. */
        focus: z.array(id).optional(),
        /**
         * A test → the run of nodes it reads, bracketed beside them in a neutral style (not a drug's), e.g.
         * "INR (made for warfarin)": [vit-k, liver, factors]. Only for this step. Room is kept for it at every step.
         */
        measure: z.record(z.string().min(1), z.array(id).min(1)).optional(),
        /**
         * How the drug buttons behave. many (the default): each on or off, and they add up, e.g. warfarin beside
         * apixaban. one: a choice of one at a time, "where does this one work"; at most one starts on (under block:).
         */
        toggles: z.enum(['one', 'many']).default('many'),
      }),
    ),
  }),
  z.strictObject({
    /** A tank: a tap fills it (dose), a drain empties it (clearance); the level settles where they balance. */
    kind: z.literal('tank'),
    title: z.string().min(1),
    /** Label for the tap, e.g. Dose. */
    in: z.string().min(1).default('Dose'),
    /** Label for the drain, e.g. Kidneys. */
    out: z.string().min(1).default('Clearance'),
    /** The three zones, bottom to top. */
    bands: z.tuple([z.string(), z.string(), z.string()]).default(['Too little', 'Works', 'Too much']),
    steps: z.record(
      id,
      z.strictObject({
        caption: z.string().min(1),
        /** How far the tap is open: 1 is usual, 0.5 is half. */
        in: z.number().min(0).max(2),
        /** How wide the drain is: 1 is usual, 0.5 is half. */
        out: z.number().min(0.1).max(2),
      }),
    ),
  }),
  z.strictObject({
    /** Counts: 100 figures, coloured by what happens to them; a toggle compares two situations. */
    kind: z.literal('counts'),
    title: z.string().min(1),
    /** Who the 100 are, e.g. "people like her, over a year". */
    of: z.string().min(1),
    /** What can happen, in the order the figures fill. tone: harm (red), caution (amber), good (green). */
    groups: z.record(id, z.strictObject({ label: z.string().min(1), tone: z.enum(['harm', 'caution', 'good']) })),
    steps: z.record(
      id,
      z.strictObject({
        caption: z.string().min(1),
        /** A short name for this situation, for the toggle, e.g. "With apixaban". */
        label: z.string().min(1),
        /** How many of the 100, per group. The rest: nothing happens. */
        counts: z.record(id, z.number().int().min(0).max(100)),
        /** Another step to compare with: the toggle switches between them. */
        vs: id.optional(),
      }),
    ),
  }),
  z.strictObject({
    /** A feedback loop: things in a circle, each pushing the next the same way or the opposite way. */
    kind: z.literal('loop'),
    title: z.string().min(1),
    /** Node id → the words in its box, in order round the loop. 3 to 6. */
    nodes: z.record(id, z.string().min(1)),
    /** Each arrow round the loop: same (more makes more) or opposite (more makes less). */
    links: z.record(z.string().regex(EDGE, 'write a link as "from -> to", using node ids'), z.enum(['same', 'opposite'])),
    steps: z.record(
      id,
      z.strictObject({
        caption: z.string().min(1),
        /** Something nudges one node, e.g. { bp: up }: the change travels round the loop. */
        push: z.record(id, z.enum(['up', 'down'])).optional(),
        /** Drug name → the link it blocks, e.g. Beta blocker: "brain -> heart". The change stops there. */
        block: z.record(z.string().min(1), z.string().regex(EDGE, 'write a link as "from -> to"')).optional(),
        focus: z.array(id).optional(),
      }),
    ),
  }),
  z.strictObject({
    /**
     * A balance: weights on two sides of a beam, which tips towards the heavier, e.g. what pushes the blood to clot
     * against what pushes it to bleed. The learner can take weights off and put them back.
     */
    kind: z.literal('balance'),
    title: z.string().min(1),
    /** What each side stands for, e.g. Clotting and Bleeding. */
    left: z.string().min(1),
    right: z.string().min(1),
    /** What the beam says, tipped left, level, tipped right, e.g. [Clots, Balanced, Bleeds]. */
    tips: z.tuple([z.string().min(1), z.string().min(1), z.string().min(1)]),
    /** Weight id → its words (short: they sit inside a block), its side, and how heavy: 1 to 3. */
    weights: z.record(
      id,
      z.strictObject({
        label: z
          .string()
          .min(1)
          .refine(
            (l) => weightLines(l).length <= 2 && weightLines(l).every((line) => line.length <= WEIGHT_LINE),
            `a weight sits inside a block: up to ${WEIGHT_LINE} characters a line, two lines at most, and no word over ${WEIGHT_LINE}`,
          ),
        side: z.enum(['left', 'right']),
        weight: z.number().int().min(1).max(3).default(1),
      }),
    ),
    /** In story order. Each step starts from the one before. */
    steps: z.record(
      id,
      z.strictObject({
        caption: z.string().min(1),
        /** Weights to put on at this step. */
        add: z.array(id).optional(),
        /** Weights to take off at this step. The learner can put them back. */
        remove: z.array(id).optional(),
        /** Weights the learner can try, off to start with, e.g. a fix the story has not made yet. */
        offer: z.array(id).optional(),
      }),
    ),
    /**
     * Captions for a mix the learner makes by taking weights off or putting them back, when the beam alone would
     * mislead, e.g. aspirin without the apixaban. Shown in place of the step's caption when exactly these weights are on.
     */
    when: z.array(z.strictObject({ on: z.array(id), caption: z.string().min(1) })).default([]),
  }),
  z.strictObject({
    /** A curve: one thing against another, a dot on it the learner can slide, and what a step shifts. */
    kind: z.literal('curve'),
    title: z.string().min(1),
    x: axis,
    y: axis,
    /** The curve's family and its numbers. exponential: from (at x = 0) towards to; sigmoid: an S from low to high. */
    curve: z.discriminatedUnion('shape', [
      z.strictObject({ shape: z.literal('exponential'), from: z.number(), to: z.number(), rate: z.number().positive() }),
      z.strictObject({
        shape: z.literal('sigmoid'),
        low: z.number(),
        high: z.number(),
        /** The x where it is halfway. */
        mid: z.number(),
        slope: z.number().positive(),
      }),
      z.strictObject({
        /**
         * The level over time as doses go in and each one clears by half every half_life: it builds up to a steady
         * rise and fall. x is time; doses at 0, every, 2 × every…, until stop if given.
         */
        shape: z.literal('doses'),
        /** How much each dose adds, in y's units. */
        dose: z.number().positive(),
        every: z.number().positive(),
        half_life: z.number().positive(),
        /** A different first dose (a loading dose). */
        first: z.number().min(0).optional(),
        /** No doses after this time, so it washes out. */
        stop: z.number().optional(),
      }),
    ]),
    /**
     * Numbers of the curve the learner can change with a slider, e.g. half_life: { label: Half-life, unit: h,
     * min: 1, max: 10 }. In the order shown. The story's step sets where each starts.
     */
    sliders: z.record(z.string(), axis).optional(),
    /** A range of y that matters, e.g. the therapeutic window, and what to call below, inside and above it. */
    band: z
      .strictObject({
        from: z.number(),
        to: z.number(),
        names: z.tuple([z.string().min(1), z.string().min(1), z.string().min(1)]),
      })
      .optional(),
    steps: z.record(
      id,
      z.strictObject({
        caption: z.string().min(1),
        /** Where the dot sits on x. */
        at: z.number(),
        /** Where it was, shown faintly, with the way along the curve between. */
        was: z.number().optional(),
        /** Change some of the curve's numbers for this step, e.g. { mid: 2 } to shift it right. The old curve stays, faint. */
        shift: z.record(z.string(), z.number()).optional(),
      }),
    ),
  }),
]);
export type VisualYaml = z.infer<typeof visualSchema>;

/** A pick list: the same options for every medicine, or a list per medicine. */
const rxOptions = z.union([z.array(z.string().min(1)).min(1), z.record(z.string(), z.array(z.string().min(1)).min(1))]);
/** One value or a list of them: `dose: 5 mg` or `dose: [2.5 mg, 5 mg]`. */
const oneOrMore = z.preprocess((v) => (Array.isArray(v) ? v : [v]), z.array(z.coerce.string().min(1)).min(1));

/** A prescription pad in a case's prescriptions/ folder, shown with `# prescribe: <file name>`. */
export const prescriptionSchema = z.strictObject({
  /** The tab's label, e.g. "Anticoagulation". */
  title: z.string().min(1),
  fields: z.strictObject({
    drug: z.array(z.string().min(1)).min(2, 'offer at least two medicines'),
    dose: rxOptions,
    route: rxOptions.optional(),
    frequency: rxOptions.optional(),
    duration: rxOptions.optional(),
  }),
  /** In order: the first whose `when` matches wins. The last has no `when`: it catches everything else. */
  outcomes: z
    .array(
      z.strictObject({
        /** The Ink choice it leads to: `* [Issue it # rx: <this>] -> knot`. */
        rx: id,
        when: z
          .strictObject({
            drug: oneOrMore.optional(),
            dose: oneOrMore.optional(),
            route: oneOrMore.optional(),
            frequency: oneOrMore.optional(),
            duration: oneOrMore.optional(),
          })
          .optional(),
      }),
    )
    .min(2, 'give at least one outcome with a when:, then a last one without, for everything else'),
});
export type PrescriptionYaml = z.infer<typeof prescriptionSchema>;

/**
 * A band of a patient factor, each side as the source words it: `under` is strictly below, `at_most` includes the value
 * ("60 kg or less"); `at_least` includes it, `over` is strictly above. One upper and one lower bound at most.
 */
const band = z
  .strictObject({
    under: z.number().positive().optional(),
    at_most: z.number().min(0).optional(),
    at_least: z.number().min(0).optional(),
    over: z.number().min(0).optional(),
  })
  .refine((b) => Object.values(b).some((v) => v !== undefined), 'give under: or at_most:, at_least: or over:, or one of each')
  .refine((b) => b.under === undefined || b.at_most === undefined, 'give under: or at_most:, not both')
  .refine((b) => b.at_least === undefined || b.over === undefined, 'give at_least: or over:, not both');

const condition = z
  .strictObject({
    age: band.optional(),
    weight_kg: band.optional(),
    crcl: band.optional(),
    /** Read by creatinine clearance from age 75, unless the case's patient says otherwise (kidneys_by:). */
    egfr: band.optional(),
    /** The same, but read by eGFR at any age: for a medicine with a reason not to switch, given in a comment beside it. */
    egfr_any_age: band.optional(),
    creatinine: band.optional(),
    hepatic: z.array(z.enum(HEPATIC)).min(1).optional(),
  })
  .refine((c) => !c.egfr || !c.egfr_any_age, 'give egfr: or egfr_any_age:, not both');

/**
 * Patients who shouldn't have the medicine at all, at any dose: { avoid: true, when: { crcl: { under: 15 } } }. Before the
 * dose rules, so none of them gives such a patient a dose. For everyone (the wrong medicine for the indication), leave
 * the regimen out and list it under a pad's not_indicated: instead.
 */
const avoidRuleSchema = z.strictObject({
  avoid: z.literal(true),
  when: condition.refine((c) => Object.values(c).some((v) => v !== undefined), 'say which patients avoid it'),
  products: z.array(z.string().min(1)).min(1).optional(),
});

/** One row of a dose-range check: the first whose when: fits the patient applies. The last has no when:. */
const doseRuleSchema = z
  .strictObject({
    avoid: z.undefined().optional(),
    /** Which patients this row is for, e.g. { weight_kg: { under: 50 } }. Leave it off the last row: everyone else. */
    when: condition.optional(),
    /** Only for these products, when the form changes the dose (modified-release against immediate-release). */
    products: z.array(z.string().min(1)).min(1).optional(),
    /** A single dose: at most max, at least min if given. per_kg: true for mg/kg. */
    dose: z.strictObject({
      min: z.number().positive().optional(),
      max: z.number().positive(),
      unit: z.enum(UNITS),
      per_kg: z.boolean().optional(),
      /** For an infusion that keeps running: so much each minute or hour. { min: 3, max: 20, unit: microgram, per: minute } */
      per: z.enum(['minute', 'hour']).optional(),
    }),
    /** For a dose run in, not injected: over at least min minutes, and at most max. */
    over_minutes: z
      .strictObject({ min: z.number().positive().optional(), max: z.number().positive().optional() })
      .refine((o) => o.min !== undefined || o.max !== undefined, 'give min: or max:, or both')
      .optional(),
    /** For a dose that has to go in with glucose, this many grams of it, as insulin for a high potassium does. */
    glucose_g: z.strictObject({ min: z.number().positive(), max: z.number().positive() }).optional(),
    /** The most in 24 hours. never_over: a ceiling on one per kg, in the same unit ("60 mg/kg, and no more than 2 g": 2000). */
    daily_max: z
      .strictObject({
        amount: z.number().positive(),
        unit: z.enum(UNITS),
        per_kg: z.boolean().optional(),
        never_over: z.number().positive().optional(),
      })
      .refine((d) => d.never_over === undefined || (d.per_kg && d.never_over > d.amount), {
        path: ['never_over'],
        message:
          'never_over: is a ceiling on a daily_max: per kg, in the same unit: needs per_kg: true, and to be more than amount:',
      })
      .optional(),
    times_a_day: z.strictObject({ min: z.int().positive().optional(), max: z.int().positive().max(24) }).optional(),
    /** true for a medicine taken once a week (methotrexate): any order for every day is then too much. No times_a_day:. */
    weekly: z.literal(true).optional(),
    days: z.strictObject({ min: z.int().positive().optional(), max: z.int().positive().optional() }).optional(),
    /** true for a dose given once only (the BNF's "for 1 dose"): a reversal agent, a loading dose. Ordered as "once only". */
    once: z.literal(true).optional(),
    /** true for a medicine that has to be taken every time (an anticoagulant, a steroid course): "when required" is then too little. */
    regular: z.literal(true).optional(),
    /** IV covers IO (into the bone), which the pad offers and judges the same. */
    routes: z.array(z.enum(ROUTES).exclude(['IO'])).min(1),
  })
  .refine((r) => !r.once || (r.times_a_day === undefined && r.days === undefined && r.daily_max === undefined), {
    path: ['once'],
    message: 'a dose given once only has no times_a_day:, days: or daily_max: (its dose: is the most)',
  })
  .refine((r) => !r.dose.per || !(r.once || r.regular || r.times_a_day || r.days || r.daily_max || r.over_minutes), {
    path: ['dose', 'per'],
    message:
      'an infusion at a rate runs until it is stopped: no once:, regular:, times_a_day:, days:, daily_max: or over_minutes:',
  })
  .refine((r) => !r.weekly || !(r.once || r.dose.per || r.times_a_day || r.daily_max), {
    path: ['weekly'],
    message: 'a dose taken once a week has no once:, per:, times_a_day: or daily_max: (its dose: is the most)',
  })
  .refine((r) => !r.over_minutes || r.once, {
    path: ['over_minutes'],
    message: 'an infusion is ordered one bag at a time: a dose with over_minutes: needs once: true',
  })
  .refine((r) => !r.glucose_g || r.over_minutes, {
    path: ['glucose_g'],
    message: 'glucose is in the bag it is run in from: a dose with glucose_g: needs over_minutes: too',
  })
  .refine((r) => !r.once || !r.regular, {
    path: ['regular'],
    message: 'a dose given once only is not regular: keep one of them',
  });

/** The longest a checked_against: where: may be: a locator, not a summary of what is there. */
export const WHERE_MAX = 60;

/**
 * A page a regimen was checked against, and the place on it (a section, a recommendation, a PDF page). Not where its
 * words come from: a regimen is the generally accepted indication and dose in our own words, checked against two or
 * more publishers, never derived from one.
 */
const doseCheckSchema = z.strictObject({
  title: z.string().min(1),
  /**
   * Left out for the BNF, which is named and never linked ("BNF, Apixaban"), and for practice with nothing published:
   * then the title says whose, e.g. "Clinical lead's practice".
   */
  url: webAddress.optional(),
  /** Exactly where to look: "Indications and dose", "section 4.2", "rec 1.3.12", "p. 104". Not what it says. */
  where: z
    .string()
    .min(1)
    .max(
      WHERE_MAX,
      `where: says where to look (e.g. 'Indications and dose', 'section 4.2'), not what it says: ${WHERE_MAX} characters at most`,
    ),
  /** When these numbers were last checked against it; null until then, which pnpm check doesn't pass. */
  checked: isoDate.nullable(),
});

/** The longest an indication: and its who: may be: a label and a phrase, so neither can be a sentence from a label or the BNF. */
export const INDICATION_MAX = 40;
export const WHO_MAX = 95;

/**
 * content/formulary/icd11.yaml: the ICD-11 codes in use, with WHO's own title and address for each. WHO's licence (CC
 * BY-ND 3.0 IGO) wants all three kept together, and no title changed.
 */
export const icd11Schema = z.strictObject({
  release: z.string().regex(/^\d{4}-\d{2}$/, 'the ICD-11 release the titles are from, e.g. 2026-01'),
  codes: z.record(
    z.string().regex(/^[0-9A-Z]{4}(\.[0-9A-Z]{1,3})?$/, 'an ICD-11 code, e.g. BC81.3'),
    z.strictObject({
      title: z.string().min(1),
      uri: z
        .string()
        .regex(/^http:\/\/id\.who\.int\/icd\/release\/11\/mms\/\d+(\/(other|unspecified))?$/, "WHO's address for it"),
    }),
  ),
});
export type Icd11Yaml = z.infer<typeof icd11Schema>;

/**
 * A learner-formulary medicine: content/formulary/medicines/<name>.yaml. Selected indications, not a monograph: the
 * ones our cases use, and their neighbours. Written in our own words, every number sourced. It has no
 * status: the clinical lead ticks every change to it, as to any content, and the cases that use it have reviews of their own.
 */
export const learnerMedicineSchema = z.strictObject({
  /**
   * The dm+d VTM code ("dmd:777309005"), as in the prescribing scope builder; local:<id> where dm+d has none (it lists
   * prothrombin complex by brand only), whose products are then named as in the BNF.
   */
  id: z.string().regex(/^(dmd:\d+|local:[a-z0-9-]+)$/, 'use dmd:<VTM code>, e.g. dmd:777067000 for paracetamol'),
  name: z.string().min(1),
  /** The products learners can choose, named as in dm+d (as in the BNF for a local: medicine). */
  products: z.array(z.string().min(1)).min(1),
  /**
   * Its Misuse of Drugs Regulations 2001 schedule, if a controlled drug (the BNF marks each preparation): 2 and 3 carry
   * the prescription requirements, such as the total quantity in words and figures. products: for any that differ,
   * e.g. { schedule: 2, products: { Morphine sulfate 10mg/5ml oral solution: 5 } }.
   */
  controlled: z
    .strictObject({
      schedule: z.union([z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
      products: z.record(z.string(), z.union([z.literal(2), z.literal(3), z.literal(4), z.literal(5)])).optional(),
    })
    .optional(),
  /** One per indication, each with its dose rules. */
  regimens: z
    .array(
      z.strictObject({
        id,
        /**
         * What it is for, as a short label a colleague would say, in our own words: "Preventing stroke in AF". Never the
         * sentence a source has: anything that narrows it goes in who:.
         */
        indication: z
          .string()
          .min(1)
          .max(INDICATION_MAX, `indication: is a short label, ${INDICATION_MAX} characters at most: put the rest in who:`),
        /** Whom it is for, in our own words, with every limit on that: "Adults with non-valvular AF and a risk factor for stroke". */
        who: z.string().min(1).max(WHO_MAX, `who: is a phrase, ${WHO_MAX} characters at most`),
        /** What it is about, by id from content/conditions.yaml, as a case has. */
        conditions: z.array(id).min(1),
        /** The nearest ICD-11 codes, from content/formulary/icd11.yaml. Left out where none fits. */
        icd11: z.array(z.string()).min(1).optional(),
        /**
         * Two or more pages from different publishers (an SmPC, NICE, a trust guideline…) it was checked against.
         * pnpm check counts publishers by web address (www. and cks.nice.org.uk are both NICE); the BNF, by its name.
         */
        checked_against: z
          .array(doseCheckSchema)
          .min(1, 'every regimen is checked against two or more sources, from different publishers'),
        rules: z.array(z.discriminatedUnion('avoid', [avoidRuleSchema, doseRuleSchema])).min(1),
        /**
         * What a dispensing pharmacist would expect, roughly: past it, the learner gets a call asking "is that what you
         * meant?" Not wrong, so never a verdict. e.g. usual: { days: { max: 14 } }
         */
        usual: z
          .strictObject({
            days: z
              .strictObject({ min: z.number().int().positive().optional(), max: z.number().int().positive().optional() })
              .optional(),
          })
          .optional(),
      }),
    )
    .min(1, 'add one per indication: copy a regimen from a medicine like it, then check its numbers against two sources'),
  /**
   * The ready-made prescriptions a learner picks from once they choose the medicine, as an e-prescribing system offers
   * them (Cerner calls them order sentences). Each names the regimen it was written for, so picking another
   * indication's is the realistic slip it is. Written as "40 mg oral once a day for 5 days" or "500 mg oral every 6
   * hours when required".
   */
  ready_made: z
    .array(
      z.strictObject({
        for: id,
        order: z.string().min(1),
        /** Only for this product, when the order fits one form (a modified-release tablet, a liquid in ml). */
        product: z.string().min(1).optional(),
      }),
    )
    .min(2, 'offer at least two ready-made prescriptions'),
});
export type LearnerMedicineYaml = z.infer<typeof learnerMedicineSchema>;

/**
 * An order pad: a prescription pad whose orders come from the learner formulary, judged against the case's patient.
 * In a case's prescriptions/ folder, like any pad, and shown the same way (`# prescribe: <file name>`).
 */
export const orderPadSchema = z.strictObject({
  title: z.string().min(1),
  order: z
    .strictObject({
      /** A learner-formulary medicine: content/formulary/medicines/<this>.yaml. */
      medicine: id.optional(),
      /** Or several, for a pad where choosing between them is the point (paracetamol, ibuprofen, co-codamol…). */
      medicines: z.array(id).min(1).optional(),
      /** The regimen (indication) this case is about, by its id in each medicine. Its rules decide what is right. */
      indication: id,
      /**
       * Medicines on the pad on purpose with no regimen for its indication (aspirin, on a pad for stroke prevention in
       * AF): whatever is ordered for one is judged other-indication. Route its outcome with { medicine: <id> }.
       */
      not_indicated: z.array(id).min(1).optional(),
      /**
       * true for a prescription a pharmacy dispenses (community, outpatients, discharge): it says how much to supply,
       * and Schedule 2 and 3 controlled drugs need that total in words and figures. Leave it off for a ward chart,
       * which directs giving, not supply.
       */
      supply: z.boolean().optional(),
    })
    .refine((o) => (o.medicine === undefined) !== (o.medicines === undefined), 'give medicine: or medicines:, not both'),
  /**
   * In order: the first whose when: fits wins; the last has no when:. A when: is a verdict (or a list of them), or
   * { medicine: <id or ids>, product: <dm+d name or names>, verdict: <verdict or verdicts> }, each part optional.
   * product: is for when the strength or form is the point (co-codamol 8/500 or 30/500; a liquid for someone who
   * can't swallow tablets).
   */
  outcomes: z
    .array(
      z.strictObject({
        rx: id,
        when: z
          .union([
            z.enum(VERDICTS),
            z.array(z.enum(VERDICTS)).min(1),
            z.strictObject({
              medicine: z.union([id, z.array(id).min(1)]).optional(),
              product: z.union([z.string().min(1), z.array(z.string().min(1)).min(1)]).optional(),
              verdict: z.union([z.enum(VERDICTS), z.array(z.enum(VERDICTS)).min(1)]).optional(),
            }),
          ])
          .optional(),
        /**
         * When someone in the story stops the order and the learner changes it: the dose it becomes, right for this
         * patient. The chart then shows that, and the record says what was written first. The medicine stays the same;
         * give the product too, `{ product: <dm+d name>, dose: <order> }`, if only one strength or form will do.
         */
        corrected: z
          .union([
            z.string().min(1),
            z.strictObject({
              product: z.string().min(1),
              dose: z.string().min(1),
            }),
          ])
          .optional(),
      }),
    )
    .min(2, 'give at least one outcome with a when:, then a last one without, for everything else'),
});
export type OrderPadYaml = z.infer<typeof orderPadSchema>;

/**
 * A medicines chart: what to do with each medicine on the chart now, and blank lines to start one, signed as a whole and
 * judged against the case's plan:. In a case's prescriptions/ folder, shown like a pad (`# prescribe: <file name>`).
 */
export const chartPadSchema = z.strictObject({
  title: z.string().min(1),
  chart: z
    .strictObject({
      /**
       * What the learner can start, on lines they add: learner-formulary medicines, as on an order pad. Give some on
       * every chart, even where nothing new is needed: a chart with no way to start anything gives that away.
       */
      medicine: id.optional(),
      medicines: z.array(id).min(1).optional(),
      /**
       * The regimen (indication) new lines are judged by, by its id in each medicine. Needed with medicines:. A list
       * where they differ ([af, af-rate]): each medicine is judged by the first of them it has.
       */
      indication: z.union([id, z.array(id).min(1)]).optional(),
      /** The most lines a learner can add (4 if not given). Never shown, so it gives nothing away. */
      most: z.int().min(1).max(8).optional(),
      /**
       * Change unrolls the order pad's form under the row, at the dose it is on now. These are its ready-mades, by
       * medicine, e.g. { Bisoprolol 5mg tablets: [2.5 mg oral once a day, 10 mg oral once a day] }; each is an order
       * as the form writes it. Left out, the form alone; any order it writes counts, so the plan's must read as one.
       */
      doses: z
        .record(
          z.string().min(1),
          z
            .array(
              z.string().superRefine((d, ctx) => {
                const order = parseOrder(d);
                if (typeof order === 'string') ctx.addIssue({ code: 'custom', message: `"${d}": ${order}` });
              }),
            )
            .min(2, 'offer at least two doses'),
        )
        .optional(),
      /**
       * The story's # rx: choices, worst first, e.g. [harm, partial, good]. The worst row picks one: a row that differs
       * from the plan leads to its item's else:, or to the second-worst; the last is for every row as an expert's.
       */
      outcomes: z
        .array(id)
        .min(2, 'give at least two, worst first: the last is for a chart as an expert would write it')
        .refine((o) => new Set(o).size === o.length, 'each outcome once'),
    })
    .refine((c) => !(c.medicine && c.medicines), 'give medicine: or medicines:, not both')
    .refine((c) => !(c.medicine || c.medicines) === !c.indication, {
      message: 'new lines are judged by an indication: give medicines: (from the learner formulary) and indication: together',
    })
    .refine((c) => c.most === undefined || c.medicine || c.medicines, {
      message: 'most: limits the lines to start a medicine on: give medicines: and indication: too',
    }),
});
export type ChartPadYaml = z.infer<typeof chartPadSchema>;

/** A row's part that can be marked out of date: any of a row's fields. */
const listField = z.enum(LIST_FIELDS);

/**
 * A list of patients: content/cases/<topic>/<id>/sources/<name>.yaml, shown with `# list: <name>`. A handover note, a
 * community visit list or a ward's e-bedboard: the data is the same, the look a template. Who wrote it and when is
 * what to trust it by, and any entry can be out of date: the case shows the truth later, and the ending names it.
 */
export const patientListSchema = z.strictObject({
  kind: z.literal('patient-list'),
  /** How it looks: handover (a typed note), community (a day's visits) or bedboard (a ward system). */
  look: z.enum(['handover', 'community', 'bedboard']).default('handover'),
  title: z.string().min(1),
  /** Who wrote it, and when, as the list says: { by: Night FY1, at: "07:40" }. */
  written: z.strictObject({ by: z.string().min(1), at: z.string().min(1) }),
  patients: z
    .array(
      z.strictObject({
        /** Where they are: a bed, an address. Unique: it names the row. */
        where: z.string().min(1),
        /** The case's own patient: their name and age come from case.yaml. */
        case: z.literal(true).optional(),
        /** Anyone else on the list: "Edna Price, 88". */
        patient: z.string().min(1).optional(),
        problem: z.string().min(1).optional(),
        plan: z.string().min(1).optional(),
        meds: z.string().min(1).optional(),
        notes: z.string().min(1).optional(),
        /** What was out of date, by field, with what was true: { meds: Apixaban was stopped last night. } */
        stale: z.partialRecord(listField, z.string().min(1)).optional(),
      }),
    )
    .min(2, 'a list has at least two patients'),
  /**
   * "Who do you see first?", shown with `# pick: <name>`: the learner chooses one. Each patient, by where, marked first
   * (exactly one), reasonable, or can-wait, with why.
   */
  first: z
    .strictObject({
      ask: z.string().min(1).optional(),
      expert: z.record(z.string(), z.strictObject({ mark: z.enum(['first', 'reasonable', 'can-wait']), why: z.string().min(1) })),
    })
    .optional(),
});
export type PatientListYaml = z.infer<typeof patientListSchema>;

/** A point on an image: fractions of its width and height, each 0 to 1. */
const AT = 'a point is [x, y]: fractions of the width and height, each 0 to 1 (0.5 is the middle)';
const fraction = z.number({ error: AT }).min(0, { error: AT }).max(1, { error: AT });
const at = z.tuple([fraction, fraction], { error: AT });
export const ONE_SHAPE = 'give each mark one shape: point, ellipse, line or polygon';
export const shapesOn = (m: { point?: unknown; ellipse?: unknown; line?: unknown; polygon?: unknown }) =>
  [m.point, m.ellipse, m.line, m.polygon].filter((x) => x !== undefined).length;

/**
 * Sent from Casebook Media (its Put in Casebook), where its marks are made: which item it is there, and which version of
 * it this is, so it can tell what Casebook has and whether it has changed since. Both files are written again each time,
 * all but spot:, which is Casebook's own.
 */
const sent = { item: id.optional(), version: z.string().optional() };

/** A figure from an open paper may carry these; the paper says which. */
export const FIGURE_LICENCES = ['CC BY 2.0', 'CC BY 4.0'] as const;
/** A figure from an open paper: an ECG printed in a case report, copied (an image) or traced (an ECG, or a rhythm). */
const figureSource = z.strictObject({
  site: z.literal('figure'),
  by: z.string().min(1),
  paper: z.string().min(1),
  /** Where it was published, and the year. */
  journal: z.string().min(1),
  doi: z.string().regex(/^10\.\d{4,}\/\S+$/, 'the DOI alone, starting 10.'),
  /** Which figure, and which part of it. */
  figure: z.string().min(1),
  saved: isoDate,
});

/**
 * An image: content/media/<subject>/<id>/media.yaml beside the file. Copied in from an allowlisted open source (never
 * hotlinked), with where it came from and its licence; marks in layers drawn over it, at fractions of its size.
 */
export const mediaSchema = z.strictObject({
  ...sent,
  title: z.string().min(1),
  /** What it is, for anyone who can't see it: "CT head without contrast, one axial slice". */
  alt: z.string().min(1),
  /** The image file beside this one. */
  file: z.string().regex(/^[\w.-]+\.(png|jpe?g|webp)$/i, 'name a .png, .jpg or .webp beside media.yaml'),
  /** Its checksum, so a changed image is noticed and its marks checked again. pnpm media add writes it. */
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  /** Its marks as Casebook Media drew them (scripts/lib/drawn.ts): then the marks below have no shapes of their own. */
  drawn: z.literal('drawn.json').optional(),
  source: z.discriminatedUnion('site', [
    z.strictObject({
      /** Which allowlisted source (SOURCES in scripts/lib/media.ts), or own (drawn for Casebook). */
      site: z.enum(['radiopaedia', 'wikimedia-commons', 'nc-commons', 'pocus-atlas', 'own']),
      url: webAddress.optional(),
      /** As the source credits them. */
      author: z.string().min(1),
      /** Radiopaedia's case id, which its licence asks to be cited. */
      rid: z.int().positive().optional(),
      /** When it was saved from the source. */
      saved: isoDate,
    }),
    figureSource,
  ]),
  licence: z.string().min(1),
  layers: z
    .array(
      z.strictObject({
        id,
        label: z.string().min(1),
        marks: z.array(
          z
            .strictObject({
              id,
              label: z.string().min(1),
              /** What it shows, in a sentence: read out, and shown when the layer is on. Optional on a drawn one. */
              describe: z.string().min(1).optional(),
              point: at.optional(),
              ellipse: z.strictObject({ at, r: at }).optional(),
              line: z.array(at).min(2).optional(),
              polygon: z.array(at).min(3).optional(),
            })
            .refine((m) => shapesOn(m) <= 1, ONE_SHAPE),
        ),
      }),
    )
    .default([]),
  /** "Anything here you would act on now?", shown with `# spot:`: the marks that matter, by id. */
  spot: z
    .strictObject({
      ask: z.string().min(1).default('Anything here you would act on now?'),
      /** Empty for an image with nothing to act on: then "nothing" is the right answer. */
      find: z.array(id),
      /**
       * How many marks the learner may place: 5 unless set. The same on every image, so it never hints at how many
       * there are to find; more than 5 things to find needs it set higher.
       */
      most: z.int().min(1).max(9).optional(),
    })
    .optional(),
});
export type MediaYaml = z.infer<typeof mediaSchema>;

/**
 * An ECG's media.yaml, in content/media/ecg/<id>/: its samples are ecg.json beside it, written by pnpm media ecg from
 * an open dataset, or by Casebook Media, which can also trace one printed in an open paper. Its marks are each on one
 * lead, for a stretch of the ten seconds: what to look at, and where.
 */
const stretch = z.strictObject({ from: z.number().min(0), to: z.number().positive() });
const ecgLead = z.enum(ECG_LEADS, `a lead as written on an ECG: ${ECG_LEADS.join(', ')}`);
/** A stretch: as tall as the row, or from and to so many millivolts (mv: [-0.25, 0.25] hugs the baseline). */
const ecgBox = stretch.extend({ mv: z.tuple([z.number(), z.number()]).optional() });
const forwards = [(b: { from: number; to: number }) => b.from < b.to, 'from: comes before to:'] as const;
const lowToHigh = [(b: { mv?: [number, number] | undefined }) => !b.mv || b.mv[0] < b.mv[1], 'mv: is [low, high]'] as const;

const ecgBeats = stretch
  .extend({
    lead: ecgLead.optional(),
    label: z.string().min(1).max(4).optional(),
    gaps: z.boolean().optional(),
    times: z.array(z.number().min(0)).min(1).optional(),
  })
  .refine((b) => b.from < b.to, 'from: comes before to:');

export const ecgMediaSchema = z
  .strictObject({
    ...sent,
    title: z.string().min(1),
    /** What it shows, for anyone who can't see it: "12-lead ECG: atrial fibrillation, rate about 80". */
    alt: z.string().min(1),
    file: z.literal('ecg.json', 'the samples are ecg.json, beside media.yaml (pnpm media ecg writes it)'),
    sha256: z.string().regex(/^[0-9a-f]{64}$/),
    source: z.discriminatedUnion('site', [
      z.strictObject({
        /** PTB-XL, on PhysioNet, by its record number (the ECG picker shows it). */
        site: z.literal('ptb-xl'),
        record: z.int().positive(),
        saved: isoDate,
      }),
      /**
       * Traced from a 12-lead printed in an open paper: ten seconds, each lead only in the quarter the print shows it in
       * (lead II, the rhythm strip, in all of them), and 0 elsewhere, which is not a recording of anything.
       */
      figureSource,
    ]),
    licence: z.enum(FIGURE_LICENCES),
    layers: z
      .array(
        z.strictObject({
          id,
          label: z.string().min(1),
          marks: z.array(
            z
              .strictObject({
                id,
                label: z.string().min(1),
                /** What it shows, in a sentence: read out, and shown when the layer is on. */
                describe: z.string().min(1).optional(),
                /** The lead it is on, as written on an ECG: II, aVF, V1. */
                lead: ecgLead,
                // Times are seconds from the start: on the 12-lead, a lead shows only its quarter (I, II, III 0–2.5 s;
                // aVR, aVL, aVF 2.5–5 s; V1–V3 5–7.5 s; V4–V6 7.5–10 s), and the rhythm strip (II) all ten.
                box: ecgBox
                  .refine(...forwards)
                  .refine(...lowToHigh)
                  .optional(),
                /** Several, for one thing seen in several places: all with its number. Each on the mark's lead, or its own. */
                boxes: z
                  .array(
                    ecgBox
                      .extend({ lead: ecgLead.optional() })
                      .refine(...forwards)
                      .refine(...lowToHigh),
                  )
                  .min(1)
                  .optional(),
                /** Arrows pointing down at the trace at these times, on the mark's lead or another; the tip finds the trace. */
                arrows: z
                  .array(
                    z.strictObject({
                      at: z.number().min(0),
                      lead: ecgLead.optional(),
                      label: z.string().min(1).max(4).optional(),
                    }),
                  )
                  .min(1)
                  .optional(),
                /**
                 * An arrow at every beat from and to these times, found from the trace (or at times:, once a person has
                 * corrected them); gaps: true adds the time between each. A list of them, for more than one lead.
                 */
                beats: z.preprocess((b) => (Array.isArray(b) ? b : [b]), z.array(ecgBeats).min(1)).optional(),
              })
              .refine((m) => !(m.box && m.boxes), 'give the mark box: or boxes:, not both')
              .refine((m) => m.box || m.boxes || m.arrows || m.beats, 'give the mark a box:, boxes:, arrows: or beats:'),
          ),
        }),
      )
      .default([]),
  })
  .refine((m) => m.source.site === 'figure' || m.licence === 'CC BY 4.0', { path: ['licence'], message: 'PTB-XL is CC BY 4.0' });
export type EcgMediaYaml = z.infer<typeof ecgMediaSchema>;

/**
 * An arrest rhythm's media.yaml, in content/media/rhythm/<id>/: one lead, for the bedside monitor, played as recorded
 * (pnpm media rhythm writes it). It goes round from loop_from: what comes before that is seen once.
 */
/** What pnpm media drawn can draw: rhythms no open recording shows (scripts/lib/drawn-rhythms.ts). */
export const DRAWN_SHAPES = ['narrowing'] as const;
export type DrawnShape = (typeof DRAWN_SHAPES)[number];
export const rhythmMediaSchema = z
  .strictObject({
    title: z.string().min(1),
    /** What it looks like, for anyone who can't see it, without naming it: the learner may have to. */
    alt: z.string().min(1),
    file: z.literal('ecg.json', 'the samples are ecg.json, beside media.yaml (pnpm media rhythm writes it)'),
    sha256: z.string().regex(/^[0-9a-f]{64}$/),
    source: z.discriminatedUnion('site', [
      z.strictObject({
        site: z.enum(['vfdb', 'cudb']),
        record: z.string().regex(/^\w+$/),
        /** Where in the record the clip starts, in seconds. */
        from: z.number().min(0),
        saved: isoDate,
      }),
      /** Traced by hand from an ECG printed in an open paper: its scale taken from the grid, nothing redrawn. */
      figureSource,
      /** Drawn for Casebook, and always said to be: pnpm media drawn. */
      z.strictObject({ site: z.literal('drawn'), shape: z.enum(DRAWN_SHAPES), saved: isoDate }),
    ]),
    licence: z.enum(['ODC-By 1.0', 'CC BY 2.0', 'CC BY 4.0', 'MIT']),
    loop_from: z.number().min(0),
    /** Beats a minute, if it has a countable rate; null if a monitor could only show --. */
    rate: z.int().positive().nullable(),
    /** When the patient changes, in seconds from its start: the monitor's other numbers hold until then. */
    changes_at: z.number().positive().optional(),
  })
  .refine(
    ({ source: { site }, licence }) =>
      site === 'drawn' ? licence === 'MIT' : site === 'figure' ? licence.startsWith('CC BY') : licence === 'ODC-By 1.0',
    'licence: ODC-By 1.0 for vfdb and cudb, CC BY for a paper’s figure, MIT for one drawn',
  )
  .refine((m) => (m.changes_at ?? 0) <= m.loop_from, 'changes_at: comes before loop_from:, or it would happen again and again');
export type RhythmYaml = z.infer<typeof rhythmMediaSchema>;
