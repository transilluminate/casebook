import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: 'http://localhost:4173/casebook/', ...devices['Desktop Chrome'] },
  webServer: [
    {
      command: 'pnpm build && pnpm preview --strictPort',
      url: 'http://localhost:4173/casebook/',
      reuseExistingServer: !process.env.CI,
    },
    // Drafts, for engine features no published case uses yet (*.drafts.spec.ts). Never what deploys.
    {
      // PTB-XL is an invented three-record stand-in here, so the ECG picker never reaches PhysioNet.
      command: 'CASEBOOK_DRAFTS=1 CASEBOOK_PTBXL=tests/fixtures/ptb-xl pnpm exec vite --port 4175 --strictPort',
      url: 'http://localhost:4175/casebook/',
      reuseExistingServer: !process.env.CI,
    },
  ],
  projects: [
    { name: 'e2e', testIgnore: [/screenshots/, /\.drafts\./] },
    { name: 'screenshots', testMatch: /screenshots/ },
    { name: 'drafts', testMatch: /\.drafts\./, use: { baseURL: 'http://localhost:4175/casebook/' } },
  ],
});
