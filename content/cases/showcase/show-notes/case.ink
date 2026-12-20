// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
// Showcase: non-clinical. Observations and results in the case notes, and a report that asks for a guess first. Every tag: pnpm tags.

VAR tier = "core"
VAR tier_level = 2

-> start

=== start ===
# stage: History
# obs: Display DESCALE; Water 62 °C; Pressure 4 bar
The machine's readings sit in the case notes, beside the story, and change as it does.
Its last service check is clipped to the side. It asks for a guess before it opens. # report: water-test
* [Run a cup through it] -> cup

=== cup ===
# stage: History
# timeskip: A minute later
# obs: Water 71 °C; Pressure 3 bar
# labs: Limescale 3.1 mm
A teaspoon of hot water. Open the case notes: the readings have changed, and the limescale shows its trend since the service check.
* [Log a job with Estates # scope: refer] -> done

=== done ===
# stage: Outcome
Estates descale it on Thursday.
# outcome: referred
-> debrief

=== debrief ===
# stage: Debrief
Made with: the obs and labs tags for the case notes, and a report from the case's reports/ folder: results like these, microbiology, or text such as an ECG or a letter.
-> END
