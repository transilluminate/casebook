/** A source beside what it supports: a link to its page or, for the BNF, its name alone (pages/Sources.tsx says why). */
import { BookOpen } from 'lucide-preact';
import type { Ref } from '../manifest.ts';

export function SourceChip({ source }: { source: Ref }) {
  if (!source.url) {
    return (
      <span class="ref-chip ref-chip--named">
        <BookOpen size={14} aria-hidden="true" />
        <span>{source.title}</span>
      </span>
    );
  }
  return (
    <a class="ref-chip" href={source.url} target="_blank" rel="noopener noreferrer">
      <BookOpen size={14} aria-hidden="true" />
      <span>{source.title}</span>
      <span class="visually-hidden"> (opens in a new tab)</span>
    </a>
  );
}
