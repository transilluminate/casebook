/** Under each indication: does the reader agree with it, and if not, what should change? Nothing is sent from here. */
import { Copy, ExternalLink } from 'lucide-preact';
import { useId, useRef, useState } from 'preact/hooks';
import type { FormularyMedicine, FormularyRegimen } from '../manifest.ts';
import { LONGEST, opinionHref, opinionText } from './opinion-text.ts';

export function OpinionOf({ medicine, regimen }: { medicine: FormularyMedicine; regimen: FormularyRegimen }) {
  const [agrees, setAgrees] = useState<boolean | null>(null);
  const [change, setChange] = useState('');
  const [evidence, setEvidence] = useState('');
  const [note, setNote] = useState('');
  const [byHand, setByHand] = useState(false);
  const wanted = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  const opinion = { agrees: agrees === true, change, evidence };
  const text = opinionText(medicine, regimen, opinion);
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
    <div class="opinion">
      <h3 id={`${id}-h`}>Is this right?</h3>
      <div role="radiogroup" aria-labelledby={`${id}-h`} class="field__options">
        {[true, false].map((yes) => (
          <label key={String(yes)} class="option">
            <input
              type="radio"
              name={`${id}-agrees`}
              checked={agrees === yes}
              onChange={() => {
                setAgrees(yes);
                setNote('');
              }}
            />
            {yes ? 'Yes, I agree with it' : 'No, I’d change something'}
          </label>
        ))}
      </div>
      {agrees !== null && (
        <>
          {!agrees && (
            <p>
              <label for={`${id}-change`}>What should change, and to what?</label>
              <textarea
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
            <label for={`${id}-evidence`}>What did you check it against?</label>
            <span id={`${id}-hint`} class="regimen__hint">
              Say what and where, such as “BNF, {medicine.name}, indications and dose”. Please don’t paste its words: they’re
              licensed.
            </span>
            <textarea
              id={`${id}-evidence`}
              aria-describedby={`${id}-hint`}
              rows={2}
              maxLength={LONGEST.evidence}
              value={evidence}
              onInput={(e) => setEvidence(e.currentTarget.value)}
            />
          </p>
          <p class="opinion__send">
            <a
              class="button"
              href={opinionHref(medicine, regimen, opinion)}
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
          </p>
          <p class="opinion__note" role="status">
            {note}
          </p>
          {byHand && <pre class="opinion__text">{text}</pre>}
          <p class="regimen__hint">
            GitHub opens with this filled in, to read over and submit. You need an account, and what you send is public, under
            your GitHub name. No account? Copy it instead. Either way, leave out anything about a real patient, or internal to
            your trust or university.
          </p>
        </>
      )}
    </div>
  );
}
