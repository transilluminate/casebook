// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
// Proof of concept for ECGs: one drawn from its samples (PTB-XL 2758), with marks the learner turns on.

VAR tier = "core"
VAR tier_level = 2

-> clinic

=== clinic ===
# stage: History
Daniel, 45, has come for a medication review. He mentions his heart has been "fluttering" on and off for a fortnight.
His pulse feels irregular, so the practice nurse does an ECG while he waits. # ecg: ecg-af
# stage: Decision
* [The rhythm looks irregular: ask a GP to see him today] -> right
* [It is probably ectopic beats: reassure him and carry on] -> missed

=== right ===
# stage: Outcome
The GP agrees it looks like atrial fibrillation, and starts the assessment that goes with it, including his stroke risk.
# outcome: good
-> debrief

=== missed ===
# stage: Outcome
Ectopic beats break up a regular rhythm. Here there is no regular rhythm to break up: no two gaps between beats are the same.
# outcome: harm
-> debrief

=== debrief ===
# stage: Debrief
An irregularly irregular rhythm, with no P waves before the beats, is atrial fibrillation until shown otherwise. You don't need to read the whole ECG to notice that, or to ask someone who can.
-> END
