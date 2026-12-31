/** What nobody meant: double clicks, held keys, keys behind a dialog, a lapsed case's link, settings saved elsewhere, garbled or blocked. */
import { expect, type Page } from '@playwright/test';
import { PATHWAY, VINEGAR, open, passage, prescribe, test } from './helpers.ts';
import { COFFEE } from '../cases.ts';

/** The demo pathway with a second case, and the first one's review lapsed. */
async function firstCaseLapsed(page: Page) {
  await page.route('**/v1/demo/hello/manifest.json', async (route) => {
    const manifest = await (await route.fetch()).json();
    const [first] = manifest.cases;
    manifest.cases = [
      { ...first, status: 'under-review' },
      { ...first, id: 'decaf', title: 'Decaf' },
    ];
    await route.fulfill({ json: manifest });
  });
  await page.route('**/cases/decaf.json', async (route) => {
    const file = await (await route.fetch({ url: route.request().url().replace('decaf', COFFEE.id) })).json();
    await route.fulfill({ json: { ...file, id: 'decaf', title: 'Decaf' } });
  });
}

test('a double click makes one choice, though the next scene’s choices land under the pointer', async ({ page }) => {
  await open(page);
  // Every opening choice, since which one lands on another depends on the layout.
  for (const name of [/Press the big button/, /Read the laminated/, /Log a job/]) {
    await page.reload();
    await page.getByRole('button', { name }).dblclick();
    await expect(passage(page, 2)).toBeFocused();
    await expect(passage(page, 3)).toHaveCount(0);
  }
});

test('a step taken back comes back rolled up', async ({ page }) => {
  await open(page, '?rewind=anytime');
  await page.keyboard.press('1');
  await expect(passage(page, 2)).toBeFocused();
  const step = page.getByRole('list', { name: 'Your choices so far' }).getByRole('button', { name: /^You chose/ });
  await step.click();
  await expect(step).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('r');
  await expect(passage(page, 1)).toBeFocused();
  await page.keyboard.press('2');
  await expect(step).toHaveAttribute('aria-expanded', 'false');
});

test('holding a number key makes one choice', async ({ page }) => {
  await open(page);
  await page.keyboard.down('1');
  await page.keyboard.down('1'); // Playwright sends a second down as a repeat
  await page.keyboard.down('1');
  await page.keyboard.up('1');
  await expect(passage(page, 2)).toBeFocused();
  await expect(passage(page, 3)).toHaveCount(0);
});

test('keys do nothing to the story behind an open dialog, whatever opened it', async ({ page }) => {
  await open(page);
  // The panels, reports and enlarged ECGs are all native dialogs.
  await page.evaluate(() => {
    const dialog = document.body.appendChild(document.createElement('dialog'));
    dialog.append(Object.assign(document.createElement('button'), { textContent: 'Inside' }));
    dialog.showModal();
  });
  await page.keyboard.press('1');
  await page.keyboard.press('m');
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await expect(passage(page, 2)).toHaveCount(0);
});

test('a pathway whose first case is being re-reviewed opens at the next one', async ({ page }) => {
  await firstCaseLapsed(page);
  await page.goto(PATHWAY);
  await expect(page.locator('.story__title')).toHaveText('Decaf');
});

test('a link to a case being re-reviewed says so and offers the others, unless it keeps to the one case', async ({ page }) => {
  await firstCaseLapsed(page);
  await page.goto(`${PATHWAY}?case=${COFFEE.id}&rewind=off`);
  await expect(page.getByText('This case is being re-reviewed')).toBeVisible();
  await expect(page.getByRole('main').or(page.locator('#main')).getByRole('listitem')).toHaveText(['Decaf']);
  await expect(page.getByRole('link', { name: 'Decaf' })).toHaveAttribute('href', '?case=decaf&rewind=off');
  await page.goto(`${PATHWAY}?case=${COFFEE.id}&scope=case`);
  await expect(page.getByText('This case is being re-reviewed')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Decaf' })).toHaveCount(0);
});

test('two players on one page keep each other’s settings', async ({ page, context }) => {
  await open(page);
  const other = await context.newPage();
  await open(other);
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('radio', { name: 'Larger', exact: true }).check();
  await other.getByRole('button', { name: 'Settings' }).click();
  await other.getByRole('radio', { name: 'Dark' }).check();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('casebook:settings')!));
  expect(saved).toMatchObject({ textSize: 'larger', theme: 'dark' });
});

test('a setting changed in one player reaches the others at once', async ({ page, context }) => {
  await open(page);
  const other = await context.newPage();
  await open(other);
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('radio', { name: 'Dark' }).check();
  await expect(other.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('showing or hiding the notes moves nothing in another player, and is how the next page starts', async ({
  page,
  context,
}) => {
  const other = await context.newPage();
  for (const p of [page, other]) {
    await p.setViewportSize({ width: 1280, height: 900 });
    await open(p);
  }
  const notes = (p: Page) => p.getByRole('complementary', { name: 'Case notes' });
  await page.getByRole('button', { name: 'Notes', exact: true }).click();
  await expect(notes(page)).toHaveCount(0);
  // A setting that does reach it, so what came before has had its chance to.
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('radio', { name: 'Dark' }).check();
  await expect(other.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(notes(other)).toBeVisible();
  // Nor when the other changes a setting of its own.
  await other.getByRole('button', { name: 'Settings' }).click();
  await other.getByRole('radio', { name: 'Light', exact: true }).check();
  await other.keyboard.press('Escape');
  await expect(notes(other)).toBeVisible();
  await other.reload();
  await expect(other.getByRole('button', { name: /Press the big button/ })).toBeVisible();
  await expect(notes(other)).toHaveCount(0);
});

test('what earlier versions remembered is still remembered', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  // Exactly as Casebook wrote them before it took its storage from casebook-core.
  await page.addInitScript((id) => {
    if (localStorage.length) return;
    localStorage.setItem(
      'casebook:settings',
      '{"textSize":"large","spacing":"wide","theme":"dark","motion":"reduce","straight":true,"shortcuts":false,"notes":false}',
    );
    localStorage.setItem('casebook:pearls', '["an-earlier-pearl"]');
    localStorage.setItem('casebook:done', `{"${id}":["excellent"],"9188":[]}`);
  }, COFFEE.id);
  await open(page);
  const root = page.locator('html');
  await expect(root).toHaveAttribute('data-theme', 'dark');
  await expect(root).toHaveAttribute('data-spacing', 'wide');
  await expect(root).toHaveAttribute('data-motion', 'reduce');
  expect(await root.evaluate((r) => r.style.getPropertyValue('--text-scale'))).toBe('1.15');
  await expect(page.getByText('It has said this since March.')).toHaveCount(0);
  await expect(page.getByText('Number keys choose')).toHaveCount(0);
  await expect(page.getByRole('complementary', { name: 'Case notes' })).toHaveCount(0);
  await page.getByRole('button', { name: /Read the laminated/ }).click();
  await prescribe(page, VINEGAR);
  // Added to, not started again.
  const saved = (key: string) => page.evaluate((k) => JSON.parse(localStorage.getItem(`casebook:${k}`)!), key);
  await expect.poll(async () => (await saved('done'))[COFFEE.id]).toEqual(['excellent', expect.any(String)]);
  expect((await saved('done'))['9188']).toEqual([]);
  expect((await saved('pearls'))[0]).toBe('an-earlier-pearl');
});

test('with storage blocked, as some browsers do in an iframe, the case still plays', async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, 'localStorage', {
      get: () => {
        throw new DOMException('The operation is insecure.', 'SecurityError');
      },
    }),
  );
  await open(page);
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('radio', { name: 'Less' }).check();
  await page.keyboard.press('Escape');
  await expect(page.locator('.dialog__body *')).toHaveCount(0);
  await page.getByRole('button', { name: /Log a job/ }).click();
  await expect(passage(page, 2)).toBeFocused();
});

test('garbled saved data is ignored, not shown', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('casebook:settings', '{"textSize":"enormous","spacing":"wide"}');
    localStorage.setItem('casebook:done', '{"coffee-machine":"good"}');
  });
  await firstCaseLapsed(page);
  await page.goto(PATHWAY);
  const root = page.locator('html');
  await expect(root).toHaveAttribute('data-spacing', 'wide');
  expect(await root.evaluate((r) => r.style.getPropertyValue('--text-scale'))).toBe('1');
  await page.getByRole('button', { name: 'Case 2 of 2' }).click();
  await expect(page.getByRole('dialog').getByRole('listitem')).toHaveCount(2);
});
