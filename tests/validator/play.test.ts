/** The text player behind `pnpm play` (scripts/lib/play.ts): a case as a learner reads it, replayed from moves. */
import { describe, expect, it } from 'vitest';
import { caseFile } from '../../scripts/lib/build-content.ts';
import { checkContent } from '../../scripts/lib/content.ts';
import { play } from '../../scripts/lib/play.ts';
import { sandbox } from './helpers.ts';

const demo = () => {
  const { content } = checkContent(sandbox().root);
  return caseFile(
    content,
    content.cases.find((c) => c.id === 'coffee-machine')!,
  );
};

describe('the text player', () => {
  it('shows the opening, its speaker and case notes, and numbers the choices', () => {
    const out = play(demo(), []);
    expect(out).toContain('== Stage: History ==');
    expect(out).toContain('A colleague: “It just needs a firm hand.”');
    expect(out).toContain('  3. Log a job with Estates (referral)');
  });

  it('holds a report back until its guess, then says whether it was right', () => {
    const before = play(demo(), ['2']);
    expect(before).toContain('Before it unrolls: Before you look, has the limescale got better or worse since March?');
    expect(before).not.toContain('Limescale: 2.9');
    const after = play(demo(), ['2', 'guess:2']);
    expect(after).toContain('You guessed About the same. The answer: Worse.');
    expect(after).toMatch(/Limescale: 2\.9 mm H/);
  });

  it('writes a prescription, ticks a pick list, and plays to an ending', () => {
    expect(play(demo(), ['2', '2', 'rx:Descaler tablets/1 tablet/once'])).toContain('ENDING: Partly right');
    const picked = play(demo(), ['3', 'pick:1,2'], { last: true });
    expect(picked).toContain('[x] Press the big button firmly: Harmful.');
    expect(picked).toContain('You included 1 of the 3 essentials, but one harmful one.');
    expect(play(demo(), ['3', 'pick:1,3,6', '1'])).toContain('THE END.');
  });

  it('says plainly when a move cannot be made, and stops there', () => {
    expect(play(demo(), ['9'])).toContain('Could not do "9": there are 3 choices to take now. Stopped there.');
    expect(play(demo(), ['2', '2', 'rx:Descaler tablets'])).toContain(
      'fill in every part, in order: Medicine / Dose / How often',
    );
  });

  it('writes a prescription whose options have a "/" in them, such as a strength', () => {
    const s = sandbox();
    s.edit(`content/cases/demo/coffee-machine/prescriptions/descale.yaml`, /Descaler tablets/g, 'Descaler 5/10 tablets');
    const { content } = checkContent(s.root);
    const file = caseFile(
      content,
      content.cases.find((c) => c.id === 'coffee-machine')!,
    );
    expect(play(file, ['2', '2', 'rx:Descaler 5/10 tablets/1 tablet/once'])).toContain(
      'You chose: prescribed Descaler 5/10 tablets 1 tablet once',
    );
  });

  it('plays a version', () => {
    expect(play(demo(), [], { version: 'night' })).toContain('It is three in the morning.');
  });
});
