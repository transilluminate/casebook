/** A quiz's marks and score (engine/src/player/questions/quiz.ts), and a quiz in a story (the game model). */
import { describe, expect, it } from 'vitest';
import type { CaseFile, Quiz } from '../../engine/src/manifest.ts';
import { Game } from '../../engine/src/player/game.ts';
import { optionMark, score, summary } from '../../engine/src/player/questions/quiz.ts';
import { compileInk, storyMap } from '../../scripts/lib/ink.ts';

const option = (text: string, more: { best?: boolean; harmful?: boolean } = {}) => ({
  text,
  best: more.best ?? false,
  harmful: more.harmful ?? false,
  why: `Why ${text}.`,
});
const question = (ask: string) => ({
  ask,
  bnf: null,
  refs: [],
  options: [option('A', { best: true }), option('B'), option('C', { harmful: true })],
});
const q: Quiz = { title: 'Check yourself', ask: null, questions: [question('One?'), question('Two?'), question('Three?')] };

describe('a quiz’s marks', () => {
  it('marks the best answer, harmful ones, and the learner’s own; the rest only say why', () => {
    expect(optionMark(option('A', { best: true }), true)).toEqual({ label: 'Your answer: the best', tone: 'good' });
    expect(optionMark(option('A', { best: true }), false)).toEqual({ label: 'The best answer', tone: 'good' });
    expect(optionMark(option('C', { harmful: true }), true)).toEqual({ label: 'Your answer: harmful', tone: 'danger' });
    expect(optionMark(option('C', { harmful: true }), false)).toEqual({ label: 'Harmful', tone: 'caution' });
    expect(optionMark(option('B'), true)).toEqual({ label: 'Your answer', tone: 'caution' });
    expect(optionMark(option('B'), false)).toBeNull();
  });

  it('scores best answers and counts harmful ones, in words as well as numbers', () => {
    expect(score(q, [0, 0, 0])).toEqual({ best: 3, harmful: 0, of: 3 });
    expect(score(q, [0, 1, 2])).toEqual({ best: 1, harmful: 1, of: 3 });
    expect(summary(q, [0, 0, 0])).toBe('3 of 3. You chose the best answer to all three questions.');
    expect(summary(q, [0, 1, 2])).toBe(
      '1 of 3. You chose the best answer to one of the three questions, and one answer that would do harm.',
    );
    expect(summary({ ...q, questions: q.questions.slice(1) }, [0, 0])).toContain('to both questions');
    expect(summary({ ...q, questions: q.questions.slice(2) }, [0])).toBe('1 of 1. You chose the best answer.');
    expect(summary({ ...q, questions: q.questions.slice(2) }, [2])).toBe(
      '0 of 1. You didn’t choose the best answer, and yours would do harm.',
    );
    expect(summary(q, [2, 2, 1])).toBe('0 of 3. You chose the best answer to none of them, and two that would do harm.');
    const two = { ...q, questions: q.questions.slice(0, 2) };
    expect(summary(two, [0, 0])).toBe('2 of 2. You chose the best answer to both questions.');
  });
});

const SOURCE = `
VAR check_score = 0
VAR check_harmful = 0
-> start
=== start ===
Three questions. # quiz: check
* [On to the summary] -> done
=== done ===
Score {check_score}. {check_harmful > 0: Harmful {check_harmful}.}
-> END
`;

function file(): CaseFile {
  const ink = compileInk(SOURCE, 'test.ink');
  if (!ink.json) throw new Error(JSON.stringify(ink.errors));
  return {
    schema: 1,
    id: 'test',
    title: 'Test',
    status: 'draft',
    kind: 'primer',
    formulary: null,
    ink: ink.json,
    speakers: {},
    asides: {},
    pearls: {},
    refs: {},
    caseRefs: [],
    stages: [],
    map: storyMap(ink.json, SOURCE),
    patient: null,
    reports: {},
    visuals: {},
    medicines: [],
    plan: [],
    prescriptions: {},
    picks: {},
    lists: {},
    images: {},
    quizzes: { check: q },
    calculators: {},
    versions: [],
  };
}

const said = (g: Game) =>
  g.passages
    .at(-1)!
    .lines.map((l) => l.text)
    .join(' ');

describe('a quiz in a story', () => {
  it('holds back the scene’s choices until every question is answered and submitted, once', () => {
    const g = new Game(file(), { tier: 'foundation', rewind: 'anytime' });
    expect(g.quizShown).toBe('check');
    expect(g.visibleChoices).toEqual([]);
    expect(g.quiz('check', [0, 0])).toBe(false); // one unanswered
    expect(g.quiz('check', [0, 0, 3])).toBe(false); // no such option
    expect(g.quiz('other', [0, 0, 0])).toBe(false); // not this scene's
    expect(g.quiz('check', [0, 1, 2])).toBe(true);
    expect(g.quiz('check', [0, 0, 0])).toBe(false); // once only
    expect(g.passages).toHaveLength(1); // the story waits
    expect(g.visibleChoices.map((c) => c.text)).toEqual(['On to the summary']);
    g.choose(0);
    expect(g.passages[0]!.quizzed).toEqual({ quiz: 'check', answers: [0, 1, 2] });
  });

  it('tells the story the score, and rewinding forgets it', () => {
    const g = new Game(file(), { tier: 'foundation', rewind: 'anytime' });
    g.quiz('check', [0, 1, 2]);
    g.choose(0);
    expect(said(g)).toBe('Score 1. Harmful 1.');
    g.rewindTo(0);
    expect(g.passages[0]!.quizzed).toBeUndefined();
    g.quiz('check', [0, 0, 0]);
    g.choose(0);
    expect(said(g)).toBe('Score 3.');
  });

  it('shuffles each question’s options for each attempt, and plays in order when asked', () => {
    let seed = 7;
    const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const g = new Game(file(), { tier: 'foundation', rewind: 'anytime', random });
    const first = g.passages[0]!.quizOrder!;
    expect(first).toHaveLength(3);
    first.forEach((o) => expect([...o].sort()).toEqual([0, 1, 2]));
    g.quiz('check', [0, 0, 0]);
    g.choose(0);
    g.rewindTo(0);
    expect(g.passages[0]!.quizOrder).not.toEqual(first);
    const inOrder = new Game(file(), { tier: 'foundation', rewind: 'anytime', shuffle: false });
    expect(inOrder.passages[0]!.quizOrder).toEqual([
      [0, 1, 2],
      [0, 1, 2],
      [0, 1, 2],
    ]);
  });
});
