/**
 * The game model: an Ink story plus everything the player shows beside it. No DOM here, so it is unit-tested
 * (tests/engine/game.test.ts). The story is mutable, so the view reads this object live rather than copying it.
 */
import { Story } from 'inkjs';
import type { At, CaseFile, Medicine, MedicineAction, PlanItem } from '../manifest.ts';
import { totals } from './pick.ts';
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
} from './differential.ts';
import { found } from './spot.ts';
import { score } from './quiz.ts';
import { caseValues, crcl, judge } from './calc.ts';
import {
  doseText,
  equivalentsIn,
  missing,
  outcomeOf,
  pharmacistFor,
  queriesFor,
  rightOnPads,
  sameDose,
  verdictOnPads,
  type Written,
} from './prescription.ts';
import { chartOutcome, chartProblem, chartRows, chartText, type Charted } from './chart.ts';
import { medicineKey, parseMedicineArg, parsePairs, parseTag, type Outcome, type ParsedTag, type Tier } from '../tags.ts';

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
  wrote?: { pad: string; values: Written; drug: string; dose: string };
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
  /** The case has a differential, so what is shown before it is asked about gives nothing away either. */
  willAsk?: true;
  /** Where they stand in this passage (`# stand:`, `# commit:`): begun where they last stood, a part at a time. */
  stood?: Stood;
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
    // Issued with something the dispensing pharmacist rang about: kept, then, after the call.
    const kept = queriesFor(p, values).length > 0 ? ', kept after the pharmacist’s call' : '';
    return this.take({ ...choice, text: `Prescribed ${drug} ${dose}${kept}` }, { wrote: { pad, values, drug, dose } });
  }

  /** The medicines on the chart now: what a medicines chart in this scene shows a row for. */
  get chartNow() {
    return chartRows(deriveRail(this.passages, this.file.medicines).medicines);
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
    const after = deriveRail([...this.passages.slice(0, -1), { ...last, charted }], this.file.medicines).medicines;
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
    return {
      ...(stood ? { stood } : {}),
      ...(Object.keys(this.file.differentials ?? {}).length ? { willAsk: true as const } : {}),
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

// ── What the side rail shows, derived from the passages so far (so rewinding rewinds it too) ──

export interface Reading {
  name: string;
  value: string;
  /** Earlier values, oldest first. */
  history: string[];
  /** Index of the passage that last changed it. */
  changedIn: number;
}

/** How a medicine stands now. `record`: as on the GP record, untouched. */
export type MedicineStatus = 'record' | 'found' | 'new' | 'changed' | 'restarted' | 'held' | 'stopped';

export interface MedicineRow {
  drug: string;
  dose: string;
  for: string | null;
  status: MedicineStatus;
  /** The dose before it was changed. */
  was: string | null;
  /** Index of the passage that last changed it; -1 if never. */
  changedIn: number;
  /** Everything the story did to it, in order, with the dose where one was given. */
  actions: { kind: MedicineAction; dose: string | null }[];
  /** On the GP record when the case started. */
  onRecord: boolean;
}

export interface Rail {
  /** What the story has found out (`# history:`), in the order found. */
  history: { text: string; changedIn: number }[];
  obs: Reading[];
  labs: Reading[];
  pearls: string[];
  /** Report ids, in the order they appeared. */
  reports: string[];
  /** ECGs (`# ecg:`) and images (`# image:`) shown, in the order they appeared: the notes keep them to open again. */
  seen: { kind: 'ecg' | 'image'; id: string }[];
  /** The GP record's medicines with the case's changes applied, then any new ones. */
  medicines: MedicineRow[];
  /** The learner has opened the GP record, so the notes may show it, allergies and all. */
  recordSeen: boolean;
  stage: string | null;
}

/** What the learner has opened. The case notes hold only what they have looked at, and what they have done. */
export interface Looked {
  /** The GP record (`# medicines`). */
  record: boolean;
  /** Reports opened, or guessed at, by id. */
  reports: ReadonlySet<string>;
  /** The values a results report shows (e.g. "2.9 mm", was "1.2 mm"), which join the notes' Results once it is opened. */
  results: (report: string) => { name: string; value: string; was: string | null }[];
}

/** Without a `looked`, everything counts as seen: the debrief's chart, and tests. */
export function deriveRail(passages: Passage[], gpRecord: Medicine[] = [], looked?: Looked): Rail {
  const obs = new Map<string, Reading>();
  const labs = new Map<string, Reading>();
  const pearls: string[] = [];
  const reports: string[] = [];
  const history: Rail['history'] = [];
  const seen: Rail['seen'] = [];
  const medicines = new MedicineList(gpRecord);
  let stage: string | null = null;
  const record = (into: Map<string, Reading>, arg: string, i: number) => {
    for (const { name, value } of parsePairs(arg)) {
      const prev = into.get(name);
      if (prev?.value === value) continue;
      into.set(name, { name, value, history: prev ? [...prev.history, prev.value] : [], changedIn: i });
    }
  };
  passages.forEach((p, i) => {
    for (const line of p.lines) {
      for (const t of line.tags) {
        if (t.name === 'obs' && t.arg) record(obs, t.arg, i);
        if (t.name === 'labs' && t.arg) record(labs, t.arg, i);
        if (t.name === 'pearl' && t.arg && !pearls.includes(t.arg)) pearls.push(t.arg);
        if (t.name === 'report' && t.arg && !reports.includes(t.arg) && (!looked || looked.reports.has(t.arg))) {
          reports.push(t.arg);
          for (const r of looked?.results(t.arg) ?? []) {
            const prev = labs.get(r.name);
            if (prev?.value === r.value) continue;
            const history = prev ? [...prev.history, prev.value] : r.was ? [r.was] : [];
            labs.set(r.name, { name: r.name, value: r.value, history, changedIn: i });
          }
        }
        if (t.name === 'stage' && t.arg) stage = t.arg;
        if ((t.name === 'ecg' || t.name === 'image') && t.arg && !seen.some((s) => s.kind === t.name && s.id === t.arg))
          seen.push({ kind: t.name, id: t.arg });
        if (t.name === 'history' && t.arg && !history.some((h) => h.text === t.arg)) history.push({ text: t.arg, changedIn: i });
        if (
          (t.name === 'start' || t.name === 'found' || t.name === 'stop' || t.name === 'hold' || t.name === 'change') &&
          t.arg
        ) {
          medicines.apply(t.name, t.arg, i);
        }
      }
    }
    // What they asked and examined joins the notes together, once they are done.
    for (const f of p.gathered?.found ?? []) {
      if (f.obs) record(obs, f.obs, i);
      if (f.history && !history.some((h) => h.text === f.history)) history.push({ text: f.history, changedIn: i });
    }
    // Signing the pad: what they wrote goes on the chart, as if the next scene said `# start: <drug>, <dose>`.
    if (p.wrote) medicines.apply('start', `${p.wrote.drug}, ${p.wrote.dose}`, i + 1);
    // Signing a medicines chart: each row's decision, then each line started, the same way.
    for (const r of p.charted?.rows ?? []) {
      if (r.decision === 'hold' || r.decision === 'stop') medicines.apply(r.decision, r.drug, i + 1);
      if (r.decision === 'restart') medicines.apply('start', r.drug, i + 1);
      if (r.decision === 'change' && r.dose) medicines.apply('change', `${r.drug}, ${r.dose}`, i + 1);
    }
    for (const s of p.charted?.started ?? []) medicines.apply('start', `${s.drug}, ${s.dose}`, i + 1);
  });
  const recordSeen = !looked || looked.record;
  // Unopened, the record stays out of the notes: only what the learner (or the story) changed is there.
  const rows = medicines.rows().filter((m) => recordSeen || m.status !== 'record');
  return {
    history,
    obs: [...obs.values()],
    labs: [...labs.values()],
    pearls,
    reports,
    seen,
    medicines: rows,
    recordSeen,
    stage,
  };
}

/** The medicines list as the story changes it. */
class MedicineList {
  private readonly meds = new Map<
    string,
    {
      drug: string;
      dose: string;
      for: string | null;
      added: boolean;
      /** Already taken, but not on the GP record: revealed by # found. */
      found: boolean;
      state: 'on' | 'held' | 'stopped';
      restarted: boolean;
      was: string | null;
      changedIn: number;
      actions: MedicineRow['actions'];
    }
  >();

  constructor(record: Medicine[]) {
    for (const m of record) {
      this.meds.set(medicineKey(m.drug), {
        drug: m.drug,
        dose: m.dose,
        for: m.for ?? null,
        added: false,
        found: false,
        state: 'on',
        restarted: false,
        was: null,
        changedIn: -1,
        actions: [],
      });
    }
  }

  apply(action: 'start' | 'found' | 'stop' | 'hold' | 'change', arg: string, i: number) {
    const { drug, dose } = parseMedicineArg(arg);
    const m = this.meds.get(medicineKey(drug));
    if (action === 'found') {
      // Something they were already taking: no action of the learner's, so the debrief counts it as already there.
      if (!m) {
        this.meds.set(medicineKey(drug), {
          drug,
          dose: dose ?? '',
          for: null,
          added: false,
          found: true,
          state: 'on',
          restarted: false,
          was: null,
          changedIn: i,
          actions: [],
        });
      }
      return;
    }
    if (!m) {
      // Starting a new medicine; the validator makes sure nothing else names one the list doesn't have.
      if (action === 'start') {
        this.meds.set(medicineKey(drug), {
          drug,
          dose: dose ?? '',
          for: null,
          added: true,
          found: false,
          state: 'on',
          restarted: false,
          was: null,
          changedIn: i,
          actions: [{ kind: 'start', dose }],
        });
      }
      return;
    }
    m.changedIn = i;
    if (action === 'stop' || action === 'hold') m.actions.push({ kind: action, dose: null });
    if (action === 'stop') m.state = 'stopped';
    if (action === 'hold') m.state = 'held';
    if (action === 'start' && m.state !== 'on') {
      m.state = 'on';
      m.restarted = !m.added;
      m.actions.push({ kind: 'restart', dose });
    } else if ((action === 'start' || action === 'change') && dose && dose !== m.dose) {
      m.actions.push({ kind: 'change', dose });
    }
    if ((action === 'start' || action === 'change') && dose && dose !== m.dose) {
      if (!m.added) m.was ??= m.dose;
      m.dose = dose;
      if (m.dose === m.was) m.was = null;
    }
  }

  rows(): MedicineRow[] {
    return [...this.meds.values()].map((m) => ({
      drug: m.drug,
      dose: m.dose,
      for: m.for,
      was: m.state === 'on' ? m.was : null,
      changedIn: m.changedIn,
      actions: m.actions,
      onRecord: !m.added,
      status:
        m.state !== 'on'
          ? m.state
          : m.added
            ? 'new'
            : m.restarted
              ? 'restarted'
              : m.was
                ? 'changed'
                : m.found
                  ? 'found'
                  : 'record',
    }));
  }
}

/** Which way a numeric reading moved: `up`, `down`, or null if it is not a number or has no history. */
export function trend(r: Reading): 'up' | 'down' | 'same' | null {
  const prev = r.history[r.history.length - 1];
  if (prev === undefined) return null;
  const [a, b] = [parseFloat(prev), parseFloat(r.value)];
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return b > a ? 'up' : b < a ? 'down' : 'same';
}

// ── The debrief: the learner's chart beside an expert's plan ──

export interface Comparison {
  drug: string;
  you: MedicineRow['actions'];
  /** What an expert did; empty means no change (or, for a medicine not on the record, not started). */
  expert: MedicineAction[];
  /** The expert's dose, if the plan gives one. */
  expertDose: string | null;
  why: string | null;
  onRecord: boolean;
  /** The same actions, in the same order, and the same dose if the plan gives one. */
  same: boolean;
  /** The same actions, but a different dose from the plan's. */
  otherDose: boolean;
  /** Already taken (an expert stops, holds or changes it), but it never came up on the learner's route. */
  unfound: boolean;
  /** The learner's name for it, when it differs from the plan's: another strength or form of the same medicine. */
  yourDrug: string | null;
  /** Both name a strength, and they differ: "Co-codamol 30/500 tablets" against the plan's 8/500. */
  otherStrength: boolean;
  /** The others an expert would count the same (the plan's or:, and its own drug if the learner chose another). */
  or: string[];
  /** The same strength in a form that is not equivalent: modified-release against ordinary tablets. */
  otherForm: boolean;
  /**
   * Another medicine that does the item's job, but not an expert's choice (an or: with rx:, warfarin for a DOAC): the
   * outcome it leads to on a medicines chart. The row is the expert's medicine, with the learner's as yourDrug.
   */
  instead: string | null;
}

/** Every medicine on the chart or in the plan, the GP record's first. */
export function compareWithPlan(
  chart: MedicineRow[],
  plan: PlanItem[],
  equivalents: Record<string, string> = {},
  /** A dose an order pad judges right for this patient counts as the plan's, however it is worded. */
  right: (drug: string, dose: string) => boolean = () => false,
): Comparison[] {
  // Each plan item's drug, and the others an expert would count the same (or:): another medicine, dose or decision.
  type Option = { item: PlanItem; drug: string; dose: string | null; do: MedicineAction[]; rx: string | undefined };
  const options: Option[] = plan.flatMap((item) => [
    { item, drug: item.drug, dose: item.dose, do: item.do, rx: undefined },
    ...(item.or ?? []).map((o) => ({ item, drug: o.drug, dose: o.dose, do: o.do ?? item.do, rx: o.rx })),
  ]);
  const planned = new Map<string, Option[]>();
  for (const o of options) planned.set(medicineKey(o.drug), [...(planned.get(medicineKey(o.drug)) ?? []), o]);
  const used = new Set<PlanItem>();
  const said = (a: MedicineAction[]) => a.join(', then ') || 'keep';
  // An expert's others, beside the one compared: never one with rx:, which is not an expert's choice. Another decision
  // on the same medicine is said as the decision ("hold"); another medicine by its name.
  const others = (chosen: Option) =>
    options
      .filter((x) => x.item === chosen.item && x !== chosen && !x.rx)
      .map((x) =>
        medicineKey(x.drug) === medicineKey(chosen.drug)
          ? said(x.do)
          : `${x.drug}${
              sameActions(
                x.do.map((kind) => ({ kind, dose: null })),
                chosen.item.do,
              )
                ? ''
                : ` (${said(x.do)})`
            }`,
      );
  const charted = new Set(chart.map((m) => medicineKey(m.drug)));
  const open = (k: string) => (planned.get(k) ?? []).filter((o) => !used.has(o.item));
  // An expert's choice claims its item before one with rx: does, whichever was charted first.
  const second = (m: MedicineRow) => (planned.get(medicineKey(equivalents[m.drug] ?? m.drug)) ?? []).every((o) => o.rx);
  const order = [...chart.keys()].sort((a, b) => Number(second(chart[a]!)) - Number(second(chart[b]!)));
  const rows: Comparison[] = [];
  for (const at of order) rows[at] = compare(chart[at]!);
  function compare(m: MedicineRow): Comparison {
    // The plan's line for it: by name (or the name of the form it is equivalent to), or failing that, the same
    // medicine at another strength or in another form. One medicine an item: a second of its options differs.
    const named = medicineKey(equivalents[m.drug] ?? m.drug);
    const key = open(named).length
      ? named
      : [...planned.keys()].find((k) => open(k).length && !charted.has(k) && baseName(k) === baseName(m.drug));
    // Of its options for this medicine, the one done as the learner did it, if any.
    const candidates = key === undefined ? [] : open(key);
    const o = candidates.find((c) => sameActions(m.actions, c.do)) ?? candidates[0];
    if (o) used.add(o.item);
    // One with rx: is judged as the expert's medicine, with the learner's beside it.
    const p = o && (o.rx ? o.item : { ...o.item, drug: o.drug, dose: o.dose, do: o.do });
    const yourDrug = p && medicineKey(p.drug) !== medicineKey(m.drug) ? m.drug : null;
    const other = !o?.rx && yourDrug !== null && named !== medicineKey(p!.drug) && /\d/.test(m.drug) && /\d/.test(p!.drug);
    const expert = p?.do ?? [];
    const expertDose = p?.dose ?? null;
    const actions = sameActions(m.actions, expert);
    // Another strength or form is the difference only when what was done is the same: starting one an expert would
    // not start at all differs by that, whatever its strength.
    const otherStrength = other && actions && strength(m.drug) !== strength(p!.drug);
    const otherForm = other && actions && !otherStrength;
    // The dose the learner left it on: the last one the story gave.
    const yours = m.actions.findLast((a) => a.dose)?.dose;
    const instead = o?.rx && actions ? o.rx : null;
    const otherDose =
      !instead && actions && expertDose !== null && !(yours && (sameDose(yours, expertDose) || right(m.drug, yours)));
    return {
      drug: p?.drug ?? m.drug,
      you: m.actions,
      expert,
      expertDose,
      why: p?.why ?? null,
      onRecord: m.onRecord,
      same: actions && !otherDose && !otherStrength && !otherForm && !instead,
      otherDose,
      unfound: false,
      yourDrug,
      otherStrength,
      otherForm,
      instead,
      or: o ? others(o.rx ? options.find((x) => x.item === o.item)! : o) : [],
    };
  }
  for (const p of plan.filter((item) => !used.has(item))) {
    // An expert acting on it as something already taken means the patient was on it: the learner never found it.
    const unfound = p.do.length > 0 && p.do[0] !== 'start';
    rows.push({
      drug: p.drug,
      you: [],
      expert: p.do,
      expertDose: p.dose,
      why: p.why,
      onRecord: unfound,
      same: p.do.length === 0,
      otherDose: false,
      unfound,
      yourDrug: null,
      otherStrength: false,
      otherForm: false,
      instead: null,
      or: others(options.find((x) => x.item === p)!),
    });
  }
  return rows;
}

/** A medicine's name without its strength and form: "Co-codamol 8/500 tablets" → "co-codamol". */
const baseName = (drug: string) => medicineKey(drug).replace(/\s*\d.*$/, '');

/** Its strength, as numbers: "Co-codamol 8mg/500mg tablets" → "8/500". */
const strength = (drug: string) => (drug.match(/\d+(?:\.\d+)?/g) ?? []).join('/');

const sameActions = (you: MedicineRow['actions'], expert: MedicineAction[]) =>
  you.length === expert.length && you.every((a, i) => a.kind === expert[i]);
