/** The side rail: observations, results, pearls and the case's settings. Beside the story when wide, a drawer when not. */
import type { CaseFile } from '../manifest.ts';
import type { Settings } from '../settings.ts';
import type { Tier } from '../tags.ts';
import type { RewindMode } from './game.ts';
import { trend, type Rail as RailData, type Reading } from './game.ts';
import { RefChip } from './handlers.tsx';

const REWIND_LABEL: Record<RewindMode, string> = {
  end: 'after an ending',
  anytime: 'any time',
  off: 'off',
};

interface Props {
  rail: RailData;
  /** Index of the newest passage, to mark readings that just changed. */
  latest: number;
  file: CaseFile;
  settings: Settings;
  tier: Tier;
  role: string | undefined;
  rewind: RewindMode;
}

export function Rail({ rail, latest, file, settings, tier, role, rewind }: Props) {
  const pearls = rail.pearls.flatMap((id) => (file.pearls[id] ? [{ id, ...file.pearls[id] }] : []));
  return (
    <div class="rail__inner">
      {rail.obs.length > 0 && (
        <section aria-labelledby="rail-obs">
          <h2 id="rail-obs">Observations</h2>
          <Readings readings={rail.obs} latest={latest} label="Observations" />
        </section>
      )}
      {rail.labs.length > 0 && (
        <section aria-labelledby="rail-labs">
          <h2 id="rail-labs">Results</h2>
          <Readings readings={rail.labs} latest={latest} label="Results" />
        </section>
      )}
      {pearls.length > 0 && (
        <section aria-labelledby="rail-pearls">
          <h2 id="rail-pearls">Pearls</h2>
          <ul class="rail__pearls">
            {pearls.map((pearl) => (
              <li key={pearl.id}>
                <strong>{pearl.title}</strong>
                <span>{pearl.fact}</span>
                {pearl.flavour && !settings.straight && <em>{pearl.flavour}</em>}
              </li>
            ))}
          </ul>
        </section>
      )}
      <section aria-labelledby="rail-about">
        <h2 id="rail-about">This case</h2>
        <dl class="rail__about">
          <dt>Level</dt>
          <dd>{tier.charAt(0).toUpperCase() + tier.slice(1)}</dd>
          {role && (
            <>
              <dt>Role</dt>
              <dd>{role}</dd>
            </>
          )}
          <dt>Rewind</dt>
          <dd>{REWIND_LABEL[rewind]}</dd>
        </dl>
        {file.caseRefs.length > 0 && (
          <p class="chips">
            {file.caseRefs.map((r) => (
              <RefChip key={r} id={r} file={file} />
            ))}
          </p>
        )}
      </section>
    </div>
  );
}

function Readings({ readings, latest, label }: { readings: Reading[]; latest: number; label: string }) {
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
