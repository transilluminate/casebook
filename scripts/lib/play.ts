/**
 * A text player: a case as a learner would read it, for AI playtesters and quick reading. It drives the engine's own
 * game model (engine/src/player/game.ts) and tag registry, so it plays exactly what the browser plays.
 * Stateless: every run replays its moves from the start. `pnpm play` is the command; tests/validator/play.test.ts.
 *
 * Moves, in order:
 *   3              take the 3rd choice shown
 *   rx:a/b/c       fill in the prescription pad shown, one option per part in order, then sign and issue it
 *   find:words     search the medicines, when the pad is searched
 *   chart:continue,stop,change=5 mg oral once a day;Paracetamol 500mg tablets=1
 *                  write up the medicines chart shown: a decision per row, in order (continue, restart, hold, stop,
 *                  change=<new dose, or its number>), then any medication added (<medicine>=<ready-made number, or
 *                  the dose written out>), and sign
 *   pick:1,3       tick options 1 and 3 on the pick list shown, then Done
 *   gather:1,4,7   ask and examine: questions 1, 4 and 7, in that order, then done
 *                  ~9 among them: now you think it is diagnosis 9 (~9c: and you're certain)
 *   weigh:1,3      what matters most of all you know (one to three), when you commit: then the story goes on
 *   stand:4        where you stand: diagnosis 4 (4c: certain); to commit, stand:4c,3+4 (which of the dangerous ones are still possible: all or none too)
 *   quiz:2,1,4     answer the quiz shown: option 2 to question 1, option 1 to question 2, and so on, then Submit
 *   guess:2        answer the prediction on the report shown with option 2 (guess:look to skip)
 *   calc:30        answer the calculator shown, worked out your own way (here, 30 mL/min)
 */
import { PREBRIEF_HEADING, endsBadlyLine, prebriefAnswers } from '../../engine/src/player/prebrief.ts';
import {
  type CaseFile,
  type CaseImage,
  type EcgMark,
  type Report,
  type Shape,
  type Visual,
  LIST_LABEL,
  LOOK_LABEL,
  RX_LABEL,
} from '../../engine/src/manifest.ts';
import { describe as countsSay } from '../../engine/src/player/visuals/counts.ts';
import { balanceSentence } from '../../engine/src/player/visuals/balance.ts';
import { FACTOR, caseValues, judge, working } from '../../engine/src/player/questions/calculator.ts';
import { applyMove, newSession, reportsIn, searched, tagArg, type Session as Moves } from '../../engine/src/player/moves.ts';
import { Game, defaultMedicines, revealedAt, type MedicineMode, type Passage } from '../../engine/src/player/game.ts';
import { compareWithPlan } from '../../engine/src/player/prescribing/plan-comparison.ts';
import { bedsideText, clockText } from '../../engine/src/player/bedside.ts';
import { deriveNotes, resultsOf } from '../../engine/src/player/case-notes.ts';
import { recordOf, written } from '../../engine/src/player/record.ts';
import { travel, verdict } from '../../engine/src/player/visuals/loop.ts';
import {
  PUSH_WORD,
  answersOf,
  addUp,
  figure,
  named,
  pickedLast,
  noFigure,
  stillOpen,
  sayName,
  trail,
  toWeigh,
  askable,
  dangerous,
  evidence,
  known,
} from '../../engine/src/player/questions/differential.ts';
import { markOf, ready, summary, totals } from '../../engine/src/player/questions/pick-list.ts';
import { listsShown, staleLines } from '../../engine/src/player/PatientList.tsx';
import { found, marksOf, middleOf, spotSummary } from '../../engine/src/player/images/spot.ts';
import { optionMark, summary as quizSummary } from '../../engine/src/player/questions/quiz.ts';
import { doseText, optionsFor, findingsWritten, rightOnPads } from '../../engine/src/player/prescribing/prescription-pad.ts';
import { equivalentsIn } from '../../engine/src/player/prescribing/equivalent-forms.ts';
import { queriesFor } from '../../engine/src/player/prescribing/pharmacist.ts';
import { FLUIDS, RATE_TO_WRITE, ROUTES } from '../../engine/src/player/prescribing/dosing.ts';
import { medicineKey, parseBedside, parseVisualArg, type Tier } from '../../engine/src/tags.ts';
import { changeDoses, chartRows, decisionLabel, decisionsFor } from '../../engine/src/player/prescribing/medicines-chart.ts';

/** What the moves need, and whether to say what the author knows (which dose is right, where a spot is). */
type Session = Moves & { author: boolean };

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
  /** Say what each ready-made prescription is judged, and where to spot. Off, so a playtest stays blind. */
  author?: boolean;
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

/** Moves as typed, with the words after a find: put back together: `find:calcium gluconate` arrives as two arguments. */
export function joinSearches(typed: string[]): string[] {
  const moves: string[] = [];
  for (const t of typed) {
    const last = moves.at(-1);
    if (last?.startsWith('find:') && !/^(\d+$|[a-z]+:)/.test(t)) moves[moves.length - 1] = `${last} ${t}`;
    else moves.push(t);
  }
  return moves;
}

export function play(file: CaseFile, moves: string[], options: PlayOptions = {}): string {
  const tier = options.tier ?? 'core';
  // In the author's order, so pick:1,3 means the same options on every run.
  const game = new Game(file, { tier, version: options.version, rewind: 'off', shuffle: false });
  const searching = (options.medicines ?? defaultMedicines(tier)) === 'search';
  const s: Session = {
    ...newSession(searching ? (options.formulary ?? null) : null, searching ? (options.learner ?? null) : null),
    author: options.author ?? false,
  };
  let problem = '';

  for (const move of moves) {
    const scene = game.passages.length;
    const done = applyMove(game, s, move);
    // A search is over with its pad: the browser shows none of it in the next scene.
    if (game.passages.length !== scene) s.found = [];
    if (done !== true) {
      problem = `Could not do "${move}": ${done}. Stopped there.`;
      break;
    }
  }

  const out: string[] = [];
  if (file.prebrief && !options.last) {
    // The player's own way back, after an ending: a tester sees what a learner is told.
    const answers = prebriefAnswers(file.prebrief, 'end').flatMap(([q, a]) => [`    ${q}`, `      ${a}`]);
    out.push(`[${PREBRIEF_HEADING}] ${file.prebrief.role}`, ...answers, '');
  }
  if (file.endsBadly && !file.prebrief && !options.last) out.push(endsBadlyLine('end'), '');
  const from = options.last ? game.passages.length - 1 : 0;
  game.passages.slice(from).forEach((p, k) => {
    const i = from + k;
    out.push(`── Scene ${i + 1}${p.clock === undefined ? '' : `, ${clockText(p.clock)}`} ──`);
    out.push(...renderPassage(file, game, p, i, s));
    if (p.chose) out.push('', `> You chose: ${p.wrote ? `prescribed ${p.wrote.drug} ${p.wrote.dose}` : p.chose.text}`);
    out.push('');
  });
  if (s.found.length) out.push(...s.found, '');
  out.push(...whatNext(file, game, s));
  if (problem) out.push('', problem);
  return out.join('\n');
}

/** A reference as its title and where the link goes, so a tester can see where it lands. */
const refText = (file: CaseFile, id: string) => {
  const ref = file.refs[id];
  return ref ? (ref.url ? `${ref.title} <${ref.url}>` : ref.title) : id;
};

function renderPassage(file: CaseFile, game: Game, p: Passage, i: number, s: Session): string[] {
  const guesses = s.guesses;
  const out: string[] = [];
  // An order the story stops and changes is put right in the case notes as this scene tells it: said after its first words.
  let corrected = correction(game.passages[i - 1]?.wrote);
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
          const chart = deriveNotes(game.passages.slice(0, i + 1), file.medicines).medicines;
          after.push(...renderCompare(file, chart));
          break;
        }
        case 'prescribe':
          after.push(
            ...(file.prescriptions[arg]?.chart
              ? renderChart(file, arg, p, chartRows(deriveNotes(game.passages.slice(0, i + 1), file.medicines).medicines), s)
              : renderPad(file, arg, p, s)),
          );
          break;
        case 'pick':
          after.push(...renderPick(file, arg, p, game.ended));
          break;
        case 'patients':
          after.push(
            `[Patient ${file.versions.findIndex((v) => v.id === game.version) + 1} of ${file.versions.length}: --version= plays another]`,
          );
          break;
        case 'gather':
          after.push(...renderGather(file, arg, p));
          break;
        case 'stand':
        case 'commit':
          after.push(...renderStand(file, arg, game, i, t.name === 'commit'));
          break;
        case 'trail':
          after.push(...renderTrail(file, arg, game, i));
          break;
        case 'reasoning':
          after.push(...renderReasoning(file, arg, game, i));
          break;
        case 'list':
          after.push(...renderList(file, arg));
          break;
        case 'image':
          after.push(...renderImage(file, arg, game.held));
          break;
        case 'ecg':
          after.push(...renderEcg(file, arg, game.held));
          break;
        case 'monitor':
          after.push(...renderMonitor(file, arg));
          break;
        case 'bedside': {
          const state = parseBedside(arg);
          if (typeof state !== 'string')
            after.push(`[Bedside monitor: ${bedsideText(state, state.ecg ? file.ecgs?.[state.ecg] : undefined)}]`);
          break;
        }
        case 'scribe':
        case 'playback':
          after.push(...renderScribe(file, game.passages.slice(0, i + 1), t.name === 'playback'));
          break;
        case 'prealert':
          after.push(...renderPrealert(file));
          break;
        case 'spot':
          after.push(...renderSpot(file, arg, p, s));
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
        default:
          break; // tier, quip, scope and the like change nothing a reader sees here
      }
    }
    out.push(...before);
    if (line.text) {
      out.push(speaker ? `${speaker}: ${line.text}` : line.text, ...corrected);
      corrected = [];
    }
    out.push(...after);
  }
  // Those whose marks waited until now, as the page shows them again: last at the end of the story, or else first.
  const again = revealedAt(game.passages, i).flatMap((m) => {
    const [kind, id] = m.split(':') as ['ecg' | 'image', string];
    const it = kind === 'ecg' ? file.ecgs?.[id] : file.images[id];
    if (!it?.layers.some((l) => l.marks.length)) return [];
    return ['Again, with its marks on:', ...(kind === 'ecg' ? renderEcg(file, id) : renderImage(file, id))];
  });
  return p.choices.length ? [...again, ...out] : [...out, ...again];
}

/** What the case notes do with an order the story stopped and changed (deriveNotes), worded as for its own # tags. */
function correction(wrote: Passage['wrote']): string[] {
  const to = wrote?.corrected;
  if (!wrote || !to) return [];
  const now = `${to.drug}, ${to.dose}`;
  if (medicineKey(to.drug) === medicineKey(wrote.drug)) return [`[Case notes: Changed: ${now}]`];
  return [`[Case notes: Stopped: ${wrote.drug}]`, `[Case notes: Started: ${now}]`];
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

/** The scribe's sheet, a line for each time, as if every report had been opened; for a playback, the monitor too. */
function renderScribe(file: CaseFile, passages: Passage[], playback: boolean): string[] {
  const record = recordOf(passages, file, (id) => resultsOf(file, id), playback);
  const lines = (playback ? record : written(record)).map((m) => {
    const results = m.results.map((r) => [r.name, r.value, r.unit, r.flag].filter(Boolean).join(' '));
    const monitor = playback && m.state ? [`(${bedsideText(m.state, file.ecgs?.[m.state.ecg ?? ''])})`] : [];
    return `    ${clockText(m.at)}  ${[...results, ...m.did, ...monitor].join('; ')}`;
  });
  return [playback ? '[Playback]' : '[The record so far]', ...(lines.length ? lines : ['    Nothing written down yet.'])];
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

function renderCompare(file: CaseFile, chart: ReturnType<typeof deriveNotes>['medicines']): string[] {
  // As in the browser (PlanComparison.tsx): medicines nobody touched and nobody explains go in one line at the end.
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
          : `    ${RX_LABEL[f.key]}: search all medicines with find:<words>, e.g. "find:amoxicillin 500"`,
      );
      continue;
    }
    const name = f.label ?? RX_LABEL[f.key];
    if (Array.isArray(f.options)) out.push(`    ${name}: ${f.options.join(' | ')}`);
    // As in the browser, where these wait for a medicine: listed here, they would say which the case has paths for.
    else if (searched(s, pad) && pad.searchable)
      out.push(`    ${name}: under each medicine this pad knows, once find: turns it up`);
    else out.push(`    ${name}:`, ...byProduct(f.options));
  }
  if (pad.order)
    out.push(
      '    Or write your own: <amount, or 1 to 2> <mg|g|micrograms|ml|tablets|capsules|units> <route> <how often, or once only> [when required] [for N days]',
      `    A route is one of: ${ROUTES.join(', ')} (IO is into the bone)`,
    );
  if (pad.order?.infusions)
    out.push(
      `    Or an infusion: <amount in the bag> <mg|g|micrograms|ml|units> in <N> ml <${FLUIDS.join('|')}> <route> <over N minutes, or at N ml/hour>; or a slow injection: <amount> <unit> undiluted <route> over <N> minutes`,
      `    A ready-made that ends "${RATE_TO_WRITE.slice(2)}" leaves how fast to you: write "over N minutes" or "at N ml/hour" there instead`,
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
  // As the engine judges its ready-made prescriptions for this patient.
  if (s.author) for (const o of pad.orders ?? []) out.push(`      ${o.medicine}: ${o.text} (author: ${o.verdict}, ${o.why})`);
  return out;
}

/** Options that turn on the medicine: each list once, under the medicines that have it. */
function byProduct(options: Record<string, string[]>): string[] {
  const lists = Map.groupBy(Object.entries(options), ([, opts]) => opts.join(' | '));
  return [...lists].flatMap(([opts, drugs]) => [
    ...drugs.map(([drug]) => `      ${drug}`),
    `        ${opts || 'nothing ready-made, so write your own'}`,
  ]);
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
      out.push(`        ${several ? `${o.medicine} ` : ''}${n}. ${o.text}${s.author ? ` (author: ${o.verdict}, ${o.why})` : ''}`);
    }
  }
  return out;
}

function renderPick(file: CaseFile, id: string, p: Passage, ended: boolean): string[] {
  const pick = file.picks[id];
  if (!pick) return [];
  const done = p.picked?.pick === id ? p.picked.chosen : null;
  const marked = !pick.prepare || ended;
  const out = [
    `[${pick.title}] ${pick.ask}${pick.first ? ' (choose one)' : pick.choose ? ` (choose up to ${pick.choose})` : ''}`,
  ];
  pick.options.forEach((o, k) => {
    const pts = o.points !== null ? ` (+${o.points})` : '';
    if (!done) return out.push(`      ${k + 1}. ${o.text}${pts}`);
    const ticked = done.includes(o.text);
    if (!marked) return out.push(`      ${ticked ? '[x]' : '[ ]'} ${o.text}`);
    const mark = markOf(o.expert, ticked, pick.first).label;
    out.push(`      ${ticked ? '[x]' : '[ ]'} ${o.text}${pts}: ${mark}.${o.why ? ` ${o.why}` : ''}`);
  });
  const score = done && totals(pick, done);
  if (done && !marked) out.push(`    ${ready(done.length)}`);
  else if (done)
    out.push(`    ${summary(pick, done)}${score ? ` Your total: ${score.yours}. An expert's: ${score.expert}.` : ''}`);
  return out;
}

function renderGather(file: CaseFile, id: string, p: Passage): string[] {
  const d = file.differentials?.[id];
  if (!d) return [];
  const done = p.gathered?.differential === id ? p.gathered : null;
  if (done) {
    const mind = (n: number) =>
      (done.minds ?? [])
        .filter((m) => m.after === n)
        .map((m) => `      → now: ${sayName(d, m.top)}${m.certain ? ', certain' : ''}`);
    return [
      '[Asked and examined]',
      ...mind(0),
      ...done.found.flatMap((f, k) => [`      ${f.ask} ${f.result} (${f.name})`, ...mind(k + 1)]),
    ];
  }
  const out = [`[History and examination: choose up to ${d.looks}]`];
  let how = '';
  askable(d).forEach((f, k) => {
    if (f.how !== how) out.push(`    ${LOOK_LABEL[(how = f.how) as keyof typeof LOOK_LABEL]}:`);
    out.push(`      ${k + 1}. ${f.ask}`);
  });
  out.push('    What it could be, if you have an idea (~9: diagnosis 9; ~9c: and certain):');
  d.diagnoses.forEach((x, k) => out.push(`      ${k + 1}. ${sayName(d, x.id)}`));
  return out;
}

function renderStand(file: CaseFile, id: string, game: Game, i: number, commit: boolean): string[] {
  const p = game.passages[i]!;
  const d = file.differentials?.[id];
  if (!d) return [];
  const s = p.stood;
  if (!s) return [];
  const open = dangerous(d).filter((x) => s.marks?.[x.id] === 'open');
  return [
    `[${d.title}] ${sayName(d, s.top)}${s.certain ? ', certain' : ''}${commit ? `. Possible: ${open.map((x) => x.name).join('; ') || 'none'}` : ''}`,
    ...(p.chose
      ? []
      : [
          ...d.diagnoses.map((x, k) => `      ${k + 1}. ${sayName(d, x.id)}`),
          ...(commit
            ? [
                `    The ones you can’t miss, each unlikely enough or possible: ${dangerous(d)
                  .map((x) => `${d.diagnoses.indexOf(x) + 1} ${x.name}`)
                  .join('; ')}`,
                '    What matters most (weigh:1,3):',
                ...game
                  .knownNow(id, game.passages.slice(0, i + 1))
                  .map((x, k) => `      ${k + 1}. ${x.name}${s.picks?.includes(x.id) ? ' [picked]' : ''}`),
              ]
            : []),
        ]),
  ];
}

function renderTrail(file: CaseFile, id: string, game: Game, i: number): string[] {
  const d = file.differentials?.[id];
  if (!d) return [];
  const name = (x: string) => d.diagnoses.find((y) => y.id === x)?.name ?? x;
  const mine = trail(d, id, game.passages.slice(0, i + 1), game.version).map((s) => {
    const says = s.stand && (s.moved || s.kind === 'gut' || s.kind === 'commit') ? s.stand : null;
    const turn = s.moved === 'mind' ? ' CHANGED YOUR MIND:' : s.moved === 'first' ? ' YOUR FIRST IDEA:' : '';
    return `      ${s.what}${s.found ? ` ${s.found}` : ''}${says ? ` →${turn} ${sayName(d, says.top)}${says.certain ? ', certain' : ''}` : ''}${s.open ? `; possible: ${s.open.map(name).join('; ') || 'none'}` : ''}${s.picked.length ? `; mattered most: ${s.picked.join('; ')}` : ''}`;
  });
  return ['[Your way]', ...mine];
}

/** What there was to find, as text: one good way to ask, then every answer weighed, with the numbers behind it. */
function renderReasoning(file: CaseFile, id: string, game: Game, i: number): string[] {
  const d = file.differentials?.[id];
  const before = game.passages.slice(0, i + 1);
  const asked = before.flatMap((p) => (p.gathered?.differential === id ? [p.gathered.asked] : [])).at(-1);
  const stood = before.flatMap((p) => (p.stood?.differential === id ? [p.stood] : []));
  const order = named(stood);
  if (!d || !asked || !order.length) return [];
  const { version } = game;
  const answers = answersOf(d, version);
  const told = known(d, []);
  const picks = pickedLast(stood);
  const knew = (q: string) =>
    picks.includes(q) ? 'mattered most to you' : asked.includes(q) ? 'you asked' : told.includes(q) ? 'from triage' : 'not asked';
  const name = (x: string) => d.diagnoses.find((y) => y.id === x)?.name ?? x;
  const model = version ? d.model[version] : undefined;
  const out: string[] = [];
  if (model) {
    const way = (qs: string[]) =>
      qs.map((q) => {
        const f = answers.find((a) => a.id === q);
        return f ? `      ${f.ask.replace(/([^?])$/, '$1:')} ${f.name} (${knew(q)})` : '';
      });
    out.push('[One good way to ask]', `    To back up: ${name(model.had)}`, ...way(model.back));
    out.push(`    To exclude: ${name(model.exclude)}`, ...way(model.clear));
  }
  const steps = addUp(d, version);
  if (steps && model) {
    out.push(`[How it adds up: ${name(model.had)}]`);
    for (const s of steps) out.push(`      ${s.name}: ${Math.round(s.from * 100)}% to ${Math.round(s.to * 100)}% of the line`);
  }
  out.push('[What settled each, and everything there was to find, asked or not]');
  const { first, rest } = toWeigh(d, version, order);
  for (const x of [...first, ...rest]) {
    const label =
      x === model?.had
        ? ' (what it was)'
        : x === model?.exclude
          ? ' (the key one to exclude)'
          : x === order[0]
            ? ' (what you thought)'
            : '';
    const said = dangerous(d).some((y) => y.id === x)
      ? `, you said: ${stillOpen(stood).includes(x) ? 'possibly' : 'unlikely enough'}`
      : '';
    out.push(`    ${name(x)}${label}${said}`);
    const why = version && d.settled[version]?.[x];
    if (why) out.push(`      ${why}`);
    const e = evidence(d, version, x);
    for (const [title, list] of [
      ['Points towards it', e.towards],
      ['Points away', e.away],
      ['Not much on its own', e.hardly],
    ] as const) {
      if (list.length) out.push(`      ${title}:`);
      for (const w of list)
        out.push(
          `        ${w.name} (${knew(w.question)}): ${w.push === 'unclear' ? 'could be either way' : `${PUSH_WORD[w.push]} ${w.towards ? 'towards' : 'away'}`}, ${figure(w.shift)}. ${w.shift.where}, ${refText(file, w.shift.ref)}`,
        );
    }
    const unknown = noFigure(e, x === model?.had ? model.back : x === model?.exclude ? model.clear : []);
    if (unknown) out.push(`      ${unknown}`);
  }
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
    // Searching, the pad's own medicine and its doses would give the answer away.
    const searching = searched(s, file.prescriptions[pad]) && file.prescriptions[pad].searchable;
    const parts = fields.map((f) => {
      if (searching && f.key === 'drug') return '<a medicine find: turned up>';
      if (Array.isArray(f.options)) return f.options[0];
      return searching ? `<its ${(f.label ?? RX_LABEL[f.key]).toLowerCase()}>` : f.options[first]?.[0];
    });
    const example = parts.join('/').replace(RATE_TO_WRITE, ' at <N> ml/hour');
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
  if (game.gatherShown && !now.gathered)
    out.push(
      'Ask and examine, and say what you think if you have an idea: gather:1,4,~9,7 (after two questions, diagnosis 9; ~9c if certain), then the story goes on.',
    );
  if (game.standShown && !now.chose)
    out.push(
      game.standShown.commit
        ? `${now.stood?.picks?.length || !game.knownNow(game.standShown.id).length ? '' : 'Say what matters most: weigh:1,3 (one to three), then the story goes on. '}If it has changed, say where you stand: stand:4,3+4 (diagnosis, 4c if certain; those still possible, or all or none).`
        : 'If you’ve changed your mind, say so: stand:4 (diagnosis, 4c if certain). Or go on.',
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
    choices.forEach((c, k) => out.push(`  ${k + 1}. ${c.text}`));
  } else if (game.ended) {
    // What the web player's note lists at the end: what the lists the case showed had out of date.
    const tagged = game.passages.flatMap((p) =>
      p.lines.flatMap((l) => l.tags.filter((t) => t.name === 'list').map((t) => t.arg ?? '')),
    );
    const stale = listsShown(file, tagged).flatMap(staleLines);
    if (stale.length) out.push(`[Out of date on the list: ${stale.join(' ')}]`);
    out.push('THE END.');
  }
  const notes = deriveNotes(game.passages, file.medicines);
  const held = [
    notes.stage && `Stage: ${notes.stage}`,
    (file.patient?.problems?.length || notes.history.length) &&
      `History: ${[...(file.patient?.problems ?? []), ...notes.history.map((h) => h.text)].join('; ')}`,
    notes.obs.length && `Observations: ${notes.obs.map((o) => `${o.name} ${o.value}`).join('; ')}`,
    notes.labs.length && `Results: ${notes.labs.map((l) => `${l.name} ${l.value}`).join('; ')}`,
    notes.medicines.length &&
      `Medicines: ${notes.medicines.map((m) => `${m.drug} ${m.dose}${m.status !== 'record' ? ` (${m.status})` : ''}`).join('; ')}`,
    (notes.reports.length || notes.seen.length) &&
      `Reports: ${[
        ...notes.reports.map((id) => file.reports[id]?.title ?? id),
        ...notes.seen.map((x) => (x.kind === 'ecg' ? file.ecgs?.[x.id]?.title : file.images[x.id]?.title) ?? x.id),
      ].join('; ')}`,
    file.caseRefs.length && `References: ${file.caseRefs.map((r) => refText(file, r)).join('; ')}`,
  ].filter(Boolean);
  if (held.length) out.push('', '[Case notes]', ...held.map((n) => `  ${n}`));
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

const creditText = ({ credit }: Pick<CaseImage, 'credit'>, report = 'From a published case report') =>
  credit.tells
    ? `${report} (its title may give the answer away, so it waits behind a click)`
    : credit.parts.map((p) => p.text).join('');

/** What an ECG from a paper is, while its name waits. */
const TRACED = 'Traced from an ECG in a published case report';

/** A mark's middle, as x,y: for authors, to try a spot: move. */
const middle = (shape: Shape) => middleOf(shape).join(',');

/** Each layer's marks, or, while they wait for an answer or the story's end, only that there are some. */
function renderMarks<M extends { describe: string }>(
  held: boolean | undefined,
  layers: { label: string; marks: M[] }[],
  say: (m: M) => string,
): string[] {
  if (held) return layers.some((l) => l.marks.length) ? ['    (Its marks wait, so as not to give the answer away.)'] : [];
  return layers.flatMap((l) => [`    ${l.label}:`, ...l.marks.map((m) => `      ${say(m)}${m.describe && `: ${m.describe}`}`)]);
}

/** An image as text: what it is, its credit, and each layer's marks, as the key under it says them. */
function renderImage(file: CaseFile, id: string, held?: ReadonlySet<string>): string[] {
  const image = file.images[id];
  if (!image) return [];
  return [
    `[${image.clip ? 'Clip' : 'Image'}: ${image.title}] ${image.alt}`,
    `    ${creditText(image)}. ${image.credit.licence}.`,
    ...renderMarks(held?.has(`image:${id}`), image.layers, (m) => m.label),
  ];
}

/** Where an ECG mark is, in words: its lead, and what is drawn when. */
const ecgWhere = (m: EcgMark) =>
  [
    m.lead,
    ...(m.boxes ?? []).map(
      (b) => `box ${b.from}–${b.to} s${b.lead === m.lead ? '' : ` in ${b.lead}`}${b.mv ? `, ${b.mv[0]} to ${b.mv[1]} mV` : ''}`,
    ),
    m.arrows &&
      `arrows at ${m.arrows.map((a) => `${a.at} s${a.lead === m.lead ? '' : ` in ${a.lead}`}${a.label ? ` (${a.label})` : ''}`).join(', ')}`,
    ...(m.beats ?? []).map(
      (b) =>
        `${b.times ? `${b.times.length} beats` : 'every beat'} ${b.from}–${b.to} s${b.lead === m.lead ? '' : ` in ${b.lead}`}${b.gaps ? ', with the gaps' : ''}`,
    ),
  ]
    .filter(Boolean)
    .join('; ');

/** A monitor as text: what it shows, and its credit. */
function renderMonitor(file: CaseFile, id: string): string[] {
  const ecg = file.ecgs?.[id];
  if (!ecg) return [];
  return [`[Monitor, lead II, live] ${ecg.alt}`, `    ${creditText(ecg, TRACED)}.`];
}

/** The ambulance's call as text: the headline and arrival time, then ATMIST. */
function renderPrealert({ prealert: c }: CaseFile): string[] {
  if (!c) return [];
  return [
    `[Pre-alert] ${c.headline} Arriving ${c.arriving}.`,
    ...[
      `A: ${c.age}`,
      `T: ${c.time}`,
      `M: ${c.problem}`,
      `I: ${c.information}`,
      `S, at ${c.signs_at}: ${c.signs}`,
      `T: ${c.treatment}`,
    ].map((l) => `    ${l}`),
  ];
}

/** An ECG as text: what it is, its credit, and each mark with its lead and time. */
function renderEcg(file: CaseFile, id: string, held?: ReadonlySet<string>): string[] {
  const ecg = file.ecgs?.[id];
  if (!ecg) return [];
  return [
    `[ECG: ${ecg.title}] ${ecg.alt}`,
    `    ${creditText(ecg, TRACED)}. ${ecg.credit.licence}.`,
    ...renderMarks(held?.has(`ecg:${id}`), ecg.layers, (m) => `${m.label} (${ecgWhere(m)})`),
  ];
}

/** "Anything you would act on?" as text: the question, and once done, what was found and missed. */
function renderSpot(file: CaseFile, id: string, p: Passage, s: Session): string[] {
  const image = file.images[id];
  if (!image?.spot) return [];
  const marks = marksOf(image);
  const out = [`[Spot: ${image.title}] ${image.spot.ask} (up to ${image.spot.most} marks)`, `    ${creditText(image)}.`];
  if (p.spotted?.image === id) {
    const got = new Set(found(image, p.spotted.taps));
    for (const want of image.spot.find) out.push(`    ${got.has(want) ? 'Found' : 'Missed'}: ${marks.get(want)?.label}`);
    out.push(`    ${spotSummary(image, p.spotted.taps)}`);
  } else if (s.author) {
    out.push(
      ...image.spot.find.map((want) => `      (author) ${marks.get(want)?.label}: try spot:${middle(marks.get(want)!.shape)}`),
    );
  }
  return out;
}
