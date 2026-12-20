/**
 * The showcase (pathways/demo/showcase.yaml): every building block, one case each. Each opens, shows its block, and
 * passes axe, so a change to a block shows up here first. On the drafts server until the showcase is published.
 */
import { expect, test } from '@playwright/test';
import { expectNoAxeViolations } from './helpers.ts';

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
  ['show-tiers', 'Every learner reads this'],
  ['show-quiz', 'The machine says DESCALE. Whose job is it?'],
];

for (const [id, shows] of CASES) {
  test(`showcase: ${id} opens with its building block`, async ({ page }) => {
    await page.goto(`v1/drafts/all-cases/?case=${id}`);
    await expect(page.getByText(shows).first()).toBeVisible();
    await expectNoAxeViolations(page);
  });
}

test('showcase: the pathway lists every case, in order', async ({ request }) => {
  const manifest = await (await request.get('v1/demo/showcase/manifest.json')).json();
  expect(manifest.cases.map((c: { id: string }) => c.id)).toEqual(CASES.map(([id]) => id));
});
