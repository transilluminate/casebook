/** Reader settings. Each choice applies at once and is remembered on this device where the browser allows. */
import { defaultMedicines, type MedicineMode } from './game.ts';
import type { Tier } from '../tags.ts';
import { CalendarPlus, ChevronDown, Copy, RotateCcw } from 'lucide-preact';
import { isoDate, later, longDate, saveCalendar } from '../calendar.ts';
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
  /** The version's label, if the case has versions. */
  version: string | undefined;
  rewind: string;
  /** How pads offer medicines, if any pad here can be searched. */
  medicines?: string | undefined;
}

/** What the embed code is built from: this case as it is set up now. */
export interface EmbedSetup {
  page: string;
  caseId: string;
  /** The case's own address (…/4271/), where it plays alone; null if it has none (the examples). */
  own: string | null;
  tier: Tier;
  /** The case's own level: the code names one only if the link set another, or it would hold for every case after it. */
  ownTier: Tier;
  version?: string | undefined;
  rewind: string;
  medicines: MedicineMode;
  /** Some pad in the case can be searched: the tutor can choose list or search for the code. */
  search: boolean;
  /** The case's versions, default first; the tutor can pick one for the code. */
  versions: { id: string; label: string }[];
  /** They are patients, drawn at random unless the code names one: no version is then the default. */
  random?: boolean;
  /** The pathway the case was opened in, if the learner can move between its cases: the code can offer them all. */
  pathway?: { title: string; count: number } | null;
  /** This case alone, even in a pathway of several. */
  alone?: boolean;
}

/** The iframe for a case, ready to paste into a Canvas page's HTML editor. The default version needs no parameter. */
export function embedCode({
  page,
  caseId,
  own,
  tier,
  ownTier,
  version,
  rewind,
  medicines,
  search,
  versions,
  random,
  alone,
}: EmbedSetup) {
  // Alone, a case is embedded by its number: that works whatever becomes of the pathway.
  const byNumber = own !== null && (alone || page === own);
  const query = new URLSearchParams({
    ...(byNumber ? {} : { case: caseId }),
    ...(tier !== ownTier ? { tier } : {}),
    ...(version && (random || version !== versions[0]?.id) ? { version } : {}),
    ...(rewind !== 'end' ? { rewind } : {}),
    // The tier sets it unless the tutor chose otherwise.
    ...(search && medicines !== defaultMedicines(tier) ? { medicines } : {}),
  });
  const params = query.size ? `?${query.toString()}` : '';
  return [
    '<iframe',
    `  src="${byNumber ? own : page}${params}"`,
    '  title="Casebook"',
    '  style="width:100%;height:640px;border:0"',
    '  allow="fullscreen; clipboard-write"',
    '></iframe>',
  ].join('\n');
}

/** A tab that unrolls the embed code, with a copy button. For tutors; tucked away at the end. */
function Embed({ setup }: { setup: EmbedSetup }) {
  const [open, setOpen] = useState(false);
  const [version, setVersion] = useState(setup.version ?? (setup.random ? undefined : setup.versions[0]?.id));
  const [medicines, setMedicines] = useState(setup.medicines);
  const [alone, setAlone] = useState(setup.alone ?? false);
  const code = embedCode({ ...setup, version, medicines, alone });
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
    <div class={open ? 'slip slip--open settings__tool' : 'slip settings__tool'}>
      <button type="button" class="tab" aria-expanded={open} aria-controls={sheet} onClick={() => setOpen(!open)}>
        <span>Embed this case</span>
        <ChevronDown class="tab__chevron" size={16} aria-hidden="true" />
      </button>
      <div id={sheet} class="sheet" hidden={!open}>
        <p class="field__hint">Paste into a Canvas page with the HTML editor. It opens this case, at this level.</p>
        {setup.pathway && setup.own && (
          <fieldset class="field">
            <legend>Cases learners can reach</legend>
            <div class="field__options">
              <label class="option">
                <input type="radio" name="embed-scope" checked={!alone} onChange={() => setAlone(false)} />
                All {setup.pathway.count} in {setup.pathway.title}, starting here
              </label>
              <label class="option">
                <input type="radio" name="embed-scope" checked={alone} onChange={() => setAlone(true)} />
                This case only
              </label>
            </div>
          </fieldset>
        )}
        {setup.versions.length > 0 && (
          <fieldset class="field">
            <legend>{setup.random ? 'Patient' : 'Version'}</legend>
            <div class="field__options">
              {setup.random && (
                <label class="option">
                  <input type="radio" name="embed-version" checked={!version} onChange={() => setVersion(undefined)} />
                  Drawn at random, a new one each time
                </label>
              )}
              {setup.versions.map((v) => (
                <label key={v.id} class="option">
                  <input type="radio" name="embed-version" checked={version === v.id} onChange={() => setVersion(v.id)} />
                  {v.label}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {setup.search && (
          <fieldset class="field">
            <legend>Medicines on the prescription pad</legend>
            <div class="field__options">
              {(
                [
                  ['list', 'From the pad’s list'],
                  ['search', 'Searched from all medicines (harder)'],
                ] as const
              ).map(([mode, label]) => (
                <label key={mode} class="option">
                  <input type="radio" name="embed-medicines" checked={medicines === mode} onChange={() => setMedicines(mode)} />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>
        )}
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

/** A case's clinical review date: after it, the case is withheld from learners until it is re-reviewed. */
export interface ReviewDate {
  id: string;
  title: string;
  /** YYYY-MM-DD. */
  due: string;
  url: string;
}

/** Start a review this long before it lapses: as long as `pnpm check` warns ahead (REVIEW_WARNING_DAYS). */
const REVIEW_LEAD_DAYS = 30;

/** Reminders to start each review a month before it lapses, as a calendar file. For whoever looks after the cases. */
function ReviewReminder({ caseId, pathway, dates }: { caseId: string; pathway: string | null; dates: ReviewDate[] }) {
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);
  const [status, setStatus] = useState('');
  const sheet = useId();
  const own = dates.find((d) => d.id === caseId);
  const others = dates.length - (own ? 1 : 0);
  const chosen = all || !own ? dates : [own];
  const save = () => {
    const today = isoDate(new Date());
    // A month ahead of each, or today if that has gone.
    const start = (due: string) => [later(due, { days: -REVIEW_LEAD_DAYS }), today].sort()[1]!;
    saveCalendar(
      chosen.length === 1 ? `casebook-review-${chosen[0]!.id}` : 'casebook-reviews',
      chosen.map((d) => ({
        date: start(d.due),
        title: `Start the clinical review of ${d.title} (Casebook)`,
        description: `Its review lapses on ${longDate(d.due)}. After that, Casebook withholds it from learners until it is re-reviewed: check it against current guidance, then update reviewer and reviewed_on in its case.yaml.`,
        url: d.url,
        uid: `review-${d.id}-${d.due}`,
      })),
    );
    setStatus(
      `Saved. Open the file to add ${chosen.length === 1 ? 'the reminder' : `${chosen.length} reminders`} to your calendar.`,
    );
  };
  return (
    <div class={open ? 'slip slip--open settings__tool' : 'slip settings__tool'}>
      <button type="button" class="tab" aria-expanded={open} aria-controls={sheet} onClick={() => setOpen(!open)}>
        <span>Review reminder</span>
        <ChevronDown class="tab__chevron" size={16} aria-hidden="true" />
      </button>
      <div id={sheet} class="sheet" hidden={!open}>
        <p class="field__hint">
          {own
            ? `This case’s clinical review lapses on ${longDate(own.due)}. After that it is withheld from learners until it is re-reviewed.`
            : `This case has no clinical review date yet. ${others === 1 ? '1 other case' : `${others} other cases`} in ${pathway ?? 'this pathway'} ${others === 1 ? 'has' : 'have'} one.`}
        </p>
        {own && others > 0 && pathway && (
          <fieldset class="field">
            <legend>Remind me about</legend>
            <div class="field__options">
              <label class="option">
                <input type="radio" name="review-scope" checked={!all} onChange={() => setAll(false)} />
                This case
              </label>
              <label class="option">
                <input type="radio" name="review-scope" checked={all} onChange={() => setAll(true)} />
                All {dates.length} reviewed cases in {pathway}
              </label>
            </div>
          </fieldset>
        )}
        <p class="settings__copy">
          <button type="button" class="button button--quiet" onClick={save}>
            <CalendarPlus size={16} aria-hidden="true" />
            Add to my calendar
          </button>
        </p>
        <p class="field__hint">A month before each review lapses. It saves a calendar file; nothing is sent anywhere.</p>
        <p class="settings__status" role="status">
          {status}
        </p>
      </div>
    </div>
  );
}

export function SettingsPanel({
  onRestart,
  link,
  embed,
  reviews,
}: {
  /** Back to the first scene. None while the learner is still in it. */
  onRestart?: (() => void) | undefined;
  link?: LinkSettings;
  embed?: EmbedSetup;
  reviews?: { caseId: string; pathway: string | null; dates: ReviewDate[] };
}) {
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
      {onRestart && (
        <div class="field">
          <p class="settings__restart">
            <button type="button" class="button button--quiet" onClick={onRestart}>
              <RotateCcw size={16} aria-hidden="true" />
              Start again
            </button>
          </p>
          <p class="field__hint">Takes you back to the first scene, with nothing chosen.</p>
        </div>
      )}
      {link && (
        <p class="settings__link">
          Set by the link: level {link.tier}
          {link.version && <>, version {link.version}</>}
          {link.medicines && <>, medicines {link.medicines}</>}, rewind {link.rewind}.
        </p>
      )}
      {(embed || (reviews?.dates.length ?? 0) > 0) && (
        <section class="settings__tools" aria-labelledby="settings-tools">
          <h3 id="settings-tools" class="settings__tools-heading">
            For tutors and authors
          </h3>
          {embed?.own && (
            <p class="field__hint">
              This is case {embed.caseId}. Its own address, for this case alone: <a href={embed.own}>{embed.own}</a>
            </p>
          )}
          {embed && <Embed setup={embed} />}
          {reviews && reviews.dates.length > 0 && <ReviewReminder {...reviews} />}
        </section>
      )}
    </form>
  );
}
