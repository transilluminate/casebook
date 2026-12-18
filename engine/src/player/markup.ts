/**
 * The little markup authored text allows: **bold** and *italic* (or _italic_), also inside a word for * and **, e.g.
 * api**Xa**ban to pick out a stem. Nothing else is markup: HTML and a stray * show as typed. In Ink, a line that
 * starts with * is a choice, so start a line in italics with _ instead. Pure, so it is tested
 * directly (tests/engine/markup.test.ts); Inline.tsx draws it.
 */
// Each pair wraps something that neither starts nor ends with a space. _ only pairs at word edges, so snake_case and
// a_b stay as typed.
const MARKS =
  /\*\*(?=\S)([^*]+?)(?<=\S)\*\*|\*(?=[^\s*])([^*]+?)(?<=[^\s*])\*|(?<![\p{L}\p{N}_])_(?=\S)([^_]+?)(?<=\S)_(?![\p{L}\p{N}_])/gu;

export type Run = { text: string; style: 'plain' | 'bold' | 'italic' };

/** The text in runs, each plain, bold or italic. */
export function runs(text: string): Run[] {
  const out: Run[] = [];
  let last = 0;
  for (const m of text.matchAll(MARKS)) {
    if (m.index > last) out.push({ text: text.slice(last, m.index), style: 'plain' });
    out.push(m[1] !== undefined ? { text: m[1], style: 'bold' } : { text: (m[2] ?? m[3])!, style: 'italic' });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), style: 'plain' });
  return out;
}

/** Without the markup, for labels, titles and anywhere else that takes plain text. */
export const plain = (text: string) =>
  runs(text)
    .map((r) => r.text)
    .join('');

/** True if ** is left over once the pairs are read: one not closed, or with a space inside its edge. */
export const strayMarks = (text: string) => plain(text).includes('**');
