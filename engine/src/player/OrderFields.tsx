/**
 * An order pad's dose and directions, in parts as on a ward e-prescribing system: dose and unit, route, how often,
 * when required, how long. A ready-made prescription fills them in, and any can be changed after. What they make
 * is written as one order ("500 mg oral four times a day when required") and judged when the pad is signed.
 */
import { ChevronDown } from 'lucide-preact';
import type { ComponentProps } from 'preact';
import { useEffect, useId, useState } from 'preact/hooks';
import type { Prescription } from '../manifest.ts';
import { ROUTES, UNITS, dosageUnit, orderText, parseOrder, type Order, type Route, type Unit } from './dosing.ts';
import { directionsOf, listedAs, readyMadeFor, scheduleOf } from './prescription.ts';

const HOW_OFTEN: [number, string][] = [
  [1, 'Once a day'],
  [2, 'Twice a day'],
  [3, 'Three times a day'],
  [4, 'Four times a day'],
  [6, 'Every 4 hours'],
];
const UNIT_LABEL: Record<Unit, string> = {
  mg: 'mg',
  g: 'g',
  microgram: 'micrograms',
  unit: 'units',
  ml: 'ml',
  tablet: 'tablets',
  capsule: 'capsules',
};

interface Parts {
  amount: string;
  unit: Unit;
  route: Route | '';
  times: number;
  /** Once only: how often, when required and how long don't apply. */
  once: boolean;
  prn: boolean;
  days: string;
  /** The total to supply, on a pad a pharmacy dispenses: in figures, and in words. */
  qty: string;
  words: string;
}
const EMPTY: Parts = { amount: '', unit: 'mg', route: '', times: 0, once: false, prn: false, days: '', qty: '', words: '' };

function partsOf(text: string | undefined): Parts {
  const o = text ? parseOrder(text) : null;
  if (!o || typeof o === 'string') return EMPTY;
  return {
    amount: o.dose.up_to === undefined ? String(o.dose.amount) : `${o.dose.amount}-${o.dose.up_to}`,
    unit: o.dose.unit,
    route: o.route,
    times: o.times_a_day,
    once: o.once ?? false,
    prn: o.prn,
    days: o.days ? String(o.days) : '',
    qty: o.supply?.amount === undefined ? '' : String(o.supply.amount),
    words: o.supply?.words ?? '',
  };
}

/** The total to supply in figures: a whole number. Null if it can't be read; undefined if left empty. */
export function qtyOf(typed: string): number | null | undefined {
  if (typed.trim() === '') return undefined;
  const m = /^\d+$/.exec(typed.trim());
  return m && Number(m[0]) > 0 ? Number(m[0]) : null;
}
/** The total in words, as typed: letters, spaces and hyphens. Null if anything else; undefined if left empty. */
export function wordsOf(typed: string): string | null | undefined {
  const t = typed.trim().replace(/\s+/g, ' ');
  if (t === '') return undefined;
  return /^[a-zA-Z][a-zA-Z -]*$/.test(t) ? t : null;
}

/**
 * The dose as typed: one amount, or a range ("1-2", "1 - 2", "1 to 2", "1–2"). Null if it can't be read: nothing typed
 * is ever dropped quietly, since "1 to 2" read as 12 would be a different dose.
 */
export function amountOf(typed: string): { amount: number; up_to?: number } | null {
  const m = /^(\d+(?:\.\d+)?)(?:\s*(?:-|–|—|to)\s*(\d+(?:\.\d+)?))?$/i.exec(typed.trim());
  if (!m) return null;
  const amount = Number(m[1]);
  const upTo = m[2] === undefined ? undefined : Number(m[2]);
  if (!(amount > 0) || (upTo !== undefined && upTo <= amount)) return null;
  return upTo === undefined ? { amount } : { amount, up_to: upTo };
}
/** How long, as typed: whole days ("5", or "5 days"). Null if it can't be read; undefined if left empty. */
export function daysOf(typed: string): number | null | undefined {
  if (typed.trim() === '') return undefined;
  const m = /^(\d+)(?:\s*days?)?$/i.exec(typed.trim());
  return m && Number(m[1]) > 0 ? Number(m[1]) : null;
}

/**
 * The order the parts make, in words; undefined until dose, route and how often are there, and all can be read. The
 * total to supply, if any, is counted in `per` (the product's tablets, capsules or ml).
 */
function textOf(p: Parts, per: Unit | undefined): string | undefined {
  const dose = amountOf(p.amount);
  const days = daysOf(p.days);
  const qty = qtyOf(p.qty);
  const words = wordsOf(p.words);
  if (!dose || (days === null && !p.once) || qty === null || words === null || !p.route || !(p.times || p.once)) return undefined;
  const supply = per && (qty !== undefined || words !== undefined) ? { amount: qty, words, unit: per } : undefined;
  const order: Order = p.once
    ? { dose: { ...dose, unit: p.unit }, route: p.route, times_a_day: 1, once: true, prn: false, supply }
    : { dose: { ...dose, unit: p.unit }, route: p.route, times_a_day: p.times, prn: p.prn, days: days ?? undefined, supply };
  return orderText(order);
}

/** A select with its own chevron, set in from the edge: the browser's sits tight against it. */
function Select(props: ComponentProps<'select'>) {
  return (
    <span class="rx__select">
      <select {...props} class="rx__input" />
      <ChevronDown class="rx__chevron" size={16} aria-hidden="true" />
    </span>
  );
}

export function OrderFields({
  pad,
  drug,
  value,
  disabled,
  waiting,
  onChange,
  readyMade,
  legend = 'Dose and directions',
  untouched = false,
}: {
  pad: Prescription;
  /** The medicine chosen: its ready-made prescriptions are offered. */
  drug: string | undefined;
  value: string | undefined;
  disabled: boolean;
  /** No medicine yet: in place, but plainly not yet. */
  waiting: boolean;
  onChange: (text: string | undefined) => void;
  /** Ready-mades to offer instead of the pad's for the medicine (a chart's doses: for a medicine on it); none hides them. */
  readyMade?: string[] | undefined;
  legend?: string;
  /** Filled in with what it is now, and not yet changed: it isn't "changed by hand". */
  untouched?: boolean;
}) {
  const [parts, setParts] = useState<Parts>(() => partsOf(value));
  const id = useId();
  // On a pad a pharmacy dispenses, the total is counted in what the product comes as: tablets, capsules or ml.
  const supply = pad.order?.supply ?? false;
  const per = supply ? (dosageUnit(listedAs(pad, drug) ?? drug) ?? 'tablet') : undefined;
  const schedule = scheduleOf(pad, drug);
  // Another product, another unit: a total already given is counted in the new one.
  useEffect(() => {
    if (parts.qty || parts.words) onChange(textOf(parts, per));
  }, [per]);
  const set = (next: Partial<Parts>) => {
    const p = { ...parts, ...next };
    setParts(p);
    onChange(textOf(p, per));
  };
  const ready = readyMade ? readyMade.map((text) => ({ text })) : readyMadeFor(pad, drug);
  // What can't be read is said, in a line kept for it under the parts; otherwise that line says what each takes.
  const badDose = parts.amount.trim() !== '' && amountOf(parts.amount) === null;
  const badDays = daysOf(parts.days) === null;
  const badQty = qtyOf(parts.qty) === null;
  const badWords = wordsOf(parts.words) === null;
  const hint = `${id}-hint`;
  const supplyHint = `${id}-supply-hint`;
  const chosenReady = value !== undefined && ready.some((r) => r.text === directionsOf(value)) ? directionsOf(value) : '';
  return (
    <fieldset class={waiting ? 'rx__field rx__order rx__field--waiting' : 'rx__field rx__order'} disabled={disabled || waiting}>
      <legend>{legend}</legend>
      {(readyMade ? readyMade.length : (pad.order?.readyMade.length ?? 0)) > 0 && (
        <div class="rx__part rx__part--ready">
          <label class="rx__label" for={`${id}-ready`}>
            Ready-made
          </label>
          <Select
            id={`${id}-ready`}
            value={chosenReady}
            onChange={(e) => {
              const text = e.currentTarget.value;
              if (!text) return;
              // A ready-made is the directions: any total already given stays.
              const p = { ...partsOf(text), qty: parts.qty, words: parts.words };
              setParts(p);
              onChange(textOf(p, per));
            }}
          >
            <option value="">
              {chosenReady
                ? ''
                : untouched
                  ? 'Choose one, or change it below'
                  : value
                    ? 'Changed by hand'
                    : drug
                      ? 'Choose one, or fill in below'
                      : 'Choose a medicine first'}
            </option>
            {ready.map((r) => (
              <option key={r.text} value={r.text}>
                {r.text}
              </option>
            ))}
          </Select>
        </div>
      )}
      <div class="rx__parts">
        <div class="rx__part rx__part--dose">
          <label class="rx__label" for={`${id}-dose`}>
            Dose
          </label>
          <span class="rx__pair">
            <input
              id={`${id}-dose`}
              class="rx__input rx__number"
              type="text"
              autocomplete="off"
              aria-invalid={badDose}
              aria-describedby={hint}
              value={parts.amount}
              onInput={(e) => set({ amount: e.currentTarget.value })}
            />
            <Select aria-label="Dose unit" value={parts.unit} onChange={(e) => set({ unit: e.currentTarget.value as Unit })}>
              {UNITS.map((u) => (
                <option key={u} value={u}>
                  {UNIT_LABEL[u]}
                </option>
              ))}
            </Select>
          </span>
        </div>
        <div class="rx__part">
          <label class="rx__label" for={`${id}-route`}>
            Route
          </label>
          <Select id={`${id}-route`} value={parts.route} onChange={(e) => set({ route: e.currentTarget.value as Route })}>
            <option value="" />
            {ROUTES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </Select>
        </div>
        <div class="rx__part">
          <label class="rx__label" for={`${id}-often`}>
            How often
          </label>
          <Select
            id={`${id}-often`}
            value={parts.once ? 'once' : String(parts.times || '')}
            onChange={(e) => {
              const v = e.currentTarget.value;
              // Once only: nothing to repeat, so no when required or how long (kept in place, greyed, so nothing moves).
              set(v === 'once' ? { times: 1, once: true, prn: false, days: '' } : { times: Number(v), once: false });
            }}
          >
            <option value="" />
            <option value="once">Once only</option>
            {HOW_OFTEN.map(([n, label]) => (
              <option key={n} value={String(n)}>
                {label}
              </option>
            ))}
          </Select>
        </div>
        <div class="rx__part">
          <label class="rx__label" for={`${id}-prn`}>
            When required
          </label>
          <Select
            id={`${id}-prn`}
            value={parts.prn ? 'yes' : ''}
            disabled={parts.once}
            onChange={(e) => set({ prn: e.currentTarget.value === 'yes' })}
          >
            <option value="">Regularly</option>
            <option value="yes">When required</option>
          </Select>
        </div>
        <div class="rx__part">
          <label class="rx__label" for={`${id}-days`}>
            How long
          </label>
          <span class="rx__pair">
            <input
              id={`${id}-days`}
              class="rx__input rx__number"
              type="text"
              autocomplete="off"
              value={parts.days}
              disabled={parts.once}
              aria-invalid={badDays}
              aria-describedby={hint}
              onInput={(e) => set({ days: e.currentTarget.value })}
            />
            <span class="rx__unit">days</span>
          </span>
        </div>
      </div>
      <p id={hint} class={badDose || badDays ? 'rx__format rx__format--bad' : 'rx__format'} aria-live="polite">
        {badDose
          ? `Can’t read “${parts.amount.trim()}” as a dose: write a number, or a range such as 1-2.`
          : badDays
            ? `Can’t read “${parts.days.trim()}”: how long is a number of days, such as 5.`
            : 'Dose: a number, or a range such as 1-2. How long: days, or leave it empty.'}
      </p>
      {supply && (
        <>
          <div class="rx__parts rx__supply">
            <div class="rx__part">
              <label class="rx__label" for={`${id}-qty`}>
                Total to supply
              </label>
              <span class="rx__pair">
                <input
                  id={`${id}-qty`}
                  class="rx__input rx__number"
                  type="text"
                  inputMode="numeric"
                  autocomplete="off"
                  aria-invalid={badQty}
                  aria-describedby={supplyHint}
                  value={parts.qty}
                  onInput={(e) => set({ qty: e.currentTarget.value })}
                />
                <span class="rx__unit">{UNIT_LABEL[per ?? 'tablet']}</span>
              </span>
            </div>
            <div class="rx__part rx__part--dose">
              <label class="rx__label" for={`${id}-words`}>
                In words
              </label>
              <input
                id={`${id}-words`}
                class="rx__input"
                type="text"
                autocomplete="off"
                aria-invalid={badWords}
                aria-describedby={supplyHint}
                value={parts.words}
                onInput={(e) => set({ words: e.currentTarget.value })}
              />
            </div>
          </div>
          <p id={supplyHint} class={badQty || badWords ? 'rx__format rx__format--bad' : 'rx__format'} aria-live="polite">
            {badQty
              ? `Can’t read “${parts.qty.trim()}”: the total is a whole number of ${UNIT_LABEL[per ?? 'tablet']}.`
              : badWords
                ? `Can’t read “${parts.words.trim()}”: write the total in words, such as fifty-six.`
                : schedule === 2 || schedule === 3
                  ? `A Schedule ${schedule} controlled drug: the law needs the total in words and figures.`
                  : schedule
                    ? `A Schedule ${schedule} controlled drug. Total to supply: in figures, and in words.`
                    : 'Total to supply: in figures, and in words.'}
          </p>
        </>
      )}
    </fieldset>
  );
}
