/** Questions the story asks: a quiz, a pick list and a calculator. */
import { expect } from '@playwright/test';
import { compileInk, storyMap } from '../../scripts/lib/ink.ts';
import { PATHWAY, expectNoAxeViolations, open, test } from './helpers.ts';
import { COFFEE } from '../cases.ts';

test('a quiz: every question on one page, Submit once all are answered, then marks in place without a jump', async ({ page }) => {
  await page.route(`**/cases/${COFFEE.id}.json`, async (route) => {
    const file = await (await route.fetch()).json();
    file.refs.manual = { title: 'The manual', url: 'https://example.org/manual' };
    const options = (best: string, other: string, harm: string) => [
      { text: best, best: true, harmful: false, why: `${best} is best.` },
      { text: other, best: false, harmful: false, why: `${other} is not the best.` },
      { text: harm, best: false, harmful: true, why: `${harm} would do harm.` },
    ];
    file.quizzes = {
      check: {
        title: 'Check yourself',
        ask: 'Choose the best answer to each.',
        questions: [
          { ask: 'What does DESCALE mean?', bnf: null, refs: ['manual'], options: options('Limescale', 'Coffee', 'Kick it') },
          { ask: 'Who fixes it?', bnf: 'machines: who to call', refs: [], options: options('Estates', 'You', 'A hammer') },
        ],
      },
    };
    // The opening scene's quip becomes the quiz.
    const text = JSON.stringify(file).replace('"#","^quip"', '"#","^quiz: check"');
    await route.fulfill({ contentType: 'application/json', body: text });
  });
  await page.goto(PATHWAY);
  const quiz = page.locator('.now').getByRole('form', { name: 'Check yourself' });
  await expect(quiz.getByRole('group')).toHaveCount(2);
  await expect(page.getByRole('button', { name: /Press the big button/ })).toHaveCount(0); // the choices wait
  // The BNF is named, never linked.
  await expect(quiz.getByText('Look it up in the BNF: machines: who to call')).toBeVisible();
  await expect(quiz.getByRole('link', { name: /BNF/ })).toHaveCount(0);
  const submit = quiz.getByRole('button', { name: 'Submit' });
  await expect(submit).toBeDisabled();
  await quiz.getByRole('radio', { name: 'Kick it' }).check();
  await expect(quiz).toContainText('1 of 2 answered.');
  await expect(submit).toBeDisabled();
  await quiz.getByRole('radio', { name: 'Estates' }).check();
  await expect(submit).toBeEnabled();
  await expectNoAxeViolations(page);

  const row = quiz.locator('.pick__done');
  await submit.scrollIntoViewIfNeeded();
  const before = (await row.boundingBox())!.y;
  await submit.click();
  const score = quiz.getByText(
    '1 of 2. You chose the best answer to one of the two questions, and one answer that would do harm.',
  );
  await expect(score).toBeFocused();
  expect(Math.abs((await row.boundingBox())!.y - before)).toBeLessThan(2); // where Submit was: nothing jumped
  await expect(quiz.getByRole('group', { name: /What does DESCALE mean/ })).toContainText('Not the best answer');
  await expect(quiz).toContainText('Your answer: harmful');
  await expect(quiz).toContainText('The best answer');
  await expect(quiz).toContainText('Your answer: the best');
  await expect(quiz).toContainText('Coffee is not the best.');
  await expect(quiz.getByRole('link', { name: /The manual/ })).toBeVisible();
  await expect(quiz.getByRole('radio', { name: 'Kick it' })).toBeChecked();
  await expect(page.getByRole('button', { name: /Press the big button/ })).toBeVisible();
  await expectNoAxeViolations(page);
});

test('a pick list: tick up to three, Done, and each option sits beside an expert’s view before the story goes on', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 560 }); // short, so the expert's view runs past the bottom
  await open(page);
  await page.keyboard.press('3'); // log a job with Estates
  const note = page.locator('.now').getByRole('form', { name: 'A note for the machine' });
  await expect(note.getByText('What goes on the note? Choose the three that matter most.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tape it to the machine' })).toHaveCount(0); // not until Done
  await note.getByRole('button', { name: 'Done' }).click();
  await expect(note.getByRole('status')).toHaveText('Tick at least one first.');
  await expectNoAxeViolations(page);

  for (const name of [/Out of order/, /Press the big button/, /Your name and the date/])
    await note.getByRole('checkbox', { name }).check();
  await expect(note.getByText('Choose up to 3: 3 chosen.')).toBeVisible();
  await expect(note.getByRole('checkbox', { name: /Reported to Estates/ })).toBeDisabled();
  const height = (await note.boundingBox())!.height;
  await note.getByRole('checkbox', { name: /Press the big button/ }).uncheck();
  await note.getByRole('checkbox', { name: /Reported to Estates/ }).check();
  expect((await note.boundingBox())!.height).toBe(height); // ticking moves nothing
  const done = note.getByRole('button', { name: 'Done' });
  await done.scrollIntoViewIfNeeded();
  const top = (await note.boundingBox())!.y;
  await done.click();

  await expect(note.getByText('You included all 3 essentials, and nothing harmful.')).toBeFocused();
  expect((await note.boundingBox())!.y).toBe(top); // the list grows downwards; the page doesn't jump to the summary
  const vinegar = note.getByRole('listitem').filter({ hasText: 'vinegar' });
  await expect(vinegar).toContainText('Harmful');
  await expect(vinegar).toContainText('Vinegar is on its allergy list.');
  await expect(note.getByRole('listitem').filter({ hasText: 'Reported to Estates' })).toContainText('Essential');
  await expect(note.getByRole('checkbox', { name: /Out of order/ })).toBeDisabled();
  await expectNoAxeViolations(page);

  await page.getByRole('button', { name: 'Tape it to the machine' }).click();
  await expect(page.locator('.now')).toContainText('Thanks for reporting this through the proper channel.');
});

test('a calculator: the learner gives their answer, sees the working and the trap it matches, then the story goes on', async ({
  page,
}) => {
  // The demo case, given a story with a calculator: no clinical case needs publishing for this.
  const source = [
    'VAR crcl = 0',
    'Work out her creatinine clearance. # widget: crcl',
    '* [Choose a dose] You made it {crcl} mL/min.',
    '  -> END',
  ].join('\n');
  const ink = compileInk(source, 'test.ink').json!;
  await page.route(`**/cases/${COFFEE.id}.json`, async (route) => {
    const file = await (await route.fetch()).json();
    await route.fulfill({
      json: {
        ...file,
        ink,
        map: storyMap(ink, source),
        stages: [],
        calculators: {
          crcl: {
            formula: 'cockcroft-gault',
            title: 'Creatinine clearance (Cockcroft–Gault)',
            age: 78,
            sex: 'F',
            weight: 52,
            height: null,
            ideal: null,
            creatinine: 112,
            egfr: 48,
            use: 'actual',
            why: null,
          },
        },
      },
    });
  });
  await page.goto(PATHWAY);
  const calc = page.locator('.now').getByRole('form', { name: 'Creatinine clearance (Cockcroft–Gault)' });
  await expect(calc).toBeVisible();
  await expect(page.getByRole('button', { name: 'Choose a dose' })).toHaveCount(0); // the story waits
  await expectNoAxeViolations(page);
  const answer = calc.getByRole('textbox', { name: 'Your answer, worked out from the case' });
  // Sized for its result from the start: checking, or a problem, moves nothing below it.
  const height = async () => Math.round((await calc.boundingBox())!.height);
  const before = await height();
  await calc.getByRole('button', { name: 'Check my answer' }).click();
  await expect(calc.getByRole('status')).toHaveText('Enter your answer as a number.');
  expect(await height()).toBe(before);
  await answer.fill('48'); // the eGFR
  await calc.getByRole('button', { name: 'Check my answer' }).click();
  await expect(calc).toContainText('That is the eGFR (48), not the creatinine clearance.');
  await expect(calc).toContainText('With the case’s values: (140 − 78) × 52 × 1.04 ÷ 112 = 30 mL/min');
  await expect(answer).toBeDisabled();
  await expect(calc.locator('.calc__result:not(.calc__ghost)')).toBeFocused(); // the box it was typed in is off now
  expect(await height()).toBe(before);
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'Choose a dose' }).click();
  await expect(page.getByText('You made it 48 mL/min.')).toBeVisible();
});
