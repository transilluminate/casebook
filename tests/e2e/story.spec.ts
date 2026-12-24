/** The story as it is told: its tags, its text, the scenes already played, and playing again. */
import { expect } from '@playwright/test';
import { VINEGAR, expectNoAxeViolations, open, passage, prescribe, tapeNote, test } from './helpers.ts';
import { COFFEE } from '../cases.ts';

test('renders the demo’s tags: stage, time skip, speaker, aside, pearl and ending', async ({ page }) => {
  await open(page);
  await expect(page.locator('.stages')).toHaveText(/1 of 6.*History/);
  await expect(page.getByText('07:58')).toBeVisible();
  await expect(page.locator('.speaker', { hasText: 'A colleague' })).toBeVisible();

  await page.keyboard.press('2'); // the instructions
  const why = page.getByRole('button', { name: 'Why not just fix it?' });
  await expect(why).toHaveAttribute('aria-expanded', 'false');
  // Where it is in its row, beside any reference chip (opening may scroll the panel into view).
  const at = () =>
    why.evaluate((b) => {
      const me = b.getBoundingClientRect();
      const row = b.closest('.line__after')!.getBoundingClientRect();
      return { x: me.x - row.x, y: me.y - row.y };
    });
  // A reference chip beside it, as a line with # ref: and # why: has.
  await why.evaluate((b) => {
    const chip = Object.assign(document.createElement('a'), { className: 'ref-chip', textContent: 'A reference' });
    b.closest('.line__after')!.prepend(chip);
  });
  const shut = await at();
  expect(shut.x).toBeGreaterThan(0);
  await why.click();
  await expect(why).toHaveAttribute('aria-expanded', 'true');
  // It stays where it was; its panel opens below.
  expect(await at()).toEqual(shut);
  await expect(page.getByText('Equipment faults go to the people')).toBeVisible();
  await expectNoAxeViolations(page);

  await page.keyboard.press('1'); // log a job with Estates
  await tapeNote(page);
  await expect(page.locator('.pearl')).toContainText('The proper channel');
  await expect(page.getByRole('heading', { name: /Ending\s*:\s*Referred/ })).toBeVisible();
  await expect(page.locator('.stages')).toHaveText(/6 of 6.*Debrief/);
  await expect(page.getByText('You chose: Do as the instructions say and log a job with Estates (Referral)')).toBeAttached();
  await expectNoAxeViolations(page);
});

test('story text can be bold, even inside a word, or italic; anything else shows as typed', async ({ page }) => {
  await page.route(`**/cases/${COFFEE.id}.json`, async (route) => {
    const text = JSON.stringify(await (await route.fetch()).json());
    await route.fulfill({
      contentType: 'application/json',
      body: text.replace('It has said this since March.', 'It has said this since Mar**ch**, *loudly*. <b>No</b>.'),
    });
  });
  await open(page);
  const line = page.locator('.line').filter({ hasText: 'It has said this' });
  await expect(line).toContainText('since March, loudly. <b>No</b>.');
  await expect(line.locator('strong')).toHaveText('ch');
  await expect(line.locator('em')).toHaveText('loudly');
  await expect(line.locator('b')).toHaveCount(0);
});

test('lines written "\\- " in Ink show as one list, a ref chip below its own item', async ({ page }) => {
  await page.route(`**/cases/${COFFEE.id}.json`, async (route) => {
    const file = await (await route.fetch()).json();
    file.refs.manual = { title: 'The manual', url: 'https://example.org/manual' };
    // Two neighbouring lines, turned into list items as Ink gives them ("\- " comes out as "- "); the second cites a ref.
    const text = JSON.stringify(file)
      .replace('^The staff room.', '^- The staff room.')
      .replace('"^It has said this since March. ","#","^quip"', '"^- It has said this since **March**. ","#","^ref: manual"');
    await route.fulfill({ contentType: 'application/json', body: text });
  });
  await open(page);
  const list = page.locator('.now ul.line-list');
  await expect(list.locator('li')).toHaveCount(2);
  await expect(list.locator('li').nth(0)).toContainText('The staff room.');
  await expect(list.locator('li').nth(1).locator('strong')).toHaveText('March');
  // The chip sits under its item's text, not over the item above.
  const chip = list.locator('li').nth(1).locator('.ref-chip');
  await expect(chip).toHaveText('The manual (opens in a new tab)');
  const above = (await list.locator('li').nth(0).boundingBox())!;
  const text = (await list.locator('li').nth(1).locator('strong').boundingBox())!;
  const box = (await chip.boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(above.y + above.height);
  expect(box.y).toBeGreaterThanOrEqual(text.y + text.height - 1);
  await expectNoAxeViolations(page);
});

test('past steps roll up into a receipt; each unrolls to show its scene', async ({ page }) => {
  await open(page);
  await page.keyboard.press('1');
  await page.keyboard.press('1');
  const receipt = page.getByRole('list', { name: 'Your choices so far' });
  await expect(receipt.getByRole('listitem')).toHaveCount(2);
  await expect(page.getByText('The staff room. Your shift starts')).toBeHidden();

  const first = receipt.getByRole('button', { name: /You chose: Press the big button again/ });
  await first.click();
  await expect(first).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByText('The staff room. Your shift starts')).toBeVisible();

  await expectNoAxeViolations(page);
  await first.click();
  await expect(page.getByText('The staff room. Your shift starts')).toBeHidden();
});

test('a past scene unrolls downwards, under a line that stays put', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page);
  await page.keyboard.press('1'); // press the button
  await page.keyboard.press('2'); // read the instructions after all
  const first = page.getByRole('button', { name: /You chose: Press the big button again/ });
  await first.scrollIntoViewIfNeeded(); // as a click would, before measuring
  const before = (await first.boundingBox())!.y;
  await first.click();
  await expect(page.locator('#step-1')).toBeVisible();
  expect((await first.boundingBox())!.y).toBe(before);
  expect((await page.locator('#step-1').boundingBox())!.y).toBeGreaterThan(before);
});

test('in a short frame, a quiet marker says there is more below, and goes at the bottom', async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 420 });
  await open(page);
  await page.keyboard.press('2'); // the instructions: longer than the frame
  const pill = page.locator('.more__pill');
  await expect(pill).toBeVisible();
  const scroll = page.locator('.player__scroll');
  const top = await scroll.evaluate((el) => el.scrollTop);
  await pill.click();
  await expect.poll(() => scroll.evaluate((el) => el.scrollTop)).toBeGreaterThan(top);
  await scroll.evaluate((el) => el.scrollTo({ top: el.scrollHeight }));
  await expect(pill).toBeHidden();
  await expectNoAxeViolations(page);
});

test('playing again starts afresh: nothing opened stays in the notes, and every ending reached is remembered', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await open(page);
  const meds = page.getByRole('complementary', { name: 'Case notes' }).getByRole('region', { name: 'Medicines' });
  await page.keyboard.press('2'); // the instructions, with its care record
  await passage(page, 2)
    .getByRole('button', { name: /Medicines/ })
    .click();
  await expect(meds).toBeVisible();
  await prescribe(page, VINEGAR);
  await page.getByRole('button', { name: 'Play again' }).click();
  await page.keyboard.press('2');
  await expect(passage(page, 2)).toBeFocused();
  await expect(meds).toHaveCount(0);

  // What was finished before cases had numbers was saved by name: it still counts, under the number.
  await page.evaluate((id) => {
    const { [id]: endings } = JSON.parse(localStorage.getItem('casebook:done')!);
    localStorage.setItem('casebook:done', JSON.stringify({ 'coffee-machine': endings }));
  }, COFFEE.id);
  await page.reload(); // another day, another ending
  await page.getByRole('button', { name: /Log a job/ }).click();
  await tapeNote(page);
  const done = () => page.evaluate(() => JSON.parse(localStorage.getItem('casebook:done')!));
  await expect.poll(done).toEqual({ [COFFEE.id]: [expect.any(String), expect.any(String)] });
});

test('printing a case prints all of it, not the first screen of it', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 500 });
  await open(page);
  await page.getByRole('button', { name: /Press the big button/ }).click();
  await expect(passage(page, 2)).toBeVisible();
  const cut = () =>
    page.locator('.player__scroll').evaluate((el) => ({
      story: el.scrollHeight - el.clientHeight > 1,
      page: el.getBoundingClientRect().bottom + scrollY > document.documentElement.scrollHeight + 1,
    }));
  expect((await cut()).story).toBe(true);
  await page.emulateMedia({ media: 'print' });
  expect(await cut()).toEqual({ story: false, page: false });
  await expect(page.locator('.player__bar')).toBeHidden();
  await expect(page.locator('.more')).toBeHidden();
});
