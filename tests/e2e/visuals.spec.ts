/** The visuals a learner can work: pathways, tanks, curves, loops, counts and balances. */
import { expect } from '@playwright/test';
import { VINEGAR, expectNoAxeViolations, open, passage, prescribe, tapeNote, test } from './helpers.ts';
import { COFFEE } from '../cases.ts';

test('a pathway step can list in its caption, toggle each blocker on in order, and show a helper beside the chain', async ({
  page,
}) => {
  await page.route(`**/cases/${COFFEE.id}.json`, async (route) => {
    const file = await (await route.fetch()).json();
    const brew = file.visuals.brew;
    brew.nodes.push({ id: 'filter', label: 'Water filter', side: true });
    brew.edges.push({ from: 'filter', to: 'heater', label: 'softens' });
    const scaled = brew.steps.find((s: { id: string }) => s.id === 'scaled');
    scaled.visible.push('filter');
    scaled.caption = 'Two ways in:\n- the **heater** scales\n- the pump wears';
    scaled.blocks = [
      { drug: 'Scale', from: 'heater', to: 'hot', compare: false, toggle: true },
      { drug: 'Wear', from: 'pump', to: 'coffee', compare: false, toggle: true },
    ];
    await route.fulfill({ json: file });
  });
  await open(page);
  await page.keyboard.press('1'); // press the button: the brew pathway, scaled
  const figure = passage(page, 2).getByRole('figure');
  await expect(figure.locator('.visual__caption li')).toHaveCount(2);
  await expect(figure.locator('.visual__caption li strong')).toHaveText('heater');
  const toggles = figure.locator('.visual__toggle');
  await expect(toggles).toHaveText(['Scale: off', 'Wear: off']); // as written, no "Compare", starting off
  await expect(figure.getByText(/Water filter softens Heater, from beside it\./)).toBeAttached();
  await expect(figure.getByText(/Weaker:|Off:/)).toHaveCount(0);
  await expectNoAxeViolations(page);
  await figure.getByRole('button', { name: 'Scale: off' }).click();
  await expect(figure.getByText(/Off: Hot water, Pump, Coffee\./)).toBeAttached(); // the filter doesn't keep it going
});

test('a pathway step can show one drug at a time, as a radio group the arrow keys move through', async ({ page }) => {
  await page.route(`**/cases/${COFFEE.id}.json`, async (route) => {
    const file = await (await route.fetch()).json();
    const scaled = file.visuals.brew.steps.find((s: { id: string }) => s.id === 'scaled');
    scaled.toggles = 'one';
    scaled.blocks = [
      { drug: 'Scale', from: 'heater', to: 'hot', compare: false, toggle: false },
      { drug: 'Wear', from: 'pump', to: 'coffee', compare: false, toggle: true },
    ];
    await route.fulfill({ json: file });
  });
  await open(page);
  await page.keyboard.press('1'); // press the button: the brew pathway, scaled
  const figure = passage(page, 2).getByRole('figure');
  const group = figure.getByRole('radiogroup', { name: 'Show one at a time' });
  await expect(group.getByRole('radio', { name: 'Scale' })).toHaveAttribute('aria-checked', 'true');
  await expect(group.getByRole('radio', { name: 'Wear' })).toHaveAttribute('aria-checked', 'false');
  await expect(figure.locator('.pathway__block')).toHaveCount(1);
  await expectNoAxeViolations(page);

  await group.getByRole('radio', { name: 'Wear' }).click();
  await expect(group.getByRole('radio', { name: 'Scale' })).toHaveAttribute('aria-checked', 'false');
  await expect(figure.locator('.pathway__block')).toHaveText('Wear');
  await page.keyboard.press('ArrowLeft');
  await expect(group.getByRole('radio', { name: 'Scale' })).toBeFocused();
  await expect(group.getByRole('radio', { name: 'Scale' })).toHaveAttribute('aria-checked', 'true');
  await expect(figure.locator('.pathway__block')).toHaveText('Scale');
});

test('a pathway shows what a blocker does downstream; switching it off brings the chain back', async ({ page }) => {
  await open(page);
  await page.keyboard.press('1'); // press the button: limescale blocks the heater
  const figure = passage(page, 2).getByRole('figure');
  await expect(figure.getByText('Limescale coats the heater')).toBeVisible();
  await expect(figure.getByText(/Limescale blocks Heater to Hot water\. Off: Hot water, Pump, Coffee\./)).toBeAttached();
  await expectNoAxeViolations(page);

  const toggle = figure.getByRole('button', { name: 'Limescale: on' });
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await toggle.click();
  await expect(figure.getByRole('button', { name: 'Limescale: off' })).toHaveAttribute('aria-pressed', 'false');
  await expect(figure.getByText(/Weaker:|Off:/)).toHaveCount(0);
});

test('a brake sits faint at rest; a drug that boosts it holds its target back, and everything after fades', async ({ page }) => {
  await page.route(`**/cases/${COFFEE.id}.json`, async (route) => {
    const file = await (await route.fetch()).json();
    const brew = file.visuals.brew;
    brew.nodes.push({ id: 'filter', label: 'Water filter', side: true });
    brew.edges.push({ from: 'filter', to: 'heater', label: 'holds back', inhibits: true });
    const scaled = brew.steps.find((s: { id: string }) => s.id === 'scaled');
    scaled.visible.push('filter');
    scaled.toggles = 'one';
    scaled.blocks = [
      { drug: 'Scale', from: 'heater', to: 'hot', compare: false, toggle: false, boost: false },
      { drug: 'Timer', from: 'filter', to: 'heater', compare: false, toggle: true, boost: true },
    ];
    await route.fulfill({ json: file });
  });
  await open(page);
  await page.keyboard.press('1'); // press the button: the brew pathway, scaled
  const figure = passage(page, 2).getByRole('figure');
  await expect(figure.locator('.pathway__node--resting')).toHaveCount(1);
  await expect(figure.getByText(/Water filter holds back Heater, slowly, at rest\./)).toBeAttached();
  await expect(figure.locator('.pathway__boost')).toHaveCount(0);
  await expectNoAxeViolations(page);

  await figure.getByRole('radio', { name: 'Timer' }).click();
  await expect(figure.locator('.pathway__boost')).toHaveText('+ Timer');
  await expect(figure.locator('.pathway__block')).toHaveCount(0); // a boost, not a block
  await expect(figure.locator('.pathway__node--resting')).toHaveCount(0);
  await expect(figure.getByText(/Timer boosts Water filter, which holds back Heater\./)).toBeAttached();
  await expect(figure.getByText(/Off: Hot water, Pump, Coffee\./)).toBeAttached();

  // On a phone, the box beside the chain draws in close, so the words don't shrink to nothing; turned back, it spreads out.
  const svg = figure.locator('svg.pathway');
  const drawn = () => svg.evaluate((el: SVGSVGElement) => ({ width: el.viewBox.baseVal.width, scale: el.getScreenCTM()!.a }));
  const before = await drawn();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(async () => (await drawn()).width).toBeLessThan(before.width);
  expect((await drawn()).scale).toBeGreaterThan(0.75);
  await expect(figure.locator('.pathway__boost')).toHaveText('+ Timer');
  await page.setViewportSize({ width: 1280, height: 844 });
  await expect.poll(async () => (await drawn()).width).toBe(before.width);
});

test('a tall diagram scales down to fit the screen, its buttons right under it, and holds its size when they are pressed', async ({
  page,
}) => {
  await page.route(`**/cases/${COFFEE.id}.json`, async (route) => {
    const file = await (await route.fetch()).json();
    const scaled = file.visuals.brew.steps.find((s: { id: string }) => s.id === 'scaled');
    scaled.toggles = 'one';
    scaled.blocks = [
      { drug: 'Scale', from: 'heater', to: 'hot', compare: false, toggle: false },
      { drug: 'Wear', from: 'pump', to: 'coffee', compare: false, toggle: true },
    ];
    await route.fulfill({ json: file });
  });
  await page.setViewportSize({ width: 1280, height: 560 });
  await open(page);
  await page.keyboard.press('1'); // press the button: the brew pathway, scaled
  const figure = passage(page, 2).getByRole('figure');
  const svg = figure.locator('svg');
  await figure.evaluate((f) => f.scrollIntoView({ block: 'start' }));
  const before = (await svg.boundingBox())!;
  expect(before.height).toBeLessThan(377); // the brew pathway's own height, scaled down
  const buttons = (await figure.getByRole('radiogroup').boundingBox())!;
  expect(buttons.y + buttons.height).toBeLessThanOrEqual(560);
  expect(buttons.y).toBeLessThan((await figure.locator('figcaption').boundingBox())!.y); // buttons before the caption

  await figure.getByRole('radio', { name: 'Wear' }).click();
  expect((await svg.boundingBox())!.height).toBeCloseTo(before.height, 0); // to the pixel: layout rounds sub-pixels differently on each run
});

test('a loop follows a nudge round, and a block stops it pushing back', async ({ page }) => {
  await open(page);
  await page.keyboard.press('1');
  await page.keyboard.press('1'); // press it again: SERVICE
  const figure = passage(page, 3).getByRole('figure');
  await expect(figure.getByText('How the machine keeps its water hot')).toBeVisible();
  const verdict = figure.locator('.visual__verdict > span:not([aria-hidden])');
  await expect(verdict).toHaveText(
    'Water temperature goes down, but Limescale cuts the link from water temperature to thermostat reading: nothing pushes it back.',
  );
  await expectNoAxeViolations(page);
  // The shorter verdict takes the same room, so the button stays under the pointer.
  const button = figure.getByRole('button', { name: /Limescale/ });
  const before = await button.evaluate((b) => (b as HTMLElement).offsetTop);
  const width = await button.evaluate((b) => (b as HTMLElement).offsetWidth);
  await button.click();
  await expect(verdict).toHaveText('Water temperature goes down, and the loop pushes it back up: it steadies itself.');
  expect(await button.evaluate((b) => (b as HTMLElement).offsetTop)).toBe(before);
  expect(await button.evaluate((b) => (b as HTMLElement).offsetWidth)).toBe(width);
});

test('a curve puts a dot on it the learner can slide, and says where in the band it lands', async ({ page }) => {
  await open(page);
  await page.keyboard.press('2');
  await prescribe(page, ['Descaler tablets', '1 tablet', 'once']);
  const figure = passage(page, 4).locator('.visual--curve');
  await expect(figure.getByText('How limescale holds the heat back')).toBeVisible();
  await expect(figure.locator('.visual__status')).toContainText('Too cool');
  await expect(figure.getByText('Limescale 1.1 mm: Water 79 °C.')).toBeAttached();
  await expectNoAxeViolations(page);
  const height = (await figure.boundingBox())!.height;

  await figure.getByRole('slider', { name: 'Limescale' }).fill('0');
  await expect(figure.locator('.visual__status')).toContainText('Good coffee');
  expect((await figure.boundingBox())!.height).toBe(height); // nothing resizes as it moves
  await figure.getByRole('button', { name: 'Reset' }).click();
  await expect(figure.locator('.visual__status')).toContainText('Too cool');
});

test('a doses curve builds up cup by cup, and the learner can slide the numbers behind it', async ({ page }) => {
  await open(page);
  const figure = page.locator('.visual--curve').first();
  await expect(figure.getByText('Caffeine over a twelve-hour shift')).toBeVisible();
  await expect(figure.locator('.visual__status')).toContainText('Jittery');
  await expectNoAxeViolations(page);
  const height = (await figure.boundingBox())!.height;
  await expect(figure.locator('.curve__ghost')).toHaveCount(0);

  await figure.getByRole('slider', { name: /A cup every/ }).fill('4');
  await expect(figure.locator('.visual__status')).toContainText('Alert');
  await expect(figure.locator('.curve__ghost')).toHaveCount(1); // the story's curve, faint, to compare
  await expect(figure.getByText('4.0 h')).toBeVisible();
  expect((await figure.boundingBox())!.height).toBe(height);
  await figure.getByRole('button', { name: 'Reset' }).click();
  await expect(figure.locator('.visual__status')).toContainText('Jittery');
  await expect(figure.getByRole('slider', { name: /A cup every/ })).toHaveValue('1');
});

test('a tank settles where dose and clearance balance, and the learner can try it', async ({ page }) => {
  await open(page);
  await page.keyboard.press('2');
  await prescribe(page, VINEGAR); // descale it with the vinegar
  const figure = passage(page, 4).getByRole('figure');
  const status = figure.locator('.visual__status');
  await expect(status).toContainText('DESCALE');
  await expectNoAxeViolations(page);
  const height = (await figure.boundingBox())!.height;
  await expect(figure.getByRole('button', { name: 'Reset' })).toBeHidden();

  await figure.getByRole('slider', { name: 'Descaling' }).fill('2');
  await figure.getByRole('slider', { name: 'Hard water' }).fill('0.4');
  await expect(status).toContainText('Clean');
  expect((await figure.boundingBox())!.height).toBe(height); // Reset appearing must not resize the figure
  await figure.getByRole('button', { name: 'Reset' }).click();
  await expect(status).toContainText('DESCALE');
});

test('a balance tips to the heavier side, and the learner can put weights on and take them off', async ({ page }) => {
  await open(page);
  await page.keyboard.press('2');
  await prescribe(page, ['Descaler tablets', '1 tablet', 'once']);
  const figure = page.locator('.visual--balance');
  await expect(figure.getByText('Sour or bitter')).toBeVisible();
  await expect(figure.locator('.visual__status')).toContainText('Sour');
  await expect(figure.getByText('Sour: Water at 88 °C. Bitter: nothing. Overall: Sour.')).toBeAttached();
  await expectNoAxeViolations(page);
  const height = (await figure.boundingBox())!.height;

  await figure.getByRole('button', { name: 'Finer grind: off' }).click();
  await expect(figure.locator('.visual__status')).toContainText('Sour'); // one small change is not enough
  await figure.getByRole('button', { name: 'Longer brew: off' }).click();
  await expect(figure.locator('.visual__status')).toContainText('Balanced');
  await expect(figure.getByRole('button', { name: 'Longer brew: on' })).toHaveAttribute('aria-pressed', 'true');
  expect((await figure.boundingBox())!.height).toBe(height); // the drawing has room for every weight from the start
  await figure.getByRole('button', { name: 'Reset' }).click();
  await expect(figure.locator('.visual__status')).toContainText('Sour');

  // A mix with a caption of its own (when: in the visual): it takes the step's place, and nothing moves.
  const caption = figure.locator('.visual__caption > span:not(.visual__unseen)');
  await expect(caption).toContainText('only gets to 88 °C');
  for (const name of ['Water at 88 °C: on', 'Finer grind: off', 'Longer brew: off'])
    await figure.getByRole('button', { name }).click();
  await expect(caption).toContainText('Now too much comes out, and the cup is bitter.');
  await expect(caption).toHaveCount(1);
  expect((await figure.boundingBox())!.height).toBe(height);
  await figure.getByRole('button', { name: 'Reset' }).click();
  await expect(caption).toContainText('only gets to 88 °C');
});

test('counts show 100 machines, and the learner can switch between with and without', async ({ page }) => {
  await open(page);
  await page.keyboard.press('3'); // log it with Estates: a new machine, and what descaling would have done
  await tapeNote(page);
  const figure = page.locator('.visual--counts');
  const legend = figure.locator('.counts__legend');
  await expect(figure.getByText('What regular descaling does')).toBeVisible();
  await expect(legend).toContainText('6 in 100 break down: 24 fewer than never descaled (80% fewer)');
  await expect(figure.locator('.counts__person--spared')).toHaveCount(24);
  await expectNoAxeViolations(page);

  const height = (await figure.boundingBox())!.height;
  await figure.getByRole('button', { name: 'Never descaled' }).click();
  await expect(figure.getByRole('button', { name: 'Never descaled' })).toHaveAttribute('aria-pressed', 'true');
  await expect(legend).toContainText('30 in 100 break down: 24 more than descaled every month (5 times as many)');
  await expect(figure.locator('.counts__person--spared')).toHaveCount(0);
  expect((await figure.boundingBox())!.height).toBe(height);
});
