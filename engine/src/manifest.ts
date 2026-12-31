/** The JSON contract between the build (scripts/lib/build-content.ts) and the player. */
import type { CaseKind, Outcome, Tier } from './tags.ts';
import type { Range } from './flag.ts';
import type { PatientFactors, Regimen, Verdict } from './player/prescribing/dosing.ts';

export type CaseStatus = 'draft' | 'review' | 'published';

export interface ManifestCase {
  id: string;
  title: string;
  tier: Tier;
  /** A primer teaches the basics before the cases: no map, no endings, and a way to skip it. */
  kind: CaseKind;
  est_minutes: number;
  /** `under-review` means the clinical review lapsed: the case is withheld until it is re-reviewed. */
  status: CaseStatus | 'under-review';
  /** When its clinical review lapses (YYYY-MM-DD), if it has been reviewed: for tutors' and authors' reminders. */
  review_due: string | null;
  /** What it is about, from content/conditions.yaml, in the order the case gives them. */
  conditions: { id: string; name: string }[];
  /** Its medicines (record, plan and story), as dm+d medicines (VTMs), by name: for finding cases by medicine. */
  medicines: { code: string; name: string }[];
}

/** A pathway, or one case at its own address: then only that case, and no takeaways. */
export interface PathwayManifest {
  schema: 1;
  /** Its page, from the site base: v1/demo/hello/, or a case's own, 4271/. */
  path: string;
  title: string;
  summary: string;
  status: CaseStatus;
  cases: ManifestCase[];
  /** The unit's rules to remember, one line each, with their references: from the pathway's takeaways. */
  takeaways: Takeaway[];
  /**
   * The frameworks its cases cite, and in each the competencies they practise, in the framework's order, each with the
   * cases (by title, in the pathway's order) that cite it and the numbered statements (7.2) each cites: none if it
   * cites the competency whole.
   */
  frameworks: PathwayFramework[];
  /** Old case id → current case id, so old links keep working. */
  aliases: Record<string, string>;
}

/** The competency frameworks cases can cite: their names, codes and statements are in scripts/lib/competencies.ts. */
export const FRAMEWORK_IDS = ['rps', 'rcem'] as const;
export type FrameworkId = (typeof FRAMEWORK_IDS)[number];

export interface PathwayFramework {
  id: FrameworkId;
  /** What its codes start with, and how its statements are named: `RPS 7.2`. */
  prefix: string;
  name: string;
  citation: string;
  url: string;
  /** `item`: the framework's own code, `7` or `NepC3`. */
  competencies: { code: string; item: string; name: string; cases: { title: string; statements: string[] }[] }[];
}

export interface Takeaway {
  text: string;
  refs: Ref[];
}

export interface CaseFile {
  schema: 1;
  id: string;
  title: string;
  status: CaseStatus;
  kind: CaseKind;
  /** Site path of the medicines a learner can search for (a JSON list of names), if any pad here is searchable. */
  formulary: string | null;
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
  /** The fictional patient on the case's reports, from case.yaml. */
  patient: Patient | null;
  /** Only the reports this case shows, with ranges and flags worked out at build time. */
  reports: Record<string, Report>;
  /** Only the visual building blocks this case shows. */
  visuals: Record<string, Visual>;
  /** The patient's medicines on their GP record as the case starts, from case.yaml. */
  medicines: Medicine[];
  /** What an expert would do with each medicine, for `# compare`. */
  plan: PlanItem[];
  /** Only the prescription pads this case shows. */
  prescriptions: Record<string, Prescription>;
  /** Versions by setting or patient, the default first; empty if the case has one version. */
  versions: { id: string; label: string }[];
  /** Its versions are different patients behind the same opening line: one is drawn at random unless the link names one. */
  random?: true;
  /** Every ECG here is the 12-lead, at every level. */
  twelveLead?: true;
  /** The marks on its ECGs and images wait for the end of the story. */
  marksAtEnd?: true;
  /** It has a bedside monitor (`# bedside:`), which is there from the first scene, so nothing moves when it is used. */
  bedside?: true;
  /** And at some point it shows carbon dioxide, so there is a place for it throughout. */
  capnograph?: true;
  /** Teaching ranges for the tests its `# labs:` name, by name in lower case, to flag them in the scribe's record. */
  labRanges?: Record<string, Range & { unit: string }>;
  /** A patient can come to harm in it (`# outcome: harm`): said under its title, or in its prebrief. */
  endsBadly?: true;
  /** What to say before the story starts, in an intense case. */
  prebrief?: Prebrief;
  /** The ambulance's call, for `# prealert`. */
  prealert?: Prealert;
  /** Only the pick lists this case shows: case.yaml's, and a patient list's "who first?" under the list's own name. */
  picks: Record<string, Pick>;
  /** Only the patient lists this case shows, from its sources/ folder. */
  lists: Record<string, PatientList>;
  /** Only the images this case shows (`# image:`, `# spot:`), from content/media/. */
  images: Record<string, CaseImage>;
  /** Only the ECGs this case shows (`# ecg:`), from content/media/ecg/. */
  ecgs?: Record<string, CaseEcg>;
  /** Only the quizzes this case shows. */
  quizzes: Record<string, Quiz>;
  calculators: Record<string, Calculator>;
  /** Only the differentials this case shows, with every patient's answers. */
  differentials?: Record<string, Differential>;
  /** A showcase case's "make one like this": what to ask Claude for, and the case's files on GitHub. */
  make?: { ask: string; files: string };
}

export type PickExpert = 'essential' | 'useful' | 'unneeded' | 'harmful';

/**
 * A calculator (`# widget: <id>`): the learner enters the values, sees the working and any trap, and the story gets
 * the result. Cockcroft–Gault for now. Age and sex come from the case's patient; ideal weight from height.
 */
export interface Calculator {
  formula: 'cockcroft-gault';
  title: string;
  age: number;
  sex: 'F' | 'M';
  /** Actual body weight, kg. */
  weight: number;
  height: number | null;
  /** Ideal body weight (Devine), kg, if a height is given. */
  ideal: number | null;
  /** Serum creatinine, µmol/L. */
  creatinine: number;
  /** The eGFR the case shows, if any: the commonest trap. */
  egfr: number | null;
  /** Which weight the case expects. */
  use: 'actual' | 'ideal';
  /** Why that weight, in a sentence, shown if the learner used the other. */
  why: string | null;
}

/** The parts of a row on a patient list, in the order they are shown. */
export const LIST_FIELDS = ['where', 'patient', 'problem', 'plan', 'meds', 'notes'] as const;
export type ListField = (typeof LIST_FIELDS)[number];
export const LIST_LABEL: Record<ListField, string> = {
  where: 'Where',
  patient: 'Patient',
  problem: 'Problem',
  plan: 'Plan',
  meds: 'Medicines',
  notes: 'Notes',
};

/**
 * A list of patients (`# list:`): a handover note, a community visit list or a ward's e-bedboard. Who wrote it and when
 * is what to trust it by: any entry may be out of date, which the case shows later and the ending names.
 */
export interface PatientList {
  /** How it looks: a typed handover note, a day's visits, a ward system. The data is the same. */
  look: 'handover' | 'community' | 'bedboard';
  title: string;
  written: { by: string; at: string };
  /** The fields any row has, in LIST_FIELDS order. */
  columns: ListField[];
  rows: {
    /** The case's own patient. */
    case: boolean;
    cells: Partial<Record<ListField, string>>;
    /** Fields that were out of date when it was read: field → what was true. */
    stale: Partial<Record<ListField, string>>;
  }[];
}

/** A point on an image, as fractions of its width and height (0 to 1): it survives any size the image is shown at. */
export type At = [number, number];
/** What a mark draws: a point, an ellipse, a line (a midline, a tube) or an outline. */
export type Shape =
  | { kind: 'point'; at: At }
  | { kind: 'ellipse'; at: At; r: At }
  | { kind: 'line'; points: At[] }
  | { kind: 'polygon'; points: At[] }
  /** Drawn in Casebook Media (CaseImage.drawn): only where it is, one ring or line for each shape, to tell if it was found. */
  | { kind: 'drawn'; rings: { points: At[]; closed: boolean }[] };

/**
 * An image's marks as Casebook Media drew them, fetched from CaseImage.drawn: SVG in the picture's own pixels, of which
 * `view` is the part on show. On a clip, one drawing for each frame. pnpm check allows nothing in them but plain shapes.
 */
export interface Drawing {
  view: [x: number, y: number, width: number, height: number];
  marks: Record<string, { svg: string | string[] }>;
  /** What has no label, so isn't listed, by the layer it is shown with. */
  loose?: Record<string, string | string[]> | undefined;
}

/**
 * An image (`# image:`): a picture copied in from an allowlisted open source, with its attribution, and layers of
 * marks drawn over it that the learner turns on and off. `# spot:` asks them to find what matters first.
 */
export interface CaseImage {
  title: string;
  alt: string;
  /** Site-relative path to the file. */
  src: string;
  /** Site-relative path to its marks as drawn in Casebook Media (a Drawing); left out, each mark's shape is drawn. */
  drawn?: string | undefined;
  /** It moves: src is every frame on one sheet, this many across, and width and height are one frame's. */
  clip?: { frames: number; cols: number; fps: number } | undefined;
  width: number;
  height: number;
  /**
   * Shown under the image, always: who made it, where from, and its licence, worded as the source asks (some parts
   * links: "Image from a [Radiopaedia.org] case, courtesy of …. [rID: 180386]").
   */
  credit: {
    parts: { text: string; url?: string | undefined }[];
    licence: string;
    licenceUrl: string;
    /** From a paper whose title may tell the diagnosis: its licence is in sight, and the paper waits behind a click. */
    tells?: boolean;
  };
  layers: { id: string; label: string; marks: { id: string; label: string; describe: string; shape: Shape }[] }[];
  /** "Anything here you would act on now?": the marks to find, and how many taps the learner has. */
  spot: { ask: string; find: string[]; most: number } | null;
}

/** The twelve leads, in the order an ECG is read. */
export const ECG_LEADS = ['I', 'II', 'III', 'aVR', 'aVL', 'aVF', 'V1', 'V2', 'V3', 'V4', 'V5', 'V6'] as const;
export type EcgLead = (typeof ECG_LEADS)[number];

/** An ECG, drawn from its samples (`# ecg:`), with its credit and layers of marks, each on one lead for a stretch of time. */
export interface CaseEcg {
  title: string;
  alt: string;
  /** Site-relative path to its samples: an EcgSignal. */
  src: string;
  seconds: number;
  credit: CaseImage['credit'];
  layers: {
    id: string;
    label: string;
    marks: EcgMark[];
  }[];
  /** An arrest rhythm: one lead, for the bedside monitor, played as it was recorded. */
  rhythm?: {
    /** After playing through, it goes round from here, in seconds: what comes before happens once (a shock, say). */
    loopFrom: number;
    /** The rate it has, if a monitor could count one. */
    rate: number | null;
    /** When the patient changes, in seconds: the other numbers hold until then. */
    changesAt: number | null;
    /** From a recording's own samples, traced from an ECG in an open paper, or drawn for Casebook: its credit says which. */
    made: 'recorded' | 'traced' | 'drawn';
  };
}

/**
 * A mark on an ECG, on one lead, in seconds from the start: it shows wherever that lead is drawn at that time (on the
 * 12-lead each lead has its quarter; on the rhythm strip, all ten seconds). One or more of:
 * - boxes: stretches, each as tall as the row or, given mv, from and to so many millivolts (to hug the baseline, say),
 *   on the mark's lead or another: one thing seen in several places, so all with its number;
 * - arrows: pointing down at the trace at given times, each optionally labelled ("R", "P"), on either too;
 * - beats: an arrow at every beat in a stretch, found from the trace (or at times, once a person has corrected them),
 *   and with gaps, the time between each in ms; one stretch for each lead.
 */
export interface EcgMark {
  id: string;
  label: string;
  describe: string;
  lead: EcgLead;
  boxes?: { from: number; to: number; lead: EcgLead; mv?: [number, number] }[];
  arrows?: { at: number; lead: EcgLead; label?: string }[];
  beats?: { from: number; to: number; lead: EcgLead; label?: string; gaps?: boolean; times?: number[] }[];
}

/** Said before an intense case starts, with what is true of every case (player/prebrief.ts). */
export interface Prebrief {
  /** Who you are, and what you are walking into. */
  role: string;
  /** What is in it that could upset someone. */
  contains: string;
  /** Can it end badly? */
  badly: string;
  /** Does that happen whatever they do? */
  decided: string;
  /** How long to allow: the case's est_minutes. */
  minutes: number;
}

/** An ambulance's pre-alert call: the headline and arrival time first, then ATMIST. */
export interface Prealert {
  headline: string;
  /** 10:06 */
  arriving: string;
  age: string;
  time: string;
  problem: string;
  information: string;
  signs: string;
  /** When the signs were taken: the patient who arrives may be different. */
  signs_at: string;
  treatment: string;
}

/** A list the learner picks from, then sees beside an expert's view (`# pick:`). */
export interface Pick {
  /** Getting ready: what matters is what happens next, so an expert's view waits for the end of the story. */
  prepare?: boolean | undefined;
  /** "Who do you see first?" on a patient list: one patient, marked see first, reasonable, or can wait. */
  first?: boolean;
  title: string;
  ask: string;
  /** At most this many; null for any number. */
  choose: number | null;
  /** points: what ticking it adds to a score; null on every option if the list is not a score. */
  /** id: for the story to respond to: VAR <pick>_<id>, 1 if ticked. */
  options: { text: string; expert: PickExpert; why: string | null; points: number | null; id?: string | undefined }[];
}

/** What a question is part of, in the order a clinician works. */
export const LOOK_HOW = ['symptom', 'background', 'examine'] as const;
export type LookHow = (typeof LOOK_HOW)[number];
export const LOOK_LABEL: Record<LookHow, string> = {
  symptom: 'Ask about the problem',
  background: 'Ask about the background',
  examine: 'Examine',
};

/** What one answer does to one diagnosis: a likelihood ratio, from a paper. */
export interface FindingShift {
  /** Over 1 makes the diagnosis more likely, under 1 less. Where studies only gave a range, its end nearer 1. */
  lr: number;
  low: number;
  high: number;
  /** What low to high is: a 95% confidence interval, or the lowest and highest across studies. */
  spread: 'ci' | 'range';
  /** A reference's id, and where in it. */
  ref: string;
  where: string;
}

/**
 * Something to ask or examine, and the answers it can have, from content/findings.yaml. A diagnosis with no shift for an
 * answer has no figure in our sources.
 */
export interface Question {
  id: string;
  how: LookHow;
  /** On its button: "How did it start?" */
  ask: string;
  /** The story tells it from the start, so it can't be asked; what it is worth still counts. */
  given: boolean;
  answers: Record<string, { name: string; shifts: Record<string, FindingShift> }>;
}

/** What one patient says, or shows, to one question. */
export interface PatientAnswer {
  answer: string;
  result: string;
  /** For the case notes: a line of History, and observations ("HR 110"). */
  history: string | null;
  obs: string | null;
}

/** A differential: say what it could be (`# stand:`), ask and examine (`# gather:`), commit, then see how it went. */
export interface Differential {
  title: string;
  /** How many questions the learner has time for. */
  looks: number;
  /** dangerous: missing it can't be put right later, so at # commit each is marked unlikely enough, or possible. */
  diagnoses: { id: string; name: string; dangerous: boolean }[];
  /** The one that stands for "Not sure what it is": first on the list, and where everyone starts. */
  unsure: string;
  questions: Question[];
  /** What a test is called when they say what mattered most: never its result. given: done before they start. */
  tests: { id: string; name: string; given: boolean }[];
  /** Each patient's answers, by version id; one patient if the case has no versions. */
  patients: Record<string, Record<string, PatientAnswer>>;
  /** By patient, what settled each dangerous diagnosis, by its id: with the evidence (`# reasoning:`). */
  settled: Record<string, Record<string, string>>;
  /** By patient, one good way to spend the questions, for looking back (`# reasoning:`). */
  model: Record<string, ModelWay>;
}

/** What to ask to back up what it was, and to make the one most worth excluding unlikely. */
export interface ModelWay {
  /** What this patient has, and the questions that point to it. */
  had: string;
  back: string[];
  /** The dangerous one to exclude first, and the questions that do it. */
  exclude: string;
  clear: string[];
  /** What else counts, besides those questions: what the story tells everyone (given), and tests. */
  also: string[];
}

/** Single-best-answer questions on one page, answered together, then marked (`# quiz:`). */
export interface Quiz {
  title: string;
  /** A line above the questions, e.g. "Choose the best answer to each." Null for none. */
  ask: string | null;
  questions: QuizQuestion[];
}

export interface QuizQuestion {
  ask: string;
  /** What to look up in the BNF to answer it, e.g. "warfarin: interactions". Null for none. */
  bnf: string | null;
  /** Ref ids, shown under the question once it is marked. */
  refs: string[];
  /** Exactly one is best. Every option says why. */
  options: { text: string; best: boolean; harmful: boolean; why: string }[];
}

/** The parts of a prescription, in the order they are written. `drug` comes first and is always there. */
export const RX_FIELDS = ['drug', 'dose', 'route', 'frequency', 'duration'] as const;
export type RxField = (typeof RX_FIELDS)[number];
export const RX_LABEL: Record<RxField, string> = {
  drug: 'Medicine',
  dose: 'Dose',
  route: 'Route',
  frequency: 'How often',
  duration: 'How long',
};

/** A prescription pad: pick lists, and which Ink choice (`# rx: <id>`) each combination leads to. */
export interface Prescription {
  title: string;
  fields: {
    key: RxField;
    /** The same for every medicine, or per medicine. */
    options: string[] | Record<string, string[]>;
    /** Its heading, if not the usual one: an order pad's ready-made prescriptions are headed "Dose and directions". */
    label?: string;
  }[];
  /** First match wins; the last has no conditions, so every prescription leads somewhere. */
  outcomes: { rx: string; when: Partial<Record<RxField, string[]>> }[];
  /** Every medicine on it is named as in dm+d, so in search mode the learner can find it among all of them. */
  searchable: boolean;
  /**
   * Searchable products that are the same medicine, strength and (ordinary oral) form as one listed, e.g. capsules or
   * effervescent tablets for tablets: each maps to the one listed, whose outcomes it shares.
   */
  equivalents: Record<string, string>;
  /** An order pad's ready-made prescriptions (from the learner formulary), each judged for the case's patient: for authors and debriefs. */
  orders?: { medicine: string; text: string; verdict: string; why: string }[];
  /**
   * An order pad: the learner writes the dose and directions in parts (dose, route, how often, when required, how
   * long), or starts from a ready-made prescription and edits it. Judged when signed, for this patient.
   */
  order?: {
    /** Each product on the pad (its dm+d name) → the learner-formulary medicine it is. */
    products: Record<string, string>;
    /** Each medicine → its regimen for the indication the case is about. */
    regimens: Record<string, Regimen>;
    patient: PatientFactors;
    /** Each medicine's ready-made prescriptions, with the regimen each was written for, and the product if just one. */
    readyMade: { medicine: string; for: string; text: string; product?: string | undefined }[];
    /** A prescription a pharmacy dispenses, not a ward chart: it says how much to supply. */
    supply: boolean;
    /** Something on the pad is given as an infusion: How often offers one, and the form then asks its fluid and how fast. */
    infusions: boolean;
    /** Each controlled product on the pad → its Misuse of Drugs Regulations schedule. */
    schedules: Record<string, 2 | 3 | 4 | 5>;
    /**
     * The first that fits wins: each holds when the medicine, the product (its dm+d name, as listed) and the verdict
     * are among those given; empty lists mean any. The last fits everything. `corrected`: the story stops the order,
     * and this is the dose the learner changes it to.
     */
    outcomes: {
      rx: string;
      medicines: string[];
      products: string[];
      verdicts: Verdict[];
      corrected?: { product?: string | undefined; dose: string } | undefined;
    }[];
  };
  /**
   * A medicines chart: a decision on each medicine on the chart now (continue, hold, stop, change), and lines the
   * learner adds to start one from the learner formulary, as on an order pad (`order` holds its medicines). Signed as a
   * whole, then judged against the case's plan: the worst row picks the outcome.
   */
  chart?: {
    /** The most lines the learner can add to start a medicine; 0 when it starts nothing. Never shown. */
    most: number;
    /** What Change offers for a medicine, by its name; where none are given, the new dose is written in full. */
    doses: Record<string, string[]>;
    /** The story's `# rx:` choices, worst first. The last is for a chart every row of which is as an expert's. */
    outcomes: string[];
  };
}

/** Something done to a medicine. `restart` follows a stop or hold. */
export type MedicineAction = 'start' | 'restart' | 'stop' | 'hold' | 'change';

/**
 * How a learner's medicine differs from an expert's. missing: not on it where an expert would be; over or under: on it
 * at a dose the rules judge too much or too little; doubled: on two that do the same job (two DOACs); other: anything
 * else.
 */
export type Difference = 'missing' | 'over' | 'under' | 'doubled' | 'other';

export interface PlanItem {
  drug: string;
  /** In order. Empty: leave it as it is. */
  do: MedicineAction[];
  /** The dose an expert would give, as the learner would write it; null leaves doses to `why`. */
  dose: string | null;
  /**
   * Others an expert would count the same, done the same way (any one DOAC at its dose). One with `rx` does the item's
   * job but is not an expert's choice (warfarin in place of a DOAC): on a medicines chart it leads to that outcome.
   * One with `do` is another decision an expert counts the same (hold where stop is as right); `drug` is then the item's.
   */
  or?: { drug: string; dose: string | null; do?: MedicineAction[] | undefined; rx?: string | undefined }[] | undefined;
  why: string | null;
  /**
   * On a medicines chart, the outcome (`# rx:`) when the learner's row for it differs, by how it differs; one not given
   * leads to `other`, then to the chart's second-worst outcome.
   */
  else?: Partial<Record<Difference, string>> | undefined;
}

export interface Medicine {
  drug: string;
  dose: string;
  for?: string | undefined;
  note?: string | undefined;
}

/** Fictional sites only, so a report can never pass for a real trust's or practice's. */
export const SITES = {
  hospital: 'Casebook General Hospital',
  practice: 'Casebook Health Centre',
} as const;

export interface PathwayStep {
  id: string;
  caption: string;
  /** Every node visible at this step (earlier steps' too). */
  visible: string[];
  /** Nodes added at this step: these animate in. */
  added: string[];
  /**
   * `compare`: drawn only once the learner turns it on, e.g. warfarin beside apixaban. `toggle`: the same, labelled
   * plainly, for turning each on in turn.
   */
  blocks: { drug: string; from: string; to: string; compare: boolean; toggle: boolean; boost: boolean }[];
  focus: string[];
  /** Tests bracketed beside the nodes they read, e.g. "INR (made for warfarin)" over vitamin K to the factors. */
  measures: { label: string; nodes: string[] }[];
  /** many: each drug on or off, adding up. one: one at a time, as a radio group. */
  toggles: 'one' | 'many';
}

export interface TankStep {
  id: string;
  caption: string;
  in: number;
  out: number;
}

export type CurveShape =
  | { shape: 'exponential'; from: number; to: number; rate: number }
  | { shape: 'sigmoid'; low: number; high: number; mid: number; slope: number }
  | { shape: 'doses'; dose: number; every: number; half_life: number; first?: number; stop?: number };

export interface CurveAxis {
  label: string;
  unit: string;
  min: number;
  max: number;
  dp: number;
}

export interface CurveStep {
  id: string;
  caption: string;
  at: number;
  was: number | null;
  /** Numbers of the curve changed at this step; empty if none. */
  shift: Record<string, number>;
}

/** A number of the curve the learner can change, e.g. its half-life. */
export interface CurveSlider extends CurveAxis {
  key: string;
}

export interface BalanceStep {
  id: string;
  caption: string;
  /** The weights on the beam at this step. */
  on: string[];
  /** Every weight the learner can toggle at this step: those met so far, and those offered. */
  known: string[];
  /** Put on at this step: these drop in. */
  added: string[];
}

export interface CountsStep {
  id: string;
  caption: string;
  label: string;
  counts: Record<string, number>;
  vs: string | null;
}

export interface LoopStep {
  id: string;
  caption: string;
  push: { node: string; dir: 'up' | 'down' } | null;
  blocks: { drug: string; from: string; to: string }[];
  focus: string[];
}

export type Visual =
  | {
      kind: 'counts';
      title: string;
      of: string;
      groups: { id: string; label: string; tone: 'harm' | 'caution' | 'good' }[];
      steps: CountsStep[];
    }
  | {
      kind: 'loop';
      title: string;
      /** In order round the loop: each links to the next, and the last to the first. */
      nodes: { id: string; label: string; sign: 'same' | 'opposite' }[];
      steps: LoopStep[];
    }
  | {
      kind: 'curve';
      title: string;
      x: CurveAxis;
      y: CurveAxis;
      curve: CurveShape;
      band: { from: number; to: number; names: [string, string, string] } | null;
      sliders: CurveSlider[];
      steps: CurveStep[];
    }
  | {
      kind: 'balance';
      title: string;
      left: string;
      right: string;
      tips: [string, string, string];
      weights: { id: string; label: string; side: 'left' | 'right'; weight: number }[];
      steps: BalanceStep[];
      /** A caption for a mix the learner makes, in place of the step's when exactly these weights are on. */
      when: { on: string[]; caption: string }[];
    }
  | {
      kind: 'pathway';
      title: string;
      /**
       * `side`: sits beside the node it acts on (its one arrow), not in the chain. `gate`: how it combines its arrows
       * in, where two or more meet — any (one is enough), all (every one needed), adds (losing some weakens it).
       */
      nodes: { id: string; label: string; side: boolean; gate: 'any' | 'all' | 'adds' }[];
      /** `inhibits`: written -|, a brake on its target. At rest it changes nothing; a drug can boost it. */
      edges: { from: string; to: string; label: string | null; inhibits: boolean }[];
      steps: PathwayStep[];
    }
  | {
      kind: 'tank';
      title: string;
      in: string;
      out: string;
      bands: [string, string, string];
      steps: TankStep[];
    };

export interface Patient {
  name: string;
  age?: number | undefined;
  sex?: 'F' | 'M' | undefined;
  nhs?: string | undefined;
  /** An empty list means none known; absent means not recorded. */
  allergies?: string[] | undefined;
  /** The GP record's problem list, as written there. */
  problems?: string[] | undefined;
  /** As on the drug chart, for weight-based doses. */
  weight_kg?: number | undefined;
  crcl?: number | undefined;
  egfr?: number | undefined;
  /** Which of the two a dose rule on eGFR is read by, if not by age. */
  kidneys_by?: 'egfr' | 'crcl' | undefined;
  /** Serum creatinine, µmol/L, for a dose rule on it (`when: creatinine`). */
  creatinine?: number | undefined;
  hepatic?: 'none' | 'mild' | 'moderate' | 'severe' | undefined;
}

/** H high, L low, A abnormal (a text result that isn't the expected one). */
export type Flag = 'H' | 'L' | 'A';

export interface ResultRow {
  name: string;
  value: string;
  flag: Flag | null;
  unit: string;
  /** Display form, e.g. "133–146", "<5", "Negative". Empty if none. */
  range: string;
  /** The case set its own range for a standard test: shown with a dagger. */
  rangeOverridden: boolean;
  was: string | null;
  wasFlag: Flag | null;
}

export interface Prediction {
  question: string;
  options: string[];
  answer: string;
  why: string | null;
  /** The scene's choices wait for the guess, and it cannot be skipped. */
  required: boolean;
}

interface ReportBase {
  title: string;
  taken: string | null;
  /** A guess the learner makes before the report unrolls. */
  predict: Prediction | null;
  /** The header's site and department, e.g. "Casebook General Hospital · Pathology". */
  from: string;
}

export type Report =
  | (ReportBase & {
      kind: 'results';
      wasTaken: string | null;
      sections: { name: string; rows: ResultRow[] }[];
    })
  | (ReportBase & {
      kind: 'micro';
      specimen: string;
      microscopy: [label: string, value: string][];
      organisms: { name: string; count: string | null }[];
      /** One row per antibiotic, one result per organism ("" where not tested). */
      sensitivities: { drug: string; results: ('S' | 'I' | 'R' | '')[] }[];
      comment: string | null;
    })
  | (ReportBase & {
      kind: 'medicines';
      items: Medicine[];
      /** null: not recorded. */
      allergies: string[] | null;
      /** The record's problem list: none, none shown. */
      problems: string[];
    })
  | (ReportBase & {
      kind: 'text';
      /** Rendered from Markdown at build time; raw HTML is escaped. */
      html: string;
    });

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
  /** Null for the BNF, which is named and never linked (pages/Sources.tsx says why). */
  url: string | null;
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

/** What is out for review, for the page colleagues are sent (/in-review/): from each case's status, never a list kept by hand. */
export interface InReview {
  schema: 1;
  /** Pathways in review, each with its cases, in play order. */
  pathways: { title: string; summary: string; path: string; cases: ReviewCase[] }[];
  /** Cases in review that none of those lists. */
  cases: ReviewCase[];
}
export interface ReviewCase {
  id: string;
  title: string;
  tier: Tier;
  est_minutes: number;
}

/** The medicines Casebook judges orders by, for faculty to read (/formulary/). */
export interface FormularyIndex {
  schema: 1;
  medicines: ListedMedicine[];
}
export interface ListedMedicine {
  id: string;
  name: string;
  products: string[];
  indications: {
    id: string;
    text: string;
    /** The names of the conditions it treats, to search by. */
    conditions: string[];
    /** The cases on this site with a pad that judges by it. */
    cases: { id: string; title: string }[];
  }[];
}
/** One of them, from content/formulary/medicines/. */
export interface FormularyMedicine {
  schema: 1;
  id: string;
  name: string;
  products: string[];
  /** Its Misuse of Drugs Regulations schedule, if a controlled drug, and that of any product that differs. */
  controlled: { schedule: number; products: Record<string, number> } | null;
  regimens: FormularyRegimen[];
}
export interface FormularyRegimen extends Regimen {
  who: string;
  /** The nearest ICD-11 codes, with WHO's title and address for each, unchanged: its licence keeps the three together. */
  icd11: { code: string; title: string; uri: string }[];
  /** Changes when anything a clinician would be agreeing to does: scripts/lib/medicines.ts, regimenVersion. */
  version: string;
  checked_against: { title: string; url?: string | undefined; where: string; checked: string | null }[];
  /** `open`: an infusion whose rate is left for the learner to write, so there is nothing yet to judge. */
  ready_made: { text: string; product?: string | undefined; open: boolean }[];
  /** The cases on this site with a pad that judges by it. */
  cases: { id: string; title: string }[];
}
/** A medicine's page, and (with .json for its slash) its file. */
export const medicinePagePath = (id: string) => `formulary/${id}/`;
export const medicinePath = (id: string) => `formulary/${id}.json`;

/** URL path (relative to the site base) for a pathway. `v1` versions the URL schema, not the content. */
export const pathwayPath = (course: string, topic: string) => `v1/${course}/${topic}/`;
/** A case's own address, for ever: its number. It plays alone there, whatever pathways list it. */
export const casePagePath = (id: string) => `${id}/`;
/** The case's file. */
export const casePath = (id: string) => `cases/${id}.json`;

/** An ECG's trace: samples in microvolts, by lead (I, II, III, aVR, aVL, aVF, V1–V6), at `rate` a second. */
export interface EcgSignal {
  rate: number;
  leads: Record<string, number[]>;
  /** When its beats fall, in seconds, in a rhythm that was traced or drawn: known, so never counted from the trace. */
  beats?: number[];
}

/** The ECG picker (drafts only): a statement PTB-XL can give a record, and how many records have it. */
export interface PickerStatement {
  code: string;
  description: string;
  kind: 'rhythm' | 'form' | 'diagnostic';
  count: number;
}

export interface PickerRecord {
  id: number;
  /** PTB-XL gives 300 for anyone 90 or over. */
  age: number | null;
  sex: 'F' | 'M' | null;
  /** Likelihood 0–100; 0 when not stated, as for rhythms. */
  statements: { code: string; likelihood: number }[];
  human: boolean;
  secondOpinion: boolean;
  quality: string[];
  /** As GE's 12SL measured it (PTB-XL+): rate a minute; PR, QRS, QT, QTc (Bazett) in ms. Null until they're loaded. */
  measures: Record<'rate' | 'pr' | 'qrs' | 'qt' | 'qtc', number | null> | null;
  /** The report as written, often in German or Swedish. */
  report: string;
  /** Already brought into Casebook: as which ECG, and the cases that show it (drafts included). */
  casebook: PickerUse | null;
}

/** An ECG in content/media/ecg/, and the cases that show it with `# ecg:`. */
export interface PickerUse {
  id: string;
  cases: { id: string; title: string }[];
}

export interface PickerSearch {
  total: number;
  from: number;
  records: PickerRecord[];
  /** Whether the measurements were there to give. */
  measured: boolean;
}
