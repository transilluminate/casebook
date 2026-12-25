// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
// Proof of concept for infusions: a bag run in over minutes, then one that keeps running at a rate.

VAR tier = "core"
VAR tier_level = 2

-> arrival

=== arrival ===
# stage: History
# obs: Weight 60 kg
Rosa, 31, has life-threatening asthma, and nebulisers have not been enough. She weighs 60 kg.
# stage: Decision
You decide on magnesium.
* [Prescribe it] -> magnesium

=== magnesium ===
# stage: Prescribing
Write up the magnesium. # prescribe: magnesium
* [Issue it # rx: magnesium-right] -> salbutamol
* [Issue it # rx: magnesium-fast] -> fast
* [Issue it # rx: magnesium-other] -> other

=== salbutamol ===
# stage: Prescribing
The magnesium runs in. She is barely moving air now, so the nebulisers aren't getting in either. Write up salbutamol as an infusion. # prescribe: salbutamol
* [Issue it # rx: salbutamol-right] -> right
* [Issue it # rx: salbutamol-over] -> over
* [Issue it # rx: salbutamol-other] -> other

=== right ===
# stage: Outcome
The pump starts, at a rate for her.
# outcome: good
-> debrief

=== fast ===
# stage: Outcome
It goes in too fast. She flushes, and her blood pressure falls.
# outcome: harm
-> debrief

=== over ===
# stage: Outcome
Her heart races, and her hands shake too much to hold the mask.
# outcome: harm
-> debrief

=== other ===
# stage: Outcome
The nurse can't run it as it is written.
# outcome: partial
-> debrief

=== debrief ===
# stage: Debrief
The dose is what is in the bag. What reaches her each minute depends on how fast it runs.
-> END
