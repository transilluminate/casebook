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
Made with: a list in the case's sources/ folder (a handover, a day's visits or a bedboard), with the list and pick tags. Anything on it can be out of date: the ending names what was, who wrote it, and when.
-> END
