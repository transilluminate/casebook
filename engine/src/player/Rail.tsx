/** The side rail: observations, results, pearls and the case's settings. Beside the story when wide, a drawer when not. */
import type { CaseFile } from '../manifest.ts';
import type { Settings } from '../settings.ts';
import type { Tier } from '../tags.ts';
import type { RewindMode } from './game.ts';
import { trend, type Rail as RailData, type Reading } from './game.ts';
import { RefChip } from './handlers.tsx';

const REWIND_LABEL: Record<RewindMode, string> = {
  end: 'opens when you reach an ending',
  anytime: 'any time',
  off: 'off for this case',
};

interface Props {
  rail: RailData;
  /** Index of the newest passage, to mark readings that just changed. */
  latest: number;
  file: CaseFile;
  settings: Settings;
  tier: Tier;
  role: string | undefined;
  minutes: number;
  rewind: RewindMode;
}

export function Rail({ rail, latest, file, settings, tier, role, minutes, rewind }: Props) {
  return (
    <div class="rail__inner">
      <section aria-labelledby="rail-obs">
        <h2 id="rail-obs" tabindex={-1}>
          Observations
        </h2>
        <Readings readings={rail.obs} latest={latest} label="Observations" />
      </section>
      <section aria-labelledby="rail-labs">
        <h2 id="rail-labs" tabindex={-1}>
          Results
        </h2>
        <Readings readings={rail.labs} latest={latest} label="Results" />
      </section>
      <section aria-labelledby="rail-pearls">
        <h2 id="rail-pearls" tabindex={-1}>
          Pearls
        </h2>
        {rail.pearls.length === 0 ? (
          <p class="rail__empty">None yet in this case.</p>
        ) : (
          <ul class="rail__pearls">
            {rail.pearls.map((id) => {
              const pearl = file.pearls[id];
              return (
                pearl && (
                  <li key={id}>
                    <strong>{pearl.title}</strong>
                    <span>{pearl.fact}</span>
                    {pearl.flavour && !settings.straight && <em>{pearl.flavour}</em>}
                  </li>
                )
              );
            })}
          </ul>
        )}
      </section>
      <section aria-labelledby="rail-about">
        <h2 id="rail-about">About this case</h2>
        <dl class="rail__about">
          <dt>Level</dt>
          <dd class="capitalise">{tier}</dd>
          <dt>Role</dt>
          <dd>{role ?? 'Any'}</dd>
          <dt>Length</dt>
          <dd>About {minutes} min</dd>
          <dt>Rewind</dt>
          <dd>{REWIND_LABEL[rewind]}</dd>
        </dl>
        {file.caseRefs.length > 0 && (
          <>
            <h3>References</h3>
            <p class="chips">
              {file.caseRefs.map((r) => (
                <RefChip key={r} id={r} file={file} />
              ))}
            </p>
          </>
        )}
      </section>
    </div>
  );
}

function Readings({ readings, latest, label }: { readings: Reading[]; latest: number; label: string }) {
  if (readings.length === 0) return <p class="rail__empty">None yet.</p>;
  return (
    <table class="readings">
      <caption class="visually-hidden">{label}, latest values</caption>
      <thead class="visually-hidden">
        <tr>
          <th scope="col">Measure</th>
          <th scope="col">Value</th>
        </tr>
      </thead>
      <tbody>
        {readings.map((r) => {
          const t = trend(r);
          const prev = r.history[r.history.length - 1];
          return (
            <tr key={r.name} class={r.changedIn === latest && latest > 0 ? 'readings__new' : undefined}>
              <th scope="row">{r.name}</th>
              <td>
                <span class="readings__value">{r.value}</span>
                {r.changedIn === latest && latest > 0 && <span class="visually-hidden"> (updated)</span>}
                {prev !== undefined && (
                  <span class="readings__was">
                    {t === 'up' ? 'up from' : t === 'down' ? 'down from' : 'was'} {prev}
                  </span>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
