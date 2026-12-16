/** The build is the gate: only published, in-date cases in published pathways are emitted. */
import { describe, expect, it } from 'vitest';
import { buildContent } from '../../scripts/lib/build-content.ts';
import { checkContent } from '../../scripts/lib/content.ts';
import { sandbox } from './helpers.ts';

const build = (root: string, today: string, drafts = false) => buildContent(checkContent(root, { today }).content, { drafts });

describe('build gate', () => {
  it('deploys the published demo and nothing else', () => {
    const { files, withheld } = build(sandbox().root, '2027-01-01');
    expect([...files.keys()].sort()).toEqual(['cases/coffee-machine.json', 'pathways.json', 'v1/demo/hello/manifest.json']);
    expect(withheld.map((w) => w.id)).toEqual(['decaf']);
    expect([...files.values()].join()).not.toContain('DRAFT-CANARY');
  });

  it('withholds a case whose review has lapsed, leaving a placeholder entry', () => {
    const { files } = build(sandbox().root, '2028-01-01');
    expect(files.has('cases/coffee-machine.json')).toBe(false);
    const manifest = JSON.parse(files.get('v1/demo/hello/manifest.json')!);
    expect(manifest.cases).toEqual([expect.objectContaining({ id: 'coffee-machine', status: 'under-review' })]);
  });

  it('shows everything, including drafts, only in drafts preview', () => {
    const { files } = build(sandbox().root, '2027-01-01', true);
    expect(files.has('cases/decaf.json')).toBe(true);
    expect(files.has('v1/drafts/all-cases/manifest.json')).toBe(true);
  });
});
