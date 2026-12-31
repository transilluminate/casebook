/**
 * `# patients:`, `# stand:`, `# gather:`, `# commit:`, `# trail:` and `# reasoning:`: a patient drawn at random, worked up
 * without anything moving, then looked back on. On the drafts server, since only a draft uses them.
 */
import { expect, type Page } from '@playwright/test';
import { arrived, expectNoAxeViolations, test } from './helpers.ts';
import { theCase } from '../cases.ts';

const CASE = `v1/drafts/all-cases/?case=${theCase('chest-pain-this-morning').id}`;
const stand = (page: Page) => page.locator('.now .stand');
const likely = (page: Page) => stand(page).getByRole('combobox', { name: /most likely/i });
const certain = (page: Page) => page.locator('.now').getByRole('checkbox', { name: 'I’m certain' });
const go = (page: Page, text: string) => page.locator('.choice', { hasText: text }).click();

/** Triage first, then the patient. */
async function toHer(page: Page) {
  await go(page, 'Look at her triage notes');
  await go(page, 'Go and see her');
}
/** What they think, while they ask. */
const idea = (page: Page, what: string) =>
  page.locator('.gather').getByRole('combobox', { name: 'Most likely, for now' }).selectOption({ label: what });
/** To the bench: one question, an idea, then out to think. */
async function toTests(page: Page, version: string) {
  await page.goto(`${CASE}&version=${version}`);
  await toHer(page);
  await page.locator('.gather__ask').first().click();
  await idea(page, 'Heart attack or unstable angina');
  await page.getByRole('button', { name: 'That’s enough to go on' }).click();
  await go(page, 'Step outside');
}
/** What matters most: until they say, there is no way on. */
const pick = (page: Page, name: string | RegExp) => stand(page).getByRole('checkbox', { name }).check();
/** Where they stand, as it opens: what they last thought, with each of the four possible. */
async function commit(page: Page) {
  await go(page, 'Say where you stand');
  await pick(page, 'Her first ECG');
  await go(page, 'Tell the consultant');
}

test('a patient is drawn at random, and another can be until the story moves on', async ({ page }) => {
  await page.goto(CASE);
  // Never which: a number, or who has been met, would give the diagnosis away.
  await expect(page.locator('.draw')).toContainText('picked at random');
  await expect(page.locator('.draw')).not.toContainText(/\d|one|five/);
  // That comes first, then the story, the same for all of them.
  expect(await page.locator('.now > *').first().getAttribute('class')).toBe('draw');
  // The scene itself stays: only the patient changes, and the button keeps its focus.
  await page.locator('.now').evaluate((el) => el.setAttribute('data-same', ''));
  const box = () => page.locator('.choice').boundingBox();
  // The scene slides in as it opens: measured once it has stopped.
  await page.locator('.now').evaluate((el) => Promise.all(el.getAnimations().map((x) => x.finished)));
  const before = await box();
  for (let i = 0; i < 4; i++) {
    await page.getByRole('button', { name: 'Randomise' }).click();
    await expect(page.locator('.draw')).toContainText('A new patient');
    await expect(page.locator('.now[data-same]')).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Randomise' })).toBeFocused();
    expect(await box()).toEqual(before);
  }
  await expectNoAxeViolations(page);
  await toHer(page);
  await expect(page.locator('.gather')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Randomise' })).toHaveCount(0);
});

for (const [name, viewport] of [
  ['a laptop', { width: 1280, height: 900 }],
  ['a phone', { width: 390, height: 844 }],
] as const) {
  test(`worked up on ${name}: ask, test, commit, look back, and nothing jumps`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto(`${CASE}&version=four`);
    // Named in the address, so nothing is drawn.
    await expect(page.getByRole('button', { name: 'Randomise' })).toHaveCount(0);
    // Triage first: her observations and an ECG, whose marks would say too much, so they wait.
    await go(page, 'Look at her triage notes');
    await expect(page.locator('.now')).toContainText('Pulse 98');
    await expect(page.locator('.now')).toContainText('A 12-lead ECG');
    await expect(page.locator('.now')).not.toContainText('Findings');
    await go(page, 'Go and see her');

    const gather = page.locator('.gather');
    const layout = () =>
      gather.evaluate((el) => [
        (el as HTMLElement).offsetHeight,
        ...[...el.querySelectorAll<HTMLElement>('.gather__row')].map((b) => b.offsetTop),
      ]);
    // The story's own font may come a moment after its stand-in, which wraps it differently: not a jump of the list's.
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const before = await layout();
    await expect(page.locator('.now')).toContainText('pale and clammy');
    await expect(gather).not.toContainText('pulse');
    const row = (name: string) => gather.locator('.gather__row', { hasText: name });
    await row('both arms').getByRole('button').click();
    await expect(row('both arms').locator('.gather__said')).toContainText('132/80 on the left');
    expect(await layout()).toEqual(before);
    // Saying what they think, and going on, are in view wherever they are in the list. Not sure is an answer.
    const bar = gather.locator('.gather__bar');
    await row('Where is the pain').scrollIntoViewIfNeeded();
    await expect(bar).toBeInViewport({ ratio: 0.95 });
    await expect(gather.getByRole('combobox')).toHaveValue('unexplained-chest-pain');
    await expect(certain(page)).toBeDisabled();
    await idea(page, 'Torn aorta (aortic dissection)');
    await certain(page).check();
    expect(await layout()).toEqual(before);
    // The rest of the eight, then no more. Each answer stays beside its question.
    const unasked = gather.locator('.gather__ask:enabled:not([aria-disabled])');
    while (await unasked.count()) {
      await unasked.first().click();
      expect(await layout()).toEqual(before);
    }
    await expect(gather.locator('.gather__said')).toHaveCount(8);
    await expect(bar).toContainText('0 of 8 left');
    await expectNoAxeViolations(page);
    await gather.getByRole('button', { name: 'That’s enough to go on' }).click();
    await expect(gather.locator('.gather__done')).toBeFocused();
    await go(page, 'Step outside');

    // Each test asks again: it opens on what they last thought, so going on takes no press.
    await go(page, 'Ask for a D-dimer');
    await expect(likely(page)).toHaveValue('aortic-dissection');
    await expect(certain(page)).toBeChecked();
    expect(await page.locator('.choice').count()).toBeGreaterThan(1);
    const sheet = () => stand(page).evaluate((el) => (el as HTMLElement).offsetHeight);
    const short = await sheet();
    await certain(page).uncheck();
    expect(await sheet()).toBe(short);
    await expectNoAxeViolations(page);
    await go(page, 'Say where you stand');
    // Each of the four is possible until they say otherwise, and what they think it is stays so. Nothing moves.
    const mark = (name: string) => stand(page).locator('.marks__row', { hasText: name });
    // A name and its two marks sit side by side on a wide screen.
    if (viewport.width > 600) expect((await mark('Torn aorta').boundingBox())!.height).toBeLessThan(70);
    await expect(stand(page).getByRole('radio', { name: 'Possibly', checked: true })).toHaveCount(4);
    await expect(mark('Torn aorta').getByRole('radio', { name: 'Unlikely enough' })).toBeDisabled();
    const long = await sheet();
    await likely(page).selectOption({ label: 'Heart attack or unstable angina' });
    await expect(mark('Heart attack').getByRole('radio', { name: 'Unlikely enough' })).toBeDisabled();
    // Certain of one thing with another possible: allowed, and the consultant asks about it.
    await certain(page).check();
    for (const name of ['Clot', 'Collapsed lung']) await mark(name).getByRole('radio', { name: 'Unlikely enough' }).click();
    // Then what matters most, up to three of all they know: the way on comes with the first, and nothing above it moves.
    await expect(page.locator('.choice')).toHaveCount(0);
    for (const name of ['Pressure differs between the arms', 'Pulse 100 or under', 'Her first ECG']) await pick(page, name);
    await expect(page.locator('.choice')).toHaveCount(1);
    await expect(stand(page).getByRole('checkbox', { name: 'No fever' })).toBeDisabled();
    expect(await sheet()).toBe(long);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expectNoAxeViolations(page);
    await go(page, 'Tell the consultant');
    await expect(page.locator('.now')).toContainText('you’ve told me it could still be a tear');
    await go(page, 'ring the heart centre');
    await expect(page.locator('.now')).toContainText('That was a near miss');
    await go(page, 'See how your thinking went');

    const trail = page.locator('.trail');
    await expect(trail.locator('.trail__step', { hasText: 'Your first idea' })).toContainText('Blood pressure in both arms');
    await expect(trail).toContainText('Also possible: torn aorta (aortic dissection)');
    await expect(trail).toContainText('What mattered most: Pressure differs between the arms; pulse 100 or under; her first ECG');
    // Everything there was to find, asked or not: what it was first, then the one to exclude, then the rest. How hard
    // each answer pushes is folded away under each.
    const lanes = page.locator('.lanes');
    await expect(lanes.locator('.lanes__model').first()).toContainText('To exclude: heart attack or unstable angina');
    await expect(lanes.locator('.steps__row').nth(1)).toContainText('Pressure differs between the arms');
    await expect(lanes.locator('.lane .lane__title')).toHaveText([/^Torn aorta/, /^Heart attack/, /^Clot/, /^Collapsed lung/]);
    const tear = lanes.locator('.lane').first();
    await expect(tear).toContainText('You said: possibly');
    await expect(tear.locator('.lane__row').first()).toBeHidden();
    await tear.getByRole('button', { name: 'What each answer is worth' }).click();
    await expect(tear.locator('.lane__row', { hasText: 'Pressure differs' })).toContainText('mattered most to you');
    await expect(tear.locator('.lane__row', { hasText: 'A new murmur' })).toContainText('not asked');
    await tear.getByRole('button', { name: /The numbers/ }).click();
    await expect(lanes).toContainText('2.19 (95% CI 1.31 to 3.65)');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expectNoAxeViolations(page);
  });
}

test('marks on a film wait for the end of the story, then show; a film with none is not shown again', async ({ page }) => {
  for (const [version, again] of [
    ['four', 0],
    ['five', 1],
  ] as const) {
    await toTests(page, version);
    await go(page, 'chest X-ray');
    await expect(page.locator('.now')).not.toContainText('Findings');
    await commit(page);
    // Looked at again, in the steps above: still nothing given away.
    await page.locator('.receipt__toggle', { hasText: 'Say where you stand' }).click();
    await expect(page.locator('.receipt__item--open')).toContainText('Her X-ray');
    await expect(page.locator('.receipt__item--open')).not.toContainText('Findings');
    await go(page, 'ask them to take over');
    await expect(page.getByText('Again, with its marks on:')).toHaveCount(0);
    await go(page, 'See how your thinking went');
    await expect(page.getByText('Again, with its marks on:')).toHaveCount(again);
  }
});

test('a normal first ECG, a story like her heart: kept, looked at twice, and only then settled', async ({ page }) => {
  await toTests(page, 'eight');
  // Ruled out before the wait, and still so after it.
  await go(page, 'Say where you stand');
  const clot = stand(page).locator('.marks__row', { hasText: 'Clot' }).getByRole('radio', { name: 'Unlikely enough' });
  await clot.click();
  await pick(page, 'Her first ECG');
  await go(page, 'Tell the consultant');
  await go(page, 'look again in two hours');
  await expect(page.locator('.now')).toContainText('her forehead is wet');
  await go(page, 'Repeat her ECG');
  // The change is theirs to spot.
  await expect(page.locator('.now')).toContainText('rate about 62');
  await expect(page.locator('.now')).not.toContainText('Findings');
  await go(page, 'Ask for a troponin');
  await expect(page.locator('.now')).toContainText('raised');
  await go(page, 'Say where you stand now');
  // It opens on what they marked before.
  await expect(clot).toBeChecked();
  await expect(stand(page).getByRole('checkbox', { name: 'Her first ECG' })).toBeChecked();
  await go(page, 'Decide what she needs');
  // However good the numbers, nobody goes home looking like that.
  await go(page, 'Home, with clear advice');
  await expect(page.locator('.now')).toContainText('Nobody goes home looking like that');
  await go(page, 'ring the heart centre');
  await expect(page.locator('.now')).toContainText('You kept her because of the story');
  await go(page, 'See how your thinking went');
  await expect(page.locator('.trail__step', { hasText: 'Repeat her ECG' })).toHaveCount(1);
  await expect(page.getByText('Again, with its marks on:')).toHaveCount(1);
});

test('a film can be looked at closely: a loupe over it, or enlarged to fill the screen', async ({ page }) => {
  await toTests(page, 'five');
  await go(page, 'chest X-ray');
  const film = page.locator('.now .image__look');
  await film.scrollIntoViewIfNeeded();
  const before = (await film.boundingBox())!;
  await page.locator('.now').getByRole('button', { name: 'Loupe' }).click();
  await film.hover();
  await expect(page.locator('.now .loupe')).toBeVisible();
  expect((await film.boundingBox())!.height).toBe(before.height);
  await page.locator('.now').getByRole('button', { name: 'Enlarge' }).click();
  await arrived(page);
  const dialog = page.getByRole('dialog', { name: /X-ray/ });
  expect((await dialog.locator('.image__frame').boundingBox())!.width).toBeGreaterThan(before.width);
  await expectNoAxeViolations(page);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

test('playing again draws another patient, and the way on fits beside it', async ({ page }) => {
  // Always the last patient.
  await page.addInitScript(() => (Math.random = () => 0.99));
  await page.goto(CASE);
  const answer = page.locator('.gather__said');
  const last = 'All across here';
  await toHer(page);
  await page.locator('.gather__ask').first().click();
  await expect(answer).toContainText(last);
  await page.getByRole('button', { name: 'That’s enough to go on' }).click();
  await go(page, 'Step outside');
  await commit(page);
  await go(page, 'ask them to take over');
  await go(page, 'See how your thinking went');
  // Nothing on that line spills out of the page.
  const edge = (sel: string) => page.locator(sel).evaluate((el) => el.getBoundingClientRect().right);
  expect(await edge('.story__end > :last-child')).toBeLessThanOrEqual((await edge('.now')) + 1);
  await page.getByRole('button', { name: 'Play again' }).click();
  await expect(page.locator('.draw')).toBeVisible();
  await toHer(page);
  await page.locator('.gather__ask').first().click();
  await expect(answer).not.toContainText(last);
});
