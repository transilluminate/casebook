/** One indication, as a row: what it is for and whom, its doses with the usual one first, and what stands behind them. */
import { useId, useMemo } from 'preact/hooks';
import { longDate } from '../calendar.ts';
import type { FormularyRegimen } from '../manifest.ts';
import { casePagePath } from '../manifest.ts';
import { BASE } from '../route.ts';
import { ReadyMade } from './ReadyMade.tsx';
import { ruleAt, USUAL, type Someone } from './someone.ts';
import { AVOID, linesByProduct, sentence, toRead, type Line, type Who } from './words.ts';

/** `someone`: the patient being tried, or null where no dose here depends on the patient. */
export function Regimen({
  regimen: r,
  products,
  someone,
}: {
  regimen: FormularyRegimen;
  products: string[];
  someone: Someone | null;
}) {
  const id = useId();
  const days = new Set(r.checked_against.map((s) => s.checked));
  const sameDay = days.size === 1 ? [...days][0] : null;
  const doses = useMemo(() => linesByProduct(r.rules, products), [r, products]);
  return (
    <section class="regimen" id={r.id} aria-labelledby={`${id}-h`}>
      <div>
        <h2 id={`${id}-h`}>{r.indication}</h2>
        <p>{r.who}</p>
      </div>
      <div>
        {doses.map(({ products: of, lines }) => (
          <Doses
            key={of[0]}
            of={doses.length > 1 ? of : null}
            lines={lines}
            on={someone && lines.length > 1 ? ruleAt(r.rules, someone, of[0]!) : null}
          />
        ))}
        {r.usual?.days?.max !== undefined && (
          <p class="regimen__hint">
            For more than {r.usual.days.max} days, the pharmacist rings to ask if that was meant. It isn’t marked wrong.
          </p>
        )}
      </div>
      <dl class="regimen__about">
        {!someone && r.ready_made.length > 0 && (
          <div>
            <dt>Learners are offered</dt>
            {r.ready_made.map((o) => (
              <dd key={o.text + o.product}>
                <ReadyMade order={o} regimen={r} products={products} someone={USUAL} onlyWrong />
              </dd>
            ))}
          </div>
        )}
        <div>
          <dt>
            Checked against
            {sameDay && <span class="regimen__hint">{longDate(sameDay)}</span>}
          </dt>
          {r.checked_against.map((s) => (
            <dd key={s.title + s.where}>
              {s.url ? (
                <a href={s.url} target="_blank" rel="noopener noreferrer">
                  {s.title}
                  <span class="visually-hidden"> (opens in a new tab)</span>
                </a>
              ) : (
                s.title
              )}
              : {s.where}
              {!sameDay && s.checked && ` (${longDate(s.checked)})`}
            </dd>
          ))}
        </div>
        {r.cases.length > 0 && (
          <div>
            <dt>Used in</dt>
            {r.cases.map((c) => (
              <dd key={c.id}>
                <a href={BASE + casePagePath(c.id)}>{c.title}</a>
              </dd>
            ))}
          </div>
        )}
        {r.icd11.length > 0 && (
          <div>
            <dt>Nearest ICD-11 code{r.icd11.length > 1 ? 's' : ''}</dt>
            {r.icd11.map((c) => (
              <dd key={c.code}>
                <a href={icdPage(c.uri)} target="_blank" rel="noopener noreferrer">
                  {c.code} {c.title}
                  <span class="visually-hidden"> (opens in a new tab)</span>
                </a>
              </dd>
            ))}
          </div>
        )}
      </dl>
    </section>
  );
}

/** WHO's page for a code: its address (the uri) answers programs, not people. */
const icdPage = (uri: string) => `https://icd.who.int/browse/latestrelease/mms/en#${uri.split('/mms/')[1]}`;

/** The doses for some products. `on`: the rule that counts for the patient being tried. */
function Doses({ of, lines, on }: { of: string[] | null; lines: Line[]; on: number | null }) {
  const read = toRead(lines);
  const dosed = read.filter((l) => l.dose !== null);
  // Said once under them all, if it goes for every dose.
  const shared = dosed.length > 1 ? dosed[0]!.also.filter((a) => dosed.every((l) => l.also.includes(a))) : [];
  return (
    <>
      {of && <h3>{of.join(', ')}</h3>}
      <ul class="regimen__lines">
        {read.map((l) => (
          <li
            key={l.rules[0]}
            class={`regimen__line${on !== null && l.rules.includes(on) ? ' regimen__line--on' : ''}${l.dose === null ? ' regimen__line--avoid' : ''}`}
          >
            <p class="regimen__dose">
              {sentence(l.dose ?? AVOID)}
              {on !== null && l.rules.includes(on) && <span class="visually-hidden"> (this patient)</span>}
            </p>
            {lines.length > 1 && (l.who.length === 0 ? <p>Usual dose</p> : <WhoOf who={l.who} />)}
            {l.also
              .filter((a) => !shared.includes(a))
              .map((a) => (
                <p key={a} class="regimen__hint">
                  {a}
                </p>
              ))}
          </li>
        ))}
      </ul>
      {shared.map((a) => (
        <p key={a} class="regimen__hint">
          {a}
        </p>
      ))}
      {dosed.length > 2 && (
        <p class="regimen__hint">
          If more than one fits, “avoid it” comes first, then whichever is listed first under the usual dose.
        </p>
      )}
    </>
  );
}

function WhoOf({ who }: { who: Who[] }) {
  const one = who.length === 1 ? who[0]! : undefined;
  if (one && 'all' in one) return <p>{sentence(one.all.join(' and '))}</p>;
  if (one && 'anyTwoOf' in one)
    return (
      <>
        <p>Any two of:</p>
        <Each of={one.anyTwoOf} />
      </>
    );
  return (
    <ul>
      {who.map((w, i) => (
        <li key={'all' in w ? w.all.join() : 'two'}>
          {i > 0 && 'or '}
          {'all' in w ? (i > 0 ? w.all.join(' and ') : sentence(w.all.join(' and '))) : `${i > 0 ? 'any' : 'Any'} two of:`}
          {'anyTwoOf' in w && <Each of={w.anyTwoOf} />}
        </li>
      ))}
    </ul>
  );
}
const Each = ({ of }: { of: string[] }) => (
  <ul>
    {of.map((x) => (
      <li key={x}>{x}</li>
    ))}
  </ul>
);
