/**
 * `pnpm new:case <topic>/<words> [--primer|--practice]`: copies the example case (or primer, or practice), ready to edit,
 * into content/cases/<topic>/<number>-<words>/. The number is picked here, and is the case's for ever.
 */
import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unusedNumber } from './lib/case-ids.ts';

/** Makes the case and gives its folder, from the repo's root. */
export function newCase(root: string, spec: string | undefined, { primer = false, practice = false } = {}): string {
  const m = /^([a-z0-9]+(?:-[a-z0-9]+)*)\/([a-z][a-z0-9]*(?:-[a-z0-9]+)*)$/.exec(spec ?? '');
  if (!m)
    throw new Error(
      'usage: pnpm new:case <topic>/<a-few-words> [--primer|--practice]   e.g. pnpm new:case anticoagulation/inr-out-of-range\n(it picks the number: the words are to know the case by, and can change)',
    );
  const [, topic, words] = m as unknown as [string, string, string];
  const dir = `content/cases/${topic}/${unusedNumber(root)}-${words}`;
  const example = primer ? 'primer' : practice ? 'practice' : 'case';
  cpSync(join(root, `content/_examples/${example}`), join(root, dir), { recursive: true });
  const yamlFile = join(root, dir, 'case.yaml');
  writeFileSync(
    yamlFile,
    readFileSync(yamlFile, 'utf8')
      .replace(/^title: .*$/m, `title: ${words.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase())}`)
      .replace(/^status: .*$/m, 'status: draft            # draft | review | published'),
  );
  return dir;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('..', import.meta.url));
  try {
    const args = process.argv.slice(2);
    const dir = newCase(
      root,
      args.find((a) => !a.startsWith('--')),
      { primer: args.includes('--primer'), practice: args.includes('--practice') },
    );
    const folder = dir.split('/').pop()!;
    console.log(`Created ${dir}/

Next:
  1. Edit ${dir}/case.yaml (title, tier, conditions, refs).
  2. Write the story in ${dir}/case.ink. Tags: pnpm tags
  3. pnpm check
  4. Preview: pnpm dev --drafts, then open /casebook/${folder.split('-')[0]}/
  5. List it in a pathway, pathways/<course>/<topic>.yaml, as ${folder}, when it is ready for review.`);
  } catch (e) {
    console.error((e as Error).message);
    process.exit(1);
  }
}
