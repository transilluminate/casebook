// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
// Showcase: non-clinical. A pad to write on, whose outcomes the story follows. Every tag: pnpm tags.

VAR tier = "core"
VAR tier_level = 2

-> start

=== start ===
# stage: Prescribing
Write up its descale. Check the allergies first. # prescribe: descale
* [Issue it # rx: vinegar] -> vinegar
* [Issue it # rx: tablets] -> tablets
* [Issue it # rx: foam] -> foam

=== vinegar ===
# stage: Outcome
The machine works for one cup, then not at all. Vinegar was on its allergy list.
# outcome: harm
-> debrief

=== tablets ===
# stage: Outcome
Right product, right dose, and the machine coughs back to life.
# outcome: good
-> debrief

=== foam ===
# stage: Outcome
The machine foams like a bubble bath, and keeps foaming.
# outcome: harm
-> debrief

=== debrief ===
# stage: Debrief
How it's made: the pad lists what can be written, and which ending each prescription leads to. The first that matches wins, so the order matters.
-> END
