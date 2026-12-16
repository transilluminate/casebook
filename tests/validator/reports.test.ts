/** Reports: ranges, flags and layout data are worked out at build time (scripts/lib/reports.ts). */
import { describe, expect, it } from 'vitest';
import type { Report } from '../../engine/src/manifest.ts';
import { resolveReport } from '../../scripts/lib/reports.ts';
import type { RangesYaml, ReportYaml } from '../../scripts/lib/schemas.ts';
import { reportSchema } from '../../scripts/lib/schemas.ts';

const RANGES: RangesYaml = {
  potassium: { name: 'Potassium', unit: 'mmol/L', low: 3.5, high: 5.0, dp: 1 },
  crp: { name: 'CRP', unit: 'mg/L', high: 5, dp: 0 },
  egfr: { name: 'eGFR', unit: 'mL/min/1.73m²', low: 60, dp: 0 },
  nitrites: { name: 'Nitrites', unit: '', normal: ['Negative'] },
};

const results = (sections: Record<string, Record<string, unknown>>, extra = {}) =>
  reportSchema.parse({ kind: 'results', title: 'Bloods', sections, ...extra }) as ReportYaml;
const rows = (r: Report) => (r.kind === 'results' ? r.sections.flatMap((s) => s.rows) : []);

describe('resolveReport', () => {
  it('fills in names, units and ranges, prints the decimal places, and flags', () => {
    const { report } = resolveReport(results({ 'U&E': { potassium: { value: 5.9, was: 4 } } }), RANGES);
    expect(rows(report)[0]).toEqual({
      name: 'Potassium',
      value: '5.9',
      flag: 'H',
      unit: 'mmol/L',
      range: '3.5–5.0',
      rangeOverridden: false,
      was: '4.0',
      wasFlag: null,
    });
    expect(report.from).toBe('Casebook General Hospital · Pathology');
  });

  it('includes the ends of a two-sided range, and reads one-sided ranges as written', () => {
    const flag = (test: string, value: number) => rows(resolveReport(results({ X: { [test]: value } }), RANGES).report)[0]!.flag;
    expect([flag('potassium', 3.5), flag('potassium', 5.0), flag('potassium', 5.1)]).toEqual([null, null, 'H']);
    expect([flag('crp', 4), flag('crp', 5)]).toEqual([null, 'H']); // <5
    expect([flag('egfr', 61), flag('egfr', 60)]).toEqual([null, 'L']); // >60
  });

  it('flags text results that are not the normal one, whatever the case', () => {
    const { report } = resolveReport(results({ Dip: { nitrites: 'Positive' } }), RANGES);
    expect(rows(report)[0]).toMatchObject({ flag: 'A', range: 'Negative' });
    const ok = resolveReport(results({ Dip: { nitrites: 'negative' } }), RANGES).report;
    expect(rows(ok)[0]!.flag).toBeNull();
  });

  it('marks a range the case sets for a standard test, and lets a row force its flag', () => {
    const { report } = resolveReport(
      results({ X: { potassium: { value: 5.5, high: 6 }, egfr: { value: '>90', flag: 'L' } } }),
      RANGES,
    );
    expect(rows(report)[0]).toMatchObject({ range: '<6.0', rangeOverridden: true, flag: null });
    expect(rows(report)[1]).toMatchObject({ value: '>90', flag: 'L' });
  });

  it('reports unknown tests', () => {
    expect(resolveReport(results({ X: { sodum: 140, potassium: 4 } }), RANGES).unknownTests).toEqual(['sodum']);
  });

  it('lays microbiology sensitivities out as antibiotic rows by organism columns', () => {
    const raw = reportSchema.parse({
      kind: 'micro',
      title: 'Urine culture',
      specimen: 'MSU',
      organisms: [
        { name: 'E. coli', sensitivities: { Nitrofurantoin: 'S', Trimethoprim: 'R' } },
        { name: 'Klebsiella', sensitivities: { Trimethoprim: 'S' } },
      ],
    });
    const { report } = resolveReport(raw, RANGES);
    expect(report).toMatchObject({
      from: 'Casebook General Hospital · Microbiology',
      sensitivities: [
        { drug: 'Nitrofurantoin', results: ['S', ''] },
        { drug: 'Trimethoprim', results: ['R', 'S'] },
      ],
    });
  });

  it('renders text reports from Markdown with raw HTML escaped', () => {
    const raw = reportSchema.parse({
      kind: 'text',
      title: 'ECG',
      department: 'ECG',
      from: 'practice',
      body: 'QTc **480** ms <script>x</script>',
    });
    const { report } = resolveReport(raw, RANGES);
    expect(report.from).toBe('Casebook Health Centre · ECG');
    expect(report.kind === 'text' && report.html).toContain('<strong>480</strong>');
    expect(report.kind === 'text' && report.html).not.toContain('<script>');
  });
});
