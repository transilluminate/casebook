/**
 * The medicines chart: an insert like the prescription pad (a tab, and a sheet joined to it). One list: a row per
 * medicine on the chart now, each with a decision (a native select, so it works everywhere; on a narrow screen it
 * shows as the decision's icon), then the medicines the learner adds, then "New", always last, with Add medication
 * under the decisions. Changing a medicine, or adding one, unrolls the order pad's own form under its row (ready-made,
 * dose, route, how often, when required, how long); one is unrolled at a time, and the others roll up into their rows,
 * which say what they now hold. Signed as a whole, then confirmed; the story takes the outcome the plan gives the worst
 * row.
 */
import { Check, ChevronDown, CircleDashed, ClipboardList, PenLine, Pause, Pencil, Play, Plus, Undo2, X } from 'lucide-preact';
import type { ComponentChildren, FunctionComponent } from 'preact';
import { useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { CaseFile, Prescription } from '../../manifest.ts';
import { changeDoses, chartProblem, decisionLabel, decisionsFor, type Charted, type Decision } from './medicines-chart.ts';
import type { MedicineRow } from '../case-notes.ts';
import { OrderFields } from './OrderFields.tsx';
import { listedAs } from './equivalent-forms.ts';
import { offPisteHint, optionsFor, readyMadeFor, sameDose } from './prescription-pad.ts';
import { MedicineSearch, PatientLine, Signature } from './PrescriptionPad.tsx';
import { motionReduced } from '../../settings.ts';

type Icon = FunctionComponent<{ size?: number; class?: string; 'aria-hidden'?: 'true' }>;
const ICON: Record<Decision | '', Icon> = {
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
  /** Added medicines are found by searching the learner formulary (file.formulary), not from the chart's list. */
  search?: boolean;
}

/** A medicine the learner adds. */
interface Line {
  drug?: string | undefined;
  dose?: string | undefined;
  /** Searched for, but the case has no path for it. */
  offPiste?: string | null;
}

/** Which form is unrolled: under a row on the chart, or under a medicine added. */
type Open = { row: number } | { line: number } | null;

const FIRST_FIELD = '.chart__form input:not([disabled]), .chart__form select:not([disabled])';

export function MedicinesChart({ pad, file, rows, signed, onSign, search = false }: Props) {
  const most = pad.chart?.most ?? 0;
  const [sheetOpen, setSheetOpen] = useState(true);
  const [decided, setDecided] = useState<{ decision: Decision | ''; dose: string }[]>(() =>
    rows.map((_, i) => {
      const s = signed?.rows[i];
      return { decision: s?.decision ?? '', dose: s?.dose ?? '' };
    }),
  );
  const [started, setStarted] = useState<Line[]>(() => signed?.started.map((l) => ({ ...l })) ?? []);
  const [open, setOpen] = useState<Open>(null);
  const [problem, setProblem] = useState('');
  const [held, setHeld] = useState<{ drawing: boolean } | null>(null);
  const signButton = useRef<HTMLButtonElement>(null);
  const confirmButton = useRef<HTMLButtonElement>(null);
  const table = useRef<HTMLTableElement>(null);
  const moved = useRef(false);
  /** Where focus goes once the next render is drawn: into a form just unrolled, or back to a row just rolled up. */
  const focusNext = useRef<string | null>(null);
  const sheet = useId();
  const live = Boolean(onSign) && !signed;
  const editable = live && held === null;

  // In the same step as the change: later, an earlier render's effect could run first and use it up.
  useLayoutEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    (held ? confirmButton : signButton).current?.focus();
  }, [held]);
  useLayoutEffect(() => {
    if (!focusNext.current) return;
    table.current?.querySelector<HTMLElement>(focusNext.current)?.focus();
    focusNext.current = null;
  });

  const isOpen = (o: Open) =>
    o !== null &&
    open !== null &&
    (('row' in o && 'row' in open && o.row === open.row) || ('line' in o && 'line' in open && o.line === open.line));
  /** Unroll one form (rolling up any other) and take focus into it; or roll it up, focus back on its row's name. */
  const unroll = (o: Open, key: string) => {
    setOpen(o);
    focusNext.current = o ? FIRST_FIELD : `[data-name="${key}"]`;
  };

  const charted = (): Charted => ({
    rows: rows.map((r, i) => {
      const d = decided[i]!;
      return { drug: r.drug, decision: d.decision as Decision, ...(d.decision === 'change' && { dose: d.dose.trim() }) };
    }),
    started: started.map((l) => ({ drug: l.drug ?? '', dose: l.dose ?? '' })),
  });
  const decide = (i: number, next: Partial<{ decision: Decision | ''; dose: string }>) => {
    setDecided((all) => all.map((d, k) => (k === i ? { ...d, ...next } : d)));
    setProblem('');
  };
  const line = (k: number, next: Line) => {
    setStarted((all) => all.map((l, j) => (j === k ? next : l)));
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
          ? `Choose another medicine in place of ${unsure.offPiste}, or remove it.`
          : chartProblem(pad, rows, charted());
    if (why) {
      setProblem(why);
      return;
    }
    setOpen(null);
    moved.current = true;
    setHeld({ drawing: !motionReduced() });
  };

  /** A medicine's name: a button that unrolls its form, when it has one to unroll. */
  const name = (key: string, text: string, o: Open, expandable: boolean) =>
    expandable && editable ? (
      <button
        type="button"
        class="chart__name"
        data-name={key}
        aria-expanded={isOpen(o)}
        onClick={() => unroll(isOpen(o) ? null : o, key)}
      >
        <span>{text}</span>
        <ChevronDown class="chart__name-chevron" size={16} aria-hidden="true" />
      </button>
    ) : (
      <span class="chart__name-text">{text}</span>
    );

  /** The form unrolled under a row, with Done to roll it up. */
  const form = (key: string, children: ComponentChildren) => (
    <tr key={`${key}-form`} class="chart__form-row">
      <td colSpan={2}>
        <div class="chart__form">
          {children}
          <button type="button" class="button button--quiet chart__done" onClick={() => unroll(null, key)}>
            Done
          </button>
        </div>
      </td>
    </tr>
  );

  return (
    <div class={sheetOpen ? 'slip slip--open' : 'slip'}>
      <button
        type="button"
        class="tab rx__tab"
        aria-expanded={sheetOpen}
        aria-controls={sheet}
        onClick={() => setSheetOpen(!sheetOpen)}
      >
        <ClipboardList size={16} aria-hidden="true" />
        <span>Medicines chart: {pad.title}</span>
        <ChevronDown class="tab__chevron" size={16} aria-hidden="true" />
      </button>
      <form id={sheet} class="sheet rx chart" hidden={!sheetOpen} onSubmit={submit} aria-label={`Medicines chart: ${pad.title}`}>
        <PatientLine file={file} />
        <table class="chart__table" ref={table}>
          <caption class="visually-hidden">The medicines on the chart, and what to do with each</caption>
          <thead>
            <tr>
              <th scope="col" class="chart__drug">
                Medicine
              </th>
              <th scope="col" class="chart__decide">
                Decision
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.flatMap((r, i) => {
              const d = decided[i]!;
              const Icon = ICON[d.decision];
              const changing = d.decision === 'change';
              const key = `row-${i}`;
              const o = { row: i };
              return [
                <tr key={key} class={d.decision ? `chart__row chart__row--${d.decision}` : 'chart__row'}>
                  <th scope="row" class="chart__drug">
                    {name(key, r.drug, o, changing)}
                    {/* As on a paper chart: the dose it is on now, under its name; then what it changes to. */}
                    <span class="chart__now">{r.status === 'held' ? `${r.dose} (held)` : r.dose}</span>
                    {changing && d.dose && !sameDose(d.dose, r.dose) && <span class="chart__new">New: {d.dose}</span>}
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
                          // Change unrolls the form holding the dose it is on now, to change what needs changing. Focus
                          // stays here: arrowing through the decisions must not be pulled away on the way past Change.
                          decide(i, { decision: v, dose: v === 'change' ? r.dose : '' });
                          if (v === 'change') setOpen(o);
                          else if (isOpen(o)) setOpen(null);
                        }}
                      >
                        <option value="">Choose</option>
                        {decisionsFor(r).map((x) => (
                          <option key={x} value={x}>
                            {decisionLabel(x, r)}
                          </option>
                        ))}
                      </select>
                      <ChevronDown class="rx__chevron" size={16} aria-hidden="true" />
                    </span>
                  </td>
                </tr>,
                ...(isOpen(o)
                  ? [
                      form(
                        key,
                        <OrderFields
                          pad={pad}
                          drug={r.drug}
                          value={d.dose}
                          disabled={!editable}
                          waiting={false}
                          readyMade={changeDoses(pad, r.drug) ?? []}
                          legend={`New dose for ${r.drug}`}
                          untouched={sameDose(d.dose, r.dose)}
                          onChange={(text) => decide(i, { dose: text ?? '' })}
                        />,
                      ),
                    ]
                  : []),
              ];
            })}
            {started.flatMap((l, k) => {
              const key = `line-${k}`;
              const o = { line: k };
              const label = l.drug ?? 'New medicine';
              return [
                <tr key={key} class="chart__row chart__row--start">
                  <th scope="row" class="chart__drug">
                    {name(key, label, o, true)}
                    {l.dose ? (
                      <span class="chart__new">{l.dose}</span>
                    ) : (
                      <span class="chart__now">{l.drug ? 'No dose yet' : 'No medicine yet'}</span>
                    )}
                  </th>
                  <td class="chart__decide">
                    <span class="rx__select chart__decision">
                      <Plus class="chart__icon" size={18} aria-hidden="true" />
                      <select
                        class="rx__input chart__select"
                        aria-label={`Decision for ${label}`}
                        value="start"
                        disabled={!editable}
                        onChange={(e) => {
                          if (e.currentTarget.value !== 'remove') return;
                          // Removed: the rows under it move up, and focus goes to Add medication.
                          setStarted(started.filter((_, j) => j !== k));
                          if (open && 'line' in open)
                            setOpen(open.line === k ? null : open.line > k ? { line: open.line - 1 } : open);
                          focusNext.current = '.chart__add';
                          setProblem('');
                        }}
                      >
                        <option value="start">Start</option>
                        <option value="remove">Remove</option>
                      </select>
                      <ChevronDown class="rx__chevron" size={16} aria-hidden="true" />
                    </span>
                  </td>
                </tr>,
                ...(isOpen(o)
                  ? [
                      form(
                        key,
                        <>
                          {search && file.formulary ? (
                            <MedicineSearch
                              path={file.formulary}
                              chosen={l.drug}
                              known={pad.order?.products}
                              offPiste={l.offPiste ?? null}
                              hint={offPisteHint(pad)}
                              disabled={!editable}
                              onChoose={(found) => {
                                const onPad = listedAs(pad, found) !== undefined;
                                line(k, onPad ? { drug: found, dose: l.dose } : { offPiste: found, dose: l.dose });
                              }}
                              onClear={() => line(k, { dose: l.dose })}
                            />
                          ) : (
                            <div class="rx__field">
                              <label class="rx__label" for={`${sheet}-${key}`}>
                                Medicine
                              </label>
                              <span class="rx__select">
                                <select
                                  id={`${sheet}-${key}`}
                                  class="rx__input"
                                  value={l.drug ?? ''}
                                  disabled={!editable}
                                  onChange={(e) => line(k, { drug: e.currentTarget.value || undefined, dose: l.dose })}
                                >
                                  <option value="">Choose a medicine</option>
                                  {optionsFor(pad, 'drug', undefined).map((x) => (
                                    <option key={x} value={x}>
                                      {x}
                                    </option>
                                  ))}
                                </select>
                                <ChevronDown class="rx__chevron" size={16} aria-hidden="true" />
                              </span>
                            </div>
                          )}
                          <OrderFields
                            pad={pad}
                            drug={l.drug}
                            value={l.dose}
                            disabled={!editable}
                            waiting={!l.drug}
                            readyMade={l.drug ? readyMadeFor(pad, l.drug).map((x) => x.text) : []}
                            onChange={(text) => line(k, { ...l, dose: text })}
                          />
                        </>,
                      ),
                    ]
                  : []),
              ];
            })}
            {most > 0 && !live && started.length === 0 && (
              // Signed with nothing added: said, so the receipt shows it was a decision.
              <tr class="chart__row chart__row--new">
                <th scope="row" class="chart__drug chart__new-label">
                  New
                </th>
                <td class="chart__decide chart__none">Nothing started</td>
              </tr>
            )}
            {most > 0 && live && (
              // Always last: what is added goes above it, so it never says how many to add.
              <tr class="chart__row chart__row--new">
                <th scope="row" class="chart__drug chart__new-label">
                  New
                </th>
                <td class="chart__decide">
                  <button
                    type="button"
                    class="icon-button chart__add"
                    disabled={!editable || started.length >= most}
                    onClick={() => {
                      setStarted([...started, {}]);
                      unroll({ line: started.length }, `line-${started.length}`);
                      setProblem('');
                    }}
                  >
                    <Plus size={16} aria-hidden="true" />
                    <span class="chart__add-text">Add medication</span>
                  </button>
                </td>
              </tr>
            )}
          </tbody>
        </table>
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
                Sign<span class="rx__wide"> the chart</span>
              </button>
              <p class="rx__signed">
                <span class="rx__line">{held && <Signature drawing={held.drawing} />}</span>
                <span aria-hidden={!held}>Signed</span>
                {!held && <span class="visually-hidden">Not signed yet</span>}
              </p>
              <button type="submit" class="button" ref={confirmButton} disabled={held === null}>
                <Check size={16} aria-hidden="true" />
                Confirm<span class="rx__wide"> it</span>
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
