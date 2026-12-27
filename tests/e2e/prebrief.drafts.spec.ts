/** Before an intense case (`prebrief:`): said first, in place of the story, and what it promises is true. */
import { expect } from '@playwright/test';
import { theCase } from '../cases.ts';
import { expectNoAxeViolations, passage, test } from './helpers.ts';

const at = () => `v1/drafts/all-cases/?case=${theCase('six-minutes-out').id}`;

for (const width of [1280, 320]) {
  test(`an intense case says what is in it before it starts, at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(at());
    const brief = page.getByRole('region', { name: 'Before you start' });
    await expect(brief).toContainText('Can it end badly?');
    await expect(brief).toContainText('nothing gets worse while you do');
    await expectNoAxeViolations(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    // None of the story yet: not the call, the monitor, or its notes and map; and no key starts it.
    await page.keyboard.press('1');
    await page.keyboard.press('m');
    await expect(passage(page, 1)).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Bedside monitor' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^(Notes|Map)/ })).toHaveCount(0);
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await brief.getByRole('button', { name: 'I’m ready' }).click();
    await expect(brief).toHaveCount(0);
    await expect(passage(page, 1)).toBeFocused();
    await expect(page.getByRole('region', { name: 'Ambulance pre-alert' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Bedside monitor' })).toBeVisible();
  });
}

test('Start again, in Settings, goes back to the first scene part-way through', async ({ page }) => {
  await page.goto(`${at()}&move=pick:1&move=1`);
  // A link into the middle goes straight there.
  await expect(passage(page, 2)).toBeVisible();
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Start again' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(passage(page, 1)).toBeFocused();
  await expect(passage(page, 2)).toHaveCount(0);
  await expect(page.getByRole('form', { name: 'Get ready' }).getByRole('button', { name: 'Done' })).toBeVisible();
  // There is nothing to start again from the first scene.
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Start again' })).toHaveCount(0);
});

test('a gentler case that can end badly says so under its title, with no page to get past', async ({ page }) => {
  const said = page.getByText('This can end badly for a patient.');
  await page.goto(`v1/drafts/all-cases/?case=${theCase('a-fall-on-warfarin').id}`);
  await expect(said).toBeVisible();
  await expect(passage(page, 1)).toBeVisible();
  await expect(page.getByRole('region', { name: 'Before you start' })).toHaveCount(0);
  // Said once: the page before an intense case says it already.
  await page.goto(`${at()}&move=pick:1&move=1`);
  await expect(passage(page, 2)).toBeVisible();
  await expect(said).toHaveCount(0);
});
