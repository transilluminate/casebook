// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
// Shows the visual building blocks in an anticoagulation story. The clinical decisions are placeholders for the clinical lead.

VAR tier = "core"
VAR tier_level = 2
VAR role = "nurse"

-> call

=== call ===
# stage: History
# obs: HR 92 irregular; BP 102/60; Temp 37.4
Derek Hollis is 81. He has atrial fibrillation and takes apixaban to prevent a stroke. # visual: coag-cascade doac
His GP record lists three medicines. # medicines
# speaker: daughter
“He’s had diarrhoea and vomiting since Monday. He’s barely eating or drinking, but he hasn’t missed a single tablet.”
* [Check his kidney function today] -> bloods
* [Reassure her: carry on as normal] -> carry_on
* [Tell him to stop the apixaban for good] -> stop

=== bloods ===
# stage: Decision
# labs: Creatinine 168; eGFR 33
His bloods come back the same afternoon. # report: bloods
His kidneys are clearing far less than usual, and apixaban is partly cleared by the kidneys. # visual: renal-clearance aki
* [Review the apixaban with his GP today # scope: refer] -> review
* [Leave it: he’ll be better in a few days] -> carry_on

=== review ===
# stage: Outcome
The GP pauses his ramipril and furosemide until he is eating and drinking again. # hold: ramipril # hold: furosemide
# timeskip: Ten days later
# obs: HR 78 irregular; BP 128/74
# labs: Creatinine 98; eGFR 62
The GP reviews his apixaban while he recovers, and again once his kidneys have. # visual: renal-clearance matched
His ramipril and furosemide restart now that he is eating and drinking. # start: ramipril # start: furosemide
# outcome: referred
-> debrief

=== carry_on ===
# stage: Outcome
# timeskip: Five days later
He is admitted with a bleed from his gut. The apixaban had been building up all week. # visual: renal-clearance aki
# outcome: harm
-> debrief

=== stop ===
# stage: Outcome
He stops the apixaban that evening. # stop: apixaban
# timeskip: Six weeks later
He recovers from the bug, but nobody restarts the apixaban. Every step of the chain is running freely again. # visual: coag-cascade chain
# outcome: partial
-> debrief

=== debrief ===
# stage: Debrief
Acute illness changes how the body handles a drug. The decision is rarely stop or carry on: it is who reviews it, and when.
His medicines as the week left them, beside an expert’s. # compare
-> END
