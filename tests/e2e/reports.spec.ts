/** Reports: the slip that unrolls into a printout, and guessing before it does. */
import { expect } from '@playwright/test';
import { VINEGAR, expectNoAxeViolations, open, passage, prescribe, tapeNote, test } from './helpers.ts';

test('a report can ask for a guess first; the options stay put and say what they were, and the notes wait', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await open(page);
  await page.keyboard.press('2'); // the instructions, with the last service check
  const notes = page.getByRole('complementary', { name: 'Case notes' });
  const tab = passage(page, 2).getByRole('button', { name: /Last service check/ });
  await expect(tab).toHaveAttribute('aria-expanded', 'true'); // open on its question
  const guess = passage(page, 2).getByRole('group', { name: /has the limescale got better or worse/ });
  await expect(guess.getByRole('button')).toHaveText(['Worse', 'About the same', 'Better', 'Just show me']);
  await expect(passage(page, 2).getByText('Casebook General Hospital · Estates')).toHaveCount(0);
  await expect(notes.getByRole('button', { name: /Last service check/ })).toHaveCount(0);
  await expectNoAxeViolations(page);

  await guess.getByRole('button', { name: 'About the same' }).click();
  const outcome = passage(page, 2).locator('.predict--answered');
  await expect(outcome).toBeFocused();
  await expect(outcome).toContainText('You guessed About the same. The answer: Worse.');
  await expect(outcome.locator('.predict__option--guess')).toHaveText('About the sameyour guess');
  await expect(outcome.locator('.predict__option--answer')).toHaveText('Worseanswer');
  await expect(outcome).toContainText('nobody has descaled it since March');
  await expect(passage(page, 2).getByText('Casebook General Hospital · Estates')).toBeVisible();
  await expect(notes.getByRole('button', { name: /Last service check/ })).toBeVisible();
  await expectNoAxeViolations(page);

  // Playing again clears the guess; skipping still shows the answer.
  await page.keyboard.press('1'); // log a job with Estates
  await tapeNote(page);
  await page.getByRole('button', { name: 'Play again' }).click();
  await page.keyboard.press('2');
  await passage(page, 2).getByRole('button', { name: 'Just show me' }).click();
  await expect(passage(page, 2).locator('.predict--answered')).toContainText("You didn't guess. The answer: Worse.");
  await expect(passage(page, 2).locator('.predict__option--guess')).toHaveCount(0);
});

test('a report is a slip that unrolls into a printout, flags in words, and stays in the case notes', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await open(page);
  await page.keyboard.press('2'); // the instructions, with the last service check
  await passage(page, 2).getByRole('button', { name: 'Worse' }).click();
  const slip = passage(page, 2).getByRole('button', { name: /Last service check/ });
  await expect(slip).toHaveAttribute('aria-expanded', 'true');
  await expect(passage(page, 2).locator('.predict--answered')).toContainText('You guessed Worse: right.');
  await slip.click();
  await expect(slip).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByText('Casebook General Hospital · Estates')).toBeHidden();

  await slip.click();
  await expect(slip).toHaveAttribute('aria-expanded', 'true');
  const report = passage(page, 2).locator('.report');
  await expect(report.getByText('Casebook General Hospital · Estates')).toBeVisible();
  await expect(report.getByText('Coffee machine, staff room')).toBeVisible();
  await expect(report.getByRole('row', { name: /Hardness 310 high ppm <150 290 high/ })).toBeVisible();
  await expect(report.getByRole('row', { name: /Limescale 2.9 high mm <0.5 1.2 high/ })).toBeVisible();
  await expect(report.getByRole('row')).toHaveCount(4); // headings, a section and two results: only what the question needs
  await expectNoAxeViolations(page);

  // Microbiology on the vinegar ending: sensitivities say their letter's meaning.
  await prescribe(page, VINEGAR);
  await passage(page, 4)
    .getByRole('button', { name: /Drip tray swab/ })
    .click();
  await expect(passage(page, 4).getByRole('row', { name: /A firm hand resistant/ })).toBeVisible();

  const notes = page.getByRole('complementary', { name: 'Case notes' });
  await notes.getByRole('button', { name: /Last service check/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Last service check' });
  await expect(dialog.getByRole('row', { name: /Limescale 2.9 high/ })).toBeVisible();
  await expectNoAxeViolations(page);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(notes.getByRole('button', { name: /Last service check/ })).toBeFocused();
});
