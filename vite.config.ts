import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { casebook } from './scripts/vite-plugin-casebook.ts';

const root = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  root: 'engine',
  // The site lives at transilluminate.org/casebook/. Override for other hosts.
  base: process.env.CASEBOOK_BASE ?? '/casebook/',
  publicDir: false,
  // TypeScript and CSS source, built here with ours: never bundled ahead of time, and with the one Preact.
  optimizeDeps: { exclude: ['casebook-core'] },
  resolve: { dedupe: ['preact', 'lucide-preact'] },
  build: { outDir: '../dist', emptyOutDir: true, assetsInlineLimit: 0 },
  server: { port: 5173 },
  preview: { port: 4173 },
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  plugins: [casebook({ root, drafts: process.env.CASEBOOK_DRAFTS === '1' })],
});
