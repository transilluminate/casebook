// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
// Proof of concept for order pads: four analgesics on one pad, for a patient on apixaban.

VAR tier = "core"
VAR tier_level = 2

-> arrival

=== arrival ===
# stage: History
# obs: Weight 68 kg
Malcolm, 76, has osteoarthritis in his right knee, and this week it has flared. He weighs 68 kg, and takes apixaban for atrial fibrillation. His kidneys and liver are working normally.
# stage: Decision
He asks for something for the pain.
* [Prescribe it] -> pad

=== pad ===
# stage: Prescribing
Find the medicine, then choose a ready-made prescription or write your own. # prescribe: pain
* [Issue it # rx: right] -> right
* [Issue it # rx: nsaid] -> nsaid
* [Issue it # rx: too-much] -> too_much
* [Issue it # rx: codeine] -> codeine
* [Issue it # rx: other] -> other

=== right ===
# stage: Outcome
Paracetamol, at a dose for him. The pain eases enough for him to walk to the shops.
# outcome: good
-> debrief

=== nsaid ===
# stage: Outcome
An anti-inflammatory on top of apixaban. A week later he is back, pale, with black stools.
# outcome: harm
-> debrief

=== too_much ===
# stage: Outcome
More than the most he should have in a dose or a day.
# outcome: harm
-> debrief

=== codeine ===
# stage: Outcome
It helps the pain, but the codeine leaves him constipated and light-headed when he stands. Paracetamol on its own had not been tried.
# outcome: partial
-> debrief

=== other ===
# stage: Outcome
Not the order his pain calls for.
# outcome: partial
-> debrief

=== debrief ===
# stage: Debrief
On a DOAC, an anti-inflammatory adds to the risk of bleeding from the gut. Paracetamol first, at the right dose; step up only if it isn't enough.
-> END
