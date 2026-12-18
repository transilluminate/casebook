// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
// The example primer: copy it with `pnpm new:case <topic>/<id> --primer`. Every tag: `pnpm tags`.
//
// A primer is the basics, taught, before the cases: for a learner who has never met the topic. The cases' rules flip:
// - Teach first. One idea per screen, built up step by step on a diagram (`pnpm visuals`; look before making one).
// - Check as you go, answered on the spot. Unlike a case, feedback comes straight away: every option gets the reason,
//   the right answer first, in the same plain way, never "Wrong!".
// - Check yourself at the end with a # quiz (quizzes: in case.yaml): every question on one page, marked together,
//   with why for every option. Its scene needs a choice after it, which appears once they submit.
// - Only what the cases need. Anything deeper goes in a "Why?" aside (# why:) for those who want it, or nowhere.
// - No outcome, no referral route, no stages: those belong to the cases. 15 minutes at most.
// The player adds a "Skip to the cases" link for anyone who knows this already, and ends with "On to the cases".

-> start

=== start ===
You'll meet ramipril in almost every clinic. Five minutes on how it works, so the cases make sense.
Blood pressure has a hormone system behind it. # visual: raas raas
Angiotensin II does the work. It narrows blood vessels, and it tells the kidneys to hold on to salt and water. Both raise blood pressure.
* [Next] -> block

=== block ===
Ramipril is an **ACE inhibitor**. It blocks ACE, the enzyme that makes angiotensin II. # visual: raas ace-inhibitor
_Check yourself._ With less angiotensin II about, what happens to blood pressure?
* [It falls]
    It falls. Both routes ease off: the vessels relax, and the kidneys let go of some salt and water.
* [It rises]
    It falls, in fact. Angiotensin II raises blood pressure, so with less of it, the vessels relax and the kidneys let go of some salt and water.
* [Nothing changes]
    It falls. Angiotensin II was raising it two ways at once, and both ease off without it.
- -> check

=== check ===
Two questions to check yourself, then on to the cases. # quiz: check
* [On to the summary] -> done

=== done ===
That's the basics: one system, one step blocked, two effects eased. The cases build on it.
-> END
