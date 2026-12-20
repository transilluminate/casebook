/**
 * Calendar reminders as a file the reader saves and opens (iCalendar, RFC 5545): nothing is sent anywhere, and no
 * account is needed. Each reminder is an all-day event, with an alert at 9 in the morning.
 */

export interface Reminder {
  /** The day, as YYYY-MM-DD. */
  date: string;
  title: string;
  description: string;
  url: string;
  /** The same uid for the same reminder, so opening the file again updates the event rather than adding another. */
  uid?: string;
}

/** A date as YYYY-MM-DD, by the reader's own calendar. */
export function isoDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Days or months on from a YYYY-MM-DD date. A month on from 31 January is the last day of February. */
export function later(date: string, { days = 0, months = 0 }: { days?: number; months?: number }): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const last = new Date(y, m - 1 + months + 1, 0).getDate();
  const out = new Date(y, m - 1 + months, Math.min(d, last));
  out.setDate(out.getDate() + days);
  return isoDate(out);
}

/** Commas, semicolons, backslashes and new lines are escaped in iCalendar text. */
const text = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, '\\n');

/** Lines over 75 bytes fold onto the next, which starts with a space; never inside a character. */
function fold(line: string): string {
  const bytes = (s: string) => new TextEncoder().encode(s).length;
  const parts: string[] = [];
  let part = '';
  for (const ch of line) {
    if (bytes(part + ch) > (parts.length ? 74 : 75)) {
      parts.push(part);
      part = '';
    }
    part += ch;
  }
  parts.push(part);
  return parts.join('\r\n ');
}

const compact = (date: string) => date.replaceAll('-', '');

export function calendarFile(reminders: Reminder[], now = new Date()): string {
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Casebook//Reminders//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    ...reminders.flatMap((r, i) => [
      'BEGIN:VEVENT',
      `UID:${r.uid ?? `${stamp}-${i}-${compact(r.date)}`}@casebook`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${compact(r.date)}`,
      `DTEND;VALUE=DATE:${compact(later(r.date, { days: 1 }))}`,
      `SUMMARY:${text(r.title)}`,
      `DESCRIPTION:${text(`${r.description}\n\n${r.url}`)}`,
      `URL:${r.url}`,
      'TRANSP:TRANSPARENT',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${text(r.title)}`,
      'TRIGGER;RELATED=START:PT9H',
      'END:VALARM',
      'END:VEVENT',
    ]),
    'END:VCALENDAR',
  ];
  return lines.map(fold).join('\r\n') + '\r\n';
}

/** Hands the file to the browser to save; the reader opens it to add the reminders to their calendar. */
export function saveCalendar(name: string, reminders: Reminder[]) {
  const url = URL.createObjectURL(new Blob([calendarFile(reminders)], { type: 'text/calendar;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name}.ics`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** A date written out, as "14 March 2027". */
export const longDate = (date: string) =>
  new Date(`${date}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
