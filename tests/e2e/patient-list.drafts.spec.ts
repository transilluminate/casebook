/**
 * Patient lists, played in a browser: the list with who wrote it and when, who to see first, and the note at the end
 * on what was out of date. On the drafts server, since only a proof-of-concept case (content/cases/poc/) uses one.
 */
import { expect, test } from '@playwright/test';
import { expectNoAxeViolations } from './helpers.ts';

test('a handover list, who to see first, and what it had out of date named at the end', async ({ page }) => {
  await page.goto('v1/drafts/all-cases/?case=handover-list');
  await expect(page.getByText('Written by Night FY1 at 07:40')).toBeVisible();
  await expect(page.getByRole('row', { name: /Bay 1, bed 4/ })).toContainText('No anticoagulants');
  // Nothing on the list says what is out of date.
  await expect(page.locator('.order-note')).toHaveCount(0);
  await expectNoAxeViolations(page);

  // One patient: choosing another moves the choice.
  await page.getByLabel('Bay 2, bed 1: Tom Ellis, 64').check();
  await page.getByLabel('Bay 3, bed 6: Margaret Shaw, 79').check();
  await expect(page.getByLabel('Bay 2, bed 1: Tom Ellis, 64')).not.toBeChecked();
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(
    page.getByText('A reasonable choice, but an expert would see Bay 1, bed 4: Dorothy Hale, 81 first.'),
  ).toBeVisible();
  // The order is shuffled per attempt, so each mark is found once.
  for (const mark of ['See first', 'Reasonable', 'Can wait'])
    await expect(page.locator('.pick__mark', { hasText: mark })).toHaveCount(1);
  await expectNoAxeViolations(page);

  await page.getByRole('button', { name: 'Go and see Dorothy Hale' }).click();
  await page.getByRole('button', { name: 'Neuro obs every hour, and review after the ward round' }).click();
  const note = page.getByRole('complementary', { name: 'Out of date on the list' });
  await expect(note).toContainText('The handover said medicines for Dorothy Hale: “No anticoagulants” (Night FY1, 07:40).');
  await expectNoAxeViolations(page);
});
