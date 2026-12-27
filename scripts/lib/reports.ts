/**
 * Turns a report's YAML into what the player shows: names, units, ranges and flags, all worked out here
 * so the player only lays them out. Pure, so it is tested directly (tests/validator/reports.test.ts).
 */
import { authoredHtml } from './markdown.ts';
import { flagOf, type Range } from '../../engine/src/flag.ts';
import { SITES, type Report, type ResultRow } from '../../engine/src/manifest.ts';
import type { RangesYaml, ReportYaml } from './schemas.ts';

export interface Resolved {
  report: Report;
  /** Row keys that are neither in content/ranges.yaml nor defined in the row. */
  unknownTests: string[];
}

export function resolveReport(raw: ReportYaml, ranges: RangesYaml): Resolved {
  const base = {
    title: raw.title,
    taken: raw.taken ?? null,
    from: `${SITES[raw.from]} · ${raw.department}`,
    predict: raw.predict ? { ...raw.predict, why: raw.predict.why ?? null } : null,
  };
  const unknownTests: string[] = [];

  if (raw.kind === 'text') {
    return { report: { ...base, kind: 'text', html: authoredHtml(raw.body) }, unknownTests };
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
        range = { low: std.low ?? null, high: std.high ?? null, normal: std.normal ?? null };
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
  };
}

/** Numbers get the test's decimal places; text is shown exactly as written. */
export function format(value: number | string, dp: number | undefined): string {
  return typeof value === 'number' && dp !== undefined ? value.toFixed(dp) : String(value);
}

function rangeText({ low, high, normal }: Range, dp: number | undefined): string {
  const f = (n: number) => format(n, dp);
  if (low !== null && high !== null) return `${f(low)}–${f(high)}`;
  if (high !== null) return `<${f(high)}`;
  if (low !== null) return `>${f(low)}`;
  return normal ? normal.join(' or ') : '';
}
