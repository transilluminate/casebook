/**
 * The prescription pad: an insert like the others (a tab, and a sheet joined to it). The patient's name sits at the
 * top, then one row of options per part of the prescription. Allergies are not repeated here: as in most e-prescribing
 * systems, checking them takes a look elsewhere (the case notes).
 *
 * Writing it takes two steps, as it does on a ward: sign, then issue. Signing writes a quick signature and locks the
 * pad, leaving a moment to look it over (or tear it up and start again); issuing takes the story's matching `# rx`
 * choice. Once issued, it stays as written: the choices made stay marked, the rest fade.
 */
import { BookOpen, ChevronDown, PenLine, Send, Trash2 } from 'lucide-preact';
import { useEffect, useId, useRef, useState } from 'preact/hooks';
import { RX_LABEL, type CaseFile, type Prescription, type RxField } from '../manifest.ts';
import { missing, optionsFor, type Written } from './prescription.ts';
import { motionReduced } from '../settings.ts';

/** A made-up scribble, not anyone's signature. While `drawing`, it writes itself once, quickly. */
function Signature({ drawing }: { drawing: boolean }) {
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
}

export function PrescriptionPad({ id, pad, file, signed, onSign }: Props) {
  const [open, setOpen] = useState(true);
  const [values, setValues] = useState<Written>(signed ?? {});
  const [problem, setProblem] = useState('');
  /** Signed but not yet issued: the moment to look it over. `drawing` while the signature writes itself. */
  const [held, setHeld] = useState<{ drawing: boolean } | null>(null);
  const issueButton = useRef<HTMLButtonElement>(null);
  const signButton = useRef<HTMLButtonElement>(null);
  const moved = useRef(false);
  const sheet = useId();
  const live = Boolean(onSign) && !signed;
  const shown = signed ?? values;

  // The button pressed goes away, so focus follows to the one that takes its place.
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    (held ? issueButton : signButton).current?.focus();
  }, [held]);

  const pick = (key: RxField, value: string) => {
    const next: Written = { ...values, [key]: value };
    // A new medicine can change what the other parts offer: clear any that no longer fit.
    if (key === 'drug') {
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
      onSign?.(values);
      return;
    }
    const gaps = missing(pad, values);
    if (gaps.length) {
      setProblem(`Choose the ${gaps.map((g) => RX_LABEL[g].toLowerCase()).join(', ')} first.`);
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
        <p class="rx__patient">
          {patient && <strong>{patient.name}</strong>}
          {patient?.age !== undefined && <span>{patient.age} years</span>}
          {/* As on NHS e-prescribing systems: the BNF a click away. Its home page, not a deep link, so it never breaks. */}
          <a class="ref-chip rx__bnf" href="https://bnf.nice.org.uk/" target="_blank" rel="noopener noreferrer">
            <BookOpen size={14} aria-hidden="true" />
            <span>BNF</span>
            <span class="visually-hidden"> (opens in a new tab)</span>
          </a>
        </p>
        {pad.fields.map((f) => {
          const options = optionsFor(pad, f.key, shown.drug);
          return (
            <fieldset key={f.key} class="rx__field" disabled={!live || held !== null}>
              <legend>{RX_LABEL[f.key]}</legend>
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
                Sign the prescription
              </button>
              <p class="rx__signed">
                <span class="rx__line">{held && <Signature drawing={held.drawing} />}</span>
                {/* A label on the form until then: heard as what it is. */}
                <span aria-hidden={!held}>Signed</span>
                {!held && <span class="visually-hidden">Not signed yet</span>}
              </p>
              <button type="submit" class="button" ref={issueButton} disabled={held === null}>
                <Send size={16} aria-hidden="true" />
                Issue it
              </button>
              <button
                type="button"
                class={held ? 'icon-button rx__tear' : 'icon-button rx__tear rx__waiting-step'}
                aria-label="Tear it up"
                title="Tear it up"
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
      </form>
    </div>
  );
}
