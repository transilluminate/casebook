import { practiceStart, stretchStart } from '../../../engine/src/player/pathway-parts.ts';
import type { LoadedCase } from '../loaded-content.ts';
import type { Problems } from '../problems.ts';
import type { PathwayYaml } from '../schemas.ts';

/** Verbs that name no behaviour anyone could watch or assess: an outcome starting with one says too little. */
const VAGUE_VERBS = ['understand', 'know', 'be aware', 'appreciate', 'have knowledge', 'learn about', 'be familiar'];

/**
 * Verbs whose activity the engine can see in a case: an outcome starting with one, served by no case that has the
 * learner do it, is out of line with its cases (constructive alignment). Other verbs are left to the reviewer.
 */
const VERB_ACTIVITY: { verb: RegExp; tag: RegExp; doing: string; building: string }[] = [
  { verb: /^calculat/i, tag: /#\s*widget:/, doing: 'calculate', building: 'a calculator (# widget:)' },
  { verb: /^prescrib/i, tag: /#\s*prescribe:/, doing: 'prescribe', building: 'a prescription pad (# prescribe:)' },
];

/**
 * A pathway's topic outcomes against its cases: each outcome served by a case, each case serving an outcome, and each
 * worded as something a learner does. A pathway without any yet is left alone (pnpm topic asks for them), and its
 * cases may keep module codes.
 */
export function checkTopicOutcomes(
  file: string,
  lines: string[],
  meta: PathwayYaml,
  targets: LoadedCase[],
  lineOf: (caseId: string) => number | undefined,
  problems: Problems,
  read: (file: string) => string,
) {
  const start = lines.findIndex((l) => /^outcomes:/.test(l));
  if (!meta.outcomes.length) return; // pnpm topic asks for them
  const outcomeLine = (id: string) => {
    const i = lines.findIndex((l, n) => n > start && new RegExp(`^\\s*-?\\s*id:\\s*${id}\\s*$`).test(l));
    return i === -1 ? undefined : i + 1;
  };
  const ids = meta.outcomes.map((o) => o.id);
  const seen = new Set<string>();
  for (const o of meta.outcomes) {
    if (seen.has(o.id)) {
      problems.error({
        code: 'duplicate-outcome',
        file,
        line: outcomeLine(o.id),
        message: `outcome ${o.id} is listed twice`,
        fix: 'give each outcome its own id',
      });
    }
    seen.add(o.id);
    const vague = VAGUE_VERBS.find((v) => o.text.toLowerCase().startsWith(v));
    if (vague) {
      problems.warn({
        code: 'outcome-vague',
        file,
        line: outcomeLine(o.id),
        message: `${o.id} starts with "${o.text.split(' ').slice(0, vague.split(' ').length).join(' ')}", which names nothing a learner does that anyone could see`,
        fix: 'a nudge, not a rule: what would a learner do to show it? Try identify, interpret, calculate, select, explain, counsel or weigh up',
      });
    }
  }
  if (meta.outcomes.length > 8) {
    problems.warn({
      code: 'outcomes-many',
      file,
      line: start + 1,
      message: `${meta.outcomes.length} topic outcomes: more than 8 is more than one topic can serve well`,
      fix: 'merge the ones that overlap, or split the topic',
    });
  }

  // A case that didn't load has its own error; coverage would only add noise.
  if (targets.some((t) => !t.meta)) return;
  const practice = practiceStart(targets.map((t) => ({ kind: t.meta?.kind ?? 'case' })));
  const main = stretchStart(targets.slice(0, practice).map((t) => ({ tier: t.meta?.tier ?? 'core' })));
  const servedBy = new Map<string, number[]>(ids.map((id) => [id, []]));
  targets.forEach((t, i) => {
    if (!t.meta) return;
    const yamlFile = `${t.dir}/case.yaml`;
    const line =
      read(yamlFile)
        .split('\n')
        .findIndex((l) => /^outcomes:/.test(l)) + 1 || undefined;
    for (const code of t.meta.outcomes) {
      if (servedBy.has(code)) servedBy.get(code)!.push(i);
      else {
        problems.error({
          code: 'unknown-topic-outcome',
          file: yamlFile,
          line,
          message: `"${code}" is not one of the topic outcomes in ${file} (${ids.join(', ')})`,
          fix: /^LO/i.test(code)
            ? `module codes now go on the pathway's topic outcomes, under serves:; here, cite the topic outcomes this case serves, e.g. outcomes: [${ids.slice(0, 2).join(', ')}]`
            : `use one of ${ids.join(', ')}, or add it to the pathway's outcomes:`,
        });
      }
    }
    if (!t.meta.outcomes.some((c) => servedBy.has(c))) {
      problems.error({
        code: 'case-no-outcome',
        file,
        line: lineOf(t.id),
        message: `"${t.id}" serves none of this topic's outcomes`,
        fix: `cite the ones it serves in ${yamlFile}, outcomes: [${ids[0]}]; if it serves none, ask whether it belongs in this topic, or whether the outcomes have fallen behind the cases`,
      });
    }
  });
  for (const o of meta.outcomes) {
    const served = servedBy.get(o.id)!;
    const activity = VERB_ACTIVITY.find((a) => a.verb.test(o.text));
    if (!activity || !served.length || served.some((i) => activity.tag.test(targets[i]!.inkSource))) continue;
    problems.warn({
      code: 'outcome-not-practised',
      file,
      line: outcomeLine(o.id),
      message: `${o.id} says learners ${activity.doing}, but none of the cases that serve it has them ${activity.doing}`,
      fix: `add ${activity.building} to a case that serves ${o.id}, or reword the outcome to say what the cases have learners do`,
    });
  }
  for (const [id, served] of servedBy) {
    if (!served.length) {
      problems.error({
        code: 'outcome-unserved',
        file,
        line: outcomeLine(id),
        message: `no case serves ${id}`,
        fix: `cite ${id} in the outcomes: of each case that teaches it; if none does, write one, or drop the outcome`,
      });
    } else if (served.every((i) => i >= main)) {
      problems.warn({
        code: 'outcome-only-optional',
        file,
        line: outcomeLine(id),
        message: `only cases a learner can skip serve ${id} (going further, or exam practice)`,
        fix: `serve it in a main case too, or ask whether it is an outcome for everyone`,
      });
    }
  }
}
