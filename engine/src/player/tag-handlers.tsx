/**
 * Tag handlers: how the player renders each tag in engine/src/tags.ts.
 * The type below needs one entry per tag, so a new tag fails `pnpm typecheck` until it is handled here.
 */
import type { ComponentChild } from 'preact';
import {
  BookmarkCheck,
  BookOpen,
  ChevronDown,
  CircleCheck,
  CircleDashed,
  CircleHelp,
  Forward,
  TriangleAlert,
} from 'lucide-preact';
import { useId, useState } from 'preact/hooks';
import type { At, CaseFile } from '../manifest.ts';
import type { Settings } from '../settings.ts';
import { parseBedside, parseVisualArg, type Outcome, type TagName, type Tier } from '../tags.ts';
import { CalculatorCard } from './questions/Calculator.tsx';
import { PlanComparison } from './prescribing/PlanComparison.tsx';
import { PickList } from './questions/PickList.tsx';
import { ListSlip } from './PatientList.tsx';
import { GatherSheet, PatientDraw, ReasoningView, StandSheet, TrailView, type Draw } from './questions/Differential.tsx';
import {
  named,
  pickedLast,
  startOf,
  stillOpen,
  type Gathered,
  type Known,
  type Stand,
  type Step,
  type Stood,
} from './questions/differential.ts';
import { ImageSlip, SpotImage } from './images/Image.tsx';
import { EcgSlip } from './ecg/EcgSlip.tsx';
import { Monitor } from './ecg/Monitor.tsx';
import { BedsideCredit } from './ecg/BedsideMonitor.tsx';
import { bedsideText } from './bedside.ts';
import { PreAlertCard } from './PreAlert.tsx';
import { Playback, ScribeSlip } from './Record.tsx';
import type { Moment } from './record.ts';
import { QuizCard } from './questions/Quiz.tsx';
import type { MedicineMode, Passage } from './game.ts';
import type { MedicineRow } from './case-notes.ts';
import { PrescriptionPad } from './prescribing/PrescriptionPad.tsx';
import { MedicinesChart } from './prescribing/MedicinesChart.tsx';
import { chartRows, type Charted } from './prescribing/medicines-chart.ts';
import type { Written } from './prescribing/prescription-pad.ts';
import { ReportSlip, medicinesReport } from './Report.tsx';
import { VisualFigure } from './visuals/Visual.tsx';
import { Inline, Rich } from './Markup.tsx';

export interface RenderContext {
  file: CaseFile;
  settings: Settings;
  /** The learner's tier: an ECG is the rhythm strip up to Core, the 12-lead at Advanced. */
  tier?: Tier;
  /** ECGs and images (`ecg:<id>`, `image:<id>`) whose marks wait until the scene happening now is answered. */
  held?: ReadonlySet<string>;
  /** ECGs and images shown again once their scene was answered (`ecg:<id>`, `image:<id>`): every mark on. */
  revealed?: ReadonlySet<string>;
  /** Images spotted (`# spot:`, Done) by this passage: shown again, they open with what was to be found drawn. */
  spottedImages?: ReadonlySet<string>;
  /** How pads offer medicines: their own list, or a search of all of them (where the pad allows). */
  medicines?: MedicineMode;
  /** The drug chart as it stood at the passage being drawn. */
  chart?: () => MedicineRow[];
  /** The scribe's record, as it stood at the passage being drawn. */
  record?: () => Moment[];
  /** What was signed on this passage's prescription pad, if anything. */
  wrote?: Passage['wrote'];
  /** Signs a pad: only in the scene happening now. */
  onPrescribe?: (pad: string, values: Written) => boolean;
  /** What was signed on this passage's medicines chart, if anything. */
  charted?: Passage['charted'];
  /** Signs a medicines chart: only in the scene happening now. */
  onChart?: (pad: string, c: Charted) => boolean;
  /** ECGs the bedside monitor played before this passage: their credit has been given. */
  played?: ReadonlySet<string>;
  /** The story is over: what waited for its end can be shown. */
  ended?: boolean;
  /** What was ticked on this passage's pick list, once done. */
  picked?: Passage['picked'];
  /** The order this attempt shows the pick list's options in. */
  pickOrder?: Passage['order'];
  onPick?: (pick: string, chosen: string[]) => boolean;
  spotted?: Passage['spotted'];
  onSpot?: (image: string, taps: At[]) => boolean;
  /** The case version being played: whose answers a differential gives. */
  version?: string | undefined;
  /** What has been asked and examined, and where they have stood, up to this passage. */
  gathered?: Gathered[];
  stood?: Stood[];
  /** Where they stood before this passage, and the whole way to it, by differential. */
  standBefore?: (differential: string) => Stand;
  trail?: (differential: string) => Step[];
  /** All they know by this passage, by differential: what they can say matters most. */
  knownNow?: (differential: string) => Known[];
  onGather?: (g: Gathered) => boolean;
  onStand?: (s: Stood) => boolean;
  /** Which patient was drawn, in a case that draws one at random. */
  draw?: Draw | undefined;
  /** The answers to this passage's quiz, once submitted. */
  quizzed?: Passage['quizzed'];
  /** The order this attempt shows each quiz question's options in. */
  quizOrder?: Passage['quizOrder'];
  onQuiz?: (quiz: string, answers: number[]) => boolean;
  /** What was entered in this passage's calculator, once worked out. */
  worked?: Passage['worked'];
  onWork?: (widget: string, answer: number) => boolean;
  /** Guesses made before reports unrolled, by report id ('' if skipped), and how to record one. */
  guesses?: Record<string, string>;
  onGuess?: (report: string, guess: string) => void;
  /** The learner opened a report (by id), or the GP record (MEDICINES_SEEN). */
  onSeen?: (what: string) => void;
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

function StandHere({ id, ctx, commit = false }: { id: string; ctx: RenderContext; commit?: boolean }) {
  const d = ctx.file.differentials?.[id];
  const stood = ctx.stood?.findLast((s) => s.differential === id) ?? null;
  const known = commit ? (ctx.knownNow?.(id) ?? []) : [];
  return d ? <StandSheet id={id} d={d} commit={commit} known={known} stood={stood} onStand={ctx.onStand} /> : null;
}

/** What `onSeen` is called with when the GP record is opened: not a report id (those have no #). */
export const MEDICINES_SEEN = '#medicines';

export const HANDLERS: { [K in TagName]: Handler } = {
  speaker: {
    lineClass: 'line--speech',
    // No hidden colon: VoiceOver stops on it as an item of its own. The quotation marks already say it is speech.
    prefix: (id, { file }) => <span class="speaker">{file.speakers[id] ?? id} </span>,
  },
  obs: {}, // shown in the case notes (CaseNotes.tsx), derived by the game model
  history: {}, // shown in the case notes (CaseNotes.tsx), as obs
  labs: {}, // likewise
  widget: {
    after: (id, { file, worked, onWork }) => {
      const calc = file.calculators[id];
      if (!calc) return null;
      return (
        <CalculatorCard
          calc={calc}
          done={worked?.widget === id ? worked.answer : null}
          onWork={onWork && ((a) => onWork(id, a))}
        />
      );
    },
  },
  why: { after: (id, ctx) => <Why id={id} ctx={ctx} /> },
  pearl: { after: (id, ctx) => <PearlCard id={id} ctx={ctx} /> },
  visual: {
    after: (arg, { file }) => {
      const { id, step } = parseVisualArg(arg);
      const visual = file.visuals[id];
      return visual ? <VisualFigure visual={visual} step={step} /> : null;
    },
  },
  report: {
    after: (id, { file, guesses, onGuess, onSeen }) => {
      const report = file.reports[id];
      if (!report) return null;
      return (
        <ReportSlip
          report={report}
          patient={file.patient}
          guess={guesses?.[id]}
          onGuess={onGuess && ((g) => onGuess(id, g))}
          onOpen={() => onSeen?.(id)}
        />
      );
    },
  },
  medicines: {
    after: (_, { file, onSeen }) => (
      <ReportSlip report={medicinesReport(file)} patient={file.patient} onOpen={() => onSeen?.(MEDICINES_SEEN)} />
    ),
  },
  compare: { after: (_, { file, chart }) => (chart ? <PlanComparison file={file} chart={chart()} /> : null) },
  prescribe: {
    after: (id, { file, wrote, onPrescribe, charted, onChart, medicines, chart }) => {
      const pad = file.prescriptions[id];
      if (!pad) return null;
      if (pad.chart) {
        return (
          <MedicinesChart
            pad={pad}
            file={file}
            rows={chartRows(chart?.() ?? [])}
            signed={charted?.pad === id ? charted : null}
            onSign={onChart && ((c) => onChart(id, c))}
            search={medicines === 'search' && pad.searchable && file.formulary !== null}
          />
        );
      }
      return (
        <PrescriptionPad
          id={id}
          pad={pad}
          file={file}
          signed={wrote?.pad === id ? wrote.values : null}
          onSign={onPrescribe && ((values) => onPrescribe(id, values))}
          search={medicines === 'search' && pad.searchable && file.formulary !== null}
        />
      );
    },
  },
  image: {
    after: (id, { file, held, spottedImages, revealed }) => {
      const image = file.images[id];
      return image ? (
        <ImageSlip
          image={image}
          held={held?.has(`image:${id}`)}
          spotted={spottedImages?.has(id)}
          marksOn={revealed?.has(`image:${id}`)}
        />
      ) : null;
    },
  },
  ecg: {
    after: (id, { file, tier, held, revealed }) => {
      const ecg = file.ecgs?.[id];
      return ecg ? (
        <EcgSlip
          ecg={ecg}
          tier={file.twelveLead ? 'advanced' : (tier ?? 'core')}
          held={held?.has(`ecg:${id}`)}
          marksOn={revealed?.has(`ecg:${id}`)}
        />
      ) : null;
    },
  },
  monitor: {
    after: (id, { file }) => {
      const ecg = file.ecgs?.[id];
      return ecg ? <Monitor ecg={ecg} /> : null;
    },
  },
  // The monitor itself is beside the story (BedsideMonitor.tsx). Here, what it now shows, in words: for anyone who can't
  // see it, where they are reading.
  bedside: {
    after: (arg, { file, played }) => {
      const state = parseBedside(arg);
      if (typeof state === 'string') return null;
      const ecg = state.ecg ? file.ecgs?.[state.ecg] : undefined;
      return (
        <>
          <p class="visually-hidden">The monitor shows {bedsideText(state, ecg)}.</p>
          {ecg && !played?.has(state.ecg!) && <BedsideCredit ecg={ecg} />}
        </>
      );
    },
  },
  scribe: { after: (_, { record }) => record && <ScribeSlip record={record()} /> },
  playback: { after: (_, { record }) => record && <Playback record={record()} /> },
  prealert: { after: (_, { file }) => (file.prealert ? <PreAlertCard call={file.prealert} /> : null) },
  spot: {
    after: (id, { file, spotted, onSpot }) => {
      const image = file.images[id];
      if (!image?.spot) return null;
      return (
        <SpotImage
          image={image}
          done={spotted?.image === id ? spotted.taps : null}
          onDone={onSpot && ((taps) => onSpot(id, taps))}
        />
      );
    },
  },
  list: {
    after: (id, { file }) => {
      const list = file.lists[id];
      return list ? <ListSlip list={list} /> : null;
    },
  },
  pick: {
    after: (id, { file, picked, pickOrder, onPick, ended }) => {
      const pick = file.picks[id];
      if (!pick) return null;
      return (
        <PickList
          // A new attempt, in a new order, starts with nothing ticked.
          key={pickOrder?.join(',')}
          pick={pick}
          order={pickOrder}
          done={picked?.pick === id ? picked.chosen : null}
          marked={!pick.prepare || Boolean(ended)}
          onDone={onPick && ((c) => onPick(id, c))}
        />
      );
    },
  },
  patients: {
    // Before its line: which patient this is comes first, then their story.
    before: (_, { draw }) => (draw ? <PatientDraw {...draw} /> : null),
  },
  gather: {
    after: (id, { file, version, gathered, standBefore, onGather }) => {
      const d = file.differentials?.[id];
      if (!d) return null;
      const done = gathered?.findLast((g) => g.differential === id) ?? null;
      const before = standBefore?.(id) ?? startOf(d);
      return <GatherSheet id={id} d={d} version={version} before={before} done={done} onDone={onGather} />;
    },
  },
  stand: { after: (id, ctx) => <StandHere id={id} ctx={ctx} /> },
  commit: { after: (id, ctx) => <StandHere id={id} ctx={ctx} commit /> },
  trail: {
    after: (id, { file, trail }) => {
      const d = file.differentials?.[id];
      return d && trail ? <TrailView d={d} steps={trail(id)} /> : null;
    },
  },
  reasoning: {
    after: (id, { file, version, gathered, stood }) => {
      const d = file.differentials?.[id];
      const asked = gathered?.findLast((g) => g.differential === id)?.asked;
      const order = stood ? named(stood.filter((s) => s.differential === id)) : [];
      return d && asked && order.length ? (
        <ReasoningView
          d={d}
          version={version}
          asked={asked}
          order={order}
          open={stillOpen(stood!.filter((s) => s.differential === id))}
          picks={pickedLast(stood!.filter((s) => s.differential === id))}
          cite={(r) => <RefChip id={r} file={file} />}
        />
      ) : null;
    },
  },
  quiz: {
    after: (id, { file, quizzed, quizOrder, onQuiz }) => {
      const quiz = file.quizzes[id];
      if (!quiz) return null;
      return (
        <QuizCard
          // A new attempt, in a new order, starts with nothing answered.
          key={quizOrder?.map((o) => o.join(',')).join(';')}
          quiz={quiz}
          order={quizOrder}
          done={quizzed?.quiz === id ? quizzed.answers : null}
          onDone={onQuiz && ((a) => onQuiz(id, a))}
          cite={(r) => <RefChip key={r} id={r} file={file} />}
        />
      );
    },
  },
  test: {}, // on a choice: # trail: reads it
  rx: {}, // never shown: the prescription pad chooses it
  found: {},
  start: {}, // these four change the medicines list in the case notes (CaseNotes.tsx), derived by the game model
  stop: {},
  hold: {},
  change: {},
  scope: {
    chosen: () => (
      <>
        <Forward class="chosen-icon" size={14} aria-hidden="true" />
        <span class="visually-hidden"> (Referral)</span>
      </>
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
        <span class="visually-hidden">Ending: </span>
        <span>{OUTCOME_LABEL[arg as Outcome]}</span>
      </h2>
    ),
  },
  ref: { after: (id, { file }) => <RefChip id={id} file={file} /> },
  tier: {}, // applied by the game model: lines above the learner's tier never reach the view
  stage: {}, // shown in the stage strip at the top of the player
  quip: { lineClass: 'line--quip', hides: ({ settings }) => settings.straight },
};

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
    <div class="why">
      <button type="button" class="tab why__toggle" aria-expanded={open} aria-controls={panel} onClick={() => setOpen(!open)}>
        <CircleHelp size={16} aria-hidden="true" />
        {aside.title}
        <ChevronDown class="tab__chevron" size={16} aria-hidden="true" />
      </button>
      <div id={panel} class="sheet why__panel" hidden={!open}>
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
    <div class="sheet pearl">
      <p class="pearl__title">
        <BookmarkCheck size={18} aria-hidden="true" />
        <span class="visually-hidden">Pearl: </span>
        {pearl.title}
      </p>
      <div class="pearl__fact">
        <Rich text={pearl.fact} />
      </div>
      {pearl.flavour && !ctx.settings.straight && (
        <p class="pearl__flavour">
          <Inline text={pearl.flavour} />
        </p>
      )}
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
