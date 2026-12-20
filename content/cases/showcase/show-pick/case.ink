// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
// Showcase: non-clinical. Ticking what matters, then each option beside an expert’s view. Every tag: pnpm tags.

VAR tier = "core"
VAR tier_level = 2
VAR note_harmful = 0
-> start

=== start ===
# stage: Safety-netting
The machine is out of order until Thursday, and it needs a note. # pick: note
* [Tape it to the machine] -> done

=== done ===
# stage: Outcome
{note_harmful > 0: By lunchtime, someone has crossed out a line of your note, with “NO!” beside it.}
{note_harmful == 0: Nobody touches it until Estates come.}
# outcome: good
-> debrief

=== debrief ===
# stage: Debrief
How it's made: each option has an expert's view and a reason. The story can react to what was ticked, like the crossed-out line if you ticked something harmful.
-> END
