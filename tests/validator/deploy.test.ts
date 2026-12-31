/** What `pnpm build` writes: a real Vite build of the player, over a throwaway copy of the content. */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { build } from 'vite';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FormularyIndex } from '../../engine/src/manifest.ts';
import { leaksIn } from '../../scripts/lib/draft-leaks.ts';
import { casebook } from '../../scripts/vite-plugin-casebook.ts';
import { repo, sandbox } from './helpers.ts';
import { COFFEE } from '../cases.ts';

const outs: string[] = [];
const outDir = () => {
  const out = mkdtempSync(join(tmpdir(), 'casebook-dist-'));
  outs.push(out);
  return out;
};
afterEach(() => {
  vi.unstubAllEnvs();
  outs.splice(0).forEach((out) => rmSync(out, { recursive: true, force: true }));
});

/** A real build of the player over a copy of the content, in a folder of its own. */
async function buildSite(drafts: boolean): Promise<string> {
  vi.stubEnv('NODE_ENV', 'production'); // Vitest says test, which would build the drafts server's pages in
  const out = outDir();
  await build({
    configFile: false,
    logLevel: 'silent',
    root: join(repo, 'engine'),
    base: '/casebook/',
    publicDir: false,
    build: { outDir: out, emptyOutDir: true },
    oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
    plugins: [casebook({ root: sandbox({ formulary: true }).root, drafts })],
  });
  return out;
}

describe('pnpm build', () => {
  it('refuses to build with drafts on: they are for this machine only', async () => {
    await expect(buildSite(true)).rejects.toThrow('Refusing to build with drafts');
  });

  it('still deploys on the day a review lapses: the case is withheld, and its place says so', async () => {
    vi.stubEnv('CASEBOOK_TODAY', '2028-01-01');
    const out = await buildSite(false);
    const manifest = JSON.parse(readFileSync(join(out, 'v1/demo/hello/manifest.json'), 'utf8'));
    expect(manifest.cases).toEqual([expect.objectContaining({ id: COFFEE.id, status: 'under-review' })]);
    expect(() => readFileSync(join(out, `cases/${COFFEE.id}.json`))).toThrow('ENOENT');
    // Search engines are asked to pass over what is out for review, and only that.
    const page = (path: string) => readFileSync(join(out, path, 'index.html'), 'utf8');
    expect(page('in-review')).toContain('content="noindex"');
    expect(page('formulary')).toContain('content="noindex"');
    const { medicines } = JSON.parse(readFileSync(join(out, 'formulary.json'), 'utf8')) as FormularyIndex;
    for (const m of medicines) expect(page(`formulary/${m.id}`).includes('noindex')).toBe(m.status !== 'published');
    expect(page(COFFEE.id)).not.toContain('noindex');
  });
});

describe('the check for leaks', () => {
  const site = (files: Record<string, unknown>) => {
    const out = outDir();
    for (const [name, data] of Object.entries(files)) {
      mkdirSync(dirname(join(out, name)), { recursive: true });
      writeFileSync(join(out, name), typeof data === 'string' ? data : JSON.stringify(data));
    }
    return leaksIn(out, [{ id: 'stroke' }]);
  };

  it('finds a withheld case, by its own file or listed as ready to play', () => {
    expect(site({ 'cases/stroke.json': {} })).toEqual(['cases/stroke.json']);
    expect(site({ 'v1/a/b/manifest.json': { cases: [{ id: 'stroke', status: 'published' }] } })).toEqual([
      'v1/a/b/manifest.json mentions stroke',
    ]);
  });

  it('finds a draft medicine, by its own file or in the list', () => {
    expect(site({ 'formulary/x.json': { id: 'x', status: 'draft' } })).toEqual(['formulary/x.json is a draft']);
    expect(
      site({
        'formulary.json': {
          medicines: [
            { id: 'x', status: 'draft' },
            { id: 'y', status: 'review' },
          ],
        },
      }),
    ).toEqual(['formulary.json lists x, a draft']);
  });

  it('allows a lapsed case’s placeholder, and anything else that shares its id', () => {
    const cases = [
      { id: 'stroke', status: 'under-review' },
      { id: 'clot', status: 'published', conditions: [{ id: 'stroke', name: 'Stroke' }] },
    ];
    expect(site({ 'v1/a/b/manifest.json': { cases }, 'media/trace.json': [1, 2] })).toEqual([]);
  });

  it('finds the ECG picker in what deploys', () => {
    expect(site({ 'assets/index.js': 'fetch("/__ecg/find")' })).toEqual(['assets/index.js has the ECG picker in it']);
  });

  it('finds a draft, or the drafts’ own pages', () => {
    expect(site({ 'cases/clot.json': { status: 'draft' } })).toEqual(['cases/clot.json is a draft']);
    expect(site({ 'v1/a/b/manifest.json': { cases: [{ id: 'clot', status: 'draft' }] } })).toEqual([
      'v1/a/b/manifest.json lists clot, a draft',
    ]);
    expect(site({ 'v1/drafts/all-cases/index.html': '' })).toEqual(['v1/drafts/all-cases/index.html is a drafts page']);
  });
});
