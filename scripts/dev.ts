/** `pnpm dev` previews the site as it will deploy. `pnpm dev --drafts` shows every case, watermarked DRAFT. */
import { createServer } from 'vite';

const drafts = process.argv.includes('--drafts');
if (drafts) process.env.CASEBOOK_DRAFTS = '1';

const server = await createServer({ configFile: new URL('../vite.config.ts', import.meta.url).pathname });
await server.listen();
server.printUrls();
if (drafts) {
  const base = server.config.base;
  console.log(`\n  Drafts preview: every case is listed at ${base}v1/drafts/all-cases/ (append ?case=<id>)\n`);
}
