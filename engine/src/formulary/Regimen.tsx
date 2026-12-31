/** One indication: its doses as a list read from the top, someone to try them on, and what it was checked against. */
import { useId, useMemo, useState } from 'preact/hooks';
import { longDate } from '../calendar.ts';
import type { FormularyMedicine, FormularyRegimen } from '../manifest.ts';
import { casePagePath } from '../manifest.ts';
import { findings, judge, parseOrder, RATE_TO_WRITE, type Verdict } from '../player/prescribing/dosing.ts';
import { filled } from '../player/visuals/slider-fill.ts';
import { BASE } from '../route.ts';
import { changed, LIMITS, ruleAt, someoneFor, turnsOn, USUAL, type Someone } from './someone.ts';
import { OpinionOf } from './Opinion.tsx';
import { AVOID, forWeight, linesOf, sentence, whoText, type Line, type Who } from './words.ts';

const SAYS: Record<Verdict, string> = {
  right: 'Right',
  avoid: 'To be avoided',
  over: 'Too much',
  under: 'Too little',
  'too-fast': 'Too fast',
  'too-slow': 'Too slow',
  'wrong-fluid': 'Wrong fluid',
  'wrong-unit': 'Wrong unit',
  'wrong-route': 'Wrong route',
  'other-indication': 'For something else',
  'too-short': 'Too short',
  'too-long': 'Too long',
};

export function Regimen({ regimen: r, medicine }: { regimen: FormularyRegimen; medicine: FormularyMedicine }) {
  const { products } = medicine;
  // The one its ready-mades are written for, if they say: a nebule for the nebulised dose, not the ampoule.
  const [product, setProduct] = useState(() => r.ready_made.find((o) => o.product)?.product ?? products[0]!);
  const [someone, setSomeone] = useState<Someone>(USUAL);
  const id = useId();
  const lines = useMemo(() => linesOf(r.rules, product), [r, product]);
  const factors = useMemo(() => turnsOn(r.rules), [r]);
  const mine = ruleAt(r.rules, someone, product);
  const line = lines.find((l) => l.rules.includes(mine));
  const split = lines.length > 1;
  return (
    <section class="regimen" id={r.id} aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`}>{r.indication}</h2>
      <p class="regimen__signed">
        {!r.signed_off
          ? 'No clinician has signed this off yet.'
          : r.signed_off.current
            ? `Signed off by ${r.signed_off.by}, ${longDate(r.signed_off.on)}.`
            : `It has changed since ${r.signed_off.by} signed it off, ${longDate(r.signed_off.on)}, so it needs signing off again.`}
      </p>
      {products.length > 1 && (
        <p class="regimen__product">
          <label class="rx__label" for={`${id}-product`}>
            Product
          </label>
          <select id={`${id}-product`} class="rx__input" value={product} onChange={(e) => setProduct(e.currentTarget.value)}>
            {products.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </p>
      )}
      <div class="regimen__columns">
        <div>
          <h3>What Casebook expects</h3>
          {split && <p class="regimen__hint">It goes down this list, and uses the first that fits the patient.</p>}
          <ol class="regimen__lines">
            {lines.map((l) => (
              <LineOf
                key={l.rules[0]}
                line={l}
                only={!split}
                on={split && l === line}
                show={() => {
                  const s = someoneFor(r.rules, l.rules, product);
                  if (s) setSomeone(s);
                }}
              />
            ))}
          </ol>
          {r.usual?.days?.max !== undefined && (
            <p class="regimen__hint">
              For more than {r.usual.days.max} days, the pharmacist rings to ask if that was meant. It isn’t marked wrong.
            </p>
          )}
        </div>
        <div>
          <h3>{factors.size ? 'Try it on a patient' : 'Try a prescription'}</h3>
          {factors.size > 0 && <Patient factors={factors} someone={someone} set={setSomeone} line={line} rule={r.rules[mine]} />}
          <Orders regimen={r} someone={someone} product={product} />
        </div>
      </div>
      <div class="regimen__columns regimen__about">
        <div>
          <h3>Checked against</h3>
          <ul class="formulary__plain">
            {r.checked_against.map((s) => (
              <li key={s.title + s.where}>
                {s.url ? (
                  <a href={s.url} target="_blank" rel="noopener noreferrer">
                    {s.title}
                    <span class="visually-hidden"> (opens in a new tab)</span>
                  </a>
                ) : (
                  s.title
                )}
                <span class="regimen__hint">
                  {s.where}. {s.checked ? `Checked ${longDate(s.checked)}.` : 'Not checked yet.'}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3>Cases that use it</h3>
          {r.cases.length === 0 && <p>None here yet.</p>}
          <ul class="formulary__plain">
            {r.cases.map((c) => (
              <li key={c.id}>
                <a href={BASE + casePagePath(c.id)}>{c.title}</a>
                {factors.size > 0 && (
                  <button type="button" class="link-button" onClick={() => setSomeone(patientOf(c.patient))}>
                    Try its patient
                    <span class="visually-hidden"> ({c.title})</span>
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      </div>
      <OpinionOf medicine={medicine} regimen={r} />
    </section>
  );
}

/** A case's patient. Their creatinine clearance is the case's own, where it gives one. */
function patientOf(p: FormularyRegimen['cases'][number]['patient']): Someone {
  const known = Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined)) as Partial<Someone>;
  const s = changed(USUAL, known);
  return p.crcl === undefined ? s : { ...s, crcl: p.crcl };
}

function LineOf({ line, only, on, show }: { line: Line; only: boolean; on: boolean; show: () => void }) {
  const everyone = line.who.length === 0;
  return (
    <li class={`regimen__line${on ? ' regimen__line--on' : ''}${line.dose === null ? ' regimen__line--avoid' : ''}`}>
      {!only && (everyone ? <p>Everyone else:</p> : <WhoOf who={line.who} />)}
      <p class="regimen__dose">{sentence(line.dose ?? AVOID)}</p>
      {line.also.map((a) => (
        <p key={a} class="regimen__hint">
          {a}
        </p>
      ))}
      {!only && (
        <p class="regimen__who">
          {on ? (
            <strong>This patient</strong>
          ) : (
            <button type="button" class="link-button" onClick={show}>
              Show someone like this
              <span class="visually-hidden"> ({everyone ? 'everyone else' : whoText(line.who)})</span>
            </button>
          )}
        </p>
      )}
    </li>
  );
}

function WhoOf({ who }: { who: Who[] }) {
  const one = who.length === 1 ? who[0]! : undefined;
  if (one && 'all' in one) return <p>{sentence(one.all.join(' and '))}:</p>;
  if (one && 'anyTwoOf' in one)
    return (
      <>
        <p>Any two of these:</p>
        <Each of={one.anyTwoOf} />
      </>
    );
  return (
    <>
      <p>Any of these:</p>
      <ul>
        {who.map((w) =>
          'all' in w ? (
            <li key={w.all.join()}>{w.all.join(' and ')}</li>
          ) : (
            <li key="two">
              any two of:
              <Each of={w.anyTwoOf} />
            </li>
          ),
        )}
      </ul>
    </>
  );
}
const Each = ({ of }: { of: string[] }) => (
  <ul>
    {of.map((x) => (
      <li key={x}>{x}</li>
    ))}
  </ul>
);

function Patient({
  factors,
  someone: s,
  set,
  line,
  rule,
}: {
  factors: ReturnType<typeof turnsOn>;
  someone: Someone;
  set: (s: Someone) => void;
  line: Line | undefined;
  rule: FormularyRegimen['rules'][number] | undefined;
}) {
  const id = useId();
  const kidneys = factors.has('crcl');
  const slider = (key: keyof typeof LIMITS, label: string, unit: string) => {
    const [min, max] = LIMITS[key];
    return (
      <>
        <label for={`${id}-${key}`}>{label}</label>
        <input
          id={`${id}-${key}`}
          type="range"
          min={min}
          max={max}
          value={s[key]}
          style={filled(s[key], min, max)}
          aria-valuetext={`${s[key]}${unit}`}
          onInput={(e) => set(changed(s, { [key]: Number(e.currentTarget.value) }))}
        />
        <span class="patient__value">
          {s[key]}
          {unit}
        </span>
      </>
    );
  };
  const worked = rule && !rule.avoid ? forWeight(rule, s.weight_kg) : null;
  return (
    <>
      <div class="patient">
        {(kidneys || factors.has('age')) && slider('age', 'Age', '')}
        {(kidneys || factors.has('weight_kg')) && slider('weight_kg', 'Weight', ' kg')}
        {(kidneys || factors.has('creatinine')) && slider('creatinine', 'Creatinine', ' µmol/L')}
      </div>
      {kidneys && (
        <>
          <fieldset class="field patient__sex">
            <legend class="visually-hidden">Sex, for creatinine clearance</legend>
            <div class="field__options">
              {(['M', 'F'] as const).map((sex) => (
                <label key={sex} class="option">
                  <input type="radio" name={`${id}-sex`} checked={s.sex === sex} onChange={() => set(changed(s, { sex }))} />
                  {sex === 'M' ? 'Male' : 'Female'}
                </label>
              ))}
            </div>
          </fieldset>
          <p class="regimen__hint">
            Creatinine clearance <strong>{s.crcl} mL/min</strong> (Cockcroft–Gault, actual weight)
          </p>
        </>
      )}
      {factors.has('hepatic') && (
        <p>
          <label class="rx__label" for={`${id}-hepatic`}>
            Liver impairment
          </label>
          <select
            id={`${id}-hepatic`}
            class="rx__input"
            value={s.hepatic}
            onChange={(e) => set(changed(s, { hepatic: e.currentTarget.value as Someone['hepatic'] }))}
          >
            {(['none', 'mild', 'moderate', 'severe'] as const).map((h) => (
              <option key={h} value={h}>
                {h[0]!.toUpperCase() + h.slice(1)}
              </option>
            ))}
          </select>
        </p>
      )}
      <p class="patient__answer" aria-live="polite">
        <span class="regimen__hint">For this patient</span>
        <strong>{line ? sentence(line.dose ?? AVOID) : 'No rule fits'}</strong>
        {worked && <span>That is {worked}.</span>}
      </p>
    </>
  );
}

/** Each ready-made prescription, and one of the reader's own, judged as a learner's would be. */
function Orders({ regimen, someone, product }: { regimen: FormularyRegimen; someone: Someone; product: string }) {
  const [text, setText] = useState('');
  const id = useId();
  const ready = regimen.ready_made.filter((o) => !o.product || o.product === product);
  return (
    <>
      <h4>Ready-made prescriptions</h4>
      {ready.length === 0 && <p>None for this{regimen.ready_made.length ? ' product' : ''}.</p>}
      <ul class="formulary__plain orders">
        {ready.map((o) => (
          <li key={o.text}>
            {o.open ? (
              <>
                {o.text}
                <span class="regimen__hint">The learner works out how fast. Write it below with a rate to try one.</span>
              </>
            ) : (
              <Judged text={o.text} regimen={regimen} someone={someone} product={product} />
            )}
          </li>
        ))}
      </ul>
      <p>
        <label for={`${id}-own`}>Write your own</label>
        <input
          id={`${id}-own`}
          class="rx__input"
          type="text"
          autocomplete="off"
          spellcheck={false}
          placeholder={(ready[0]?.text ?? '').replace(RATE_TO_WRITE, ' at … ml/hour')}
          value={text}
          onInput={(e) => setText(e.currentTarget.value)}
        />
      </p>
      <div class="orders__own" aria-live="polite">
        {text.trim() && <Judged text={text} regimen={regimen} someone={someone} product={product} own />}
      </div>
    </>
  );
}

function Judged({
  text,
  regimen,
  someone,
  product,
  own = false,
}: {
  text: string;
  regimen: FormularyRegimen;
  someone: Someone;
  product: string;
  own?: boolean;
}) {
  const order = parseOrder(text);
  if (typeof order === 'string') return <p class="regimen__hint">Not a prescription Casebook can read yet: {order}.</p>;
  const { verdict, why } = judge(regimen, order, someone, undefined, product);
  const all = findings(regimen, order, someone, undefined, product);
  return (
    <>
      {!own && `${text} `}
      <strong class={verdict === 'right' ? 'verdict' : 'verdict verdict--wrong'}>{SAYS[verdict]}</strong>
      {(all.length ? all.map((f) => f.why) : [why]).map((w) => (
        <span key={w} class="regimen__hint">
          {w}
        </span>
      ))}
    </>
  );
}
