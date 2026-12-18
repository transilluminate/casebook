// Demo case: deliberately non-clinical. It proves the publish path end to end.

VAR tier = "core"
VAR tier_level = 2
VAR version = "day"
VAR presses = 0
VAR note_harmful = 0

-> staff_room

=== staff_room ===
# stage: History
# timeskip: 07:58
# obs: Display DESCALE; Water 62 °C; Pressure 4 bar
// No # labs yet: its results reach the case notes when the learner opens the last service check.
The staff room. Your shift starts in two minutes, and the coffee machine is showing a single word: DESCALE.
It has said this since March. # quip
{version == "night": It is three in the morning. Estates will not answer until eight.}
Your colleague is just finishing a twelve-hour shift, fuelled by a coffee from the kettle every hour of it. It shows. # visual: caffeine hourly
# speaker: colleague
“It just needs a firm hand.”
* [Press the big button again] -> press
* [Read the laminated instructions taped to the side] -> instructions
* [Log a job with Estates # scope: refer] -> estates

=== press ===
~ presses += 1
{presses == 1:
    The machine hums with real conviction, then dispenses a teaspoon of hot water. # obs: Water 71 °C # visual: brew scaled
- else:
    You press it with the full authority of a registered professional. An amber light comes on, labelled SERVICE. Nobody has seen it before. # obs: Display SERVICE # visual: thermostat scaled
}
+ {presses < 2} [Press it again, firmly] -> press
* [Read the laminated instructions after all] -> instructions
* [Log a job with Estates # scope: refer] -> estates

=== instructions ===
The instructions were laminated in 2019 and run to four pages. The last line says: “If DESCALE appears, do not use. Contact Estates.” # why: whose-job
Someone has written “LIES” underneath in biro. # quip
Clipped behind them is the last service check. # report: water-test
The back page is its care record. # medicines
# stage: Decision
Whose job is this?
* [Do as the instructions say and log a job with Estates # scope: refer] -> estates
* [Write it up yourself] -> write_up

=== write_up ===
# stage: Prescribing
You find a pen that works, eventually. # prescribe: descale
* [Issue it # rx: vinegar] -> vinegar
* [Issue it # rx: tablets] -> tablets
* [Issue it # rx: foam] -> foam

=== vinegar ===
# stage: Outcome
# timeskip: 40 minutes later
# obs: Display SERVICE; Water 20 °C; Pressure 0 bar
# labs: Limescale 0.4 mm
The ward smells faintly of chips. The machine works for one cup, then not at all. Estates are now involved anyway, and would like a word about the vinegar. They swab the drip tray while they are here. # report: drip-tray
The scale is already on its way back. # visual: limescale neglected
Vinegar was on its allergy list, as it happens.
# outcome: harm
-> debrief

=== tablets ===
# stage: Outcome
# timeskip: 20 minutes later
# obs: Display SERVICE; Water 88 °C; Pressure 7 bar
# labs: Limescale 1.1 mm
Right product, right dose, and the machine coughs back to life. # visual: heater tablets
The first cup is drinkable, just. A little sour. # visual: extraction cool
The SERVICE light stays on, though: the pump is worn, and only Estates can see to that.
Being able to do something is not the same as it being yours to do.
# outcome: partial
-> debrief

=== foam ===
# stage: Outcome
# timeskip: Five minutes later
# obs: Display ERROR; Water 30 °C; Pressure 1 bar
The machine foams like a bubble bath, and keeps foaming. Estates arrive with a mop and a form.
# outcome: harm
-> debrief

=== estates ===
# stage: Safety-netting
You log the job. Estates can come on Thursday. Until then, the machine needs a note. # pick: note
* [Tape it to the machine] -> repaired

=== repaired ===
# stage: Outcome
# timeskip: Three days later
# obs: Display READY; Water 92 °C; Pressure 9 bar
# labs: Limescale 0.0 mm
# start: Service visit, every 6 months by Estates
A new machine arrives with a note: “Thanks for reporting this through the proper channel.” Below it, in different handwriting: “Please do not use vinegar.” # report: engineer # pearl: proper-channel
{note_harmful > 0: On the old machine, a line of your note has been crossed out, with “NO!” beside it.}
Your colleague has switched to a cup every four hours, and slept last night for the first time since March. # visual: caffeine spaced
Monthly descaling would probably have saved the old one. # visual: machines descaled
# outcome: referred
-> debrief

=== debrief ===
# stage: Debrief
Its care, as you left it, beside an expert’s. # compare
The point, such as it is: knowing whose job something is, and handing it over cleanly, is a skill. In the clinical cases this is the “outside my scope, refer” route, and it is never the wrong answer.
-> END
