/** The case notes: history, observations, results, medicines, reports, pearls and the case's settings. Beside the story when wide, a drawer when not. */
import type { CaseFile } from '../manifest.ts';
import type { Settings } from '../settings.ts';
import { trend, type MedicineRow, type MedicineStatus, type Notes, type Reading } from './case-notes.ts';
import type { ComponentChildren } from 'preact';
import { Activity, ChevronDown, ClipboardList, Image as ImageIcon } from 'lucide-preact';
import type { Tier } from '../tags.ts';
import { EcgDialog } from './ecg/EcgSlip.tsx';
import { ImageDialog } from './images/Image.tsx';
import { useState } from 'preact/hooks';
import { Dialog } from 'casebook-core';
import { RefChip } from './tag-handlers.tsx';
import { RecordTable } from './Record.tsx';
import type { Moment } from './record.ts';
import { Allergies, ReportView, reportIcon } from './Report.tsx';
import { Inline, Rich } from './Markup.tsx';

interface Props {
  notes: Notes;
  /** The scribe's record so far: its results by time, if the story keeps a clock. */
  record: Moment[];
  /** Index of the newest passage, to mark readings that just changed. */
  latest: number;
  file: CaseFile;
  settings: Settings;
  /** For an ECG opened again: the strip up to Core, the 12-lead at Advanced, as its slip showed it. */
  tier: Tier;
  /** Folded sections, each with what it showed when folded. Kept by the player, so the docked notes and the drawer agree. */
  folded: Record<string, string>;
  /** Fold a section (with what it shows now), or unfold it (null). */
  onFold: (id: string, mark: string | null) => void;
  /** ECGs and images (`ecg:<id>`, `image:<id>`) in a scene still asking its question: their marks wait. */
  held?: ReadonlySet<string>;
  /** Images spotted (`# spot:`, Done): opened again, with what was to be found drawn. */
  spotted?: string[];
}

export function CaseNotes({
  notes,
  record,
  latest,
  file,
  settings,
  tier,
  folded,
  onFold,
  held = new Set(),
  spotted = [],
}: Props) {
  const pearls = notes.pearls.flatMap((id) => (file.pearls[id] ? [{ id, ...file.pearls[id] }] : []));
  // Only reports the learner has opened (or guessed at) are here, so the notes never give an answer away.
  const reports = notes.reports.flatMap((id) => (file.reports[id] ? [{ id, report: file.reports[id] }] : []));
  // The record's problems once it is seen, then what the story found out.
  const history = [
    ...(notes.recordSeen ? (file.patient?.problems ?? []) : []).map((text) => ({ text, changedIn: -1 })),
    ...notes.history,
  ];
  // ECGs and images shown in the story, to open again without scrolling back to them.
  const seen = notes.seen.flatMap((s) => {
    const title = s.kind === 'ecg' ? file.ecgs?.[s.id]?.title : file.images[s.id]?.title;
    return title ? [{ ...s, title }] : [];
  });
  const [overTime, setOverTime] = useState(false);
  const [shown, setShown] = useState<string | null>(null);
  const shownReport = shown ? file.reports[shown] : undefined;
  const [opened, setOpened] = useState<{ kind: 'ecg' | 'image'; id: string } | null>(null);
  const openedEcg = opened?.kind === 'ecg' ? file.ecgs?.[opened.id] : undefined;
  const openedImage = opened?.kind === 'image' ? file.images[opened.id] : undefined;
  // What each section shows, in short: when it differs from when the section was folded, its header gets a dot.
  const latestIn = (rows: { changedIn: number }[]) => String(Math.max(0, ...rows.map((r) => r.changedIn)));
  const section = (id: string, title: string, mark: string, body: ComponentChildren) => {
    const isFolded = id in folded;
    const changed = isFolded && folded[id] !== mark;
    return (
      <section aria-labelledby={`notes-${id}`}>
        <h2 id={`notes-${id}`}>
          <button
            type="button"
            class="notes__toggle"
            aria-expanded={!isFolded}
            aria-controls={`notes-${id}-body`}
            onClick={() => onFold(id, isFolded ? null : mark)}
          >
            <ChevronDown class="notes__chevron" size={18} aria-hidden="true" />
            <span class="notes__title">
              {title}
              {changed && <span class="visually-hidden">, updated</span>}
            </span>
            {changed && <span class="dot" aria-hidden="true" />}
          </button>
        </h2>
        <div id={`notes-${id}-body`} hidden={isFolded}>
          {body}
        </div>
      </section>
    );
  };
  return (
    <div class="notes__inner">
      {history.length > 0 &&
        section(
          'history',
          'History',
          latestIn(notes.history),
          <ul class="notes__history">
            {history.map((h) => {
              const fresh = h.changedIn === latest && latest > 0;
              return (
                <li key={h.text} class={fresh ? 'notes__history--new' : undefined}>
                  {h.text}
                  {fresh && <span class="visually-hidden"> (just now)</span>}
                </li>
              );
            })}
          </ul>,
        )}
      {notes.obs.length > 0 &&
        section(
          'obs',
          'Observations',
          latestIn(notes.obs),
          <Readings readings={notes.obs} latest={latest} label="Observations" />,
        )}
      {notes.labs.length > 0 &&
        section(
          'labs',
          'Results',
          latestIn(notes.labs),
          <>
            <Readings readings={notes.labs} latest={latest} label="Results" />
            {/* Once there are results from two times, by the story's clock. */}
            {record.filter((m) => m.results.length).length > 1 && (
              <button type="button" class="link-button" onClick={() => setOverTime(true)}>
                <ClipboardList size={16} aria-hidden="true" />
                Over time
              </button>
            )}
          </>,
        )}
      {notes.medicines.length > 0 &&
        section(
          'meds',
          'Medicines',
          `${latestIn(notes.medicines)} ${notes.recordSeen}`,
          <>
            {notes.recordSeen && <Allergies allergies={file.patient?.allergies ?? null} stacked />}
            <Medicines rows={notes.medicines} latest={latest} />
          </>,
        )}
      {reports.length + seen.length > 0 &&
        section(
          'reports',
          'Reports',
          [...notes.reports, ...notes.seen.map((s) => s.id)].join(' '),
          <ul class="notes__reports">
            {reports.map(({ id, report }) => (
              <li key={id}>
                <button type="button" class="link-button" onClick={() => setShown(id)}>
                  {reportIcon(report.kind)}
                  <span class="notes__report-title">{report.title}</span>
                  {report.taken && <span class="notes__taken">{report.taken}</span>}
                </button>
              </li>
            ))}
            {seen.map((s) => (
              <li key={`${s.kind}-${s.id}`}>
                <button type="button" class="link-button" onClick={() => setOpened(s)}>
                  {s.kind === 'ecg' ? <Activity size={16} aria-hidden="true" /> : <ImageIcon size={16} aria-hidden="true" />}
                  <span class="notes__report-title">{s.title}</span>
                </button>
              </li>
            ))}
          </ul>,
        )}
      {pearls.length > 0 &&
        section(
          'pearls',
          'Pearls',
          notes.pearls.join(' '),
          <ul class="notes__pearls">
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
      <Dialog open={overTime} onClose={() => setOverTime(false)} title="Results over time">
        <div class="report">
          <RecordTable record={record} />
        </div>
      </Dialog>
      <Dialog open={Boolean(shownReport)} onClose={() => setShown(null)} title={shownReport?.title ?? ''}>
        {shownReport && <ReportView report={shownReport} patient={file.patient} />}
      </Dialog>
      {openedEcg && (
        <EcgDialog
          key={opened!.id}
          ecg={openedEcg}
          tier={file.twelveLead ? 'advanced' : tier}
          held={held.has(`ecg:${opened!.id}`)}
          onClose={() => setOpened(null)}
        />
      )}
      {openedImage && (
        <ImageDialog
          key={opened!.id}
          image={openedImage}
          open
          held={held.has(`image:${opened!.id}`)}
          spotted={spotted.includes(opened!.id)}
          onClose={() => setOpened(null)}
        />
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
