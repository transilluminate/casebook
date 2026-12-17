/**
 * `pnpm play <case-id> [moves…] [--tier=core] [--version=id] [--last]`, or `pnpm play --help`: a case as text, for AI playtesters and quick
 * reading. Every run replays its moves from the start; the end of the output says what moves are open now.
 * Moves: 3 (the 3rd choice), rx:a/b/c (the pad, one option per part), pick:1,3 (a pick list), guess:2 (a prediction), calc:78,F,52,112 (a calculator).
 * Drafts and the example case play too.
 */
import { fileURLToPath } from 'node:url';
import { caseFile } from './lib/build-content.ts';
import { checkContent } from './lib/content.ts';
import { play } from './lib/play.ts';
import { MEDICINE_MODES } from '../engine/src/player/game.ts';
import { TIERS, type Tier } from '../engine/src/tags.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const args = process.argv.slice(2);
const flag = (name: string) => args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
const [id, ...moves] = args.filter((a) => !a.startsWith('--'));

const { content } = checkContent(root);
const playable = content.cases.filter((c) => c.meta && c.ink.json);
const usage = `Usage: pnpm play <case-id> [moves…] [--last] [--tier=${TIERS.join('|')}] [--version=<id>]

Plays a case as text. Every run replays its moves from the start, and the end says what you can do next.

Moves, in order:
  3            take the 3rd choice; it starts a new scene
  rx:a/b/c     write the scene's prescription, one option per part; it starts a new scene too
  pick:1,3     tick options 1 and 3 on the scene's pick list
  find:words   search all medicines, when a pad is searched (e.g. find:codamol 8/500)
  guess:2      guess option 2 for a report that asks first (guess:look to just look)
  calc:78,F,52,112  work out the calculator shown: age, sex (F or M), weight in kg, creatinine in µmol/L
  pick:, find:, guess: and calc: happen within a scene, so the scene number stays the same.

  --last       show only the latest scene
  --tier       play at another tier (default core)
  --version    play one of the case's versions
  --medicines  list or search: how pads offer medicines (default: list at foundation, search from core)

Cases: ${playable
  .filter((c) => !c.isExample && c.topic !== 'demo')
  .map((c) => c.id)
  .join(', ')}
Examples: ${playable
  .filter((c) => c.isExample || c.topic === 'demo')
  .map((c) => c.id)
  .join(', ')}`;

if (args.includes('--help') || args.includes('-h') || !id) {
  console.log(usage);
  process.exit(0);
}
const found = content.cases.find((c) => c.id === id);
if (!found?.meta || !found.ink.json) {
  console.log(found ? `"${id}" has problems: run pnpm check.` : `No case "${id}".\n\n${usage}`);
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
    medicines: MEDICINE_MODES.find((m) => m === flag('medicines')),
    formulary: content.formulary?.names,
  }),
);
