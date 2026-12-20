/**
 * An order pad's dose and directions, in parts as on a ward e-prescribing system: dose and unit, route, how often,
 * when required, how long. A ready-made prescription fills them in, and any can be changed after. What they make
 * is written as one order ("500 mg oral four times a day when required") and judged when the pad is signed.
 */
import { useId, useState } from 'preact/hooks';
import type { Prescription } from '../manifest.ts';
import { ROUTES, UNITS, orderText, parseOrder, type Order, type Route, type Unit } from './dosing.ts';

const HOW_OFTEN: [number, string][] = [
  [1, 'Once a day'],
  [2, 'Twice a day'],
  [3, 'Three times a day'],
  [4, 'Four times a day'],
  [6, 'Every 4 hours'],
];
const UNIT_LABEL: Record<Unit, string> = { mg: 'mg', g: 'g', microgram: 'micrograms' };

interface Parts {
  amount: string;
  unit: Unit;
  route: Route | '';
  times: number;
  prn: boolean;
  days: string;
}
const EMPTY: Parts = { amount: '', unit: 'mg', route: '', times: 0, prn: false, days: '' };

function partsOf(text: string | undefined): Parts {
  const o = text ? parseOrder(text) : null;
  if (!o || typeof o === 'string') return EMPTY;
  return {
    amount: String(o.dose.amount),
    unit: o.dose.unit,
    route: o.route,
    times: o.times_a_day,
    prn: o.prn,
    days: o.days ? String(o.days) : '',
  };
}

/** The order the parts make, in words; undefined until dose, route and how often are all there. */
function textOf(p: Parts): string | undefined {
  const amount = Number(p.amount);
  if (!(amount > 0) || !p.route || !p.times) return undefined;
  const days = Number(p.days);
  const order: Order = {
    dose: { amount, unit: p.unit },
    route: p.route,
    times_a_day: p.times,
    prn: p.prn,
    days: Number.isInteger(days) && days > 0 ? days : undefined,
  };
  return orderText(order);
}

export function OrderFields({
  pad,
  value,
  disabled,
  waiting,
  onChange,
}: {
  pad: Prescription;
  value: string | undefined;
  disabled: boolean;
  /** No medicine yet: in place, but plainly not yet. */
  waiting: boolean;
  onChange: (text: string | undefined) => void;
}) {
  const [parts, setParts] = useState<Parts>(() => partsOf(value));
  const id = useId();
  const set = (next: Partial<Parts>) => {
    const p = { ...parts, ...next };
    setParts(p);
    onChange(textOf(p));
  };
  const ready = pad.order?.readyMade ?? [];
  const chosenReady = ready.some((r) => r.text === value) ? value : '';
  return (
    <fieldset class={waiting ? 'rx__field rx__order rx__field--waiting' : 'rx__field rx__order'} disabled={disabled || waiting}>
      <legend>Dose and directions</legend>
      {ready.length > 0 && (
        <div class="rx__part rx__part--ready">
          <label class="rx__label" for={`${id}-ready`}>
            Ready-made
          </label>
          <select
            id={`${id}-ready`}
            class="rx__input"
            value={chosenReady}
            onChange={(e) => {
              const text = e.currentTarget.value;
              if (!text) return;
              setParts(partsOf(text));
              onChange(text);
            }}
          >
            <option value="">{chosenReady ? '' : value ? 'Changed by hand' : 'Choose one, or fill in below'}</option>
            {ready.map((r) => (
              <option key={r.text} value={r.text}>
                {r.text}
              </option>
            ))}
          </select>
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
              inputmode="decimal"
              autocomplete="off"
              value={parts.amount}
              onInput={(e) => set({ amount: e.currentTarget.value.replace(/[^\d.]/g, '') })}
            />
            <select
              class="rx__input"
              aria-label="Dose unit"
              value={parts.unit}
              onChange={(e) => set({ unit: e.currentTarget.value as Unit })}
            >
              {UNITS.map((u) => (
                <option key={u} value={u}>
                  {UNIT_LABEL[u]}
                </option>
              ))}
            </select>
          </span>
        </div>
        <div class="rx__part">
          <label class="rx__label" for={`${id}-route`}>
            Route
          </label>
          <select
            id={`${id}-route`}
            class="rx__input"
            value={parts.route}
            onChange={(e) => set({ route: e.currentTarget.value as Route })}
          >
            <option value="" />
            {ROUTES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>
        <div class="rx__part">
          <label class="rx__label" for={`${id}-often`}>
            How often
          </label>
          <select
            id={`${id}-often`}
            class="rx__input"
            value={String(parts.times || '')}
            onChange={(e) => set({ times: Number(e.currentTarget.value) })}
          >
            <option value="" />
            {HOW_OFTEN.map(([n, label]) => (
              <option key={n} value={String(n)}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div class="rx__part">
          <label class="rx__label" for={`${id}-prn`}>
            When required
          </label>
          <select
            id={`${id}-prn`}
            class="rx__input"
            value={parts.prn ? 'yes' : ''}
            onChange={(e) => set({ prn: e.currentTarget.value === 'yes' })}
          >
            <option value="">Regularly</option>
            <option value="yes">When required</option>
          </select>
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
              inputmode="numeric"
              autocomplete="off"
              value={parts.days}
              onInput={(e) => set({ days: e.currentTarget.value.replace(/\D/g, '') })}
            />
            <span class="rx__unit">days</span>
          </span>
        </div>
      </div>
    </fieldset>
  );
}
