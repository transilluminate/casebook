/**
 * An order pad's dose and directions, in parts as on a ward e-prescribing system: dose and unit, route, how often,
 * when required, how long. A ready-made prescription fills them in, and any can be changed after. What they make
 * is written as one order ("500 mg oral four times a day when required") and judged when the pad is signed.
 */
import { ChevronDown } from 'lucide-preact';
import type { ComponentProps } from 'preact';
import { useId, useState } from 'preact/hooks';
import type { Prescription } from '../manifest.ts';
import { ROUTES, UNITS, orderText, parseOrder, type Order, type Route, type Unit } from './dosing.ts';
import { readyMadeFor } from './prescription.ts';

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
  ml: 'ml',
  tablet: 'tablets',
  capsule: 'capsules',
};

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
    amount: o.dose.up_to === undefined ? String(o.dose.amount) : `${o.dose.amount}-${o.dose.up_to}`,
    unit: o.dose.unit,
    route: o.route,
    times: o.times_a_day,
    prn: o.prn,
    days: o.days ? String(o.days) : '',
  };
}

/** The order the parts make, in words; undefined until dose, route and how often are all there. */
function textOf(p: Parts): string | undefined {
  // One amount, or a range written "1-2".
  const m = /^(\d+(?:\.\d+)?)(?:-(\d+(?:\.\d+)?))?$/.exec(p.amount);
  const amount = Number(m?.[1]);
  const upTo = m?.[2] === undefined ? undefined : Number(m[2]);
  if (!(amount > 0) || (upTo !== undefined && upTo <= amount) || !p.route || !p.times) return undefined;
  const days = Number(p.days);
  const order: Order = {
    dose: { amount, up_to: upTo, unit: p.unit },
    route: p.route,
    times_a_day: p.times,
    prn: p.prn,
    days: Number.isInteger(days) && days > 0 ? days : undefined,
  };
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
}: {
  pad: Prescription;
  /** The medicine chosen: its ready-made prescriptions are offered. */
  drug: string | undefined;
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
  const ready = readyMadeFor(pad, drug);
  const chosenReady = ready.some((r) => r.text === value) ? value : '';
  return (
    <fieldset class={waiting ? 'rx__field rx__order rx__field--waiting' : 'rx__field rx__order'} disabled={disabled || waiting}>
      <legend>Dose and directions</legend>
      {(pad.order?.readyMade.length ?? 0) > 0 && (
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
              setParts(partsOf(text));
              onChange(text);
            }}
          >
            <option value="">
              {chosenReady ? '' : value ? 'Changed by hand' : drug ? 'Choose one, or fill in below' : 'Choose a medicine first'}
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
              title="A number, or a range such as 1-2"
              value={parts.amount}
              onInput={(e) => set({ amount: e.currentTarget.value.replace(/[^\d.-]/g, '') })}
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
            value={String(parts.times || '')}
            onChange={(e) => set({ times: Number(e.currentTarget.value) })}
          >
            <option value="" />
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
          <Select id={`${id}-prn`} value={parts.prn ? 'yes' : ''} onChange={(e) => set({ prn: e.currentTarget.value === 'yes' })}>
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
