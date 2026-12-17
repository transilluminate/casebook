/**
 * The prescription pad: an insert like the others (a tab, and a sheet joined to it). Allergies and the patient sit at
 * the top, as on a real chart, then one row of options per part of the prescription. Signing it takes the story's
 * matching `# rx` choice. Once signed, it stays as written: the choices made stay marked, the rest fade.
 */
import { Check, ChevronDown, PenLine } from 'lucide-preact';
import { useId, useState } from 'preact/hooks';
import { RX_LABEL, type CaseFile, type Prescription, type RxField } from '../manifest.ts';
import { missing, optionsFor, type Written } from './prescription.ts';
import { Allergies } from './Report.tsx';

interface Props {
  id: string;
  pad: Prescription;
  file: CaseFile;
  /** What was signed on this pad, once it has been. */
  signed: Written | null;
  /** Present only while the pad is in the scene happening now. */
  onSign?: ((values: Written) => boolean) | undefined;
}

export function PrescriptionPad({ id, pad, file, signed, onSign }: Props) {
  const [open, setOpen] = useState(true);
  const [values, setValues] = useState<Written>(signed ?? {});
  const [problem, setProblem] = useState('');
  const sheet = useId();
  const live = Boolean(onSign) && !signed;
  const shown = signed ?? values;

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
  const sign = (e: Event) => {
    e.preventDefault();
    const gaps = missing(pad, values);
    if (gaps.length) {
      setProblem(`Choose the ${gaps.map((g) => RX_LABEL[g].toLowerCase()).join(', ')} first.`);
      return;
    }
    onSign?.(values);
  };

  const patient = file.patient;
  return (
    <div class={open ? 'slip slip--open' : 'slip'}>
      <button type="button" class="tab rx__tab" aria-expanded={open} aria-controls={sheet} onClick={() => setOpen(!open)}>
        <PenLine size={16} aria-hidden="true" />
        <span>Prescription: {pad.title}</span>
        <ChevronDown class="tab__chevron" size={16} aria-hidden="true" />
      </button>
      <form id={sheet} class="sheet rx" hidden={!open} onSubmit={sign} aria-label={`Prescription: ${pad.title}`}>
        {(patient || file.medicines.length > 0) && (
          <div class="rx__head">
            {patient && (
              <p class="rx__patient">
                <strong>{patient.name}</strong>
                {patient.age !== undefined && <span>{patient.age} years</span>}
              </p>
            )}
            {patient?.allergies !== undefined && <Allergies allergies={patient.allergies} />}
          </div>
        )}
        {pad.fields.map((f) => {
          const options = optionsFor(pad, f.key, shown.drug);
          return (
            <fieldset key={f.key} class="rx__field" disabled={!live}>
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
              <Check size={16} aria-hidden="true" />
              Signed
            </p>
          ) : onSign ? (
            <button type="submit" class="button">
              <PenLine size={16} aria-hidden="true" />
              Sign the prescription
            </button>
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
