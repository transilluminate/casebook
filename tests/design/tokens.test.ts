/**
 * Design rules that code can check. Colours live only in design/tokens.css,
 * and every text pairing meets WCAG AA (4.5:1 text, 3:1 interface parts) in both themes.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const repo = join(import.meta.dirname, '../..');
const css = readFileSync(join(repo, 'design/tokens.css'), 'utf8');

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
];
const UI: [string, string][] = [
  ['rule-strong', 'paper-raised'],
  ['rule-strong', 'paper-sunk'],
  ['focus', 'paper'],
  ['focus', 'paper-raised'],
  ['accent-line', 'paper'],
  ['accent-line', 'paper-raised'],
  ['accent-line', 'paper-sunk'],
];

describe.each([
  ['light', light],
  ['dark', dark],
  ['print', print],
] as const)('%s theme', (_, t) => {
  it.each(TEXT)('%s on %s is at least 4.5:1', (fg, bg) => expect(contrast(t[fg]!, t[bg]!)).toBeGreaterThanOrEqual(4.5));
  it.each(UI)('%s on %s is at least 3:1', (fg, bg) => expect(contrast(t[fg]!, t[bg]!)).toBeGreaterThanOrEqual(3));
});

it('keeps colour values out of everything but design/', () => {
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : [join(dir, f)]));
  const offenders = ['engine', 'widgets']
    .flatMap((d) => {
      try {
        return files(join(repo, d));
      } catch {
        return [];
      }
    })
    .filter((f) => /\.(css|tsx?)$/.test(f))
    .filter((f) =>
      /#[0-9a-f]{3,8}\b(?![-\w])|rgba?\(|hsla?\(|oklch\(/i.test(readFileSync(f, 'utf8').replace(/\/\/.*|\/\*[\s\S]*?\*\//g, '')),
    );
  expect(offenders).toEqual([]);
});

it('draws the tab icon as the mark, in the themes’ colours', async () => {
  const { LOGO } = await import('../../engine/src/Logo.tsx');
  const icon = readFileSync(join(repo, 'design/favicon.svg'), 'utf8');
  expect(icon).toContain(`d="${LOGO.book}"`);
  expect(icon).toContain(`d="${LOGO.fork}"`);
  for (const [cx, cy] of LOGO.ends) expect(icon).toContain(`cx="${cx}" cy="${cy}"`);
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
