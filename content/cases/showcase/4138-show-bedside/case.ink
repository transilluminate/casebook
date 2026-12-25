// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
// Showcase: non-clinical. A pre-alert, getting ready, and a bedside monitor with a clock that moves only when you choose. Every tag: pnpm tags.

VAR tier = "core"
VAR tier_level = 2
VAR clock = 600         // the story's time, in minutes since midnight: 10:00
VAR kit_descaler = 0    // 1 if they got it ready
-> start

=== start ===
# stage: History
The porter’s phone rings. # prealert
You look round the staff room. # pick: kit
* [Wait at the door]
    ~ clock = 606
    -> arrives

=== arrives ===
# stage: Decision
It is worse than it sounded on the phone. Someone from Cardiology has put a monitor on it, for a joke. # bedside: ECG ecg-sinus-tachycardia; HR 134; SpO₂ 89 on air; BP 148/92; RR 30
* {kit_descaler} [Descale it, with what you measured out (1 minute)]
    ~ clock += 1
    -> better
* {not kit_descaler} [Descale it, once you have found some descaler (6 minutes)]
    ~ clock += 6
    -> better
* [Leave it to settle (10 minutes)]
    ~ clock += 10
    -> quiet

=== better ===
# stage: Outcome
It gurgles, clears its throat, and pours. # bedside: ECG ecg-sinus-tachycardia; HR 96; SpO₂ 97 on air; BP 128/78; RR 16
# outcome: good
-> debrief

=== quiet ===
# stage: Outcome
It has gone quiet, and the numbers look calmer. That isn’t because it is better: it has boiled dry. Someone unplugs the leads. # bedside: ECG off; BP 92/50
# outcome: partial
-> debrief

=== debrief ===
# stage: Debrief
How it’s made: what you got ready saved you time, and the clock moves only when you choose. Every number is written by the author. Open your first choice above to see what an expert would have got ready.
-> END
