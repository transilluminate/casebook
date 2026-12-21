/**
 * A text player: a case as a learner would read it, for AI playtesters and quick reading. It drives the engine's own
 * game model (engine/src/player/game.ts) and tag registry, so it plays exactly what the browser plays.
 * Stateless: every run replays its moves from the start. `pnpm play` is the command; tests/validator/play.test.ts.
 *
 * Moves, in order:
 *   3              take the 3rd choice shown
 *   rx:a/b/c       fill in the prescription pad shown, one option per part in order, then sign and issue it
 *   chart:continue,stop,change=5 mg oral once a day;Paracetamol 500mg tablets=1
 *                  write up the medicines chart shown: a decision per row, in order (continue, restart, hold, stop,
 *                  change=<new dose, or its number>), then any medication added (<medicine>=<ready-made number, or
 *                  the dose written out>), and sign
 *   pick:1,3       tick options 1 and 3 on the pick list shown, then Done
 *   quiz:2,1,4     answer the quiz shown: option 2 to question 1, option 1 to question 2, and so on, then Submit
 *   guess:2        answer the prediction on the report shown with option 2 (guess:look to skip)
 *   calc:30        answer the calculator shown, worked out your own way (here, 30 mL/min)
 */
import type { At, CaseFile, CaseImage, EcgMark, Prescription, Report, Shape, Visual } from '../../engine/src/manifest.ts';
import { LIST_LABEL, RX_LABEL } from '../../engine/src/manifest.ts';
import { describe as countsSay } from '../../engine/src/player/counts.ts';
import { balanceSentence } from '../../engine/src/player/balance.ts';
import { FACTOR, caseValues, judge, readNumber, working } from '../../engine/src/player/calc.ts';
import { search } from '../../engine/src/player/formulary.ts';
import {
  Game,
  compareWithPlan,
  defaultMedicines,
  deriveRail,
  type MedicineMode,
  type Passage,
} from '../../engine/src/player/game.ts';
import { travel, verdict } from '../../engine/src/player/loop.ts';
import { markOf, summary, totals } from '../../engine/src/player/pick.ts';
import { listsShown, staleLines } from '../../engine/src/player/PatientList.tsx';
import { found, marksOf, middleOf, spotSummary } from '../../engine/src/player/spot.ts';
import { optionMark, summary as quizSummary } from '../../engine/src/player/quiz.ts';
import {
  doseText,
  equivalentsIn,
  listedAs,
  offPisteHint,
  optionsFor,
  pharmacistFor,
  queriesFor,
  findingsWritten,
  rightOnPads,
} from '../../engine/src/player/prescription.ts';
import { medicineKey, parseVisualArg, type Tier } from '../../engine/src/tags.ts';
import {
  changeDoses,
  chartProblem,
  chartRows,
  decisionLabel,
  decisionsFor,
  type Charted,
  type Decision,
} from '../../engine/src/player/chart.ts';

export interface PlayOptions {
  tier?: Tier;
  version?: string;
  /** Only the scene happening now, not the whole story so far. */
  last?: boolean;
  /** How pads offer medicines; as in the browser, the tier decides unless this does. */
  medicines?: MedicineMode;
  /** The names a searchable pad searches (content.formulary.names). */
  formulary?: string[];
  /** The names an order pad searches instead: the learner formulary's products (learnerSearch). */
  learner?: string[];
}

/** What one run keeps between moves. */
interface Session {
  /** Report id → option guessed, or 'look'. */
  guesses: Map<string, string>;
  /** In search mode, the names searchable pads search; otherwise null. */
  names: string[] | null;
  /** In search mode, the names order pads search; otherwise null. */
  learner: string[] | null;
  /** What find: moves turned up, to print at the end. */
  found: string[];
}

const ENDING: Record<string, string> = {
  good: 'Good',
  partial: 'Partly right',
  harm: 'Harm',
  referred: 'Referred',
};

const plain = (html: string) =>
  html
    .replace(/<\/(p|li|h\d)>/g, '\n')
    .replace(/<li>/g, '- ')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{2,}/g, '\n')
    .trim();

const indent = (text: string, by = '    ') =>
  text
    .split('\n')
    .map((l) => by + l)
    .join('\n');

export function play(file: CaseFile, moves: string[], options: PlayOptions = {}): string {
  const tier = options.tier ?? 'core';
  // In the author's order, so pick:1,3 means the same options on every run.
  const game = new Game(file, { tier, version: options.version, rewind: 'off', shuffle: false });
  const searching = (options.medicines ?? defaultMedicines(tier)) === 'search';
  const s: Session = {
    guesses: new Map(),
    names: searching ? (options.formulary ?? null) : null,
    learner: searching ? (options.learner ?? null) : null,
    found: [],
  };
  let problem = '';

  for (const move of moves) {
    const done = apply(game, s, move);
    if (done !== true) {
      problem = `Could not do "${move}": ${done}. Stopped there.`;
      break;
    }
  }

  const out: string[] = [];
  const from = options.last ? game.passages.length - 1 : 0;
  game.passages.slice(from).forEach((p, k) => {
    const i = from + k;
    out.push(`── Scene ${i + 1} ──`);
    out.push(...renderPassage(file, game, p, i, s));
    if (p.chose) out.push('', `> You chose: ${p.wrote ? `prescribed ${p.wrote.drug} ${p.wrote.dose}` : p.chose.text}`);
    out.push('');
  });
  if (s.found.length) out.push(...s.found, '');
  out.push(...whatNext(file, game, s));
  if (problem) out.push('', problem);
  return out.join('\n');
}

/** One move; true if it was made, or why not. */
function apply(game: Game, s: Session, move: string): true | string {
  const file = game.file;
  const guesses = s.guesses;
  const now = game.passages[game.passages.length - 1]!;
  if (/^\d+$/.test(move)) {
    const shown = game.visibleChoices[Number(move) - 1];
    if (!shown) return `there are ${game.visibleChoices.length} choices to take now`;
    return game.choose(shown.index) || 'that choice is not open';
  }
  const [kind, rest = ''] = [move.slice(0, move.indexOf(':')), move.slice(move.indexOf(':') + 1)];
  if (kind === 'rx') {
    const padId = tagArg(now, 'prescribe');
    const pad = padId ? file.prescriptions[padId] : undefined;
    if (!padId || !pad) return 'there is no prescription pad in this scene';
    if (pad.chart) return 'this is a medicines chart: write it up with chart:<a decision per row>, e.g. chart:continue,stop';
    const names = pad.searchable ? searched(s, pad) : null;
    const values = rxValues(pad, rest, names);
    if (names && values.drug && listedAs(pad, values.drug) === undefined) {
      return names.includes(values.drug)
        ? `no path for ${values.drug} in this case. It may be right or wrong: talk it over with your tutor. ${offPisteHint(pad)}`
        : `"${values.drug}" is not a medicine name: find:<words> searches for one`;
    }
    const blocks = pharmacistFor(pad, values).blocks;
    if (blocks.length)
      return `the dispensing pharmacist rings: "${values.drug}, ${values.dose}? I can’t dispense this as it is: ${blocks.join('; ')}." Change it`;
    return game.prescribe(padId, values) || `fill in every part, in order: ${pad.fields.map((f) => RX_LABEL[f.key]).join(' / ')}`;
  }
  if (kind === 'chart') {
    const padId = tagArg(now, 'prescribe');
    const pad = padId ? file.prescriptions[padId] : undefined;
    if (!padId || !pad?.chart) return 'there is no medicines chart in this scene';
    const c = chartMove(pad, game.chartNow, rest, searched(s, pad));
    if (typeof c === 'string') return c;
    return chartProblem(pad, game.chartNow, c) ?? (game.chart(padId, c) || 'the story has no choice for that outcome');
  }
  if (kind === 'find') {
    const padId = tagArg(now, 'prescribe');
    const pad = padId ? file.prescriptions[padId] : undefined;
    const names = pad ? searched(s, pad) : s.names;
    if (!names) return 'find: searches medicines only when pads are searched (--medicines=search)';
    const hits = search(names, rest);
    s.found.push(`[Search: ${rest}]`, ...(hits.length ? hits.map((h) => `    ${h}`) : ['    Nothing matches.']));
    return true;
  }
  if (kind === 'pick') {
    const id = game.pickShown;
    const pick = id ? file.picks[id] : undefined;
    if (!id || !pick) return 'there is no pick list in this scene';
    const ticked = rest.split(',').map((s) => pick.options[Number(s.trim()) - 1]?.text);
    if (ticked.some((t) => !t)) return `tick options by number, 1 to ${pick.options.length}`;
    return game.pick(id, ticked as string[]) || (pick.choose ? `tick 1 to ${pick.choose}, once` : 'tick at least one, once');
  }
  if (kind === 'spot') {
    const id = game.spotShown;
    const image = id ? file.images[id] : undefined;
    if (!id || !image?.spot) return 'there is no image to spot on in this scene';
    // spot:none is an answer: nothing they would act on.
    const taps = rest.trim() === 'none' ? [] : rest.split(';').map((t) => t.split(',').map((n) => Number(n.trim())));
    if (taps.some((t) => t.length !== 2 || t.some((n) => !(n >= 0 && n <= 1))))
      return 'mark places as x,y fractions of the image (0 to 1), several separated by ;, e.g. spot:0.25,0.5;0.55,0.5';
    return game.spot(id, taps as At[]) || `mark up to ${image.spot.most} places (or spot:none), once`;
  }
  if (kind === 'quiz') {
    const id = game.quizShown;
    const quiz = id ? file.quizzes[id] : undefined;
    if (!id || !quiz) return 'there is no quiz in this scene';
    const answers = rest.split(',').map((s) => Number(s.trim()) - 1);
    const n = quiz.questions.length;
    if (answers.length !== n || answers.some((a, i) => !(a >= 0 && a < quiz.questions[i]!.options.length)))
      return `answer ${n === 2 ? 'both' : `all ${n}`} questions, an option number each, e.g. quiz:${quiz.questions.map(() => 1).join(',')}`;
    return game.quiz(id, answers) || 'submitted once only';
  }
  if (kind === 'calc') {
    const id = game.calcShown;
    if (!id) return 'there is no calculator in this scene';
    const answer = readNumber(rest);
    if (answer === null) return 'calc:<your answer>, e.g. calc:30';
    return game.work(id, answer) || 'answered once only';
  }
  if (kind === 'guess') {
    const waiting = reportsIn(now).find((r) => file.reports[r]?.predict && !guesses.has(r));
    if (!waiting) return 'no report in this scene is waiting for a guess';
    const predict = file.reports[waiting]!.predict!;
    if (rest === 'look') {
      if (!game.guess(waiting, '')) return 'this guess is required: guess by number';
      guesses.set(waiting, 'look');
    } else {
      const option = predict.options[Number(rest) - 1];
      if (!option) return `guess by number, 1 to ${predict.options.length}${predict.required ? '' : ', or guess:look'}`;
      game.guess(waiting, option);
      guesses.set(waiting, option);
    }
    return true;
  }
  return 'moves are a choice number, rx:a/b/c, chart:continue,stop, pick:1,3, quiz:2,1,4, guess:2 or calc:30';
}

const DECISION_WORDS: Record<string, Decision> = {
  continue: 'continue',
  c: 'continue',
  keep: 'continue',
  'keep-held': 'continue',
  restart: 'restart',
  r: 'restart',
  hold: 'hold',
  h: 'hold',
  stop: 'stop',
  s: 'stop',
  change: 'change',
  x: 'change',
};

/** "continue,stop,change=5 mg oral once a day;Paracetamol 500mg tablets=1" → what is signed, or why it can't be. */
function chartMove(
  pad: Prescription,
  rows: ReturnType<typeof chartRows>,
  text: string,
  names: string[] | null,
): Charted | string {
  const [decisions = '', ...lines] = text.split(';');
  const said = decisions.trim() ? decisions.split(',').map((d) => d.trim()) : [];
  if (said.length !== rows.length)
    return `give a decision for each of the ${rows.length} medicines, in order: ${rows.map((r) => r.drug).join(', ')}`;
  const out: Charted = { rows: [], started: [] };
  for (const [i, word] of said.entries()) {
    const row = rows[i]!;
    const [w = '', dose = ''] = [word.split('=')[0]!.trim().toLowerCase(), word.slice(word.indexOf('=') + 1).trim()];
    const decision = DECISION_WORDS[w];
    if (!decision || !decisionsFor(row).includes(decision))
      return `${row.drug}: choose ${decisionsFor(row)
        .map((d) => (d === 'change' ? 'change=<new dose>' : d))
        .join(', ')}`;
    if (decision !== 'change') {
      out.rows.push({ drug: row.drug, decision });
      continue;
    }
    if (!word.includes('=')) return `${row.drug}: give the new dose, change=<dose>`;
    const offered = changeDoses(pad, row.drug);
    const picked = offered && /^\d+$/.test(dose) ? offered[Number(dose) - 1] : dose;
    out.rows.push({ drug: row.drug, decision, dose: picked ?? dose });
  }
  for (const l of lines.filter((l) => l.trim())) {
    const at = l.lastIndexOf('=');
    if (at < 0)
      return `start a medicine as <medicine>=<ready-made number>, e.g. ${Object.keys(pad.order?.products ?? {})[0] ?? 'Paracetamol 500mg tablets'}=1`;
    const name = l.slice(0, at).trim();
    const n = l.slice(at + 1).trim();
    const products = Object.entries(pad.order?.products ?? {});
    // A product by its name; or a medicine by its id or name ("bisoprolol"), the product then its ready-made's.
    const byMedicine = products.filter(
      ([product, medicine]) => medicine === medicineKey(name) || medicineKey(product).split(' ')[0] === medicineKey(name),
    );
    const product = optionsFor(pad, 'drug', undefined).find((o) => medicineKey(o) === medicineKey(name));
    if (!product && !byMedicine.length)
      return names?.some((x) => medicineKey(x) === medicineKey(name))
        ? `no path for ${name} in this case. It may be right or wrong: talk it over with your tutor. ${offPisteHint(pad)}`
        : `"${name}" is not a medicine on this chart's list`;
    // Numbered as renderChart lists them: the medicine's ready-mades, whichever product each is for.
    const medicine = product ? pad.order?.products[listedAs(pad, product)!] : byMedicine[0]![1];
    const ready = (pad.order?.readyMade ?? []).filter((r) => r.medicine === medicine);
    // A ready-made by its number, or the dose and directions written out, as the form would write them.
    const picked = /^\d+$/.test(n) ? ready[Number(n) - 1] : undefined;
    const dose = /^\d+$/.test(n) ? picked?.text : n;
    if (!dose) return `${name}: a ready-made prescription by number, 1 to ${ready.length}, or the dose written out`;
    const ofMedicine = products.filter(([, m]) => m === medicine).map(([p]) => p);
    // The product: named, the ready-made's, the only one, or the one whose strength is the dose (1.25 mg: 1.25mg tablets).
    const amount = /^(\d+(?:\.\d+)?) ?(mg|g|micrograms)\b/.exec(dose);
    const ofStrength = amount
      ? ofMedicine.filter((p) => new RegExp(`(^|\\D)${amount[1]!.replace('.', '\\.')}${amount[2]}\\b`).test(p))
      : [];
    const drug =
      product ??
      picked?.product ??
      (ofMedicine.length === 1 ? ofMedicine[0] : ofStrength.length === 1 ? ofStrength[0] : undefined);
    if (!drug) return `${name} comes as ${ofMedicine.join(' or ')}: name the product, e.g. ${ofMedicine[0]}=${n}`;
    out.started.push({ drug, dose });
  }
  return out;
}

/** A reference as its title and where the link goes, so a tester can see where it lands. */
const refText = (file: CaseFile, id: string) => (file.refs[id] ? `${file.refs[id].title} <${file.refs[id].url}>` : id);

/**
 * "Co-codamol 8/500 tablets/two tablets/…" → one value per part. A "/" can be inside an option, so each part takes as
 * many pieces as make one of its options, and one piece if none do.
 */
function rxValues(pad: Prescription, text: string, names: string[] | null): Record<string, string> {
  const pieces = text.split('/');
  const values: Record<string, string> = {};
  for (const f of pad.fields) {
    const candidates = f.key === 'drug' && names ? names : optionsFor(pad, f.key, values.drug);
    const options = candidates.map((o) => o.toLowerCase());
    let take = 1;
    for (let n = pieces.length; n > 1; n--) {
      if (options.includes(pieces.slice(0, n).join('/').trim().toLowerCase())) {
        take = n;
        break;
      }
    }
    const said = pieces.splice(0, take).join('/').trim();
    values[f.key] = candidates.find((o) => o.toLowerCase() === said.toLowerCase()) ?? said;
  }
  return values;
}

const tagArg = (p: Passage, name: string) => p.lines.flatMap((l) => l.tags).find((t) => t.name === name)?.arg;
const reportsIn = (p: Passage) => p.lines.flatMap((l) => l.tags.filter((t) => t.name === 'report' && t.arg).map((t) => t.arg!));

function renderPassage(file: CaseFile, game: Game, p: Passage, i: number, s: Session): string[] {
  const guesses = s.guesses;
  const out: string[] = [];
  for (const line of p.lines) {
    const before: string[] = [];
    const after: string[] = [];
    let speaker = '';
    for (const t of line.tags) {
      const arg = t.arg ?? '';
      switch (t.name) {
        case 'stage':
          before.push(`== Stage: ${arg} ==`);
          break;
        case 'timeskip':
          before.push(`[Time: ${arg}]`);
          break;
        case 'obs':
          before.push(`[Observations: ${arg}]`);
          break;
        case 'labs':
          before.push(`[Results: ${arg}]`);
          break;
        case 'speaker':
          speaker = file.speakers[arg] ?? arg;
          break;
        case 'why': {
          const a = file.asides[arg];
          if (a) after.push(`[Why? ${a.title}]`, indent(plain(a.html)));
          break;
        }
        case 'pearl': {
          const pearl = file.pearls[arg];
          if (pearl) after.push(`[Pearl: ${pearl.title}] ${pearl.fact}`, ...(pearl.flavour ? [indent(pearl.flavour)] : []));
          break;
        }
        case 'ref':
          after.push(`[Reference: ${refText(file, arg)}]`);
          break;
        case 'report':
          after.push(...renderReport(file.reports[arg], guesses.get(arg)));
          break;
        case 'medicines':
          after.push(...renderRecord(file));
          break;
        case 'visual':
          after.push(...renderVisual(file, arg));
          break;
        case 'compare': {
          const chart = deriveRail(game.passages.slice(0, i + 1), file.medicines).medicines;
          after.push(...renderCompare(file, chart));
          break;
        }
        case 'prescribe':
          after.push(
            ...(file.prescriptions[arg]?.chart
              ? renderChart(file, arg, p, chartRows(deriveRail(game.passages.slice(0, i + 1), file.medicines).medicines), s)
              : renderPad(file, arg, p, s)),
          );
          break;
        case 'pick':
          after.push(...renderPick(file, arg, p));
          break;
        case 'list':
          after.push(...renderList(file, arg));
          break;
        case 'image':
          after.push(...renderImage(file, arg));
          break;
        case 'ecg':
          after.push(...renderEcg(file, arg));
          break;
        case 'monitor':
          after.push(...renderMonitor(file, arg));
          break;
        case 'spot':
          after.push(...renderSpot(file, arg, p));
          break;
        case 'quiz':
          after.push(...renderQuiz(file, arg, p));
          break;
        case 'widget':
          after.push(...renderCalc(file, arg, p));
          break;
        case 'outcome':
          after.push(`ENDING: ${ENDING[arg] ?? arg}`);
          break;
        case 'start':
        case 'found':
        case 'stop':
        case 'hold':
        case 'change': {
          const word = { start: 'Started', found: 'Found, not on the record', stop: 'Stopped', hold: 'Held', change: 'Changed' }[
            t.name
          ];
          after.push(`[Case notes: ${word}: ${arg}]`);
          break;
        }
        case 'widget':
          after.push(`[Widget: ${arg}]`);
          break;
        default:
          break; // tier, quip, scope and the like change nothing a reader sees here
      }
    }
    out.push(...before);
    if (line.text) out.push(speaker ? `${speaker}: ${line.text}` : line.text);
    out.push(...after);
  }
  return out;
}

function renderReport(report: Report | undefined, guess: string | undefined): string[] {
  if (!report) return [];
  const out = [`[Report: ${report.title}${report.taken ? `, taken ${report.taken}` : ''}]`];
  if (report.predict) {
    const p = report.predict;
    if (!guess) {
      out.push(`    Before it unrolls: ${p.question}`);
      p.options.forEach((o, k) => out.push(`      ${k + 1}. ${o}`));
      out.push('    (guess:N to answer, or guess:look to skip)');
      return out;
    }
    const said =
      guess === 'look'
        ? `You didn't guess. The answer: ${p.answer}.`
        : guess === p.answer
          ? `You guessed ${guess}: right.`
          : `You guessed ${guess}. The answer: ${p.answer}.`;
    out.push(`    ${said}${p.why ? ` ${p.why}` : ''}`);
  }
  if (report.kind === 'results') {
    for (const s of report.sections) {
      if (s.name) out.push(`    ${s.name}`);
      for (const r of s.rows) {
        const flag = r.flag ? ` ${r.flag}` : '';
        const range = r.range ? ` (range ${r.range})` : '';
        const was = r.was ? `, was ${r.was}${r.wasFlag ? ` ${r.wasFlag}` : ''}` : '';
        out.push(`      ${r.name}: ${r.value}${r.unit ? ` ${r.unit}` : ''}${flag}${range}${was}`);
      }
    }
  } else if (report.kind === 'micro') {
    out.push(`    Specimen: ${report.specimen}`);
    for (const [label, value] of report.microscopy) out.push(`      ${label}: ${value}`);
    out.push(`    Grew: ${report.organisms.map((o) => (o.count ? `${o.name} (${o.count})` : o.name)).join('; ') || 'nothing'}`);
    for (const s of report.sensitivities) {
      out.push(
        `      ${s.drug}: ${s.results.map((r) => ({ S: 'sensitive', I: 'intermediate', R: 'resistant', '': 'not tested' })[r]).join(', ')}`,
      );
    }
    if (report.comment) out.push(`    Comment: ${report.comment}`);
  } else if (report.kind === 'text') {
    out.push(indent(plain(report.html)));
  }
  return out;
}

function renderRecord(file: CaseFile): string[] {
  const allergies = file.patient?.allergies;
  return [
    '[GP record: medicines]',
    ...file.medicines.map((m) => `      ${m.drug}: ${m.dose}${m.for ? `, for ${m.for}` : ''}${m.note ? ` (${m.note})` : ''}`),
    `    Allergies: ${allergies === undefined || allergies === null ? 'not recorded' : allergies.length ? allergies.join('; ') : 'none known'}`,
    ...(file.patient?.problems?.length ? [`    Problems: ${file.patient.problems.join('; ')}`] : []),
  ];
}

function renderVisual(file: CaseFile, arg: string): string[] {
  const { id, step: stepId } = parseVisualArg(arg);
  const v: Visual | undefined = file.visuals[id];
  if (!v) return [];
  const step = (stepId ? v.steps.find((s) => s.id === stepId) : v.steps[0]) as Visual['steps'][number] | undefined;
  const out = [`[Diagram (${v.kind}): ${v.title}]`];
  if (v.kind === 'counts' && step && 'counts' in step) {
    const against = step.vs ? v.steps.find((s) => s.id === step.vs) : undefined;
    out.push(`    Out of 100 ${v.of}, ${step.label.toLowerCase()}:`);
    for (const l of countsSay(v, step.counts, against && { label: against.label, counts: against.counts }))
      out.push(`      ${l}`);
  }
  if (v.kind === 'balance' && step && 'on' in step) out.push(`    ${balanceSentence(v, step.on)}`);
  if (v.kind === 'loop') {
    const s = v.steps.find((x) => x.id === step?.id);
    if (s?.push) out.push(`    ${verdict(v, s.push, travel(v, s.push, s.blocks))}`);
  }
  if (step?.caption)
    out.push(
      ...step.caption
        .trim()
        .split('\n')
        .map((l) => `    ${l.trim()}`),
    );
  return out;
}

function renderCompare(file: CaseFile, chart: ReturnType<typeof deriveRail>['medicines']): string[] {
  // As in the browser (Compare.tsx): medicines nobody touched and nobody explains go in one line at the end.
  const all = compareWithPlan(chart, file.plan, equivalentsIn(file.prescriptions), rightOnPads(file.prescriptions));
  const quiet = (r: (typeof all)[number]) => r.same && !r.you.length && !r.why;
  const rows = all.filter((r) => !quiet(r));
  const untouched = all.filter(quiet).map((r) => r.drug);
  const out = [
    '[Your medicines beside an expert’s]',
    `    The same as an expert for ${all.filter((r) => r.same).length} of ${all.length}.`,
  ];
  for (const r of rows) {
    const did =
      r.you.map((a) => a.kind + (a.dose ? ` ${a.dose}` : '')).join(', then ') || (r.onRecord ? 'no change' : 'not started');
    const you = r.unfound ? 'not found' : r.yourDrug ? `${r.yourDrug}, ${did}` : did;
    const expert =
      r.expert.join(', then ') + (r.expertDose ? ` ${r.expertDose}` : '') || (r.onRecord ? 'no change' : 'not started');
    const mark = r.same
      ? 'same'
      : r.instead
        ? 'different medicine'
        : r.otherStrength
          ? 'different strength'
          : r.otherDose
            ? 'different dose'
            : 'different';
    const or = r.or.length ? ` Or: ${r.or.join(', ')}.` : '';
    out.push(`    ${r.drug} (${mark}). You: ${you}. Expert: ${expert}.${or}${r.why ? ` ${r.why}` : ''}`);
  }
  if (untouched.length) out.push(`    You and an expert both left these alone: ${untouched.join(', ')}.`);
  return out;
}

/** What a pad's medicine search looks through: an order pad, the learner formulary; any other, all of dm+d. */
const searched = (s: Session, pad: Prescription): string[] | null => (pad.order ? s.learner : s.names);

function renderPad(file: CaseFile, id: string, p: Passage, s: Session): string[] {
  const pad = file.prescriptions[id];
  if (!pad) return [];
  if (p.wrote?.pad === id) {
    const out = [`[Prescription: ${pad.title}] Signed and issued: ${p.wrote.drug} ${doseText(pad, p.wrote.values)}`];
    // What the web player's note lists after the outcome: everything wrong with the order as written.
    const found = pad.order ? findingsWritten(pad, p.wrote.values) : [];
    if (found.length) out.push(`[On the order as written: ${found.map((f) => f.why).join('; ')}]`);
    // In the browser the learner can change it after the call; here it is kept, as written.
    const asks = queriesFor(pad, p.wrote.values);
    if (asks.length)
      out.push(
        `[The dispensing pharmacist rings: "${p.wrote.values.drug}, ${p.wrote.values.dose}? ${asks.join(' ')} Is that what you meant?" Kept.]`,
      );
    return out;
  }
  const out = [`[Prescription pad: ${pad.title}]${file.patient ? ` for ${file.patient.name}` : ''}`];
  for (const f of pad.fields) {
    if (f.key === 'drug' && searched(s, pad) && pad.searchable) {
      out.push(
        pad.order
          ? `    ${RX_LABEL[f.key]}: search the learner formulary with find:<words>, e.g. find:${Object.keys(pad.order.products)[0]?.split(' ')[0]!.toLowerCase() ?? 'paracetamol'}`
          : `    ${RX_LABEL[f.key]}: search all medicines with find:<words>, e.g. find:amoxicillin 500`,
      );
      continue;
    }
    const options = Array.isArray(f.options)
      ? f.options.join(' | ')
      : Object.entries(f.options)
          .map(([drug, opts]) => `for ${drug}: ${opts.join(' | ')}`)
          .join('; ');
    out.push(`    ${f.label ?? RX_LABEL[f.key]}: ${options}`);
  }
  // An order pad's ready-made prescriptions, as the engine judges them for this patient: for authors, never shown to learners.
  if (pad.order)
    out.push(
      '    Or write your own: <amount, or 1 to 2> <mg|g|micrograms|ml|tablets|capsules|units> <route> <how often, or once only> [when required] [for N days]',
    );
  if (pad.order?.supply) {
    out.push(
      '    Total to supply (a pharmacy dispenses this): end with ", supply <figures> (<words>) <tablets|capsules|ml>", e.g. ", supply 14 (fourteen) tablets"',
    );
    for (const [product, schedule] of Object.entries(pad.order.schedules))
      out.push(
        `      ${product}: Schedule ${schedule} controlled drug${schedule <= 3 ? ', the total in words and figures' : ''}`,
      );
  }
  const several = new Set(pad.orders?.map((o) => o.medicine)).size > 1;
  for (const o of pad.orders ?? [])
    out.push(`      (author) ${several ? `${o.medicine}: ` : ''}${o.text}: ${o.verdict}, ${o.why}`);
  return out;
}

function renderChart(file: CaseFile, id: string, p: Passage, rows: ReturnType<typeof chartRows>, s: Session): string[] {
  const pad = file.prescriptions[id]!;
  const chart = pad.chart!;
  if (p.charted?.pad === id) {
    const out = [`[Medicines chart: ${pad.title}] Signed:`];
    p.charted.rows.forEach((r, k) => {
      const row = rows[k];
      out.push(`    ${r.drug}: ${row ? decisionLabel(r.decision, row) : r.decision}${r.dose ? `, to ${r.dose}` : ''}`);
    });
    for (const l of p.charted.started) out.push(`    Started: ${l.drug} ${l.dose}`);
    return out;
  }
  const out = [`[Medicines chart: ${pad.title}]${file.patient ? ` for ${file.patient.name}` : ''}`];
  rows.forEach((r, k) => {
    const offered = changeDoses(pad, r.drug);
    const change = offered ? ` | change=${offered.map((d, j) => `${j + 1} (${d})`).join(' or ')}` : ' | change=<new dose>';
    const options = decisionsFor(r)
      .map((d) => (d === 'change' ? change.slice(3) : decisionLabel(d, r).toLowerCase().replace(' ', '-')))
      .join(' | ');
    out.push(`    ${k + 1}. ${r.drug}, now ${r.dose}${r.status === 'held' ? ' (held)' : ''}: ${options}`);
  });
  if (chart.most && pad.order) {
    out.push(
      '    Add medication: ;<medicine>=<ready-made number, or the dose written out> after the decisions, once per medicine',
    );
    if (searched(s, pad) && pad.searchable)
      out.push(
        `      Medicine: search the learner formulary with find:<words>, e.g. find:${Object.keys(pad.order.products)[0]?.split(' ')[0]!.toLowerCase() ?? 'paracetamol'}`,
      );
    else out.push(`      Medicine: ${optionsFor(pad, 'drug', undefined).join(' | ')}`);
    const several = new Set(pad.orders?.map((o) => o.medicine)).size > 1;
    out.push('      Ready-made prescriptions, by number for each medicine:');
    const count = new Map<string, number>();
    for (const o of pad.orders ?? []) {
      const n = (count.get(o.medicine) ?? 0) + 1;
      count.set(o.medicine, n);
      out.push(`        ${several ? `${o.medicine} ` : ''}${n}. ${o.text} (author: ${o.verdict}, ${o.why})`);
    }
  }
  return out;
}

function renderPick(file: CaseFile, id: string, p: Passage): string[] {
  const pick = file.picks[id];
  if (!pick) return [];
  const done = p.picked?.pick === id ? p.picked.chosen : null;
  const out = [
    `[${pick.title}] ${pick.ask}${pick.first ? ' (choose one)' : pick.choose ? ` (choose up to ${pick.choose})` : ''}`,
  ];
  pick.options.forEach((o, k) => {
    const pts = o.points !== null ? ` (+${o.points})` : '';
    if (!done) return out.push(`      ${k + 1}. ${o.text}${pts}`);
    const ticked = done.includes(o.text);
    const mark = markOf(o.expert, ticked, pick.first).label;
    out.push(`      ${ticked ? '[x]' : '[ ]'} ${o.text}${pts}: ${mark}.${o.why ? ` ${o.why}` : ''}`);
  });
  const score = done && totals(pick, done);
  if (done) out.push(`    ${summary(pick, done)}${score ? ` Your total: ${score.yours}. An expert's: ${score.expert}.` : ''}`);
  return out;
}

function renderQuiz(file: CaseFile, id: string, p: Passage): string[] {
  const quiz = file.quizzes[id];
  if (!quiz) return [];
  const done = p.quizzed?.quiz === id ? p.quizzed.answers : null;
  const out = [`[${quiz.title}]${quiz.ask ? ` ${quiz.ask}` : ''}`];
  quiz.questions.forEach((q, i) => {
    out.push(`  ${i + 1}. ${q.ask}`);
    if (q.bnf) out.push(`     Look it up in the BNF: ${q.bnf}`);
    q.options.forEach((o, k) => {
      if (!done) return out.push(`      ${k + 1}. ${o.text}`);
      const mark = optionMark(o, done[i] === k);
      out.push(`      ${done[i] === k ? '(x)' : '( )'} ${o.text}: ${mark ? `${mark.label}. ` : ''}${o.why}`);
    });
    if (done && q.refs.length) out.push(`     References: ${q.refs.map((r) => refText(file, r)).join('; ')}`);
  });
  if (done) out.push(`    ${quizSummary(quiz, done)}`);
  return out;
}

function renderCalc(file: CaseFile, id: string, p: Passage): string[] {
  const calc = file.calculators[id];
  if (!calc) return [];
  const out = [
    `[${calc.title}] CrCl (mL/min) = (140 − age) × weight (kg) × factor ÷ serum creatinine (µmol/L). The factor is ${FACTOR.F} for a woman, ${FACTOR.M} for a man.`,
  ];
  const done = p.worked?.widget === id ? p.worked.answer : null;
  if (done === null) return out;
  out.push(
    `    Your answer: ${done} mL/min. ${judge(calc, done).note}`,
    `    With the case's values: ${working(caseValues(calc))}`,
  );
  return out;
}

function whatNext(file: CaseFile, game: Game, s: Session): string[] {
  const guesses = s.guesses;
  const now = game.passages[game.passages.length - 1]!;
  const waiting = reportsIn(now).filter((r) => file.reports[r]?.predict && !guesses.has(r));
  const out: string[] = [];
  if (game.guessWaiting) out.push('A report needs your guess before the story goes on: guess:N.');
  else if (waiting.length)
    out.push('A report asks for a guess before it unrolls: guess:N, or guess:look. Taking a choice instead skips it.');
  const pad = tagArg(now, 'prescribe');
  const chart = pad ? file.prescriptions[pad]?.chart : undefined;
  if (pad && chart && !now.charted) {
    const rows = game.chartNow;
    out.push(
      `Write up the chart: chart:<a decision per row, in order>${chart.most ? '[;<medicine>=<ready-made number>]' : ''}, e.g. chart:${rows.map(() => 'continue').join(',')}`,
    );
  } else if (pad && !now.wrote && file.prescriptions[pad]) {
    const fields = file.prescriptions[pad].fields;
    const first = Array.isArray(fields[0]!.options) ? fields[0]!.options[0]! : '';
    const parts = fields.map((f) => (Array.isArray(f.options) ? f.options[0] : f.options[first]?.[0]));
    // Searching, the pad's own medicine would give the answer away.
    if (searched(s, file.prescriptions[pad]) && file.prescriptions[pad].searchable) parts[0] = '<a medicine find: turned up>';
    const example = parts.join('/');
    out.push(
      `Write the prescription: rx:${fields.map((f) => (f.label ?? RX_LABEL[f.key]).toLowerCase()).join('/')}, e.g. rx:${example}`,
    );
  }
  if (game.spotShown && !now.spotted)
    out.push('Mark what you see: spot:x,y;x,y (fractions of the image, 0 to 1), or spot:none, then the story goes on.');
  if (game.pickShown && !now.picked)
    out.push(
      file.picks[game.pickShown]?.first
        ? 'Choose who to see first: pick:2 (its number), then the story goes on.'
        : 'Tick what you would choose: pick:1,3 (option numbers), then the story goes on.',
    );
  const quizId = game.quizShown;
  if (quizId && !now.quizzed) {
    const n = file.quizzes[quizId]!.questions.length;
    out.push(
      `Answer ${n === 2 ? 'both' : `all ${n}`} questions, an option number for each in order (e.g. quiz:${Array(n).fill(1).join(',')}), then the story goes on.`,
    );
  }
  if (game.calcShown && !now.worked)
    out.push('Work it out from the case, your own way, and answer: calc:<mL/min> (e.g. calc:30), then the story goes on.');
  const choices = game.visibleChoices;
  if (choices.length) {
    out.push('Choices:');
    choices.forEach((c, k) => out.push(`  ${k + 1}. ${c.text}${c.tags.some((t) => t.name === 'scope') ? ' (referral)' : ''}`));
  } else if (game.ended) {
    // What the web player's note lists at the end: what the lists the case showed had out of date.
    const tagged = game.passages.flatMap((p) =>
      p.lines.flatMap((l) => l.tags.filter((t) => t.name === 'list').map((t) => t.arg ?? '')),
    );
    const stale = listsShown(file, tagged).flatMap(staleLines);
    if (stale.length) out.push(`[Out of date on the list: ${stale.join(' ')}]`);
    out.push('THE END.');
  }
  const rail = deriveRail(game.passages, file.medicines);
  const notes = [
    rail.stage && `Stage: ${rail.stage}`,
    (file.patient?.problems?.length || rail.history.length) &&
      `History: ${[...(file.patient?.problems ?? []), ...rail.history.map((h) => h.text)].join('; ')}`,
    rail.obs.length && `Observations: ${rail.obs.map((o) => `${o.name} ${o.value}`).join('; ')}`,
    rail.labs.length && `Results: ${rail.labs.map((l) => `${l.name} ${l.value}`).join('; ')}`,
    rail.medicines.length &&
      `Medicines: ${rail.medicines.map((m) => `${m.drug} ${m.dose}${m.status !== 'record' ? ` (${m.status})` : ''}`).join('; ')}`,
    (rail.reports.length || rail.seen.length) &&
      `Reports: ${[
        ...rail.reports.map((id) => file.reports[id]?.title ?? id),
        ...rail.seen.map((x) => (x.kind === 'ecg' ? file.ecgs?.[x.id]?.title : file.images[x.id]?.title) ?? x.id),
      ].join('; ')}`,
    file.caseRefs.length && `References: ${file.caseRefs.map((r) => refText(file, r)).join('; ')}`,
  ].filter(Boolean);
  if (notes.length) out.push('', '[Case notes]', ...notes.map((n) => `  ${n}`));
  return out;
}

/** A patient list as text: who wrote it and when, then a line per patient. Nothing says what is out of date. */
function renderList(file: CaseFile, id: string): string[] {
  const list = file.lists[id];
  if (!list) return [];
  return [
    `[${list.title}] written by ${list.written.by} at ${list.written.at}`,
    ...list.rows.map(
      (r) =>
        `    ${list.columns
          .filter((c) => r.cells[c] !== undefined)
          .map((c) => (c === 'where' ? r.cells[c] : `${LIST_LABEL[c]}: ${r.cells[c]}`))
          .join(' | ')}`,
    ),
  ];
}

const creditText = (image: CaseImage) => image.credit.parts.map((p) => p.text).join('');

/** A mark's middle, as x,y: for authors, to try a spot: move. */
const middle = (shape: Shape) => middleOf(shape).join(',');

/** An image as text: what it is, its credit, and each layer's marks, as the key under it says them. */
function renderImage(file: CaseFile, id: string): string[] {
  const image = file.images[id];
  if (!image) return [];
  return [
    `[Image: ${image.title}] ${image.alt}`,
    `    ${creditText(image)}. ${image.credit.licence}.`,
    ...image.layers.flatMap((l) => [`    ${l.label}:`, ...l.marks.map((m) => `      ${m.label}: ${m.describe}`)]),
  ];
}

/** Where an ECG mark is, in words: its lead, and what is drawn when. */
const ecgWhere = (m: EcgMark) =>
  [
    m.lead,
    m.box && `box ${m.box.from}–${m.box.to} s${m.box.mv ? `, ${m.box.mv[0]} to ${m.box.mv[1]} mV` : ''}`,
    m.arrows && `arrows at ${m.arrows.map((a) => `${a.at} s${a.label ? ` (${a.label})` : ''}`).join(', ')}`,
    m.beats && `every beat ${m.beats.from}–${m.beats.to} s${m.beats.gaps ? ', with the gaps' : ''}`,
  ]
    .filter(Boolean)
    .join('; ');

/** A monitor as text: what it shows, and its credit. */
function renderMonitor(file: CaseFile, id: string): string[] {
  const ecg = file.ecgs?.[id];
  if (!ecg) return [];
  return [`[Monitor, lead II, live] ${ecg.alt}`, `    ${ecg.credit.parts.map((p) => p.text).join('')}.`];
}

/** An ECG as text: what it is, its credit, and each mark with its lead and time. */
function renderEcg(file: CaseFile, id: string): string[] {
  const ecg = file.ecgs?.[id];
  if (!ecg) return [];
  return [
    `[ECG: ${ecg.title}] ${ecg.alt}`,
    `    ${ecg.credit.parts.map((p) => p.text).join('')}. ${ecg.credit.licence}.`,
    ...ecg.layers.flatMap((l) => [`    ${l.label}:`, ...l.marks.map((m) => `      ${m.label} (${ecgWhere(m)}): ${m.describe}`)]),
  ];
}

/** "Anything you would act on?" as text: the question, and once done, what was found and missed. */
function renderSpot(file: CaseFile, id: string, p: Passage): string[] {
  const image = file.images[id];
  if (!image?.spot) return [];
  const marks = marksOf(image);
  const out = [`[Spot: ${image.title}] ${image.spot.ask} (up to ${image.spot.most} marks)`, `    ${creditText(image)}.`];
  if (p.spotted?.image === id) {
    const got = new Set(found(image, p.spotted.taps));
    for (const want of image.spot.find) out.push(`    ${got.has(want) ? 'Found' : 'Missed'}: ${marks.get(want)?.label}`);
    out.push(`    ${spotSummary(image, p.spotted.taps)}`);
  } else {
    out.push(
      ...image.spot.find.map((want) => `      (author) ${marks.get(want)?.label}: try spot:${middle(marks.get(want)!.shape)}`),
    );
  }
  return out;
}
