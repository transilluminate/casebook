import { createHash } from 'node:crypto';
import { defineConfig, devices } from '@playwright/test';

/**
 * Two ports of this checkout's own, from its path. Several worktrees often run at once, and a server already on the port
 * is reused: on a shared port, the tests would pass or fail on another branch's code, and nothing would say so.
 */
const own =
  20000 +
  (createHash('sha256')
    .update(import.meta.dirname)
    .digest()
    .readUInt16BE() %
    6000) *
    2;
const BUILT = `http://localhost:${own}/casebook/`;
const DRAFTS = `http://localhost:${own + 1}/casebook/`;

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? 'github' : 'list',
  // GitHub's machines are slow, and the drafts pages heavy: a check waits longer there before it fails (5 s elsewhere).
  timeout: process.env.CI ? 90_000 : 30_000,
  expect: { timeout: process.env.CI ? 15_000 : 5_000 },
  use: { baseURL: BUILT, ...devices['Desktop Chrome'] },
  webServer: [
    {
      command: `pnpm build && pnpm preview --port ${own} --strictPort`,
      url: BUILT,
      reuseExistingServer: !process.env.CI,
    },
    // Drafts, for engine features no published case uses yet (*.drafts.spec.ts). Never what deploys.
    {
      // PTB-XL is an invented three-record stand-in here, so the ECG picker never reaches PhysioNet; and the cases kept
      // only for tests are played beside the library's.
      command: `pnpm exec vite --port ${own + 1} --strictPort`,
      env: { CASEBOOK_DRAFTS: '1', CASEBOOK_PTBXL: 'tests/fixtures/ptb-xl', CASEBOOK_TEST_CASES: 'tests/fixtures/cases' },
      url: DRAFTS,
      reuseExistingServer: !process.env.CI,
    },
  ],
  projects: [
    { name: 'e2e', testIgnore: [/screenshots/, /\.drafts\./] },
    { name: 'screenshots', testMatch: /screenshots/ },
    // The drafts server builds each page and trace as it is asked for, so a busy machine gets as long as GitHub's.
    {
      name: 'drafts',
      testMatch: /\.drafts\./,
      timeout: 90_000,
      expect: { timeout: 15_000 },
      use: { baseURL: DRAFTS },
    },
  ],
});
