/** Reader settings. Each choice applies at once and is remembered on this device where the browser allows. */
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

export function SettingsPanel() {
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
    </form>
  );
}
