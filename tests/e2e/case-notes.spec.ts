/** The case notes beside the story, or in a drawer on a narrow screen. */
import { expect } from '@playwright/test';
import { VINEGAR, expectNoAxeViolations, open, passage, prescribe, test } from './helpers.ts';
import { COFFEE } from '../cases.ts';

test('a case notes section folds away, and its heading shows a dot when something in it changes', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page);
  const notes = page.getByRole('complementary', { name: 'Case notes' });
  await page.keyboard.press('2');
  await passage(page, 2).getByRole('button', { name: 'Worse' }).click();
  const results = notes.getByRole('button', { name: 'Results', exact: true });
  const row = notes.getByRole('row', { name: /Limescale 2.9 mm/ });
  await expect(row).toBeVisible();
  const before = await results.boundingBox();
  await results.click();
  await expect(results).toHaveAttribute('aria-expanded', 'false');
  await expect(row).toBeHidden();
  expect(await results.boundingBox()).toEqual(before); // the heading stays put
  await expectNoAxeViolations(page);

  await prescribe(page, VINEGAR); // the limescale reading changes while Results is folded
  const updated = notes.getByRole('button', { name: /^Results\b.*updated/ });
  await expect(updated).toBeVisible();
  await updated.click();
  await expect(notes.getByRole('button', { name: 'Results', exact: true })).toHaveAttribute('aria-expanded', 'true');
  await expect(notes.getByRole('row', { name: /Limescale 0.4 mm/ })).toBeVisible();
});

test('on a narrow screen the case notes are a drawer, and a dot says when readings change', async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 600 });
  await open(page);
  await expect(page.getByRole('complementary', { name: 'Case notes' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Notes' }).click();
  const notes = page.getByRole('dialog', { name: 'Case notes' });
  await expect(notes.getByRole('row', { name: /Display DESCALE/ })).toBeVisible();
  await expectNoAxeViolations(page);
  await page.keyboard.press('Escape');

  await page.keyboard.press('1'); // the water warms up
  await expect(page.getByRole('button', { name: /Notes\s*,\s*updated/ })).toBeVisible();
  await page.getByRole('button', { name: /Notes/ }).click();
  await expect(notes.getByRole('row', { name: /Water 71 °C.*updated.*up from 62 °C/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Notes', exact: true })).toBeVisible(); // seen: the dot has gone

  // Take that step back, and the same reading is news again when it returns.
  await open(page, '?rewind=anytime');
  await page.keyboard.press('1');
  await page.getByRole('button', { name: /Notes/ }).click();
  await expect(notes).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.dialog__body *')).toHaveCount(0); // keys are the story's again
  await page.keyboard.press('r');
  await expect(passage(page, 2)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Notes', exact: true })).toBeVisible();
  await page.keyboard.press('1');
  await expect(page.getByRole('button', { name: /Notes\s*,\s*updated/ })).toBeVisible();
});

test('on a wide screen the case notes sit beside the story, show trends, and can be closed', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page);
  const notes = page.getByRole('complementary', { name: 'Case notes' });
  await expect(notes).toBeVisible();
  await page.keyboard.press('2');
  // Results reach the notes only once the learner looks: here, by answering the service check's question.
  await expect(notes.getByRole('region', { name: 'Results' })).toHaveCount(0);
  await passage(page, 2).getByRole('button', { name: 'Worse' }).click();
  await expect(notes.getByRole('row', { name: /Limescale 2.9 mm.*up from 1.2 mm/ })).toBeVisible();
  await prescribe(page, VINEGAR); // descale it with the vinegar
  await expect(notes.getByRole('row', { name: /Limescale 0.4 mm.*updated.*down from 2.9 mm/ })).toBeVisible();

  await notes.getByRole('button', { name: 'Close case notes' }).click();
  await expect(notes).toHaveCount(0);
  const toggle = page.getByRole('button', { name: 'Notes' });
  await expect(toggle).toBeFocused();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await page.reload();
  await expect(page.getByRole('button', { name: /Press the big button/ })).toBeVisible();
  await expect(notes).toHaveCount(0); // remembered
  await page.getByRole('button', { name: 'Notes' }).click();
  await expect(notes).toBeVisible();
});

test('the GP record reaches the case notes once opened; they keep the drug chart as the story changes it', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await open(page);
  const notes = page.getByRole('complementary', { name: 'Case notes' });
  const meds = notes.getByRole('region', { name: 'Medicines' });
  await page.keyboard.press('2'); // the instructions, with its care record
  await expect(meds).toHaveCount(0); // not looked at yet
  const slip = passage(page, 2).getByRole('button', { name: /Medicines/ });
  await slip.click();
  await expect(meds.getByText('Allergies Vinegar (perished its seals in 2023)')).toBeVisible();
  await expect(meds.getByRole('listitem')).toHaveText([/^Descaler tablets/, /^Water filter/, /^Milk system cleaner/]);
  const record = passage(page, 2).locator('.report');
  await expect(record.getByText('Casebook Health Centre · GP record')).toBeVisible();
  await expect(
    record.getByRole('row', { name: /Descaler tablets Last given in March 1 tablet every month Limescale/ }),
  ).toBeVisible();
  await expectNoAxeViolations(page);

  await prescribe(page, VINEGAR); // descale it with the vinegar
  await expect(meds.getByRole('listitem').last()).toHaveText(/White vinegar\s*New\s*\(just now\)\s*one bottle once/);
  await page.keyboard.press('r'); // rewinding takes it off the chart
  await expect(meds.getByRole('listitem')).toHaveCount(3);
});

test('the case notes’ references start folded: long, and in places they give the answer away', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.route(`**/cases/${COFFEE.id}.json`, async (route) => {
    const file = await (await route.fetch()).json();
    await route.fulfill({
      json: { ...file, caseRefs: ['manual'], refs: { manual: { title: 'The machine’s manual', url: 'https://example.org/' } } },
    });
  });
  await open(page);
  const notes = page.getByRole('complementary', { name: 'Case notes' });
  const refs = notes.getByRole('button', { name: 'References' });
  await expect(refs).toHaveAttribute('aria-expanded', 'false');
  await expect(notes.getByRole('link', { name: /manual/ })).toBeHidden();
  await refs.click();
  await expect(notes.getByRole('link', { name: /manual/ })).toBeVisible();
});
