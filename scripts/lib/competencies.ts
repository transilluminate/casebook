/**
 * The competency frameworks cases cite in case.yaml (`competencies: [RPS-7.2]`), and the pathway summary names: for
 * now one, the RPS Competency Framework for All Prescribers. Another (an RCEM curriculum, say) is one more entry in
 * FRAMEWORKS, and one more id in FRAMEWORK_IDS (engine/src/manifest.ts); its codes start with its own prefix, so a
 * code always says which framework it is from.
 *
 * A code is a competency (`RPS-7`) or one of its numbered statements (`RPS-7.2`). Only names and how many statements
 * each has: the statements' words are the framework's own, so the summary names the number and links to the framework.
 */
import type { FrameworkId } from '../../engine/src/manifest.ts';

export interface Framework {
  /** What codes start with: `RPS` in `RPS-7.2`. */
  prefix: string;
  name: string;
  /** Who published it, and when: shown with its name. */
  citation: string;
  /** Where the statements are written out. */
  url: string;
  /** Each competency by number, with its name and how many numbered statements it has (7.1 to 7.6: 6). */
  competencies: Record<number, { name: string; statements: number }>;
}

export const FRAMEWORKS: Record<FrameworkId, Framework> = {
  /**
   * The names are the framework's own headings, checked against its page on 2026-12-17; the statement counts on
   * 2026-12-19. The RPS is now the Royal College of Pharmacy, and the page has moved with it.
   */
  rps: {
    prefix: 'RPS',
    name: 'Competency Framework for All Prescribers',
    citation: 'Royal Pharmaceutical Society, 2021; now the Royal College of Pharmacy',
    url: 'https://www.rcpharm.org/professional-standards/a-competency-framework-for-all-prescribers/',
    competencies: {
      1: { name: 'Assess the patient', statements: 14 },
      2: { name: 'Identify evidence-based treatment options available for clinical decision making', statements: 10 },
      3: { name: 'Present options and reach a shared decision', statements: 6 },
      4: { name: 'Prescribe', statements: 14 },
      5: { name: 'Provide information', statements: 5 },
      6: { name: 'Monitor and review', statements: 4 },
      7: { name: 'Prescribe safely', statements: 6 },
      8: { name: 'Prescribe professionally', statements: 6 },
      9: { name: 'Improve prescribing practice', statements: 7 },
      10: { name: 'Prescribe as part of a team', statements: 4 },
    },
  },
};

const ids = Object.keys(FRAMEWORKS) as FrameworkId[];

export interface ParsedCompetency {
  framework: FrameworkId;
  /** `RPS-7` */
  competency: string;
  /** 7 */
  number: number;
  /** `7.2`, or null for the competency whole. */
  statement: string | null;
}

/** `RPS-7.2`: framework rps, competency RPS-7, statement 7.2. Null if no framework has such a code. */
export function parseCompetency(code: string): ParsedCompetency | null {
  const m = /^([A-Z]+)-([1-9]\d?)(?:\.([1-9]\d?))?$/.exec(code);
  const framework = ids.find((id) => FRAMEWORKS[id].prefix === m?.[1]);
  if (!m || !framework) return null;
  const number = Number(m[2]);
  const c = FRAMEWORKS[framework].competencies[number];
  if (!c) return null;
  const competency = `${m[1]}-${number}`;
  if (m[3] === undefined) return { framework, competency, number, statement: null };
  return Number(m[3]) <= c.statements ? { framework, competency, number, statement: `${number}.${m[3]}` } : null;
}

/** Every code there is, for a fix: "RPS-7 Prescribe safely (7.1 to 7.6)". */
export const allCodes = () =>
  ids.flatMap((id) =>
    Object.entries(FRAMEWORKS[id].competencies).map(
      ([n, c]) => `${FRAMEWORKS[id].prefix}-${n} ${c.name} (${n}.1 to ${n}.${c.statements})`,
    ),
  );
