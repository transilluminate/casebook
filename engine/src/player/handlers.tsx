/**
 * Tag handlers: how the player renders each tag in engine/src/tags.ts.
 * The type below needs one entry per tag, so a new tag fails `pnpm typecheck` until it is handled here.
 */
import type { ComponentChild } from 'preact';
import {
  Activity,
  BookmarkCheck,
  BookOpen,
  CircleCheck,
  CircleDashed,
  CircleHelp,
  FlaskConical,
  Forward,
  TriangleAlert,
} from 'lucide-preact';
import { useId, useState } from 'preact/hooks';
import type { CaseFile } from '../manifest.ts';
import type { Settings } from '../settings.ts';
import { parsePairs, type Outcome, type TagName } from '../tags.ts';

export interface RenderContext {
  file: CaseFile;
  settings: Settings;
  /** Bring a side-rail section into view: opens the drawer on narrow screens. */
  showRail: (section: 'obs' | 'labs' | 'pearls') => void;
}

export interface Handler {
  /** Rendered before the line, e.g. an interstitial or a heading. */
  before?: (arg: string, ctx: RenderContext) => ComponentChild;
  /** Rendered inside the line, before its text. */
  prefix?: (arg: string, ctx: RenderContext) => ComponentChild;
  /** Rendered after the line, e.g. a citation chip or a "Why?" button. */
  after?: (arg: string, ctx: RenderContext) => ComponentChild;
  /** Hide the whole line? */
  hides?: (ctx: RenderContext) => boolean;
  /** Class for the line's paragraph. */
  lineClass?: string;
  /** Rendered beside a choice the learner has made. Never before: that would cue the answer. */
  chosen?: (arg: string) => ComponentChild;
}

export const OUTCOME_LABEL: Record<Outcome, string> = {
  good: 'Good outcome',
  partial: 'Partial outcome',
  harm: 'Harm',
  referred: 'Referred',
};

const OUTCOME_ICON: Record<Outcome, ComponentChild> = {
  good: <CircleCheck size={18} aria-hidden="true" />,
  partial: <CircleDashed size={18} aria-hidden="true" />,
  harm: <TriangleAlert size={18} aria-hidden="true" />,
  referred: <Forward size={18} aria-hidden="true" />,
};

export const HANDLERS: { [K in TagName]: Handler } = {
  speaker: {
    lineClass: 'line--speech',
    prefix: (id, { file }) => (
      <span class="speaker">
        {file.speakers[id] ?? id}
        <span class="visually-hidden">: </span>
      </span>
    ),
  },
  obs: { after: (arg, ctx) => <Updated what="Observations" section="obs" arg={arg} ctx={ctx} /> },
  labs: { after: (arg, ctx) => <Updated what="Results" section="labs" arg={arg} ctx={ctx} /> },
  chart: { before: (id) => <p class="pending">The drug chart “{id}” will appear here once widgets are built.</p> },
  widget: { before: (id) => <p class="pending">The “{id}” widget will appear here once widgets are built.</p> },
  why: { after: (id, ctx) => <Why id={id} ctx={ctx} /> },
  pearl: { after: (id, ctx) => <PearlCard id={id} ctx={ctx} /> },
  scope: {
    chosen: () => (
      <span class="tag">
        <span class="visually-hidden"> (</span>Referral<span class="visually-hidden">)</span>
      </span>
    ),
  },
  timeskip: {
    before: (text) => (
      <p class="timeskip">
        <span>{text.charAt(0).toUpperCase() + text.slice(1)}</span>
      </p>
    ),
  },
  outcome: {
    before: (arg) => (
      <h2 class={`outcome outcome--${arg}`}>
        {OUTCOME_ICON[arg as Outcome]}
        <span class="outcome__kind">
          Ending<span class="visually-hidden">:</span>
        </span>
        <span>{OUTCOME_LABEL[arg as Outcome]}</span>
      </h2>
    ),
  },
  ref: { after: (id, { file }) => <RefChip id={id} file={file} /> },
  tier: {}, // applied by the game model: lines above the learner's tier never reach the view
  stage: { before: (name) => <h2 class="stage-heading">{name}</h2> },
  quip: { lineClass: 'line--quip', hides: ({ settings }) => settings.straight },
};

function Updated({ what, section, arg, ctx }: { what: string; section: 'obs' | 'labs'; arg: string; ctx: RenderContext }) {
  const names = parsePairs(arg).map((p) => p.name);
  const Icon = section === 'obs' ? Activity : FlaskConical;
  return (
    <p class="note">
      <Icon size={16} aria-hidden="true" />
      <span>
        {what} updated: {names.join(', ')}.
      </span>
      <button type="button" class="link-button" aria-label={`Show ${what.toLowerCase()}`} onClick={() => ctx.showRail(section)}>
        Show
      </button>
    </p>
  );
}

export function RefChip({ id, file }: { id: string; file: CaseFile }) {
  const ref = file.refs[id];
  if (!ref) return null;
  return (
    <a class="ref-chip" href={ref.url} target="_blank" rel="noopener noreferrer">
      <BookOpen size={14} aria-hidden="true" />
      <span>{ref.title}</span>
      <span class="visually-hidden"> (opens in a new tab)</span>
    </a>
  );
}

function Why({ id, ctx }: { id: string; ctx: RenderContext }) {
  const [open, setOpen] = useState(false);
  const panel = useId();
  const aside = ctx.file.asides[id];
  if (!aside) return null;
  return (
    <div class={open ? 'why why--open' : 'why'}>
      <button type="button" class="why__toggle" aria-expanded={open} aria-controls={panel} onClick={() => setOpen(!open)}>
        <CircleHelp size={16} aria-hidden="true" />
        {aside.title}
      </button>
      <div id={panel} class="why__panel" hidden={!open}>
        <div class="prose" dangerouslySetInnerHTML={{ __html: aside.html }} />
        {aside.refs.length > 0 && (
          <p class="chips">
            {aside.refs.map((r) => (
              <RefChip key={r} id={r} file={ctx.file} />
            ))}
          </p>
        )}
      </div>
    </div>
  );
}

function PearlCard({ id, ctx }: { id: string; ctx: RenderContext }) {
  const pearl = ctx.file.pearls[id];
  if (!pearl) return null;
  return (
    <div class="pearl">
      <p class="pearl__label">
        <BookmarkCheck size={16} aria-hidden="true" />
        Pearl collected
      </p>
      <p class="pearl__title">{pearl.title}</p>
      <p class="pearl__fact">{pearl.fact}</p>
      {pearl.flavour && !ctx.settings.straight && <p class="pearl__flavour">{pearl.flavour}</p>}
      {pearl.refs.length > 0 && (
        <p class="chips">
          {pearl.refs.map((r) => (
            <RefChip key={r} id={r} file={ctx.file} />
          ))}
        </p>
      )}
    </div>
  );
}
