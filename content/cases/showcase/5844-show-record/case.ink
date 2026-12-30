// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
// Showcase: non-clinical. Results that make sense only over time (# scribe), and the whole story played back (# playback). Every tag: pnpm tags.

VAR tier = "core"
VAR tier_level = 2
VAR clock = 840         // the story's time, in minutes since midnight: 14:00
-> start

=== start ===
# stage: History
The coffee machine is on its monitor again. Its pressure gauge is in the green, so everyone else has gone back to work. # bedside: ECG ecg-sinus-rhythm-89; HR 88; SpO₂ 97; BP 122/78; RR 16 # labs: Pressure 1.1 bar; Water 91 °C
* [Pour one, and check again (10 minutes)]
    ~ clock += 10
    -> second

=== second ===
Still in the green. # bedside: ECG ecg-sinus-rhythm-98; HR 96; SpO₂ 97; BP 128/82; RR 18 # labs: Pressure 1.4 bar; Water 91 °C
* [Wipe it down, and check again (10 minutes)]
    ~ clock += 10
    -> third

=== third ===
# stage: Decision
Still in the green, just. # bedside: ECG ecg-sinus-tachycardia; HR 112; SpO₂ 96; BP 138/88; RR 22 # labs: Pressure 1.8 bar; Water 92 °C
Someone has been writing it all on the back of a menu. # scribe
* [Open the steam valve (2 minutes)]
    ~ clock += 2
    -> valve
* [It’s in the green. Leave it (10 minutes)]
    ~ clock += 10
    -> bang

=== valve ===
# stage: Outcome
It hisses for a long time, and settles. # bedside: ECG ecg-sinus-rhythm-89; HR 86; SpO₂ 98; BP 120/76; RR 15 # labs: Pressure 1.0 bar; Water 90 °C
* [“It was the trend, not the number.”] -> settled

=== settled ===
Everyone looks up, and then at the menu.
# outcome: good
-> debrief

=== bang ===
# stage: Outcome
There’s a bang, and it’s raining cappuccino. # bedside: ECG off
# outcome: partial
-> debrief

=== debrief ===
# stage: Debrief
No single reading was out of range. Together, they were. # playback
How it’s made: the record writes itself, from each result, each choice that took time, and the story’s clock. The case notes keep the same sheet, under Results. The playback has all that, and also what you said out loud, even if it took no time.
-> END
