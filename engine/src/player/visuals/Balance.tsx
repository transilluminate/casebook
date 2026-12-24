/** Weights on a beam that tips to the heavier side; the learner takes them off and puts them back. */
import { RotateCcw } from 'lucide-preact';
import { useState } from 'preact/hooks';
import type { BalanceStep, Visual } from '../../manifest.ts';
import { balanceSentence, mixCaption, weigh } from './balance.ts';
import { weightLines } from './wrap-label.ts';
import { Rich } from '../Markup.tsx';

type Balance = Extract<Visual, { kind: 'balance' }>;

// The beam's pivot and half-length; each pan hangs from an end, its weights stacked on it.
const [BX, BY, BL] = [180, 52, 120];

const PAN_W = 112;
const BLOCK_H = [0, 24, 32, 40];
const BLOCK_GAP = 3;

export function BalanceView({ balance, step }: { balance: Balance; step: BalanceStep }) {
  const [on, setOn] = useState(step.on);
  const { tip, angle } = weigh(balance, on);
  const changed = on.length !== step.on.length || on.some((w) => !step.on.includes(w));
  // A mix the learner made can have a caption of its own, where the beam alone would mislead.
  const caption = (changed && mixCaption(balance, on)) || step.caption;
  const side = (s: 'left' | 'right') => balance.weights.filter((w) => w.side === s);
  // Room for every weight a side could hold, so the drawing never changes size as weights go on and off.
  const stackRoom = Math.max(
    ...(['left', 'right'] as const).map((s) => side(s).reduce((h, w) => h + BLOCK_H[w.weight]! + BLOCK_GAP, 0)),
    BLOCK_H[1]!,
  );
  const panY = BY + 26 + stackRoom;
  const swing = BL * Math.sin((16 * Math.PI) / 180); // the most a pan moves up or down
  const height = panY + swing + 54;
  const rad = (angle * Math.PI) / 180;
  const [dx, dy] = [BL - BL * Math.cos(rad), BL * Math.sin(rad)];
  const pan = (s: 'left' | 'right') => {
    const cx = s === 'left' ? BX - BL : BX + BL;
    let top = panY;
    return (
      <g
        class="balance__pan"
        style={{ transform: s === 'left' ? `translate(${dx}px, ${dy}px)` : `translate(${-dx}px, ${-dy}px)` }}
      >
        <path class="balance__string" d={`M${cx} ${BY} L${cx - PAN_W / 2} ${panY} M${cx} ${BY} L${cx + PAN_W / 2} ${panY}`} />
        <path class="balance__plate" d={`M${cx - PAN_W / 2 - 6} ${panY} H${cx + PAN_W / 2 + 6}`} />
        {side(s)
          .filter((w) => on.includes(w.id))
          .map((w) => {
            const h = BLOCK_H[w.weight]!;
            top -= h + BLOCK_GAP;
            return (
              <g key={w.id} class={step.added.includes(w.id) ? 'vis-in' : undefined}>
                <rect
                  class={`balance__block balance__block--${s}`}
                  x={cx - PAN_W / 2 + 4}
                  y={top}
                  width={PAN_W - 8}
                  height={h}
                  rx="3"
                />
                {weightLines(w.label).length === 1 ? (
                  <text x={cx} y={top + h / 2 + 4.5} text-anchor="middle" class="balance__label">
                    {w.label}
                  </text>
                ) : (
                  // Two lines, a little smaller, so a longer label stays inside its block.
                  <text x={cx} y={top + h / 2 - 1.5} text-anchor="middle" class="balance__label balance__label--two">
                    {weightLines(w.label).map((line, k) => (
                      <tspan key={k} x={cx} dy={k ? 11 : 0}>
                        {line}
                      </tspan>
                    ))}
                  </text>
                )}
              </g>
            );
          })}
      </g>
    );
  };
  const toggles = (s: 'left' | 'right', name: string) => {
    const here = side(s).filter((w) => step.known.includes(w.id));
    if (!here.length) return null;
    return (
      <p class="visual__controls balance__side" role="group" aria-label={name}>
        <span class="balance__side-name">{name}</span>
        {here.map((w) => {
          const pressed = on.includes(w.id);
          return (
            <button
              key={w.id}
              type="button"
              class="visual__toggle"
              aria-pressed={pressed}
              onClick={() => setOn(pressed ? on.filter((x) => x !== w.id) : [...on, w.id])}
            >
              {w.label}: <span class="visual__state">{pressed ? 'on' : 'off'}</span>
            </button>
          );
        })}
      </p>
    );
  };

  return (
    <>
      <svg class="balance" viewBox={`0 0 360 ${height}`} aria-hidden="true">
        <path class="balance__post" d={`M${BX} ${BY} V${height - 30} M${BX - 40} ${height - 30} H${BX + 40}`} />
        <g class="balance__beam" style={{ transform: `rotate(${-angle}deg)`, transformOrigin: `${BX}px ${BY}px` }}>
          <path class="balance__bar" d={`M${BX - BL} ${BY} H${BX + BL}`} />
          <path class="balance__pointer" d={`M${BX} ${BY} V${BY - 30}`} />
        </g>
        <circle class="balance__pivot" cx={BX} cy={BY} r="6" />
        {pan('left')}
        {pan('right')}
        <text x={BX - BL} y={height - 6} text-anchor="middle" class="balance__name">
          {balance.left}
        </text>
        <text x={BX + BL} y={height - 6} text-anchor="middle" class="balance__name">
          {balance.right}
        </text>
      </svg>
      {/* Every caption this step could show, stacked in one place, so swapping them never moves the figure. */}
      <figcaption class="visual__caption visual__caption--stack">
        {[step.caption, ...balance.when.map((w) => w.caption)].map((c, i) => (
          <span key={i} class={c === caption ? undefined : 'visual__unseen'} aria-hidden={c === caption ? undefined : 'true'}>
            <Rich text={c} />
          </span>
        ))}
      </figcaption>
      <div class="visual__status">
        <p aria-live="polite">
          <span class={`visual__band visual__band--${tip === 1 ? 1 : 2}`}>{balance.tips[tip]}</span>
          {caption !== step.caption && <span class="visually-hidden"> {caption}</span>}
          <span class="visually-hidden"> {balanceSentence(balance, on)}</span>
        </p>
        {/* Always laid out, only shown once something has moved, so the figure never changes size. */}
        <button
          type="button"
          class="link-button visual__reset"
          style={{ visibility: changed ? 'visible' : 'hidden' }}
          onClick={() => setOn(step.on)}
        >
          <RotateCcw size={14} aria-hidden="true" />
          Reset
        </button>
      </div>
      {toggles('left', balance.left)}
      {toggles('right', balance.right)}
    </>
  );
}
