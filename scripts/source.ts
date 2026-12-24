/**
 * `pnpm source <url>`: a source page as text, to check a citation against (a guideline, an SmPC, a BNF page).
 *
 * For reading a handful of pages while checking claims, not for scraping or copying. It says who it is in every
 * request, follows the site's robots.txt, and waits at least 5 seconds (or the site's Crawl-delay) between requests to
 * one host. Where a site turns scripts away, as the BNF and CKS do, it prints BLOCKED and the link, and exits 1:
 * open the page in a browser and quote it, or ask the clinical lead to paste the passage.
 *
 * The text goes in .sources/, which git ignores. Never copy it into content/ or anything committed: the repo is public
 * and the text belongs to its publisher. Cite the page in content/refs/<topic>.yaml instead.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { politeFetch } from './lib/polite-fetch.ts';
import { blockedReason, htmlToText, savePath, titleOf } from './lib/source.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const arg = process.argv[2];
if (!arg || arg === '--help' || arg === '-h') {
  console.log(
    readFileSync(fileURLToPath(import.meta.url), 'utf8')
      .split('*/')[0]!
      .replace(/^\/\*\*|^ \* ?/gm, ''),
  );
  process.exit(arg ? 0 : 1);
}
let url: URL;
try {
  url = new URL(arg);
  if (!/^https?:$/.test(url.protocol)) throw new Error();
} catch {
  console.error(`Not a web address: ${arg}`);
  process.exit(1);
}

const blocked = (why: string): never => {
  console.log(`BLOCKED: ${why}.\nOpen it in a browser and quote it, or ask the clinical lead to paste the passage:\n${url.href}`);
  process.exit(1);
};
const res = await politeFetch(root, url).catch((e: Error) => blocked(e.message));
const type = res.headers.get('content-type') ?? '';
if (/application\/pdf/i.test(type)) {
  if (!res.ok) blocked(`HTTP ${res.status}`);
  const file = savePath(url, 'pdf');
  mkdirSync(dirname(join(root, file)), { recursive: true });
  writeFileSync(join(root, file), Buffer.from(await res.arrayBuffer()));
  console.log(
    `Saved the PDF: ${file}\nFor its text, with page numbers to cite: pdftotext -layout ${file} (see docs/new-topic/README.md, stage 0)`,
  );
  process.exit(0);
}
const html = await res.text();
const why = blockedReason(res.status, html);
if (why) blocked(why);

const file = savePath(new URL(res.url || url.href));
const text = [
  `Source: ${res.url || url.href}`,
  `Title: ${titleOf(html)}`,
  `Read: ${new Date().toISOString().slice(0, 10)}, by pnpm source, to check a citation. Not for committing.`,
  '',
  htmlToText(html),
  '',
].join('\n');
mkdirSync(dirname(join(root, file)), { recursive: true });
writeFileSync(join(root, file), text);
console.log(`Saved: ${file} (${text.split('\n').length} lines). Quote it with its section; cite the page, not this file.`);
