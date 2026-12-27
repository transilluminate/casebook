/**
 * The frameworks cases cite in case.yaml (`competencies: [RPS-7.2]`), and the pathway summary names: the RPS Competency
 * Framework for All Prescribers, for prescribing, and the RCEM curriculum, for emergency medicine. A case cites the one
 * its learners are assessed on, or both. Another is one more entry in FRAMEWORKS, and one more id in FRAMEWORK_IDS
 * (engine/src/manifest.ts); its codes start with its own prefix, so a code always says which framework it is from.
 *
 * A code is a prefix, then the framework's own code, unchanged: a competency (`RPS-7`), one of its numbered statements
 * (`RPS-7.2`), or a syllabus item or outcome (`RCEM-NepC3`, `RCEM-SLO3`). Only names, and how many statements each has:
 * the statements' words are the framework's own, so the summary names the number and links to the framework.
 */
import type { FrameworkId } from '../../engine/src/manifest.ts';

export interface Framework {
  /** What codes start with: `RPS` in `RPS-7.2`, `RCEM` in `RCEM-NepC3`. */
  prefix: string;
  name: string;
  /** Who published it, and when: shown with its name. */
  citation: string;
  /** Where the statements are written out. */
  url: string;
  /** Each by the framework's own code, with its name, and how many numbered statements it has, if any (7.1 to 7.6: 6). */
  competencies: Record<string, { name: string; statements?: number }>;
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
  /**
   * Only the items a case cites: add one when a case needs it, with its name from the curriculum's own table (v1.5,
   * p59 to 68). The names and pages here were read there on 2026-12-27, and the same codes and names are in RCEM's
   * curriculum for advanced clinical practitioners (Adult, 2nd edition, 2025: outcomes p8, items p34, 37 and 40).
   * - Cite what every learner has to do, whichever way the case goes: an arrest only some of them reach doesn't count.
   * - Cite the closest item. High potassium is an electrolyte disorder; heart block, an arrhythmia.
   * - Some things are two items, as a presentation (P) and as a condition (C), or in two systems: cite both.
   * - The outcomes are RCEM's SLOs. ACCS numbers its own differently from 5 on, and has no item codes.
   */
  rcem: {
    prefix: 'RCEM',
    name: 'Emergency Medicine Curriculum',
    citation:
      'Royal College of Emergency Medicine, 2021, version 1.5, August 2025; its curriculum for advanced clinical practitioners uses the same codes',
    url: 'https://rcemcurriculum.co.uk/the-syllabus/',
    competencies: {
      // The outcomes (p15), then the items in the tables' order.
      SLO1: {
        name: 'Care for physiologically stable adult patients presenting to acute care across the full range of complexity',
      },
      SLO3: {
        name: 'Identify sick adult patients, be able to resuscitate and stabilise and know when it is appropriate to stop',
      },
      RP5: { name: 'Respiratory failure' }, // p59
      RP7: { name: 'Shock' }, // p59
      CP1: { name: 'Chest pain' }, // p59
      CC3: { name: 'Arrhythmias' }, // p59
      NepP1: { name: 'Electrolyte disorders' }, // p63
      NepC3: { name: 'Electrolyte disorders' }, // p63
      NepC5: { name: 'Renal replacement therapy' }, // p63
      ResP1: { name: 'Chest pain' }, // p66
      ResC1: { name: 'Asthma' }, // p66
    },
  },
};

const ids = Object.keys(FRAMEWORKS) as FrameworkId[];

export interface ParsedCompetency {
  framework: FrameworkId;
  /** `RPS-7`, `RCEM-NepC3` */
  competency: string;
  /** The framework's own code: `7`, `NepC3` */
  item: string;
  /** `7.2`, or null for the competency whole. */
  statement: string | null;
}

/** `RPS-7.2`: framework rps, competency RPS-7, statement 7.2. Null if no framework has such a code. */
export function parseCompetency(code: string): ParsedCompetency | null {
  const m = /^([A-Z]+)-([A-Za-z]*[1-9]\d?)(?:\.([1-9]\d?))?$/.exec(code);
  const framework = ids.find((id) => FRAMEWORKS[id].prefix === m?.[1]);
  if (!m || !framework) return null;
  const item = m[2]!;
  if (!Object.hasOwn(FRAMEWORKS[framework].competencies, item)) return null;
  const { statements = 0 } = FRAMEWORKS[framework].competencies[item]!;
  const competency = `${m[1]}-${item}`;
  if (m[3] === undefined) return { framework, competency, item, statement: null };
  return Number(m[3]) <= statements ? { framework, competency, item, statement: `${item}.${m[3]}` } : null;
}

/** Every code there is, for a fix: "RPS-7 Prescribe safely (7.1 to 7.6)", "RCEM-ResC1 Asthma". */
export const allCodes = () =>
  ids.flatMap((id) =>
    Object.entries(FRAMEWORKS[id].competencies).map(
      ([item, c]) => `${FRAMEWORKS[id].prefix}-${item} ${c.name}${c.statements ? ` (${item}.1 to ${item}.${c.statements})` : ''}`,
    ),
  );
