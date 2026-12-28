/** Where a learner reports something clinically wrong: engine/src/player/report.ts. */
import { describe, expect, it } from 'vitest';
import { reportHref } from '../../engine/src/player/report.ts';

describe('reportHref', () => {
  it('fills in the case, so nobody has to go and find its number', () => {
    const url = new URL(reportHref({ id: '4271', title: 'The second dose' }));
    expect(url.origin + url.pathname).toBe('https://github.com/transilluminate/casebook/issues/new');
    expect(url.searchParams.get('template')).toBe('inaccuracy.yml');
    expect(url.searchParams.get('title')).toBe('Case 4271: ');
    expect(url.searchParams.get('case')).toBe('4271, “The second dose”');
  });

  it('escapes a title that would otherwise break the address', () => {
    const url = new URL(reportHref({ id: '9', title: 'Potassium & co: 10 mg/kg?' }));
    expect(url.searchParams.get('case')).toBe('9, “Potassium & co: 10 mg/kg?”');
  });
});
