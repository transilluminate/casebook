/** CI only: a PR that touches content/ or pathways/ must tick the clinical-review box in its description. */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH!, 'utf8'));
const base = event.pull_request.base.sha as string;
const changed = execFileSync('git', ['diff', '--name-only', `${base}...HEAD`], { encoding: 'utf8' }).split('\n');
const touchesContent = changed.some((f) => /^(content|pathways)\//.test(f));
const ticked = /- \[x\] Clinical review/i.test(event.pull_request.body ?? '');

if (touchesContent && !ticked) {
  console.error('This PR changes content/ or pathways/. Tick "Clinical review" in the PR description (see the template).');
  process.exit(1);
}
console.log(touchesContent ? 'Clinical review box ticked.' : 'No content changes.');
