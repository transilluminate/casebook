/** Compiles Ink at build time and walks the compiled JSON for tags and diverts. */
import { Compiler } from 'inkjs/compiler/Compiler';
import { CompilerOptions } from 'inkjs/compiler/CompilerOptions';
import { JsonFileHandler } from 'inkjs/compiler/FileHandler/JsonFileHandler';
import type { StoryMap } from '../../engine/src/manifest.ts';
import { STAGES, parseTag, type Outcome } from '../../engine/src/tags.ts';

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

const compiled = new Map<string, CompiledInk>();

/**
 * Compiles a story. The same source gives the same result, so it is compiled once: the preview and the tests check
 * every case again after each change. Each caller gets its own copy, to change as it likes.
 */
export function compileInk(source: string, filename: string): CompiledInk {
  const key = `${filename}\n${source}`;
  let result = compiled.get(key);
  if (!result) compiled.set(key, (result = compile(source, filename)));
  return structuredClone(result);
}

function compile(source: string, filename: string): CompiledInk {
  const errors: InkMessage[] = [];
  const warnings: InkMessage[] = [];
  const options = new CompilerOptions(
    filename,
    [],
    true, // count visits to every knot, so the branch map knows where the learner has been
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

/** Abbreviations a knot name may hold, as they are written. Add to it when the map shows one in lower case. */
const ABBREVIATIONS: Record<string, string> = Object.fromEntries(
  [
    'AF',
    'AKI',
    'BP',
    'CKD',
    'COPD',
    'CT',
    'DOAC',
    'DVT',
    'ECG',
    'eGFR',
    'GP',
    'INR',
    'IV',
    'LMWH',
    'MI',
    'NSAID',
    'PE',
    'PPI',
    'TTR',
    'UTI',
  ].map((a) => [a.toLowerCase(), a]),
);

/** `assess_stroke_risk` → `Assess stroke risk`; `ask_inr` → `Ask INR`, `egfr` → `eGFR` */
export function humanise(name: string): string {
  const words = name
    .replace(/[_-]+/g, ' ')
    .trim()
    .split(' ')
    .map((w) => ABBREVIATIONS[w] ?? w)
    .join(' ');
  return /^[a-z]+$/.test(words.split(' ')[0]!) ? words.charAt(0).toUpperCase() + words.slice(1) : words;
}

/**
 * The knots of a story and the diverts between them, for the branch map.
 * Functions (`=== function name ===`, or anything called as `name()`) are left out: they are not places in the story.
 */
export function storyMap(json: Json, source = ''): StoryMap {
  const root = (json as { root?: Json[] }).root;
  if (!Array.isArray(root)) return { start: null, nodes: [], edges: [] };
  const named = (root[root.length - 1] ?? {}) as Record<string, Json>;
  const knots = knotNames(json);
  const knotSet = new Set(knots);

  const functions = new Set<string>([...source.matchAll(/^\s*={2,}\s*function\s+(\w+)/gm)].map((m) => m[1]!));
  walk(json, (node) => {
    const target = node && typeof node === 'object' && !Array.isArray(node) ? (node as Record<string, Json>)['f()'] : null;
    if (typeof target === 'string') functions.add(target.split('.')[0]!);
  });

  const targetsIn = (container: Json): string[] => {
    const out: string[] = [];
    walk(container, (node) => {
      if (!node || typeof node !== 'object' || Array.isArray(node)) return;
      const o = node as Record<string, Json>;
      if (o['var'] === true) return;
      for (const key of ['->', '->t->', '^->']) {
        const target = o[key];
        if (typeof target === 'string' && !target.startsWith('.')) {
          const knot = target.split('.')[0]!;
          if (knotSet.has(knot) && !functions.has(knot) && !out.includes(knot)) out.push(knot);
        }
      }
    });
    return out;
  };

  const places = knots.filter((k) => !functions.has(k));
  const edges: [string, string][] = [];
  const nodes = places.map((id) => {
    for (const to of targetsIn(named[id])) if (to !== id) edges.push([id, to]);
    const outcomes: Outcome[] = [];
    for (const tag of collectTags(named[id])) {
      const parsed = parseTag(tag.text);
      if (parsed.ok && parsed.tag.name === 'outcome' && !outcomes.includes(parsed.tag.arg as Outcome)) {
        outcomes.push(parsed.tag.arg as Outcome);
      }
    }
    return { id, label: humanise(id), outcomes };
  });
  const start = targetsIn(root.slice(0, -1))[0] ?? places[0] ?? null;
  return { start, nodes, edges };
}

/** Stage names from `# stage:` tags, in source order, each once. */
export function stagesOf(source: string): string[] {
  const stages: string[] = [];
  for (const m of source.matchAll(/#\s*stage\s*:\s*([^#\n]*?)\s*(?=#|\/\/|$)/gm)) {
    if (m[1] && !stages.includes(m[1])) stages.push(m[1]);
  }
  // In the one order every case shares, wherever the knots happen to sit in the file.
  const at = (s: string) => (STAGES as readonly string[]).indexOf(s);
  return stages.sort((a, b) => at(a) - at(b));
}

/** Text before the first `#` on a source line (ignoring `//` comments), i.e. what the tag is attached to. */
export function tagContext(line: string): {
  content: string;
  isChoice: boolean;
  hasBrackets: boolean;
  inBrackets: boolean;
  tagIndex: number;
} {
  const code = line.replace(/\/\/.*$/, '');
  const tagIndex = code.indexOf('#');
  const content = (tagIndex === -1 ? code : code.slice(0, tagIndex)).trim();
  const isChoice = /^[*+]/.test(content.replace(/^-\s*/, '').trim());
  const open = code.indexOf('[');
  const close = code.indexOf(']');
  const inBrackets = open !== -1 && open < tagIndex && (close === -1 || close > tagIndex);
  return { content, isChoice, hasBrackets: open !== -1, inBrackets, tagIndex };
}
