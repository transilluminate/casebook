import { addMonths, daysBetween } from '../dates.ts';
import { EXAMPLES, type Problems } from '../problems.ts';
import type { CaseCheck, Library } from './context.ts';
import { DRAFT_HEADER } from './case-yaml.ts';

const REVIEW_WARNING_DAYS = 30;

/** A review that hasn't happened yet hasn't happened: a mistyped year would keep a case up long after it was due. */
export function checkNotInFuture(
  { today, problems }: { today: string; problems: Problems },
  file: string,
  reviewedOn: string | null | undefined,
) {
  if (!reviewedOn || reviewedOn <= today) return;
  problems.error({
    code: 'reviewed-in-future',
    file,
    message: `reviewed_on is ${reviewedOn}, which is after today (${today})`,
    fix: 'give the day the clinical lead reviewed it',
  });
}

/** When a published case's clinical review is due, or lapsed. */
export function checkReviewDate(k: CaseCheck) {
  const { c, meta, yamlFile, lib } = k;
  const { today, problems } = lib;
  checkNotInFuture(lib, yamlFile, meta?.reviewed_on);
  if (meta?.status === 'published' && meta.reviewed_on) {
    const due = addMonths(meta.reviewed_on, meta.review_interval_months);
    const left = daysBetween(today, due);
    c.review = { due, lapsed: left < 0, dueSoon: left >= 0 && left <= REVIEW_WARNING_DAYS };
    if (c.review.lapsed) {
      problems.warn({
        code: 'review-lapsed',
        file: yamlFile,
        message: `clinical review lapsed on ${due}; the case is withheld from the site until it is re-reviewed`,
        fix: 'review the case against current guidance, then update reviewer and reviewed_on',
      });
    } else if (c.review.dueSoon) {
      problems.warn({
        code: 'review-due',
        file: yamlFile,
        message: `clinical review due on ${due} (${left} days); after that the case is withheld from the site`,
        fix: 'review the case against current guidance, then update reviewer and reviewed_on',
      });
    }
  }
}

/** A learner-formulary medicine says whether its doses have been reviewed, as a case does. */
export function checkMedicineReviews(lib: Library) {
  for (const { file, medicine } of lib.medicines.values()) {
    checkNotInFuture(lib, file, medicine.reviewed_on);
    const hasHeader = (lib.read(file).split('\n')[0] ?? '').includes('UNREVIEWED');
    if (hasHeader !== (medicine.status === 'published')) continue;
    lib.problems.error({
      code: 'draft-header',
      file,
      line: 1,
      message: hasHeader
        ? 'this medicine is published but still opens with the unreviewed warning'
        : `a ${medicine.status} medicine must open with the unreviewed warning`,
      fix: hasHeader ? 'delete the first line, if the clinical lead has reviewed it' : `make the first line: # ${DRAFT_HEADER}`,
      example: EXAMPLES.medicine,
    });
  }
}
