/** A pathway of several cases: their order, primers, takeaways, stretch, exam practice and the summary to print. */
import { expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PATHWAY, expectNoAxeViolations, open, settled, tapeNote, test } from './helpers.ts';
import { COFFEE } from '../cases.ts';

test('in a pathway of several: which case of how many, a list of them ticked off, and the next one at the end', async ({
  page,
}) => {
  // The demo pathway, with a stand-in second case: no real one needs publishing for this.
  await page.route('**/v1/demo/hello/manifest.json', async (route) => {
    const manifest = await (await route.fetch()).json();
    manifest.cases.push({ ...manifest.cases[0], id: 'decaf', title: 'Decaf' });
    await route.fulfill({ json: manifest });
  });
  await page.route('**/cases/decaf.json', async (route) => {
    const file = await (await route.fetch({ url: route.request().url().replace('decaf', COFFEE.id) })).json();
    await route.fulfill({ json: { ...file, id: 'decaf', title: 'Decaf' } });
  });
  await open(page, '?medicines=list&rewind=anytime&version=none&move=');
  const cases = page.getByRole('button', { name: 'Case 1 of 2' });
  await cases.click();
  const list = page.getByRole('dialog', { name: 'Hello, Casebook' });
  await expect(list.getByRole('listitem')).toHaveText([/coffee machine.*\(this case\).*Not done yet/, /Decaf.*Not done yet/]);
  await expectNoAxeViolations(page);
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: /Log a job/ }).click();
  await tapeNote(page);
  await cases.click();
  await expect(list.getByRole('listitem').first()).toContainText('Done. Referred');
  await page.keyboard.press('Escape');

  await expect(page.getByRole('link', { name: /Previous case/ })).toHaveCount(0); // the first has none
  await page.getByRole('link', { name: 'Next case: Decaf' }).click();
  // The group's settings go with them; the version and moves belong to the case just left.
  await expect(page).toHaveURL(/\?medicines=list&rewind=anytime&case=decaf$/);
  await expect(page.getByRole('button', { name: 'Case 2 of 2' })).toBeVisible();
  await expect(page.locator('.story__title')).toHaveText('Decaf');
  await page.getByRole('button', { name: /Log a job/ }).click();
  await tapeNote(page);
  await expect(page.getByRole('link', { name: /Next case/ })).toHaveCount(0); // the last has none
  await expect(page.getByRole('link', { name: 'Previous case: The coffee machine' })).toHaveAttribute(
    'href',
    new RegExp(`case=${COFFEE.id}`),
  );
});

test('a primer: the basics before the cases, with a way past it, no map, and “On to the cases” at its end', async ({ page }) => {
  // The demo pathway with a stand-in primer in front: the coffee machine, played as one.
  await page.route('**/v1/demo/hello/manifest.json', async (route) => {
    const manifest = await (await route.fetch()).json();
    manifest.cases.unshift({ ...manifest.cases[0], id: 'basics', title: 'The basics', kind: 'primer', tier: 'foundation' });
    await route.fulfill({ json: manifest });
  });
  await page.route('**/cases/basics.json', async (route) => {
    const file = await (await route.fetch({ url: route.request().url().replace('basics', COFFEE.id) })).json();
    await route.fulfill({ json: { ...file, id: 'basics', title: 'The basics', kind: 'primer' } });
  });
  await page.goto(`${PATHWAY}?case=basics`);
  await expect(page.locator('.story__title')).toHaveText('The basics');
  await expect(page.getByRole('link', { name: 'Already know this? Skip to the cases' })).toHaveAttribute(
    'href',
    new RegExp(`case=${COFFEE.id}`),
  );
  await expect(page.getByRole('button', { name: 'Map' })).toHaveCount(0);
  await expectNoAxeViolations(page);

  await page.getByRole('button', { name: /Log a job/ }).click();
  await tapeNote(page);
  await expect(page.getByRole('button', { name: 'Open the map' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Start again/ })).toBeVisible();
  await expect(page.getByRole('link', { name: 'On to the cases: The coffee machine' })).toBeVisible();
  await page.getByRole('button', { name: /Case 1 of 2/ }).click();
  await expect(page.getByRole('dialog').getByRole('listitem').first()).toContainText('The basics, before the cases · Done');
});

test('a pathway’s takeaways: in its list of cases, and after the ending of its last case', async ({ page }) => {
  const takeaways = [
    {
      text: 'Read the sign before you press the button.',
      refs: [{ title: 'The machine’s manual', url: 'https://example.org/' }],
    },
    { text: 'Report a fault through the proper channel.', refs: [] },
  ];
  await page.route('**/v1/demo/hello/manifest.json', async (route) => {
    const manifest = await (await route.fetch()).json();
    manifest.cases.push({ ...manifest.cases[0], id: 'decaf', title: 'Decaf' });
    await route.fulfill({ json: { ...manifest, takeaways } });
  });
  await page.route('**/cases/decaf.json', async (route) => {
    const file = await (await route.fetch({ url: route.request().url().replace('decaf', COFFEE.id) })).json();
    await route.fulfill({ json: { ...file, id: 'decaf', title: 'Decaf' } });
  });
  await open(page);
  await page.getByRole('button', { name: 'Case 1 of 2' }).click();
  const list = page.getByRole('dialog', { name: 'Hello, Casebook' });
  // Folded to one row, so whatever follows the takeaways stays in view; they open beneath it, and nothing above moves.
  await expect(list.getByRole('heading', { name: 'Key takeaways' })).toBeVisible();
  await expect(list.locator('.takeaways__text').first()).toBeHidden();
  await expect(list.getByRole('link', { name: /Print a summary/ })).toBeVisible();
  const tab = list.getByRole('button', { name: 'The 2 to remember' });
  await settled(page);
  const before = await tab.boundingBox();
  await tab.click();
  await expect(tab).toHaveAttribute('aria-expanded', 'true');
  await expect(list.locator('.takeaways__text')).toHaveText(takeaways.map((t) => t.text));
  await expect(list.getByRole('link', { name: /The machine’s manual/ })).toHaveAttribute('href', 'https://example.org/');
  expect((await tab.boundingBox())?.y).toBeCloseTo(before!.y, 0);
  await expectNoAxeViolations(page);
  await page.keyboard.press('Escape');

  // Not at the end of the first case: there is another to come.
  await page.getByRole('button', { name: /Log a job/ }).click();
  await tapeNote(page);
  await expect(page.locator('.now .takeaways')).toHaveCount(0);

  await page.getByRole('link', { name: 'Next case: Decaf' }).click();
  await page.getByRole('button', { name: /Log a job/ }).click();
  await tapeNote(page);
  const end = page.getByRole('region', { name: 'Key takeaways: Hello, Casebook' });
  await expect(end.getByRole('heading', { level: 2 })).toHaveText('Key takeaways: Hello, Casebook');
  await expect(end.locator('.takeaways__text')).toHaveText(takeaways.map((t) => t.text));
  // A gap between the last takeaway and the print button, not a reference chip touching it.
  const last = (await end.locator('.takeaways__list > li').last().boundingBox())!;
  const print = (await end.getByRole('link', { name: /Print a summary/ }).boundingBox())!;
  expect(print.y - (last.y + last.height)).toBeGreaterThanOrEqual(12);
  await expectNoAxeViolations(page);
});

test('Advanced cases at a pathway’s end: the takeaways first, then a quiet offer of them, never “Next case”', async ({
  page,
}) => {
  await page.route('**/v1/demo/hello/manifest.json', async (route) => {
    const manifest = await (await route.fetch()).json();
    manifest.cases.push({ ...manifest.cases[0], id: 'decaf', title: 'Decaf', tier: 'advanced' });
    await route.fulfill({ json: { ...manifest, takeaways: [{ text: 'Read the sign first.', refs: [] }] } });
  });
  await page.route('**/cases/decaf.json', async (route) => {
    const file = await (await route.fetch({ url: route.request().url().replace('decaf', COFFEE.id) })).json();
    await route.fulfill({ json: { ...file, id: 'decaf', title: 'Decaf' } });
  });
  await open(page);
  // The main run is one case long; the stretch sits apart in the list, after the takeaways.
  await page.getByRole('button', { name: 'Case 1 of 1' }).click();
  const list = page.getByRole('dialog', { name: 'Hello, Casebook' });
  await expect(list.getByRole('heading')).toContainText(['Key takeaways', 'Going further']);
  await expect(list.getByRole('list').last().getByRole('listitem')).toHaveText([/Decaf.*Not done yet/]);
  await expectNoAxeViolations(page);
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: /Log a job/ }).click();
  await tapeNote(page);
  await expect(page.getByRole('link', { name: /Next case/ })).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Key takeaways: Hello, Casebook' })).toBeVisible();
  const further = page.getByRole('region', { name: 'Going further' });
  await expect(further).toContainText('One harder case, if you would like more.');
  await expectNoAxeViolations(page);
  await further.getByRole('link', { name: 'Decaf' }).click();
  await expect(page).toHaveURL(/\?case=decaf$/);
  await expect(page.getByRole('button', { name: 'Going further 1 of 1' })).toBeVisible();

  // The stretch's last case ends quietly: no takeaways again, no offer.
  await page.getByRole('button', { name: /Log a job/ }).click();
  await tapeNote(page);
  await expect(page.getByRole('link', { name: 'Previous case: The coffee machine' })).toBeVisible();
  await expect(page.locator('.now .takeaways, .now .further')).toHaveCount(0);
});

test('exam practice comes after the takeaways and the stretch, and the stretch leads on to it', async ({ page }) => {
  await page.route('**/v1/demo/hello/manifest.json', async (route) => {
    const manifest = await (await route.fetch()).json();
    manifest.cases.push({ ...manifest.cases[0], id: 'decaf', title: 'Decaf', tier: 'advanced' });
    manifest.cases.push({ ...manifest.cases[0], id: 'drill', title: 'Drill', kind: 'practice' });
    await route.fulfill({ json: { ...manifest, takeaways: [{ text: 'Read the sign first.', refs: [] }] } });
  });
  for (const [id, title, kind] of [
    ['decaf', 'Decaf', 'case'],
    ['drill', 'Drill', 'practice'],
  ]) {
    await page.route(`**/cases/${id}.json`, async (route) => {
      const file = await (await route.fetch({ url: route.request().url().replace(id!, COFFEE.id) })).json();
      await route.fulfill({ json: { ...file, id, title, kind } });
    });
  }
  await open(page);
  await page.getByRole('button', { name: 'Case 1 of 1' }).click();
  const list = page.getByRole('dialog', { name: 'Hello, Casebook' });
  await expect(list.getByRole('heading')).toContainText(['Key takeaways', 'Going further', 'Exam practice']);
  await expect(list.getByRole('list').last().getByRole('listitem')).toHaveText([/Drill.*Not done yet/]);
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: /Log a job/ }).click();
  await tapeNote(page);
  const offers = page.locator('.now .further');
  await expect(offers.locator('h2')).toHaveText(['Going further', 'Exam practice']);
  await expect(page.getByRole('region', { name: 'Exam practice' }).getByRole('link', { name: 'Drill' })).toBeVisible();
  await expectNoAxeViolations(page);

  // The stretch's last case leads on to exam practice, which is a page: no map, and "Start again".
  await page.goto(`${PATHWAY}?case=decaf`);
  await page.getByRole('button', { name: /Log a job/ }).click();
  await tapeNote(page);
  await page.getByRole('link', { name: 'Exam practice: Drill' }).click();
  await expect(page).toHaveURL(/\?case=drill$/);
  await expect(page.getByRole('button', { name: 'Exam practice 1 of 1' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Map/ })).toHaveCount(0);
  await page.getByRole('button', { name: /Log a job/ }).click();
  await tapeNote(page);
  await expect(page.getByRole('button', { name: /Start again/ })).toBeVisible();
});

test('a pathway’s summary: takeaways, competencies and a reflection, printed with the learner’s words', async ({ page }) => {
  await page.route('**/v1/demo/hello/manifest.json', async (route) => {
    const manifest = await (await route.fetch()).json();
    await route.fulfill({
      json: {
        ...manifest,
        takeaways: [
          { text: 'Read the sign first.', refs: [{ title: 'The machine’s manual', url: 'https://example.org/manual' }] },
        ],
        frameworks: [
          {
            id: 'rps',
            prefix: 'RPS',
            name: 'Competency Framework for All Prescribers',
            citation: 'Royal Pharmaceutical Society, 2021',
            url: 'https://example.org/framework',
            competencies: [
              {
                code: 'RPS-7',
                item: '7',
                name: 'Prescribe safely',
                cases: [
                  { title: 'The coffee machine', statements: ['7.2', '7.6'] },
                  { title: 'Decaf', statements: ['7.1'] },
                ],
              },
              {
                code: 'RPS-10',
                item: '10',
                name: 'Prescribe as part of a team',
                cases: [{ title: 'The coffee machine', statements: [] }],
              },
            ],
          },
        ],
      },
    });
  });
  await open(page);
  await page.getByRole('button', { name: /Log a job/ }).click();
  await tapeNote(page);
  const link = page.getByRole('link', { name: /Print a summary/ });
  await expect(link).toHaveAttribute('href', /\/v1\/demo\/hello\/summary\/$/);
  await expect(link).toHaveAttribute('target', '_blank');

  await expect(page.getByRole('button', { name: 'Remind me to come back to this' })).toBeVisible();

  await page.goto((await link.getAttribute('href'))!);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hello, Casebook: summary');
  // For a CPD record: the time its cases take, as estimated (a 2-minute case, to the nearest 5).
  await expect(page.getByText('Learning time: about 5 minutes, Casebook’s estimate for its case.')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Key takeaways' })).toContainText(
    'Read the sign first.The machine’s manual: https://example.org/manual',
  );
  const competencies = page.getByRole('region', { name: 'Competencies practised' });
  // One line per competency: each case once, with the statements it cites.
  await expect(competencies).toContainText('7. Prescribe safelyIn: The coffee machine (RPS 7.2, 7.6); Decaf (RPS 7.1)');
  await expect(competencies).toContainText('10. Prescribe as part of a teamIn: The coffee machine');
  await expect(competencies).toContainText(
    'From the Competency Framework for All Prescribers (Royal Pharmaceutical Society, 2021)',
  );
  // The way to print comes at the end, after the reflection, where the learner finishes.
  const reflection = await page.getByRole('region', { name: 'My reflection' }).boundingBox();
  const printButton = await page.getByRole('button', { name: 'Print, or save as a PDF' }).boundingBox();
  expect(printButton!.y).toBeGreaterThan(reflection!.y + reflection!.height);
  // A reminder to come back, as a calendar file: nothing is sent, and the tab stays put as it opens.
  const remind = page.getByRole('button', { name: 'Remind me to come back to this' });
  await remind.scrollIntoViewIfNeeded();
  const before = (await remind.boundingBox())!.y;
  await remind.click();
  expect((await remind.boundingBox())!.y).toBe(before);
  const saving = page.waitForEvent('download');
  await page.getByRole('button', { name: 'All three' }).click();
  const download = await saving;
  expect(download.suggestedFilename()).toBe('casebook-hello.ics');
  const ics = readFileSync((await download.path())!, 'utf8').replace(/\r\n /g, '');
  expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(3);
  expect(ics).toContain('SUMMARY:Come back to Hello\\, Casebook (Casebook)');
  expect(ics).toContain(`URL:${new URL('v1/demo/hello/', test.info().project.use.baseURL)}\r\n`);
  await expect(page.getByRole('status').filter({ hasText: 'Saved casebook-hello.ics' })).toBeVisible();
  await page.getByRole('textbox', { name: 'Name' }).fill('A. Learner');
  const answer = page.getByRole('textbox', { name: 'What did I learn, or relearn?' });
  await answer.fill('Whose job it is.');
  await expectNoAxeViolations(page);

  // On paper: no buttons, and the learner's words as a paragraph, not a box that cuts them off.
  await page.emulateMedia({ media: 'print' });
  await expect(page.getByRole('button', { name: /Print/ })).toBeHidden();
  await expect(remind).toBeHidden();
  await expect(answer).toBeHidden();
  await expect(page.locator('.summary__printed').first()).toHaveText('Whose job it is.');
  await expect(page.locator('.summary__printed').first()).toBeVisible();
  await expect(page.locator('.summary__printed-name')).toHaveText('A. Learner');
  await expect(page.getByRole('textbox', { name: 'Name' })).toBeHidden();
});

test('?scope=case keeps to the one case, and an ending offers no next one', async ({ page }) => {
  await page.route('**/v1/demo/hello/manifest.json', async (route) => {
    const manifest = await (await route.fetch()).json();
    manifest.cases.push({ ...manifest.cases[0], id: 'decaf', title: 'Decaf' });
    await route.fulfill({ json: manifest });
  });
  await open(page, '?scope=case');
  await expect(page.getByRole('button', { name: /^Case \d of/ })).toHaveCount(0);
  // The embed code keeps to it too, by the case's own address, unless the tutor opens it up.
  await page.getByRole('button', { name: 'Settings' }).click();
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await settings.getByRole('button', { name: 'Embed this case' }).click();
  const code = settings.getByRole('textbox', { name: 'Embed code' });
  await expect(code).toHaveValue(new RegExp(`/casebook/${COFFEE.id}/"`));
  await settings.getByRole('radio', { name: 'All 2 in Hello, Casebook, starting here' }).check();
  await expect(code).toHaveValue(new RegExp(`/v1/demo/hello/\\?case=${COFFEE.id}"`));
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Log a job with Estates' }).click();
  await tapeNote(page);
  await expect(page.getByRole('button', { name: 'Play again' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Next case/ })).toHaveCount(0);
});
