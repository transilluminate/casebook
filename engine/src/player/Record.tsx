/** The scribe's sheet (`# scribe`), and the whole story played back at its end (`# playback`): record.ts says what is in them. */
import { ChevronDown, ClipboardList } from 'lucide-preact';
import { useId, useState } from 'preact/hooks';
import { clockText } from './bedside.ts';
import { LANES, laneLine, laneScale, momentAt, sentences, spanOf, testsIn, valuesOf, written, type Moment } from './record.ts';
import { FlagMark } from './Report.tsx';
import { filled } from './visuals/slider-fill.ts';

export function ScribeSlip({ record }: { record: Moment[] }) {
  const [open, setOpen] = useState(false);
  const panel = useId();
  return (
    <div class={open ? 'slip slip--open' : 'slip'}>
      <button type="button" class="tab slip__toggle" aria-expanded={open} aria-controls={panel} onClick={() => setOpen(!open)}>
        <ClipboardList size={16} aria-hidden="true" />
        <span class="slip__title">The record so far</span>
        <ChevronDown class="tab__chevron" size={16} aria-hidden="true" />
      </button>
      <div id={panel} class="sheet slip__sheet" hidden={!open}>
        {open && (
          <div class="report">
            <RecordTable record={record} />
          </div>
        )}
      </div>
    </div>
  );
}

/** Time runs down the page, so it grows without getting wider, and each test's trend reads down its column. */
export function RecordTable({ record, monitor = false }: { record: Moment[]; monitor?: boolean }) {
  const rows = monitor ? record.filter((m) => m.state || m.did.length || m.results.length) : written(record);
  const tests = testsIn(rows);
  const lanes = monitor ? LANES.filter((l) => valuesOf(l, rows).some((v) => v !== null)) : [];
  // Beside the time when the monitor's numbers follow, which can run off the side; otherwise after the results.
  const did = (m: Moment) => <td class="record__did">{sentences(m.did)}</td>;
  if (!rows.length) return <p>Nothing written down yet.</p>;
  return (
    <div class="report__scroll" tabindex={0} role="region" aria-label="The record, by time">
      <table class="report__table record">
        <caption class="visually-hidden">The record, by time</caption>
        <thead>
          <tr>
            <th scope="col">Time</th>
            {monitor && <th scope="col">What you did</th>}
            {[...lanes, ...tests].map((t) => (
              <th key={t.name} scope="col" class="num">
                {t.name}
                {t.unit.trim() && <span class="record__unit"> {t.unit.trim()}</span>}
              </th>
            ))}
            {!monitor && <th scope="col">What you did</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((m) => (
            <tr key={m.at}>
              <th scope="row">{clockText(m.at)}</th>
              {monitor && did(m)}
              {lanes.map((l) => (
                <td key={l.key} class="num">
                  {(m.state && l.of(m.state)) ?? '--'}
                </td>
              ))}
              {tests.map((t) => (
                <td key={t.name} class="num">
                  {m.results
                    .filter((r) => r.name === t.name)
                    .map((r, i) => (
                      <span key={i} class={r.flag ? 'record__result record__result--flagged' : 'record__result'}>
                        {r.value}
                        {!t.unit && r.unit && ` ${r.unit}`}
                        {r.flag && (
                          <>
                            {' '}
                            <FlagMark flag={r.flag} />
                          </>
                        )}
                      </span>
                    ))}
                </td>
              ))}
              {!monitor && did(m)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * The monitor's numbers over the whole story, a lane each under one clock, with a dot for each thing done. The slider
 * moves through it, a minute at a time, and says what had just happened.
 */
export function Playback({ record }: { record: Moment[] }) {
  const span = spanOf(record);
  const [at, setAt] = useState(span?.from ?? 0);
  const id = useId();
  if (!span) return null;
  const { from, to } = span;
  const now = momentAt(record, at)!;
  const lanes = LANES.map((lane) => ({ ...lane, line: laneLine(lane, record) })).filter((l) => l.line);
  const across = (t: number) => `${((t - from) / (to - from)) * 100}%`;
  const notes = written(record);
  const note = momentAt(notes, at);
  const numbers = lanes.map((l) => {
    const v = now.state && l.of(now.state);
    return { ...l, value: v === null ? '--' : `${v}${l.unit}`, down: v === null ? null : laneScale(l, record)!.y(v) };
  });
  const said = (m: Moment | undefined) =>
    m
      ? `${clockText(m.at)}: ${sentences([...m.did, ...m.results.map((r) => `${r.name} ${r.value}${r.unit && ` ${r.unit}`}`)])}`
      : 'Nothing done yet';
  return (
    <figure class="sheet playback" aria-labelledby={`${id}-title`}>
      <p class="playback__title" id={`${id}-title`}>
        Playback
      </p>
      <div class="playback__lanes">
        {numbers.map((l) => (
          <div key={l.key} class="playback__lane">
            <span class="playback__name">{l.name}</span>
            <span class="playback__plot">
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                <path d={l.line} />
              </svg>
              <span class="playback__cursor" style={{ left: across(at) }} />
              {l.down !== null && <span class="playback__here" style={{ left: across(at), top: `${l.down}%` }} />}
            </span>
            <strong class="playback__value">{l.value}</strong>
          </div>
        ))}
        <div class="playback__lane playback__lane--did">
          <span class="playback__name">What you did</span>
          <span class="playback__plot" aria-hidden="true">
            {notes
              .filter((m) => m.did.length)
              .map((m) => (
                <span
                  key={m.at}
                  class={m.at <= at ? 'playback__dot playback__dot--past' : 'playback__dot'}
                  style={{ left: across(m.at) }}
                />
              ))}
          </span>
        </div>
        <div class="playback__lane playback__lane--slider">
          <label class="playback__name" for={`${id}-at`}>
            Time
          </label>
          <input
            id={`${id}-at`}
            type="range"
            min={from}
            max={to}
            step={1}
            value={at}
            style={filled(at, from, to)}
            aria-valuetext={`${clockText(at)}. ${numbers.map((l) => `${l.name} ${l.value === '--' ? 'not measured' : l.value}`).join(', ')}. ${said(note)}`}
            onInput={(e) => setAt(Number(e.currentTarget.value))}
          />
          <strong class="playback__value">{clockText(at)}</strong>
        </div>
      </div>
      {/* Every note is laid out, in one place, and one shown: so the figure never changes size. */}
      <p class="playback__notes" aria-hidden="true">
        {[undefined, ...notes].map((m, i) => (
          <span key={i} class={m === note ? 'playback__note--now' : undefined}>
            {said(m)}
          </span>
        ))}
      </p>
      <details class="playback__list">
        <summary>The same, as a table</summary>
        <div class="report">
          <RecordTable record={record} monitor />
        </div>
      </details>
    </figure>
  );
}
