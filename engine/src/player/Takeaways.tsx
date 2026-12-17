/**
 * A pathway's takeaways: the unit's rules to remember, one line each, with their references. Shown at the end of the
 * pathway's last case and in its list of cases.
 */
import { BookOpen } from 'lucide-preact';
import type { Takeaway } from '../manifest.ts';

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

export function Takeaways({
  items,
  heading,
}: {
  items: Takeaway[];
  /** A heading of its own, at the end of a case; none inside a dialog that already has one. */
  heading?: string | undefined;
}) {
  if (!items.length) return null;
  const Heading = heading ? 'h2' : 'h3';
  return (
    <section class="takeaways" aria-label={heading ?? 'Key takeaways'}>
      <Heading class="takeaways__heading">{heading ?? 'Key takeaways'}</Heading>
      <ol class="takeaways__list">
        {items.map((t) => (
          <li key={t.text}>
            <span class="takeaways__text">{t.text}</span>
            <RefLinks refs={t.refs} />
          </li>
        ))}
      </ol>
    </section>
  );
}
