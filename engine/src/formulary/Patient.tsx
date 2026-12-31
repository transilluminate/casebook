/** Somebody to try a medicine's doses on, all its indications at once. Only for a medicine with a dose that depends on it. */
import { Segmented } from 'casebook-core';
import { useId } from 'preact/hooks';
import type { FormularyMedicine } from '../manifest.ts';
import { CRCL_FROM_AGE, kidneysBy, type Rule } from '../player/prescribing/dosing.ts';
import { filled } from '../player/visuals/slider-fill.ts';
import { ReadyMade } from './ReadyMade.tsx';
import { changed, LIMITS, ruleAt, turnsOn, type Someone } from './someone.ts';
import { AVOID, forWeight, linesByProduct, sentence } from './words.ts';

const SEXES = [
  ['M', 'Male'],
  ['F', 'Female'],
] as const;

export function Patient({
  medicine: { regimens, products },
  someone: s,
  set,
}: {
  medicine: FormularyMedicine;
  someone: Someone;
  set: (s: Someone) => void;
}) {
  const id = useId();
  const tried = regimens.filter((r) => turnsOn(r.rules).size > 0);
  const factors = new Set(tried.flatMap((r) => [...turnsOn(r.rules)]));
  const anyAge = factors.has('egfr_any_age');
  const kidneys = factors.has('crcl') || factors.has('egfr') || anyAge;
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
  return (
    <section class="try" aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`}>Try a patient</h2>
      <div class="patient">
        {(kidneys || factors.has('age')) && slider('age', 'Age', '')}
        {(kidneys || factors.has('weight_kg')) && slider('weight_kg', 'Weight', ' kg')}
        {(kidneys || factors.has('creatinine')) && slider('creatinine', 'Creatinine', ' µmol/L')}
      </div>
      {kidneys && (
        <>
          <fieldset class="field patient__sex">
            <legend class="visually-hidden">Sex, for creatinine clearance and eGFR</legend>
            <Segmented name={`${id}-sex`} of={SEXES} value={s.sex} onChange={(sex) => set(changed(s, { sex }))} />
          </fieldset>
          <p class="regimen__hint">
            Creatinine clearance <strong>{s.crcl} mL/min</strong> (Cockcroft–Gault, actual weight). eGFR <strong>{s.egfr}</strong>{' '}
            (CKD-EPI).
          </p>
          <p class="regimen__hint">
            {anyAge
              ? `These doses go by eGFR, even from age ${CRCL_FROM_AGE}, when most go by creatinine clearance.`
              : !factors.has('egfr')
                ? 'These doses go by creatinine clearance, not eGFR.'
                : kidneysBy(s) === 'egfr'
                  ? `These doses go by eGFR. From age ${CRCL_FROM_AGE} they go by creatinine clearance, as the MHRA advises.`
                  : `From age ${CRCL_FROM_AGE} these doses go by creatinine clearance instead of eGFR, as the MHRA advises.`}
          </p>
        </>
      )}
      {factors.has('hepatic') && (
        <p>
          <label class="label" for={`${id}-hepatic`}>
            Liver impairment
          </label>
          <select
            id={`${id}-hepatic`}
            class="input"
            value={s.hepatic}
            onChange={(e) => set(changed(s, { hepatic: e.currentTarget.value as Someone['hepatic'] }))}
          >
            {(['none', 'mild', 'moderate', 'severe'] as const).map((h) => (
              <option key={h} value={h}>
                {sentence(h)}
              </option>
            ))}
          </select>
        </p>
      )}
      {tried.map((r) => (
        <div key={r.id} class="patient__for">
          {tried.length > 1 && <h3>{r.indication}</h3>}
          <p class="patient__answer" aria-live="polite">
            <span class="regimen__hint">For this patient</span>
            {linesByProduct(r.rules, products).map(({ products: of, lines }, _, all) => {
              const at = ruleAt(r.rules, s, of[0]!);
              const line = lines.find((l) => l.rules.includes(at));
              const worked = weighed(r.rules[at], s.weight_kg);
              return (
                <span key={of[0]}>
                  {all.length > 1 && `${of.join(', ')}: `}
                  <strong>{line ? sentence(line.dose ?? AVOID) : 'No rule fits'}</strong>
                  {worked && <span>That is {worked}.</span>}
                </span>
              );
            })}
          </p>
          {r.ready_made.length > 0 && (
            <>
              <h4>Learners are offered</h4>
              <ul class="orders">
                {r.ready_made.map((o) => (
                  <li key={o.text + o.product}>
                    <ReadyMade order={o} regimen={r} products={products} someone={s} />
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      ))}
    </section>
  );
}

const weighed = (rule: Rule | undefined, kg: number) => (rule && !rule.avoid ? forWeight(rule, kg) : null);
