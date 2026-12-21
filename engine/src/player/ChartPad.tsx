/**
 * The medicines chart: an insert like the prescription pad (a tab, and a sheet joined to it). A row per medicine on the
 * chart now, each with a decision (a native select, so it works everywhere; on a narrow screen it shows as the
 * decision's icon) and a new dose, always in place and greyed until Change. Below, "Add a medicine" beside "Start"
 * adds a line under it to start one: the button never moves, the chart grows below it, and it never says how many. Signed as a whole, then confirmed; the story takes
 * the outcome the plan gives the worst row.
 */
import { Check, ChevronDown, CircleDashed, ClipboardList, PenLine, Pause, Pencil, Play, Plus, Undo2, X } from 'lucide-preact';
import type { FunctionComponent } from 'preact';
import { useEffect, useId, useRef, useState } from 'preact/hooks';
import type { CaseFile, Prescription } from '../manifest.ts';
import { changeDoses, chartProblem, decisionLabel, decisionsFor, type Charted, type Decision } from './chart.ts';
import type { MedicineRow } from './game.ts';
import { listedAs, offPisteHint, optionsFor, readyMadeFor } from './prescription.ts';
import { MedicineSearch, PatientLine, Signature } from './Prescribe.tsx';
import { motionReduced } from '../settings.ts';

const ICON: Record<Decision | '', FunctionComponent<{ size?: number; class?: string; 'aria-hidden'?: 'true' }>> = {
  '': CircleDashed,
  continue: Check,
  restart: Play,
  hold: Pause,
  stop: X,
  change: Pencil,
};

interface Props {
  pad: Prescription;
  file: CaseFile;
  /** The medicines on the chart as the scene began. */
  rows: MedicineRow[];
  /** What was signed, once it has been. */
  signed: Charted | null;
  /** Present only while the chart is in the scene happening now. */
  onSign?: ((c: Charted) => boolean) | undefined;
  /** New lines find their medicine by searching the learner formulary (file.formulary), not from the chart's list. */
  search?: boolean;
}

interface Line {
  drug?: string | undefined;
  dose?: string | undefined;
  /** Searched for, but the case has no path for it. */
  offPiste?: string | null;
}

export function ChartPad({ pad, file, rows, signed, onSign, search = false }: Props) {
  const most = pad.chart?.most ?? 0;
  const [open, setOpen] = useState(true);
  const [decided, setDecided] = useState<{ decision: Decision | ''; dose: string }[]>(() =>
    rows.map((_, i) => {
      const s = signed?.rows[i];
      return { decision: s?.decision ?? '', dose: s?.dose ?? '' };
    }),
  );
  const [started, setStarted] = useState<Line[]>(() => signed?.started.map((l) => ({ ...l })) ?? []);
  const [problem, setProblem] = useState('');
  const [held, setHeld] = useState<{ drawing: boolean } | null>(null);
  const signButton = useRef<HTMLButtonElement>(null);
  const confirmButton = useRef<HTMLButtonElement>(null);
  const moved = useRef(false);
  /** A line just added: its medicine takes focus. */
  const added = useRef(false);
  const startBody = useRef<HTMLTableSectionElement>(null);
  const startHead = useId();
  const sheet = useId();
  const live = Boolean(onSign) && !signed;
  const editable = live && held === null;

  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    (held ? confirmButton : signButton).current?.focus();
  }, [held]);

  useEffect(() => {
    if (!added.current) return;
    added.current = false;
    const last = `[data-line="${started.length - 1}"]`;
    startBody.current?.querySelector<HTMLElement>(`${last} input, ${last} select`)?.focus();
  }, [started.length]);

  const charted = (): Charted => ({
    rows: rows.map((r, i) => {
      const d = decided[i]!;
      return { drug: r.drug, decision: d.decision as Decision, ...(d.decision === 'change' && { dose: d.dose.trim() }) };
    }),
    started: started.filter((l) => l.drug).map((l) => ({ drug: l.drug!, dose: l.dose ?? '' })),
  });
  const decide = (i: number, next: Partial<{ decision: Decision | ''; dose: string }>) => {
    setDecided(decided.map((d, k) => (k === i ? { ...d, ...next } : d)));
    setProblem('');
  };
  const line = (k: number, next: Line) => {
    setStarted(started.map((l, j) => (j === k ? next : l)));
    setProblem('');
  };
  const submit = (e: Event) => {
    e.preventDefault();
    if (held) {
      onSign?.(charted());
      return;
    }
    const unsure = started.find((l) => l.offPiste);
    const why =
      decided.findIndex((d) => !d.decision) >= 0
        ? 'Choose what to do with each medicine first.'
        : unsure
          ? `Choose another medicine for the line with ${unsure.offPiste}, or clear it.`
          : chartProblem(pad, rows, charted());
    if (why) {
      setProblem(why);
      return;
    }
    moved.current = true;
    setHeld({ drawing: !motionReduced() });
  };

  return (
    <div class={open ? 'slip slip--open' : 'slip'}>
      <button type="button" class="tab rx__tab" aria-expanded={open} aria-controls={sheet} onClick={() => setOpen(!open)}>
        <ClipboardList size={16} aria-hidden="true" />
        <span>Medicines chart: {pad.title}</span>
        <ChevronDown class="tab__chevron" size={16} aria-hidden="true" />
      </button>
      <form id={sheet} class="sheet rx chart" hidden={!open} onSubmit={submit} aria-label={`Medicines chart: ${pad.title}`}>
        <PatientLine file={file} />
        <table class="chart__table">
          <caption class="chart__caption">On the chart now</caption>
          <thead>
            <tr>
              <th scope="col" class="chart__drug">
                Medicine
              </th>
              <th scope="col" class="chart__decide">
                Decision
              </th>
              <th scope="col" class="chart__dose">
                New dose
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const d = decided[i]!;
              const Icon = ICON[d.decision];
              const offered = changeDoses(pad, r.drug);
              const changing = d.decision === 'change';
              const now = r.status === 'held' ? `${r.dose} (held)` : r.dose;
              return (
                <tr key={r.drug} class={d.decision ? `chart__row chart__row--${d.decision}` : 'chart__row'}>
                  <th scope="row" class="chart__drug">
                    {r.drug}
                    {/* As on a paper chart: the dose it is on now, under its name. */}
                    <span class="chart__now">{now}</span>
                  </th>
                  <td class="chart__decide">
                    <span class="rx__select chart__decision">
                      <Icon class="chart__icon" size={18} aria-hidden="true" />
                      <select
                        class="rx__input chart__select"
                        aria-label={`Decision for ${r.drug}`}
                        value={d.decision}
                        disabled={!editable}
                        onChange={(e) => {
                          const v = e.currentTarget.value as Decision;
                          decide(i, { decision: v, ...(v !== 'change' && { dose: '' }) });
                        }}
                      >
                        <option value="">Choose</option>
                        {decisionsFor(r).map((o) => (
                          <option key={o} value={o}>
                            {decisionLabel(o, r)}
                          </option>
                        ))}
                      </select>
                      <ChevronDown class="rx__chevron" size={16} aria-hidden="true" />
                    </span>
                  </td>
                  <td class="chart__dose">
                    {offered ? (
                      <span class="rx__select">
                        <select
                          class={changing ? 'rx__input' : 'rx__input chart__off'}
                          aria-label={`New dose for ${r.drug}`}
                          value={d.dose}
                          disabled={!editable || !changing}
                          onChange={(e) => decide(i, { dose: e.currentTarget.value })}
                        >
                          <option value="">{changing ? 'Choose a dose' : 'For Change'}</option>
                          {offered.map((o) => (
                            <option key={o} value={o}>
                              {o}
                            </option>
                          ))}
                        </select>
                        <ChevronDown class="rx__chevron" size={16} aria-hidden="true" />
                      </span>
                    ) : (
                      <input
                        type="text"
                        class={changing ? 'rx__input' : 'rx__input chart__off'}
                        aria-label={`New dose for ${r.drug}`}
                        autocomplete="off"
                        spellcheck={false}
                        placeholder={changing ? 'Dose and directions' : 'For Change'}
                        value={d.dose}
                        disabled={!editable || !changing}
                        onInput={(e) => decide(i, { dose: e.currentTarget.value })}
                      />
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {most > 0 && (
          // "Start", and the button that adds a line under it: it never moves, however many are added.
          <div class="chart__start">
            <div class="chart__start-head">
              <p id={startHead} class="chart__caption">
                Start
              </p>
              {live ? (
                <button
                  type="button"
                  class="icon-button chart__add-button"
                  disabled={!editable || started.length >= most}
                  onClick={() => {
                    added.current = true;
                    setStarted([...started, {}]);
                    setProblem('');
                  }}
                >
                  <Plus size={16} aria-hidden="true" />
                  Add a medicine
                </button>
              ) : (
                started.length === 0 && <p class="chart__none">Nothing started</p>
              )}
            </div>
            {started.length > 0 && (
              <table class="chart__table chart__table--start" aria-labelledby={startHead}>
                <thead>
                  <tr>
                    <th scope="col" class="chart__drug">
                      Medicine
                    </th>
                    <th scope="col" class="chart__dose">
                      Dose and directions
                    </th>
                  </tr>
                </thead>
                <tbody ref={startBody}>
                  {started.map((l, k) => {
                    const n = `, line ${k + 1}`;
                    const doses = l.drug ? readyMadeFor(pad, l.drug).map((r) => r.text) : [];
                    return (
                      <tr key={k} class="chart__row" data-line={k}>
                        <td class="chart__drug">
                          {search && file.formulary ? (
                            <MedicineSearch
                              path={file.formulary}
                              chosen={l.drug}
                              offPiste={l.offPiste ?? null}
                              hint={offPisteHint(pad)}
                              disabled={!editable}
                              label={`Medicine to start${n}`}
                              hideLabel
                              onChoose={(name) => {
                                const onPad = listedAs(pad, name) !== undefined;
                                line(k, onPad ? { drug: name } : { offPiste: name });
                              }}
                              onClear={() => line(k, {})}
                            />
                          ) : (
                            <span class="rx__select">
                              <select
                                class="rx__input"
                                aria-label={`Medicine to start${n}`}
                                value={l.drug ?? ''}
                                disabled={!editable}
                                onChange={(e) => line(k, e.currentTarget.value ? { drug: e.currentTarget.value } : {})}
                              >
                                <option value="">None</option>
                                {optionsFor(pad, 'drug', undefined).map((o) => (
                                  <option key={o} value={o}>
                                    {o}
                                  </option>
                                ))}
                              </select>
                              <ChevronDown class="rx__chevron" size={16} aria-hidden="true" />
                            </span>
                          )}
                        </td>
                        <td class="chart__dose">
                          <span class="rx__select">
                            <select
                              class={l.drug ? 'rx__input' : 'rx__input chart__off'}
                              aria-label={`Dose and directions${n}`}
                              value={l.dose ?? ''}
                              disabled={!editable || !l.drug}
                              onChange={(e) => line(k, { ...l, dose: e.currentTarget.value })}
                            >
                              <option value="">{l.drug ? 'Choose a ready-made prescription' : 'Choose a medicine first'}</option>
                              {doses.map((o) => (
                                <option key={o} value={o}>
                                  {o}
                                </option>
                              ))}
                            </select>
                            <ChevronDown class="rx__chevron" size={16} aria-hidden="true" />
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        )}
        <div class="rx__sign">
          {signed ? (
            <p class="rx__signed">
              <span class="rx__line">
                <Signature drawing={false} />
              </span>
              <span>Signed</span>
            </p>
          ) : onSign ? (
            // As on the pad: sign, the line it is signed on, confirm. Each is there from the start, so nothing moves.
            <>
              <button type="submit" class="button" ref={signButton} disabled={held !== null}>
                <PenLine size={16} aria-hidden="true" />
                Sign the chart
              </button>
              <p class="rx__signed">
                <span class="rx__line">{held && <Signature drawing={held.drawing} />}</span>
                <span aria-hidden={!held}>Signed</span>
                {!held && <span class="visually-hidden">Not signed yet</span>}
              </p>
              <button type="submit" class="button" ref={confirmButton} disabled={held === null}>
                <Check size={16} aria-hidden="true" />
                Confirm it
              </button>
              <button
                type="button"
                class={held ? 'icon-button rx__tear' : 'icon-button rx__tear rx__waiting-step'}
                aria-label="Unsign it, to change something"
                title="Unsign it, to change something"
                onClick={() => {
                  moved.current = true;
                  setHeld(null);
                }}
              >
                <Undo2 size={18} aria-hidden="true" />
              </button>
            </>
          ) : (
            <p class="rx__signed">Not signed</p>
          )}
          <p class="rx__problem" role="status">
            {problem}
          </p>
        </div>
      </form>
    </div>
  );
}
