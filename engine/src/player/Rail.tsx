/** The side rail: history, observations, results, medicines, reports, pearls and the case's settings. Beside the story when wide, a drawer when not. */
import type { CaseFile } from '../manifest.ts';
import type { Settings } from '../settings.ts';
import { trend, type MedicineRow, type MedicineStatus, type Rail as RailData, type Reading } from './game.ts';
import type { ComponentChildren } from 'preact';
import { ChevronDown } from 'lucide-preact';
import { useState } from 'preact/hooks';
import { Dialog } from './Dialog.tsx';
import { RefChip } from './handlers.tsx';
import { Allergies, ReportView, reportIcon } from './Report.tsx';
import { Inline, Rich } from './Inline.tsx';

interface Props {
  rail: RailData;
  /** Index of the newest passage, to mark readings that just changed. */
  latest: number;
  file: CaseFile;
  settings: Settings;
  /** Folded sections, each with what it showed when folded. Kept by the player, so the docked notes and the drawer agree. */
  folded: Record<string, string>;
  /** Fold a section (with what it shows now), or unfold it (null). */
  onFold: (id: string, mark: string | null) => void;
}

export function Rail({ rail, latest, file, settings, folded, onFold }: Props) {
  const pearls = rail.pearls.flatMap((id) => (file.pearls[id] ? [{ id, ...file.pearls[id] }] : []));
  // Only reports the learner has opened (or guessed at) are here, so the notes never give an answer away.
  const reports = rail.reports.flatMap((id) => (file.reports[id] ? [{ id, report: file.reports[id] }] : []));
  // The record's problems once it is seen, then what the story found out.
  const history = [
    ...(rail.recordSeen ? (file.patient?.problems ?? []) : []).map((text) => ({ text, changedIn: -1 })),
    ...rail.history,
  ];
  const [shown, setShown] = useState<string | null>(null);
  const shownReport = shown ? file.reports[shown] : undefined;
  // What each section shows, in short: when it differs from when the section was folded, its header gets a dot.
  const latestIn = (rows: { changedIn: number }[]) => String(Math.max(0, ...rows.map((r) => r.changedIn)));
  const section = (id: string, title: string, mark: string, body: ComponentChildren) => {
    const isFolded = id in folded;
    const changed = isFolded && folded[id] !== mark;
    return (
      <section aria-labelledby={`rail-${id}`}>
        <h2 id={`rail-${id}`}>
          <button
            type="button"
            class="rail__toggle"
            aria-expanded={!isFolded}
            aria-controls={`rail-${id}-body`}
            onClick={() => onFold(id, isFolded ? null : mark)}
          >
            <ChevronDown class="rail__chevron" size={18} aria-hidden="true" />
            <span class="rail__title">
              {title}
              {changed && <span class="visually-hidden">, updated</span>}
            </span>
            {changed && <span class="dot" aria-hidden="true" />}
          </button>
        </h2>
        <div id={`rail-${id}-body`} hidden={isFolded}>
          {body}
        </div>
      </section>
    );
  };
  return (
    <div class="rail__inner">
      {history.length > 0 &&
        section(
          'history',
          'History',
          latestIn(rail.history),
          <ul class="rail__history">
            {history.map((h) => {
              const fresh = h.changedIn === latest && latest > 0;
              return (
                <li key={h.text} class={fresh ? 'rail__history--new' : undefined}>
                  {h.text}
                  {fresh && <span class="visually-hidden"> (just now)</span>}
                </li>
              );
            })}
          </ul>,
        )}
      {rail.obs.length > 0 &&
        section('obs', 'Observations', latestIn(rail.obs), <Readings readings={rail.obs} latest={latest} label="Observations" />)}
      {rail.labs.length > 0 &&
        section('labs', 'Results', latestIn(rail.labs), <Readings readings={rail.labs} latest={latest} label="Results" />)}
      {rail.medicines.length > 0 &&
        section(
          'meds',
          'Medicines',
          `${latestIn(rail.medicines)} ${rail.recordSeen}`,
          <>
            {rail.recordSeen && <Allergies allergies={file.patient?.allergies ?? null} stacked />}
            <Medicines rows={rail.medicines} latest={latest} />
          </>,
        )}
      {reports.length > 0 &&
        section(
          'reports',
          'Reports',
          rail.reports.join(' '),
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
          </ul>,
        )}
      {pearls.length > 0 &&
        section(
          'pearls',
          'Pearls',
          rail.pearls.join(' '),
          <ul class="rail__pearls">
            {pearls.map((pearl) => (
              <li key={pearl.id}>
                <strong>{pearl.title}</strong>
                <Rich text={pearl.fact} />
                {pearl.flavour && !settings.straight && (
                  <em>
                    <Inline text={pearl.flavour} />
                  </em>
                )}
              </li>
            ))}
          </ul>,
        )}
      {/* Only what the learner works with: the tutor's settings (level, version, rewind) are in the link, not here. */}
      {file.caseRefs.length > 0 &&
        section(
          'refs',
          'References',
          '',
          <p class="chips">
            {file.caseRefs.map((r) => (
              <RefChip key={r} id={r} file={file} />
            ))}
          </p>,
        )}
      <Dialog open={Boolean(shownReport)} onClose={() => setShown(null)} title={shownReport?.title ?? ''}>
        {shownReport && <ReportView report={shownReport} patient={file.patient} />}
      </Dialog>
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
  found: 'Not on record',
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
