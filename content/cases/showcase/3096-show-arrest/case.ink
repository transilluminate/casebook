// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
// Showcase: not a case. Arrest rhythms (content/media/rhythm/), CPR and CO₂ on # bedside:, on a manikin. Every tag: pnpm tags.

VAR tier = "core"
VAR tier_level = 2
-> start

=== start ===
# stage: History
The skills room, after hours. The manikin is on the ventilator, and somebody has stuck a label on its control box: SURPRISE. # bedside: ECG ecg-sinus-rhythm-62; HR 62; SpO₂ 98; BP 124/76; RR 14; CO₂ 4.8
* [Press SURPRISE]
    -> collapse

=== collapse ===
# stage: Decision
Watch the top line for the next seven seconds, then the bottom one. The monitor won’t name what it shows. # bedside: ECG rhythm-vf-starts; SpO₂ none; RR 14; CO₂ 1.6
* [Start compressions]
    -> compressions

=== compressions ===
The compressions swamp the ECG. Down at the bottom, the carbon dioxide swings with each one. # bedside: ECG rhythm-vf-coarse; SpO₂ none; RR 10; CO₂ 2.4; CPR on
* [Pause, and look]
    -> pause

=== pause ===
Hands off, and there is the rhythm. It is smaller than it was. # bedside: ECG rhythm-vf-fine; SpO₂ none; RR 10; CO₂ 1.8
* [Press the button marked SHOCK]
    -> shock

=== shock ===
Keep watching: it takes about fifteen seconds. Then compare the top line with the one under it. # bedside: ECG rhythm-shock-to-escape; SpO₂ none; RR 10; CO₂ 1.4
* [Press the button marked BETTER]
    -> better

=== better ===
# stage: Outcome
There’s a pulse wave under every beat, and the carbon dioxide has jumped. # bedside: ECG ecg-sinus-tachycardia; HR 112; SpO₂ 95; BP 98/60; RR 12; CO₂ 6.1
There are eight more buttons on the box: four for the bottom line, and four somebody has labelled with a banana.
-> buttons

=== buttons ===
+ [TIGHT CHEST]
    Each breath is a slope, with no flat top. # bedside: ECG ecg-sinus-tachycardia; HR 112; SpO₂ 93; BP 98/60; RR 12; CO₂ 6.8 obstructed
    -> buttons
+ [WRONG TUBE]
    A few small breaths, fading, then nothing. The other lines haven’t noticed yet. # bedside: ECG ecg-sinus-tachycardia; HR 112; SpO₂ 95; BP 98/60; RR 12; CO₂ 0 fading
    -> buttons
+ [WAKING UP]
    A nick in the top of most breaths. # bedside: ECG ecg-sinus-tachycardia; HR 112; SpO₂ 95; BP 98/60; RR 12; CO₂ 5.2 cleft
    -> buttons
+ [STALE AIR]
    The trace no longer comes down to zero between breaths. # bedside: ECG ecg-sinus-tachycardia; HR 112; SpO₂ 95; BP 98/60; RR 16; CO₂ 7.2 rebreathing
    -> buttons
+ [ONE BANANA]
    Slow and wide, with a tall point after each beat, and a pulse wave under every one. # bedside: ECG rhythm-slow-broad; HR 40; SpO₂ 92; BP 78/40; RR 26
    -> buttons
+ [BANANA AND PADS]
    Seventy spikes a minute, an arrowhead over each, and the beats take no notice. # bedside: ECG rhythm-slow-broad; HR 40; SpO₂ 92; BP 78/40; RR 26; PACING 70
    -> buttons
+ [WHOLE BUNCH]
    The beat and the point after it have run into one wave. # bedside: ECG rhythm-sine-wave; HR 90; SpO₂ none; BP 58/30; RR 26
    -> buttons
+ [NO BANANAS]
    Give it fifteen seconds: each beat is narrower than the last. # bedside: ECG rhythm-narrowing; HR 75; SpO₂ 95; BP 104/62; RR 22
    -> buttons
* [Turn it off and go home]
    # outcome: good
    -> debrief

=== debrief ===
# stage: Debrief
How it’s made: the rhythms are real recordings, one lead, played as they were, except the four with a banana. Two of those, the slow one and the whole bunch, are traced from ECGs printed in case reports. The one that narrows is drawn, and the monitor’s credit says so. The carbon dioxide is drawn, breath by breath, from the number and the look the author gives it. It’s white, filled in and along the bottom, as the UK standard asks, so nobody takes another trace for it.
-> END
