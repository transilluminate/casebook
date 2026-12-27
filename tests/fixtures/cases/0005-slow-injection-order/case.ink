// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
// Proof of concept for the order pad: an injection given over minutes, undiluted, then insulin made up in glucose.

VAR tier = "core"
VAR tier_level = 2

-> arrival

=== arrival ===
# stage: Decision
Ivor's potassium is 7.4, and his ECG has changed.
* [Protect his heart] -> calcium

=== calcium ===
# stage: Prescribing
Write up the calcium. # prescribe: calcium
* [Issue it # rx: calcium-right] -> insulin
* [Issue it # rx: calcium-under] -> under
* [Issue it # rx: calcium-other] -> other

=== insulin ===
# stage: Prescribing
Now write up the insulin. # prescribe: insulin
* [Issue it # rx: insulin-right] -> right
* [Issue it # rx: insulin-no-glucose] -> low
* [Issue it # rx: insulin-other] -> other

=== right ===
# stage: Outcome
It runs in, with its glucose.
# outcome: good
-> debrief

=== under ===
# stage: Outcome
The ECG doesn't change.
# outcome: harm
-> debrief

=== low ===
# stage: Outcome
His blood sugar falls.
# outcome: harm
-> debrief

=== other ===
# stage: Outcome
The nurse can't give it as it is written.
# outcome: partial
-> debrief

=== debrief ===
# stage: Debrief
Calcium protects the heart, and doesn't lower the potassium. Insulin lowers it, and the blood sugar too.
-> END
