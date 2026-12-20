// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
// Proof of concept for order pads: the same ready-made prescriptions, judged against this patient's weight.

VAR tier = "core"
VAR tier_level = 2

-> arrival

=== arrival ===
# stage: History
# obs: Weight 44 kg
Iris, 88, fell at home and broke her wrist. It is in plaster now, and it aches. The drug chart says she weighs 44 kg.
# stage: Decision
She would like something regular for the pain.
* [Prescribe it] -> pad

=== pad ===
# stage: Prescribing
Choose from the ready-made prescriptions, as on the ward system. # prescribe: pain
* [Issue it # rx: right] -> right
* [Issue it # rx: too-much] -> too_much
* [Issue it # rx: other] -> other

=== right ===
# stage: Outcome
A dose for her weight. Her pain settles, and she sleeps.
# outcome: good
-> debrief

=== too_much ===
# stage: Outcome
More than her weight allows. She weighs 44 kg, and under 50 kg the dose goes by weight, not the usual adult dose.
# outcome: harm
-> debrief

=== other ===
# stage: Outcome
Not the order her weight calls for.
# outcome: partial
-> debrief

=== debrief ===
# stage: Debrief
The usual adult dose assumes an adult of usual weight. Under 50 kg, the dose goes by weight.
-> END
