/**
 * Reports: bloods, urine dips, microbiology and text reports (ECG, imaging, letters), laid out like a results
 * viewer but plainly fictional. Everything clinical (ranges, flags) was worked out at build time.
 */
import { ChevronDown, FileText, FlaskConical, Microscope, Pill } from 'lucide-preact';
import { Fragment } from 'preact';
import { useId, useState } from 'preact/hooks';
import { SITES, type CaseFile, type Flag, type Patient, type Report } from '../manifest.ts';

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

/** A one-line paper slip in the story; unrolls into the full report. */
export function ReportSlip({ report, patient }: { report: Report; patient: Patient | null }) {
  const [open, setOpen] = useState(false);
  const panel = useId();
  return (
    <div class={open ? 'slip slip--open' : 'slip'}>
      <button type="button" class="slip__toggle" aria-expanded={open} aria-controls={panel} onClick={() => setOpen(!open)}>
        {reportIcon(report.kind)}
        <span class="slip__title">{report.title}</span>
        {report.taken && <span class="slip__taken">{report.taken}</span>}
        <ChevronDown class="slip__chevron" size={16} aria-hidden="true" />
      </button>
      <div id={panel} hidden={!open}>
        {open && <ReportView report={report} patient={patient} />}
      </div>
    </div>
  );
}

export function ReportView({ report, patient }: { report: Report; patient: Patient | null }) {
  return (
    <div class="report">
      <div class="report__head">
        <p>
          <span>{report.from}</span>
          <span class="report__teaching">Teaching example</span>
        </p>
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
  from: `${SITES.practice} · GP record`,
  items: file.medicines,
  allergies: file.patient?.allergies ?? null,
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

function FlagMark({ flag }: { flag: Flag | null }) {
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
