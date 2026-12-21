/** Reading PTB-XL (scripts/lib/ptbxl.ts), against the invented fixture in tests/fixtures/ptb-xl/. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  downsample,
  leadName,
  parseCsv,
  parseIndex,
  parseMeasures,
  parseStatementList,
  parseStatements,
  parseWfdb,
  search,
} from '../../scripts/lib/ptbxl.ts';
import { ecgUsage } from '../../scripts/lib/ecg-picker.ts';

const fixture = (f: string) => readFileSync(join(import.meta.dirname, '../fixtures/ptb-xl', f));
const records = parseIndex(fixture('ptbxl_database.csv').toString('utf8'));
const statements = parseStatementList(fixture('scp_statements.csv').toString('utf8'));

describe('the PTB-XL index', () => {
  it('reads CSV, with commas and quotes inside quoted fields', () => {
    expect(parseCsv('a,"b, c","say ""hi"""\n1,2,3\n')).toEqual([
      ['a', 'b, c', 'say "hi"'],
      ['1', '2', '3'],
    ]);
  });

  it('reads the statements as written, a Python dict', () => {
    expect(parseStatements("{'AFIB': 100.0, 'SR': 0.0}")).toEqual({ AFIB: 100, SR: 0 });
  });

  it('reads each record: sex, age, who checked it, and its quality notes', () => {
    expect(records.map((r) => [r.id, r.sex, r.age, r.human, r.quality])).toEqual([
      [1, 'F', 300, true, []],
      [2, 'M', 64, true, []],
      [3, 'M', 40, false, ['baseline_drift']],
    ]);
    expect(records[0]!.file).toBe('records500/00000/00001_hr');
  });

  it('knows a rhythm from a diagnosis or a shape', () => {
    expect(statements.map((s) => [s.code, s.kind])).toEqual([
      ['NORM', 'diagnostic'],
      ['LVH', 'diagnostic'],
      ['AFIB', 'rhythm'],
      ['SR', 'rhythm'],
    ]);
  });
});

describe('searching it', () => {
  it('finds a statement, the plainest record first', () => {
    expect(search(records, statements, { code: 'AFIB' }).map((r) => r.id)).toEqual([2, 1]);
  });

  it('keeps to what a person checked, what is certain, and clean traces, when asked', () => {
    expect(search(records, statements, { human: true }).map((r) => r.id)).toEqual([2, 1]);
    expect(search(records, statements, { code: 'LVH', certain: true })).toEqual([]); // 50% likely
    expect(search(records, statements, { code: 'AFIB', certain: true }).map((r) => r.id)).toEqual([2, 1]); // a rhythm
    expect(search(records, statements, { clean: ['baseline_drift'] }).map((r) => r.id)).toEqual([2, 1]);
    expect(search(records, statements, {}).map((r) => r.id)).toEqual([2, 1, 3]);
  });

  it('keeps to an age range and a sex, for pnpm ecg --find (PTB-XL gives 300 for over 89)', () => {
    expect(search(records, statements, { age: [60, null] }).map((r) => r.id)).toEqual([2, 1]);
    expect(search(records, statements, { age: [null, 70] }).map((r) => r.id)).toEqual([2, 3]);
    expect(search(records, statements, { sex: 'M' }).map((r) => r.id)).toEqual([2, 3]);
    expect(search(records, statements, { sex: 'F', age: [90, null] }).map((r) => r.id)).toEqual([1]);
  });
});

describe('its measurements (PTB-XL+)', () => {
  it('keeps rate, PR, QRS, QT and QTc from the 12SL columns, null where none was measured', () => {
    const csv = [
      '\uFEFFP_Area_I,ecg_id,QRS_Dur_Global,QT_Int_Global,QT_IntBazett_Global,PR_Int_Global,HR_Ventr_Global',
      '1.5,7,80.0,404.0,416.0,154.0,64.0',
      '2.5,8,120.0,418.0,466.0,,131.0',
    ].join('\n');
    expect(Object.fromEntries(parseMeasures(csv))).toEqual({
      7: { rate: 64, pr: 154, qrs: 80, qt: 404, qtc: 416 },
      8: { rate: 131, pr: null, qrs: 120, qt: 418, qtc: 466 },
    });
  });

  it('filters by a range, either end open, leaving out what wasn’t measured', () => {
    const measures = new Map([
      [1, { rate: 72, pr: null, qrs: 100, qt: 400, qtc: 440 }],
      [2, { rate: 130, pr: null, qrs: 84, qt: 300, qtc: 442 }],
      [3, { rate: 60, pr: 160, qrs: 90, qt: 400, qtc: 400 }],
    ]);
    const ids = (ranges: Parameters<typeof search>[2]['ranges']) =>
      search(records, statements, { ranges }, measures).map((r) => r.id);
    expect(ids({ rate: [100, null] })).toEqual([2]);
    expect(ids({ rate: [null, 80] })).toEqual([1, 3]);
    expect(ids({ pr: [100, 200] })).toEqual([3]); // AF has no PR
    expect(ids({ qtc: [441, null], qrs: [null, 90] })).toEqual([2]);
    expect(ids({ rate: [null, null] })).toEqual([2, 1, 3]);
  });
});

describe('its signals', () => {
  it('reads WFDB format 16 into microvolts, by lead, named as on an ECG', () => {
    const signal = parseWfdb(fixture('records500/00000/00002_hr.hea').toString('utf8'), fixture('records500/00000/00002_hr.dat'));
    expect(signal.rate).toBe(500);
    expect(Object.keys(signal.leads)).toEqual(['I', 'II', 'III', 'aVR', 'aVL', 'aVF', 'V1', 'V2', 'V3', 'V4', 'V5', 'V6']);
    expect(signal.leads.I!.length).toBe(1000);
    expect(Math.max(...signal.leads.I!)).toBeGreaterThan(900); // the invented R wave: 1 mV
    expect(Math.min(...signal.leads.II!)).toBeLessThan(-500); // and inverted, at 0.6 mV, in the even leads
  });

  it('takes away the baseline and divides by the gain', () => {
    const header = 'x 1 500 2\nx.dat 16 200(10)/mV 16 0 0 0 0 II\n';
    const data = Buffer.alloc(4);
    data.writeInt16LE(10, 0);
    data.writeInt16LE(210, 2);
    expect(parseWfdb(header, data).leads.II).toEqual([0, 1000]);
  });

  it('keeps every other sample to halve the rate', () => {
    expect(downsample({ rate: 500, leads: { II: [1, 2, 3, 4] } }, 250)).toEqual({ rate: 250, leads: { II: [1, 3] } });
    expect(leadName('AVF')).toBe('aVF');
  });
});

describe('the picker’s "used in"', () => {
  it('names the ECG Casebook made of a record, and the cases that show it', () => {
    const ecgs = new Map([
      ['ecg-af', { record: 2758 }],
      ['ecg-af-2', { record: 9 }],
    ]) as unknown as Parameters<typeof ecgUsage>[0]['ecgs'];
    const kase = (id: string, ink: string, isExample = false) =>
      ({ id, isExample, inkSource: ink, meta: { title: `Case ${id}` } }) as unknown as Parameters<
        typeof ecgUsage
      >[0]['cases'][number];
    const used = ecgUsage({
      ecgs,
      cases: [
        kase('a', 'An ECG. # ecg: ecg-af'),
        kase('b', '# ecg: ecg-af-2 # tier: advanced'),
        kase('ex', '# ecg: ecg-af', true),
        // Reused: every case that shows it; one commented out does not.
        kase('c', 'See https://example.org first.\nAnother. # ecg: ecg-af'),
        kase('d', '// # ecg: ecg-af\n/* An ECG. # ecg: ecg-af */'),
      ],
    });
    expect(used.get(2758)).toEqual({
      id: 'ecg-af',
      cases: [
        { id: 'a', title: 'Case a' },
        { id: 'c', title: 'Case c' },
      ],
    });
    expect(used.get(9)).toEqual({ id: 'ecg-af-2', cases: [{ id: 'b', title: 'Case b' }] });
  });
});
