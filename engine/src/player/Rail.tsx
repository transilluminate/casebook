/** The side rail: observations, results, medicines, reports, pearls and the case's settings. Beside the story when wide, a drawer when not. */
import type { CaseFile } from '../manifest.ts';
import type { Settings } from '../settings.ts';
import { trend, type MedicineRow, type MedicineStatus, type Rail as RailData, type Reading } from './game.ts';
import { useState } from 'preact/hooks';
import { Dialog } from './Dialog.tsx';
import { RefChip } from './handlers.tsx';
import { Allergies, ReportView, reportIcon } from './Report.tsx';

interface Props {
  rail: RailData;
  /** Index of the newest passage, to mark readings that just changed. */
  latest: number;
  file: CaseFile;
  settings: Settings;
  guesses: Record<string, string>;
}

export function Rail({ rail, latest, file, settings, guesses }: Props) {
  const pearls = rail.pearls.flatMap((id) => (file.pearls[id] ? [{ id, ...file.pearls[id] }] : []));
  // A report that asks for a guess joins the notes once the guess is made, so the notes never give the answer away.
  const reports = rail.reports.flatMap((id) => {
    const report = file.reports[id];
    return report && (!report.predict || id in guesses) ? [{ id, report }] : [];
  });
  const [shown, setShown] = useState<string | null>(null);
  const shownReport = shown ? file.reports[shown] : undefined;
  return (
    <div class="rail__inner">
      {rail.obs.length > 0 && (
        <section aria-labelledby="rail-obs">
          <h2 id="rail-obs">Observations</h2>
          <Readings readings={rail.obs} latest={latest} label="Observations" />
        </section>
      )}
      {rail.labs.length > 0 && (
        <section aria-labelledby="rail-labs">
          <h2 id="rail-labs">Results</h2>
          <Readings readings={rail.labs} latest={latest} label="Results" />
        </section>
      )}
      {rail.medicines.length > 0 && (
        <section aria-labelledby="rail-meds">
          <h2 id="rail-meds">Medicines</h2>
          <Allergies allergies={file.patient?.allergies ?? null} stacked />
          <Medicines rows={rail.medicines} latest={latest} />
        </section>
      )}
      {reports.length > 0 && (
        <section aria-labelledby="rail-reports">
          <h2 id="rail-reports">Reports</h2>
          <ul class="rail__reports">
            {reports.map(({ id, report }) => (
              <li key={id}>
                <button type="button" class="link-button" onClick={() => setShown(id)}>
                  {reportIcon(report.kind)}
                  <span class="rail__report-title">{report.title}</span>
                  {report.taken && <span class="rail__taken">{report.taken}</span>}
                </button>
              </li>
            ))}
          </ul>
          <Dialog open={Boolean(shownReport)} onClose={() => setShown(null)} title={shownReport?.title ?? ''}>
            {shownReport && <ReportView report={shownReport} patient={file.patient} />}
          </Dialog>
        </section>
      )}
      {pearls.length > 0 && (
        <section aria-labelledby="rail-pearls">
          <h2 id="rail-pearls">Pearls</h2>
          <ul class="rail__pearls">
            {pearls.map((pearl) => (
              <li key={pearl.id}>
                <strong>{pearl.title}</strong>
                <span>{pearl.fact}</span>
                {pearl.flavour && !settings.straight && <em>{pearl.flavour}</em>}
              </li>
            ))}
          </ul>
        </section>
      )}
      {/* Only what the learner works with: the tutor's settings (level, role, rewind) are in the link, not here. */}
      {file.caseRefs.length > 0 && (
        <section aria-labelledby="rail-refs">
          <h2 id="rail-refs">References</h2>
          <p class="chips">
            {file.caseRefs.map((r) => (
              <RefChip key={r} id={r} file={file} />
            ))}
          </p>
        </section>
      )}
    </div>
  );
}

function Readings({ readings, latest, label }: { readings: Reading[]; latest: number; label: string }) {
  return (
    <table class="readings">
      <caption class="visually-hidden">{label}, latest values</caption>
      <thead class="visually-hidden">
        <tr>
          <th scope="col">Measure</th>
          <th scope="col">Value</th>
        </tr>
      </thead>
      <tbody>
        {readings.map((r) => {
          const t = trend(r);
          const prev = r.history[r.history.length - 1];
          return (
            <tr key={r.name} class={r.changedIn === latest && latest > 0 ? 'readings__new' : undefined}>
              <th scope="row">{r.name}</th>
              <td>
                <span class="readings__value">{r.value}</span>
                {r.changedIn === latest && latest > 0 && <span class="visually-hidden"> (updated)</span>}
                {prev !== undefined && (
                  <span class="readings__was">
                    {t === 'up' ? 'up from' : t === 'down' ? 'down from' : 'was'} {prev}
                  </span>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

const STATUS_WORD: Record<Exclude<MedicineStatus, 'record'>, string> = {
  new: 'New',
  changed: 'Changed',
  restarted: 'Restarted',
  held: 'Held',
  stopped: 'Stopped',
};

/** The drug chart: the GP record's medicines with every change the learner has made so far. */
function Medicines({ rows, latest }: { rows: MedicineRow[]; latest: number }) {
  return (
    <ul class="meds">
      {rows.map((m) => {
        const fresh = m.changedIn === latest && latest > 0;
        return (
          <li key={m.drug} class={['meds__row', `meds__row--${m.status}`, fresh ? 'meds__row--fresh' : ''].join(' ')}>
            <span class="meds__name">
              <span class="meds__drug">{m.drug}</span>
              {m.status !== 'record' && <span class="meds__status">{STATUS_WORD[m.status]}</span>}
              {fresh && <span class="visually-hidden"> (just now)</span>}
            </span>
            {m.dose && <span class="meds__dose">{m.dose}</span>}
            {m.was && <span class="meds__was">was {m.was}</span>}
          </li>
        );
      })}
    </ul>
  );
}
