import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { shellFor } from '../../scripts/lib/shell.ts';

const html = readFileSync(new URL('../../engine/index.html', import.meta.url), 'utf8');
const built = (file: object) =>
  new Map([
    ['1234/manifest.json', '{}'],
    ['cases/1234.json', JSON.stringify({ title: 'Salt & <vinegar>', status: 'published', ...file })],
    ['v1/demo/hello/manifest.json', JSON.stringify({ title: 'Hello' })],
  ]);

describe('what each page shows while it loads', () => {
  it('keeps the tree for the home page', () => {
    expect(shellFor(html, '', built({}))).toBe(html);
    for (const path of ['1234/', 'v1/demo/hello/', 'v1/demo/hello/summary/', 'sources/', '404'])
      expect(shellFor(html, path, built({}))).not.toContain('class="tree"');
  });

  it('gives a case its title, as text', () => {
    const page = shellFor(html, '1234/', built({}));
    expect(page).toContain('<title>Salt &amp; &lt;vinegar&gt; · Casebook</title>');
    expect(page).toContain('<h1 class="story__title">Salt &amp; &lt;vinegar&gt;</h1>');
    expect(page).not.toContain('draft-banner');
  });

  it('says a case is unreviewed, or can end badly, before anything else has loaded', () => {
    expect(shellFor(html, '1234/', built({ status: 'review' }))).toContain('<strong>UNREVIEWED</strong>');
    expect(shellFor(html, '1234/', built({ endsBadly: true }))).toContain('This can end badly for a patient.');
  });

  it('leaves out the notes where a case starts with a page of its own', () => {
    expect(shellFor(html, '1234/', built({}))).toContain('class="notes"');
    expect(shellFor(html, '1234/', built({ endsBadly: true, prebrief: {} }))).not.toMatch(/class="notes"|can end badly/);
  });

  it('adds no script the page’s policy would refuse', () => {
    const scripts = (s: string) => [...s.matchAll(/<script>[\s\S]*?<\/script>/g)].map(([m]) => m);
    expect(scripts(html)).toEqual(expect.arrayContaining(scripts(shellFor(html, '1234/', built({})))));
  });
});
