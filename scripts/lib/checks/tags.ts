import {
  TAGS,
  isTagName,
  medicineKey,
  parseMedicineArg,
  parseBedside,
  parseTag,
  parseVisualArg,
  type TagName,
} from '../../../engine/src/tags.ts';
import { collectTags, linesOfTag, tagContext } from '../ink.ts';
import { EXAMPLES } from '../problems.ts';
import { type CaseCheck, medicinesOf, mustBeReviewed } from './context.ts';

/** What the story shows, by name: what is never shown is then a warning (unused.ts). */
export interface Used {
  reports: Set<string>;
  pads: Set<string>;
  lists: Set<string>;
  listPicks: Set<string>;
  picks: Set<string>;
  quizzes: Set<string>;
  /** By tag. */
  differentials: Record<string, Set<string>>;
  calcs: Set<string>;
  /** Outcome (# rx:) → a line its choice is on. */
  rxChoices: Map<string, number | undefined>;
  /** The ambulance's call is shown. */
  prealert: boolean;
  /** The learner's medicines are shown beside the plan. */
  compared: boolean;
}

interface Where {
  file: string;
  line: number | undefined;
  example: string;
}

/** Every use of a tag: it is one we have, written as it should be, and what it names exists. */
export function checkTags(k: CaseCheck): Used {
  const { c, inkFile, lib } = k;
  const { problems } = lib;
  const { ink, inkSource } = c;
  const used: Used = {
    reports: new Set(),
    pads: new Set(),
    lists: new Set(),
    listPicks: new Set(),
    picks: new Set(),
    quizzes: new Set(),
    differentials: {},
    calcs: new Set(),
    rxChoices: new Map(),
    prealert: false,
    compared: false,
  };
  const names = medicinesOf(k);
  const occurrences = new Map<string, number>();
  for (const tag of collectTags(ink.json)) {
    const lines = linesOfTag(inkSource, tag.text);
    const nth = occurrences.get(tag.text) ?? 0;
    occurrences.set(tag.text, nth + 1);
    if (nth > 0 && lines.length <= 1) continue; // same tag text, same source line: report it once
    const at = { file: inkFile, line: lines[nth] ?? lines[0], example: EXAMPLES.tags };
    if (tag.dynamic) {
      problems.error({
        ...at,
        code: 'dynamic-tag',
        message: `tag "${tag.text}" contains Ink logic, which the player cannot render`,
        fix: 'move the logic outside the tag: use a conditional around the whole line instead',
      });
      continue;
    }
    const parsed = parseTag(tag.text);
    if (!parsed.ok) {
      const name = tag.text.split(':')[0]!.trim();
      const known = Object.keys(TAGS).join(', ');
      problems.error({
        ...at,
        code: isTagName(name) ? 'tag-argument' : 'unknown-tag',
        message: `# ${tag.text}: ${parsed.error}`,
        fix: isTagName(name)
          ? `write it like: ${TAGS[name].example}`
          : `use one of: ${known} (run \`pnpm tags\`). New tags are added in engine/src/tags.ts`,
      });
      continue;
    }
    TAG_CHECKS[parsed.tag.name]?.({ name: parsed.tag.name, arg: parsed.tag.arg ?? '', at, k, used, names });
  }
  return used;
}

/** One use of a tag, in the case being checked. */
interface TagUse {
  name: TagName;
  /** Its argument, or "". */
  arg: string;
  at: Where;
  k: CaseCheck;
  used: Used;
  names: ReturnType<typeof medicinesOf>;
}
type TagCheck = (use: TagUse) => void;

/** A visual, and the step it opens at. */
const visual: TagCheck = ({ arg, at, k }) => {
  const { lib } = k;
  const { problems, visuals } = lib;
  const v = parseVisualArg(arg);
  const found = visuals.get(v.id);
  mustBeReviewed(k, found?.file);
  if (!found) {
    problems.error({
      ...at,
      code: 'missing-visual',
      message: `visual "${v.id}" does not exist`,
      fix: `use one of: ${[...visuals.keys()].join(', ')} (pnpm visuals describes them); or add content/visuals/<subject>/${v.id}.yaml by copying one`,
      example: EXAMPLES.visual,
    });
  } else if (v.step && !found.visual.steps.some((s) => s.id === v.step)) {
    problems.error({
      ...at,
      code: 'visual-step',
      message: `visual "${v.id}" has no step "${v.step}"`,
      fix: `use one of its steps: ${found.visual.steps.map((s) => s.id).join(', ')}`,
      example: found.file,
    });
  }
};

/** History is what was found: a pertinent negative belongs in the story, where it rules a choice in or out. */
const history: TagCheck = ({ arg, at, k }) => {
  const { lib } = k;
  const { problems } = lib;
  if (/^(no|not|nil|denies|never|without)\b/i.test(arg.trim())) {
    problems.warn({
      ...at,
      code: 'history-negative',
      message: `# history: "${arg.trim()}" is a negative; History in the notes holds what was found`,
      fix: 'say it in the story, where it rules a choice in or out, and leave it out of # history:; or note the positive finding instead',
    });
  }
};

/** A medicine: on the patient's list, or started here with its dose. */
const medicine: TagCheck = ({ name, arg, at, k, names }) => {
  const { meta, yamlFile, lib } = k;
  const { problems } = lib;
  if (!meta) return;
  const { drug, dose } = parseMedicineArg(arg);
  if (!((name === 'start' || name === 'found') && dose) && !names.knownMedicines.has(medicineKey(drug))) {
    problems.error({
      ...at,
      code: 'unknown-medicine',
      message: `# ${name}: "${drug}" is not on the patient's medicines list`,
      fix: names.onRecord.length
        ? `use one of: ${[...new Set([...names.onRecord, ...names.startedWithDose, ...names.onPads])].join(', ')}; or add it under medicines: in ${yamlFile}`
        : `list the patient's medicines under medicines: in ${yamlFile}, or start it with a dose: # start: ${drug}, <dose>`,
      example: EXAMPLES.case,
    });
  }
};

/** A prescription pad or a medicines chart; a chart is judged against a plan. */
const prescribe: TagCheck = ({ arg, at, k, used }) => {
  const { c, meta, yamlFile, lib, broken } = k;
  const { problems } = lib;
  const { dir } = c;
  used.pads.add(arg);
  if (!c.prescriptions.has(arg) && !broken.pads.has(arg)) {
    problems.error({
      ...at,
      code: 'missing-prescription',
      message: `prescription "${arg}" does not exist`,
      fix: `create ${dir}/prescriptions/${arg}.yaml by copying the example case's, or fix the spelling`,
      example: EXAMPLES.prescription,
    });
  }
  if (c.prescriptions.get(arg)?.prescription.chart && meta) {
    used.compared = true;
    if (meta.plan.length === 0) {
      problems.error({
        ...at,
        code: 'no-plan',
        message: `medicines chart "${arg}" is judged against an expert's plan, but this case has no plan`,
        fix: `add plan: to ${yamlFile}: for each medicine on the chart, what an expert would do (keep, start, stop, hold, change), and else: <rx> where differing leads somewhere worse`,
        example: EXAMPLES.chart,
      });
    }
  }
};

/** An image, or one to mark (# spot:). */
const image: TagCheck = ({ name, arg, at, k }) => {
  const { lib } = k;
  const { problems, media } = lib;
  const m = media.get(arg);
  mustBeReviewed(k, m?.file);
  if (!m) {
    problems.error({
      ...at,
      code: 'missing-image',
      message: `image "${arg}" is not in content/media/`,
      fix: `add it with pnpm media add <file> --from <url> --id ${arg}, or fix the spelling`,
      example: EXAMPLES.media,
    });
  } else if (name === 'spot' && !m.image.spot) {
    problems.error({
      ...at,
      code: 'missing-image',
      message: `image "${arg}" has no spot: to ask what to find`,
      fix: `add spot: to ${m.file}, or show it with "# image: ${arg}"`,
      example: EXAMPLES.media,
    });
  }
};

/** An ECG, on paper or on a monitor. */
const ecg: TagCheck = ({ arg, at, k, name }) => {
  const { lib } = k;
  const { problems, ecgs } = lib;
  mustBeReviewed(k, ecgs.get(arg)?.file);
  if (!ecgs.has(arg)) {
    problems.error({
      ...at,
      code: 'missing-ecg',
      message: `ECG "${arg}" is not in content/media/ecg/`,
      fix: `choose one in the ECG picker (pnpm dev --drafts, then /casebook/v1/drafts/ecg/) and bring it in with pnpm media ecg ptb-xl:<number> --id ${arg}, or fix the spelling`,
    });
  } else if (name !== 'bedside' && ecgs.get(arg)!.ecg.rhythm) {
    problems.error({
      ...at,
      code: 'missing-ecg',
      message: `"${arg}" is an arrest rhythm, one lead for a bedside monitor, not a 12-lead`,
      fix: `play it with # bedside: ECG ${arg}`,
    });
  }
};

/** A bedside monitor: how it is written is checked as it is read, so what is left is the ECG it plays. */
const bedside: TagCheck = (use) => {
  const state = parseBedside(use.arg);
  if (typeof state === 'string' || !state.ecg) return;
  ecg({ ...use, arg: state.ecg });
  const played = use.k.lib.ecgs.get(state.ecg)?.ecg;
  if (!played) return;
  const { hr } = state;
  const say = (message: string, fix: string) => use.k.lib.problems.error({ ...use.at, code: 'bedside-rate', message, fix });
  if (!played.rhythm) {
    if (!hr) say(`ECG "${state.ecg}" has no HR to be played at`, 'add HR, near the rate it was recorded at');
  } else if (played.rhythm.rate === null) {
    if (hr) say(`"${state.ecg}" has no rate a monitor could count, but HR says ${hr}`, 'leave HR out: the monitor shows --');
  } else if (hr !== played.rhythm.rate)
    say(
      `"${state.ecg}" is played as it was recorded, at ${played.rhythm.rate} a minute, but HR ${hr ? `says ${hr}` : 'is left out'}`,
      `write HR ${played.rhythm.rate}`,
    );
};

/** The ambulance's call: there to show. */
const prealert: TagCheck = ({ at, k, used }) => {
  const { meta, yamlFile, lib } = k;
  used.prealert = true;
  if (meta && !meta.prealert) {
    lib.problems.error({
      ...at,
      code: 'missing-prealert',
      message: '# prealert shows the ambulance’s call, but case.yaml has none',
      fix: `add prealert: to ${yamlFile}: headline, arriving, age, time, problem, information, signs, signs_at and treatment`,
      example: EXAMPLES.bedside,
    });
  }
};

/** The record and its playback go by the story's clock. */
const clocked: TagCheck = ({ at, k, name }) => {
  if (/^\s*VAR\s+clock\b/m.test(k.c.inkSource)) return;
  k.lib.problems.error({
    ...at,
    code: 'missing-clock',
    message: `# ${name} goes by the story's clock, but case.ink has no VAR clock`,
    fix: 'add near the top: VAR clock = 600   // minutes since midnight: 10:00; then add to it as things take time: ~ clock += 4',
    example: EXAMPLES.bedside,
  });
};

/** A patient list. */
const list: TagCheck = ({ arg, at, k, used }) => {
  const { c, lib, broken } = k;
  const { problems } = lib;
  const { dir } = c;
  used.lists.add(arg);
  if (!c.lists.has(arg) && !broken.lists.has(arg)) {
    problems.error({
      ...at,
      code: 'missing-list',
      message: `patient list "${arg}" does not exist`,
      fix: `create ${dir}/sources/${arg}.yaml by copying ${EXAMPLES.list}, or fix the spelling`,
      example: EXAMPLES.list,
    });
  }
};

/** A pick list, from case.yaml, or a patient list's "who first?". */
const pick: TagCheck = ({ arg, at, k, used }) => {
  const { c, meta, yamlFile, lib } = k;
  const { problems } = lib;
  if (c.lists.has(arg)) {
    used.listPicks.add(arg);
    if (!c.lists.get(arg)!.pick) {
      problems.error({
        ...at,
        code: 'missing-pick',
        message: `patient list "${arg}" has no first: to ask who to see first`,
        fix: `add first: to ${c.lists.get(arg)!.file}, or show the list alone with "# list: ${arg}"`,
        example: EXAMPLES.list,
      });
    }
  } else if (meta) {
    used.picks.add(arg);
    if (!Object.hasOwn(meta.picks, arg)) {
      problems.error({
        ...at,
        code: 'missing-pick',
        message: `pick list "${arg}" is not in case.yaml`,
        fix: `add it under picks: in ${yamlFile}, copying the example case's, or fix the spelling`,
        example: `${EXAMPLES.case}case.yaml`,
      });
    }
  }
};

/** Which patient was drawn: only where one is. */
const patients: TagCheck = ({ at, k }) => {
  const { meta, yamlFile, lib } = k;
  const { problems } = lib;
  if (meta && !meta.random) {
    problems.error({
      ...at,
      code: 'patients-random',
      message: '# patients shows which patient was drawn, but this case draws none',
      fix: `add random: true to ${yamlFile}, with a version for each patient; or take the tag out`,
      example: EXAMPLES.differential,
    });
  }
};

/** A test, from one of the case's differentials. */
const test: TagCheck = ({ arg, at, k }) => {
  const { meta, yamlFile, lib } = k;
  const { problems } = lib;
  if (meta && !Object.values(meta.differentials).some((d) => Object.hasOwn(d.tests, arg))) {
    const known = Object.values(meta.differentials).flatMap((d) => Object.keys(d.tests));
    problems.error({
      ...at,
      code: 'missing-test',
      message: `test "${arg}" is not under tests: in a differential`,
      fix: known.length
        ? `use one of: ${known.join(', ')}; or add it in ${yamlFile}`
        : `add tests: to the differential in ${yamlFile}`,
      example: EXAMPLES.differential,
    });
  }
};

/** A differential, at whichever stage. */
const differential: TagCheck = ({ name, arg, at, k, used }) => {
  const { meta, yamlFile, lib, cite } = k;
  const { problems, findings } = lib;
  if (meta) {
    (used.differentials[name] ??= new Set()).add(arg);
    const mine = meta.differentials[arg];
    if (!mine) {
      problems.error({
        ...at,
        code: 'missing-differential',
        message: `differential "${arg}" is not in case.yaml`,
        fix: `add it under differentials: in ${yamlFile}, copying ${EXAMPLES.differential}, or fix the spelling`,
        example: EXAMPLES.differential,
      });
    } else {
      for (const q of Object.keys(Object.values(mine.patients)[0] ?? {}))
        for (const a of Object.values(findings[q]?.answers ?? {}))
          for (const [c, s] of Object.entries(a.shifts)) if (mine.diagnoses.includes(c)) cite(s.ref);
    }
  }
};

/** A quiz: for a primer or exam practice, not a case. */
const quiz: TagCheck = ({ arg, at, k, used }) => {
  const { meta, yamlFile, lib } = k;
  const { problems } = lib;
  if (!meta) return;
  used.quizzes.add(arg);
  if (!Object.hasOwn(meta.quizzes, arg)) {
    problems.error({
      ...at,
      code: 'missing-quiz',
      message: `quiz "${arg}" is not in case.yaml`,
      fix: `add it under quizzes: in ${yamlFile}, copying the example primer's, or fix the spelling`,
      example: `${EXAMPLES.primer}case.yaml`,
    });
  }
  // One decision per moment, in a case: a quiz is for teaching (a primer) or exam practice.
  if (meta.kind === 'case') {
    problems.error({
      ...at,
      code: 'quiz-in-case',
      message: 'a quiz asks several questions at once, and a case asks one decision at a time',
      fix: 'use an Ink choice or a # pick here; or, if this teaches first, set kind: primer (or kind: practice for exam practice) in case.yaml',
      example: `${EXAMPLES.primer}case.ink`,
    });
  }
};

/** A calculator, whose result the story reads. */
const calculator: TagCheck = ({ arg, at, k, used }) => {
  const { c, meta, yamlFile, lib } = k;
  const { problems } = lib;
  const { inkSource } = c;
  if (!meta) return;
  used.calcs.add(arg);
  if (!Object.hasOwn(meta.calculators, arg)) {
    problems.error({
      ...at,
      code: 'missing-calculator',
      message: `calculator "${arg}" is not in case.yaml`,
      fix: `add it under calculators: in ${yamlFile} (see the end of the example case's), or fix the spelling`,
      example: `${EXAMPLES.case}case.yaml`,
    });
  } else if (!new RegExp(`^\\s*VAR\\s+${arg.replace(/-/g, '_')}\\b`, 'm').test(inkSource)) {
    problems.warn({
      ...at,
      code: 'calculator-var',
      message: `the story never reads the learner's result: there is no VAR ${arg.replace(/-/g, '_')}`,
      fix: `declare it at the top of case.ink, e.g. VAR ${arg.replace(/-/g, '_')} = 0, then respond to the learner's answer, e.g. {${arg.replace(/-/g, '_')} < 30: …}`,
    });
  }
};

/** The learner's medicines beside an expert's plan. */
const compare: TagCheck = ({ at, k, used }) => {
  const { meta, yamlFile, lib } = k;
  const { problems } = lib;
  if (meta) {
    used.compared = true;
    if (meta.plan.length === 0) {
      problems.error({
        ...at,
        code: 'no-plan',
        message: "# compare shows the learner's medicines beside an expert's plan, but this case has no plan",
        fix: `add plan: to ${yamlFile}: for each medicine, what an expert would do (keep, start, restart, stop, hold, change) and why`,
        example: `${EXAMPLES.case}case.yaml`,
      });
    }
  }
};

/** The GP record: only with medicines on it. */
const gpRecord: TagCheck = ({ at, k }) => {
  const { meta, yamlFile, lib } = k;
  const { problems } = lib;
  if (meta && meta.medicines.length === 0) {
    problems.error({
      ...at,
      code: 'no-medicines',
      message: '# medicines shows the GP record, but this case lists no medicines',
      fix: `list them under medicines: in ${yamlFile}, with the patient's allergies under patient:`,
      example: `${EXAMPLES.case}case.yaml`,
    });
  }
};

/** One of the case's reports. */
const report: TagCheck = ({ arg, at, k, used }) => {
  const { c, lib, broken } = k;
  const { problems } = lib;
  const { dir } = c;
  used.reports.add(arg);
  if (!c.reports.has(arg) && !broken.reports.has(arg)) {
    problems.error({
      ...at,
      code: 'missing-report',
      message: `report "${arg}" does not exist`,
      fix: `create ${dir}/reports/${arg}.yaml by copying one from the example case, or fix the spelling`,
      example: EXAMPLES.report,
    });
  }
};

/** An aside, from content/asides/. */
const aside: TagCheck = ({ arg, at, k }) => {
  const { lib, cite } = k;
  const { problems, asides } = lib;
  asides.get(arg)?.refs.forEach(cite);
  if (asides.has(arg)) mustBeReviewed(k, `content/asides/${arg}.md`);
  if (!asides.has(arg)) {
    problems.error({
      ...at,
      code: 'missing-aside',
      message: `aside "${arg}" does not exist`,
      fix: `create content/asides/${arg}.md by copying the example, or fix the spelling`,
      example: EXAMPLES.aside,
    });
  }
};

/** A pearl, from content/pearls/. */
const pearl: TagCheck = ({ arg, at, k }) => {
  const { lib, cite } = k;
  const { problems, pearls } = lib;
  pearls.get(arg)?.refs.forEach(cite);
  if (pearls.has(arg)) mustBeReviewed(k, `content/pearls/${arg}.yaml`);
  if (!pearls.has(arg)) {
    problems.error({
      ...at,
      code: 'missing-pearl',
      message: `pearl "${arg}" does not exist`,
      fix: `create content/pearls/${arg}.yaml by copying the example, or fix the spelling`,
      example: EXAMPLES.pearl,
    });
  }
};

/** A reference, from content/refs/. */
const ref: TagCheck = ({ arg, at, k }) => {
  const { inkFile, lib, cite } = k;
  const { checkRef } = lib;
  cite(arg);
  checkRef(arg, inkFile, at.line);
};

/** A speaker, declared in case.yaml. */
const speaker: TagCheck = ({ arg, at, k }) => {
  const { meta, yamlFile, lib } = k;
  const { problems } = lib;
  if (meta && !Object.hasOwn(meta.speakers, arg)) {
    problems.error({
      ...at,
      code: 'unknown-speaker',
      message: `speaker "${arg}" is not declared in case.yaml`,
      fix: `add it under speakers: in ${yamlFile}, e.g. "  ${arg}: Mrs Hale", or fix the spelling`,
      example: EXAMPLES.case,
    });
  }
};

/** What each tag's argument must name. One not here needs only to be written as engine/src/tags.ts says. */
const TAG_CHECKS: Partial<Record<TagName, TagCheck>> = {
  speaker,
  history,
  why: aside,
  report,
  compare,
  medicines: gpRecord,
  prescribe,
  rx: ({ arg, at, used: { rxChoices } }) => void (rxChoices.has(arg) || rxChoices.set(arg, at.line)),
  image,
  spot: image,
  ecg,
  monitor: ecg,
  bedside,
  prealert,
  scribe: clocked,
  playback: clocked,
  list,
  pick,
  patients,
  gather: differential,
  stand: differential,
  commit: differential,
  trail: differential,
  reasoning: differential,
  test,
  quiz,
  widget: calculator,
  start: medicine,
  found: medicine,
  change: medicine,
  hold: medicine,
  stop: medicine,
  visual,
  pearl,
  ref,
};

/** Ink attaches a tag on its own line to the next line, so some tags must sit at a line's end. */
export function checkTagPlacement(k: CaseCheck) {
  const { c, inkFile, lib } = k;
  const { problems } = lib;
  const { inkSource } = c;
  inkSource.split('\n').forEach((sourceLine, i) => {
    const ctx = tagContext(sourceLine);
    if (ctx.tagIndex === -1) return;
    for (const m of sourceLine
      .slice(ctx.tagIndex)
      .replace(/\/\/.*$/, '')
      .matchAll(/#\s*([a-z]+)/g)) {
      const name = m[1]!;
      if (!isTagName(name)) continue;
      const placement = TAGS[name].placement;
      const at = { code: 'tag-placement', file: inkFile, line: i + 1, example: EXAMPLES.tags };
      if (placement === 'line-end' && !ctx.content) {
        problems.error({
          ...at,
          message: `# ${name} is on a line of its own, so Ink would attach it to the next line of text`,
          fix: `move it to the end of the line it belongs to, like: ${TAGS[name].example}`,
        });
      }
      if (placement === 'choice' && !(ctx.isChoice && (!ctx.hasBrackets || ctx.inBrackets))) {
        problems.error({
          ...at,
          message: ctx.isChoice
            ? `# ${name} is outside the choice's [brackets], so it is not attached to the choice`
            : `# ${name} only works on a choice`,
          fix: `put it inside the square brackets, like: ${TAGS[name].example}`,
        });
      }
    }
  });
}
