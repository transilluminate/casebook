/**
 * Reports: bloods, urine dips, microbiology and text reports (ECG, imaging, letters), laid out like a results
 * viewer but plainly fictional. Everything clinical (ranges, flags) was worked out at build time.
 */
import { Check, ChevronDown, FileText, FlaskConical, Microscope, Pill } from 'lucide-preact';
import { Fragment } from 'preact';
import { useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Ref } from 'preact';
import { SITES, type CaseFile, type Flag, type Patient, type Prediction, type Report } from '../manifest.ts';

const FLAG_WORD: Record<Flag, string> = { H: 'high', L: 'low', A: 'abnormal' };
const SENS_WORD = { S: 'sensitive', I: 'susceptible at increased exposure', R: 'resistant' } as const;
const SEX_WORD = { F: 'Female', M: 'Male' } as const;

export const reportIcon = (kind: Report['kind'], size = 16) =>
  kind === 'medicines' ? (
    <Pill size={size} aria-hidden="true" />
  ) : kind === 'micro' ? (
    <Microscope size={size} aria-hidden="true" />
  ) : kind === 'text' ? (
    <FileText size={size} aria-hidden="true" />
  ) : (
    <FlaskConical size={size} aria-hidden="true" />
  );

interface SlipProps {
  report: Report;
  patient: Patient | null;
  /** The learner's guess, if the report asks for one: undefined until they make it, '' if they skipped. */
  guess?: string | undefined;
  onGuess?: (guess: string) => void;
  /** The learner opened it: it may now join the case notes. */
  onOpen?: () => void;
}

/**
 * An insert: a tab, and a sheet joined to it. Everything the learner does happens inside the sheet, in place, so
 * nothing they clicked disappears. A report that asks for a guess opens on its question; the report follows below.
 */
export function ReportSlip({ report, patient, guess, onGuess, onOpen }: SlipProps) {
  const asking = Boolean(report.predict && onGuess && guess === undefined);
  const [open, setOpen] = useState(asking);
  const panel = useId();
  const outcome = useRef<HTMLDivElement>(null);
  const justGuessed = useRef(false);
  // The options stop being buttons, so keep the keyboard's place: on what the guess turned out to be.
  useLayoutEffect(() => {
    if (justGuessed.current) outcome.current?.focus({ preventScroll: true });
    justGuessed.current = false;
  }, [guess]);

  const choose = (g: string) => {
    justGuessed.current = true;
    onGuess?.(g);
  };
  return (
    <div class={open ? 'slip slip--open' : 'slip'}>
      <button
        type="button"
        class="tab slip__toggle"
        aria-expanded={open}
        aria-controls={panel}
        onClick={() => {
          // A report still asking for a guess is not yet seen: the guess is what opens it.
          if (!open && !asking) onOpen?.();
          setOpen(!open);
        }}
      >
        {reportIcon(report.kind)}
        <span class="slip__title">{report.title}</span>
        {report.taken && <span class="slip__taken">{report.taken}</span>}
        <ChevronDown class="tab__chevron" size={16} aria-hidden="true" />
      </button>
      <div id={panel} class="sheet slip__sheet" hidden={!open}>
        {report.predict && onGuess && <Predict p={report.predict} guess={guess} onChoose={choose} outcome={outcome} />}
        {open && !asking && <ReportView report={report} patient={patient} />}
      </div>
    </div>
  );
}

/**
 * The question and its options. Once answered, the options stay where they were and say what they turned out to be:
 * the learner's guess, the answer, or neither, and a sentence says it in words, so the marked answer never reads as
 * a choice made for them. A guess is never compulsory.
 */
function Predict({
  p,
  guess,
  onChoose,
  outcome,
}: {
  p: Prediction;
  guess: string | undefined;
  onChoose: (guess: string) => void;
  outcome: Ref<HTMLDivElement>;
}) {
  const question = useId();
  if (guess === undefined) {
    return (
      <div class="predict" role="group" aria-labelledby={question}>
        <p class="predict__question" id={question}>
          {p.question}
        </p>
        <p class="predict__options">
          {p.options.map((o) => (
            <button key={o} type="button" class="predict__option" onClick={() => onChoose(o)}>
              {o}
            </button>
          ))}
          {!p.required && (
            <button type="button" class="link-button predict__skip" onClick={() => onChoose('')}>
              Just show me
            </button>
          )}
        </p>
      </div>
    );
  }
  const said = guess
    ? guess === p.answer
      ? `You guessed ${guess}: right.`
      : `You guessed ${guess}. The answer: ${p.answer}.`
    : `You didn't guess. The answer: ${p.answer}.`;
  return (
    <div class="predict predict--answered" tabindex={-1} ref={outcome}>
      <p class="predict__question">{p.question}</p>
      <ul class="predict__options" aria-hidden="true">
        {p.options.map((o) => {
          const label = [o === guess && 'your guess', o === p.answer && 'answer'].filter(Boolean).join(', ');
          return (
            <li
              key={o}
              class={[
                'predict__option',
                o === p.answer ? 'predict__option--answer' : '',
                o === guess ? 'predict__option--guess' : '',
                !label ? 'predict__option--other' : '',
              ].join(' ')}
            >
              {o === p.answer && <Check size={14} aria-hidden="true" />}
              {o}
              {label && <span class="predict__label">{label}</span>}
            </li>
          );
        })}
      </ul>
      <p class="predict__said">{said}</p>
      {p.why && <p class="predict__why">{p.why}</p>}
    </div>
  );
}

export function ReportView({ report, patient }: { report: Report; patient: Patient | null }) {
  return (
    <div class="report">
      <div class="report__head">
        <p>{report.from}</p>
        {(patient || report.taken) && (
          <p class="report__patient">
            {patient && (
              <>
                <strong>{patient.name}</strong>
                {patient.age !== undefined && <span>{patient.age} years</span>}
                {patient.sex && <span>{SEX_WORD[patient.sex]}</span>}
                {patient.nhs && <span>NHS {patient.nhs}</span>}
              </>
            )}
            {report.taken && <span>Taken {report.taken}</span>}
          </p>
        )}
      </div>
      {report.kind === 'results' && <Results report={report} />}
      {report.kind === 'micro' && <Micro report={report} />}
      {report.kind === 'medicines' && <Medicines report={report} />}
      {report.kind === 'text' && <div class="report__text prose" dangerouslySetInnerHTML={{ __html: report.html }} />}
    </div>
  );
}

/** The patient's GP record of medicines, as the case starts. */
export const medicinesReport = (file: CaseFile): Report => ({
  kind: 'medicines',
  title: 'Medicines',
  taken: null,
  predict: null,
  from: `${SITES.practice} · GP record`,
  items: file.medicines,
  allergies: file.patient?.allergies ?? null,
  problems: file.patient?.problems ?? [],
});

/**
 * "None known", "Not recorded" or the list: always said, never left blank. `stacked` (the narrow case notes) puts
 * the label above and each allergy on its own line, so none breaks awkwardly.
 */
export function Allergies({ allergies, stacked = false }: { allergies: string[] | null; stacked?: boolean }) {
  const items = allergies === null ? ['Not recorded'] : allergies.length === 0 ? ['None known'] : allergies;
  return (
    <p class={stacked ? 'allergies allergies--stacked' : 'allergies'}>
      <span class="allergies__label">Allergies</span>{' '}
      {items.map((a, i) => (
        <strong key={a} class={allergies?.length ? 'allergies__item allergies__item--known' : 'allergies__item'}>
          {a}
          {i < items.length - 1 && <span class="allergies__sep">; </span>}
        </strong>
      ))}
    </p>
  );
}

function Medicines({ report }: { report: Extract<Report, { kind: 'medicines' }> }) {
  const hasFor = report.items.some((m) => m.for);
  return (
    <div class="report__meds">
      <Allergies allergies={report.allergies} />
      {report.problems.length > 0 && (
        <p class="allergies problems">
          <span class="allergies__label">Problems</span>{' '}
          {report.problems.map((p, i) => (
            <span key={p} class="allergies__item">
              {p}
              {i < report.problems.length - 1 && <span class="allergies__sep">; </span>}
            </span>
          ))}
        </p>
      )}
      <div class="report__scroll" tabindex={0} role="region" aria-label="Medicines">
        <table class="report__table">
          <caption class="visually-hidden">Medicines</caption>
          <thead>
            <tr>
              <th scope="col">Medicine</th>
              <th scope="col">Dose</th>
              {hasFor && <th scope="col">For</th>}
            </tr>
          </thead>
          <tbody>
            {report.items.map((m) => (
              <tr key={m.drug}>
                <th scope="row">
                  {m.drug}
                  {m.note && <span class="report__med-note">{m.note}</span>}
                </th>
                <td>{m.dose}</td>
                {hasFor && <td>{m.for ?? ''}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function FlagMark({ flag }: { flag: Flag | null }) {
  if (!flag) return null;
  return (
    <span class="report__flag">
      <span aria-hidden="true">{flag}</span>
      <span class="visually-hidden"> {FLAG_WORD[flag]}</span>
    </span>
  );
}

function Results({ report }: { report: Extract<Report, { kind: 'results' }> }) {
  const hasWas = report.sections.some((s) => s.rows.some((r) => r.was !== null));
  const overridden = report.sections.some((s) => s.rows.some((r) => r.rangeOverridden));
  const cols = hasWas ? 6 : 5;
  return (
    <div class="report__scroll" tabindex={0} role="region" aria-label={`${report.title} results`}>
      <table class="report__table">
        <caption class="visually-hidden">{report.title}</caption>
        <thead>
          <tr>
            <th scope="col">
              <span class="visually-hidden">Test</span>
            </th>
            <th scope="col" class="num">
              Result
            </th>
            <th scope="col">
              <span class="visually-hidden">Flag</span>
            </th>
            <th scope="col">
              <span class="visually-hidden">Unit</span>
            </th>
            <th scope="col">Range</th>
            {hasWas && (
              <th scope="col" class="num">
                {report.wasTaken ?? 'Previous'}
                {report.wasTaken && <span class="visually-hidden"> (previous)</span>}
              </th>
            )}
          </tr>
        </thead>
        {report.sections.map((s) => (
          <tbody key={s.name}>
            <tr class="report__section">
              <th scope="colgroup" colSpan={cols}>
                {s.name}
              </th>
            </tr>
            {s.rows.map((r) => (
              <tr key={r.name} class={r.flag ? 'report__abnormal' : undefined}>
                <th scope="row">{r.name}</th>
                <td class="num report__value">{r.value}</td>
                <td>
                  <FlagMark flag={r.flag} />
                </td>
                <td class="report__unit">{r.unit}</td>
                <td class="report__range">
                  {r.range}
                  {r.rangeOverridden && (
                    <>
                      <span aria-hidden="true">†</span>
                      <span class="visually-hidden"> (set by this case)</span>
                    </>
                  )}
                </td>
                {hasWas && (
                  <td class="num report__was">
                    {r.was ?? ''}
                    {r.wasFlag && <FlagMark flag={r.wasFlag} />}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        ))}
      </table>
      {overridden && <p class="report__note">† Range set by this case.</p>}
    </div>
  );
}

function Micro({ report }: { report: Extract<Report, { kind: 'micro' }> }) {
  return (
    <div class="report__micro">
      <dl class="report__fields">
        <dt>Specimen</dt>
        <dd>{report.specimen}</dd>
        {report.microscopy.map(([label, value]) => (
          <Fragment key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </Fragment>
        ))}
        <dt>Culture</dt>
        <dd>
          {report.organisms.length === 0
            ? 'No growth'
            : report.organisms.map((o) => (
                <span key={o.name} class="report__organism">
                  {o.count && <span>{o.count} </span>}
                  <em>{o.name}</em>
                </span>
              ))}
        </dd>
      </dl>
      {report.sensitivities.length > 0 && (
        <div class="report__scroll" tabindex={0} role="region" aria-label="Sensitivities">
          <table class="report__table">
            <caption>Sensitivities</caption>
            <thead>
              <tr>
                <th scope="col">
                  <span class="visually-hidden">Antibiotic</span>
                </th>
                {report.organisms.map((o) => (
                  <th key={o.name} scope="col">
                    <em>{o.name}</em>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {report.sensitivities.map((s) => (
                <tr key={s.drug}>
                  <th scope="row">{s.drug}</th>
                  {s.results.map((r, i) => (
                    <td key={i} class={r === 'R' ? 'report__resistant' : undefined}>
                      {r && (
                        <>
                          <span aria-hidden="true">{r}</span>
                          <span class="visually-hidden">{SENS_WORD[r]}</span>
                        </>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {report.comment && <p class="report__comment">{report.comment}</p>}
    </div>
  );
}
