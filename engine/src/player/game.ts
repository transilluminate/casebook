/**
 * The game model: an Ink story plus everything the player shows beside it. No DOM here, so it is unit-tested
 * (tests/engine/game.test.ts). The story is mutable, so the view reads this object live rather than copying it.
 */
import { Story } from 'inkjs';
import type { At, CaseFile } from '../manifest.ts';
import { totals } from './questions/pick-list.ts';
import {
  answersOf,
  askable,
  gatherProblem,
  judged,
  knownBy,
  marksWith,
  standOk,
  startOf,
  testedIn,
  PICKS,
  type Found,
  type Known,
  type Gathered,
  type Stand,
  type Stood,
} from './questions/differential.ts';
import { found } from './images/spot.ts';
import { score } from './questions/quiz.ts';
import { caseValues, crcl, judge } from './questions/calculator.ts';
import {
  doseText,
  missing,
  outcomeOf,
  rateWritten,
  rightOnPads,
  verdictOnPads,
  type Written,
} from './prescribing/prescription-pad.ts';
import { keepIO } from './prescribing/dosing.ts';
import { equivalentsIn } from './prescribing/equivalent-forms.ts';
import { pharmacistFor, queriesFor } from './prescribing/pharmacist.ts';
import { chartOutcome, chartProblem, chartRows, chartText, type Charted } from './prescribing/medicines-chart.ts';
import { parseTag, type Outcome, type ParsedTag, type Tier } from '../tags.ts';
import { deriveNotes } from './case-notes.ts';
import { compareWithPlan } from './prescribing/plan-comparison.ts';

export const TIER_LEVEL: Record<Tier, number> = { foundation: 1, core: 2, advanced: 3 };

/** When the learner may step back to an earlier decision. Set by the URL: `?rewind=anytime`. */
export const REWIND_MODES = ['end', 'anytime', 'off'] as const;
export type RewindMode = (typeof REWIND_MODES)[number];

/** How a pad offers medicines: its own short list, or a search of all of them. Set by the URL: `?medicines=search`. */
export const MEDICINE_MODES = ['list', 'search'] as const;
export type MedicineMode = (typeof MEDICINE_MODES)[number];
/** Without a link setting: the list at foundation, the search from core up. */
export const defaultMedicines = (tier: Tier): MedicineMode => (tier === 'foundation' ? 'list' : 'search');

export interface Line {
  text: string;
  tags: ParsedTag[];
}

/** The ECGs and images (`ecg:<id>`, `image:<id>`) a passage shows, a spot's as an image. */
const mediaOf = (p: Passage) =>
  p.lines.flatMap((l) =>
    l.tags.flatMap((t) =>
      (t.name === 'ecg' || t.name === 'image' || t.name === 'spot') && t.arg
        ? [`${t.name === 'ecg' ? 'ecg' : 'image'}:${t.arg}`]
        : [],
    ),
  );

/** Asks the learner what this is (`# gather:`, `# stand:`, `# commit:`), so the scene is part of working it out. */
const asksWhat = (p: Passage) => p.lines.some((l) => l.tags.some((t) => ['gather', 'stand', 'commit'].includes(t.name)));

/**
 * When the marks on what passage i shows for the first time come out: the passage that opens with them. A scene that
 * asks something (two or more ways on) holds them until it is answered: the next passage. Once a story asks what this is,
 * each scene is a step in that one question, so they wait for the story's end; and so do those shown on the way to it.
 * Null if nothing holds them.
 */
function releasedAt(passages: Passage[], i: number): number | null {
  const p = passages[i]!;
  const asked = passages.slice(0, i).some(asksWhat);
  if (asksWhat(p) || (asked ? p.choices.length > 1 : p.willAsk)) {
    const end = passages.findIndex((x, j) => j >= i && x.choices.length === 0);
    return end === -1 ? Infinity : end;
  }
  return p.choices.length < 2 ? null : i + 1;
}

/** The ECGs and images passage i shows for the first time. */
const firstIn = (passages: Passage[], i: number) => {
  const before = new Set(passages.slice(0, i).flatMap(mediaOf));
  return mediaOf(passages[i]!).filter((m) => !before.has(m));
};

/** Those whose marks still wait as passage i stands (Game.held). */
export function heldAt(passages: Passage[], i: number): ReadonlySet<string> {
  const upTo = passages.slice(0, i + 1);
  return new Set(upTo.flatMap((_, j) => ((releasedAt(upTo, j) ?? -1) > i ? firstIn(upTo, j) : [])));
}

/**
 * Those held until passage i: it shows them again, every mark on, so the marks come where the learner is, once
 * answered (unless the scene shows them itself).
 */
export function revealedAt(passages: Passage[], i: number): string[] {
  const here = new Set(mediaOf(passages[i]!));
  return passages
    .slice(0, i)
    .flatMap((_, j) => (releasedAt(passages, j) === i ? firstIn(passages, j) : []))
    .filter((m) => !here.has(m));
}

/** Those a story's end shows itself, having held their marks until then: these start with every mark on. */
export const shownAtEnd = (passages: Passage[], i: number): string[] =>
  passages[i]!.willAsk === 'at-end' && passages[i]!.choices.length === 0 ? mediaOf(passages[i]!) : [];

export interface Choice {
  index: number;
  text: string;
  tags: ParsedTag[];
}

export interface Passage {
  lines: Line[];
  /** The map's scenes it is in (usually one). */
  scenes?: string[];
  /** The choices offered at the end of this passage. */
  choices: Choice[];
  /** What the learner chose, once they have. */
  chose?: Choice;
  /** What they prescribed on this passage's pad, if they signed it. */
  /** `corrected`: what it became, when the story stopped the order as written. */
  wrote?: {
    pad: string;
    values: Written;
    drug: string;
    dose: string;
    corrected?: { drug: string; dose: string } | undefined;
  };
  /** What they signed on this passage's medicines chart, if they did. */
  charted?: Charted & { pad: string };
  /** What they ticked on this passage's pick list, once they were done. */
  picked?: { pick: string; chosen: string[] };
  /** The pick list's options as this attempt shows them (indices into its options): shuffled each time. */
  order?: number[];
  /** Their answers to this passage's quiz, once submitted: an option index per question, in the author's order. */
  quizzed?: { quiz: string; answers: number[] };
  /** Each quiz question's options as this attempt shows them (indices into them): shuffled each time. */
  quizOrder?: number[][];
  /** The learner's answer to this passage's calculator, once given. */
  worked?: { widget: string; answer: number };
  /** Where they tapped on this passage's spot image, once done: fractions of its width and height. */
  spotted?: { image: string; taps: At[] };
  /** What they asked and examined in this passage, once done, and what they found: it joins the case notes. */
  gathered?: Gathered & { found: Found[] };
  /** The case has a differential, or says its marks wait for its end: so what is shown before then gives nothing away. */
  willAsk?: true | 'at-end';
  /** Where they stand in this passage (`# stand:`, `# commit:`): begun where they last stood, a part at a time. */
  stood?: Stood;
  /** The story's clock as the scene stands (`VAR clock`), in minutes since midnight, if it keeps one. */
  clock?: number;
  /** Ink state as the choices were offered, so the learner can rewind to here. */
  snapshot: string;
}

export interface GameOptions {
  tier: Tier;
  /** The case version to play; the case's default if none. */
  version?: string | undefined;
  rewind: RewindMode;
  /** Shuffle pick lists, so a retry tests the meaning, not where things were. Default true; pnpm play turns it off. */
  shuffle?: boolean;
  /** For tests: the source of randomness. */
  random?: () => number;
}

/** A kebab-case name as Ink writes it. */
const inkName = (name: string) => name.replace(/-/g, '_');

const parseAll = (raw: string[] | null | undefined): ParsedTag[] =>
  (raw ?? []).flatMap((t) => {
    const parsed = parseTag(t);
    return parsed.ok ? [parsed.tag] : [];
  });

export class Game {
  story!: Story;
  passages: Passage[] = [];
  /** Guesses at reports, by report id: an option, or '' for "Just show me". */
  guesses = new Map<string, string>();
  /** Knots visited in any run this session: the branch map's revealed area. */
  readonly explored = new Set<string>();
  /** Endings reached in any run this session. */
  readonly endings = new Set<Outcome>();
  /** The same, by the scene each was reached in: two scenes can share an outcome. */
  readonly endingsIn = new Map<string, Set<Outcome>>();
  /** It has been played to its end this session, whether or not that end has an outcome: a primer's has none. */
  private finished = false;

  /** The case version being played, if it has versions. */
  version: string | undefined;
  /** Times it has been started: a fresh start is a fresh page, even from the first scene. */
  plays = 0;

  constructor(
    readonly file: CaseFile,
    readonly options: GameOptions,
  ) {
    this.restart(options.version ?? file.versions[0]?.id);
  }

  /** From the beginning: the same version, unless given another (a different patient, in a case that draws them). */
  restart(version = this.version) {
    this.version = version;
    this.plays++;
    this.story = new Story(this.file.ink as Record<string, unknown>);
    this.guesses = new Map();
    this.set('tier', this.options.tier);
    this.set('tier_level', TIER_LEVEL[this.options.tier]);
    if (version) this.set('version', version);
    this.passages = [];
    this.passages = [this.advance()];
  }

  /** Another patient in the first scene: the same play, so the scene stays where it is and only what differs changes. */
  redraw(version: string | undefined) {
    const stood = this.passages[0]?.stood;
    this.plays--;
    this.restart(version);
    // The same opening line, so the same gut feeling.
    if (stood) this.stand(stood);
  }

  get choices(): Choice[] {
    return this.passages[this.passages.length - 1]?.choices ?? [];
  }

  /** The choices the learner sees as buttons: a prescription pad's outcomes (`# rx`) are chosen by signing it. */
  get visibleChoices(): Choice[] {
    // A pick list's choices wait until the learner is done with it, and has seen an expert's view.
    if (this.pickShown && !this.passages[this.passages.length - 1]!.picked) return [];
    // So do a report's, when its guess is required, and a calculator's, until it is worked out.
    if (this.guessWaiting) return [];
    if (this.calcShown && !this.passages[this.passages.length - 1]!.worked) return [];
    if (this.quizShown && !this.passages[this.passages.length - 1]!.quizzed) return [];
    if (this.spotShown && !this.passages[this.passages.length - 1]!.spotted) return [];
    if (this.gatherShown && !this.passages[this.passages.length - 1]!.gathered) return [];
    // What they do next has to rest on something: they say what matters most before going on.
    const asks = this.standShown;
    if (asks?.commit && !this.passages[this.passages.length - 1]!.stood?.picks?.length && this.knownNow(asks.id).length)
      return [];
    return this.choices.filter((c) => !c.tags.some((t) => t.name === 'rx'));
  }

  /** The calculator in the scene happening now, if there is one. */
  get calcShown(): string | null {
    const last = this.passages[this.passages.length - 1];
    for (const line of last?.lines ?? []) {
      const tag = line.tags.find((t) => t.name === 'widget');
      if (tag?.arg && this.file.calculators[tag.arg]) return tag.arg;
    }
    return null;
  }

  /** The learner's answer to the calculator, worked out their own way: remember it, and give it to the story. Once. */
  work(id: string, answer: number): boolean {
    const c = this.file.calculators[id];
    const last = this.passages[this.passages.length - 1]!;
    if (!c || this.calcShown !== id || last.worked || !Number.isFinite(answer) || answer <= 0) return false;
    this.passages = [...this.passages.slice(0, -1), { ...last, worked: { widget: id, answer } }];
    // For the story to respond to, if it declares them: VAR <id>, <id>_expected and <id>_right (- becomes _).
    const name = id.replace(/-/g, '_');
    this.set(name, Math.round(answer));
    this.set(`${name}_expected`, Math.round(crcl(caseValues(c))));
    this.set(`${name}_right`, judge(c, answer).right ? 1 : 0);
    return true;
  }

  /** The image asking "anything you'd act on?" in the scene happening now, if there is one. */
  get spotShown(): string | null {
    const last = this.passages[this.passages.length - 1];
    for (const line of last?.lines ?? []) {
      const tag = line.tags.find((t) => t.name === 'spot');
      if (tag?.arg && this.file.images[tag.arg]?.spot) return tag.arg;
    }
    return null;
  }

  /**
   * Done tapping the image: remember where. The findings then show, and the scene's choices appear. Once. No taps is
   * an answer too: nothing they would act on.
   */
  spot(id: string, taps: At[]): boolean {
    const image = this.file.images[id];
    const last = this.passages[this.passages.length - 1]!;
    if (!image?.spot || this.spotShown !== id || last.spotted || taps.length > image.spot.most) return false;
    if (!taps.every(([x, y]) => x >= 0 && x <= 1 && y >= 0 && y <= 1)) return false;
    this.passages = [...this.passages.slice(0, -1), { ...last, spotted: { image: id, taps } }];
    // For the story to respond to, if it declares them: VAR <id>_found and <id>_missed (- becomes _).
    const name = id.replace(/-/g, '_');
    const got = found(image, taps).length;
    this.set(`${name}_found`, got);
    this.set(`${name}_missed`, image.spot.find.length - got);
    return true;
  }

  /** The pick list in the scene happening now, if there is one. */
  get pickShown(): string | null {
    const last = this.passages[this.passages.length - 1];
    for (const line of last?.lines ?? []) {
      const tag = line.tags.find((t) => t.name === 'pick');
      if (tag?.arg) return tag.arg;
    }
    return null;
  }

  /** The history and examination waiting to be taken, or taken, in the scene happening now. */
  get gatherShown(): string | null {
    const last = this.passages[this.passages.length - 1];
    for (const line of last?.lines ?? []) {
      const tag = line.tags.find((t) => t.name === 'gather');
      if (tag?.arg && this.file.differentials?.[tag.arg]) return tag.arg;
    }
    return null;
  }
  /** Where the learner is asked to stand in the scene happening now, and whether they commit to it. */
  get standShown(): { id: string; commit: boolean } | null {
    return this.standIn(this.passages[this.passages.length - 1]?.lines ?? []);
  }
  private standIn(lines: Line[]) {
    for (const t of lines.flatMap((l) => l.tags))
      if ((t.name === 'stand' || t.name === 'commit') && t.arg && this.file.differentials?.[t.arg])
        return { id: t.arg, commit: t.name === 'commit' };
    return null;
  }
  /** Where they last stood, before this passage's own sheet: not sure, until they say. */
  standBefore(id: string, passages = this.passages.slice(0, -1)): Stand {
    const said = passages.flatMap((p): Stand[] => [
      ...(p.gathered?.differential === id ? (p.gathered.minds ?? []) : []),
      ...(p.stood?.differential === id ? [p.stood] : []),
    ]);
    const { top, certain } = said.at(-1) ?? startOf(this.file.differentials![id]!);
    return { top, certain };
  }

  /** What the learner chose to ask and examine. Once. What they found joins the notes; the scene's choices appear. */
  gather(g: Gathered): boolean {
    const d = this.file.differentials?.[g.differential];
    const last = this.passages[this.passages.length - 1]!;
    if (!d || this.gatherShown !== g.differential || last.gathered || gatherProblem(d, g.asked) !== null) return false;
    const all = answersOf(d, this.version);
    const found = g.asked.flatMap((id) => all.find((f) => f.id === id) ?? []);
    this.passages = [...this.passages.slice(0, -1), { ...last, gathered: { ...g, found } }];
    // For the story to respond to, if it declares them: VAR <id>_<question>, 1 if asked (- becomes _).
    for (const q of askable(d)) this.set(inkName(`${g.differential}_${q.id}`), g.asked.includes(q.id) ? 1 : 0);
    this.tell(g.differential, g.minds?.at(-1) ?? this.standBefore(g.differential));
    return true;
  }

  /** What they think now, whether they're certain, and at a commit what is still possible: a part at a time. */
  stand(s: Stood): boolean {
    const d = this.file.differentials?.[s.differential];
    const last = this.passages[this.passages.length - 1]!;
    if (!d) return false;
    const commit = this.standShown?.commit;
    const now: Stood = { ...s, marks: commit ? marksWith(d, s.marks, s.top) : null, picks: commit ? (s.picks ?? []) : [] };
    if (this.standShown?.id !== s.differential || !standOk(d, now)) return false;
    const known = this.knownNow(s.differential).map((x) => x.id);
    const picks = now.picks!;
    if (picks.length > PICKS || new Set(picks).size < picks.length || picks.some((x) => !known.includes(x))) return false;
    this.passages = [...this.passages.slice(0, -1), { ...last, stood: now }];
    this.tell(s.differential, now);
    return true;
  }
  /**
   * For the story to respond to, if it declares them: VAR <id>_top, <id>_certain (1 or 0), <id>_open (how many of the
   * dangerous ones are still possible) and <id>_open_<condition> (1 or 0); and of what they said matters most,
   * <id>_counts (how many do), <id>_best (the first that does) and <id>_against (one that points away from <id>_top).
   */
  private tell(id: string, s: Stand & { marks?: Stood['marks']; picks?: string[] }) {
    this.set(inkName(`${id}_top`), s.top);
    this.set(inkName(`${id}_certain`), s.certain ? 1 : 0);
    if (!s.marks) return;
    this.set(inkName(`${id}_open`), Object.values(s.marks).filter((m) => m === 'open').length);
    for (const [c, m] of Object.entries(s.marks)) this.set(inkName(`${id}_open_${c}`), m === 'open' ? 1 : 0);
    const { counts, best, against } = judged(this.file.differentials![id]!, this.version, s.picks ?? [], s.top);
    this.set(inkName(`${id}_counts`), counts);
    this.set(inkName(`${id}_best`), best);
    this.set(inkName(`${id}_against`), against);
  }
  /** All they know at passage i (the last, unless given): what they can say matters most. */
  knownNow(id: string, passages = this.passages): Known[] {
    const asked = passages.flatMap((p) => (p.gathered?.differential === id ? p.gathered.asked : []));
    return knownBy(this.file.differentials![id]!, this.version, asked, testedIn(passages));
  }

  /** The quiz in the scene happening now, if there is one. */
  get quizShown(): string | null {
    const last = this.passages[this.passages.length - 1];
    for (const line of last?.lines ?? []) {
      const tag = line.tags.find((t) => t.name === 'quiz');
      if (tag?.arg && this.file.quizzes[tag.arg]) return tag.arg;
    }
    return null;
  }

  /** Submit the quiz: an answer to every question, once. The scene's choices then appear, under the marks. */
  quiz(id: string, answers: number[]): boolean {
    const q = this.file.quizzes[id];
    const last = this.passages[this.passages.length - 1]!;
    if (!q || this.quizShown !== id || last.quizzed || answers.length !== q.questions.length) return false;
    if (!answers.every((a, i) => Number.isInteger(a) && a >= 0 && a < q.questions[i]!.options.length)) return false;
    this.passages = [...this.passages.slice(0, -1), { ...last, quizzed: { quiz: id, answers } }];
    // For the story to respond to, if it declares them: VAR <id>_score and <id>_harmful (- becomes _).
    const name = id.replace(/-/g, '_');
    const s = score(q, answers);
    this.set(`${name}_score`, s.best);
    this.set(`${name}_harmful`, s.harmful);
    return true;
  }

  /** A report in the scene happening now whose required guess has not been made. */
  get guessWaiting(): string | null {
    const last = this.passages[this.passages.length - 1];
    for (const line of last?.lines ?? []) {
      for (const t of line.tags) {
        if (t.name === 'report' && t.arg && this.file.reports[t.arg]?.predict?.required && !this.guesses.has(t.arg)) return t.arg;
      }
    }
    return null;
  }

  /** The learner's guess at a report (or '' to just look, where that is allowed). Once only. */
  guess(report: string, value: string): boolean {
    const p = this.file.reports[report]?.predict;
    if (!p || this.guesses.has(report) || !(p.options.includes(value) || (value === '' && !p.required))) return false;
    this.guesses.set(report, value);
    return true;
  }

  get ended(): boolean {
    return this.choices.length === 0;
  }

  /**
   * ECGs and images (`ecg:<id>`, `image:<id>`) whose marks wait: shown for the first time in a scene that asks something
   * (two or more ways on), until it is answered, as a spot's findings wait for Done, so the marks never give the answer
   * away. One seen before (shown, or spotted) isn't held: its findings are out already, and the scene may show them.
   */
  get held(): ReadonlySet<string> {
    return heldAt(this.passages, this.passages.length - 1);
  }

  /** Rewind is open in `anytime` mode, or in `end` mode once any ending has been reached this session. */
  get canRewind(): boolean {
    if (this.options.rewind === 'anytime') return true;
    if (this.options.rewind === 'off') return false;
    return this.endings.size > 0 || this.finished;
  }

  choose(index: number): boolean {
    const choice = this.choices[index];
    if (!choice || !this.visibleChoices.includes(choice)) return false;
    return this.take(choice);
  }

  /** Sign the prescription pad: take the choice its outcome names, and remember what was written. */
  prescribe(pad: string, values: Written): boolean {
    const p = this.file.prescriptions[pad];
    if (!p || missing(p, values).length) return false;
    // What the dispensing pharmacist can't dispense goes back to be changed: it is never issued.
    if (pharmacistFor(p, values).blocks.length) return false;
    const rx = outcomeOf(p, values);
    const choice = this.choices.find((c) => c.tags.some((t) => t.name === 'rx' && t.arg === rx));
    if (!choice) return false;
    const drug = values.drug!;
    const dose = doseText(p, values);
    const to = p.order?.outcomes.find((o) => o.rx === rx)?.corrected;
    // For the story to respond to, if it declares it: VAR <pad>_rate (- becomes _). 0 if nothing runs at a rate.
    this.set(`${pad.replace(/-/g, '_')}_rate`, rateWritten(p, values) ?? 0);
    // Issued with something the dispensing pharmacist rang about: kept, then, after the call.
    const kept = queriesFor(p, values).length > 0 ? ', kept after the pharmacist’s call' : '';
    return this.take(
      { ...choice, text: `Prescribed ${drug} ${dose}${kept}` },
      {
        wrote: { pad, values, drug, dose, corrected: to && { drug: to.product ?? drug, dose: keepIO(dose, to.dose) } },
      },
    );
  }

  /** The medicines on the chart now: what a medicines chart in this scene shows a row for. */
  get chartNow() {
    return chartRows(deriveNotes(this.passages, this.file.medicines).medicines);
  }

  /**
   * Sign the medicines chart: a decision on every row, and any lines started. Judged against the plan as it would then
   * stand, the worst row picking the outcome; then the story takes that outcome's `# rx` choice.
   */
  chart(pad: string, signed: Charted): boolean {
    const p = this.file.prescriptions[pad];
    if (!p?.chart || chartProblem(p, this.chartNow, signed) !== null) return false;
    const last = this.passages[this.passages.length - 1]!;
    const charted = { pad, rows: signed.rows, started: signed.started };
    const after = deriveNotes([...this.passages.slice(0, -1), { ...last, charted }], this.file.medicines).medicines;
    const rows = compareWithPlan(
      after,
      this.file.plan,
      equivalentsIn(this.file.prescriptions),
      rightOnPads(this.file.prescriptions),
    );
    const rx = chartOutcome(p.chart, this.file.plan, rows, verdictOnPads(this.file.prescriptions));
    const choice = this.choices.find((c) => c.tags.some((t) => t.name === 'rx' && t.arg === rx));
    if (!choice) return false;
    return this.take({ ...choice, text: chartText(signed) }, { charted });
  }

  /** Done with the pick list: remember what was ticked. The scene's choices then appear, under an expert's view. */
  pick(id: string, chosen: string[]): boolean {
    const p = this.file.picks[id];
    const last = this.passages[this.passages.length - 1]!;
    if (!p || this.pickShown !== id || last.picked || chosen.length === 0) return false;
    if (p.choose !== null && chosen.length > p.choose) return false;
    if (!chosen.every((c) => p.options.some((o) => o.text === c))) return false;
    this.passages = [...this.passages.slice(0, -1), { ...last, picked: { pick: id, chosen } }];
    // For the story to respond to, if it declares them: VAR <id>_harmful, <id>_missed and <id>_points (- becomes _).
    const name = id.replace(/-/g, '_');
    const ticked = (expert: string) => p.options.filter((o) => o.expert === expert && chosen.includes(o.text)).length;
    this.set(`${name}_harmful`, ticked('harmful'));
    this.set(`${name}_missed`, p.options.filter((o) => o.expert === 'essential').length - ticked('essential'));
    this.set(`${name}_unneeded`, ticked('unneeded'));
    for (const o of p.options) if (o.id) this.set(inkName(`${id}_${o.id}`), chosen.includes(o.text) ? 1 : 0);
    const t = totals(p, chosen);
    if (t) this.set(`${name}_points`, t.yours);
    return true;
  }

  /** Set an Ink variable, if the story declares it. */
  private set(name: string, value: string | number) {
    if (this.story.variablesState.GlobalVariableExistsWithName(name)) this.story.variablesState.$(name, value);
  }

  private take(choice: Choice, signed: Pick<Passage, 'wrote' | 'charted'> = {}): boolean {
    const last = this.passages[this.passages.length - 1]!;
    // Where they stand counts whether or not they touched the sheet.
    if (last.stood) this.tell(last.stood.differential, last.stood);
    this.story.ChooseChoiceIndex(choice.index);
    // Theirs first: the next passage can depend on what they chose.
    this.passages = [...this.passages.slice(0, -1), { ...last, chose: choice, ...signed }];
    this.passages = [...this.passages, this.advance()];
    return true;
  }

  /** Go back to the decision at the end of passage `i`, as if it had not been made. */
  rewindTo(i: number): boolean {
    const target = this.passages[i];
    if (!this.canRewind || !target || i === this.passages.length - 1) return false;
    this.story.state.LoadJson(target.snapshot);
    // A pick list comes back in a new order: a retry should test what the options mean, not where they were.
    const order = target.order && this.shuffled(target.order.length, target.order);
    const quizOrder = target.quizOrder?.map((o) => this.shuffled(o.length, o));
    this.passages = [
      ...this.passages.slice(0, i),
      {
        ...target,
        chose: undefined,
        wrote: undefined,
        charted: undefined,
        picked: undefined,
        worked: undefined,
        quizzed: undefined,
        spotted: undefined,
        gathered: undefined,
        stood: this.unsaid(target.lines, this.passages.slice(0, i)),
        order,
        quizOrder,
      },
    ];
    return true;
  }

  /** Rewind the most recent decision. */
  undo(): boolean {
    return this.rewindTo(this.passages.length - 2);
  }

  private advance(): Passage {
    const lines: Line[] = [];
    const visits = () => this.file.map.nodes.map((n) => this.story.state.VisitCountAtPathString(n.id) ?? 0);
    const before = visits();
    const tier = TIER_LEVEL[this.options.tier];
    while (this.story.canContinue) {
      const text = (this.story.Continue() ?? '').trim();
      const tags = parseAll(this.story.currentTags);
      if (!text && !tags.length) continue;
      const needs = tags.find((t) => t.name === 'tier')?.arg as Tier | undefined;
      if (needs && TIER_LEVEL[needs] > tier) continue; // `# tier: x` shows the line only at or above x
      lines.push({ text, tags });
    }
    const now = visits();
    const entered = this.file.map.nodes.filter((_, i) => now[i]! > before[i]!).map((n) => n.id);
    // The scenes this passage is in: those it entered, or else still the last one's.
    const scenes = entered.length ? entered : (this.passages.at(-1)?.scenes ?? []);
    this.file.map.nodes.forEach((n, i) => now[i]! > 0 && this.explored.add(n.id));
    const outcomes = lines.flatMap((l) => l.tags.flatMap((t) => (t.name === 'outcome' ? [t.arg as Outcome] : [])));
    for (const o of outcomes) {
      this.endings.add(o);
      for (const n of this.file.map.nodes)
        if (scenes.includes(n.id) && n.outcomes.includes(o))
          this.endingsIn.set(n.id, (this.endingsIn.get(n.id) ?? new Set<Outcome>()).add(o));
    }
    const choices = this.story.currentChoices.map((c, index) => ({ index, text: c.text, tags: parseAll(c.tags) }));
    if (!choices.length) this.finished = true;
    const pickId = lines.flatMap((l) => l.tags).find((t) => t.name === 'pick')?.arg;
    const pick = pickId ? this.file.picks[pickId] : undefined;
    const quizId = lines.flatMap((l) => l.tags).find((t) => t.name === 'quiz')?.arg;
    const quiz = quizId ? this.file.quizzes[quizId] : undefined;
    const stood = this.unsaid(lines, this.passages);
    const clock: unknown = this.story.variablesState.GlobalVariableExistsWithName('clock')
      ? this.story.variablesState.$('clock')
      : null;
    return {
      ...(typeof clock === 'number' ? { clock } : {}),
      ...(stood ? { stood } : {}),
      ...(this.file.marksAtEnd
        ? { willAsk: 'at-end' as const }
        : Object.keys(this.file.differentials ?? {}).length
          ? { willAsk: true as const }
          : {}),
      lines,
      scenes,
      choices,
      snapshot: this.story.state.ToJson(),
      // Shuffled, so where an option sits gives nothing away; but who to see first follows the list, as it would.
      ...(pick && !pick.first ? { order: this.shuffled(pick.options.length) } : {}),
      ...(quiz ? { quizOrder: quiz.questions.map((q) => this.shuffled(q.options.length)) } : {}),
    };
  }

  /**
   * A new sheet for where they stand: it opens on what they last thought and marked, so going on without a change is no
   * extra press.
   */
  private unsaid(lines: Line[], before: Passage[]): Stood | undefined {
    const asks = this.standIn(lines);
    if (!asks) return undefined;
    const was = this.standBefore(asks.id, before);
    const last = before.findLast((p) => p.stood?.differential === asks.id && p.stood.marks)?.stood;
    const marks = asks.commit ? marksWith(this.file.differentials![asks.id]!, last?.marks ?? null, was.top) : null;
    return { differential: asks.id, ...was, marks, picks: asks.commit ? (last?.picks ?? []) : [] };
  }

  /** 0…n-1 in a random order, unlike `before` where it can be; in order if shuffling is off. */
  private shuffled(n: number, before?: number[]): number[] {
    const order = [...Array(n).keys()];
    if (this.options.shuffle === false || n < 2) return order;
    const random = this.options.random ?? Math.random;
    for (let tries = 0; tries < 8; tries++) {
      for (let i = n - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [order[i], order[j]] = [order[j]!, order[i]!];
      }
      if (!before || order.some((x, k) => x !== before[k])) break;
    }
    return order;
  }
}
