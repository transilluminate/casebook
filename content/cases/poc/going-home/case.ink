// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
// Proof of concept for the medicines chart: three medicines to decide on, and lines to start one.

VAR tier = "core"
VAR tier_level = 2

-> ward

=== ward ===
# stage: History
# obs: Pulse 72 irregular
Graham, 71, came in two days ago with a painful, swollen right knee. It has settled with rest, and he is going home today. Last week his GP started ibuprofen for it. He takes apixaban and bisoprolol for atrial fibrillation; his pulse is 72.
# stage: Decision
Before he goes, write up his medicines. # medicines
* [Write up his chart] -> chart

=== chart ===
# stage: Prescribing
Decide on each medicine, and start anything he needs. # prescribe: chart
* [Sign it # rx: harm] -> harm
* [Sign it # rx: partial] -> partial
* [Sign it # rx: good] -> good

=== harm ===
# stage: Outcome
Three weeks later he is back, pale and breathless, with black stools.
# outcome: harm
-> debrief

=== partial ===
# stage: Outcome
He gets home safely, but not with the chart an expert would have written.
# outcome: partial
-> debrief

=== good ===
# stage: Outcome
He goes home on paracetamol for his knee, and off the ibuprofen. A week later he is walking to the shops.
# outcome: good
-> debrief

=== debrief ===
# stage: Debrief
On a DOAC, an anti-inflammatory adds to the risk of bleeding from the gut. Paracetamol first; and leave what is working alone. # compare
-> END
