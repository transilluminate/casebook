/**
 * `pnpm dev` previews the site as it will deploy. `pnpm dev --drafts` shows every case, watermarked DRAFT, and the ECG
 * picker. `pnpm ecg` is the drafts preview opened at the picker, for finding an ECG to put in a case.
 */
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const ecg = process.argv.includes('--ecg');
const drafts = ecg || process.argv.includes('--drafts');
if (drafts) process.env.CASEBOOK_DRAFTS = '1';

const server = await createServer({ configFile: fileURLToPath(new URL('../vite.config.ts', import.meta.url)) });
await server.listen();
server.printUrls();
if (drafts) {
  const base = server.config.base;
  console.log(`\n  Drafts preview: every case is listed at ${base}v1/drafts/all-cases/, and plays at ${base}<number>/`);
  console.log(`  ECG picker: ${base}v1/drafts/ecg/ (PTB-XL, downloaded from PhysioNet as you look)\n`);
  if (ecg) {
    // Opened at the picker, in the browser: server.open is read when the browser opens.
    server.config.server.open = `${base}v1/drafts/ecg/`;
    server.openBrowser();
  }
}
