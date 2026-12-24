/**
 * The debrief's payoff: what the learner did with each medicine, beside what an expert would have done and why.
 * Plain words and a quiet mark, never a score: a different choice is something to talk about, not a failure.
 */
import { Check } from 'lucide-preact';
import type { CaseFile, MedicineAction } from '../../manifest.ts';
import { compareWithPlan } from './plan-comparison.ts';
import type { MedicineRow } from '../case-notes.ts';
import { equivalentsIn } from './equivalent-forms.ts';
import { rightOnPads } from './prescription-pad.ts';

const DID: Record<MedicineAction, string> = {
  start: 'started',
  restart: 'restarted',
  stop: 'stopped',
  hold: 'held',
  change: 'changed',
};

/** [hold, restart] → "Held, then restarted". Doses, where the story gave one, follow the action. */
function said(actions: { kind: MedicineAction; dose?: string | null }[], onRecord: boolean): string {
  if (!actions.length) return onRecord ? 'No change' : 'Not started';
  const words = actions.map((a) => {
    const dose = a.dose && (a.kind === 'change' ? ` to ${a.dose}` : `, ${a.dose}`);
    return DID[a.kind] + (dose || '');
  });
  const text = words.join(', then ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function PlanComparison({ file, chart }: { file: CaseFile; chart: MedicineRow[] }) {
  const all = compareWithPlan(chart, file.plan, equivalentsIn(file.prescriptions), rightOnPads(file.prescriptions));
  // Medicines nobody touched and nobody explains go in one line at the end, not an entry each.
  const quiet = (r: (typeof all)[number]) => r.same && !r.you.length && !r.why;
  const rows = all.filter((r) => !quiet(r));
  const untouched = all.filter(quiet).map((r) => r.drug);
  // Counted over every medicine, the quiet ones too, so the count means the same on every route.
  const same = all.filter((r) => r.same).length;
  return (
    <section class="sheet compare" aria-label="Your medicines beside an expert’s">
      {/* The author's line before it says what this is; the count is what the learner looks for first. */}
      <p class="compare__summary">
        The same as an expert for {same} of {all.length}.
      </p>
      {/* Side by side: one row per medicine, the reason under it. Narrow screens stack the cells, each labelled. */}
      <table class="compare__table">
        <thead>
          <tr>
            <th scope="col">Medicine</th>
            <th scope="col">You</th>
            <th scope="col">Expert</th>
          </tr>
        </thead>
        {rows.map((r) => (
          <tbody key={r.drug} class={r.same ? 'compare__item' : 'compare__item compare__item--differs'}>
            <tr>
              <th scope="row" class="compare__drug">
                {r.drug}
                <span class="compare__mark">
                  {r.same && <Check size={14} aria-hidden="true" />}
                  {r.same
                    ? 'Same'
                    : r.instead
                      ? 'Different medicine'
                      : r.otherStrength
                        ? 'Different strength'
                        : r.otherForm
                          ? 'Different form'
                          : r.otherDose
                            ? 'Different dose'
                            : 'Different'}
                </span>
              </th>
              <td data-label="You">
                {r.unfound
                  ? 'Not found'
                  : r.yourDrug
                    ? `${r.yourDrug}: ${said(r.you, r.onRecord).toLowerCase()}`
                    : said(r.you, r.onRecord)}
              </td>
              <td data-label="Expert">
                {said(expertActions(r.expert, r.expertDose), r.onRecord)}
                {r.or.length > 0 && <span class="compare__or">Or: {list(r.or)}</span>}
              </td>
            </tr>
            {r.why && (
              <tr>
                <td class="compare__why" colSpan={3}>
                  {r.why}
                </td>
              </tr>
            )}
          </tbody>
        ))}
      </table>
      {untouched.length > 0 && <p class="compare__untouched">You and an expert both left these alone: {list(untouched)}.</p>}
    </section>
  );
}

/** The expert's dose goes with their last start, restart or change: "Held, then restarted, 5 mg". */
function expertActions(kinds: MedicineAction[], dose: string | null) {
  const at = kinds.findLastIndex((k) => k === 'start' || k === 'restart' || k === 'change');
  return kinds.map((kind, i) => ({ kind, dose: i === at ? dose : null }));
}

/** ['a', 'b', 'c'] → "a, b and c". */
const list = (items: string[]) =>
  items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
