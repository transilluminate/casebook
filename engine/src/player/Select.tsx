import { ChevronDown } from 'lucide-preact';
import type { ComponentProps } from 'preact';

/** A select with its own chevron, set in from the edge: the browser's sits tight against it. */
export function Select(props: ComponentProps<'select'>) {
  return (
    <span class="rx__select">
      <select {...props} class="rx__input" />
      <ChevronDown class="rx__chevron" size={16} aria-hidden="true" />
    </span>
  );
}
