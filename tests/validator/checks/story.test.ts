/** The story itself: every scene is reached, versions are declared, and what is observed is said. */
import { obsOnlyInNotes } from '../../../scripts/lib/checks/story.ts';
import { expect, it } from 'vitest';
import { DEMO, demoLine, sandbox } from '../helpers.ts';

it('rejects a divert to a knot that does not exist', () => {
  const s = sandbox();
  s.edit(`${DEMO}/case.ink`, '-> vinegar', '-> vineger');
  expect(s.check().errors.find((p) => p.code === 'dead-divert')).toMatchObject({
    file: `${DEMO}/case.ink`,
    line: demoLine('-> vinegar'),
  });
});

it('rejects a knot nothing leads to', () => {
  const s = sandbox();
  s.write(`${DEMO}/case.ink`, s.read(`${DEMO}/case.ink`) + '\n=== cupboard ===\nNobody looks here.\n-> END\n');
  expect(s.check().errors).toMatchObject([{ code: 'unreferenced-knot', message: expect.stringContaining('cupboard') }]);
});

it('reads versions from case.yaml as VAR version, and retires roles', () => {
  const s = sandbox();
  s.edit(`${DEMO}/case.ink`, '{version == "night":', '{version == "nights":');
  expect(s.check().errors).toMatchObject([
    { code: 'unknown-version', file: `${DEMO}/case.ink`, fix: expect.stringContaining('day, night') },
  ]);
  const t = sandbox();
  t.edit(`${DEMO}/case.ink`, 'VAR version = "day"', 'VAR version = "day"\nVAR role = "nurse"');
  expect(t.check().errors.map((p) => p.code)).toEqual(['role-retired']);
  const u = sandbox();
  u.edit(`${DEMO}/case.yaml`, /versions:\n  day: Day shift\n  night: Night shift\n/, '');
  expect(u.check().errors.map((p) => p.code)).toEqual(['version-var']);
});

it('warns when observations reach only the case notes, not the story', () => {
  expect(
    obsOnlyInNotes(
      [
        '# obs: HR 72 regular; BP 128/76; Display READY',
        'Her BP is 128/76, and the display reads ready.',
        '* [Go on] -> next',
        'He looks well. # obs: Temp 38.1',
        '# obs: RR 20',
        '-> next',
      ].join('\n'),
    ),
  ).toEqual([
    { line: 1, missing: ['HR 72 regular'] },
    { line: 4, missing: ['Temp 38.1'] },
    { line: 5, missing: ['RR 20'] },
  ]);
  const s = sandbox();
  const example = 'content/_examples/case/case.ink';
  const warning = () => s.check().warnings.find((w) => w.code === 'obs-notes-only' && w.file === example);
  expect(warning()).toBeUndefined();
  s.edit(example, 'Her BP is 128/76, pulse 72 and regular', 'It has gone well');
  expect(warning()).toMatchObject({
    line: s.line(example, 'HR 72 regular'),
    message: expect.stringContaining('HR 72 regular, BP 128/76 reach only the case notes'),
  });
});
