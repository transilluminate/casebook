/**
 * Where to report something clinically wrong in a case. The repository and its issues are public, which the form says
 * before anybody types: nothing about a real patient belongs there.
 */
import type { CaseFile } from '../manifest.ts';

export const ISSUES = 'https://github.com/transilluminate/casebook/issues/new';

/** A new issue with the case already filled in, so nobody has to go and find its number. */
export function reportHref(file: Pick<CaseFile, 'id' | 'title'>): string {
  const q = new URLSearchParams({
    template: 'inaccuracy.yml',
    title: `Case ${file.id}: `,
    case: `${file.id}, “${file.title}”`,
  });
  return `${ISSUES}?${q}`;
}
