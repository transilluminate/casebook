// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
// Proof of concept for ECGs at Advanced: the 12-lead (PTB-XL 9619), measured with the calipers, before a prescribing decision.

VAR tier = "advanced"
VAR tier_level = 3

-> clinic

=== clinic ===
# stage: History
Graham, 76, takes a beta-blocker for angina. It is still troubling him on the stairs, so the GP suggests adding diltiazem, which also slows the heart.
Before you prescribe it, you look at the ECG he had done this morning. Measure from the start of a P wave to the start of the QRS after it. # ecg: ecg-first-degree-block
# stage: Decision
* [The PR is long: hold off the diltiazem, and talk to the GP about another option] -> right
* [The PR is fine: add the diltiazem as planned] -> missed

=== right ===
# stage: Outcome
The PR is about eight small squares, over 300 ms: first-degree heart block. The GP agrees that a second medicine slowing conduction through the AV node is best avoided, and they look at another option together.
# outcome: good
-> debrief

=== missed ===
# stage: Outcome
The PR is about eight small squares, over 300 ms, where up to five (200 ms) is normal: first-degree heart block. Two medicines that slow conduction through the AV node together can make the block worse.
# outcome: harm
-> debrief

=== debrief ===
# stage: Debrief
First-degree heart block rarely causes symptoms on its own, but it is a warning before adding another medicine that slows the heart. Count the small squares from the P wave to the QRS: more than five is long.
-> END
