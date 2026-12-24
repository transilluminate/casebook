/**
 * A pathway's takeaways: the unit's rules to remember, one line each, with their references. Shown at the end of the
 * pathway's last main case and, folded to one row, in its list of cases, with a link to the pathway's printable summary (Summary.tsx).
 */
import { BookOpen, ChevronDown, ListChecks, Printer } from 'lucide-preact';
import { useId, useState } from 'preact/hooks';
import type { Takeaway } from '../manifest.ts';
import { Inline } from './Markup.tsx';
import { RevisitReminder, type RevisitTarget } from './RevisitReminder.tsx';

export function RefLinks({ refs }: { refs: { title: string; url: string }[] }) {
  if (!refs.length) return null;
  return (
    <span class="takeaways__refs">
      {refs.map((r) => (
        <a key={r.url} class="ref-chip" href={r.url} target="_blank" rel="noopener noreferrer">
          <BookOpen size={14} aria-hidden="true" />
          <span>{r.title}</span>
          <span class="visually-hidden"> (opens in a new tab)</span>
        </a>
      ))}
    </span>
  );
}

/** The takeaways themselves, one numbered line each with its references. */
function TakeawayList({ items }: { items: Takeaway[] }) {
  return (
    <ol class="takeaways__list">
      {items.map((t) => (
        <li key={t.text}>
          <span class="takeaways__text">
            <Inline text={t.text} />
          </span>
          <RefLinks refs={t.refs} />
        </li>
      ))}
    </ol>
  );
}

function PrintSummary({ summary }: { summary: string }) {
  return (
    <p class="takeaways__print">
      <a class="button button--quiet" href={summary} target="_blank" rel="noopener">
        <Printer size={16} aria-hidden="true" />
        Print a summary
        <span class="visually-hidden"> (opens in a new tab)</span>
      </a>
    </p>
  );
}

/** At the end of the pathway's last main case: the takeaways in full, under a heading of their own. */
export function Takeaways({
  items,
  summary,
  heading,
  revisit,
}: {
  items: Takeaway[];
  /** The pathway's printable summary: takeaways, competencies, and room to reflect. */
  summary: string;
  heading: string;
  /** Where a reminder to come back leads. */
  revisit: RevisitTarget;
}) {
  if (!items.length) return null;
  return (
    <section class="takeaways" aria-label={heading}>
      <h2 class="takeaways__heading">{heading}</h2>
      <TakeawayList items={items} />
      <PrintSummary summary={summary} />
      <RevisitReminder target={revisit} />
    </section>
  );
}

/**
 * In the list of cases: one row between the main cases and the harder ones, so the whole route fits on a screen. The
 * takeaways open beneath it, as a tab opens its sheet; nothing else moves.
 */
export function FoldedTakeaways({ items, summary }: { items: Takeaway[]; summary: string }) {
  const [open, setOpen] = useState(false);
  const panel = useId();
  if (!items.length) return null;
  return (
    <section class="takeaways takeaways--folded" aria-labelledby={`${panel}-heading`}>
      <h3 id={`${panel}-heading`} class="case-list__further">
        Key takeaways
      </h3>
      <div class="takeaways__row">
        <button type="button" class="tab" aria-expanded={open} aria-controls={panel} onClick={() => setOpen(!open)}>
          <ListChecks size={16} aria-hidden="true" />
          {items.length === 1 ? 'The one to remember' : `The ${items.length} to remember`}
          <ChevronDown class="tab__chevron" size={16} aria-hidden="true" />
        </button>
        <div id={panel} class="sheet" hidden={!open}>
          <TakeawayList items={items} />
        </div>
      </div>
      <PrintSummary summary={summary} />
    </section>
  );
}
