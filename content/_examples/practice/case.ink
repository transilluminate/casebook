// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
// The example exam practice: copy it with `pnpm new:case <topic>/<id> --practice`. Every tag: `pnpm tags`.
//
// Exam practice is single-best-answer questions on what a pathway's cases covered, in a # quiz (quizzes: in case.yaml).
// The player offers it after the takeaways, and the check keeps it last in its pathway.
// - Every option gets a why, sourced like the cases: the best answer, and why each other one isn't. Mark the ones that
//   would do harm harmful: true.
// - Where the answer is in the BNF, say what to look up (bnf:), so they practise finding it, as in the exam.
// - No outcome, no referral route, no stages. The quiz's scene needs a choice after it, which appears once they submit.

-> start

=== start ===
Two questions in the style of the exam. Have the BNF open. # quiz: practice
* [Finish] -> finish

=== finish ===
Go back over any you missed: each answer says why.
-> END
