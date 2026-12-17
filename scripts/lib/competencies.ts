/**
 * The ten competencies of the RPS Competency Framework for All Prescribers (2021), as cases cite them in case.yaml
 * (`competencies: [RPS-4]`). The names are the framework's own headings, checked against its page on 2026-12-17:
 * https://www.rpharms.com/resources/frameworks/prescribing-competency-framework/competency-framework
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

/** In the framework's order: RPS-2 before RPS-10. */
export const byNumber = (a: string, b: string) =>
  Number(a.replace(/\D/g, '')) - Number(b.replace(/\D/g, '')) || a.localeCompare(b);
