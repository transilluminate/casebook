/**
 * `pnpm play <case> [moves…] [--tier=core] [--version=id] [--last] [--routes | --to=<knot>]`, or `pnpm play --help`: a case as text, for AI playtesters and quick
 * reading. Every run replays its moves from the start; the end of the output says what moves are open now.
 * Moves: 3 (the 3rd choice), rx:a/b/c (the pad, one option per part), pick:1,3 (a pick list), quiz:2,1,4 (a quiz), guess:2 (a prediction), calc:30 (a calculator's answer), spot:0.2,0.4 (marks on an image).
 * Drafts and the example case play too.
 */
import { fileURLToPath } from 'node:url';
import { caseFile } from './lib/build-content.ts';
import { findCase } from './lib/case-ids.ts';
import { checkContent } from './lib/content.ts';
import { joinSearches, play } from './lib/play.ts';
import { findRoutes } from './lib/routes.ts';
import { learnerSearch } from './lib/medicines.ts';
import { MEDICINE_MODES } from '../engine/src/player/game.ts';
import { TIERS, type Tier } from '../engine/src/tags.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const args = process.argv.slice(2);
const flag = (name: string) => args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
const [said, ...typed] = args.filter((a) => !a.startsWith('--'));
const moves = joinSearches(typed);

const { content } = checkContent(root);
const playable = content.cases.filter((c) => c.meta && c.ink.json);
const usage = `Usage: pnpm play <case> [moves…] [--last] [--author] [--tier=${TIERS.join('|')}] [--version=<id>]

Plays a case as text. Say which by its number (4271), its folder's name, or its words if no other case has them. Every run replays its moves from the start, and the end says what you can do next.

Moves, in order:
  3            take the 3rd choice; it starts a new scene
  rx:a/b/c     write the scene's prescription, one option per part; it starts a new scene too
  pick:1,3     tick options 1 and 3 on the scene's pick list
  gather:1,4,7 ask and examine: the scene's questions 1, 4 and 7
  weigh:1,3    what matters most, when you commit: one to three
  stand:4      where you stand: diagnosis 4 (4c: certain); to commit, stand:4c,3+4 (those still possible, all or none)
  quiz:2,1,4   answer the scene's quiz: option 2 to question 1, option 1 to question 2, option 4 to question 3
  find:words   search all medicines, when a pad is searched, e.g. "find:codamol 8/500" (in quotes, or a number on its own is taken as a choice)
  guess:2      guess option 2 for a report that asks first (guess:look to just look)
  calc:30      answer the calculator shown, worked out your own way (30 mL/min)
  spot:0.2,0.4;0.5,0.4  mark places on the scene's image, as fractions across and down (spot:none: nothing)
  pick:, gather:, stand:, weigh:, quiz:, find:, guess:, calc: and spot: happen within a scene, so the scene number stays the same.

  --routes     instead of playing: the shortest moves to each ending, to copy
  --to=<knot>  instead of playing: the shortest moves to reach that knot
  --last       show only the latest scene
  --author     say which prescriptions are right, and where to spot: never for a playtest
  --tier       play at another tier (default core)
  --version    play one of the case's versions
  --medicines  list or search: how pads offer medicines (default: list at foundation, search from core)

Cases: ${playable
  .filter((c) => !c.isExample && c.topic !== 'demo')
  .map((c) => c.folder)
  .join(', ')}
Examples: ${playable
  .filter((c) => c.isExample || c.topic === 'demo')
  .map((c) => c.folder)
  .join(', ')}`;

if (args.includes('--help') || args.includes('-h') || !said) {
  console.log(usage);
  process.exit(0);
}
const found = findCase(content.cases, said);
if (typeof found === 'string' || !found.meta || !found.ink.json) {
  console.log(typeof found === 'string' ? `${found}\n\n${usage}` : `${found.folder} has problems: run pnpm check.`);
  process.exit(1);
}

const tier = flag('tier');
if (tier && !TIERS.includes(tier as Tier)) {
  console.log(`--tier is one of: ${TIERS.join(', ')}`);
  process.exit(1);
}
const ending: Record<string, string> = { good: 'Good', partial: 'Partly right', harm: 'Harm', referred: 'Referred' };
const quote = (m: string) => (/^[\w:,./=-]+$/.test(m) ? m : `'${m.replace(/'/g, `'\\''`)}'`);
if (args.includes('--routes') || flag('to')) {
  const file = caseFile(content, found);
  const to = flag('to');
  if (to && !file.map.nodes.some((n) => n.id === to)) {
    console.log(`No knot "${to}": one of ${file.map.nodes.map((n) => n.id).join(', ')}`);
    process.exit(1);
  }
  const { routes, searched, complete } = findRoutes(file, {
    tier: (tier as Tier | undefined) ?? 'core',
    version: flag('version'),
    to,
  });
  const command = (moves: string[]) =>
    ['pnpm play', found.id, ...moves.map(quote), ...(tier ? [`--tier=${tier}`] : [])].join(' ');
  if (to) {
    console.log(routes[0] ? command(routes[0].moves) : `No route to ${to} found (${searched} places looked at).`);
  } else {
    console.log(`Shortest route to each ending of ${found.folder}, at ${tier ?? 'core'}:\n`);
    for (const r of routes)
      console.log(`${ending[r.outcome ?? ''] ?? '?'}, in ${r.knot} (${r.moves.length} moves):\n  ${command(r.moves)}\n`);
    const missed = file.map.nodes.flatMap((n) =>
      n.outcomes.filter((o) => !routes.some((r) => r.knot === n.id && r.outcome === o)).map((o) => `${n.id} (${ending[o]})`),
    );
    if (missed.length) {
      console.log(
        `Not found: ${missed.join(', ')}. Shown only at another tier or version, or through an answer this doesn't try: --to=<knot> searches for one, or play it by hand.`,
      );
    }
    if (!complete) console.log(`Stopped after ${searched} places: the case has very many paths.`);
  }
  process.exit(0);
}
console.log(
  play(caseFile(content, found), moves, {
    tier: tier as Tier | undefined,
    version: flag('version'),
    last: args.includes('--last'),
    author: args.includes('--author'),
    medicines: MEDICINE_MODES.find((m) => m === flag('medicines')),
    formulary: content.formulary?.names,
    learner: learnerSearch(content.medicines).names,
  }),
);
