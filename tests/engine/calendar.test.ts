import { describe, expect, it } from 'vitest';
import { calendarFile, later } from '../../engine/src/calendar.ts';

describe('later', () => {
  it('adds days and months', () => {
    expect(later('2026-12-20', { days: 7 })).toBe('2026-12-27');
    expect(later('2026-12-20', { months: 3 })).toBe('2027-03-20');
    expect(later('2027-12-16', { days: -30 })).toBe('2027-11-16');
  });
  it('keeps a month on from the 31st within the next month', () => {
    expect(later('2027-01-31', { months: 1 })).toBe('2027-02-28');
    expect(later('2028-01-31', { months: 1 })).toBe('2028-02-29');
  });
});

describe('calendarFile', () => {
  const reminder = {
    date: '2027-01-20',
    title: 'Come back to Anticoagulation; part 1, (Casebook)',
    description: 'Try the exam practice first.\nThen the rest.',
    url: 'https://example.org/casebook/v1/prescribing/anticoagulation/?case=practice',
  };
  const file = calendarFile([reminder, { ...reminder, date: '2027-03-20', uid: 'fixed' }], new Date('2026-12-20T10:00:00Z'));
  const lines = file.split('\r\n');

  it('writes all-day events with an alert at nine', () => {
    expect(lines[0]).toBe('BEGIN:VCALENDAR');
    expect(file.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(lines).toContain('DTSTART;VALUE=DATE:20270120');
    expect(lines).toContain('DTEND;VALUE=DATE:20270121');
    expect(lines).toContain('TRIGGER;RELATED=START:PT9H');
    expect(lines).toContain('DTSTAMP:20261220T100000Z');
    expect(file.endsWith('END:VCALENDAR\r\n')).toBe(true);
  });

  it('escapes text and folds long lines', () => {
    expect(lines).toContain('SUMMARY:Come back to Anticoagulation\\; part 1\\, (Casebook)');
    expect(lines.every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
    const unfolded = file.replace(/\r\n /g, '');
    expect(unfolded).toContain(`DESCRIPTION:Try the exam practice first.\\nThen the rest.\\n\\n${reminder.url}`);
  });

  it('keeps a given uid, so opening the file again updates the event', () => {
    expect(lines).toContain('UID:fixed@casebook');
  });

  it('never folds inside a character', () => {
    const long = calendarFile([{ ...reminder, title: 'é'.repeat(100) }]);
    expect(long).not.toContain('\uFFFD');
    const summary = long.replace(/\r\n /g, '').match(/SUMMARY:(.*)/)![1];
    expect(summary).toBe('é'.repeat(100));
  });
});
