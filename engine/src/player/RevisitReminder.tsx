/**
 * "Remind me to come back to this": a calendar file with one reminder, or three spread out, to come back to a pathway
 * after a gap and try to remember before looking (spacing and retrieval). Nothing is sent: the learner opens the file.
 */
import { CalendarPlus, ChevronDown } from 'lucide-preact';
import { useId, useState } from 'preact/hooks';
import { isoDate, later, saveCalendar } from '../calendar.ts';
import { pathwayPath, type ManifestCase } from '../manifest.ts';
import { BASE } from '../route.ts';
import { practiceStart } from './pathway-parts.ts';

const GAPS: [label: string, gaps: { days?: number; months?: number }[]][] = [
  ['In a week', [{ days: 7 }]],
  ['In a month', [{ months: 1 }]],
  ['In 3 months', [{ months: 3 }]],
  ['All three', [{ days: 7 }, { months: 1 }, { months: 3 }]],
];

export interface RevisitTarget {
  title: string;
  /** Where the reminder leads: the pathway's exam practice if it has any, otherwise the pathway. */
  url: string;
  practice: boolean;
  /** The calendar file's name, without .ics. */
  file: string;
}

export function revisitTarget(course: string, topic: string, title: string, cases: ManifestCase[]): RevisitTarget {
  const first = cases[practiceStart(cases)];
  return {
    title,
    url: `${location.origin}${BASE}${pathwayPath(course, topic)}${first ? `?case=${encodeURIComponent(first.id)}` : ''}`,
    practice: first !== undefined,
    file: `casebook-${topic}`,
  };
}

export function RevisitReminder({ target }: { target: RevisitTarget }) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState('');
  const sheet = useId();
  const save = (gaps: { days?: number; months?: number }[]) => {
    const today = isoDate(new Date());
    saveCalendar(
      target.file,
      gaps.map((gap) => ({
        date: later(today, gap),
        title: `Come back to ${target.title} (Casebook)`,
        description: target.practice
          ? 'Try the exam practice before you look anything up: remembering it yourself is what makes it stick.'
          : 'Try the cases again before you look at your notes: remembering it yourself is what makes it stick.',
        url: target.url,
      })),
    );
    setStatus(
      `Saved ${target.file}.ics. Open it to add ${gaps.length === 1 ? 'the reminder' : 'the reminders'} to your calendar.`,
    );
  };
  return (
    <div class={open ? 'slip slip--open revisit screen-only' : 'slip revisit screen-only'}>
      <button type="button" class="tab" aria-expanded={open} aria-controls={sheet} onClick={() => setOpen(!open)}>
        <CalendarPlus size={16} aria-hidden="true" />
        Remind me to come back to this
        <ChevronDown class="tab__chevron" size={16} aria-hidden="true" />
      </button>
      <div id={sheet} class="sheet revisit__sheet" hidden={!open}>
        <p class="revisit__why">
          Coming back after a gap, and trying to remember before you look, makes it stick. Add a reminder to your calendar:
        </p>
        <p class="revisit__gaps">
          {GAPS.map(([label, gaps]) => (
            <button key={label} type="button" class="button button--quiet" onClick={() => save(gaps)}>
              {label}
            </button>
          ))}
        </p>
        {/* A slot kept for the message, so nothing moves when it appears. */}
        <p class="revisit__status" role="status">
          {status}
        </p>
        <p class="field__hint">It saves a calendar file. Nothing is sent anywhere.</p>
      </div>
    </div>
  );
}
