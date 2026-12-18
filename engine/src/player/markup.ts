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

/** A list item: a line starting with "- " (in Ink, written "\- ", since a bare "-" there is a gather) or "• ". */
const ITEM = /^\s*(?:-|•)\s+/;
export const isItem = (line: string) => ITEM.test(line);
export const itemText = (line: string) => line.replace(ITEM, '');

export type Block = { kind: 'para'; lines: string[] } | { kind: 'list'; items: string[] };

/**
 * Longer text (a caption, a pearl's fact) in blocks: lines starting "- " make a list; other lines make paragraphs,
 * a blank line between two; a single line break stays a line break. Text on one line is one paragraph.
 */
export function blocks(text: string): Block[] {
  const out: Block[] = [];
  let open = null as Block | null;
  for (const raw of text.trim().split('\n')) {
    const line = raw.trim();
    if (!line) {
      open = null;
      continue;
    }
    const kind = isItem(line) ? 'list' : 'para';
    if (open?.kind !== kind) {
      open = kind === 'list' ? { kind, items: [] } : { kind, lines: [] };
      out.push(open);
    }
    if (open.kind === 'list') open.items.push(itemText(line));
    else open.lines.push(line);
  }
  return out;
}

/** Group a run of list-item lines, so they show as one list. */
export function groupItems<T>(lines: T[], text: (l: T) => string): ({ item: false; line: T } | { item: true; lines: T[] })[] {
  const out: ({ item: false; line: T } | { item: true; lines: T[] })[] = [];
  for (const line of lines) {
    const last = out[out.length - 1];
    if (!isItem(text(line))) out.push({ item: false, line });
    else if (last?.item) last.lines.push(line);
    else out.push({ item: true, lines: [line] });
  }
  return out;
}
