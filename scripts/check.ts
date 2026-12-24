/**
 * `pnpm check`: the validator. If it passes, the content can be built and deployed.
 *   --json        machine-readable problems
 *   --reviews-md  Markdown list of clinical reviews that are due or lapsed (used by the weekly CI job); fails if anything
 *                 is wrong, since a case that can't be read would be missing from the list
 */
import { fileURLToPath } from 'node:url';
import { checkContent } from './lib/content.ts';
import { formatProblem } from './lib/problems.ts';
import { pretendToday } from './lib/dates.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const { content, problems } = checkContent(root, { today: pretendToday() });

if (process.argv.includes('--json')) {
  console.log(JSON.stringify(problems.list, null, 2));
} else if (process.argv.includes('--reviews-md')) {
  if (problems.errors.length) {
    for (const p of problems.errors) console.error(formatProblem(p));
    process.exit(1);
  }
  const due = content.cases.filter((c) => c.review && (c.review.lapsed || c.review.dueSoon));
  if (!due.length) process.exit(0);
  console.log('| Case | Review due | State |\n| --- | --- | --- |');
  for (const c of due) {
    const state = c.review!.lapsed ? '**Lapsed: withheld from the site**' : 'Due within 30 days';
    console.log(`| \`${c.folder}\` ${c.meta!.title} | ${c.review!.due} | ${state} |`);
  }
} else {
  const color = process.stdout.isTTY;
  for (const p of problems.list) console.log(formatProblem(p, color) + '\n');
  const cases = content.cases.filter((c) => !c.isExample).length;
  const pathways = content.pathways.filter((p) => !p.isExample).length;
  const summary = `${cases} case(s), ${pathways} pathway(s): ${problems.errors.length} error(s), ${problems.warnings.length} warning(s)`;
  console.log(problems.errors.length ? `✗ ${summary}` : `✓ ${summary}`);
}
process.exit(problems.errors.length ? 1 : 0);
