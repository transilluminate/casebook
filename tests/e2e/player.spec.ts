/** The player's features, end to end: tags, rewind, the map, case notes, reader settings and shortcuts. */
import { expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { compileInk, storyMap } from '../../scripts/lib/ink.ts';
import { PATHWAY, VINEGAR, expectNoAxeViolations, open, passage, prescribe, tapeNote, test } from './helpers.ts';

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

  await page.reload(); // another day, another ending
  await page.getByRole('button', { name: /Log a job/ }).click();
  await tapeNote(page);
  const done = () => page.evaluate(() => JSON.parse(localStorage.getItem('casebook:done')!)['coffee-machine']);
  await expect.poll(done).toHaveLength(2);
});

test('by default, rewind opens only once an ending is reached', async ({ page }) => {
  await open(page);
  await page.keyboard.press('1'); // press the button
  await expect(passage(page, 2)).toBeFocused();
  await page.keyboard.press('r');
  await expect(passage(page, 2)).toBeVisible(); // nothing undone
  await expect(page.getByRole('button', { name: /Choose again/ })).toHaveCount(0);

  await page.keyboard.press('3'); // log a job with Estates
  await tapeNote(page);
  await expect(page.getByRole('button', { name: 'Play again' })).toBeVisible();
  const again = page.getByRole('button', { name: /Choose again from here, instead of: Press the big button/ });
  await again.click();
  await expect(passage(page, 2)).toHaveCount(0);
  await expect(passage(page, 1)).toBeFocused();
  await expect(page.getByRole('button', { name: /Read the laminated instructions/ })).toBeVisible();
});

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
    const file = await (await route.fetch({ url: route.request().url().replace('decaf', 'coffee-machine') })).json();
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
    /case=coffee-machine/,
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
    const file = await (await route.fetch({ url: route.request().url().replace('basics', 'coffee-machine') })).json();
    await route.fulfill({ json: { ...file, id: 'basics', title: 'The basics', kind: 'primer' } });
  });
  await page.goto(`${PATHWAY}?case=basics`);
  await expect(page.locator('.story__title')).toHaveText('The basics');
  await expect(page.getByRole('link', { name: 'Already know this? Skip to the cases' })).toHaveAttribute(
    'href',
    /case=coffee-machine/,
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
    const file = await (await route.fetch({ url: route.request().url().replace('decaf', 'coffee-machine') })).json();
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
    const file = await (await route.fetch({ url: route.request().url().replace('decaf', 'coffee-machine') })).json();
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
      const file = await (await route.fetch({ url: route.request().url().replace(id!, 'coffee-machine') })).json();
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

test('a quiz: every question on one page, Submit once all are answered, then marks in place without a jump', async ({ page }) => {
  await page.route('**/cases/coffee-machine.json', async (route) => {
    const file = await (await route.fetch()).json();
    file.refs.manual = { title: 'The manual', url: 'https://example.org/manual' };
    const options = (best: string, other: string, harm: string) => [
      { text: best, best: true, harmful: false, why: `${best} is best.` },
      { text: other, best: false, harmful: false, why: `${other} is not the best.` },
      { text: harm, best: false, harmful: true, why: `${harm} would do harm.` },
    ];
    file.quizzes = {
      check: {
        title: 'Check yourself',
        ask: 'Choose the best answer to each.',
        questions: [
          { ask: 'What does DESCALE mean?', bnf: null, refs: ['manual'], options: options('Limescale', 'Coffee', 'Kick it') },
          { ask: 'Who fixes it?', bnf: 'machines: who to call', refs: [], options: options('Estates', 'You', 'A hammer') },
        ],
      },
    };
    // The opening scene's quip becomes the quiz.
    const text = JSON.stringify(file).replace('"#","^quip"', '"#","^quiz: check"');
    await route.fulfill({ contentType: 'application/json', body: text });
  });
  await page.goto(PATHWAY);
  const quiz = page.locator('.now').getByRole('form', { name: 'Check yourself' });
  await expect(quiz.getByRole('group')).toHaveCount(2);
  await expect(page.getByRole('button', { name: /Press the big button/ })).toHaveCount(0); // the choices wait
  await expect(quiz.getByRole('link', { name: /BNF/ })).toHaveAttribute('href', 'https://bnf.nice.org.uk/');
  const submit = quiz.getByRole('button', { name: 'Submit' });
  await expect(submit).toBeDisabled();
  await quiz.getByRole('radio', { name: 'Kick it' }).check();
  await expect(quiz).toContainText('1 of 2 answered.');
  await expect(submit).toBeDisabled();
  await quiz.getByRole('radio', { name: 'Estates' }).check();
  await expect(submit).toBeEnabled();
  await expectNoAxeViolations(page);

  const row = quiz.locator('.pick__done');
  await submit.scrollIntoViewIfNeeded();
  const before = (await row.boundingBox())!.y;
  await submit.click();
  const score = quiz.getByText(
    '1 of 2. You chose the best answer to one of the two questions, and one answer that would do harm.',
  );
  await expect(score).toBeFocused();
  expect(Math.abs((await row.boundingBox())!.y - before)).toBeLessThan(2); // where Submit was: nothing jumped
  await expect(quiz.getByRole('group', { name: /What does DESCALE mean/ })).toContainText('Not the best answer');
  await expect(quiz).toContainText('Your answer: harmful');
  await expect(quiz).toContainText('The best answer');
  await expect(quiz).toContainText('Your answer: the best');
  await expect(quiz).toContainText('Coffee is not the best.');
  await expect(quiz.getByRole('link', { name: /The manual/ })).toBeVisible();
  await expect(quiz.getByRole('radio', { name: 'Kick it' })).toBeChecked();
  await expect(page.getByRole('button', { name: /Press the big button/ })).toBeVisible();
  await expectNoAxeViolations(page);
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
                number: 7,
                name: 'Prescribe safely',
                cases: [
                  { title: 'The coffee machine', statements: ['7.2', '7.6'] },
                  { title: 'Decaf', statements: ['7.1'] },
                ],
              },
              {
                code: 'RPS-10',
                number: 10,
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

test('Settings: tutors and authors can save a reminder before a case’s clinical review lapses', async ({ page }) => {
  await page.route('**/v1/demo/hello/manifest.json', async (route) => {
    const manifest = await (await route.fetch()).json();
    manifest.cases.push({ ...manifest.cases[0], id: 'decaf', title: 'Decaf', review_due: '2028-03-01' });
    await route.fulfill({ json: manifest });
  });
  await open(page);
  await page.getByRole('button', { name: 'Settings' }).click();
  const settings = page.getByRole('dialog', { name: 'Settings' });
  const tools = settings.getByRole('region', { name: 'For tutors and authors' });
  await expect(tools.getByRole('button', { name: 'Embed this case' })).toBeVisible();
  await tools.getByRole('button', { name: 'Review reminder' }).click();
  await expect(tools).toContainText('This case’s clinical review lapses on 16 December 2027.');
  const save = async () => {
    const saving = page.waitForEvent('download');
    await tools.getByRole('button', { name: 'Add to my calendar' }).click();
    const download = await saving;
    return { name: download.suggestedFilename(), ics: readFileSync((await download.path())!, 'utf8').replace(/\r\n /g, '') };
  };
  // A month ahead, so there is time to do it.
  const one = await save();
  expect(one.name).toBe('casebook-review-coffee-machine.ics');
  expect(one.ics).toContain('DTSTART;VALUE=DATE:20271116');
  expect(one.ics).toContain('SUMMARY:Start the clinical review of The coffee machine (Casebook)');
  expect(one.ics).toContain('UID:review-coffee-machine-2027-12-16@casebook');
  await tools.getByRole('radio', { name: 'All 2 reviewed cases in Hello, Casebook' }).check();
  const all = await save();
  expect(all.name).toBe('casebook-reviews.ics');
  expect(all.ics).toContain('DTSTART;VALUE=DATE:20280131');
  await expect(tools.getByRole('status')).toHaveText('Saved. Open the file to add 2 reminders to your calendar.');
  // With less than a month to go, the time to start is today.
  await page.clock.setFixedTime(new Date('2027-12-10T12:00:00'));
  await tools.getByRole('radio', { name: 'This case' }).check();
  expect((await save()).ics).toContain('DTSTART;VALUE=DATE:20271210');
  await expectNoAxeViolations(page);
});

test('?scope=case keeps to the one case, and an ending offers no next one', async ({ page }) => {
  await page.route('**/v1/demo/hello/manifest.json', async (route) => {
    const manifest = await (await route.fetch()).json();
    manifest.cases.push({ ...manifest.cases[0], id: 'decaf', title: 'Decaf' });
    await route.fulfill({ json: manifest });
  });
  await open(page, '?scope=case');
  await expect(page.getByRole('button', { name: /^Case \d of/ })).toHaveCount(0);
  // The embed code keeps to it too, unless the tutor opens it up.
  await page.getByRole('button', { name: 'Settings' }).click();
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await settings.getByRole('button', { name: 'Embed this case' }).click();
  const code = settings.getByRole('textbox', { name: 'Embed code' });
  await expect(code).toHaveValue(/&scope=case"/);
  await settings.getByRole('radio', { name: 'All 2 in Hello, Casebook, starting here' }).check();
  await expect(code).not.toHaveValue(/scope=/);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Log a job with Estates' }).click();
  await tapeNote(page);
  await expect(page.getByRole('button', { name: 'Play again' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Next case/ })).toHaveCount(0);
});

test('?rewind=anytime lets a group step back mid-case; R undoes the last choice', async ({ page }) => {
  await open(page, '?rewind=anytime');
  await page.keyboard.press('2');
  await expect(page.getByRole('button', { name: /Choose again/ })).toBeVisible();
  await page.keyboard.press('r');
  await expect(passage(page, 2)).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Press the big button/ })).toBeVisible();
});

test('?rewind=off never offers rewind, even after an ending', async ({ page }) => {
  await open(page, '?rewind=off');
  await page.keyboard.press('3');
  await tapeNote(page);
  await expect(page.getByRole('button', { name: 'Play again' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Choose again/ })).toHaveCount(0);
  await page.keyboard.press('r');
  await expect(page.getByRole('button', { name: 'Play again' })).toBeVisible();
});

test('the map reveals scenes as they are explored, opens with M and closes with Escape', async ({ page }) => {
  await open(page);
  await page.keyboard.press('m');
  const map = page.getByRole('dialog', { name: 'Map', exact: true });
  await expect(map).toBeVisible();
  await expect(map).toContainText('1 of 10 scenes, 0 of 3 endings found.');
  await expectNoAxeViolations(page);
  await page.keyboard.press('Escape');
  await expect(map).toBeHidden();

  await page.keyboard.press('3');
  await tapeNote(page);
  await page.getByRole('button', { name: 'Open the map' }).click();
  await expect(map).toContainText('4 of 10 scenes, 1 of 3 endings found.');
  await map.getByText('As a list').click();
  await expect(map.getByText('(ending: Referred)')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Open the map' })).toBeFocused();
});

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

test('reader settings apply at once and are remembered', async ({ page }) => {
  await open(page);
  await expect(page.getByText('It has said this since March.')).toBeVisible();
  await page.getByRole('button', { name: 'Settings' }).click();
  const dialog = page.getByRole('dialog', { name: 'Settings', exact: true });
  await expectNoAxeViolations(page);
  await dialog.getByLabel('Hide jokes and flavour text').check();
  await dialog.getByLabel('Dark').check();
  await dialog.getByLabel('Larger').check();
  await page.keyboard.press('Escape');
  await expect(page.getByText('It has said this since March.')).toHaveCount(0);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  await page.reload();
  await expect(page.getByRole('button', { name: /Press the big button/ })).toBeVisible();
  await expect(page.getByText('It has said this since March.')).toHaveCount(0);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--text-scale'))).toBe('1.3');
  await expectNoAxeViolations(page);
});

test('single-key shortcuts can be switched off (WCAG 2.1.4)', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByLabel('Single-key shortcuts').uncheck();
  await page.keyboard.press('Escape');
  await expect(page.getByText('Number keys choose')).toHaveCount(0);
  await page.locator('body').press('1');
  await page.locator('body').press('m');
  await expect(passage(page, 2)).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('keyboard focus is never hidden behind the player chrome', async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 600 });
  await open(page);
  await page.keyboard.press('2');
  await page.keyboard.press('Tab');
  const focused = page.locator(':focus');
  await expect(focused).toBeInViewport();
});

test('a report can ask for a guess first; the options stay put and say what they were, and the notes wait', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await open(page);
  await page.keyboard.press('2'); // the instructions, with the last service check
  const notes = page.getByRole('complementary', { name: 'Case notes' });
  const tab = passage(page, 2).getByRole('button', { name: /Last service check/ });
  await expect(tab).toHaveAttribute('aria-expanded', 'true'); // open on its question
  const guess = passage(page, 2).getByRole('group', { name: /has the limescale got better or worse/ });
  await expect(guess.getByRole('button')).toHaveText(['Worse', 'About the same', 'Better', 'Just show me']);
  await expect(passage(page, 2).getByText('Casebook General Hospital · Estates')).toHaveCount(0);
  await expect(notes.getByRole('button', { name: /Last service check/ })).toHaveCount(0);
  await expectNoAxeViolations(page);

  await guess.getByRole('button', { name: 'About the same' }).click();
  const outcome = passage(page, 2).locator('.predict--answered');
  await expect(outcome).toBeFocused();
  await expect(outcome).toContainText('You guessed About the same. The answer: Worse.');
  await expect(outcome.locator('.predict__option--guess')).toHaveText('About the sameyour guess');
  await expect(outcome.locator('.predict__option--answer')).toHaveText('Worseanswer');
  await expect(outcome).toContainText('nobody has descaled it since March');
  await expect(passage(page, 2).getByText('Casebook General Hospital · Estates')).toBeVisible();
  await expect(notes.getByRole('button', { name: /Last service check/ })).toBeVisible();
  await expectNoAxeViolations(page);

  // Playing again clears the guess; skipping still shows the answer.
  await page.keyboard.press('1'); // log a job with Estates
  await tapeNote(page);
  await page.getByRole('button', { name: 'Play again' }).click();
  await page.keyboard.press('2');
  await passage(page, 2).getByRole('button', { name: 'Just show me' }).click();
  await expect(passage(page, 2).locator('.predict--answered')).toContainText("You didn't guess. The answer: Worse.");
  await expect(passage(page, 2).locator('.predict__option--guess')).toHaveCount(0);
});

test('a report is a slip that unrolls into a printout, flags in words, and stays in the case notes', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await open(page);
  await page.keyboard.press('2'); // the instructions, with the last service check
  await passage(page, 2).getByRole('button', { name: 'Worse' }).click();
  const slip = passage(page, 2).getByRole('button', { name: /Last service check/ });
  await expect(slip).toHaveAttribute('aria-expanded', 'true');
  await expect(passage(page, 2).locator('.predict--answered')).toContainText('You guessed Worse: right.');
  await slip.click();
  await expect(slip).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByText('Casebook General Hospital · Estates')).toBeHidden();

  await slip.click();
  await expect(slip).toHaveAttribute('aria-expanded', 'true');
  const report = passage(page, 2).locator('.report');
  await expect(report.getByText('Casebook General Hospital · Estates')).toBeVisible();
  await expect(report.getByText('Coffee machine, staff room')).toBeVisible();
  await expect(report.getByRole('row', { name: /Hardness 310 high ppm <150 290 high/ })).toBeVisible();
  await expect(report.getByRole('row', { name: /Limescale 2.9 high mm <0.5 1.2 high/ })).toBeVisible();
  await expect(report.getByRole('row')).toHaveCount(4); // headings, a section and two results: only what the question needs
  await expectNoAxeViolations(page);

  // Microbiology on the vinegar ending: sensitivities say their letter's meaning.
  await prescribe(page, VINEGAR);
  await passage(page, 4)
    .getByRole('button', { name: /Drip tray swab/ })
    .click();
  await expect(passage(page, 4).getByRole('row', { name: /A firm hand resistant/ })).toBeVisible();

  const notes = page.getByRole('complementary', { name: 'Case notes' });
  await notes.getByRole('button', { name: /Last service check/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Last service check' });
  await expect(dialog.getByRole('row', { name: /Limescale 2.9 high/ })).toBeVisible();
  await expectNoAxeViolations(page);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(notes.getByRole('button', { name: /Last service check/ })).toBeFocused();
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

test('the debrief lines up what the learner did with each medicine against an expert, and says why', async ({ page }) => {
  await open(page);
  await page.keyboard.press('2');
  await prescribe(page, VINEGAR); // descale it with the vinegar
  const compare = page.locator('.now').getByRole('region', { name: 'Your medicines beside an expert’s' });
  await expect(compare.getByText('The same as an expert for 4 of 6.')).toBeVisible();
  const vinegar = compare.getByRole('rowgroup').filter({ hasText: 'White vinegar' });
  await expect(vinegar.getByRole('rowheader')).toHaveText('White vinegarDifferent');
  // Read across: the column headings name each cell.
  await expect(vinegar.getByRole('cell').nth(0)).toHaveText('Started, one bottle once');
  await expect(vinegar.getByRole('cell').nth(1)).toHaveText('Not started');
  await expect(vinegar.getByRole('cell').nth(2)).toHaveText('It is on the allergy list.');
  await expect(compare).toContainText('You and an expert both left these alone: Water filter and Milk system cleaner.');
  await expectNoAxeViolations(page);

  await page.keyboard.press('r'); // back to the pad
  await page.keyboard.press('r'); // back to the decision
  await page.keyboard.press('1'); // Estates, as the instructions say
  await tapeNote(page);
  await expect(page.locator('.now').getByText('The same as an expert for 6 of 6.')).toBeVisible();
});

test('story text can be bold, even inside a word, or italic; anything else shows as typed', async ({ page }) => {
  await page.route('**/cases/coffee-machine.json', async (route) => {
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
  await page.route('**/cases/coffee-machine.json', async (route) => {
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

test('a pathway step can list in its caption, toggle each blocker on in order, and show a helper beside the chain', async ({
  page,
}) => {
  await page.route('**/cases/coffee-machine.json', async (route) => {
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
  await page.route('**/cases/coffee-machine.json', async (route) => {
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

test('a tall diagram scales down to fit the screen, its buttons right under it, and holds its size when they are pressed', async ({
  page,
}) => {
  await page.route('**/cases/coffee-machine.json', async (route) => {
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

test('a brake sits faint at rest; a drug that boosts it holds its target back, and everything after fades', async ({ page }) => {
  await page.route('**/cases/coffee-machine.json', async (route) => {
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
});

test('a wide map gets a wider dialog where the screen has room, and scrolls sideways only where it has not', async ({ page }) => {
  // The demo's map with six more scenes off the start: wider than the usual dialog.
  await page.route('**/cases/coffee-machine.json', async (route) => {
    const file = await (await route.fetch()).json();
    for (let i = 1; i <= 6; i++) {
      file.map.nodes.push({ id: `extra-${i}`, label: `Extra ${i}`, outcomes: [] });
      file.map.edges.push([file.map.start, `extra-${i}`]);
    }
    await route.fulfill({ json: file });
  });
  const sideways = async () => {
    await page.keyboard.press('m');
    const map = page.getByRole('dialog', { name: 'Map', exact: true });
    await expect(map).toBeVisible();
    const scroll = map.locator('.map__scroll');
    const over = await scroll.evaluate((el) => el.scrollWidth - el.clientWidth);
    await page.keyboard.press('Escape');
    return over;
  };
  await page.setViewportSize({ width: 1600, height: 900 });
  await open(page);
  expect(await sideways()).toBe(0);
  await page.setViewportSize({ width: 390, height: 800 });
  await open(page);
  expect(await sideways()).toBeGreaterThan(0); // a phone can't fit it: it scrolls, and the list says the same
});

test('searching for the medicine: matches as you type, and no path for one the case does not cover', async ({ page }) => {
  // The demo's pad, made searchable, with a stand-in list of medicines: no real case needs to be published for this.
  await page.route('**/cases/coffee-machine.json', async (route) => {
    const file = await (await route.fetch()).json();
    file.prescriptions.descale.searchable = true;
    file.prescriptions.descale.equivalents = { 'White vinegar capsules': 'White vinegar' };
    file.formulary = 'formulary/test.json';
    await route.fulfill({ json: file });
  });
  await page.route('**/formulary/test.json', (route) =>
    route.fulfill({
      json: ['Bleach', 'Descaler tablets', 'Washing-up liquid', 'White vinegar', 'White vinegar capsules', 'White spirit'],
    }),
  );
  await open(page, '?tier=core'); // core searches by default
  await page.keyboard.press('2');
  await page
    .locator('.now')
    .getByRole('button', { name: /Write it up yourself/ })
    .click();
  const pad = page.locator('.now form.rx');
  const box = pad.getByRole('combobox', { name: 'Medicine' });
  await expect(pad.getByRole('radio', { name: 'White vinegar' })).toHaveCount(0); // no list to pick from
  await expect(pad.getByRole('group', { name: 'Dose' })).toHaveAttribute('disabled'); // waits for a medicine the case knows
  // dm+d is credited on the Sources and licences page, linked from every page's footer, out of the pad's way.
  await expect(pad).not.toContainText('Dictionary of Medicines');
  await expect(page.locator('.site-footer').getByRole('link', { name: 'Sources and licences' })).toBeVisible();

  await box.fill('white');
  const matches = pad.getByRole('listbox', { name: 'Matching medicines' });
  await expect(matches.getByRole('option')).toHaveText(['White spirit', 'White vinegar', 'White vinegar capsules']);
  await expectNoAxeViolations(page);
  await box.press('ArrowDown');
  await expect(box).toHaveAttribute('aria-activedescendant', /-1$/);
  await box.press('Enter');
  await expect(box).toHaveValue('White vinegar');
  await expect(matches).toBeHidden();
  await pad.getByRole('radio', { name: 'one bottle', exact: true }).click();

  await box.fill('bleach');
  await matches.getByRole('option', { name: 'Bleach' }).click();
  await expect(pad.locator('.rx__off-piste')).toHaveText(
    'No path for Bleach in this case. It may be right or wrong: talk it over with your tutor. Choose another to carry on (hint: this case has a path for White vinegar, Descaler tablets or Washing-up liquid).',
  );
  await expect(pad.getByRole('group', { name: 'Dose' })).toHaveAttribute('disabled');
  await expect(pad.getByRole('group', { name: 'Dose' })).toContainText('Choose a medicine first');
  await expectNoAxeViolations(page);

  // Another form of a medicine on the pad, equivalent to it, is on the pad too.
  await box.fill('vinegar caps');
  await box.press('Enter');
  await expect(box).toHaveValue('White vinegar capsules');
  await expect(pad.locator('.rx__off-piste')).toHaveCount(0);
  await expect(pad.getByRole('group', { name: 'Dose' })).not.toHaveAttribute('disabled');
  await expect(pad.getByRole('radio', { name: 'one bottle', exact: true })).toBeVisible();

  await box.fill('vinegar');
  await box.press('Enter');
  await pad.getByRole('radio', { name: 'one bottle', exact: true }).click();
  await pad.getByRole('radio', { name: 'once', exact: true }).click();
  await pad.getByRole('button', { name: 'Sign the prescription' }).click();
  await pad.getByRole('button', { name: 'Issue it' }).click();
  await expect(page.locator('.now')).toContainText(/vinegar/i);
});

test('at foundation, or with medicines=list, the pad keeps its own list', async ({ page }) => {
  await page.route('**/cases/coffee-machine.json', async (route) => {
    const file = await (await route.fetch()).json();
    file.prescriptions.descale.searchable = true;
    file.formulary = 'formulary/test.json';
    await route.fulfill({ json: file });
  });
  await open(page, '?tier=core&medicines=list');
  await page.keyboard.press('2');
  await page
    .locator('.now')
    .getByRole('button', { name: /Write it up yourself/ })
    .click();
  await expect(page.locator('.now form.rx').getByRole('radio', { name: 'White vinegar' })).toBeVisible();
  await expect(page.locator('.now form.rx').getByRole('combobox')).toHaveCount(0);
  await expect(page.locator('.site-footer')).not.toContainText('dm+d'); // nothing searched, nothing to credit
});

test('the prescription pad: its own scene, every option in view, signed then issued to take the matching branch', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await open(page, '?rewind=anytime');
  await page.keyboard.press('2'); // the instructions
  await expect(page.locator('.stages')).toHaveText(/2 of 6.*Decision/);
  await expect(passage(page, 2).locator('form.rx')).toHaveCount(0); // deciding comes first
  await page.keyboard.press('2'); // write it up yourself
  await expect(page.locator('.stages')).toHaveText(/3 of 6.*Prescribing/);
  const pad = passage(page, 3).getByRole('form', { name: 'Prescription: Descaling' });
  await expect(pad).toContainText('Coffee machine, staff room');
  // Allergies are for checking in the case notes, as in most e-prescribing systems.
  await expect(pad).not.toContainText('Allergies');
  await expect(pad.getByRole('group', { name: 'Dose' })).toContainText('Choose a medicine first');
  // The pad's outcomes are never buttons, and nothing else is offered beside it.
  await expect(passage(page, 3).getByRole('navigation', { name: 'Your choices' })).toHaveCount(0);
  // Its tab folds it away and back.
  const tab = passage(page, 3).getByRole('button', { name: 'Prescription: Descaling' });
  await tab.click();
  await expect(tab).toHaveAttribute('aria-expanded', 'false');
  await expect(pad).toBeHidden();
  await tab.click();
  await expect(pad).toBeVisible();

  await pad.getByRole('button', { name: 'Sign the prescription' }).click();
  await expect(pad.getByRole('status')).toHaveText('Choose the medicine, dose, how often first.');
  await pad.getByRole('radio', { name: 'Descaler tablets', exact: true }).click();
  await expect(pad.getByRole('group', { name: 'Dose' }).getByRole('radio')).toHaveCount(2);
  await pad.getByRole('radio', { name: '4 tablets', exact: true }).click();
  await pad.getByRole('radio', { name: 'White vinegar', exact: true }).click(); // a different medicine clears a dose that no longer fits
  await expect(pad.getByRole('group', { name: 'Dose' }).getByRole('radio', { checked: true })).toHaveCount(0);
  await expectNoAxeViolations(page);

  // Signed, it locks and waits: a moment to look it over, or tear it up.
  await pad.getByRole('radio', { name: 'Descaler tablets', exact: true }).click();
  await pad.getByRole('radio', { name: '4 tablets', exact: true }).click();
  await pad.getByRole('radio', { name: 'once', exact: true }).click();
  await pad.getByRole('button', { name: 'Sign the prescription' }).click();
  const issue = pad.getByRole('button', { name: 'Issue it' });
  await expect(issue).toBeFocused();
  await expect(pad.getByRole('radio', { name: '1 tablet', exact: true })).toBeDisabled();
  await expect(passage(page, 4)).toHaveCount(0);
  await expectNoAxeViolations(page);
  await pad.getByRole('button', { name: 'Tear it up' }).click();
  await expect(pad.getByRole('button', { name: 'Sign the prescription' })).toBeFocused();
  await pad.getByRole('radio', { name: '1 tablet', exact: true }).click();
  await pad.getByRole('button', { name: 'Sign the prescription' }).click();
  await expect(issue).toBeFocused();
  await page.keyboard.press('Enter'); // issue it

  await expect(passage(page, 4)).toContainText('Right product, right dose');
  await expect(page.getByText('You chose: Prescribed Descaler tablets 1 tablet once')).toBeAttached();
  const meds = page.getByRole('complementary', { name: 'Case notes' }).getByRole('region', { name: 'Medicines' });
  await expect(meds.getByRole('listitem').first()).toHaveText(
    /Descaler tablets\s*Changed.*1 tablet once\s*was 1 tablet every month/,
  );

  // In the story so far, the issued pad stays as written.
  await page.getByRole('button', { name: /You chose: Prescribed Descaler tablets/ }).click();
  const signed = page.locator('#step-3').getByRole('form', { name: 'Prescription: Descaling' });
  await expect(signed).toContainText('Signed and issued');
  await expect(signed.getByRole('radio', { checked: true })).toHaveCount(3);
  await expectNoAxeViolations(page);

  // Rewinding unsigns it, and takes it off the chart.
  await page.getByRole('button', { name: /Choose again from here, instead of: Prescribed/ }).click();
  await expect(passage(page, 3).getByRole('button', { name: 'Sign the prescription' })).toBeVisible();
  await expect(meds).toHaveCount(0); // the record was never opened, so only changes showed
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

test('signing writes a quick signature, which stays on the issued pad', async ({ page }) => {
  await open(page);
  await page.keyboard.press('2');
  await page.keyboard.press('2'); // write it up yourself
  const pad = page.locator('.now form.rx');
  for (const p of ['Descaler tablets', '1 tablet', 'once']) await pad.getByRole('radio', { name: p, exact: true }).click();
  const sign = pad.getByRole('button', { name: 'Sign the prescription' });
  await expect(pad.getByRole('button', { name: 'Issue it' })).toBeDisabled(); // there, waiting for the signature
  const at = await sign.boundingBox();
  await sign.click();
  await expect(pad.locator('.signature--drawing')).toBeVisible();
  await expect(sign).toBeDisabled();
  expect(await sign.boundingBox()).toEqual(at); // one row, in order: nothing moves
  await pad.getByRole('button', { name: 'Issue it' }).click();
  await expect(passage(page, 4)).toContainText('Right product, right dose');
  await page.getByRole('button', { name: /You chose: Prescribed Descaler tablets/ }).click();
  await expect(page.locator('#step-3 .signature')).toBeVisible();
  await expect(page.locator('#step-3 .signature--drawing')).toHaveCount(0);
});

test('with motion reduced, the signature is simply there', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  await page.keyboard.press('2');
  await page.keyboard.press('2'); // write it up yourself
  const pad = page.locator('.now form.rx');
  for (const p of ['Descaler tablets', '1 tablet', 'once']) await pad.getByRole('radio', { name: p, exact: true }).click();
  await pad.getByRole('button', { name: 'Sign the prescription' }).click();
  await expect(pad.locator('.signature')).toBeVisible();
  await expect(page.locator('.signature--drawing')).toHaveCount(0);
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

test('a pick list: tick up to three, Done, and each option sits beside an expert’s view before the story goes on', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 560 }); // short, so the expert's view runs past the bottom
  await open(page);
  await page.keyboard.press('3'); // log a job with Estates
  const note = page.locator('.now').getByRole('form', { name: 'A note for the machine' });
  await expect(note.getByText('What goes on the note? Choose the three that matter most.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tape it to the machine' })).toHaveCount(0); // not until Done
  await note.getByRole('button', { name: 'Done' }).click();
  await expect(note.getByRole('status')).toHaveText('Tick at least one first.');
  await expectNoAxeViolations(page);

  for (const name of [/Out of order/, /Press the big button/, /Your name and the date/])
    await note.getByRole('checkbox', { name }).check();
  await expect(note.getByText('Choose up to 3: 3 chosen.')).toBeVisible();
  await expect(note.getByRole('checkbox', { name: /Reported to Estates/ })).toBeDisabled();
  const height = (await note.boundingBox())!.height;
  await note.getByRole('checkbox', { name: /Press the big button/ }).uncheck();
  await note.getByRole('checkbox', { name: /Reported to Estates/ }).check();
  expect((await note.boundingBox())!.height).toBe(height); // ticking moves nothing
  const done = note.getByRole('button', { name: 'Done' });
  await done.scrollIntoViewIfNeeded();
  const top = (await note.boundingBox())!.y;
  await done.click();

  await expect(note.getByText('You included all 3 essentials, and nothing harmful.')).toBeFocused();
  expect((await note.boundingBox())!.y).toBe(top); // the list grows downwards; the page doesn't jump to the summary
  const vinegar = note.getByRole('listitem').filter({ hasText: 'vinegar' });
  await expect(vinegar).toContainText('Harmful');
  await expect(vinegar).toContainText('Vinegar is on its allergy list.');
  await expect(note.getByRole('listitem').filter({ hasText: 'Reported to Estates' })).toContainText('Essential');
  await expect(note.getByRole('checkbox', { name: /Out of order/ })).toBeDisabled();
  await expectNoAxeViolations(page);

  await page.getByRole('button', { name: 'Tape it to the machine' }).click();
  await expect(page.locator('.now')).toContainText('Thanks for reporting this through the proper channel.');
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

test('a calculator: the learner gives their answer, sees the working and the trap it matches, then the story goes on', async ({
  page,
}) => {
  // The demo case, given a story with a calculator: no clinical case needs publishing for this.
  const source = [
    'VAR crcl = 0',
    'Work out her creatinine clearance. # widget: crcl',
    '* [Choose a dose] You made it {crcl} mL/min.',
    '  -> END',
  ].join('\n');
  const ink = compileInk(source, 'test.ink').json!;
  await page.route('**/cases/coffee-machine.json', async (route) => {
    const file = await (await route.fetch()).json();
    await route.fulfill({
      json: {
        ...file,
        ink,
        map: storyMap(ink, source),
        stages: [],
        calculators: {
          crcl: {
            formula: 'cockcroft-gault',
            title: 'Creatinine clearance (Cockcroft–Gault)',
            age: 78,
            sex: 'F',
            weight: 52,
            height: null,
            ideal: null,
            creatinine: 112,
            egfr: 48,
            use: 'actual',
            why: null,
          },
        },
      },
    });
  });
  await page.goto(PATHWAY);
  const calc = page.locator('.now').getByRole('form', { name: 'Creatinine clearance (Cockcroft–Gault)' });
  await expect(calc).toBeVisible();
  await expect(page.getByRole('button', { name: 'Choose a dose' })).toHaveCount(0); // the story waits
  await expectNoAxeViolations(page);
  const answer = calc.getByRole('textbox', { name: 'Your answer, worked out from the case' });
  // Sized for its result from the start: checking, or a problem, moves nothing below it.
  const height = async () => Math.round((await calc.boundingBox())!.height);
  const before = await height();
  await calc.getByRole('button', { name: 'Check my answer' }).click();
  await expect(calc.getByRole('status')).toHaveText('Enter your answer as a number.');
  expect(await height()).toBe(before);
  await answer.fill('48'); // the eGFR
  await calc.getByRole('button', { name: 'Check my answer' }).click();
  await expect(calc).toContainText('That is the eGFR (48), not the creatinine clearance.');
  await expect(calc).toContainText('With the case’s values: (140 − 78) × 52 × 1.04 ÷ 112 = 30 mL/min');
  await expect(answer).toBeDisabled();
  await expect(calc.locator('.calc__result:not(.calc__ghost)')).toBeFocused(); // the box it was typed in is off now
  expect(await height()).toBe(before);
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'Choose a dose' }).click();
  await expect(page.getByText('You made it 48 mL/min.')).toBeVisible();
});

test('the case notes’ references start folded: long, and in places they give the answer away', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.route('**/cases/coffee-machine.json', async (route) => {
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
