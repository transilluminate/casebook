/** Splitting a diagram's words into lines. Pure, and shared with the schemas, which check that words will fit. */

/** Split a label into lines of at most `width` characters, at spaces. */
export function wrap(label: string, width: number): string[] {
  const lines: string[] = [];
  for (const word of label.split(' ')) {
    const last = lines[lines.length - 1];
    if (last !== undefined && (last + ' ' + word).length <= width) lines[lines.length - 1] = last + ' ' + word;
    else lines.push(word);
  }
  return lines;
}

/** A balance's weight: what fits on one line of its block; a longer label takes two, a little smaller. */
export const WEIGHT_LINE = 14;
export const weightLines = (label: string): string[] =>
  label.length <= WEIGHT_LINE
    ? [label]
    : // A number keeps its unit: "Rivaroxaban / 20 mg", never "Rivaroxaban 20 / mg".
      wrap(label.replace(/(\d) (?=\S)/g, '$1\u00a0'), WEIGHT_LINE).map((line) => line.replace(/\u00a0/g, ' '));
