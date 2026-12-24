/**
 * Visual building blocks. Each kind has one job and always looks the same, so learners come to recognise them:
 * - pathway: boxes and arrows; a drug blocks an arrow and everything downstream fades.
 * - tank: a tap (dose) fills it, a drain (clearance) empties it; the level settles where they balance.
 * - curve: one thing against another; a dot the learner slides along it, a band that matters, and shifts. One family,
 *   doses, draws a level over time as doses go in and clear: it builds to a steady rise and fall.
 * - counts: 100 figures coloured by what happens to them, with a toggle between two situations.
 * - loop: things in a circle, each pushing the next; a nudge travels round, and comes back to steady or run away.
 * - balance: weights on a beam that tips to the heavier side; the learner takes them off and puts them back.
 * The story picks the step; the learner can then play with it. Motion follows the reader's motion setting.
 */
import type { BalanceStep, CountsStep, CurveStep, LoopStep, PathwayStep, TankStep, Visual } from '../../manifest.ts';
import { PathwayView } from './Pathway.tsx';
import { TankView } from './Tank.tsx';
import { CurveView } from './Curve.tsx';
import { BalanceView } from './Balance.tsx';
import { LoopView } from './Loop.tsx';
import { CountsView } from './Counts.tsx';

export function VisualFigure({ visual, step }: { visual: Visual; step: string | null }) {
  const s = visual.steps.find((x) => x.id === step) ?? visual.steps[0];
  if (!s) return null;
  return (
    <figure class={`sheet visual visual--${visual.kind}`}>
      <p class="visual__title">{visual.title}</p>
      {visual.kind === 'pathway' ? (
        <PathwayView pathway={visual} step={s as PathwayStep} />
      ) : visual.kind === 'counts' ? (
        <CountsView counts={visual} step={s as CountsStep} />
      ) : visual.kind === 'loop' ? (
        <LoopView loop={visual} step={s as LoopStep} />
      ) : visual.kind === 'curve' ? (
        <CurveView curve={visual} step={s as CurveStep} />
      ) : visual.kind === 'balance' ? (
        <BalanceView balance={visual} step={s as BalanceStep} />
      ) : (
        <TankView tank={visual} step={s as TankStep} />
      )}
    </figure>
  );
}
