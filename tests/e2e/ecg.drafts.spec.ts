/**
 * An ECG in a case (`# ecg:`), drawn from its samples: the rhythm strip at Core, the 12-lead at Advanced, its marks
 * turned on by the learner, and its credit. On the drafts server, since only a proof-of-concept case uses one.
 */
import { expect, test } from '@playwright/test';
import { expectNoAxeViolations } from './helpers.ts';

for (const [tier, leads] of [
  ['core', ['II']],
  ['advanced', ['I', 'aVR', 'V1', 'V4', 'II', 'aVL', 'V2', 'V5', 'III', 'aVF', 'V3', 'V6', 'II']],
] as const) {
  test(`at ${tier}, the ECG as ${tier === 'core' ? 'the rhythm strip' : 'the 12-lead'}, with marks to turn on`, async ({
    page,
  }) => {
    await page.goto(`v1/drafts/all-cases/?case=irregular-pulse&tier=${tier}`);
    const slip = page.locator('.ecg-slip');
    const ecg = slip.getByRole('img', { name: /An ECG with a rate of about 80/ });
    await expect(ecg).toBeVisible();
    await expect(ecg.locator('.ecg__lead')).toHaveText([...leads]);
    // Credited as its licence asks.
    await expect(slip.getByRole('link', { name: 'PTB-XL' })).toHaveAttribute('href', /physionet\.org/);
    await expect(slip.getByRole('link', { name: 'CC BY 4.0' })).toBeVisible();
    // Look first: no marks until asked for, though the key says what they are.
    await expect(ecg.locator('.ecg__band, .ecg__arrow')).toHaveCount(0);
    await expect(slip.getByText('Irregularly irregular')).toBeVisible();
    await slip.getByRole('button', { name: 'Findings' }).click();
    // Each mark wherever its lead is drawn: an arrow over each of the 13 beats (at Advanced, lead II's quarter has
    // 3 more), the gaps between them in ms, and the box hugging the baseline.
    await expect(ecg.locator('.ecg__arrow')).toHaveCount(tier === 'core' ? 13 : 16);
    await expect(ecg.locator('.ecg__gap text').first()).toHaveText('744');
    await expect(ecg.locator('.ecg__band')).toHaveCount(1);
    // Pointing at a sentence lights its mark.
    await slip.getByText('No P waves').hover();
    await expect(ecg.locator('.ecg__band.ecg__mark--lit')).toHaveCount(1);
    await expectNoAxeViolations(page);
  });
}
