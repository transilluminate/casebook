// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
// Showcase: non-clinical. A list someone else wrote, choosing who to see first, and finding out what was out of date. Every tag: pnpm tags.

VAR tier = "core"
VAR tier_level = 2

-> start

=== start ===
# stage: History
Estates' jobs for today, typed up last night. # list: jobs
# stage: Decision
Which first? # pick: jobs
* [Go to the staff room] -> machine

=== machine ===
# stage: Outcome
The machine still says DESCALE. Its last descale was in March, whatever the list says. You descale it, and it makes coffee again.
# outcome: good
-> debrief

=== debrief ===
# stage: Debrief
How it's made: the list is a file kept with the case, saying who wrote it and when. Any entry can be marked out of date, with the truth, and the ending names it.
-> END
