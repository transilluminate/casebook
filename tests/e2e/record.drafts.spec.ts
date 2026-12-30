/** The scribe's record (`# scribe`, and the case notes' Results) and its playback (`# playback`), on the showcase's coffee machine. */
import { expect } from '@playwright/test';
import { expectNoAxeViolations, test } from './helpers.ts';
import { theCase } from '../cases.ts';

const at = (moves: number) => `v1/drafts/all-cases/?case=${theCase('show-record').id}${'&move=1'.repeat(moves)}`;

test('the record fills in as the story goes, in the story and in the case notes', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(at(0));
  // One time is no trend.
  await expect(page.getByText('up from')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Over time' })).toHaveCount(0);
  await page.goto(at(2));
  await page.getByRole('button', { name: 'The record so far' }).click();
  const sheet = page.getByRole('table', { name: 'The record, by time' });
  await expect(sheet.getByRole('row')).toHaveText([
    'TimePressure barWater °CWhat you did',
    '14:001.191Pour one, and check again',
    '14:101.491Wipe it down, and check again',
    '14:201.892',
  ]);
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'Over time' }).click();
  const dialog = page.getByRole('dialog', { name: 'Results over time' });
  await expect(dialog.getByRole('row')).toHaveCount(4);
  await expectNoAxeViolations(page);
});

for (const width of [1280, 360]) {
  test(`the playback says what the monitor showed and what had just been done, and never changes size, ${width} wide`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(at(4));
    const playback = page.getByRole('figure', { name: 'Playback' });
    const slider = playback.getByRole('slider', { name: 'Time' });
    await expect(slider).toHaveAttribute('aria-valuetext', /^14:00\. Heart rate 88, .*14:00: Pour one/);
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const height = (await playback.boundingBox())!.height;
    await slider.fill('861');
    await expect(slider).toHaveAttribute('aria-valuetext', /^14:21\. Heart rate 112, .*14:20: Open the steam valve/);
    await slider.press('End');
    await expect(slider).toHaveAttribute('aria-valuetext', /Heart rate 86, /);
    expect((await playback.boundingBox())!.height).toBeCloseTo(height, 1);
    await playback.getByText('The same, as a table').click();
    await expect(playback.getByRole('row')).toHaveCount(5);
    // What was said took no time: the playback has it, and the scribe’s sheet doesn’t.
    const said = '“It was the trend, not the number.”';
    await expect(playback.getByRole('row').last()).toContainText(said);
    await expect(page.getByRole('table', { name: 'The record, by time' }).filter({ hasText: said })).toHaveCount(1);
    await expectNoAxeViolations(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}
