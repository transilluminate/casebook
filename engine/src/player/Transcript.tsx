/** The story so far: passages, the learner's choices, and what to do next. */
import { Map as MapIcon, RotateCcw, Undo2 } from 'lucide-preact';
import { Fragment, type Ref } from 'preact';
import { OUTCOMES } from '../tags.ts';
import type { Game, Line } from './game.ts';
import { HANDLERS, OUTCOME_LABEL, type RenderContext } from './handlers.tsx';

interface Props {
  game: Game;
  ctx: RenderContext;
  lastPassage: Ref<HTMLDivElement>;
  onChoose: (index: number) => void;
  onRewind: (passage: number) => void;
  onRestart: () => void;
  onOpenMap: () => void;
}

export function Transcript({ game, ctx, lastPassage, onChoose, onRewind, onRestart, onOpenMap }: Props) {
  const { passages, choices, ended, canRewind } = game;
  const shortcuts = ctx.settings.shortcuts;
  const endingsTotal = OUTCOMES.filter((o) => game.file.map.nodes.some((n) => n.outcomes.includes(o))).length;

  return (
    <>
      {passages.map((passage, i) => {
        const last = i === passages.length - 1;
        return (
          <div
            key={i}
            class={last ? 'passage' : 'passage passage--past'}
            tabindex={last ? -1 : undefined}
            ref={last ? lastPassage : undefined}
            data-passage={i + 1}
          >
            {passage.lines.map((line, j) => (
              <LineView key={j} line={line} ctx={ctx} />
            ))}
            {passage.chose && (
              <div class="passage__chose">
                <p>
                  <span class="visually-hidden">You chose: </span>
                  {passage.chose.text}
                  {passage.chose.tags.map((t) => HANDLERS[t.name].chosen?.(t.arg ?? ''))}
                </p>
                {canRewind && (
                  <button
                    type="button"
                    class="link-button"
                    aria-label={`Choose again from here, instead of: ${passage.chose.text}`}
                    onClick={() => onRewind(i)}
                  >
                    <Undo2 size={14} aria-hidden="true" />
                    Choose again
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}

      {!ended && (
        <nav class="choices" aria-label="Your choices">
          <ol>
            {choices.map((c) => (
              <li key={`${passages.length}-${c.index}`}>
                <button type="button" class="choice" onClick={() => onChoose(c.index)}>
                  {shortcuts && c.index < 9 && (
                    <span class="choice__key" aria-hidden="true">
                      {c.index + 1}
                    </span>
                  )}
                  <span>{c.text}</span>
                </button>
              </li>
            ))}
          </ol>
          {shortcuts && (
            <p class="hint">
              Press a number key to choose{canRewind && passages.length > 1 ? ', R to undo your last choice' : ''}, M for the map.
            </p>
          )}
        </nav>
      )}

      {ended && (
        <div class="story__end">
          <p class="story__end-mark">End of case</p>
          <p>
            Endings found: {game.endings.size} of {endingsTotal}
            {game.endings.size > 0 && (
              <span>
                {' '}
                (
                {OUTCOMES.filter((o) => game.endings.has(o))
                  .map((o) => OUTCOME_LABEL[o])
                  .join(', ')}
                )
              </span>
            )}
            .
          </p>
          {canRewind && passages.length > 1 && <p>Go back to any decision above and choose differently, or start again.</p>}
          <p class="actions">
            <button type="button" class="button" onClick={onRestart}>
              <RotateCcw size={16} aria-hidden="true" />
              Play again
            </button>
            <button type="button" class="button button--quiet" onClick={onOpenMap}>
              <MapIcon size={16} aria-hidden="true" />
              Open the map
            </button>
          </p>
        </div>
      )}
    </>
  );
}

function LineView({ line, ctx }: { line: Line; ctx: RenderContext }) {
  if (line.tags.some((t) => HANDLERS[t.name].hides?.(ctx))) return null;
  const run = (key: 'before' | 'prefix' | 'after') =>
    line.tags.map((t, k) => {
      const out = HANDLERS[t.name][key]?.(t.arg ?? '', ctx);
      return out ? <Fragment key={`${key}-${k}`}>{out}</Fragment> : null;
    });
  const classes = ['line', ...line.tags.map((t) => HANDLERS[t.name].lineClass).filter(Boolean)].join(' ');
  const after = run('after').filter(Boolean);
  return (
    <>
      {run('before')}
      {line.text && (
        <p class={classes}>
          {run('prefix')}
          {line.text}
        </p>
      )}
      {after.length > 0 && <div class="line__after">{after}</div>}
    </>
  );
}
