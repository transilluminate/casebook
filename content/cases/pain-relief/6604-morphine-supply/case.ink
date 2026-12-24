// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
// Proof of concept for a supply pad: morphine, a Schedule 2 controlled drug, on a prescription to take home.

VAR tier = "core"
VAR tier_level = 2

-> arrival

=== arrival ===
# stage: History
Joan, 72, is going home from the ward with pain from bone metastases. Regular paracetamol no longer holds it, and she has not taken opioids before. Her kidneys and liver are working normally.
# stage: Decision
The team plan regular morphine, twice a day, and she will see her GP within the week.
* [Write her prescription to take home] -> pad

=== pad ===
# stage: Prescribing
Find the medicine, choose the directions, and give the total to supply for a week. # prescribe: home
* [Issue it # rx: right] -> right
* [Issue it # rx: liquid] -> liquid
* [Issue it # rx: too-much] -> too_much
* [Issue it # rx: other] -> other

=== right ===
# stage: Outcome
Regular modified-release morphine at a starting dose, and a week's supply, written so the pharmacy can dispense it. She goes home that afternoon.
# outcome: good
-> debrief

=== liquid ===
# stage: Outcome
The oral solution at a starting dose. It works, but she has to wake for a dose every 4 hours, and the plan was twice a day.
# outcome: partial
-> debrief

=== too_much ===
# stage: Outcome
More than a starting dose for someone who has not had opioids before. That night she is drowsy and hard to rouse.
# outcome: harm
-> debrief

=== other ===
# stage: Outcome
Not the order the plan calls for.
# outcome: partial
-> debrief

=== debrief ===
# stage: Debrief
Morphine tablets are a Schedule 2 controlled drug. A prescription a pharmacy dispenses must give the total to supply in words and in figures; without it, the pharmacist can't dispense it, and she waits on the ward.
-> END
