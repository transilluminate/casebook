// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
// Proof of concept for order pads. Fictional patient.

VAR tier = "core"
VAR tier_level = 2

-> arrival

=== arrival ===
# stage: History
# obs: PEF 55% of best
Amir, 34, has asthma. Two days of a cold, then a night of wheeze. After two salbutamol nebulisers he can finish sentences again, and his peak flow has climbed to 55% of his best.
# stage: Decision
He is well enough to go home with a course of oral steroid.
* [Prescribe it] -> pad

=== pad ===
# stage: Prescribing
Choose from the ready-made prescriptions, as on the ward system. # prescribe: steroid
* [Issue it # rx: right] -> right
* [Issue it # rx: other-indication] -> copd
* [Issue it # rx: other] -> other

=== right ===
# stage: Outcome
An asthma attack's course, at an asthma attack's dose. He goes home with an inhaler check booked.
# outcome: good
-> debrief

=== copd ===
# stage: Outcome
That one was written for a COPD exacerbation. On a busy system it sits right beside the asthma one, and it is an easy slip: the dose is lower than an asthma attack calls for.
# outcome: partial
-> debrief

=== other ===
# stage: Outcome
Not the order an asthma attack calls for.
# outcome: partial
-> debrief

=== debrief ===
# stage: Debrief
Ready-made prescriptions save typing, but each was written for one indication. Read which one before you pick it.
-> END
