/**
 * `pnpm names`: everyone in Casebook's cases, to see the spread before naming someone new, and to keep a patient who
 * recurs the same person. The cast (content/cast.yaml), then each patient by NHS number, the others on patient lists,
 * the other speakers, and the first names and surnames used for more than one person. Demo and showcase cases are
 * left out. Ethnicity is not guessed from names: the spread is for a person to judge.
 */
import { checkContent } from './lib/content.ts';

const NON_CLINICAL = new Set(['demo', 'showcase']);
const { content } = checkContent(process.cwd());
const cases = content.cases.filter((c) => c.meta && !NON_CLINICAL.has(c.topic));
const real = cases.filter((c) => !c.isExample);
const out: string[] = [];

out.push('Cast (content/cast.yaml): bring one in with `<id>: cast` under speakers:');
for (const [id, m] of Object.entries(content.cast)) {
  const using = real.filter((c) => c.meta!.speakers[id] === 'cast').map((c) => c.folder);
  out.push(`  ${id}: ${m.name} (${m.pronouns}), ${m.role}, ${m.at}${using.length ? `: ${using.join(', ')}` : ''}`);
}

out.push('', 'Patients, by NHS number (the same number is the same person):');
const people = new Map<string, { name: string; sex?: string; ages: Set<number>; cases: string[] }>();
for (const c of cases) {
  const p = c.meta!.patient;
  if (!p) continue;
  const key = p.nhs ?? `(no NHS number) ${p.name}`;
  const person = people.get(key) ?? { name: p.name, sex: p.sex, ages: new Set<number>(), cases: [] };
  if (p.age !== undefined) person.ages.add(p.age);
  person.cases.push(c.isExample ? `${c.folder} (the example: not to reuse)` : c.folder);
  people.set(key, person);
}
for (const [key, p] of [...people].sort(([a], [b]) => a.localeCompare(b))) {
  const ages = [...p.ages].sort((a, b) => a - b).join(', ');
  out.push(`  ${key.padEnd(13)} ${p.name}${p.sex ? `, ${p.sex}` : ''}${ages ? `, ${ages}` : ''}: ${p.cases.join(', ')}`);
}

const listed = real.flatMap((c) =>
  [...c.lists.values()].flatMap(({ list }) =>
    list.rows.flatMap((r) => (!r.case && r.cells.patient ? [{ who: r.cells.patient, case: c.folder }] : [])),
  ),
);
if (listed.length) {
  out.push('', 'Others on patient lists:');
  for (const l of listed) out.push(`  ${l.who}: ${l.case}`);
}

const others = real.flatMap((c) =>
  Object.entries(c.meta!.speakers).flatMap(([id, label]) =>
    label !== 'cast' && id !== 'patient' && !label.startsWith('Mr') && !label.startsWith('Mrs')
      ? [{ label, case: c.folder }]
      : [],
  ),
);
if (others.length) {
  out.push('', 'Other speakers (not in the cast):');
  for (const o of others) out.push(`  ${o.label}: ${o.case}`);
}

// Each person once: a patient by NHS number, the cast by id, a list's patient by name.
const names = [
  ...[...people.values()].filter((p) => !p.cases.every((c) => c.includes('(the example'))).map((p) => p.name),
  ...Object.values(content.cast).map((m) => m.name),
  ...new Set(listed.map((l) => l.who.split(',')[0]!.trim())),
].map((n) => n.replace(/^(Dr|Mr|Mrs|Ms|Miss)\.? /, '').split(' '));
const repeated = (part: (words: string[]) => string | undefined, what: string) => {
  const by = new Map<string, string[]>();
  for (const words of names) {
    const key = part(words);
    if (key && words.length > 1) by.set(key, [...(by.get(key) ?? []), words.join(' ')]);
  }
  const many = [...by].filter(([, all]) => all.length > 1).sort((a, b) => b[1].length - a[1].length);
  if (many.length)
    out.push('', `${what} used for more than one person:`, ...many.map(([k, all]) => `  ${k} ×${all.length}: ${all.join(', ')}`));
};
repeated((w) => w[0], 'First names');
repeated((w) => w[w.length - 1], 'Surnames');

console.log(out.join('\n'));
