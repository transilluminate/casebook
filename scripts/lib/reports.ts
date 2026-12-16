/**
 * Turns a report's YAML into what the player shows: names, units, ranges and flags, all worked out here
 * so the player only lays them out. Pure, so it is tested directly (tests/validator/reports.test.ts).
 */
import { micromark } from 'micromark';
import type { Flag, Patient, Report, ResultRow } from '../../engine/src/manifest.ts';
import type { RangesYaml, ReportYaml } from './schemas.ts';

/** Fictional sites only, so a report can never pass for a real trust's or practice's. */
export const SITES = {
  hospital: 'Casebook General Hospital',
  practice: 'Casebook Health Centre',
} as const;

export interface Resolved {
  report: Report;
  /** Row keys that are neither in content/ranges.yaml nor defined in the row. */
  unknownTests: string[];
  /** content/ranges.yaml ids this report shows a range from that nobody has reviewed yet. */
  unreviewedRanges: string[];
}

interface Range {
  low: number | null;
  high: number | null;
  normal: string[] | null;
}

export function resolveReport(raw: ReportYaml, ranges: RangesYaml, patient: Patient | null): Resolved {
  const base = { title: raw.title, taken: raw.taken ?? null, from: `${SITES[raw.from]} · ${raw.department}` };
  const unknownTests: string[] = [];
  const unreviewedRanges = new Set<string>();

  if (raw.kind === 'text') {
    // micromark escapes raw HTML by default, so a report cannot inject markup.
    return { report: { ...base, kind: 'text', html: micromark(raw.body) }, unknownTests, unreviewedRanges: [] };
  }

  if (raw.kind === 'micro') {
    const drugs = [...new Set(raw.organisms.flatMap((o) => Object.keys(o.sensitivities)))];
    return {
      report: {
        ...base,
        kind: 'micro',
        specimen: raw.specimen,
        microscopy: Object.entries(raw.microscopy),
        organisms: raw.organisms.map((o) => ({ name: o.name, count: o.count ?? null })),
        sensitivities: drugs.map((drug) => ({ drug, results: raw.organisms.map((o) => o.sensitivities[drug] ?? '') })),
        comment: raw.comment ?? null,
      },
      unknownTests,
      unreviewedRanges: [],
    };
  }

  const sections = Object.entries(raw.sections).map(([name, rows]) => ({
    name,
    rows: Object.entries(rows).flatMap(([key, row]): ResultRow[] => {
      const r = typeof row === 'object' ? row : { value: row };
      const std = ranges[key];
      const defines = r.low !== undefined || r.high !== undefined || r.normal !== undefined;
      if (!std && !defines && r.unit === undefined) {
        unknownTests.push(key);
        return [];
      }
      let range: Range = { low: null, high: null, normal: null };
      if (defines) {
        range = { low: r.low ?? null, high: r.high ?? null, normal: r.normal ?? null };
      } else if (std) {
        const sexed = patient?.sex ? std[patient.sex] : undefined;
        range = {
          low: sexed ? sexed[0] : (std.low ?? null),
          high: sexed ? sexed[1] : (std.high ?? null),
          normal: std.normal ?? null,
        };
        if (std.reviewed_on === null && (range.low !== null || range.high !== null || range.normal)) unreviewedRanges.add(key);
      }
      const dp = r.dp ?? std?.dp;
      return [
        {
          name: r.name ?? std?.name ?? key,
          value: format(r.value, dp),
          flag: r.flag !== undefined ? r.flag || null : flagOf(r.value, range),
          unit: r.unit ?? std?.unit ?? '',
          range: rangeText(range, dp),
          rangeOverridden: Boolean(std && defines),
          was: r.was === undefined ? null : format(r.was, dp),
          wasFlag: r.was === undefined ? null : flagOf(r.was, range),
        },
      ];
    }),
  }));

  return {
    report: { ...base, kind: 'results', wasTaken: raw.was_taken ?? null, sections },
    unknownTests,
    unreviewedRanges: [...unreviewedRanges],
  };
}

/** Numbers get the test's decimal places; text is shown exactly as written. */
export function format(value: number | string, dp: number | undefined): string {
  return typeof value === 'number' && dp !== undefined ? value.toFixed(dp) : String(value);
}

export function flagOf(value: number | string, range: Range): Flag | null {
  const n = typeof value === 'number' ? value : /^-?\d+(\.\d+)?$/.test(value.trim()) ? Number(value) : NaN;
  if (!Number.isNaN(n)) {
    if (range.high !== null && n > range.high) return 'H';
    if (range.low !== null && n < range.low) return 'L';
    return null;
  }
  if (range.normal && !range.normal.some((ok) => ok.toLowerCase() === String(value).trim().toLowerCase())) return 'A';
  return null;
}

function rangeText({ low, high, normal }: Range, dp: number | undefined): string {
  const f = (n: number) => format(n, dp);
  if (low !== null && high !== null) return `${f(low)}–${f(high)}`;
  if (high !== null) return `<${f(high)}`;
  if (low !== null) return `>${f(low)}`;
  return normal ? normal.join(' or ') : '';
}
