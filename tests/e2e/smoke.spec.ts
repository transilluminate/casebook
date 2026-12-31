/** End to end, against the production build. */
import { expect } from '@playwright/test';
import { PATHWAY, expectNoAxeViolations, open, passage, tapeNote, test } from './helpers.ts';
import { COFFEE, DECAF } from '../cases.ts';

test('the home page lists the published pathway', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('link', { name: 'Hello, Casebook' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Not clinical guidance' })).toBeVisible();
  await expectNoAxeViolations(page);
});

test('what is out for review is on a page of its own, which nothing links to', async ({ page }) => {
  await page.route('**/in-review.json', (route) =>
    route.fulfill({
      json: {
        schema: 1,
        pathways: [
          {
            title: 'Hot drinks',
            summary: 'Making them safely.',
            path: PATHWAY,
            cases: [{ id: COFFEE.id, title: 'The coffee machine', tier: 'core', est_minutes: 2 }],
          },
        ],
        cases: [{ id: DECAF.id, title: 'Decaf', tier: 'core', est_minutes: 3 }],
      },
    }),
  );
  await page.goto('in-review/');
  await expect(page.getByRole('heading', { level: 1, name: 'In review' })).toBeVisible();
  await expect(page.getByRole('listitem')).toHaveText([
    `The coffee machineCase ${COFFEE.id} · core · about 2 min`,
    `DecafCase ${DECAF.id} · core · about 3 min`,
  ]);
  await expectNoAxeViolations(page);
  await page.getByRole('link', { name: 'The coffee machine' }).click();
  await expect(page).toHaveURL(new RegExp(`/casebook/${COFFEE.id}/$`));
  await page.goto('./');
  await expect(page.getByRole('link', { name: 'Hello, Casebook' })).toBeVisible();
  await expect(page.locator('a[href*="in-review"]')).toHaveCount(0);
});

for (const scheme of ['light', 'dark'] as const) {
  test(`the demo case plays to the end by keyboard alone (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto(PATHWAY);
    await expect(page.getByRole('heading', { level: 1, name: 'The coffee machine' })).toBeVisible();
    await expectNoAxeViolations(page);

    await page.keyboard.press('2'); // read the instructions
    await expect(page.getByText('Someone has written “LIES”')).toBeVisible();
    await expect(passage(page, 2)).toBeFocused();
    await page.keyboard.press('1'); // log a job with Estates
    await expect(passage(page, 3)).toBeFocused(); // the new scene has focus, so Tab starts from it
    // The note: its options are shuffled, so Tab along them and Space the right ones by name. Once three are ticked,
    // the rest are skipped, so Tab reaches Done.
    const wanted = [/Out of order/, /Reported to Estates/, /Your name and the date/];
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Tab');
      const name = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        return (el?.closest('label') ?? el)?.textContent?.trim() ?? '';
      });
      if (name === 'Done') break;
      if (wanted.some((w) => w.test(name))) await page.keyboard.press('Space');
    }
    await expect(page.getByRole('button', { name: 'Done' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByText('You included all 3 essentials, and nothing harmful.')).toBeFocused();
    await page.keyboard.press('1'); // tape it to the machine
    await expect(page.getByRole('button', { name: 'Play again' })).toBeVisible();
    await expect(page.getByText('You chose: Do as the instructions say')).toBeAttached();
    await expectNoAxeViolations(page);

    await page.getByRole('button', { name: 'Play again' }).press('Enter');
    await expect(passage(page, 2)).toHaveCount(0);
    await expect(passage(page, 1)).toBeFocused();
  });
}

test('at the end of a case, a way to report something clinically wrong, with the case filled in', async ({ page }) => {
  await open(page);
  await page.keyboard.press('1'); // press the big button
  await page.keyboard.press('3'); // log a job with Estates
  await tapeNote(page);
  await expect(page.getByRole('button', { name: 'Play again' })).toBeVisible();
  const report = page.getByRole('link', { name: /Something wrong here/ });
  await expect(report).toBeVisible();
  await expect(report).toHaveAccessibleName(/opens in a new tab/);
  await expect(report).toHaveAttribute('target', '_blank');
  const href = new URL((await report.getAttribute('href'))!);
  expect(href.origin + href.pathname).toBe('https://github.com/transilluminate/casebook/issues/new');
  expect(href.searchParams.get('template')).toBe('inaccuracy.yml');
  expect(href.searchParams.get('case')).toContain(COFFEE.id);
});

test('fast key presses record the choices actually made', async ({ page }) => {
  await page.goto(PATHWAY);
  await expect(page.getByRole('button', { name: /Press the big button/ })).toBeVisible();
  await page.keyboard.press('2');
  await page.keyboard.press('1');
  await expect(page.getByText('You chose: Read the laminated instructions')).toBeAttached();
  await expect(page.getByText('You chose: Do as the instructions say')).toBeAttached();
  await expect(page.getByText('Someone has written')).toBeAttached(); // rolled up in the receipt
});

test('URL parameters choose the case, tier and version', async ({ page }) => {
  await page.goto(`${PATHWAY}?case=${COFFEE.id}&tier=advanced&version=night`);
  await page.getByRole('button', { name: 'Settings' }).click();
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await expect(settings).toContainText('Set by the link: level advanced, version Night shift, rewind after an ending.');
  // The embed code keeps the version, and the tutor can pick another; the default needs no parameter.
  await settings.getByRole('button', { name: 'Embed this case' }).click();
  const code = settings.getByRole('textbox', { name: 'Embed code' });
  await expect(code).toHaveValue(new RegExp(`case=${COFFEE.id}&tier=advanced&version=night"`));
  await settings.getByRole('radio', { name: 'Day shift' }).check();
  await expect(code).toHaveValue(new RegExp(`case=${COFFEE.id}&tier=advanced"`));
  // Nor does the case's own level, which would hold for every case after it.
  await page.goto(`${PATHWAY}?case=${COFFEE.id}&version=night`);
  await page.getByRole('button', { name: 'Settings' }).click();
  await settings.getByRole('button', { name: 'Embed this case' }).click();
  await expect(code).toHaveValue(new RegExp(`case=${COFFEE.id}&version=night"`));
  await page.keyboard.press('Escape');
  await expect(page.getByText('It is three in the morning')).toBeVisible();
});

test('a case plays alone at its own address, whatever pathway lists it, and that is what embeds it', async ({ page }) => {
  await page.goto(`${COFFEE.id}/`);
  await expect(page.getByRole('heading', { level: 1, name: 'The coffee machine' })).toBeVisible();
  await expect(page).toHaveTitle('The coffee machine · Casebook');
  await page.getByRole('button', { name: 'Settings' }).click();
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await expect(settings).toContainText(`This is case ${COFFEE.id}.`);
  await settings.getByRole('button', { name: 'Embed this case' }).click();
  await expect(settings.getByRole('textbox', { name: 'Embed code' })).toHaveValue(new RegExp(`/casebook/${COFFEE.id}/"`));
  await expectNoAxeViolations(page);
  // An address no case has.
  await page.goto('1000/');
  await expect(page.getByRole('heading', { level: 1, name: 'Case not found' })).toBeVisible();
});

test('a link from before cases had numbers still opens the case', async ({ page }) => {
  await page.goto(`${PATHWAY}?case=coffee-machine`);
  await expect(page.getByRole('heading', { level: 1, name: 'The coffee machine' })).toBeVisible();
});

test('settings unroll the embed code for this case, as the link set it up', async ({ page }) => {
  await page.goto(`${PATHWAY}?case=${COFFEE.id}&tier=advanced&version=night&rewind=anytime`);
  await page.getByRole('button', { name: 'Settings' }).click();
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  const tab = dialog.getByRole('button', { name: 'Embed this case' });
  await expect(tab).toHaveAttribute('aria-expanded', 'false');
  await tab.click();
  const code = dialog.getByRole('textbox', { name: 'Embed code' });
  await expect(code).toHaveValue(
    new RegExp(
      `^<iframe\\n  src="http://localhost:\\d+/casebook/v1/demo/hello/\\?case=${COFFEE.id}&tier=advanced&version=night&rewind=anytime"\\n`,
    ),
  );
  await expectNoAxeViolations(page);
  await dialog.getByRole('button', { name: 'Copy' }).click();
  await expect(dialog.getByRole('status')).toHaveText(/Copied\.|Selected/);
});

test('a case in review says so in a banner, and is not for teaching yet', async ({ page }) => {
  await page.route(`**/cases/${COFFEE.id}.json`, async (route) => {
    const file = await (await route.fetch()).json();
    await route.fulfill({ json: { ...file, status: 'review' } });
  });
  await page.goto(PATHWAY);
  await expect(page.getByRole('note')).toHaveText(/UNREVIEWED\s*Not for teaching use yet\./);
});

test('an unknown case explains itself and lists the real ones', async ({ page }) => {
  await page.goto(`${PATHWAY}?case=tea-urn`);
  await expect(page.getByText('There is no case called "tea-urn"')).toBeVisible();
  await expect(page.getByRole('link', { name: 'The coffee machine' })).toBeVisible();
});

/** GitHub Pages answers a missing file with 404; vite preview answers with the app shell. Either way: no draft. */
async function expectMissing(request: import('@playwright/test').APIRequestContext, path: string) {
  const res = await request.get(path);
  expect(res.status() === 404 || !(res.headers()['content-type'] ?? '').includes('json')).toBe(true);
  expect(await res.text()).not.toContain('DRAFT-CANARY');
}

test('draft content is never deployed', async ({ page, request }) => {
  await expectMissing(request, `cases/${DECAF.id}.json`);
  await expectMissing(request, `${DECAF.id}/manifest.json`);
  await expectMissing(request, 'v1/drafts/all-cases/manifest.json');
  const index = await (await request.get('pathways.json')).text();
  expect(index).not.toContain(DECAF.id);
  await page.goto(PATHWAY);
  await expect(page.getByText('DRAFT')).toHaveCount(0);
});

test('the not-clinical-guidance statement is linked from every page and passes axe', async ({ page }) => {
  await page.goto(PATHWAY);
  await page.getByRole('link', { name: 'Not clinical guidance' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'About Casebook' })).toBeVisible();
  await expect(page.getByText('check the current BNF, the SmPC and your local policy')).toBeVisible();
  await expectNoAxeViolations(page);
  // Why the BNF isn't linked: straight to that part of the page.
  await page.getByRole('link', { name: 'Why there’s no link to the BNF' }).click();
  await expect(page.getByRole('heading', { name: 'Why there’s no link to the BNF' })).toBeInViewport();
});

test('the accessibility statement is linked from every page and passes axe', async ({ page }) => {
  await page.goto(PATHWAY);
  await page.getByRole('link', { name: 'Accessibility' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Accessibility' })).toBeVisible();
  await expectNoAxeViolations(page);
});

test('the sources and licences page is linked from every page and passes axe', async ({ page }) => {
  await page.goto(PATHWAY);
  await page.getByRole('link', { name: 'Sources and licences' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Sources and licences' })).toBeVisible();
  await expect(page.getByText('checked against two or more sources from')).toBeVisible();
  await expectNoAxeViolations(page);
  // Its contents lead to each part.
  await page.getByRole('navigation', { name: 'On this page' }).getByRole('link', { name: 'Images and clips' }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Images and clips' })).toBeInViewport();
});

/** Canvas embeds the player in a fixed-height iframe, often 700 to 900 px wide. */
for (const width of [320, 700, 900]) {
  test(`fits a ${width}px Canvas-style iframe without horizontal scrolling`, async ({ page, baseURL }) => {
    await page.setViewportSize({ width: width + 40, height: 800 });
    await page.setContent(
      `<!doctype html><html lang="en"><title>Canvas</title><body style="margin:20px">` +
        `<iframe title="Casebook" src="${baseURL}${PATHWAY}" style="width:${width}px;height:600px;border:1px solid #999"></iframe>`,
    );
    const frame = page.frameLocator('iframe');
    await expect(frame.locator('#loading')).toHaveCount(0);
    // In a frame, the title moves into the bar; the heading stays for screen readers, out of sight.
    await expect(frame.locator('.player__brand')).toHaveText('The coffee machine');
    await expect(frame.getByRole('heading', { name: 'The coffee machine', level: 1 })).toHaveClass('visually-hidden');
    await expect(frame.getByRole('link', { name: /Full screen/ })).toBeVisible();
    // The bar is one line: it gives up the stage progress, then words beside icons, then shortens the title.
    const bar = frame.locator('.player__bar');
    expect((await bar.boundingBox())!.height).toBeLessThan(48);
    expect(await bar.evaluate((b) => b.scrollWidth <= b.clientWidth)).toBe(true);
    await expect(bar).toHaveAttribute('data-squeeze', width === 320 ? '5' : width === 700 ? '1' : '0');
    await expect(frame.getByRole('button', { name: 'Settings' })).toBeVisible(); // its name stays when its word goes
    const f = page.frames()[1]!;
    const { scrollWidth, clientWidth, scrollHeight, innerHeight } = await f.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      scrollHeight: document.documentElement.scrollHeight,
      innerHeight: window.innerHeight,
    }));
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
    expect(scrollHeight).toBeLessThanOrEqual(innerHeight); // the player scrolls inside, not the frame
  });
}

test('works at 320px wide and 200% zoom', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ viewport: { width: 320, height: 568 }, deviceScaleFactor: 2 });
  const page = await context.newPage();
  await page.goto(`${baseURL}${PATHWAY}`);
  await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
  await expect(page.getByRole('button', { name: /Log a job with Estates/ })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await context.close();
});

test('the ECG picker is not in the built site: its data is on the drafts server only', async ({ page }) => {
  await page.goto('v1/drafts/ecg/');
  // Read as a pathway that isn't there.
  await expect(page.getByRole('heading', { level: 1, name: 'Pathway not found' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'ECG picker' })).toHaveCount(0);
});
