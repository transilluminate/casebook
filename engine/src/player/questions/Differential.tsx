/**
 * The differential, in the order a clinician works: which patient walked in (`# patients:`), what it could be and
 * whether they're certain (`# stand:`, `# commit:`), what to ask and examine (`# gather:`), then how they got there (`# trail:`)
 * and what there was to find, asked or not (`# reasoning:`). Nothing on them moves or grows as they are worked: what an
 * answer needs has its space from the start. Nothing is marked: the evidence says how hard each answer pushes, and the story
 * says what it was.
 */
import { Brain, Check, ChevronDown, Compass, Flag, FlaskConical, Minus, Search, Shuffle, Stethoscope } from 'lucide-preact';
import type { ComponentChild, ComponentChildren, RefObject } from 'preact';
import { useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { LOOK_HOW, LOOK_LABEL, type Differential } from '../../manifest.ts';
import {
  PICKS,
  PUSH_AT,
  PUSH_WORD,
  addUp,
  answersOf,
  changeMind,
  dangerous,
  evidence,
  figure,
  inSentence,
  known,
  noFigure,
  reach,
  sayName,
  startOf,
  toWeigh,
  type AddedUp,
  type Evidence,
  type Gathered,
  type Known,
  type Mark,
  type Stand,
  type Step,
  type Stood,
  type Worth,
} from './differential.ts';
import { Inline } from '../Markup.tsx';
import { Select } from '../Select.tsx';
import { holdScrollPosition } from '../hold-scroll-position.ts';

/** A case that draws its patient at random. */
export interface Draw {
  /** Present only while drawing again loses nothing: in the first scene. */
  onDraw?: (() => void) | undefined;
}

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const inWords = (n: number) => WORDS[n] ?? String(n);

/**
 * That the patient was drawn at random, and never which: a number, a place in a row or who has been met before would
 * soon give the diagnosis away.
 */
export function PatientDraw({ onDraw }: Draw) {
  const [again, setAgain] = useState(0);
  return (
    <div class="draw" role="group" aria-label="Your patient">
      <p role="status">
        <strong>{again ? 'A new patient, at random.' : 'Your patient is picked at random.'}</strong> The story starts the same way
        every time. What’s behind it doesn’t.
      </p>
      {onDraw && (
        <button
          type="button"
          class="button button--quiet"
          onClick={() => {
            onDraw();
            setAgain(again + 1);
          }}
        >
          {/* A new icon each time, so it flips again: the only sign that something changed. */}
          <Shuffle key={again} class={again ? 'draw__icon draw__icon--flip' : 'draw__icon'} size={16} aria-hidden="true" />
          Randomise
        </button>
      )}
    </div>
  );
}

/** Keeps the sheet where it is on screen when it is done, and moves focus to the summary that takes the button's place. */
function useSettled(done: unknown) {
  const slip = useRef<HTMLDivElement>(null);
  const summary = useRef<HTMLParagraphElement>(null);
  const restore = useRef<(() => void) | null>(null);
  useLayoutEffect(() => {
    if (done && restore.current) {
      restore.current();
      summary.current?.focus({ preventScroll: true });
    }
    restore.current = null;
  }, [done]);
  return { slip, summary, hold: () => (restore.current = holdScrollPosition(slip.current)) };
}

/** A tab and the sheet joined to it, like every insert. */
function Slip({
  title,
  icon,
  slip,
  children,
}: {
  title: string;
  icon: ComponentChild;
  slip: RefObject<HTMLDivElement | null>;
  children: (sheet: string, open: boolean) => ComponentChildren;
}) {
  const [open, setOpen] = useState(true);
  const sheet = useId();
  return (
    <div class={open ? 'slip slip--open' : 'slip'} ref={slip}>
      <button type="button" class="tab" aria-expanded={open} aria-controls={sheet} onClick={() => setOpen(!open)}>
        {icon}
        <span>{title}</span>
        <ChevronDown class="tab__chevron" size={16} aria-hidden="true" />
      </button>
      {children(sheet, open)}
    </div>
  );
}

interface SheetProps {
  id: string;
  d: Differential;
  /** Whose answers these are. */
  version: string | undefined;
}

export function GatherSheet({
  id,
  d,
  version,
  before,
  done,
  onDone,
}: SheetProps & {
  /** Where they stood before they asked anything. */
  before: Stand;
  done: Gathered | null;
  onDone?: ((g: Gathered) => boolean) | undefined;
}) {
  const answers = answersOf(d, version).filter((f) => !f.given);
  const [asked, setAsked] = useState<string[]>(done?.asked ?? []);
  const [minds, setMinds] = useState(done?.minds ?? []);
  const [mind, setMind] = useState<Stand>(done?.minds?.at(-1) ?? before);
  const [latest, setLatest] = useState<string | null>(null);
  const think = (now: Stand) => {
    setMind(now);
    setMinds(changeMind(minds, before, now, asked.length));
  };
  const { slip, summary, hold } = useSettled(done);
  const live = Boolean(onDone) && !done;
  const left = d.looks - asked.length;
  const heard = answers.find((f) => f.id === latest);
  const ask = (question: string) => {
    if (!live || left <= 0 || asked.includes(question)) return;
    setLatest(question);
    setAsked([...asked, question]);
  };
  // Every answer anyone gives to it, unseen, so a row is as tall for this patient as for any other, asked or not.
  const anyone = (question: string) => [...new Set(Object.values(d.patients).flatMap((p) => p[question]?.result ?? []))];
  const finish = (e: Event) => {
    e.preventDefault();
    hold();
    onDone?.({ differential: id, asked, minds });
  };
  return (
    <Slip title="History and examination" icon={<Stethoscope size={16} aria-hidden="true" />} slip={slip}>
      {(sheet, open) => (
        <form
          id={sheet}
          class={live ? 'sheet gather gather--live' : 'sheet gather'}
          hidden={!open}
          onSubmit={finish}
          aria-label="History and examination"
        >
          {/* Said aloud as it is found: on screen, it appears beside its question. */}
          <p class="visually-hidden" role="status">
            {heard ? `${asSaid(heard.ask)} ${heard.result}` : ''}
          </p>
          {LOOK_HOW.map((how) => {
            const mine = answers.filter((f) => f.how === how);
            if (!mine.length) return null;
            return (
              <div key={how} role="group" aria-labelledby={`${sheet}-${how}`}>
                <p id={`${sheet}-${how}`} class="gather__how">
                  {LOOK_LABEL[how]}
                </p>
                <div class="gather__rows">
                  {mine.map((f) => {
                    const got = asked.includes(f.id);
                    return (
                      <div key={f.id} class={got ? 'gather__row gather__row--got' : 'gather__row'}>
                        <button
                          type="button"
                          class="gather__ask"
                          // Kept in reach once asked, so the keyboard's place on the list isn't lost.
                          aria-disabled={got || undefined}
                          disabled={!got && (!live || left <= 0)}
                          onClick={() => ask(f.id)}
                        >
                          {got ? <Check size={16} aria-hidden="true" /> : <Search size={16} aria-hidden="true" />}
                          <span>{f.ask}</span>
                        </button>
                        <div class="gather__answer">
                          {anyone(f.id).map((text) => (
                            <span key={text} class="gather__room" aria-hidden="true">
                              {text}
                            </span>
                          ))}
                          {got && (
                            <span class="gather__said">
                              <Inline text={f.result} />
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
          {/* Held in view as they work down: how many are left, what they think, and the way on. */}
          <div class="gather__bar">
            <p class="gather__left">
              <strong aria-live="polite">{done ? `You chose ${asked.length}.` : `${left} of ${d.looks} left.`}</strong>{' '}
              <span>{done ? 'What you thought by then:' : 'Say when you have an idea.'}</span>
            </p>
            <Select
              aria-label="Most likely, for now"
              value={mind.top}
              disabled={!live}
              // Certain of the last one, not of this one.
              onChange={(e) => think({ top: e.currentTarget.value, certain: false })}
            >
              <Diagnoses d={d} />
            </Select>
            <Certain d={d} now={mind} live={live} onChange={(certain) => think({ ...mind, certain })} />
            {done ? (
              <p class="gather__done" tabindex={-1} ref={summary}>
                It’s all in the case notes.
              </p>
            ) : onDone ? (
              <button type="submit" class="button button--quiet">
                That’s enough to go on
              </button>
            ) : null}
          </div>
        </form>
      )}
    </Slip>
  );
}

/** What was asked, before what was found: a question stands as it is, anything else takes a colon. */
const asSaid = (ask: string) => (ask.endsWith('?') ? ask : `${ask}:`);

const nameOf = (d: Differential, id: string | null) => d.diagnoses.find((x) => x.id === id)?.name ?? '';

/** On the way they went: they had made up their mind. */
const CertainTag = () => (
  <span class="knew knew--yes">
    <Check size={14} aria-hidden="true" />
    certain
  </span>
);

const Diagnoses = ({ d }: { d: Differential }) => (
  <>
    {d.diagnoses.map((x) => (
      <option key={x.id} value={x.id}>
        {sayName(d, x.id)}
      </option>
    ))}
  </>
);

const MARKS: readonly [Mark, string][] = [
  ['unlikely', 'Unlikely enough'],
  ['open', 'Possibly'],
];

/** Beside what they think it is: ticked at the moment they made up their mind. Never asked for. */
function Certain({ d, now, live, onChange }: { d: Differential; now: Stand; live: boolean; onChange: (yes: boolean) => void }) {
  const off = now.top === d.unsure;
  return (
    <label class={off || !live ? 'certain certain--off' : 'certain'}>
      <input type="checkbox" checked={now.certain} disabled={off || !live} onChange={(e) => onChange(e.currentTarget.checked)} />
      I’m certain
    </label>
  );
}

/**
 * Where they stand: what it most likely is, whether they are certain and, when they commit, whether each one they can't
 * miss is unlikely enough to leave. It opens on what they last said, so only a change of mind needs a press. Being
 * certain and calling something else possible is allowed: the story can ask about it, rather than a box unticking itself.
 * What matters most is the one thing they have to say, once: without it, the right plan could rest on nothing.
 */
export function StandSheet({
  id,
  d,
  commit,
  known,
  stood,
  onStand,
}: {
  id: string;
  d: Differential;
  commit: boolean;
  /** What they can say matters most: only when they commit, and none if they know nothing yet. */
  known: Known[];
  stood: Stood | null;
  onStand?: ((s: Stood) => boolean) | undefined;
}) {
  const slip = useRef<HTMLDivElement>(null);
  const name = useId();
  const now = stood ?? { differential: id, ...startOf(d), marks: null };
  const say = (part: Partial<Stood>) => onStand?.({ ...now, ...part });
  return (
    <Slip title={d.title} icon={<Compass size={16} aria-hidden="true" />} slip={slip}>
      {(sheet, open) => (
        <div id={sheet} class="sheet stand" hidden={!open} role="group" aria-label={d.title}>
          {commit && (
            <div class="stand__part">
              <p class="stand__ask">Could it be one of the {inWords(dangerous(d).length)} you can’t miss?</p>
              <div class="marks">
                {dangerous(d).map((x) => (
                  // Not a fieldset: Safari won't lay a legend out in a row.
                  <div key={x.id} class="marks__row" role="radiogroup" aria-labelledby={`${name}-${x.id}`}>
                    <span id={`${name}-${x.id}`} class="marks__name">
                      {x.name}
                    </span>
                    <div class="marks__pair">
                      {MARKS.map(([mark, word]) => {
                        const chosen = now.marks?.[x.id] === mark;
                        // What they think it is can't be unlikely enough too.
                        const off = x.id === now.top && mark === 'unlikely';
                        return (
                          <label
                            key={mark}
                            class={`rx__option${chosen ? ' rx__option--chosen' : ''}${off ? ' rx__option--off' : ''}`}
                          >
                            <input
                              type="radio"
                              name={`${name}-${x.id}`}
                              checked={chosen}
                              disabled={off || !onStand}
                              onChange={() => say({ marks: { ...now.marks, [x.id]: mark } })}
                            />
                            <span data-text={word}>{word}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
          <div class="stand__part">
            <label class="stand__ask" for={`${name}-top`}>
              {commit ? 'It’s most likely' : 'Most likely, for now'}
            </label>
            <div class="stand__top">
              <Select
                id={`${name}-top`}
                value={now.top}
                disabled={!onStand}
                // Certain of the last one, not of this one.
                onChange={(e) => say({ top: e.currentTarget.value, certain: false })}
              >
                <Diagnoses d={d} />
              </Select>
              <Certain d={d} now={now} live={Boolean(onStand)} onChange={(certain) => say({ certain })} />
            </div>
          </div>
          {known.length > 0 && (
            <div class="stand__part" role="group" aria-labelledby={`${name}-most`}>
              <p id={`${name}-most`} class="stand__ask">
                What matters most? <span class="stand__how">Pick one to {inWords(PICKS)}, then go on.</span>
              </p>
              <div class="most">
                {known.map((x) => {
                  const picks = now.picks ?? [];
                  const mine = picks.includes(x.id);
                  const full = !mine && picks.length >= PICKS;
                  return (
                    <label
                      key={x.id}
                      class={`most__chip${mine ? ' most__chip--on' : ''}${full || !onStand ? ' most__chip--off' : ''}`}
                    >
                      <input
                        type="checkbox"
                        checked={mine}
                        disabled={full || !onStand}
                        onChange={() => say({ picks: mine ? picks.filter((p) => p !== x.id) : [...picks, x.id] })}
                      />
                      {x.name}
                    </label>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </Slip>
  );
}

const KIND_ICON = { gut: Brain, question: Search, test: FlaskConical, commit: Flag } as const;
const MOVED = {
  first: 'Your first idea',
  mind: 'Changed your mind',
  certain: 'Made up your mind',
  less: 'No longer certain',
} as const;
/** What else they called possible, besides what they thought it was. */
const alsoPossible = (d: Differential, open: string[], top: string) => {
  const others = dangerous(d).filter((x) => x.id !== top);
  const still = others.filter((x) => open.includes(x.id));
  if (!still.length)
    return `The ${others.length < dangerous(d).length ? 'other ' : ''}${inWords(others.length)} you can’t miss: unlikely enough`;
  return `Also possible: ${still.map((x) => inSentence(x.name)).join('; ')}`;
};

/** The way they got there, with where their mind changed. No count and no score: fewer questions isn't better. */
export function TrailView({ d, steps }: { d: Differential; steps: Step[] }) {
  return (
    <section class="sheet trail" aria-label="How you got there">
      <h3 class="trail__title">Your way</h3>
      <ol class="trail__steps">
        {steps.map((s, i) => {
          const Icon = KIND_ICON[s.kind];
          const says = s.stand && (s.moved || s.kind === 'gut' || s.kind === 'commit') ? s.stand : null;
          return (
            <li key={i} class={`trail__step${says ? ' trail__step--says' : ''}${s.moved === 'mind' ? ' trail__step--turn' : ''}`}>
              <Icon class="trail__icon" size={16} aria-hidden="true" />
              <div>
                <p>
                  {s.what}
                  {s.found && (
                    <>
                      {' '}
                      <strong>{s.found}</strong>
                    </>
                  )}
                </p>
                {says && (
                  <p class="trail__stand">
                    {s.moved && <span class="trail__moved">{MOVED[s.moved]}: </span>}
                    <strong>{sayName(d, says.top)}</strong> {says.certain && <CertainTag />}
                  </p>
                )}
                {s.open && s.stand && <p class="trail__stand">{alsoPossible(d, s.open, s.stand.top)}</p>}
                {s.picked.length > 0 && (
                  <p class="trail__stand">
                    What mattered most: <strong>{s.picked.map((x, k) => (k ? inSentence(x) : x)).join('; ')}</strong>
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** Whether they knew it: a tick and a word, so neither has to be read alone. */
type How = 'picked' | 'asked' | 'told' | null;
const HOW: Record<Exclude<How, null>, string> = {
  picked: 'mattered most to you',
  asked: 'you asked',
  told: 'from triage',
};
const Knew = ({ how }: { how: How }) => (
  <span class={how ? 'knew knew--yes' : 'knew'}>
    {how ? <Check size={14} aria-hidden="true" /> : <Minus size={14} aria-hidden="true" />}
    {how ? HOW[how] : 'not asked'}
  </span>
);

const KINDS: readonly { key: 'towards' | 'away' | 'hardly'; title: string }[] = [
  { key: 'towards', title: 'Points towards it' },
  { key: 'away', title: 'Points away' },
  { key: 'hardly', title: 'Not much on its own' },
];

function Bar({ w }: { w: Worth }) {
  const width = `${reach(w.shift) * 50}%`;
  if (w.push === 'unclear') return <span class="lane__track" aria-hidden="true" />;
  return (
    <span class="lane__track" aria-hidden="true">
      <span class={`lane__stretch lane__stretch--${w.towards ? 'towards' : 'away'}`} style={{ width }} />
    </span>
  );
}

/**
 * How the answers that count add up: each step starts where the last ended, so small ones can be seen to go a long way
 * together. Drawn and never given as a number, since answers that come together would be counted twice.
 */
function Steps({ steps }: { steps: AddedUp[] }) {
  return (
    <ol class="steps">
      <li class="steps__row steps__row--scale" aria-hidden="true">
        <span />
        <span class="steps__track">
          {PUSH_AT.map((p) => (
            <span key={p.word} class="steps__at" style={{ left: `${p.at * 100}%` }}>
              {p.word}
            </span>
          ))}
        </span>
      </li>
      {steps.map((s) => (
        <li key={s.name} class="steps__row">
          <span>{s.name}</span>
          <span class="steps__track" aria-hidden="true">
            {PUSH_AT.map((p) => (
              <span key={p.word} class="steps__line" style={{ left: `${p.at * 100}%` }} />
            ))}
            <span
              class={s.to < s.from ? 'steps__step steps__step--back' : 'steps__step'}
              style={{ left: `${Math.min(s.from, s.to) * 100}%`, width: `${Math.abs(s.to - s.from) * 100}%` }}
            />
          </span>
        </li>
      ))}
    </ol>
  );
}

/** Everything there was to find, for one diagnosis: what points to it, what points away, and what does little alone. */
function Lanes({ e, knew, ask }: { e: Evidence; knew: (question: string) => How; ask: string[] }) {
  const unknown = noFigure(e, ask);
  return (
    <>
      {KINDS.map(({ key, title }) =>
        e[key].length ? (
          <div key={key} class="lane__kind">
            <h4>{title}</h4>
            <ul class="lane__rows">
              {e[key].map((w) => (
                <li key={w.question} class="lane__row">
                  <span class="lane__label">
                    {w.name} <Knew how={knew(w.question)} />
                  </span>
                  <Bar w={w} />
                  <span class="lane__push">
                    {w.push === 'unclear' ? 'could be either way' : `${PUSH_WORD[w.push]} ${w.towards ? 'towards' : 'away'}`}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null,
      )}
      {unknown && <p class="lane__note">{unknown}</p>}
    </>
  );
}

/** The numbers behind the bars, by paper, each paper named once. */
function Figures({ e, cite }: { e: Evidence; cite: (ref: string) => ComponentChild }) {
  const all = [...e.towards, ...e.away, ...e.hardly];
  return (
    <div class="lanes__numbers">
      {[...new Set(all.map((w) => w.shift.ref))].map((ref) => (
        <div key={ref} class="lanes__paper">
          <ul>
            {all
              .filter((w) => w.shift.ref === ref)
              .map((w) => (
                <li key={w.question}>
                  {w.name}: <span class="lanes__figure">{figure(w.shift)}</span>. {w.shift.where}.
                </li>
              ))}
          </ul>
          {cite(ref)}
        </div>
      ))}
    </div>
  );
}

function More({ label, open: from = false, children }: { label: string; open?: boolean; children: ComponentChildren }) {
  const [open, setOpen] = useState(from);
  const panel = useId();
  return (
    <div class="lanes__more">
      <button type="button" class="link-button" aria-expanded={open} aria-controls={panel} onClick={() => setOpen(!open)}>
        {label}
        <ChevronDown class={open ? 'lanes__chevron lanes__chevron--open' : 'lanes__chevron'} size={16} aria-hidden="true" />
      </button>
      <div id={panel} class="lanes__panel" hidden={!open}>
        {children}
      </div>
    </div>
  );
}

/**
 * Looking back, whether they asked or not: one good way to spend the questions, how the answers that count add up, then
 * what settled each of those they can't miss. Every answer weighed on its own is there to open, not in the way.
 */
export function ReasoningView({
  d,
  version,
  asked,
  order,
  open,
  picks,
  cite,
}: Omit<SheetProps, 'id'> & {
  asked: string[];
  /** What they thought it was, then those they left open. */
  order: string[];
  open: string[];
  /** What they said mattered most. */
  picks: string[];
  cite: (ref: string) => ComponentChild;
}) {
  const model = version ? d.model[version] : undefined;
  const settled = (version && d.settled[version]) || {};
  const answers = answersOf(d, version);
  const told = known(d, []);
  const knew = (q: string): How =>
    picks.includes(q) ? 'picked' : asked.includes(q) ? 'asked' : told.includes(q) ? 'told' : null;
  const { first, rest } = toWeigh(d, version, order);
  const steps = addUp(d, version);
  const card = (id: string) => {
    const e = evidence(d, version, id);
    const label =
      id === model?.had
        ? 'What it was'
        : id === model?.exclude
          ? 'The key one to exclude'
          : id === order[0]
            ? 'What you thought'
            : '';
    const lanes = (
      <>
        <Lanes e={e} knew={knew} ask={id === model?.had ? model.back : id === model?.exclude ? model.clear : []} />
        {e.towards.length + e.away.length + e.hardly.length > 0 && (
          <More label="The numbers, and where they come from">
            <Figures e={e} cite={cite} />
          </More>
        )}
      </>
    );
    return (
      <section key={id} class="lane" aria-label={nameOf(d, id)}>
        {label && <p class="lane__place">{label}</p>}
        <h3 class="lane__title">{nameOf(d, id)}</h3>
        {settled[id] && (
          <p>
            <Inline text={settled[id]} />
          </p>
        )}
        {dangerous(d).some((x) => x.id === id) && (
          <p class="lane__note">You said: {open.includes(id) ? 'possibly' : 'unlikely enough'}.</p>
        )}
        <More label="What each answer is worth">{lanes}</More>
      </section>
    );
  };
  const way = (title: string, questions: string[]) => (
    <div>
      <h4>{title}</h4>
      <ul class="way">
        {questions.map((q) => {
          const f = answers.find((x) => x.id === q);
          return f ? (
            <li key={q}>
              {asSaid(f.ask)} <strong>{f.name}</strong> <Knew how={knew(q)} />
            </li>
          ) : null;
        })}
      </ul>
    </div>
  );
  return (
    <section class="sheet lanes" aria-label="What there was to find">
      {model && (
        <div class="lanes__model">
          <h3 class="lane__title">One good way to ask</h3>
          <div class="ways">
            {way(`To back up: ${inSentence(nameOf(d, model.had))}`, model.back)}
            {way(`To exclude: ${inSentence(nameOf(d, model.exclude))}`, model.clear)}
          </div>
        </div>
      )}
      {model && steps && (
        <div class="lanes__model">
          <h3 class="lane__title">How it adds up: {inSentence(nameOf(d, model.had))}</h3>
          <p>Each answer starts where the last one ended. Few get far alone, so see how far they get together.</p>
          <Steps steps={steps} />
          <p class="lane__note">Answers often come together, so the real distance is shorter. Tests come on top.</p>
        </div>
      )}
      <h3 class="lane__title">What settled each one</h3>
      {[...first, ...rest].map(card)}
      <p class="lane__note">
        Open one to see how hard each answer pushes, asked or not. A bar to the right makes it more likely, to the left less. The
        numbers are likelihood ratios: over 1 is more likely, under 1 less, and a range that includes 1 could be either. No figure
        found doesn’t mean no use: we have no study that measured it.
      </p>
    </section>
  );
}
