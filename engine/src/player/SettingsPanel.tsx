/** Reader settings. Each choice applies at once and is remembered on this device where the browser allows. */
import { ChevronDown, Copy } from 'lucide-preact';
import { useId, useRef, useState } from 'preact/hooks';
import { updateSettings, useSettings, type Settings } from '../settings.ts';

type Choice<K extends keyof Settings> = [value: Settings[K], label: string];

function Radios<K extends 'textSize' | 'spacing' | 'theme' | 'motion'>({
  name,
  legend,
  options,
}: {
  name: K;
  legend: string;
  options: Choice<K>[];
}) {
  const settings = useSettings();
  return (
    <fieldset class="field">
      <legend>{legend}</legend>
      <div class="field__options">
        {options.map(([value, label]) => (
          <label key={String(value)} class="option">
            <input
              type="radio"
              name={name}
              value={String(value)}
              checked={settings[name] === value}
              onChange={() => updateSettings({ [name]: value } as Partial<Settings>)}
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Toggle({ name, label, hint }: { name: 'straight' | 'shortcuts'; label: string; hint?: string }) {
  const settings = useSettings();
  return (
    <div class="field">
      <label class="option">
        <input type="checkbox" checked={settings[name]} onChange={(e) => updateSettings({ [name]: e.currentTarget.checked })} />
        {label}
      </label>
      {hint && <p class="field__hint">{hint}</p>}
    </div>
  );
}

/** What the tutor's link chose, so they can check it. Not the learner's to change, so it sits quietly at the end. */
export interface LinkSettings {
  tier: string;
  role: string | undefined;
  rewind: string;
}

/** The iframe for this case as it is set up now, ready to paste into a Canvas page's HTML editor. */
export function embedCode(
  page: string,
  { caseId, tier, role, rewind }: { caseId: string; tier: string; role?: string | undefined; rewind: string },
) {
  const query = new URLSearchParams({ case: caseId, tier, ...(role ? { role } : {}), ...(rewind !== 'end' ? { rewind } : {}) });
  return [
    '<iframe',
    `  src="${page}?${query.toString()}"`,
    '  title="Casebook"',
    '  style="width:100%;height:640px;border:0"',
    '  allow="fullscreen; clipboard-write"',
    '></iframe>',
  ].join('\n');
}

/** A tab that unrolls the embed code, with a copy button. For tutors; tucked away at the end. */
function Embed({ code }: { code: string }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState('');
  const sheet = useId();
  const box = useRef<HTMLTextAreaElement>(null);
  const copy = async () => {
    box.current?.select();
    try {
      await navigator.clipboard.writeText(code);
      setCopied('Copied.');
    } catch {
      setCopied('Selected: press Ctrl+C (or ⌘C) to copy.');
    }
  };
  return (
    <div class={open ? 'slip slip--open settings__embed' : 'slip settings__embed'}>
      <button type="button" class="tab" aria-expanded={open} aria-controls={sheet} onClick={() => setOpen(!open)}>
        <span>Embed this case</span>
        <ChevronDown class="tab__chevron" size={16} aria-hidden="true" />
      </button>
      <div id={sheet} class="sheet" hidden={!open}>
        <p class="field__hint">Paste into a Canvas page with the HTML editor. It opens this case, at this level and role.</p>
        <textarea
          ref={box}
          class="settings__code"
          readOnly
          rows={8}
          value={code}
          aria-label="Embed code"
          onFocus={(e) => e.currentTarget.select()}
        />
        <p class="settings__copy">
          <button type="button" class="button button--quiet" onClick={copy}>
            <Copy size={16} aria-hidden="true" />
            Copy
          </button>
          <span role="status">{copied}</span>
        </p>
      </div>
    </div>
  );
}

export function SettingsPanel({ link, embed }: { link?: LinkSettings; embed?: string }) {
  return (
    <form class="settings" onSubmit={(e) => e.preventDefault()}>
      <Radios
        name="textSize"
        legend="Text size"
        options={[
          ['standard', 'Standard'],
          ['large', 'Large'],
          ['larger', 'Larger'],
        ]}
      />
      <Radios
        name="spacing"
        legend="Line spacing"
        options={[
          ['standard', 'Standard'],
          ['wide', 'Wide'],
        ]}
      />
      <Radios
        name="theme"
        legend="Colours"
        options={[
          ['device', 'Match my device'],
          ['light', 'Light'],
          ['dark', 'Dark'],
        ]}
      />
      <Radios
        name="motion"
        legend="Motion"
        options={[
          ['device', 'Match my device'],
          ['reduce', 'Reduce'],
        ]}
      />
      <Toggle name="straight" label="Hide jokes and flavour text" />
      <Toggle name="shortcuts" label="Single-key shortcuts" hint="1–9 choose, R undoes, M opens the map." />
      {link && (
        <p class="settings__link">
          Set by the link: level {link.tier}
          {link.role && <>, role {link.role}</>}, rewind {link.rewind}.
        </p>
      )}
      {embed && <Embed code={embed} />}
    </form>
  );
}
