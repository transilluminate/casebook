/** Dates as YYYY-MM-DD, and the day it is. */
export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function addMonths(iso: string, months: number): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return target.toISOString().slice(0, 10);
}

export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
}

/**
 * CASEBOOK_TODAY=YYYY-MM-DD: check, build or preview as if it were that day, to see what lapses. Every command reads it
 * here, so none can disagree on which cases are withheld. Unset: undefined, and today is today.
 */
export function pretendToday(value = process.env.CASEBOOK_TODAY): string | undefined {
  if (!value) return undefined;
  const date = new Date(`${value}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new Error(`CASEBOOK_TODAY is "${value}": write a date as YYYY-MM-DD, e.g. 2027-01-31`);
  }
  return value;
}
