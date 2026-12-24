/**
 * What assistive technology is given, as text: roles, names and reading order. Catches daft things a screen reader
 * trips on (a stray hidden colon, a label read as a fact) that look fine on screen.
 */
import { expect } from '@playwright/test';
import { open, test } from './helpers.ts';

test('the opening scene reads as plain paragraphs, then the choices', async ({ page }) => {
  await open(page);
  await expect(page.locator('.now')).toMatchAriaSnapshot(`
    - paragraph: 07:58
    - paragraph: "The staff room. Your shift starts in two minutes, and the coffee machine is showing a single word: DESCALE."
    - paragraph: It has said this since March.
    - paragraph: A colleague “It just needs a firm hand.”
    - navigation "Your choices":
      - list:
        - listitem:
          - button "Press the big button again"
        - listitem:
          - button "Read the laminated instructions taped to the side"
        - listitem:
          - button "Log a job with Estates"
  `);
});

test('the story so far is a list of what was chosen', async ({ page }) => {
  await open(page);
  await page.keyboard.press('2');
  await page.keyboard.press('2');
  await expect(page.locator('.receipt')).toMatchAriaSnapshot(`
    - list "Your choices so far":
      - listitem:
        - 'button "You chose: Read the laminated instructions taped to the side"'
      - listitem:
        - 'button "You chose: Write it up yourself"'
  `);
});

test('the pad says it is not signed until it is', async ({ page }) => {
  await open(page);
  await page.keyboard.press('2');
  await page.keyboard.press('2');
  const pad = page.locator('.now form.rx');
  await expect(pad.locator('.rx__sign')).toMatchAriaSnapshot(`
    - button "Sign the prescription"
    - paragraph: Not signed yet
    - button "Issue it" [disabled]
  `);
  for (const o of ['Descaler tablets', '1 tablet', 'once']) await pad.getByRole('radio', { name: o, exact: true }).click();
  await pad.getByRole('button', { name: 'Sign the prescription' }).click();
  await expect(pad.locator('.rx__sign')).toMatchAriaSnapshot(`
    - button "Sign the prescription" [disabled]
    - paragraph: Signed
    - button "Issue it"
    - button "Tear it up"
  `);
});
