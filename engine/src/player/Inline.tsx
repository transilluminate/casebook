/** Authored text with its **bold** and *italic* drawn (the rules: markup.ts). */
import { Fragment } from 'preact';
import { runs } from './markup.ts';

export function Inline({ text }: { text: string }) {
  return (
    <>
      {runs(text).map((r, i) =>
        r.style === 'bold' ? (
          <strong key={i}>{r.text}</strong>
        ) : r.style === 'italic' ? (
          <em key={i}>{r.text}</em>
        ) : (
          <Fragment key={i}>{r.text}</Fragment>
        ),
      )}
    </>
  );
}
