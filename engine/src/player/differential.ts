/**
 * The thinking behind a differential (differentials: in case.yaml): where the learner stands (`# stand:`, `# commit:`),
 * what they asked (`# gather:`), what changed their mind (`# trail:`), and what the evidence makes of it
 * (`# reasoning:`). Pure, so it is tested directly (tests/engine/differential.test.ts).
 *
 * Looking back, everything there was to find is weighed, not only what they asked: someone who saw the answer on the ECG
 * would otherwise learn nothing about the rest. Each answer is drawn on its own from the middle, never added up: answers
 * often come together, so a total would overstate it.
 */
import type { Differential, FindingShift, LookHow } from '../manifest.ts';
import type { Passage } from './game.ts';

/**
 * What they think it is, and whether they are certain. A tick, not a scale: asked after every test, how sure from 1 to 3
 * was a chore, and what matters is the moment they made up their mind. Not sure what it is (`unsure`) is an answer too,
 * and the one everyone starts from.
 */
export interface Stand {
  top: string;
  certain: boolean;
}
/** What they make of one that can't be missed: made unlikely enough to leave, or still possible. */
export type Mark = 'unlikely' | 'open';
/** Where they stand on a sheet. It opens on what they last thought, so there is nothing they have to press. */
export interface Stood extends Stand {
  differential: string;
  /** On # commit only: each dangerous diagnosis, possible until they say it is unlikely enough. */
  marks: Record<string, Mark> | null;
}

/** Where everyone starts: not sure what it is. */
export const startOf = (d: Differential): Stand => ({ top: d.unsure, certain: false });
/** A diagnosis as they'd say it: the one for "not sure" is an answer here, and a diagnosis only when looking back. */
export const UNSURE = 'Not sure what it is';
export const sayName = (d: Differential, id: string) =>
  id === d.unsure ? UNSURE : (d.diagnoses.find((x) => x.id === id)?.name ?? '');
/** What the learner chose to ask and examine, in order, and each change of mind on the way: after how many answers. */
export interface Gathered {
  differential: string;
  asked: string[];
  minds?: (Stand & { after: number })[];
}

/** One question, with this patient's answer. */
export interface Found {
  id: string;
  how: LookHow;
  ask: string;
  /** In a few words: "Sudden". */
  name: string;
  /** What the learner is told. */
  result: string;
  history: string | null;
  obs: string | null;
  shifts: Record<string, FindingShift>;
  /** The story tells it from the start, so it isn't theirs to ask. */
  given: boolean;
}

/** Every question as this patient answers it. A case with no versions has one patient. */
export function answersOf(d: Differential, version: string | undefined): Found[] {
  const patient = (version && d.patients[version]) || Object.values(d.patients)[0] || {};
  return d.questions.flatMap((q) => {
    const mine = patient[q.id];
    const answer = mine && q.answers[mine.answer];
    if (!mine || !answer) return [];
    const { result, history, obs } = mine;
    return [{ id: q.id, how: q.how, ask: q.ask, name: answer.name, result, history, obs, shifts: answer.shifts, given: q.given }];
  });
}
/** Those they can choose from. */
export const askable = (d: Differential) => d.questions.filter((q) => !q.given);
/** What they know by the end: what the story gave them, then what they asked. */
export const known = (d: Differential, asked: string[]) => [...d.questions.filter((q) => q.given).map((q) => q.id), ...asked];

/** Whether these questions can be asked, or what is wrong with them. None is fine: what the story gave may be enough. */
export function gatherProblem(d: Differential, asked: string[]): string | null {
  if (asked.length > d.looks) return `You have time for ${d.looks} things.`;
  if (new Set(asked).size < asked.length || asked.some((id) => !askable(d).some((q) => q.id === id)))
    return 'Choose each thing once.';
  return null;
}

/** Whether what is chosen on a sheet is on the lists. Nobody is certain that they're not sure. */
export function standOk(d: Differential, s: Omit<Stood, 'differential'>): boolean {
  const listed = d.diagnoses.some((x) => x.id === s.top);
  const marked = Object.keys(s.marks ?? {}).every((id) => dangerous(d).some((x) => x.id === id));
  return listed && marked && !(s.certain && s.top === d.unsure);
}

/** Those they can't miss: each is marked at a # commit. */
export const dangerous = (d: Differential) => d.diagnoses.filter((x) => x.dangerous);
/** Their marks: each is possible until they say otherwise, and the one they think it is can't be unlikely enough too. */
export const marksWith = (d: Differential, marks: Stood['marks'], top: string): Record<string, Mark> =>
  Object.fromEntries(dangerous(d).map((x) => [x.id, x.id === top ? 'open' : (marks?.[x.id] ?? 'open')]));

/** A change of mind, noted: one per answer, the last they settled on, and none if they came back to where they were. */
export function changeMind(minds: NonNullable<Gathered['minds']>, before: Stand, now: Stand, after: number) {
  const kept = minds.filter((m) => m.after < after);
  const was = kept.at(-1) ?? before;
  return was.top === now.top && was.certain === now.certain ? kept : [...kept, { ...now, after }];
}

/** A moment on the way: what they did, what it told them, and where they stood after it if they said. */
export interface Step {
  kind: 'gut' | 'question' | 'test' | 'commit';
  what: string;
  /** The answer in a few words; null for a test, which the story tells. */
  found: string | null;
  stand: Stand | null;
  /** At a commit, the dangerous ones they said were still open; null anywhere else. */
  open: string[] | null;
  /** What moved since they last said: their mind, or only whether they're certain. first: from not sure, to an idea. */
  moved: 'first' | 'mind' | 'certain' | 'less' | null;
}

/** The whole way, in order: every question, every test, each change of mind, and what they committed to. */
export function trail(d: Differential, id: string, passages: Passage[]): Step[] {
  const steps: Step[] = [];
  let last = startOf(d);
  const add = (kind: Step['kind'], what: string, found: string | null, stand: Stand | null, open: string[] | null = null) => {
    const moved = !stand
      ? null
      : stand.top !== last.top
        ? last.top === d.unsure
          ? 'first'
          : 'mind'
        : stand.certain === last.certain
          ? null
          : stand.certain
            ? 'certain'
            : 'less';
    // A sheet that changed nothing is no step.
    if (kind === 'gut' && !moved) return;
    steps.push({ kind, what, found, stand, open, moved });
    last = stand ?? last;
  };
  passages.forEach((p, i) => {
    if (p.gathered?.differential === id) {
      const { minds = [], found } = p.gathered;
      const after = (n: number) => minds.find((m) => m.after === n) ?? null;
      if (after(0)) add('gut', 'Before the first question', null, after(0));
      found.forEach((f, k) => add('question', f.ask, f.name, after(k + 1)));
    }
    const from = passages[i - 1]?.chose;
    const tested = from?.tags.some((t) => t.name === 'test') ? from.text : null;
    const said = p.stood?.differential === id ? p.stood : null;
    const stand = said && { top: said.top, certain: said.certain };
    if (tested) add('test', tested, null, said?.marks ? null : stand);
    if (said?.marks) {
      const open = Object.keys(said.marks).filter((x) => said.marks![x] === 'open');
      add('commit', steps.some((s) => s.kind === 'commit') ? 'Where you stood in the end' : 'Where you stood', null, stand, open);
    } else if (stand && !tested) add('gut', from?.text ?? 'Your gut feeling', null, stand);
  });
  return steps;
}

/**
 * How hard an answer pushes: the bands and their reading are the Users' Guides' (Jaeschke, JAMA 1994): under 2 (over
 * 0.5) rarely matters, 2 to 5 small, 5 to 10 moderate, over 10 large. A spread that includes 1 could be a push either
 * way, so it is no push at all, whatever its middle.
 */
export type Push = 'unclear' | 'tiny' | 'small' | 'moderate' | 'big';
export function pushOf(s: FindingShift): Push {
  if (s.low <= 1 && s.high >= 1) return 'unclear';
  const k = Math.max(s.lr, 1 / s.lr);
  if (k < 2) return 'tiny';
  if (k < 5) return 'small';
  return k <= 10 ? 'moderate' : 'big';
}
export const PUSH_WORD: Record<Push, string> = {
  unclear: 'no clear push',
  tiny: 'tiny push',
  small: 'small push',
  moderate: 'moderate push',
  big: 'big push',
};

/** The dangerous ones they had left open when they last committed. */
export const stillOpen = (stood: Stood[]) =>
  Object.entries(stood.findLast((s) => s.marks)?.marks ?? {}).flatMap(([id, m]) => (m === 'open' ? [id] : []));

/** The diagnoses still in play at the last: what they thought it was, then the dangerous ones they said were still open. */
export function named(stood: Stood[]): string[] {
  const { top = null, marks = null } = stood.findLast((s) => s.marks) ?? stood.at(-1) ?? {};
  const open = Object.entries(marks ?? {}).flatMap(([id, m]) => (m === 'open' && id !== top ? [id] : []));
  return [...(top ? [top] : []), ...open];
}

/** One of this patient's answers, and what it does to one diagnosis. */
export interface Worth {
  question: string;
  name: string;
  push: Push;
  towards: boolean;
  shift: FindingShift;
}

/** Everything there was to find in this patient, sorted by what it does to one diagnosis, the hardest push first. */
export interface Evidence {
  towards: Worth[];
  away: Worth[];
  /** Under a small push, or one that could go either way: often the surprise. */
  hardly: Worth[];
  /** By question: no figure for this diagnosis in our sources. */
  unknown: { question: string; name: string }[];
}

/**
 * What every answer is worth to one diagnosis, asked or not. Only the useful pushes are called helps: a ratio between
 * 0.5 and 2 rarely matters (Jaeschke, JAMA 1994).
 */
export function evidence(d: Differential, version: string | undefined, id: string): Evidence {
  const e: Evidence = { towards: [], away: [], hardly: [], unknown: [] };
  for (const f of answersOf(d, version)) {
    const shift = f.shifts[id];
    if (!shift) {
      e.unknown.push({ question: f.id, name: f.name });
      continue;
    }
    const push = pushOf(shift);
    const w: Worth = { question: f.id, name: f.name, push, towards: shift.lr > 1, shift };
    (push === 'unclear' || push === 'tiny' ? e.hardly : w.towards ? e.towards : e.away).push(w);
  }
  const strength = (w: Worth) => (w.push === 'unclear' ? 0 : Math.abs(Math.log(w.shift.lr)));
  for (const list of [e.towards, e.away, e.hardly]) list.sort((a, b) => strength(b) - strength(a));
  return e;
}

/**
 * What to say of the answers no study we have puts a number on. Those worth asking are named, since they still count;
 * the rest are only counted, or they would bury the ones that help.
 */
export function noFigure(e: Evidence, worthAsking: string[]): string | null {
  if (!e.unknown.length) return null;
  const named = e.unknown.filter((x) => worthAsking.includes(x.question)).map((x) => inSentence(x.name));
  const others = e.unknown.length - named.length;
  const still = named.length ? `No figure found, but still worth knowing: ${named.join('; ')}. ` : '';
  if (!e.towards.length && !e.away.length && !e.hardly.length)
    return `${still}We found no study that puts a number on any answer here.`;
  return `${still}${others ? `No figure found for ${named.length ? 'the ' : ''}${others} other${others === 1 ? '' : 's'}.` : ''}`.trim();
}

/** How long a push is drawn, as a share of its half of the line: on a log scale, so 2 and 0.5 are the same length. */
export const reach = (s: FindingShift) => Math.min(1, Math.abs(Math.log(s.lr)) / Math.log(10));

/**
 * The diagnoses to look back at: what it was, the one to exclude first, and what they thought it was if it was neither;
 * then the other dangerous ones. With no model way, theirs in their order come first.
 */
export function toWeigh(d: Differential, version: string | undefined, order: string[]): { first: string[]; rest: string[] } {
  const model = version ? d.model[version] : undefined;
  // Not sure is no diagnosis to weigh, unless that is what it was.
  const theirs = order.filter((id) => id !== d.unsure);
  const first = [...new Set(model ? [model.had, model.exclude, ...theirs.filter((id) => id === order[0])] : theirs)];
  return { first, rest: dangerous(d).flatMap((x) => (first.includes(x.id) ? [] : [x.id])) };
}

/** "Pneumonia" → "pneumonia", for the middle of a sentence; "ECG looks ischaemic" and "(PE)" keep their capitals. */
export const inSentence = (name: string) => (/^[A-Z][^A-Z]/.test(name) ? name[0]!.toLowerCase() + name.slice(1) : name);

const round = (n: number) => (n >= 10 ? String(Math.round(n)) : String(Math.round(n * 100) / 100));

/** The number behind a push, and how sure it is. */
export const figure = (s: FindingShift) =>
  s.spread === 'ci'
    ? `${round(s.lr)} (95% CI ${round(s.low)} to ${round(s.high)})`
    : `${round(s.low)} to ${round(s.high)}, across studies`;

/**
 * Which patient to draw next: any but the one just played, who would answer everything the same way again. Nothing
 * favours those not met yet, or a learner who has met four of five would know the fifth before asking anything.
 */
export function draw(ids: string[], last: string | undefined, random: () => number = Math.random) {
  const others = ids.filter((id) => id !== last);
  const from = others.length ? others : ids;
  return from[Math.min(from.length - 1, Math.floor(random() * from.length))];
}
