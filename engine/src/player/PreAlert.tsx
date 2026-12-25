/**
 * `# prealert`: the ambulance's call, as it is written down by whoever answers the phone: the headline and arrival time
 * first, then ATMIST. The signs carry the time they were taken, since the patient who arrives may be different.
 */
import { Phone } from 'lucide-preact';
import type { Prealert } from '../manifest.ts';

export function PreAlertCard({ call }: { call: Prealert }) {
  const rows: [letter: string, name: string, text: string][] = [
    ['A', 'Age and sex', call.age],
    ['T', 'Time it started', call.time],
    ['M', 'Medical problem', call.problem],
    ['I', 'Information', call.information],
    ['S', `Signs, at ${call.signs_at}`, call.signs],
    ['T', 'Treatment given', call.treatment],
  ];
  return (
    <section class="sheet prealert" aria-label="Ambulance pre-alert">
      <p class="prealert__headline">
        <Phone size={18} aria-hidden="true" />
        <span>
          <strong>{call.headline}</strong> Arriving {call.arriving}.
        </span>
      </p>
      <dl class="prealert__atmist">
        {rows.map(([letter, name, text]) => (
          <div key={name}>
            <dt>
              <span class="prealert__letter" aria-hidden="true">
                {letter}
              </span>
              {name}
            </dt>
            <dd>{text}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
