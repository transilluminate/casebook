/**
 * The game model: an Ink story plus everything the player shows beside it. No DOM here, so it is unit-tested
 * (tests/engine/game.test.ts). The story is mutable, so the view reads this object live rather than copying it.
 */
import { Story } from 'inkjs';
import type { CaseFile } from '../manifest.ts';
import { parsePairs, parseTag, type Outcome, type ParsedTag, type Tier } from '../tags.ts';

export const TIER_LEVEL: Record<Tier, number> = { foundation: 1, core: 2, advanced: 3 };

/** When the learner may step back to an earlier decision. Set by the URL: `?rewind=anytime`. */
export const REWIND_MODES = ['end', 'anytime', 'off'] as const;
export type RewindMode = (typeof REWIND_MODES)[number];

export interface Line {
  text: string;
  tags: ParsedTag[];
}

export interface Choice {
  index: number;
  text: string;
  tags: ParsedTag[];
}

export interface Passage {
  lines: Line[];
  /** The choices offered at the end of this passage. */
  choices: Choice[];
  /** What the learner chose, once they have. */
  chose?: Choice;
  /** Ink state as the choices were offered, so the learner can rewind to here. */
  snapshot: string;
}

export interface GameOptions {
  tier: Tier;
  role?: string | undefined;
  rewind: RewindMode;
}

const parseAll = (raw: string[] | null | undefined): ParsedTag[] =>
  (raw ?? []).flatMap((t) => {
    const parsed = parseTag(t);
    return parsed.ok ? [parsed.tag] : [];
  });

export class Game {
  story!: Story;
  passages: Passage[] = [];
  /** Knots visited in any run this session: the branch map's revealed area. */
  readonly explored = new Set<string>();
  /** Endings reached in any run this session. */
  readonly endings = new Set<Outcome>();

  constructor(
    readonly file: CaseFile,
    readonly options: GameOptions,
  ) {
    this.restart();
  }

  restart() {
    this.story = new Story(this.file.ink as Record<string, unknown>);
    const set = (name: string, value: string | number) => {
      if (this.story.variablesState.GlobalVariableExistsWithName(name)) this.story.variablesState.$(name, value);
    };
    set('tier', this.options.tier);
    set('tier_level', TIER_LEVEL[this.options.tier]);
    if (this.options.role) set('role', this.options.role);
    this.passages = [this.advance()];
  }

  get choices(): Choice[] {
    return this.passages[this.passages.length - 1]?.choices ?? [];
  }

  get ended(): boolean {
    return this.choices.length === 0;
  }

  /** Rewind is open in `anytime` mode, or in `end` mode once any ending has been reached this session. */
  get canRewind(): boolean {
    if (this.options.rewind === 'anytime') return true;
    if (this.options.rewind === 'off') return false;
    return this.endings.size > 0 || this.ended;
  }

  choose(index: number): boolean {
    const choice = this.choices[index];
    if (!choice) return false;
    this.story.ChooseChoiceIndex(index);
    const last = this.passages[this.passages.length - 1]!;
    this.passages = [...this.passages.slice(0, -1), { ...last, chose: choice }, this.advance()];
    return true;
  }

  /** Go back to the decision at the end of passage `i`, as if it had not been made. */
  rewindTo(i: number): boolean {
    const target = this.passages[i];
    if (!this.canRewind || !target || i === this.passages.length - 1) return false;
    this.story.state.LoadJson(target.snapshot);
    this.passages = [...this.passages.slice(0, i), { ...target, chose: undefined }];
    return true;
  }

  /** Rewind the most recent decision. */
  undo(): boolean {
    return this.rewindTo(this.passages.length - 2);
  }

  private advance(): Passage {
    const lines: Line[] = [];
    const tier = TIER_LEVEL[this.options.tier];
    while (this.story.canContinue) {
      const text = (this.story.Continue() ?? '').trim();
      const tags = parseAll(this.story.currentTags);
      if (!text && !tags.length) continue;
      const needs = tags.find((t) => t.name === 'tier')?.arg as Tier | undefined;
      if (needs && TIER_LEVEL[needs] > tier) continue; // `# tier: x` shows the line only at or above x
      lines.push({ text, tags });
      for (const t of tags) if (t.name === 'outcome') this.endings.add(t.arg as Outcome);
    }
    for (const node of this.file.map.nodes) {
      if ((this.story.state.VisitCountAtPathString(node.id) ?? 0) > 0) this.explored.add(node.id);
    }
    const choices = this.story.currentChoices.map((c, index) => ({ index, text: c.text, tags: parseAll(c.tags) }));
    return { lines, choices, snapshot: this.story.state.ToJson() };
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

export interface Rail {
  obs: Reading[];
  labs: Reading[];
  pearls: string[];
  /** Report ids, in the order they appeared. */
  reports: string[];
  stage: string | null;
}

export function deriveRail(passages: Passage[]): Rail {
  const obs = new Map<string, Reading>();
  const labs = new Map<string, Reading>();
  const pearls: string[] = [];
  const reports: string[] = [];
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
        if (t.name === 'report' && t.arg && !reports.includes(t.arg)) reports.push(t.arg);
        if (t.name === 'stage' && t.arg) stage = t.arg;
      }
    }
  });
  return { obs: [...obs.values()], labs: [...labs.values()], pearls, reports, stage };
}

/** Which way a numeric reading moved: `up`, `down`, or null if it is not a number or has no history. */
export function trend(r: Reading): 'up' | 'down' | 'same' | null {
  const prev = r.history[r.history.length - 1];
  if (prev === undefined) return null;
  const [a, b] = [parseFloat(prev), parseFloat(r.value)];
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return b > a ? 'up' : b < a ? 'down' : 'same';
}
