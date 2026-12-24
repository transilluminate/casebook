/** The prescription pad: finding the medicine, writing it up, signing it, and the debrief beside an expert’s plan. */
import { expect } from '@playwright/test';
import { VINEGAR, expectNoAxeViolations, open, passage, prescribe, tapeNote, test } from './helpers.ts';
import { COFFEE } from '../cases.ts';

test('the prescription pad: its own scene, every option in view, signed then issued to take the matching branch', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await open(page, '?rewind=anytime');
  await page.keyboard.press('2'); // the instructions
  await expect(page.locator('.stages')).toHaveText(/2 of 6.*Decision/);
  await expect(passage(page, 2).locator('form.rx')).toHaveCount(0); // deciding comes first
  await page.keyboard.press('2'); // write it up yourself
  await expect(page.locator('.stages')).toHaveText(/3 of 6.*Prescribing/);
  const pad = passage(page, 3).getByRole('form', { name: 'Prescription: Descaling' });
  await expect(pad).toContainText('Coffee machine, staff room');
  // Allergies are for checking in the case notes, as in most e-prescribing systems.
  await expect(pad).not.toContainText('Allergies');
  await expect(pad.getByRole('group', { name: 'Dose' })).toContainText('Choose a medicine first');
  // The pad's outcomes are never buttons, and nothing else is offered beside it.
  await expect(passage(page, 3).getByRole('navigation', { name: 'Your choices' })).toHaveCount(0);
  // Its tab folds it away and back.
  const tab = passage(page, 3).getByRole('button', { name: 'Prescription: Descaling' });
  await tab.click();
  await expect(tab).toHaveAttribute('aria-expanded', 'false');
  await expect(pad).toBeHidden();
  await tab.click();
  await expect(pad).toBeVisible();

  await pad.getByRole('button', { name: 'Sign the prescription' }).click();
  await expect(pad.getByRole('status')).toHaveText('Choose the medicine, dose, how often first.');
  await pad.getByRole('radio', { name: 'Descaler tablets', exact: true }).click();
  await expect(pad.getByRole('group', { name: 'Dose' }).getByRole('radio')).toHaveCount(2);
  await pad.getByRole('radio', { name: '4 tablets', exact: true }).click();
  await pad.getByRole('radio', { name: 'White vinegar', exact: true }).click(); // a different medicine clears a dose that no longer fits
  await expect(pad.getByRole('group', { name: 'Dose' }).getByRole('radio', { checked: true })).toHaveCount(0);
  await expectNoAxeViolations(page);

  // Signed, it locks and waits: a moment to look it over, or tear it up.
  await pad.getByRole('radio', { name: 'Descaler tablets', exact: true }).click();
  await pad.getByRole('radio', { name: '4 tablets', exact: true }).click();
  await pad.getByRole('radio', { name: 'once', exact: true }).click();
  await pad.getByRole('button', { name: 'Sign the prescription' }).click();
  const issue = pad.getByRole('button', { name: 'Issue it' });
  await expect(issue).toBeFocused();
  await expect(pad.getByRole('radio', { name: '1 tablet', exact: true })).toBeDisabled();
  await expect(passage(page, 4)).toHaveCount(0);
  await expectNoAxeViolations(page);
  await pad.getByRole('button', { name: 'Tear it up' }).click();
  await expect(pad.getByRole('button', { name: 'Sign the prescription' })).toBeFocused();
  await pad.getByRole('radio', { name: '1 tablet', exact: true }).click();
  await pad.getByRole('button', { name: 'Sign the prescription' }).click();
  await expect(issue).toBeFocused();
  await page.keyboard.press('Enter'); // issue it

  await expect(passage(page, 4)).toContainText('Right product, right dose');
  await expect(page.getByText('You chose: Prescribed Descaler tablets 1 tablet once')).toBeAttached();
  const meds = page.getByRole('complementary', { name: 'Case notes' }).getByRole('region', { name: 'Medicines' });
  await expect(meds.getByRole('listitem').first()).toHaveText(
    /Descaler tablets\s*Changed.*1 tablet once\s*was 1 tablet every month/,
  );

  // In the story so far, the issued pad stays as written.
  await page.getByRole('button', { name: /You chose: Prescribed Descaler tablets/ }).click();
  const signed = page.locator('#step-3').getByRole('form', { name: 'Prescription: Descaling' });
  await expect(signed).toContainText('Signed and issued');
  await expect(signed.getByRole('radio', { checked: true })).toHaveCount(3);
  await expectNoAxeViolations(page);

  // Rewinding unsigns it, and takes it off the chart.
  await page.getByRole('button', { name: /Choose again from here, instead of: Prescribed/ }).click();
  await expect(passage(page, 3).getByRole('button', { name: 'Sign the prescription' })).toBeVisible();
  await expect(meds).toHaveCount(0); // the record was never opened, so only changes showed
});

test('searching for the medicine: matches as you type, and no path for one the case does not cover', async ({ page }) => {
  // The demo's pad, made searchable, with a stand-in list of medicines: no real case needs to be published for this.
  await page.route(`**/cases/${COFFEE.id}.json`, async (route) => {
    const file = await (await route.fetch()).json();
    file.prescriptions.descale.searchable = true;
    file.prescriptions.descale.equivalents = { 'White vinegar capsules': 'White vinegar' };
    file.formulary = 'formulary/test.json';
    await route.fulfill({ json: file });
  });
  await page.route('**/formulary/test.json', (route) =>
    route.fulfill({
      json: ['Bleach', 'Descaler tablets', 'Washing-up liquid', 'White vinegar', 'White vinegar capsules', 'White spirit'],
    }),
  );
  await open(page, '?tier=core'); // core searches by default
  await page.keyboard.press('2');
  await page
    .locator('.now')
    .getByRole('button', { name: /Write it up yourself/ })
    .click();
  const pad = page.locator('.now form.rx');
  const box = pad.getByRole('combobox', { name: 'Medicine' });
  await expect(pad.getByRole('radio', { name: 'White vinegar' })).toHaveCount(0); // no list to pick from
  await expect(pad.getByRole('group', { name: 'Dose' })).toHaveAttribute('disabled'); // waits for a medicine the case knows
  // dm+d is credited on the Sources and licences page, linked from every page's footer, out of the pad's way.
  await expect(pad).not.toContainText('Dictionary of Medicines');
  await expect(page.locator('.site-footer').getByRole('link', { name: 'Sources and licences' })).toBeVisible();

  await box.fill('white');
  const matches = pad.getByRole('listbox', { name: 'Matching medicines' });
  await expect(matches.getByRole('option')).toHaveText(['White spirit', 'White vinegar', 'White vinegar capsules']);
  await expectNoAxeViolations(page);
  await box.press('ArrowDown');
  await expect(box).toHaveAttribute('aria-activedescendant', /-1$/);
  await box.press('Enter');
  await expect(box).toHaveValue('White vinegar');
  await expect(matches).toBeHidden();
  await pad.getByRole('radio', { name: 'one bottle', exact: true }).click();

  await box.fill('bleach');
  await matches.getByRole('option', { name: 'Bleach' }).click();
  await expect(pad.locator('.rx__off-piste')).toHaveText(
    'No path for Bleach in this case. It may be right or wrong: talk it over with your tutor. Choose another to carry on (hint: this case has a path for White vinegar, Descaler tablets or Washing-up liquid).',
  );
  await expect(pad.getByRole('group', { name: 'Dose' })).toHaveAttribute('disabled');
  await expect(pad.getByRole('group', { name: 'Dose' })).toContainText('Choose a medicine first');
  await expectNoAxeViolations(page);

  // Another form of a medicine on the pad, equivalent to it, is on the pad too.
  await box.fill('vinegar caps');
  await box.press('Enter');
  await expect(box).toHaveValue('White vinegar capsules');
  await expect(pad.locator('.rx__off-piste')).toHaveCount(0);
  await expect(pad.getByRole('group', { name: 'Dose' })).not.toHaveAttribute('disabled');
  await expect(pad.getByRole('radio', { name: 'one bottle', exact: true })).toBeVisible();

  await box.fill('vinegar');
  await box.press('Enter');
  await pad.getByRole('radio', { name: 'one bottle', exact: true }).click();
  await pad.getByRole('radio', { name: 'once', exact: true }).click();
  await pad.getByRole('button', { name: 'Sign the prescription' }).click();
  await pad.getByRole('button', { name: 'Issue it' }).click();
  await expect(page.locator('.now')).toContainText(/vinegar/i);
});

test('at foundation, or with medicines=list, the pad keeps its own list', async ({ page }) => {
  await page.route(`**/cases/${COFFEE.id}.json`, async (route) => {
    const file = await (await route.fetch()).json();
    file.prescriptions.descale.searchable = true;
    file.formulary = 'formulary/test.json';
    await route.fulfill({ json: file });
  });
  await open(page, '?tier=core&medicines=list');
  await page.keyboard.press('2');
  await page
    .locator('.now')
    .getByRole('button', { name: /Write it up yourself/ })
    .click();
  await expect(page.locator('.now form.rx').getByRole('radio', { name: 'White vinegar' })).toBeVisible();
  await expect(page.locator('.now form.rx').getByRole('combobox')).toHaveCount(0);
  await expect(page.locator('.site-footer')).not.toContainText('dm+d'); // nothing searched, nothing to credit
});

test('signing writes a quick signature, which stays on the issued pad', async ({ page }) => {
  await open(page);
  await page.keyboard.press('2');
  await page.keyboard.press('2'); // write it up yourself
  const pad = page.locator('.now form.rx');
  for (const p of ['Descaler tablets', '1 tablet', 'once']) await pad.getByRole('radio', { name: p, exact: true }).click();
  const sign = pad.getByRole('button', { name: 'Sign the prescription' });
  await expect(pad.getByRole('button', { name: 'Issue it' })).toBeDisabled(); // there, waiting for the signature
  const at = await sign.boundingBox();
  await sign.click();
  await expect(pad.locator('.signature--drawing')).toBeVisible();
  await expect(sign).toBeDisabled();
  expect(await sign.boundingBox()).toEqual(at); // one row, in order: nothing moves
  await pad.getByRole('button', { name: 'Issue it' }).click();
  await expect(passage(page, 4)).toContainText('Right product, right dose');
  await page.getByRole('button', { name: /You chose: Prescribed Descaler tablets/ }).click();
  await expect(page.locator('#step-3 .signature')).toBeVisible();
  await expect(page.locator('#step-3 .signature--drawing')).toHaveCount(0);
});

test('with motion reduced, the signature is simply there', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  await page.keyboard.press('2');
  await page.keyboard.press('2'); // write it up yourself
  const pad = page.locator('.now form.rx');
  for (const p of ['Descaler tablets', '1 tablet', 'once']) await pad.getByRole('radio', { name: p, exact: true }).click();
  await pad.getByRole('button', { name: 'Sign the prescription' }).click();
  await expect(pad.locator('.signature')).toBeVisible();
  await expect(page.locator('.signature--drawing')).toHaveCount(0);
});

test('the debrief lines up what the learner did with each medicine against an expert, and says why', async ({ page }) => {
  await open(page);
  await page.keyboard.press('2');
  await prescribe(page, VINEGAR); // descale it with the vinegar
  const compare = page.locator('.now').getByRole('region', { name: 'Your medicines beside an expert’s' });
  await expect(compare.getByText('The same as an expert for 4 of 6.')).toBeVisible();
  const vinegar = compare.getByRole('rowgroup').filter({ hasText: 'White vinegar' });
  await expect(vinegar.getByRole('rowheader')).toHaveText('White vinegarDifferent');
  // Read across: the column headings name each cell.
  await expect(vinegar.getByRole('cell').nth(0)).toHaveText('Started, one bottle once');
  await expect(vinegar.getByRole('cell').nth(1)).toHaveText('Not started');
  await expect(vinegar.getByRole('cell').nth(2)).toHaveText('It is on the allergy list.');
  await expect(compare).toContainText('You and an expert both left these alone: Water filter and Milk system cleaner.');
  await expectNoAxeViolations(page);

  await page.keyboard.press('r'); // back to the pad
  await page.keyboard.press('r'); // back to the decision
  await page.keyboard.press('1'); // Estates, as the instructions say
  await tapeNote(page);
  await expect(page.locator('.now').getByText('The same as an expert for 6 of 6.')).toBeVisible();
});
