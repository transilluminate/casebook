/** `pnpm topic`: where a topic is up to, from the repo, and the guide's next stage. */
import { readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkContent } from '../../scripts/lib/content.ts';
import { GUIDE, stagesOf, topicReport, topicsList } from '../../scripts/lib/topic.ts';
import { repo, sandbox } from './helpers.ts';
import { COFFEE, DECAF } from '../cases.ts';

const guide = readFileSync(join(repo, GUIDE), 'utf8');
const report = (root: string, name: string) => {
  const { content, problems } = checkContent(root, { today: '2027-01-01' });
  return topicReport(content, problems.list, name, guide);
};

describe('pnpm topic', () => {
  it('finds every stage of the guide, in order, so the guide stays the one place they are written', () => {
    expect(stagesOf(guide).map((s) => s.n)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(stagesOf(guide)[1]!.title).toMatch(/^Where it fits ✋/);
  });

  it('starts a new topic at stage 1, the questions about where it fits', () => {
    const out = report(sandbox().root, 'gout');
    expect(out).toContain('Nothing in the repo yet');
    expect(out).toContain('── Stage 1. Where it fits');
    expect(out).toContain('Will most of them prescribe these drugs');
    expect(out).not.toContain('Ask the clinical lead where they are kept');
  });

  it('keeps a topic at stage 4 while a case is in no pathway, or pnpm check finds errors', () => {
    const s = sandbox();
    expect(report(s.root, 'demo')).toContain('Building: 1 case(s) in no pathway.');
    s.write('pathways/demo/try.yaml', `title: Try\nsummary: To try.\nstatus: draft\ncases:\n  - ${DECAF.folder}\n`);
    s.edit(`${DECAF.dir}/case.ink`, /-> END/, '-> nowhere');
    const out = report(s.root, 'demo');
    expect(out).toMatch(/Building: pnpm check finds \d+ error\(s\) in this topic\./);
    expect(out).toMatch(/decaf\s+core\s+draft\s+\d+ error\(s\)/);
    expect(out).toContain('── Stage 4. Build');
  });

  it('lists each topic outcome with the cases that serve it, or asks for outcomes if there are none', () => {
    const s = sandbox();
    expect(report(s.root, 'demo')).toContain(
      `    T1  Report a fault through the proper channel, rather than fix it yourself.\n        ${COFFEE.folder}`,
    );
    s.edit('pathways/demo/hello.yaml', /\noutcomes:[\s\S]*$/, '\n');
    expect(report(s.root, 'demo')).toContain('Topic outcomes: none yet, which is fine early on.');
  });

  it('sends clean drafts on to the claims list, then review, then says when it is published', () => {
    const s = sandbox();
    s.write('pathways/demo/try.yaml', `title: Try\nsummary: To try.\nstatus: draft\ncases:\n  - ${DECAF.folder}\n`);
    let out = report(s.root, 'demo');
    expect(out).toContain('Drafts that pass pnpm check.');
    expect(out).toContain('── Stage 5. Claims list');
    expect(out).toContain('Preview: pnpm dev --drafts, then /casebook/v1/demo/try/');

    // In review: a published case, in a pathway sent out for peer review by link.
    rmSync(join(s.root, 'pathways/demo/try.yaml'));
    rmSync(join(s.root, DECAF.dir), { recursive: true });
    s.edit('pathways/demo/hello.yaml', /^status: published/m, 'status: review\npeer_review:\n  - { by: AB, on: 2027-01-02 }');
    out = report(s.root, 'demo');
    expect(out).toContain('In review');
    expect(out).toContain('Live: https://transilluminate.org/casebook/v1/demo/hello/ (by link only)');
    expect(out).toContain('Peer reviews recorded: AB (2027-01-02)');
    expect(out).toContain('── Stage 7. Clinical review');

    s.edit('pathways/demo/hello.yaml', /^status: review\npeer_review:\n.*$/m, 'status: published');
    out = report(s.root, 'demo');
    expect(out).toContain('Where it is: Published.');
    expect(out).toMatch(/coffee-machine\s+core\s+published\s+✓\s+due /);
    expect(out).not.toContain('── Stage');
  });

  it('lists every topic with its cases and pathway', () => {
    const { content, problems } = checkContent(sandbox().root, { today: '2027-01-01' });
    expect(topicsList(content, problems.list)).toMatch(/demo\s+2\s+1 draft, 1 published\s+demo\/hello \(published\)/);
  });
});
