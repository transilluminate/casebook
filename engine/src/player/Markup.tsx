/** Authored text with its **bold** and *italic* drawn (the rules: markup.ts). */
import { Fragment } from 'preact';
import { blocks, runs } from './markup.ts';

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

/** Longer text, in paragraphs and lists (the rules: blocks() in markup.ts), each line with its bold and italic. */
export function Rich({ text }: { text: string }) {
  return (
    <div class="rich">
      {blocks(text).map((b, i) =>
        b.kind === 'list' ? (
          <ul key={i}>
            {b.items.map((item, j) => (
              <li key={j}>
                <Inline text={item} />
              </li>
            ))}
          </ul>
        ) : (
          <p key={i}>
            {b.lines.map((line, j) => (
              <Fragment key={j}>
                {j > 0 && <br />}
                <Inline text={line} />
              </Fragment>
            ))}
          </p>
        ),
      )}
    </div>
  );
}
