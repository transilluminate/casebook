// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
// Showcase: non-clinical. The record of what the patient takes, changed by the story, and an expert’s plan to compare at the end. Every tag: pnpm tags.

VAR tier = "core"
VAR tier_level = 2

-> start

=== start ===
# stage: History
Its care record is taped to the back. # medicines
The cleaner mentions she has been running vinegar through it on Fridays. It isn't on the record. # found: White vinegar, one cup every Friday
# stage: Decision
* [Stop the vinegar, hold the milk cleaner, change the filter more often, and book a service visit] -> sorted
* [Leave it all as it is] -> left

=== sorted ===
# stage: Prescribing
# stop: White vinegar
# hold: Milk system cleaner
# change: Water filter, every month
# start: Service visit, every 6 months by Estates
Each change shows in the case notes: open them to see what is new, stopped, held and changed.
* [See how it goes] -> done

=== left ===
# stage: Outcome
# timeskip: A month later
Another seal perishes on the Friday vinegar, and the machine leaks across the worktop.
# outcome: harm
-> debrief

=== done ===
# stage: Outcome
# timeskip: A month later
It makes a good cup, and its seals have stopped perishing.
# outcome: good
-> debrief

=== debrief ===
# stage: Debrief
What you did, beside an expert's. # compare
How it's made: the care record and the expert's plan are written once for the case. Lines in the story then start, stop, hold or change things, and the case notes keep up.
-> END
