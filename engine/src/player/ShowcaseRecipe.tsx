/**
 * At the end of a showcase case: what to ask Claude for to make one like it, and the case's own files to copy. A block
 * on its own is a preview; this is what it's for.
 */
import { Copy, FolderOpen } from 'lucide-preact';
import { useRef, useState } from 'preact/hooks';
import type { CaseFile } from '../manifest.ts';

export function ShowcaseRecipe({ make }: { make: NonNullable<CaseFile['make']> }) {
  const [copied, setCopied] = useState('');
  const ask = useRef<HTMLParagraphElement>(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(make.ask);
      setCopied('Copied.');
    } catch {
      // No clipboard (an iframe without clipboard-write): select the words instead.
      if (ask.current) getSelection()?.selectAllChildren(ask.current);
      setCopied('Selected: press Ctrl+C or ⌘C.');
    }
  };
  return (
    <section class="make" aria-labelledby="make-heading">
      <h2 id="make-heading" class="further__heading">
        Make one like this
      </h2>
      <p>Ask Claude, or any coding assistant, in your copy of Casebook:</p>
      <p ref={ask} class="make__ask">
        {make.ask}
      </p>
      <p class="make__actions">
        <button type="button" class="button button--quiet" onClick={copy}>
          <Copy size={16} aria-hidden="true" />
          Copy the request
        </button>
        <a class="button button--quiet" href={make.files} target="_blank" rel="noopener noreferrer">
          <FolderOpen size={16} aria-hidden="true" />
          See this case’s files
          <span class="visually-hidden"> (opens in a new tab)</span>
        </a>
      </p>
      <p class="make__copied" role="status">
        {copied}
      </p>
    </section>
  );
}
