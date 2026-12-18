/** `pnpm new:case <topic>/<id> [--primer|--practice]`: copies the example case (or primer, or practice), ready to edit. */
import { cpSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export function newCase(root: string, spec: string | undefined, { primer = false, practice = false } = {}): string {
  const m = /^([a-z0-9]+(?:-[a-z0-9]+)*)\/([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(spec ?? '');
  if (!m)
    throw new Error(
      'usage: pnpm new:case <topic>/<case-id> [--primer|--practice]   e.g. pnpm new:case anticoagulation/inr-out-of-range',
    );
  const [, topic, id] = m as unknown as [string, string, string];

  const casesDir = join(root, 'content/cases');
  const taken = existsSync(casesDir) && readdirSync(casesDir).some((t) => existsSync(join(casesDir, t, id)));
  if (taken) throw new Error(`a case called "${id}" already exists; case ids are unique across topics`);

  const dir = join(casesDir, topic, id);
  const example = primer ? 'primer' : practice ? 'practice' : 'case';
  cpSync(join(root, `content/_examples/${example}`), dir, { recursive: true });
  const yamlFile = join(dir, 'case.yaml');
  writeFileSync(
    yamlFile,
    readFileSync(yamlFile, 'utf8')
      .replace(/^id: .*$/m, `id: ${id}`)
      .replace(/^title: .*$/m, `title: ${id.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase())}`)
      .replace(/^status: .*$/m, 'status: draft            # draft | review | published'),
  );
  return `content/cases/${topic}/${id}`;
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
    const id = dir.split('/').pop();
    console.log(`Created ${dir}/

Next:
  1. Edit ${dir}/case.yaml (title, tier, outcomes, refs).
  2. Write the story in ${dir}/case.ink. Tags: pnpm tags
  3. pnpm check
  4. Preview: pnpm dev --drafts, then open /casebook/v1/drafts/all-cases/?case=${id}
  5. Add it to a pathway in pathways/<course>/<topic>.yaml when it is ready for review.`);
  } catch (e) {
    console.error((e as Error).message);
    process.exit(1);
  }
}
