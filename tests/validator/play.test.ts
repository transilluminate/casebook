/** The text player behind `pnpm play` (scripts/lib/play.ts): a case as a learner reads it, replayed from moves. */
import { renameSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { caseFile } from '../../scripts/lib/build-content.ts';
import { checkContent } from '../../scripts/lib/content.ts';
import { learnerSearch } from '../../scripts/lib/medicines.ts';
import { joinSearches, play } from '../../scripts/lib/play.ts';
import { findRoutes } from '../../scripts/lib/routes.ts';
import { FORMULARY, sandbox } from './helpers.ts';
import { COFFEE, theCase } from '../cases.ts';

const demo = () => {
  const { content } = checkContent(sandbox().root);
  return caseFile(
    content,
    content.cases.find((c) => c.id === COFFEE.id)!,
  );
};

/** The case with an order pad, and what a pad that is searched looks through. */
const orderPad = () => {
  const { content } = checkContent(sandbox({ formulary: true }).root, { today: '2027-01-01' });
  const file = caseFile(
    content,
    content.cases.find((c) => c.id === theCase('paracetamol-order').id)!,
  );
  const learner = learnerSearch(content.medicines).names;
  return { file, search: { medicines: 'search' as const, formulary: content.formulary!.names, learner } };
};

describe('the text player', () => {
  it('shows the opening, its speaker and case notes, and numbers the choices', () => {
    const out = play(demo(), []);
    expect(out).toContain('== Stage: History ==');
    expect(out).toContain('A colleague: “It just needs a firm hand.”');
    // As the web player shows it: nothing says beforehand that a choice is a referral.
    expect(out).toMatch(/^  3\. Log a job with Estates$/m);
  });

  it('notes the GP record’s problems, then what the story finds out, under History', () => {
    const { content } = checkContent(sandbox().root, { today: '2027-01-01' });
    const file = caseFile(
      content,
      content.cases.find((c) => c.id === 'example-case')!,
    );
    const out = play(file, ['1']);
    expect(out).toContain('    Problems: High blood pressure (2019)');
    expect(out).toContain('  History: High blood pressure (2019); Knee pain since the summer, no injury');
  });

  it('holds a report back until its guess, then says whether it was right', () => {
    const before = play(demo(), ['2']);
    expect(before).toContain('Before it unrolls: Before you look, has the limescale got better or worse since March?');
    expect(before).not.toContain('Limescale: 2.9');
    const after = play(demo(), ['2', 'guess:2']);
    expect(after).toContain('You guessed About the same. The answer: Worse.');
    expect(after).toMatch(/Limescale: 2\.9 mm H/);
  });

  it('answers a quiz, then marks every option and scores it', () => {
    const { content } = checkContent(sandbox().root);
    const practice = caseFile(
      content,
      content.cases.find((c) => c.id === 'example-practice')!,
    );
    expect(play(practice, [])).toContain('Answer both questions');
    const out = play(practice, ['quiz:1,3'], { last: true });
    expect(out).toContain(
      '(x) Stop ramipril and offer an angiotensin receptor blocker, such as losartan: Your answer: the best.',
    );
    expect(out).toContain('( ) Stop ramipril, and recheck his blood pressure in a year: Harmful.');
    expect(out).toContain('Look it up in the BNF: ramipril: side-effects');
    expect(out).toContain('References: WHO: Use of stems');
    expect(out).toContain('1 of 2. You chose the best answer to one of the two questions.');
    expect(play(practice, ['quiz:1'])).toContain('answer both questions');
    expect(play(practice, ['quiz:1,1', '1'])).toContain('THE END.');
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

  it('says which part of a prescription it could not match, and what was typed', () => {
    expect(play(demo(), ['2', '2', 'rx:Descaler tablets/a handful/once'])).toContain(
      'can’t match the dose, “a handful”: choose from 1 tablet',
    );
    expect(play(demo(), ['2', '2', 'rx:Bleach/1 tablet/once'])).toContain(
      'can’t match the medicine, “Bleach”: choose from White vinegar | Descaler tablets',
    );
    const { file, search } = orderPad();
    const wrote = (dose: string) => play(file, ['1', `rx:Paracetamol 500mg tablets/${dose}`], search);
    expect(wrote('1 g PEG four times a day')).toContain(
      'can’t read the dose and directions, “1 g PEG four times a day”: "PEG" is not a route: use one of oral, IV, IO',
    );
    expect(wrote('1 g in 100 ml glucose 5% IV, rate to write')).toContain('how fast is still to write');
    expect(wrote('')).toContain('fill in every part, in order: Medicine / Dose and directions');
  });

  it('shows a search only in the scene it was made in, with what the pad has ready-made for what it found', () => {
    const { file, search } = orderPad();
    const pad = play(file, ['1'], search);
    // Until a medicine is found, the pad says neither which it has paths for nor their doses, as in the browser.
    expect(pad).not.toContain('Paracetamol 500mg tablets');
    expect(pad).not.toContain('1 g oral');
    const found = play(file, ['1', 'find:paracetamol 500'], search);
    expect(found).toContain('[Search: paracetamol 500]\n    Paracetamol 500mg tablets\n        Dose and directions: ');
    expect(found.split('1 g oral four times a day when required')).toHaveLength(2);
    const after = play(
      file,
      ['1', 'find:paracetamol 500', 'rx:Paracetamol 500mg tablets/1 g oral four times a day when required'],
      search,
    );
    expect(after).toContain('You chose: prescribed Paracetamol 500mg tablets');
    expect(after).not.toContain('[Search:');
  });

  it('lists each ready-made prescription once, under its products, and says so where a product has none', () => {
    const { file } = orderPad();
    const pad = file.prescriptions['pain']!;
    const dose = pad.fields[1]!.options as Record<string, string[]>;
    const liquid = Object.keys(dose).find((p) => p.includes('suspension'))!;
    dose[liquid] = [];
    const out = play(file, ['1'], { medicines: 'list' }).split('Write the prescription:')[0]!;
    expect(out.split('1 g oral four times a day when required')).toHaveLength(2);
    expect(out).toContain(`      ${liquid}\n        nothing ready-made, so write your own`);
  });

  it('says what a stopped order was changed to, in the case notes, where the story changes it', () => {
    const { file } = orderPad();
    const first = file.prescriptions['pain']!.order!.outcomes;
    const rx = 'rx:Paracetamol 500mg tablets/500 mg oral once a day';
    const to = (corrected: { product?: string; dose: string }) => {
      for (const o of first) o.corrected = corrected;
      return play(file, ['1', rx], { last: true });
    };
    expect(to({ dose: '1 g oral once a day' })).toContain(
      '[Case notes: Changed: Paracetamol 500mg tablets, 1 g oral once a day]',
    );
    expect(to({ product: 'Paracetamol 1g tablets', dose: '1 g oral once a day' })).toContain(
      '[Case notes: Stopped: Paracetamol 500mg tablets]\n[Case notes: Started: Paracetamol 1g tablets, 1 g oral once a day]',
    );
  });

  it('takes the words after find: as one search, up to the next move', () => {
    expect(joinSearches(['1', 'find:calcium', 'gluconate', '10%', '2', 'find:codamol', '8/500', 'rx:a/b'])).toEqual([
      '1',
      'find:calcium gluconate 10%',
      '2',
      'find:codamol 8/500',
      'rx:a/b',
    ]);
    // A stray word after any other move is still an error, not dropped.
    expect(joinSearches(['pick:1', 'gluconate'])).toEqual(['pick:1', 'gluconate']);
  });

  it('writes a prescription whose options have a "/" in them, such as a strength', () => {
    const s = sandbox();
    s.edit(`${COFFEE.dir}/prescriptions/descale.yaml`, /Descaler tablets/g, 'Descaler 5/10 tablets');
    const { content } = checkContent(s.root);
    const file = caseFile(
      content,
      content.cases.find((c) => c.id === COFFEE.id)!,
    );
    expect(play(file, ['2', '2', 'rx:Descaler 5/10 tablets/1 tablet/once'])).toContain(
      'You chose: prescribed Descaler 5/10 tablets 1 tablet once',
    );
  });

  it('waits for a required guess before the story goes on, and will not skip it', () => {
    const s = sandbox();
    s.edit(`${COFFEE.dir}/reports/water-test.yaml`, 'why: The water is hard', 'required: true\n  why: The water is hard');
    const { content } = checkContent(s.root);
    const file = caseFile(
      content,
      content.cases.find((c) => c.id === COFFEE.id)!,
    );
    expect(play(file, ['2'])).toContain('A report needs your guess before the story goes on');
    expect(play(file, ['2', '1'])).toContain('there are 0 choices to take now');
    expect(play(file, ['2', 'guess:look'])).toContain('this guess is required');
    expect(play(file, ['2', 'guess:1'])).toContain('Choices:');
  });

  it('suggests a word from an order pad’s first product to search for, not its medicine id', () => {
    const s = sandbox({ formulary: true });
    // The medicine's file named for what it is for, not what it is called: the hint names the product.
    const M = 'content/formulary/medicines';
    renameSync(join(s.root, `${M}/paracetamol.yaml`), join(s.root, `${M}/pain-relief.yaml`));
    s.edit(`${theCase('paracetamol-order').dir}/prescriptions/pain.yaml`, 'medicine: paracetamol', 'medicine: pain-relief');
    const { content } = checkContent(s.root, { today: '2027-01-01' });
    const file = caseFile(
      content,
      content.cases.find((c) => c.id === theCase('paracetamol-order').id)!,
    );
    const learner = learnerSearch(content.medicines).names;
    const out = play(file, ['1'], { medicines: 'search', formulary: content.formulary!.names, learner });
    expect(out).toContain('search the learner formulary with find:<words>, e.g. find:paracetamol\n');
    expect(
      play(file, ['1', 'find:paracetamol'], { medicines: 'search', formulary: content.formulary!.names, learner }),
    ).toContain('Paracetamol 500mg tablets');
  });

  it('writes up a medicines chart: a decision per row, then lines started, and the worst row picks the outcome', () => {
    const { content } = checkContent(sandbox({ formulary: true }).root, { today: '2027-01-01' });
    const file = caseFile(
      content,
      content.cases.find((c) => c.id === theCase('going-home').id)!,
    );
    const shown = play(file, ['1']);
    expect(shown).toContain('1. Apixaban 5mg tablets, now 5 mg oral twice a day: continue | hold | stop | change=<new dose>');
    expect(shown).toContain('change=1 (1.25 mg oral once a day) or 2 (5 mg oral once a day)');
    // The example starts nothing: how many to start is the learner's to decide.
    expect(shown).toContain('e.g. chart:continue,continue,continue\n');
    expect(play(file, ['1', 'chart:c,c'])).toContain('give a decision for each of the 3 medicines');
    expect(play(file, ['1', 'rx:Paracetamol 500mg tablets/1'])).toContain('this is a medicines chart');
    const good = play(file, ['1', 'chart:continue,continue,stop;Paracetamol 500mg tablets=1']);
    expect(good).toContain('Started: Paracetamol 500mg tablets 1 g oral four times a day when required');
    expect(good).toContain('ENDING: Good');
    expect(good).toContain('The same as an expert for 4 of 4.');
    // The ibuprofen left on is the worst row, whatever else is right.
    expect(play(file, ['1', 'chart:c,c,c;Paracetamol 500mg tablets=1'])).toContain('ENDING: Harm');
    // A changed dose the plan doesn't give, by its number on the chart's list.
    const changed = play(file, ['1', 'chart:c,change=2,s;Paracetamol 500mg tablets=1']);
    expect(changed).toContain('Bisoprolol 2.5mg tablets: Change, to 5 mg oral once a day');
    expect(changed).toContain('ENDING: Partly right');
    // A medicine by its id or name, as find: finds it; one in several products says which to name.
    expect(play(file, ['1', 'chart:c,c,s;paracetamol=1'])).toContain(
      'paracetamol comes as Paracetamol 500mg tablets or Paracetamol 250mg/5ml oral suspension sugar free',
    );
    expect(play(file, ['1', 'chart:c,c,s;bleach=1'])).toContain('"bleach" is not a medicine on this chart\'s list');
    expect(play(file, ['1', 'chart:c,c,s;paracetamol=500 mg oral four times a day when required'])).toContain(
      'Started: Paracetamol 500mg tablets 500 mg oral four times a day when required',
    );
  });

  it('searches all medicines when the pad is searched, and says there is no path for one off the pad', () => {
    const s = sandbox({ formulary: true });
    s.write('content/formulary/dmd.tsv', FORMULARY + 'Bleach\t\t5\n');
    const { content } = checkContent(s.root);
    const file = caseFile(
      content,
      content.cases.find((c) => c.id === COFFEE.id)!,
    );
    const search = { medicines: 'search' as const, formulary: content.formulary!.names };
    const pad = play(file, ['2', '2'], search);
    expect(pad).toContain('Medicine: search all medicines with find:<words>');
    expect(pad).not.toContain('e.g. rx:White vinegar'); // searching, the example gives nothing away
    expect(play(file, ['2', '2', 'find:vinegar'], search)).toContain('[Search: vinegar]\n    White vinegar');
    expect(play(file, ['2', '2', 'rx:Bleach/a squirt/once'], search)).toContain(
      'no path for Bleach in this case. It may be right or wrong: talk it over with your tutor.',
    );
    expect(play(file, ['2', '2', 'rx:White vinegar/one cup/once'], search)).toContain('prescribed White vinegar one cup once');
    // An equivalent form takes the path of the one listed.
    const listed = play(file, ['2', '2', 'rx:White vinegar/one cup/once'], search);
    const twin = play(file, ['2', '2', 'rx:White vinegar capsules/one cup/once'], search);
    expect(twin).toContain('prescribed White vinegar capsules one cup once');
    expect(twin).toContain('ENDING: Harm');
    expect(listed).toContain('ENDING: Harm');
    expect(twin).toContain('White vinegar (different). You: White vinegar capsules, start one cup once.');
    expect(play(file, ['2', '2'], { ...search, medicines: 'list' })).toContain('Medicine: White vinegar | Descaler tablets');
  });

  it('plays a version', () => {
    expect(play(demo(), [], { version: 'night' })).toContain('It is three in the morning.');
  });
});

describe('routes', () => {
  const LABEL = { good: 'Good', partial: 'Partly right', harm: 'Harm', referred: 'Referred' } as const;

  it('finds the shortest moves to each ending, and each plays there', () => {
    const file = demo();
    const { routes, complete } = findRoutes(file);
    expect(complete).toBe(true);
    // Every ending the story has, at core.
    const endings = file.map.nodes.flatMap((n) => n.outcomes.map((o) => `${n.id}:${o}`));
    expect(routes.map((r) => `${r.knot}:${r.outcome}`).sort()).toEqual(endings.sort());
    for (const r of routes) expect(play(file, r.moves)).toContain(`ENDING: ${LABEL[r.outcome!]}`);
  });

  it('credits an ending to the knot the story went on to, when one ending knot diverts to another', () => {
    const box = sandbox();
    box.edit(`${COFFEE.dir}/case.ink`, '=== vinegar ===\n', '=== vinegar ===\n-> foam\n');
    const { content } = checkContent(box.root);
    const file = caseFile(
      content,
      content.cases.find((c) => c.id === COFFEE.id)!,
    );
    const { routes } = findRoutes(file);
    // Through vinegar, but it ends in foam: never filed under vinegar.
    expect(routes.map((r) => r.knot)).not.toContain('vinegar');
    expect(routes.map((r) => r.knot)).toContain('foam');
  });

  it('finds the way to a knot, through a chart that needs the expert’s decisions', () => {
    const { content } = checkContent(sandbox({ formulary: true }).root, { today: '2027-01-01' });
    const file = caseFile(
      content,
      content.cases.find((c) => c.id === theCase('going-home').id)!,
    );
    const { routes } = findRoutes(file);
    expect(routes.find((r) => r.outcome === 'good')?.moves.some((m) => m.startsWith('chart:'))).toBe(true);
    for (const r of routes) expect(play(file, r.moves)).toContain(`ENDING: ${LABEL[r.outcome!]}`);
    const good = routes.find((r) => r.outcome === 'good')!;
    expect(findRoutes(file, { to: good.knot }).routes[0]?.moves.length).toBeLessThanOrEqual(good.moves.length);
  });
});
