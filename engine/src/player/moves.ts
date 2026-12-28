/**
 * Moves, as `pnpm play` takes them and the drafts preview replays them (?move=3&move=rx:a/b/c…): the same words drive
 * the same game model (game.ts), so a route found in text opens in the browser at the same place. See scripts/lib/play.ts
 * for the list of moves.
 */
import { type At, type Differential, type Prescription, RX_LABEL } from '../manifest.ts';
import { readNumber } from './questions/calculator.ts';
import {
  changeDoses,
  chartProblem,
  decisionsFor,
  type chartRows,
  type Charted,
  type Decision,
} from './prescribing/medicines-chart.ts';
import { search } from './prescribing/medicine-search.ts';
import { PICKS, askable, changeMind, dangerous, gatherProblem, type Gathered, type Stand } from './questions/differential.ts';
import type { Game, Passage } from './game.ts';
import { listedAs } from './prescribing/equivalent-forms.ts';
import { missing, offPisteHint, optionsFor, type Written } from './prescribing/prescription-pad.ts';
import { parseOrder } from './prescribing/dosing.ts';
import { pharmacistFor } from './prescribing/pharmacist.ts';
import { medicineKey } from '../tags.ts';

/** What one run keeps between moves. */
export interface Session {
  /** Report id → option guessed, or 'look'. */
  guesses: Map<string, string>;
  /** In search mode, the names searchable pads search; otherwise null. */
  names: string[] | null;
  /** In search mode, the names order pads search; otherwise null. */
  learner: string[] | null;
  /** What find: moves turned up in the scene happening now, to print under it. */
  found: string[];
}

/** A run's state before its first move: names are what searchable pads search (null: as listed). */
export const newSession = (names: string[] | null = null, learner: string[] | null = null): Session => ({
  guesses: new Map(),
  names,
  learner,
  found: [],
});

/** "9" is diagnosis 9, "9c" the same and certain. Nobody is certain that they're not sure. */
function standOf(d: Differential, said: string): Stand | null {
  const [, n, certain] = /^(\d+)(c?)$/.exec(said.trim()) ?? [];
  const top = d.diagnoses[Number(n) - 1]?.id;
  return top && !(certain && top === d.unsure) ? { top, certain: Boolean(certain) } : null;
}

/** One move; true if it was made, or why not. */
export function applyMove(game: Game, s: Session, move: string): true | string {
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
    return game.prescribe(padId, values) || rxProblem(pad, values);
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
    const hits = search(names, rest, undefined, pad?.order?.products);
    const shown = hits.flatMap((h) => [`    ${h}`, ...(pad ? readyFor(pad, h).map((l) => `        ${l}`) : [])]);
    s.found.push(`[Search: ${rest}]`, ...(hits.length ? shown : ['    Nothing matches.']));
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
  if (kind === 'gather') {
    const id = game.gatherShown;
    const d = id ? file.differentials?.[id] : undefined;
    if (!id || !d) return 'nothing to ask or examine in this scene';
    const asked: string[] = [];
    let minds: NonNullable<Gathered['minds']> = [];
    const before = game.standBefore(id);
    for (const said of rest.split(',')) {
      if (said === 'none') continue;
      // ~9: now they think it is diagnosis 9. ~9c: and are certain.
      if (!said.startsWith('~')) {
        const q = askable(d)[Number(said) - 1];
        if (!q) return `choose by number, 1 to ${askable(d).length}`;
        asked.push(q.id);
        continue;
      }
      const now = standOf(d, said.slice(1));
      if (!now) return `a change of mind is ~ and a diagnosis, 1 to ${d.diagnoses.length}, with c if certain: ~9 or ~9c`;
      minds = changeMind(minds, before, now, asked.length);
    }
    return gatherProblem(d, asked) ?? (game.gather({ differential: id, asked, minds }) || 'done once only');
  }
  if (kind === 'weigh') {
    const asks = game.standShown;
    const now = game.passages[game.passages.length - 1]!.stood;
    if (!asks?.commit || !now) return 'this scene does not ask what matters most';
    const known = game.knownNow(asks.id);
    const picks = rest.split(',').flatMap((n) => known[Number(n) - 1]?.id ?? []);
    const how = `weigh:<one to ${PICKS} numbers, 1 to ${known.length}>`;
    if (!picks.length || picks.length < rest.split(',').length) return how;
    return game.stand({ ...now, picks }) || how;
  }
  if (kind === 'stand') {
    const asks = game.standShown;
    const d = asks ? file.differentials?.[asks.id] : undefined;
    if (!asks || !d) return 'this scene does not ask where you stand';
    const [t, open] = rest.split(',');
    const at = (id: string) => d.diagnoses.findIndex((x) => x.id === id) + 1;
    const how = `stand:<diagnosis, 1 to ${d.diagnoses.length}, with c if certain>${
      asks.commit
        ? `,<those of ${dangerous(d)
            .map((x) => at(x.id))
            .join(', ')} still possible: 3+5, all or none>`
        : ''
    }`;
    const named = (n: number | undefined) => d.diagnoses[(n ?? 0) - 1]?.id ?? null;
    const now = standOf(d, t ?? '');
    if (!now) return how;
    if (!asks.commit) return game.stand({ differential: asks.id, ...now, marks: null }) || how;
    const ids = dangerous(d).map((x) => x.id);
    const still = open === 'all' ? ids : open === 'none' ? [] : (open ?? '').split('+').map((n) => named(Number(n)) ?? '');
    if (still.some((id) => !ids.includes(id))) return how;
    const marks = Object.fromEntries(ids.map((id) => [id, still.includes(id) ? ('open' as const) : ('unlikely' as const)]));
    const { picks = [] } = game.passages[game.passages.length - 1]!.stood ?? {};
    return game.stand({ differential: asks.id, ...now, marks, picks }) || how;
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
  return 'moves are a choice number, rx:a/b/c, find:<words>, chart:continue,stop, pick:1,3, gather:1,4, stand:4c, weigh:1,3, quiz:2,1,4, guess:2 or calc:30';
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
    // An order's dose and directions are the last part, and can hold a "/" of their own (ml/hour).
    let take = pad.order && f.key === 'dose' ? pieces.length : 1;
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

const partName = (f: Prescription['fields'][number]) => f.label ?? RX_LABEL[f.key];

/** Why a pad can't be signed as written: the first part that is empty, or can't be matched, and what was typed there. */
function rxProblem(pad: Prescription, values: Written): string {
  const gaps = missing(pad, values);
  const wrong = pad.fields.find((f) => gaps.includes(f.key));
  if (!wrong) return 'the story has no choice for that outcome';
  const [name, typed] = [partName(wrong).toLowerCase(), values[wrong.key]];
  if (!typed) return `fill in every part, in order: ${pad.fields.map(partName).join(' / ')}`;
  const why = pad.order && wrong.key === 'dose' ? parseOrder(typed) : '';
  if (why && typeof why === 'string') return `can’t read the ${name}, “${typed}”: ${why}`;
  return `can’t match the ${name}, “${typed}”: choose from ${optionsFor(pad, wrong.key, values.drug).join(' | ')}`;
}

/** What a pad offers once a medicine is chosen, a line for each part that depends on it; nothing if it isn't on the pad. */
function readyFor(pad: Prescription, drug: string): string[] {
  if (pad.chart || listedAs(pad, drug) === undefined) return [];
  return pad.fields
    .filter((f) => !Array.isArray(f.options))
    .map((f) => `${partName(f)}: ${optionsFor(pad, f.key, drug).join(' | ') || 'nothing ready-made, so write your own'}`);
}

export const tagArg = (p: Passage, name: string) => p.lines.flatMap((l) => l.tags).find((t) => t.name === name)?.arg;
export const reportsIn = (p: Passage) =>
  p.lines.flatMap((l) => l.tags.filter((t) => t.name === 'report' && t.arg).map((t) => t.arg!));

export const searched = (s: Session, pad: Prescription): string[] | null => (pad.order ? s.learner : s.names);
