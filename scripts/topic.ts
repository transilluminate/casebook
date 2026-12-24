/**
 * `pnpm topic [name]`: where a topic is up to, read from the repo, and the next stage of docs/new-topic/README.md.
 *   pnpm topic               every topic, one line each
 *   pnpm topic <name>        that topic: its pathway, cases, checks, and the stage to do next (a new name: stage 1)
 *   pnpm topic --stage <n>   one stage of the guide
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkContent } from './lib/content.ts';
import { pretendToday } from './lib/today.ts';
import { GUIDE, isTopicName, stageText, topicReport, topicsList } from './lib/topic.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const guide = readFileSync(join(root, GUIDE), 'utf8').replaceAll('\r\n', '\n');
const args = process.argv.slice(2);

if (args.includes('--help') || args.includes('-h')) {
  console.log(
    readFileSync(fileURLToPath(import.meta.url), 'utf8')
      .split('*/')[0]!
      .replace(/^\/\*\*|^ \* ?/gm, ''),
  );
  process.exit(0);
}
const at = args.indexOf('--stage');
if (at >= 0) {
  console.log(stageText(guide, Number(args[at + 1])));
  process.exit(0);
}

const { content, problems } = checkContent(root, { today: pretendToday() });
const [name, ...rest] = args;
if (!name) {
  console.log(topicsList(content, problems.list));
} else if (rest.length || !isTopicName(name)) {
  console.log(`Give the topic as its folder name, lower case with hyphens (e.g. pnpm topic heart-failure).\n`);
  console.log(topicsList(content, problems.list)); // exits 0: the /new-topic skill runs this with whatever was typed
} else {
  console.log(topicReport(content, problems.list, name, guide));
}
