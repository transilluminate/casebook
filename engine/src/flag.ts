/** Whether a result is out of its teaching range (content/ranges.yaml): reports as they are built, `# labs:` as told. */
import type { Flag } from './manifest.ts';

export interface Range {
  low: number | null;
  high: number | null;
  normal: string[] | null;
}

export function flagOf(value: number | string, range: Range): Flag | null {
  const n = typeof value === 'number' ? value : /^-?\d+(\.\d+)?$/.test(value.trim()) ? Number(value) : NaN;
  if (!Number.isNaN(n)) {
    // Two-sided ranges include their ends (3.5–5.0). One-sided ones read as written: <5 means 5 is high, >60 means 60 is low.
    const both = range.low !== null && range.high !== null;
    if (range.high !== null && (both ? n > range.high : n >= range.high)) return 'H';
    if (range.low !== null && (both ? n < range.low : n <= range.low)) return 'L';
    return null;
  }
  if (range.normal && !range.normal.some((ok) => ok.toLowerCase() === String(value).trim().toLowerCase())) return 'A';
  return null;
}
