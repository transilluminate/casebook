/**
 * `# ecg:`: an ECG from content/media/ecg/, drawn from its samples, as an insert like an image's (a tab, and a sheet
 * joined to it). Up to Core it is the rhythm strip (lead II, all ten seconds); at Advanced, the 12-lead as it prints,
 * with the strip under it. Layers of marks are turned on and off by the learner, each a band over a lead for a stretch
 * of time, named in a sentence beside it; pointing at either lights up the other. Nothing is scored.
 *
 * The frame holds the drawing's proportions from the start, so nothing moves when the samples arrive.
 */
import { Activity, Check, ChevronDown, Maximize2 } from 'lucide-preact';
import { useEffect, useId, useState } from 'preact/hooks';
import type { CaseEcg, EcgMark, EcgSignal } from '../manifest.ts';
import { BASE } from '../route.ts';
import type { Tier } from '../tags.ts';
import { Dialog } from './Dialog.tsx';
import { Ecg, ecgHeight, ecgWidth, type EcgDrawn, type EcgLayout } from './Ecg.tsx';

const signals = new Map<string, Promise<EcgSignal>>();
const load = (src: string) => {
  let p = signals.get(src);
  if (!p) {
    p = fetch(BASE + src).then((r) => {
      if (!r.ok) throw new Error(`${r.status}`);
      return r.json() as Promise<EcgSignal>;
    });
    p.catch(() => signals.delete(src));
    signals.set(src, p);
  }
  return p;
};

/** The rhythm strip is lead II, as on most printouts. */
const RHYTHM = 'II';

export function EcgSlip({ ecg, tier }: { ecg: CaseEcg; tier: Tier }) {
  const [open, setOpen] = useState(true);
  const [signal, setSignal] = useState<EcgSignal | null>(null);
  const [failed, setFailed] = useState(false);
  // Off to start: look first, then see what the marks say.
  const [on, setOn] = useState<ReadonlySet<string>>(new Set());
  const [hot, setHot] = useState<string | null>(null);
  const sheet = useId();
  const layout: EcgLayout = tier === 'advanced' ? { kind: 'twelve', rhythm: RHYTHM } : { kind: 'strip', lead: RHYTHM };
  const twelve = layout.kind === 'twelve';

  useEffect(() => {
    let live = true;
    load(ecg.src).then(
      (s) => live && setSignal(s),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [ecg.src]);

  let n = 0;
  const layers = ecg.layers.map((l) => ({ ...l, marks: l.marks.map((m) => ({ ...m, n: ++n })) }));
  // On the strip only lead II is drawn: a mark on another lead is still named, but has nowhere to sit.
  const drawn = (lead: string) => twelve || lead === RHYTHM;
  const marks = layers.flatMap((l) =>
    l.marks.filter((m) => on.has(l.id) || hot === m.id).map((m) => ({ ...m, lit: hot === m.id })),
  );
  const toggle = (id: string) =>
    setOn((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const point = (id: string) => ({
    onMouseEnter: () => setHot(id),
    onMouseLeave: () => setHot((was) => (was === id ? null : was)),
  });
  const [big, setBig] = useState(false);
  const figure = (enlarge?: () => void) => (
    <EcgFigure
      ecg={ecg}
      layout={layout}
      signal={signal}
      failed={failed}
      layers={layers}
      marks={marks}
      on={on}
      hot={hot}
      toggle={toggle}
      point={point}
      drawn={drawn}
      enlarge={enlarge}
    />
  );

  return (
    <div class={open ? 'slip slip--open' : 'slip'}>
      <button type="button" class="tab slip__toggle" aria-expanded={open} aria-controls={sheet} onClick={() => setOpen(!open)}>
        <Activity size={16} aria-hidden="true" />
        <span class="slip__title">{ecg.title}</span>
        <ChevronDown class="tab__chevron" size={16} aria-hidden="true" />
      </button>
      <div id={sheet} class="sheet slip__sheet" hidden={!open}>
        {figure(() => setBig(true))}
      </div>
      {/* Enlarged, as a report opens: as wide as the screen allows, the same marks on, and turned on and off there too. */}
      <Dialog open={big} onClose={() => setBig(false)} title={ecg.title} fit={ENLARGED}>
        {figure()}
      </Dialog>
    </div>
  );
}

/** How wide, in px, the enlarged ECG would like to be: wider than most screens, so it takes what there is. */
const ENLARGED = 2400;

type Numbered = Omit<CaseEcg['layers'][number], 'marks'> & { marks: (EcgMark & { n: number })[] };

function EcgFigure({
  ecg,
  layout,
  signal,
  failed,
  layers,
  marks,
  on,
  hot,
  toggle,
  point,
  drawn,
  enlarge,
}: {
  ecg: CaseEcg;
  layout: EcgLayout;
  signal: EcgSignal | null;
  failed: boolean;
  layers: Numbered[];
  marks: EcgDrawn[];
  on: ReadonlySet<string>;
  hot: string | null;
  toggle: (id: string) => void;
  point: (id: string) => { onMouseEnter: () => void; onMouseLeave: () => void };
  drawn: (lead: string) => boolean;
  /** In the case: how to open it enlarged. Absent once it is. */
  enlarge?: (() => void) | undefined;
}) {
  const twelve = layout.kind === 'twelve';
  const label = twelve
    ? `${ecg.alt} The 12-lead, with lead II along the bottom.`
    : `${ecg.alt} Lead II, for ${ecg.seconds} seconds.`;
  const c = ecg.credit;
  return (
    <figure class={enlarge ? 'image ecg-slip' : 'image ecg-slip ecg-slip--big'}>
      <div class="ecg-slip__bar">
        {layers.length > 0 && (
          <p class="image__layers" role="group" aria-label="Marks to show">
            {layers.map((l) => (
              <button key={l.id} type="button" class="chip" aria-pressed={on.has(l.id)} onClick={() => toggle(l.id)}>
                <span class="chip__box" aria-hidden="true">
                  <Check class="chip__tick" size={12} strokeWidth={3} />
                </span>
                {l.label}
              </button>
            ))}
          </p>
        )}
        {enlarge && (
          <button type="button" class="button button--quiet ecg-slip__enlarge" onClick={enlarge}>
            <Maximize2 size={16} aria-hidden="true" />
            Enlarge
          </button>
        )}
      </div>
      <div class="ecg-slip__body">
        {/* On a narrow screen the 12-lead scrolls sideways rather than shrink: reachable by keyboard to do so. */}
        <div
          class={twelve ? 'ecg-slip__frame ecg-slip__frame--twelve' : 'ecg-slip__frame'}
          {...(twelve ? { tabIndex: 0, role: 'region', 'aria-label': 'The 12-lead (scrolls sideways on a narrow screen)' } : {})}
        >
          {/* A click on the drawing enlarges it too; the button is the way by keyboard. */}
          <div
            class={enlarge ? 'ecg-slip__drawing ecg-slip__drawing--zoom' : 'ecg-slip__drawing'}
            style={{ aspectRatio: `${ecgWidth(ecg.seconds)} / ${ecgHeight(layout)}` }}
            onClick={enlarge}
          >
            {signal ? (
              <Ecg signal={signal} layout={layout} label={label} marks={marks} point={point} />
            ) : (
              <p class="ecg-slip__loading" role={failed ? 'alert' : undefined}>
                {failed ? 'The ECG didn’t load. Check your connection, then reload the page.' : 'Loading the ECG…'}
              </p>
            )}
          </div>
        </div>
        <figcaption class="image__credit">
          {c.parts.map((p, i) =>
            p.url ? (
              <a key={i} href={p.url}>
                {p.text}
              </a>
            ) : (
              p.text
            ),
          )}
          . {c.licenceUrl ? <a href={c.licenceUrl}>{c.licence}</a> : c.licence}
          {layers.some((l) => l.marks.length) && ', with marks added'}.
        </figcaption>
        {layers.some((l) => l.marks.length) && (
          <dl class="image__key">
            {layers.flatMap((l) =>
              l.marks.map((m) => (
                <div
                  key={m.id}
                  class={['image__key-item', on.has(l.id) && 'image__key-item--on', hot === m.id && 'image__key-item--lit']
                    .filter(Boolean)
                    .join(' ')}
                  {...point(m.id)}
                >
                  <dt>
                    <span class="image__key-n">{m.n}</span> {m.label}
                  </dt>
                  <dd>
                    {m.describe}
                    {!drawn(m.lead) && ` (In lead ${m.lead}, on the 12-lead.)`}
                  </dd>
                </div>
              )),
            )}
          </dl>
        )}
      </div>
    </figure>
  );
}
