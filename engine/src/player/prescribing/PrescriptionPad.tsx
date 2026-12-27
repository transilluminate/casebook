/**
 * The prescription pad: an insert like the others (a tab, and a sheet joined to it). The patient's name sits at the
 * top, then one row of options per part of the prescription. Allergies are not repeated here: as in most e-prescribing
 * systems, checking them takes a look elsewhere (the case notes).
 *
 * Writing it takes two steps, as it does on a ward: sign, then issue. Signing writes a quick signature and locks the
 * pad, leaving a moment to look it over (or tear it up and start again); issuing takes the story's matching `# rx`
 * choice. Once issued, it stays as written: the choices made stay marked, the rest fade.
 */
import { BookOpen, ChevronDown, PenLine, PhoneIncoming, Send, Signpost, Trash2 } from 'lucide-preact';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { RX_LABEL, type CaseFile, type Prescription, type RxField } from '../../manifest.ts';
import { search as searchNames } from './medicine-search.ts';
import { listedAs } from './equivalent-forms.ts';
import { comesToWritten, missing, offPisteHint, optionsFor, type Written } from './prescription-pad.ts';
import { pharmacistFor } from './pharmacist.ts';
import { getJson } from '../../route.ts';
import { load, save } from '../../storage.ts';
import { OrderFields } from './OrderFields.tsx';
import { motionReduced } from '../../settings.ts';

/** A made-up scribble, not anyone's signature. While `drawing`, it writes itself once, quickly. */
export function Signature({ drawing }: { drawing: boolean }) {
  return (
    <svg class={drawing ? 'signature signature--drawing' : 'signature'} viewBox="0 0 120 36" aria-hidden="true">
      <path
        pathLength={1}
        d="M4 26 C 10 6, 16 6, 14 22 S 22 30, 26 16 C 28 8, 32 10, 30 24 C 34 14, 40 12, 42 22 C 44 28, 50 24, 52 16 C 54 10, 58 12, 56 22 C 60 14, 66 14, 68 22 C 70 28, 76 24, 80 14 C 84 6, 88 12, 86 24 C 92 20, 100 18, 116 20"
      />
    </svg>
  );
}

interface Props {
  id: string;
  pad: Prescription;
  file: CaseFile;
  /** What was issued from this pad, once it has been. */
  signed: Written | null;
  /** Present only while the pad is in the scene happening now. */
  onSign?: ((values: Written) => boolean) | undefined;
  /** The medicine is found by searching all of them (file.formulary), not picked from the pad's list. */
  search?: boolean;
}

export function PrescriptionPad({ id, pad, file, signed, onSign, search = false }: Props) {
  const [open, setOpen] = useState(true);
  const [values, setValues] = useState<Written>(signed ?? {});
  const [problem, setProblem] = useState('');
  /** Searched for, but the case has no path for it: said so, and the rest of the pad waits. */
  const [offPiste, setOffPiste] = useState<string | null>(null);
  /** Signed but not yet issued: the moment to look it over. `drawing` while the signature writes itself. */
  const [held, setHeld] = useState<{ drawing: boolean } | null>(null);
  /**
   * The dispensing pharmacist's call, once per pad, about something unusual in an order (not wrong: what is wrong is
   * the case's to teach). Comes when it is issued; the learner changes it, or keeps it. What the law stops them
   * dispensing (a controlled drug's total missing) blocks it instead: a call every time, and only a change mends it.
   */
  const [call, setCall] = useState<{
    order: string;
    asks: string[];
    /** Can't be dispensed as it is: change it is the only answer. */
    blocked: boolean;
    answer: 'change' | 'keep' | null;
    /** The call that tips it: a near-miss report. */
    reported: boolean;
  } | null>(null);
  const changeButton = useRef<HTMLButtonElement>(null);
  /** On the phone: answer the pharmacist before anything else. */
  const ringing = call !== null && call.answer === null;
  const issueButton = useRef<HTMLButtonElement>(null);
  const signButton = useRef<HTMLButtonElement>(null);
  const moved = useRef(false);
  /** A call they could keep has been had on this pad: no second one. */
  const asked = useRef(false);
  const sheet = useId();
  const live = Boolean(onSign) && !signed;
  const shown = signed ?? values;

  // The button pressed goes away, so focus follows to the one that takes its place.
  // In the same step as the change: later, an earlier render's effect could run first and use it up.
  useLayoutEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    (held ? issueButton : signButton).current?.focus();
  }, [held]);

  const pick = (key: RxField, value: string) => {
    const next: Written = { ...values, [key]: value };
    // A new medicine can change what the other parts offer: clear any that no longer fit.
    // (An order pad's dose and directions fit any of its medicines, so they stay.)
    if (key === 'drug' && !pad.order) {
      for (const f of pad.fields) {
        if (f.key !== 'drug' && next[f.key] && !optionsFor(pad, f.key, value).includes(next[f.key]!)) delete next[f.key];
      }
    }
    setValues(next);
    setProblem('');
  };
  const submit = (e: Event) => {
    e.preventDefault();
    if (held) {
      const { blocks, asks } = pharmacistFor(pad, values);
      const blocked = blocks.length > 0;
      if (blocked || (asks.length && !asked.current)) {
        if (!blocked) asked.current = true;
        setCall({
          order: `${values.drug}, ${values.dose}`,
          asks: blocked ? [`I can’t dispense this as it is: ${blocks.join('; ')}.`] : asks,
          blocked,
          answer: null,
          reported: countCall() === REPORT_AT,
        });
        requestAnimationFrame(() => changeButton.current?.focus());
        return;
      }
      onSign?.(values);
      return;
    }
    const gaps = missing(pad, values);
    if (gaps.length) {
      setProblem(
        pad.order && gaps.includes('dose')
          ? `${gaps.includes('drug') ? 'Choose the medicine, then fill in' : 'Fill in'} the dose, route and how often first${pad.order.infusions ? ' (for an infusion or slow injection, what it is made up in and how fast too)' : ''}.`
          : `Choose the ${gaps.map((g) => RX_LABEL[g].toLowerCase()).join(', ')} first.`,
      );
      return;
    }
    moved.current = true;
    setHeld({ drawing: !motionReduced() });
  };
  const tearUp = () => {
    moved.current = true;
    setHeld(null);
  };

  const patient = file.patient;
  return (
    <div class={open ? 'slip slip--open' : 'slip'}>
      <button type="button" class="tab rx__tab" aria-expanded={open} aria-controls={sheet} onClick={() => setOpen(!open)}>
        <PenLine size={16} aria-hidden="true" />
        <span>Prescription: {pad.title}</span>
        <ChevronDown class="tab__chevron" size={16} aria-hidden="true" />
      </button>
      <form id={sheet} class="sheet rx" hidden={!open} onSubmit={submit} aria-label={`Prescription: ${pad.title}`}>
        <PatientLine file={file} />
        {pad.fields.map((f) => {
          if (f.key === 'drug' && search && file.formulary) {
            return (
              <MedicineSearch
                key={f.key}
                path={file.formulary}
                chosen={shown.drug}
                known={pad.order?.products}
                offPiste={offPiste}
                hint={offPisteHint(pad)}
                disabled={!live || held !== null}
                onChoose={(name) => {
                  const onPad = listedAs(pad, name) !== undefined;
                  setOffPiste(onPad ? null : name);
                  if (onPad) pick('drug', name);
                  else setValues(pad.order && values.dose ? { dose: values.dose } : {});
                }}
                onClear={() => {
                  setOffPiste(null);
                  setValues(pad.order && values.dose ? { dose: values.dose } : {});
                }}
              />
            );
          }
          // Searching all medicines: the rest of the pad waits, greyed but in place, until one the case knows is chosen.
          const waiting = search && Boolean(file.formulary) && live && !shown.drug;
          if (f.key === 'dose' && pad.order) {
            return (
              <OrderFields
                key={f.key}
                pad={pad}
                drug={shown.drug}
                value={shown.dose}
                disabled={!live || held !== null}
                waiting={waiting}
                comesTo={signed || held ? comesToWritten(pad, shown) : undefined}
                onChange={(text) => {
                  const next: Written = { ...values };
                  if (text) next.dose = text;
                  else delete next.dose;
                  setValues(next);
                  setProblem('');
                }}
              />
            );
          }
          const options = optionsFor(pad, f.key, shown.drug);
          return (
            <fieldset
              key={f.key}
              class={waiting ? 'rx__field rx__field--waiting' : 'rx__field'}
              disabled={!live || held !== null || waiting}
            >
              <legend>{f.label ?? RX_LABEL[f.key]}</legend>
              <div class="rx__options">
                {options.length === 0 ? (
                  <span class="rx__waiting">Choose a medicine first</span>
                ) : (
                  options.map((o) => {
                    const chosen = shown[f.key] === o;
                    return (
                      <label
                        key={o}
                        class={[
                          'rx__option',
                          chosen ? 'rx__option--chosen' : '',
                          !live && !chosen ? 'rx__option--other' : '',
                        ].join(' ')}
                      >
                        <input type="radio" name={`${id}-${f.key}`} value={o} checked={chosen} onChange={() => pick(f.key, o)} />
                        <span data-text={o}>{o}</span>
                      </label>
                    );
                  })
                )}
              </div>
            </fieldset>
          );
        })}
        <div class="rx__sign">
          {signed ? (
            <p class="rx__signed">
              <span class="rx__line">
                <Signature drawing={false} />
              </span>
              <span>Signed and issued</span>
            </p>
          ) : onSign ? (
            // One row, in order: sign, the line it is signed on, issue. Each is there from the start, so nothing moves.
            <>
              <button type="submit" class="button" ref={signButton} disabled={held !== null}>
                <PenLine size={16} aria-hidden="true" />
                Sign<span class="rx__wide"> the prescription</span>
              </button>
              <p class="rx__signed">
                <span class="rx__line">{held && <Signature drawing={held.drawing} />}</span>
                {/* A label on the form until then: heard as what it is. */}
                <span aria-hidden={!held}>Signed</span>
                {!held && <span class="visually-hidden">Not signed yet</span>}
              </p>
              <button type="submit" class="button" ref={issueButton} disabled={held === null || ringing}>
                <Send size={16} aria-hidden="true" />
                Issue<span class="rx__wide"> it</span>
              </button>
              <button
                type="button"
                class={held ? 'icon-button rx__tear' : 'icon-button rx__tear rx__waiting-step'}
                aria-label="Tear it up"
                title="Tear it up"
                disabled={ringing}
                onClick={tearUp}
              >
                <Trash2 size={18} aria-hidden="true" />
              </button>
            </>
          ) : (
            <p class="rx__signed">Not signed</p>
          )}
          {/* Always there, so a message never pushes the pad about. */}
          <p class="rx__problem" role="status">
            {problem}
          </p>
        </div>
        {call && (
          <div class="rx__call">
            <p class="rx__call-who">
              <PhoneIncoming size={18} aria-hidden="true" />
              <span>The dispensing pharmacist rings about {patient ? `${patient.name}’s` : 'this'} prescription:</span>
            </p>
            <p class="rx__call-says">
              “{call.order}? {call.asks.join(' ')} {call.blocked ? 'Can you change it?' : 'Is that what you meant?'}”
            </p>
            {call.reported && (
              <p class="rx__call-report">
                That’s the third call. The pharmacist has filed a near-miss report, and your supervisor would like to go through
                it with you.
              </p>
            )}
            {call.answer === null ? (
              <p class="rx__call-answers">
                <button
                  type="button"
                  class="button"
                  ref={changeButton}
                  onClick={() => {
                    setCall({ ...call, answer: 'change' });
                    tearUp();
                  }}
                >
                  Change it
                </button>
                {!call.blocked && (
                  <button
                    type="button"
                    class="button button--quiet"
                    onClick={() => {
                      setCall({ ...call, answer: 'keep' });
                      onSign?.(values);
                    }}
                  >
                    Yes, keep it
                  </button>
                )}
              </p>
            ) : (
              <p class="rx__call-answered">{call.answer === 'change' ? 'You said you’d change it.' : 'You kept it.'}</p>
            )}
          </div>
        )}
      </form>
    </div>
  );
}

/** Who it is for, at the top of a pad or chart, with the BNF a click away. */
export function PatientLine({ file }: { file: CaseFile }) {
  const patient = file.patient;
  return (
    <p class="rx__patient">
      {patient && <strong>{patient.name}</strong>}
      {patient?.age !== undefined && <span>{patient.age} years</span>}
      {patient?.weight_kg !== undefined && <span>{patient.weight_kg} kg</span>}
      {/* As on NHS e-prescribing systems: the BNF a click away. Its home page, not a deep link, so it never breaks. */}
      <a class="ref-chip rx__bnf" href="https://bnf.nice.org.uk/" target="_blank" rel="noopener noreferrer">
        <BookOpen size={14} aria-hidden="true" />
        <span>BNF</span>
        <span class="visually-hidden"> (opens in a new tab)</span>
      </a>
    </p>
  );
}

/**
 * On which call in a pathway the pharmacist files a near-miss report: rare for anyone prescribing in earnest, soon
 * for anyone seeing what breaks. Framed for learning, as incident reporting is meant to be.
 */
const REPORT_AT = 3;
const CALLS = 'pharmacist-calls';
/** One more call in this pathway (its page), remembered on this device; how many there have been. */
function countCall(): number {
  const calls = load<Record<string, number>>(CALLS, {});
  const n = (calls[location.pathname] ?? 0) + 1;
  save(CALLS, { ...calls, [location.pathname]: n });
  return n;
}

const loaded = new Map<string, Promise<string[]>>();
/** The names to search, fetched from this site the first time a pad needs them. */
const namesAt = (path: string) => {
  if (!loaded.has(path)) loaded.set(path, getJson<string[]>(path));
  return loaded.get(path)!;
};

/**
 * The medicine, searched for among all of them, as on an e-prescribing system: type, then pick from what matches.
 * A combobox: arrows move through the matches, Enter takes one, Escape closes them. The matches overlay what is below,
 * so nothing on the pad moves while the learner types.
 */
export function MedicineSearch({
  path,
  chosen,
  known,
  offPiste,
  hint: carryOn,
  disabled,
  onChoose,
  onClear,
  label = 'Medicine',
  hideLabel = false,
}: {
  path: string;
  chosen: string | undefined;
  /** The pad's own products, each with the medicine it is: "insulin" finds Actrapid. */
  known?: Record<string, string> | undefined;
  offPiste: string | null;
  /** What to do next, with a hint at the medicine the case has a path for. */
  hint: string;
  disabled: boolean;
  onChoose: (name: string) => void;
  /** The search box no longer says what was chosen (edited, or emptied): that choice goes, so none is signed unseen. */
  onClear: () => void;
  label?: string;
  /** Labelled by the column it is in, as on a chart: the label is for screen readers only. */
  hideLabel?: boolean;
}) {
  const [names, setNames] = useState<string[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState(chosen ?? '');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const input = useId();
  const list = useId();
  const hint = useId();
  useEffect(() => {
    namesAt(path).then(setNames, () => setFailed(true));
  }, [path]);
  const matches = names && query.trim().length >= 2 ? searchNames(names, query, undefined, known) : [];
  const showing = open && matches.length > 0;
  const take = (name: string) => {
    setQuery(name);
    setOpen(false);
    onChoose(name);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setOpen(true);
      if (matches.length) setActive((a) => (a + (e.key === 'ArrowDown' ? 1 : matches.length - 1)) % matches.length);
    } else if (e.key === 'Enter' && showing) {
      e.preventDefault(); // takes the match, rather than signing the pad
      take(matches[active]!);
    } else if (e.key === 'Escape' && showing) {
      e.preventDefault();
      setOpen(false);
    }
  };
  return (
    <div class="rx__field rx__search">
      <label class={hideLabel ? 'visually-hidden' : 'rx__label'} for={input}>
        {label}
      </label>
      <div class="rx__combo">
        <input
          id={input}
          class="rx__input"
          type="text"
          role="combobox"
          autocomplete="off"
          spellcheck={false}
          aria-autocomplete="list"
          aria-expanded={showing}
          aria-controls={list}
          aria-activedescendant={showing ? `${list}-${active}` : undefined}
          aria-describedby={hint}
          placeholder={failed ? 'Could not load the medicines' : 'Type a name and strength'}
          value={query}
          disabled={disabled || failed}
          onInput={(e) => {
            setQuery(e.currentTarget.value);
            setOpen(true);
            setActive(0);
            const text = e.currentTarget.value;
            if (chosen ? text !== chosen : !text.trim()) onClear();
          }}
          onKeyDown={onKey}
          onBlur={() => setOpen(false)}
        />
        <ul id={list} class="rx__matches" role="listbox" aria-label="Matching medicines" hidden={!showing}>
          {matches.map((m, i) => (
            <li
              key={m}
              id={`${list}-${i}`}
              role="option"
              aria-selected={i === active}
              class={i === active ? 'rx__match rx__match--active' : 'rx__match'}
              // Before the input's blur closes the list.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => take(m)}
            >
              {m}
            </li>
          ))}
        </ul>
      </div>
      {/* Lies over the fields below, which wait for a medicine. (dm+d is credited in the page footer.) */}
      <div id={hint} class="rx__hint" role="status">
        {offPiste && (
          <p class="rx__off-piste">
            <Signpost size={16} aria-hidden="true" />
            <span>
              <strong>No path for {offPiste} in this case.</strong> It may be right or wrong: talk it over with your tutor.{' '}
              {carryOn}
            </span>
          </p>
        )}
      </div>
    </div>
  );
}
