/**
 * A case's differential (differentials: in case.yaml) with its questions, their answers and what each is worth
 * (content/findings.yaml): what the player reads. Checked first, by checks/differentials.ts.
 */
import type { Differential, FindingShift, PatientAnswer } from '../../engine/src/manifest.ts';
import type { CaseYaml, FindingsYaml } from './schemas.ts';

/** The tags that draw on one: each names it. */
export const DIFFERENTIAL_TAGS: ReadonlySet<string> = new Set(['stand', 'gather', 'commit', 'trail', 'reasoning']);

type Figure = FindingsYaml[string]['answers'][string]['shifts'][string];

/** A range across studies has no middle to draw, so it is drawn at its end nearer 1: at least this much. */
export function shiftOf(f: Figure): FindingShift {
  const { ref, where } = f;
  if ('range' in f) {
    const [low, high] = f.range;
    const lr = low <= 1 && high >= 1 ? 1 : low > 1 ? low : high;
    return { lr, low, high, spread: 'range', ref, where };
  }
  return { lr: f.lr, low: f.ci[0], high: f.ci[1], spread: 'ci', ref, where };
}

const mapValues = <A, B>(o: Record<string, A>, f: (a: A) => B): Record<string, B> =>
  Object.fromEntries(Object.entries(o).map(([k, v]) => [k, f(v)]));

export function resolveDifferential(
  d: CaseYaml['differentials'][string],
  library: FindingsYaml,
  conditions: Record<string, string>,
): Differential {
  const asked = Object.keys(Object.values(d.patients)[0] ?? {});
  return {
    title: d.title,
    looks: d.looks,
    diagnoses: [d.unsure, ...d.diagnoses.filter((id) => id !== d.unsure)].map((id) => ({
      id,
      name: conditions[id] ?? id,
      dangerous: d.dangerous.includes(id),
    })),
    unsure: d.unsure,
    questions: asked.flatMap((id) => {
      const q = library[id];
      if (!q) return [];
      // Only what bears on these diagnoses.
      const answers = mapValues(q.answers, (a) => ({
        name: a.name,
        shifts: mapValues(Object.fromEntries(Object.entries(a.shifts).filter(([c]) => d.diagnoses.includes(c))), shiftOf),
      }));
      return [{ id, how: q.how, ask: q.ask, given: d.given.includes(id), answers }];
    }),
    tests: Object.entries(d.tests).map(([id, t]) => ({ id, ...t })),
    patients: mapValues(d.patients, (p) =>
      mapValues(p, (a): PatientAnswer => ({
        answer: a.answer,
        result: a.result ?? '',
        history: a.history ?? null,
        obs: a.obs ?? null,
      })),
    ),
    settled: d.settled,
    model: d.model,
  };
}
