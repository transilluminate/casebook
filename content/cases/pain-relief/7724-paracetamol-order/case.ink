// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
// Proof of concept for order pads: the same ready-made prescriptions, judged against this patient's weight.

VAR tier = "core"
VAR tier_level = 2

-> arrival

=== arrival ===
# stage: History
# obs: Weight 44 kg
Iris, 88, fell at home and broke her wrist. It is in plaster now, and it aches. The drug chart says she weighs 44 kg, and that she finds tablets hard to swallow.
# stage: Decision
She would like something regular for the pain.
* [Prescribe it] -> pad

=== pad ===
# stage: Prescribing
Choose from the ready-made prescriptions, as on the ward system. # prescribe: pain
* [Issue it # rx: right] -> right
* [Issue it # rx: too-much] -> too_much
* [Issue it # rx: tablets] -> tablets
* [Issue it # rx: other] -> other

=== right ===
# stage: Outcome
A dose for her weight. Her pain settles, and she sleeps.
# outcome: good
-> debrief

=== too_much ===
# stage: Outcome
More than her weight allows. She weighs 44 kg: in a frail or small adult, the dose goes by weight, not the usual adult dose.
# outcome: harm
-> debrief

=== tablets ===
# stage: Outcome
The right dose, but as tablets. She can't get them down, and the nurse rings to ask for something she can swallow.
# outcome: partial
-> debrief

=== other ===
# stage: Outcome
Not the order her weight calls for.
# outcome: partial
-> debrief

=== debrief ===
# stage: Debrief
The usual adult dose assumes an adult of usual weight. In Casebook, we reduce the oral dose below 50 kg: often to 500 mg a dose, or by weight (15 mg/kg, as the BNF gives for IV paracetamol under 51 kg). Whichever you use, no more than 60 mg/kg in a day, and never over 2 g: for her, 500 mg four times a day reaches it. And check she can swallow what you prescribe.
-> END
