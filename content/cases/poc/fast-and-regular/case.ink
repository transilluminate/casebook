// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
// Proof of concept for the monitor: PTB-XL 3476 played live in resus, then its 12-lead.

VAR tier = "core"
VAR tier_level = 2

-> resus

=== resus ===
# stage: History
Margaret, 75, came in with a racing heart that started suddenly an hour ago. She is talking, her blood pressure is holding, and she has no chest pain.
The nurse attaches her to the monitor, and it alarms. # monitor: ecg-svt
# stage: Decision
* [Fast and regular: get a 12-lead, then try a vagal manoeuvre] -> right
* [Fast and irregular: treat it as atrial fibrillation] -> missed

=== right ===
# stage: Outcome
The 12-lead shows the same: fast, regular and narrow. # ecg: ecg-svt
# outcome: good
-> debrief

=== missed ===
# stage: Outcome
Look again at the monitor: every beat is the same distance from the next. Atrial fibrillation is irregular. # ecg: ecg-svt
# outcome: harm
-> debrief

=== debrief ===
# stage: Debrief
Fast, regular and narrow, in someone who is stable, is a supraventricular tachycardia until shown otherwise. The 12-lead comes first, while it is still happening.
-> END
