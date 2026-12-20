/**
 * A patient list (`# list:`): an insert like the others (a tab, and a sheet joined to it). It says who wrote it and
 * when, which is what to trust it by: any entry may be out of date. Nothing on it says which; the case shows the truth
 * later, and the ending names it (ListNote).
 */
import { ChevronDown, ClipboardList } from 'lucide-preact';
import { useId, useState } from 'preact/hooks';
import { LIST_LABEL, type CaseFile, type PatientList } from '../manifest.ts';

/** What each look is called in a sentence: "the handover said…". */
export const LIST_NOUN: Record<PatientList['look'], string> = {
  handover: 'handover',
  community: 'visit list',
  bedboard: 'bedboard',
};

export function ListSlip({ list }: { list: PatientList }) {
  const [open, setOpen] = useState(true);
  const sheet = useId();
  return (
    <div class={open ? 'slip slip--open' : 'slip'}>
      <button type="button" class="tab slip__toggle" aria-expanded={open} aria-controls={sheet} onClick={() => setOpen(!open)}>
        <ClipboardList size={16} aria-hidden="true" />
        <span class="slip__title">{list.title}</span>
        <span class="slip__taken">{list.written.at}</span>
        <ChevronDown class="tab__chevron" size={16} aria-hidden="true" />
      </button>
      <div id={sheet} class="sheet slip__sheet" hidden={!open}>
        <div class={`plist plist--${list.look}`}>
          <p class="plist__written">
            Written by {list.written.by} at {list.written.at}
          </p>
          <table class="plist__table">
            <caption class="visually-hidden">{list.title}</caption>
            <thead>
              <tr>
                {list.columns.map((c) => (
                  <th key={c} scope="col">
                    {LIST_LABEL[c]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.rows.map((r) => (
                <tr key={r.cells.where}>
                  {list.columns.map((c) =>
                    c === 'where' ? (
                      <th key={c} scope="row" data-label={LIST_LABEL[c]}>
                        {r.cells[c]}
                      </th>
                    ) : (
                      <td key={c} data-label={LIST_LABEL[c]}>
                        {r.cells[c] ?? ''}
                      </td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/** The lists a case showed, by name, in the order it showed them. */
export function listsShown(file: CaseFile, tagged: string[]): PatientList[] {
  return [...new Set(tagged)].flatMap((id) => (file.lists[id] ? [file.lists[id]] : []));
}

/** What was out of date on a list, in sentences: "The handover said Medicines: “…” (Night FY1, 07:40). <truth>" */
export function staleLines(list: PatientList): string[] {
  return list.rows.flatMap((r) =>
    Object.entries(r.stale).map(([field, truth]) => {
      const f = field as keyof typeof LIST_LABEL;
      const who = r.cells.patient ? ` for ${r.cells.patient.split(',')[0]}` : '';
      return `The ${LIST_NOUN[list.look]} said ${LIST_LABEL[f].toLowerCase()}${who}: “${r.cells[f]}” (${list.written.by}, ${list.written.at}). ${truth}`;
    }),
  );
}

/** At the end of a case: what each list it showed had out of date. Nothing, if nothing was. */
export function ListNote({ lists }: { lists: PatientList[] }) {
  const lines = lists.flatMap(staleLines);
  if (lines.length === 0) return null;
  return (
    <aside class="order-note" aria-label="Out of date on the list">
      <p class="order-note__title">Out of date on the list</p>
      <ul>
        {lines.map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
    </aside>
  );
}
