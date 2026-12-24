/** Reads YAML and validates it with zod, reporting schema errors at their line. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isNode, LineCounter, parseDocument } from 'yaml';
import type { z } from 'zod';
import type { Problems } from './problems.ts';

const SYNTAX_FIX =
  'fix the YAML syntax: indent with spaces, and put "quotes" round text that contains a colon or starts with * or &';

export function parseYaml<S extends z.ZodType>(
  root: string,
  file: string,
  schema: S,
  problems: Problems,
  example?: string,
  text = readFileSync(join(root, file), 'utf8'),
): z.infer<S> | null {
  const lineCounter = new LineCounter();
  const doc = parseDocument(text, { lineCounter, prettyErrors: false });
  if (doc.errors.length) {
    for (const e of doc.errors) {
      problems.error({
        code: 'yaml',
        file,
        line: lineCounter.linePos(e.pos[0]).line,
        message: e.message.split('\n')[0]!,
        fix: SYNTAX_FIX,
        example,
      });
    }
    return null;
  }
  let value: unknown;
  try {
    value = doc.toJS();
  } catch (e) {
    // It reads as YAML, but means something else: *word* alone is an alias, to an anchor that isn't there.
    const line = text.split('\n').findIndex((l) => /(?:[:-]|^)\s+\*\S/.test(l));
    problems.error({
      code: 'yaml',
      file,
      line: line < 0 ? undefined : line + 1,
      message: (e as Error).message.split('\n')[0]!,
      fix: SYNTAX_FIX,
      example,
    });
    return null;
  }
  const result = schema.safeParse(value ?? {});
  if (result.success) return result.data;

  for (const issue of result.error.issues) {
    const path = issue.path as (string | number)[];
    let node = doc.getIn(path, true);
    for (let n = path.length - 1; !isNode(node) && n >= 0; n--) node = doc.getIn(path.slice(0, n), true);
    const offset = isNode(node) && node.range ? node.range[0] : undefined;
    const field = path.length ? path.join('.') : '(top level)';
    problems.error({
      code: 'schema',
      file,
      line: offset === undefined ? undefined : lineCounter.linePos(offset).line,
      message: `${field}: ${issue.message}`,
      fix:
        issue.code === 'unrecognized_keys'
          ? 'remove the field, or check its spelling against the example'
          : 'make the field match the example',
      example,
    });
  }
  return null;
}

/** Splits `---\nfrontmatter\n---\nbody`. */
export function splitFrontmatter(text: string): { frontmatter: string; body: string; bodyLine: number } | null {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);
  if (!m) return null;
  return { frontmatter: m[1]!, body: m[2]!, bodyLine: m[1]!.split('\n').length + 3 };
}
