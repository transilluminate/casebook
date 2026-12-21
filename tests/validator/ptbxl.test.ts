/** Reading PTB-XL (scripts/lib/ptbxl.ts), against the invented fixture in tests/fixtures/ptb-xl/. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  downsample,
  leadName,
  parseCsv,
  parseIndex,
  parseStatementList,
  parseStatements,
  parseWfdb,
  search,
} from '../../scripts/lib/ptbxl.ts';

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
