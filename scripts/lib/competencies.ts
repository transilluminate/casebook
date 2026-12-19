/**
 * The ten competencies of the RPS Competency Framework for All Prescribers (2021), as cases cite them in case.yaml:
 * a competency (`RPS-7`) or one of its numbered statements (`RPS-7.2`). The names are the framework's own headings,
 * checked against its page on 2026-12-17; the statement counts on 2026-12-19. The RPS is now the Royal College of
 * Pharmacy, and the page has moved: FRAMEWORK_URL in engine/src/Summary.tsx.
 */

export const COMPETENCIES: Record<string, string> = {
  'RPS-1': 'Assess the patient',
  'RPS-2': 'Identify evidence-based treatment options available for clinical decision making',
  'RPS-3': 'Present options and reach a shared decision',
  'RPS-4': 'Prescribe',
  'RPS-5': 'Provide information',
  'RPS-6': 'Monitor and review',
  'RPS-7': 'Prescribe safely',
  'RPS-8': 'Prescribe professionally',
  'RPS-9': 'Improve prescribing practice',
  'RPS-10': 'Prescribe as part of a team',
};

/**
 * How many numbered statements each competency has: 1.1 to 1.14, and so on. Only the numbers: the statements' words
 * are the framework's own, so the summary names the statement and links to the framework.
 */
export const STATEMENTS: Record<string, number> = {
  'RPS-1': 14,
  'RPS-2': 10,
  'RPS-3': 6,
  'RPS-4': 14,
  'RPS-5': 5,
  'RPS-6': 4,
  'RPS-7': 6,
  'RPS-8': 6,
  'RPS-9': 7,
  'RPS-10': 4,
};

/** `RPS-7.2`: competency RPS-7, statement 7.2. `RPS-7`: the competency, no statement. Null if the framework has no such code. */
export function parseCompetency(code: string): { competency: string; statement: string | null } | null {
  const m = /^(RPS-([1-9]\d?))(?:\.([1-9]\d?))?$/.exec(code);
  if (!m || !COMPETENCIES[m[1]!]) return null;
  if (m[3] === undefined) return { competency: m[1]!, statement: null };
  return Number(m[3]) <= STATEMENTS[m[1]!]! ? { competency: m[1]!, statement: `${m[2]}.${m[3]}` } : null;
}

/** In the framework's order: RPS-2 before RPS-10. */
export const byNumber = (a: string, b: string) =>
  Number(a.replace(/\D/g, '')) - Number(b.replace(/\D/g, '')) || a.localeCompare(b);
