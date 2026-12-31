/** Under each medicine: does the reader agree with all of it, and if not, what should change? Nothing is sent from here. */
import { Segmented } from 'casebook-core';
import { Copy, ExternalLink } from 'lucide-preact';
import { useId, useRef, useState } from 'preact/hooks';
import type { FormularyMedicine } from '../manifest.ts';
import { LONGEST, opinionHref, opinionText } from './opinion-text.ts';

const ANSWERS = [
  ['yes', 'Yes, all of it'],
  ['no', 'Something’s off'],
] as const;

export function OpinionOf({ medicine }: { medicine: FormularyMedicine }) {
  const [answer, setAnswer] = useState<'yes' | 'no' | ''>('');
  const agrees = answer === 'yes';
  const [part, setPart] = useState('');
  const [change, setChange] = useState('');
  const [evidence, setEvidence] = useState('');
  const [note, setNote] = useState('');
  const [byHand, setByHand] = useState(false);
  const wanted = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  const opinion = { agrees, part, change, evidence };
  const text = opinionText(medicine, opinion);
  /** Whether there is something to send: if not, says what is missing and goes there. */
  const ready = () => {
    if (agrees || change.trim()) return true;
    setNote('First, say what should change.');
    wanted.current?.focus();
    return false;
  };
  const copy = async () => {
    if (!ready()) return;
    try {
      await navigator.clipboard.writeText(text);
      setNote('Copied. Paste it into an email to whoever asked you to look.');
    } catch {
      setByHand(true);
      setNote('Your browser wouldn’t copy it. Select the words below, and copy them.');
    }
  };
  return (
    <section class="opinion" aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`}>Is this page right?</h2>
      <div role="radiogroup" aria-labelledby={`${id}-h`}>
        <Segmented
          name={`${id}-agrees`}
          of={ANSWERS}
          value={answer}
          onChange={(a) => {
            setAnswer(a);
            setNote('');
          }}
        />
      </div>
      {answer !== '' && (
        <>
          {!agrees && medicine.regimens.length > 1 && (
            <p>
              <label class="label" for={`${id}-part`}>
                Which part?
              </label>
              <select id={`${id}-part`} class="input" value={part} onChange={(e) => setPart(e.currentTarget.value)}>
                <option value="">The whole page</option>
                {medicine.regimens.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.indication}
                  </option>
                ))}
              </select>
            </p>
          )}
          <div class="opinion__fields">
            {!agrees && (
              <p>
                <label class="label" for={`${id}-change`}>
                  What should change, and to what?
                </label>
                <textarea
                  class="input"
                  ref={wanted}
                  id={`${id}-change`}
                  rows={3}
                  maxLength={LONGEST.change}
                  value={change}
                  onInput={(e) => setChange(e.currentTarget.value)}
                />
              </p>
            )}
            <p>
              <label class="label" for={`${id}-evidence`}>
                What did you check it against?
              </label>
              <textarea
                class="input"
                id={`${id}-evidence`}
                aria-describedby={`${id}-hint`}
                rows={3}
                maxLength={LONGEST.evidence}
                value={evidence}
                onInput={(e) => setEvidence(e.currentTarget.value)}
              />
              <span id={`${id}-hint`} class="regimen__hint">
                Say what and where, such as “SmPC, section 4.2”. Please don’t paste from the BNF: its words are licensed.
              </span>
            </p>
          </div>
          <p class="opinion__send">
            <a
              class="button"
              href={opinionHref(medicine, opinion)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => {
                if (ready()) setNote('');
                else e.preventDefault();
              }}
            >
              <ExternalLink size={16} aria-hidden="true" />
              Send it on GitHub
              <span class="visually-hidden"> (opens in a new tab)</span>
            </a>
            <button type="button" class="button button--quiet" onClick={copy}>
              <Copy size={16} aria-hidden="true" />
              Copy it to email
            </button>
            <span role="status">{note}</span>
          </p>
          {byHand && <pre class="opinion__text">{text}</pre>}
          <p class="regimen__hint">
            GitHub opens with this filled in, to read over and submit. You need an account, and what you send is public, under
            your GitHub name. No account? Copy it instead. Either way, leave out anything about a real patient, or internal to
            your trust or university.
          </p>
        </>
      )}
    </section>
  );
}
