/**
 * `pnpm visuals [words]`: every visual in content/visuals/, by subject, with its steps and the cases that use it.
 * Look here before making a new one. Words narrow it down, e.g. `pnpm visuals kidney` or `pnpm visuals loop`.
 */
import { fileURLToPath } from 'node:url';
import { catalogue } from './lib/catalogue.ts';
import { checkContent } from './lib/content.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const search = process.argv.slice(2).join(' ');
const entries = catalogue(checkContent(root).content, search);

let subject = '';
for (const e of entries) {
  if (e.subject !== subject) {
    subject = e.subject;
    console.log(`\n${subject}/`);
  }
  console.log(`  ${e.id}  (${e.kind})  ${e.title}`);
  console.log(`    steps: ${e.steps.join(', ') || '(none)'}`);
  console.log(`    used by: ${e.usedBy.join(', ') || 'no case yet'}`);
}
console.log(
  entries.length
    ? `\n${entries.length} visual(s). Show one with "# visual: <id> <step>". Preview them all: pnpm dev --drafts, then the gallery.\nHow to build one step by step: docs/new-topic/writing.md`
    : `\nNo visuals match "${search}".`,
);
