/**
 * The showcase (pathways/demo/showcase.yaml): every building block, one case each. Each opens, shows its block, and
 * passes axe, so a change to a block shows up here first. On the drafts server until the showcase is published.
 */
import { expect } from '@playwright/test';
import { expectNoAxeViolations, test } from './helpers.ts';
import { theCase } from '../cases.ts';

// Each case, and something its block puts on the page as it opens.
const CASES: [string, string][] = [
  ['show-choices', 'What do you do?'],
  ['show-notes', 'Before you look, has the limescale got better or worse since March?'],
  ['show-voices', 'It just needs a firm hand.'],
  ['show-medicines', 'Its care record is taped to the back.'],
  ['show-pad', 'Write up its descale.'],
  ['show-pick', 'What goes on the note?'],
  ['show-list', 'Estates jobs, Thursday'],
  ['show-visuals', 'Caffeine over a twelve-hour shift'],
  ['show-image', 'Anything here you would act on now?'],
  ['show-bedside', 'The porter’s phone rings.'],
  ['show-arrest', 'The skills room, after hours.'],
  ['show-record', 'The coffee machine is on its monitor again.'],
  ['show-tiers', 'Every learner reads this'],
  ['show-quiz', 'The machine says DESCALE. Whose job is it?'],
];

for (const [words, shows] of CASES) {
  test(`showcase: ${words} opens with its building block`, async ({ page }) => {
    await page.goto(`v1/drafts/all-cases/?case=${theCase(words).id}`);
    await expect(page.getByText(shows).first()).toBeVisible();
    await expectNoAxeViolations(page);
  });
}

test('showcase: the end says what to ask Claude for, with a copy button and the case’s files', async ({ page }) => {
  await page.goto(`v1/drafts/all-cases/?case=${theCase('show-tiers').id}`);
  await page.getByRole('button', { name: /Log a job with Estates/ }).click();
  const make = page.getByRole('region', { name: 'Make one like this' });
  await expect(make).toContainText('Mark the lines in my case that are for Advanced only');
  await expect(make).toContainText(`Follow how ${theCase('show-tiers').dir}/ does it.`);
  await expect(make.getByRole('link', { name: /See this case’s files/ })).toHaveAttribute(
    'href',
    `https://github.com/transilluminate/casebook/tree/main/${theCase('show-tiers').dir}`,
  );
  // Measured in its own fonts: one arriving between the two measurements re-wraps the words, and the box with them.
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const box = await make.boundingBox();
  await make.getByRole('button', { name: 'Copy the request' }).click();
  await expect(make.getByRole('status')).not.toBeEmpty();
  // The note has its line already: nothing moves (to a tenth of a pixel: layout rounds differently from run to run).
  expect((await make.boundingBox())!.height).toBeCloseTo(box!.height, 1);
  await expectNoAxeViolations(page);
});

test('showcase: the pathway lists every case, in order', async ({ request }) => {
  const manifest = await (await request.get('v1/demo/showcase/manifest.json')).json();
  expect(manifest.cases.map((c: { id: string }) => c.id)).toEqual(CASES.map(([words]) => theCase(words).id));
});
