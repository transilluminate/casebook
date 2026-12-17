/**
 * `pnpm play <case-id> [moves…] [--tier=core] [--version=id] [--last]`: a case as text, for AI playtesters and quick
 * reading. Every run replays its moves from the start; the end of the output says what moves are open now.
 * Moves: 3 (the 3rd choice), rx:a/b/c (the pad, one option per part), pick:1,3 (a pick list), guess:2 (a prediction).
 * Drafts and the example case play too.
 */
import { fileURLToPath } from 'node:url';
import { caseFile } from './lib/build-content.ts';
import { checkContent } from './lib/content.ts';
import { play } from './lib/play.ts';
import { TIERS, type Tier } from '../engine/src/tags.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const args = process.argv.slice(2);
const flag = (name: string) => args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
const [id, ...moves] = args.filter((a) => !a.startsWith('--'));

const { content } = checkContent(root);
const found = content.cases.find((c) => c.id === id);
if (!id || !found?.meta || !found.ink.json) {
  const ids = content.cases.filter((c) => c.meta && c.ink.json).map((c) => c.id);
  console.log(
    id && found ? `"${id}" has problems: run pnpm check.` : `Usage: pnpm play <case-id> [moves…]\nCases: ${ids.join(', ')}`,
  );
  process.exit(1);
}

const tier = flag('tier');
if (tier && !TIERS.includes(tier as Tier)) {
  console.log(`--tier is one of: ${TIERS.join(', ')}`);
  process.exit(1);
}
console.log(
  play(caseFile(content, found), moves, {
    tier: tier as Tier | undefined,
    version: flag('version'),
    last: args.includes('--last'),
  }),
);
