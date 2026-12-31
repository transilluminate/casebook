/**
 * Design rules that code can check. Colours live only in casebook-core's tokens.css,
 * and every text pairing meets WCAG AA (4.5:1 text, 3:1 interface parts) in both themes.
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const repo = join(import.meta.dirname, '../..');
const css = readFileSync(join(repo, 'node_modules/casebook-core/styles/tokens.css'), 'utf8');

function theme(block: string): Record<string, string> {
  return Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1]!, m[2]!]));
}
const light = theme(css.slice(0, css.indexOf('@media (prefers-color-scheme: dark)')));
const dark = theme(css.slice(css.indexOf(":root[data-theme='dark']"), css.indexOf('@media print')));
/** On paper: the light theme, with its own values on top. */
const print = { ...light, ...theme(css.slice(css.indexOf('@media print'))) };

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

const TEXT: [string, string][] = [
  ['ink', 'paper'],
  ['ink', 'paper-raised'],
  ['ink', 'paper-sunk'],
  ['ink-muted', 'paper'],
  ['ink-muted', 'paper-raised'],
  ['ink-muted', 'paper-sunk'],
  ['accent', 'paper'],
  ['accent', 'paper-raised'],
  ['accent', 'paper-sunk'],
  ['accent-ink', 'accent'],
  ['caution', 'caution-bg'],
  ['caution', 'paper'],
  ['caution', 'paper-raised'],
  ['caution', 'paper-sunk'],
  ['danger', 'paper'],
  ['danger', 'paper-raised'],
  ['danger', 'paper-sunk'],
  ['draft', 'draft-bg'],
  ['ink', 'accent-soft'],
  ['ink-muted', 'accent-soft'],
  ['accent', 'accent-soft'],
  ['accent-soft-ink', 'accent-soft'],
];
const UI: [string, string][] = [
  ['rule-strong', 'paper-raised'],
  ['rule-strong', 'paper-sunk'],
  ['focus', 'paper'],
  ['focus', 'paper-raised'],
  ['accent-line', 'paper'],
  ['accent-line', 'paper-raised'],
  ['accent-line', 'paper-sunk'],
  ['accent-line', 'accent-soft'],
];

describe.each([
  ['light', light],
  ['dark', dark],
  ['print', print],
] as const)('%s theme', (_, t) => {
  it.each(TEXT)('%s on %s is at least 4.5:1', (fg, bg) => expect(contrast(t[fg]!, t[bg]!)).toBeGreaterThanOrEqual(4.5));
  it.each(UI)('%s on %s is at least 3:1', (fg, bg) => expect(contrast(t[fg]!, t[bg]!)).toBeGreaterThanOrEqual(3));
});

/** Every file under a folder with one of these endings, by its path in the repository, without its comments. */
function sources(dir: string, ends: RegExp): [file: string, text: string][] {
  return readdirSync(join(repo, dir), { recursive: true, encoding: 'utf8' })
    .filter((f) => ends.test(f))
    .map((f) => [`${dir}/${f}`, readFileSync(join(repo, dir, f), 'utf8').replace(/\/\*[\s\S]*?\*\/|(?<!:)\/\/.*/g, '')]);
}
const code = sources('engine', /\.(css|tsx?)$/);
const styles = code.filter(([f]) => f.endsWith('.css'));
/** Each place a pattern turns up, as "file: what was there", so a failure says where to look. */
const found = (files: [string, string][], pattern: RegExp) =>
  files.flatMap(([f, text]) => [...text.matchAll(pattern)].map((m) => `${f}: ${m[0].trim()}`));

it('keeps colours in casebook-core: everything else says var(--name)', () => {
  expect(found(code, /#[0-9a-f]{3,8}\b(?![-\w])|\b(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(.*/gi)).toEqual([]);
  // A named colour, in a declaration that takes one. The word alone is fine in a class or a font.
  const named =
    /(?:color|background|border[\w-]*|outline|fill|stroke|shadow):[^;{}]*\b(?:white|black|red|green|blue|gr[ae]y|orange|yellow|pink|purple|brown|silver)\b/g;
  expect(found(styles, named)).toEqual([]);
});

it('uses only custom properties that exist: a misspelt one is silently ignored', () => {
  const tokens = [...css.matchAll(/^\s*(--[\w-]+):/gm)].map((m) => m[1]!);
  // Some are set by a component on its own element, or by a style on its own part.
  const local = code.flatMap(([, text]) => [...text.matchAll(/(--[\w-]+)['"]?\]?:/g)].map((m) => m[1]!));
  const known = new Set([...tokens, ...local]);
  expect(found(code, /var\(--[\w-]+/g).filter((use) => !known.has(use.split('var(')[1]!))).toEqual([]);
});

it('takes every length of motion from --duration or --duration-slide, which are nothing when the reader asks for less motion', () => {
  // The alarm blinks at a rate for as long as it sounds. monitor.css stops it by hand.
  const fixed = found(styles, /(?:animation|transition)[\w-]*:[^;{}]*?\b[\d.]+m?s\b[^;]*/g);
  expect(fixed.filter((f) => !f.includes('monitor-alarm 1s'))).toEqual([]);
});

it('asks early for the very fonts the page then uses, not another copy or weight', () => {
  const asked = [
    ...readFileSync(join(repo, 'engine/index.html'), 'utf8').matchAll(/@fontsource\/([\w-]+)\/files\/([\w-]+)\.woff2/g),
  ];
  expect(asked.length).toBeGreaterThan(0);
  const core = createRequire(realpathSync(join(repo, 'node_modules/casebook-core/package.json')));
  const uses = readFileSync(join(repo, 'node_modules/casebook-core/styles/fonts.css'), 'utf8');
  for (const [, family, file] of asked) {
    const weight = /-(\d+)-normal$/.exec(file!)![1];
    expect(uses).toContain(`@fontsource/${family}/${weight}.css`);
    expect(realpathSync(join(repo, `node_modules/@fontsource/${family}/files/${file}.woff2`))).toBe(
      realpathSync(core.resolve(`@fontsource/${family}/files/${file}.woff2`)),
    );
  }
});

it('never hides the keyboard focus, except where a :focus-visible outline takes over', () => {
  const hidden = styles.flatMap(([f, text]) =>
    [...text.matchAll(/([^{}]+)\{[^{}]*outline(?:-width)?:\s*(?:none|0)\b[^{}]*\}/g)].map((m) => `${f}: ${m[1]!.trim()}`),
  );
  expect(hidden).toEqual([
    // Focused by the player, not reached by Tab: the page scrolls to it instead.
    "engine/src/styles/base.css: [tabindex='-1']:focus",
    'engine/src/styles/slips.css: .predict:focus',
  ]);
});

it('draws the tab icon and the loading page’s book as the mark, in the themes’ colours', async () => {
  const { LOGO } = await import('../../engine/src/Logo.tsx');
  const icon = readFileSync(join(repo, 'design/favicon.svg'), 'utf8');
  expect(icon).toContain(`d="${LOGO.book}"`);
  expect(icon).toContain(`d="${LOGO.fork}"`);
  for (const [cx, cy] of LOGO.ends) expect(icon).toContain(`cx="${cx}" cy="${cy}"`);
  expect(readFileSync(join(repo, 'engine/index.html'), 'utf8')).toContain(`d="${LOGO.book}"`);
  const [lightRules, darkRules] = icon.split('@media (prefers-color-scheme: dark)') as [string, string];
  for (const [rules, t] of [
    [lightRules, light],
    [darkRules, dark],
  ] as const) {
    expect(rules).toContain(`.book { fill: ${t['paper-raised']}; stroke: ${t.ink}; }`);
    expect(rules).toContain(`.fork { stroke: ${t.accent}; }`);
    expect(rules).toContain(`.end { fill: ${t.accent}; }`);
  }
});

it('lets the loading page’s own script run, and no other in the page', () => {
  const html = readFileSync(join(repo, 'engine/index.html'), 'utf8');
  const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(([, code]) => code!);
  const hashes = inline.map((code) => `'sha256-${createHash('sha256').update(code).digest('base64')}'`);
  expect(/script-src ([^;]*);/.exec(html)?.[1]).toBe(["'self'", ...hashes].join(' '));
});
