/** Reports: ranges, flags and layout data are worked out at build time (scripts/lib/reports.ts). */
import { describe, expect, it } from 'vitest';
import type { Report } from '../../engine/src/manifest.ts';
import { resolveReport } from '../../scripts/lib/reports.ts';
import type { RangesYaml, ReportYaml } from '../../scripts/lib/schemas.ts';
import { reportSchema } from '../../scripts/lib/schemas.ts';

const RANGES: RangesYaml = {
  potassium: { name: 'Potassium', unit: 'mmol/L', low: 3.5, high: 5.3, dp: 1, reviewed_on: '2026-12-16' },
  creatinine: { name: 'Creatinine', unit: 'µmol/L', F: [45, 84], M: [59, 104], dp: 0, reviewed_on: null },
  nitrites: { name: 'Nitrites', unit: '', normal: ['Negative'], reviewed_on: null },
  egfr: { name: 'eGFR', unit: 'mL/min/1.73m²', reviewed_on: null },
};

const results = (sections: Record<string, Record<string, unknown>>, extra = {}) =>
  reportSchema.parse({ kind: 'results', title: 'Bloods', sections, ...extra }) as ReportYaml;
const rows = (r: Report) => (r.kind === 'results' ? r.sections.flatMap((s) => s.rows) : []);

describe('resolveReport', () => {
  it('fills in names, units and ranges, prints the decimal places, and flags', () => {
    const { report } = resolveReport(results({ 'U&E': { potassium: { value: 5.9, was: 4 } } }), RANGES, null);
    expect(rows(report)[0]).toEqual({
      name: 'Potassium',
      value: '5.9',
      flag: 'H',
      unit: 'mmol/L',
      range: '3.5–5.3',
      rangeOverridden: false,
      was: '4.0',
      wasFlag: null,
    });
    expect(report.from).toBe('Casebook General Hospital · Pathology');
  });

  it("uses the patient's sex for sex-specific ranges", () => {
    const raw = results({ 'U&E': { creatinine: 90 } });
    expect(rows(resolveReport(raw, RANGES, { name: 'A', sex: 'F' }).report)[0]).toMatchObject({ range: '45–84', flag: 'H' });
    expect(rows(resolveReport(raw, RANGES, { name: 'A', sex: 'M' }).report)[0]).toMatchObject({ range: '59–104', flag: null });
    expect(rows(resolveReport(raw, RANGES, null).report)[0]).toMatchObject({ range: '', flag: null });
  });

  it('flags text results that are not the normal one, whatever the case', () => {
    const { report } = resolveReport(results({ Dip: { nitrites: 'Positive' } }), RANGES, null);
    expect(rows(report)[0]).toMatchObject({ flag: 'A', range: 'Negative' });
    const ok = resolveReport(results({ Dip: { nitrites: 'negative' } }), RANGES, null).report;
    expect(rows(ok)[0]!.flag).toBeNull();
  });

  it('marks a range the case sets for a standard test, and lets a row force its flag', () => {
    const { report } = resolveReport(
      results({ X: { potassium: { value: 5.5, high: 6 }, egfr: { value: '>90', flag: 'L' } } }),
      RANGES,
      null,
    );
    expect(rows(report)[0]).toMatchObject({ range: '<6.0', rangeOverridden: true, flag: null });
    expect(rows(report)[1]).toMatchObject({ value: '>90', flag: 'L' });
  });

  it('reports unknown tests and ranges nobody has reviewed', () => {
    const r = resolveReport(results({ X: { sodum: 140, creatinine: 70, potassium: 4 } }), RANGES, { name: 'A', sex: 'F' });
    expect(r.unknownTests).toEqual(['sodum']);
    expect(r.unreviewedRanges).toEqual(['creatinine']);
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
    const { report } = resolveReport(raw, RANGES, null);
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
    const { report } = resolveReport(raw, RANGES, null);
    expect(report.from).toBe('Casebook Health Centre · ECG');
    expect(report.kind === 'text' && report.html).toContain('<strong>480</strong>');
    expect(report.kind === 'text' && report.html).not.toContain('<script>');
  });
});
