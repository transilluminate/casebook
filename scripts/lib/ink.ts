/** Compiles Ink at build time and walks the compiled JSON for tags and diverts. */
import { Compiler } from 'inkjs/compiler/Compiler';
import { CompilerOptions } from 'inkjs/compiler/CompilerOptions';
import { JsonFileHandler } from 'inkjs/compiler/FileHandler/JsonFileHandler';

export interface InkMessage {
  line: number | undefined;
  message: string;
}

export interface CompiledInk {
  /** Compiled story JSON, or null if compilation failed. */
  json: Record<string, unknown> | null;
  errors: InkMessage[];
  warnings: InkMessage[];
}

const MESSAGE = /^(?:ERROR|WARNING|TODO|RUNTIME ERROR|RUNTIME WARNING):\s*(?:'[^']*'\s*)?(?:line (\d+):\s*)?(.*)$/s;

function parseMessage(raw: string): InkMessage {
  const m = MESSAGE.exec(raw.trim());
  return m ? { line: m[1] ? Number(m[1]) : undefined, message: m[2]!.trim() } : { line: undefined, message: raw };
}

export function compileInk(source: string, filename: string): CompiledInk {
  const errors: InkMessage[] = [];
  const warnings: InkMessage[] = [];
  const options = new CompilerOptions(
    filename,
    [],
    false,
    (message: string, type: number) => {
      // ErrorType: 0 author (TODO), 1 warning, 2 error
      if (type === 2) errors.push(parseMessage(message));
      else if (type === 1) warnings.push(parseMessage(message));
    },
    new JsonFileHandler({ [filename]: source }),
  );
  try {
    const story = new Compiler(source, options).Compile();
    const text = story.ToJson();
    return { json: errors.length || !text ? null : JSON.parse(text), errors, warnings };
  } catch (e) {
    if (!errors.length) errors.push({ line: undefined, message: (e as Error).message });
    return { json: null, errors, warnings };
  }
}

type Json = unknown;

function walk(node: Json, visit: (node: Json, siblings: Json[] | null, index: number) => void) {
  if (Array.isArray(node)) {
    node.forEach((child, i) => {
      visit(child, node, i);
      walk(child, visit);
    });
  } else if (node && typeof node === 'object') {
    for (const child of Object.values(node)) {
      visit(child, null, -1);
      walk(child, visit);
    }
  }
}

export interface InkTag {
  text: string;
  /** True if the tag contains Ink logic, e.g. `# speaker: {who}`. The player cannot check those. */
  dynamic: boolean;
}

/** Every tag in the compiled story, in source order. */
export function collectTags(json: Json): InkTag[] {
  const tags: InkTag[] = [];
  walk(json, (node, siblings, i) => {
    // Current format: "#", "^text", …, "/#"
    if (node === '#' && siblings) {
      let text = '';
      let dynamic = false;
      for (let j = i + 1; j < siblings.length && siblings[j] !== '/#'; j++) {
        const part = siblings[j];
        if (typeof part === 'string' && part.startsWith('^')) text += part.slice(1);
        else dynamic = true;
      }
      tags.push({ text: text.trim(), dynamic });
    }
    // Legacy format: { "#": "text" }
    if (node && typeof node === 'object' && !Array.isArray(node) && typeof (node as Record<string, Json>)['#'] === 'string') {
      tags.push({ text: String((node as Record<string, Json>)['#']).trim(), dynamic: false });
    }
  });
  return tags;
}

/** Names of the top-level knots (and functions). */
export function knotNames(json: Json): string[] {
  const root = (json as { root?: Json[] }).root;
  const named = Array.isArray(root) ? root[root.length - 1] : null;
  if (!named || typeof named !== 'object') return [];
  return Object.keys(named).filter((k) => k !== 'global decl' && !k.startsWith('#'));
}

/** Top-level knot names that something diverts to, calls, tunnels into or counts visits of. */
export function referencedKnots(json: Json): Set<string> {
  const refs = new Set<string>();
  walk(json, (node) => {
    if (!node || typeof node !== 'object' || Array.isArray(node)) return;
    const o = node as Record<string, Json>;
    if (o['var'] === true) return; // divert to a variable: cannot be resolved statically
    for (const key of ['->', 'f()', '->t->', '^->', 'CNT?']) {
      const target = o[key];
      if (typeof target === 'string' && !target.startsWith('.')) refs.add(target.split('.')[0]!);
    }
  });
  return refs;
}

/** 1-based line numbers in the source where `# <text>` appears. */
export function linesOfTag(source: string, text: string): number[] {
  const escaped = text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s*');
  const re = new RegExp(`#\\s*${escaped}\\s*(#|//|$)`);
  return source.split('\n').flatMap((line, i) => (re.test(line) ? [i + 1] : []));
}

/** 1-based line number of `=== name ===`. */
export function lineOfKnot(source: string, name: string): number | undefined {
  const re = new RegExp(`^\\s*={2,}\\s*(function\\s+)?${name}\\b`);
  const i = source.split('\n').findIndex((line) => re.test(line));
  return i === -1 ? undefined : i + 1;
}
