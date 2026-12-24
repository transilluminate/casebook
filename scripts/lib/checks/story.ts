import { knotNames, lineOfKnot, referencedKnots } from '../ink.ts';
import { EXAMPLES } from '../problems.ts';
import { type CaseCheck, NON_CLINICAL } from './context.ts';

/** Ink compile errors, including dead diverts. */
export function checkInkErrors(k: CaseCheck) {
  const { c, inkFile, lib } = k;
  const { problems } = lib;
  const { ink } = c;
  for (const e of ink.errors) {
    const dead = /Divert target not found/i.test(e.message);
    problems.error({
      code: dead ? 'dead-divert' : 'ink',
      file: inkFile,
      line: e.line,
      message: e.message,
      fix: dead
        ? 'check the knot name spelling; knots are declared as === name === and diverted to with -> name'
        : 'fix the Ink syntax (see https://github.com/inkle/ink/blob/master/Documentation/WritingWithInk.md)',
      example: `${EXAMPLES.case}case.ink`,
    });
  }
  for (const w of ink.warnings) {
    problems.warn({ code: 'ink', file: inkFile, line: w.line, message: w.message, fix: 'see the Ink warning above' });
  }
}

/** Versions: by setting or patient, declared in case.yaml, read in Ink as VAR version. Professions are gone. */
export function checkVersions(k: CaseCheck) {
  const { c, meta, yamlFile, inkFile, lib } = k;
  const { problems } = lib;
  const { inkSource } = c;
  {
    const lines = inkSource.split('\n');
    const lineOf = (re: RegExp) => {
      const i = lines.findIndex((l) => re.test(l));
      return i === -1 ? undefined : i + 1;
    };
    const roleLine = lineOf(/^\s*VAR\s+role\b/);
    if (roleLine) {
      problems.error({
        code: 'role-retired',
        file: inkFile,
        line: roleLine,
        message: 'cases no longer vary by profession, so nothing sets VAR role',
        fix: `to vary the setting or patient, declare versions: in ${yamlFile} (e.g. community: In the community) and read VAR version in Ink`,
        example: `${EXAMPLES.case}case.yaml`,
      });
    }
    const versions = Object.keys(meta?.versions ?? {});
    const versionLine = lineOf(/^\s*VAR\s+version\b/);
    if (versions.length && !versionLine) {
      problems.error({
        code: 'version-var',
        file: inkFile,
        message: `${yamlFile} declares versions, but case.ink has no VAR version to read them`,
        fix: `add near the top: VAR version = "${versions[0]}"   // set by the player from ?version=`,
        example: `${EXAMPLES.case}case.ink`,
      });
    }
    if (meta && !versions.length && versionLine) {
      problems.error({
        code: 'version-var',
        file: inkFile,
        line: versionLine,
        message: 'case.ink reads VAR version, but the case declares no versions',
        fix: `declare them under versions: in ${yamlFile}, default first; or remove VAR version`,
        example: `${EXAMPLES.case}case.yaml`,
      });
    }
    if (versions.length) {
      lines.forEach((text, i) => {
        if (text.trim().startsWith('//')) return;
        for (const m of text.matchAll(/\bversion\s*[!=]=\s*"([^"]*)"/g)) {
          if (versions.includes(m[1]!)) continue;
          problems.error({
            code: 'unknown-version',
            file: inkFile,
            line: i + 1,
            message: `"${m[1]}" is not one of this case's versions`,
            fix: `use one of: ${versions.join(', ')}; or add it under versions: in ${yamlFile}`,
            example: `${EXAMPLES.case}case.yaml`,
          });
        }
      });
    }
  }
}

/** A pick's choices appear once the learner is done, so its scene needs one: the story waits for them. */
export function checkChoicesWait(k: CaseCheck) {
  const { c, inkFile, lib } = k;
  const { problems } = lib;
  const { inkSource } = c;
  {
    let pick: number | null = null;
    let what = 'pick list';
    let choices: number[] = [];
    /** Knots the scene goes straight on to: a menu several scenes share holds their choices. */
    let onTo: string[] = [];
    const withChoices = new Set(
      inkSource
        .split(/^=+\s*(?=\w)/m)
        .flatMap((k) => (/^\s*[*+]/m.test(k.slice(k.indexOf('\n'))) ? [/^\w+/.exec(k)?.[0] ?? ''] : [])),
    );
    const flush = () => {
      if (pick !== null && choices.length === 0 && !onTo.some((k) => withChoices.has(k))) {
        problems.error({
          code: 'pick-choice',
          file: inkFile,
          line: pick,
          message: `a ${what}'s scene has no choices, so the story would run on before the learner is done with it`,
          fix: `end the scene with a choice that appears once they are done, e.g. ${what === 'quiz' ? '* [On to the summary]' : '* [Send her home]'} -> <next knot>`,
          example: `${EXAMPLES.case}case.ink`,
        });
      }
      pick = null;
      choices = [];
      onTo = [];
    };
    inkSource.split('\n').forEach((text, i) => {
      // Without its comments: one may name a tag ("set by # gather:").
      const line = text.replace(/(?<!:)\/\/.*$/, '').trim();
      if (!line) return;
      if (!/^[*+]/.test(line)) onTo.push(...[...line.matchAll(/->\s*(\w+)/g)].map((m) => m[1]!));
      if (/^=+\s*\w/.test(line)) flush();
      else if (/#\s*(pick|widget|quiz|gather|stand|commit)\s*:/.test(line)) {
        pick = i + 1;
        what = /#\s*widget\s*:/.test(line)
          ? 'calculator'
          : /#\s*quiz\s*:/.test(line)
            ? 'quiz'
            : /#\s*gather\s*:/.test(line)
              ? 'history and examination'
              : /#\s*(stand|commit)\s*:/.test(line)
                ? 'question of where they stand'
                : 'pick list';
      } else if (/^[*+]/.test(line)) choices.push(i + 1);
    });
    flush();
  }
}

/** Observations reach the story, not only the case notes, which learners may keep folded. The demo is not clinical. */
export function checkObservationsSaid(k: CaseCheck) {
  const { c, inkFile, lib } = k;
  const { problems } = lib;
  const { topic, inkSource } = c;
  if (!NON_CLINICAL.has(topic)) {
    for (const { line, missing } of obsOnlyInNotes(inkSource)) {
      problems.warn({
        code: 'obs-notes-only',
        file: inkFile,
        line,
        message: `${missing.join(', ')} ${missing.length === 1 ? 'reaches' : 'reach'} only the case notes, which learners may keep folded`,
        fix: `if ${missing.length === 1 ? 'it matters' : 'they matter'} to the decision, say ${missing.length === 1 ? 'it' : 'them'} in the scene too (e.g. "Her BP is 128/76."); if not, leave ${missing.length === 1 ? 'it' : 'them'} out`,
        example: `${EXAMPLES.case}case.ink`,
      });
    }
  }
}

/**
 * Each `# obs:` whose values the story never says: not on its own line, nor in the scene's text after it (up to the
 * next choice, knot or divert). A value counts as said when its numbers appear ("BP 128/76" → 128/76), or, with no
 * numbers, its words ("Display SERVICE" → SERVICE).
 */
export function obsOnlyInNotes(inkSource: string): { line: number; missing: string[] }[] {
  const lines = inkSource.split('\n');
  const textOf = (l: string) =>
    l
      .replace(/\/\/.*$/, '')
      .split('#')[0]!
      .trim();
  const out: { line: number; missing: string[] }[] = [];
  lines.forEach((sourceLine, i) => {
    const m = /#\s*obs\s*:([^#]*)/.exec(sourceLine.replace(/\/\/.*$/, ''));
    if (!m) return;
    let scene = textOf(sourceLine);
    for (const next of lines.slice(i + 1)) {
      const t = next.trim();
      if (/^(\*|\+|=|->|<-)/.test(t)) break;
      if (t.startsWith('//')) continue;
      scene += ' ' + textOf(next);
    }
    const said = scene.toLowerCase();
    const missing = m[1]!
      .split(';')
      .map((v) => v.trim())
      .filter(Boolean)
      .filter((v) => {
        const numbers = v.match(/\d+(?:[.,/]\d+)*/g);
        const words = numbers ? numbers : v.split(/\s+/).slice(1);
        return !words.every((w) => said.includes(w.toLowerCase()));
      });
    if (missing.length) out.push({ line: i + 1, missing });
  });
  return out;
}

/** Dead story nobody can reach. */
export function checkKnotsReached(k: CaseCheck) {
  const { c, inkFile, lib } = k;
  const { problems } = lib;
  const { ink, inkSource } = c;
  const referenced = referencedKnots(ink.json);
  for (const knot of knotNames(ink.json)) {
    if (!referenced.has(knot)) {
      problems.error({
        code: 'unreferenced-knot',
        file: inkFile,
        line: lineOfKnot(inkSource, knot),
        message: `knot "${knot}" is never diverted to, so no player can reach it`,
        fix: `add a choice or divert that leads to it (-> ${knot}), or delete it`,
      });
    }
  }
}
