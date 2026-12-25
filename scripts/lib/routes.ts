/**
 * Routes through a case: the shortest moves (as pnpm play takes them) to each ending, or to a knot. A breadth-first
 * search over the engine's own game model, trying every choice shown and, for each widget, the answers worth trying:
 * the expert's chart and each one-row change from it, every pad option, the right calculator answer and each trap, a
 * pick list's expert set and each option alone, the quiz's best answers, a spot on each finding or none, the first questions
 * or the last, each diagnosis put first. A route it
 * doesn't find may still exist through an answer it doesn't try; pnpm play can follow it by hand.
 */
import type { CaseFile, MedicineAction, PlanItem, Prescription } from '../../engine/src/manifest.ts';
import { PICKS, askable } from '../../engine/src/player/questions/differential.ts';
import { tries } from '../../engine/src/player/questions/calculator.ts';
import { changeDoses, decisionsFor, type Decision } from '../../engine/src/player/prescribing/medicines-chart.ts';
import { Game } from '../../engine/src/player/game.ts';
import type { MedicineRow } from '../../engine/src/player/case-notes.ts';
import { applyMove, newSession, reportsIn, tagArg, type Session } from '../../engine/src/player/moves.ts';
import { optionsFor } from '../../engine/src/player/prescribing/prescription-pad.ts';
import { RATE_TO_WRITE } from '../../engine/src/player/prescribing/dosing.ts';
import { middleOf } from '../../engine/src/player/images/spot.ts';
import { medicineKey, type Outcome, type Tier } from '../../engine/src/tags.ts';

export interface Route {
  /** The knot it ends in (or reaches, for --to). */
  knot: string;
  outcome: Outcome | null;
  moves: string[];
}

/** Most game states to look at before giving up: a guard on a case with very many paths, not a limit to reach. */
const MOST = 5_000;
/** Most combinations of a pad's options to try. */
const MOST_PAD = 200;

const decisionOf = (actions: MedicineAction[]): Decision => {
  const last = actions[actions.length - 1];
  return last === 'stop' || last === 'hold' || last === 'restart' || last === 'change' ? last : 'continue';
};

/** A chart move: a decision per row (change takes its first offered dose, or the plan's), then lines started. */
function chartCandidates(pad: Prescription, rows: MedicineRow[], plan: PlanItem[]): string[] {
  const itemFor = (drug: string) => plan.find((p) => medicineKey(p.drug) === medicineKey(drug));
  const word = (row: MedicineRow, d: Decision) => {
    if (d !== 'change') return d;
    const dose = itemFor(row.drug)?.dose;
    if (dose) return `change=${dose}`;
    return changeDoses(pad, row.drug)?.length ? 'change=1' : null;
  };
  const expert = rows.map((r) => decisionOf(itemFor(r.drug)?.do ?? []));
  const started = plan
    .filter((p) => p.do.includes('start') && !rows.some((r) => medicineKey(r.drug) === medicineKey(p.drug)))
    .map((p) => `${p.drug}=${p.dose ?? 1}`);
  const move = (ds: Decision[], lines: string[]) => {
    const words = ds.map((d, i) => word(rows[i]!, d));
    return words.some((w) => w === null) ? null : [words.join(','), ...lines].join(';');
  };
  const out = new Set<string>();
  for (const base of [expert, rows.map(() => 'continue' as Decision)]) {
    const lines = base === expert ? started : [];
    const m = move(base, lines);
    if (m) out.add(m);
    rows.forEach((row, i) => {
      for (const d of decisionsFor(row)) {
        if (d === base[i]) continue;
        const m = move(
          base.map((b, j) => (j === i ? d : b)),
          lines,
        );
        if (m) out.add(m);
      }
    });
    // Each line started alone, or each ready-made of each medicine on the pad.
    for (const l of started) {
      const m = move(base, [l]);
      if (m) out.add(m);
    }
  }
  // Nothing started; or, in place of the expert's lines, each ready-made of each product on the pad.
  const none = move(expert, []);
  if (none) out.add(none);
  const products = Object.keys(pad.order?.products ?? {});
  for (const product of products) {
    const medicine = pad.order!.products[product];
    const n = (pad.order?.readyMade ?? []).filter((r) => r.medicine === medicine).length;
    for (let k = 1; k <= n; k++) {
      const m = move(expert, [`${product}=${k}`]);
      if (m) out.add(m);
    }
  }
  return [...out].map((m) => `chart:${m}`);
}

/** Every combination of a pad's options, part by part, up to MOST_PAD. */
function padCandidates(pad: Prescription): string[] {
  let combos: Record<string, string>[] = [{}];
  for (const f of pad.fields) {
    const next: Record<string, string>[] = [];
    for (const c of combos) {
      const options = optionsFor(pad, f.key, c.drug);
      // An order pad's ready-mades, and each written at another dose: twice, ten times, half (too much, too little).
      const written =
        pad.order && f.key !== 'drug'
          ? options.flatMap((o) => {
              // A ready-made bag whose rate is the learner's: a spread of rates, slow to fast.
              if (o.endsWith(RATE_TO_WRITE))
                return [3, 15, 30, 60, 150, 300, 600].map((n) => o.replace(RATE_TO_WRITE, ` at ${n} ml/hour`));
              const n = /\d+(?:\.\d+)?/.exec(o);
              if (!n) return [];
              const at = (x: number) => o.replace(n[0], String(Math.round(Number(n[0]) * x * 100) / 100));
              return [at(2), at(10), at(0.5)];
            })
          : [];
      for (const o of [...options, ...written]) next.push({ ...c, [f.key]: o });
    }
    combos = next.slice(0, MOST_PAD);
  }
  return combos.map((c) => `rx:${pad.fields.map((f) => c[f.key]).join('/')}`);
}

function candidates(game: Game, s: Session): string[] {
  const file = game.file;
  const now = game.passages[game.passages.length - 1]!;
  const out: string[] = [];
  // A guess can set what the story does later (predict == "both"), so every option.
  const waiting = reportsIn(now).find((r) => file.reports[r]?.predict && !s.guesses.has(r));
  if (waiting) file.reports[waiting]!.predict!.options.forEach((_, i) => out.push(`guess:${i + 1}`));
  const pick = game.pickShown ? file.picks[game.pickShown] : undefined;
  if (pick && !now.picked) {
    const n = pick.options.map((_, i) => i + 1);
    const expert = n.filter((i) => ['essential', 'useful'].includes(pick.options[i - 1]!.expert));
    const essential = n.filter((i) => pick.options[i - 1]!.expert === 'essential');
    for (const set of [expert, essential, ...n.map((i) => [i]), pick.choose === null ? n : []])
      if (set.length) out.push(`pick:${set.join(',')}`);
  }
  const taking = game.gatherShown ? file.differentials?.[game.gatherShown] : undefined;
  if (taking && !now.gathered) {
    const n = askable(taking).map((_, i) => i + 1);
    for (const some of [n.slice(0, taking.looks), n.slice(-taking.looks)]) out.push(`gather:${some.join(',')},~2`);
  }
  const asks = game.standShown;
  const standing = asks ? file.differentials?.[asks.id] : undefined;
  // On the way, going on as they were will do: what the story turns on is what they commit to. There, as it opens (all
  // of it possible, not certain); or certain, of what they think or of something else, with nothing else possible. Every
  // diagnosis would multiply the paths by a dozen, and it is how certain they are, and what is still possible, that a
  // story turns on.
  // What matters most, once: what counts for this patient, or the first thing that doesn't.
  if (asks?.commit && standing && !now.stood?.picks?.length) {
    const known = game.knownNow(asks.id).map((x) => x.id);
    const model = game.version ? standing.model[game.version] : undefined;
    const useful = known.filter((x) => [...(model?.back ?? []), ...(model?.clear ?? []), ...(model?.also ?? [])].includes(x));
    const other = known.find((x) => !useful.includes(x));
    if (useful.length)
      out.push(
        `weigh:${useful
          .slice(0, PICKS)
          .map((x) => known.indexOf(x) + 1)
          .join(',')}`,
      );
    if (other) out.push(`weigh:${known.indexOf(other) + 1}`);
  }
  if (asks?.commit && standing && !now.stood?.certain) {
    const ids = standing.diagnoses.map((x) => x.id);
    const at = Math.max(1, ids.indexOf(now.stood?.top ?? ''));
    out.push(`stand:${at + 1}c,none`, `stand:${at + 1 < ids.length ? at + 2 : 2}c,none`);
  }
  const quiz = game.quizShown ? file.quizzes[game.quizShown] : undefined;
  if (quiz && !now.quizzed) {
    out.push(`quiz:${quiz.questions.map((q) => q.options.findIndex((o) => o.best) + 1).join(',')}`);
    out.push(`quiz:${quiz.questions.map((q) => (q.options.findIndex((o) => o.best) === 0 ? 2 : 1)).join(',')}`);
  }
  const calc = game.calcShown ? file.calculators[game.calcShown] : undefined;
  if (calc && !now.worked) for (const x of tries(calc)) out.push(`calc:${Math.round(x * 10) / 10}`);
  const image = game.spotShown ? file.images[game.spotShown] : undefined;
  if (image?.spot && !now.spotted) {
    const marks = image.layers.flatMap((l) => l.marks).filter((m) => image.spot!.find.includes(m.id));
    const at = (shape: (typeof marks)[number]['shape']) => middleOf(shape).join(',');
    out.push('spot:none');
    if (marks.length)
      out.push(
        `spot:${marks
          .slice(0, image.spot.most)
          .map((m) => at(m.shape))
          .join(';')}`,
      );
    for (const m of marks) out.push(`spot:${at(m.shape)}`);
  }
  const padId = tagArg(now, 'prescribe');
  const pad = padId ? file.prescriptions[padId] : undefined;
  if (pad && !now.wrote && !now.charted) {
    out.push(...(pad.chart ? chartCandidates(pad, game.chartNow, file.plan) : padCandidates(pad)));
  }
  game.visibleChoices.forEach((_, i) => out.push(String(i + 1)));
  return out;
}

/**
 * Where a game is: what's in front of the learner and what's done there (the screen), and the story's variables.
 * Two routes with both the same have met.
 */
function stateKey(game: Game, s: Session): { screen: string; full: string; values: string[] } {
  const now = game.passages[game.passages.length - 1]!;
  const screen = JSON.stringify([
    now.lines.map((l) => l.text),
    now.choices.map((c) => c.text),
    Boolean(now.picked),
    Boolean(now.quizzed),
    Boolean(now.worked),
    Boolean(now.spotted),
    Boolean(now.gathered),
    now.stood,
    [...s.guesses.keys()].sort(),
  ]);
  const vars = (JSON.parse(game.story.state.toJson()) as { variablesState?: Record<string, unknown> }).variablesState ?? {};
  const values = Object.entries(vars).map(([k, v]) => `${k}=${JSON.stringify(v)}`);
  return { screen, full: screen + values.join('|'), values };
}

/**
 * Most different sets of variables to carry on from one screen. A case that records every answer (rhythm, rate, which
 * agent, each score) has a product of them, most of which end the same way; the shortest of a few is enough. Past
 * that, a set still goes on if it has a value no other on this screen had (rx = "stroke"): every value is tried.
 */
const VARIANTS = 6;

/** Replays moves from the start: the game is mutable, and every route its own. */
function replay(file: CaseFile, tier: Tier, version: string | undefined, moves: string[]) {
  const game = new Game(file, { tier, version, rewind: 'off', shuffle: false });
  const s = newSession();
  let before = new Set<string>();
  for (const m of moves) {
    before = new Set(game.explored);
    if (applyMove(game, s, m) !== true) return null;
  }
  return { game, s, before };
}

/** The shortest route to each ending (by the knot it ends in), or, given `to`, to that knot. */
export function findRoutes(
  file: CaseFile,
  { tier = 'core', version, to }: { tier?: Tier; version?: string | undefined; to?: string | undefined } = {},
): { routes: Route[]; searched: number; complete: boolean } {
  // The knots with an # outcome:, in the story's order, and every outcome each can have.
  const outcomeKnots = new Map(file.map.nodes.flatMap((n) => (n.outcomes[0] ? [[n.id, n.outcomes[0]] as const] : [])));
  const order = file.map.nodes.flatMap((n) => n.outcomes.map((o) => `${n.id}:${o}`));
  const routes = new Map<string, Route>();
  const seen = new Set<string>();
  const variants = new Map<string, { n: number; values: Set<string> }>();
  let frontier: string[][] = [[]];
  let searched = 0;
  while (frontier.length && searched < MOST) {
    const next: string[][] = [];
    for (const moves of frontier) {
      const run = replay(file, tier, version, moves);
      if (!run) continue;
      if (searched >= MOST) break;
      const key = stateKey(run.game, run.s);
      // An ending is always looked at: several can close on the same words, with the same variables (a debrief they share).
      const ended = run.game.choices.length === 0;
      if (!ended && seen.has(key.full)) continue;
      const here = variants.get(key.screen) ?? { n: 0, values: new Set<string>() };
      if (!ended && here.n >= VARIANTS && key.values.every((v) => here.values.has(v))) continue;
      seen.add(key.full);
      here.n++;
      for (const v of key.values) here.values.add(v);
      variants.set(key.screen, here);
      searched++;
      const explored = [...run.game.explored];
      if (to) {
        if (explored.includes(to))
          return { routes: [{ knot: to, outcome: outcomeKnots.get(to) ?? null, moves }], searched, complete: true };
      } else if (ended) {
        // Ended: in the knot with an outcome its last move reached (else the last such knot on the way). If it passed
        // through more than one (outcome_settled diverting on to outcome_fell), the one it went on to, not from.
        const ends = explored.filter((k) => outcomeKnots.has(k));
        const fresh = ends.filter((k) => !run.before.has(k));
        const onward = (k: string) => fresh.some((o) => o !== k && file.map.edges.some(([a, b]) => a === k && b === o));
        const knot = fresh.find((k) => !onward(k)) ?? fresh.at(-1) ?? ends.pop();
        // An ending knot can turn out more than one way ({ - rx == "good": # outcome: good … }): each its own ending.
        const outcome =
          run.game.passages
            .flatMap((p) => p.lines.flatMap((l) => l.tags))
            .filter((t) => t.name === 'outcome')
            .map((t) => t.arg as Outcome)
            .pop() ?? (knot ? outcomeKnots.get(knot)! : null);
        const id = `${knot}:${outcome}`;
        if (knot && !routes.has(id)) routes.set(id, { knot, outcome, moves });
        continue;
      }
      for (const c of candidates(run.game, run.s)) next.push([...moves, c]);
    }
    frontier = next;
  }
  const at = (r: Route) => order.indexOf(`${r.knot}:${r.outcome}`);
  return {
    routes: [...routes.values()].sort((a, b) => at(a) - at(b)),
    searched,
    complete: frontier.length === 0,
  };
}
