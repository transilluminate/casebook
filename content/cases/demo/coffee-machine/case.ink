// Demo case: deliberately non-clinical. It proves the publish path end to end.

VAR tier = "core"
VAR tier_level = 2
VAR role = "nurse"
VAR presses = 0

-> staff_room

=== staff_room ===
# timeskip: 07:58
The staff room. Your shift starts in two minutes, and the coffee machine is showing a single word: DESCALE.
It has said this since March. # quip
{role == "paramedic": You have driven forty miles on the promise of this coffee.}
* [Press the big button again] -> press
* [Read the laminated instructions taped to the side] -> instructions
* [Log a job with Estates] # scope: refer
    -> estates

=== press ===
~ presses += 1
{presses == 1: The machine hums with real conviction, then dispenses a teaspoon of hot water.}
{presses > 1: You press it with the full authority of a registered professional. An amber light comes on, labelled SERVICE. Nobody has seen it before.}
+ {presses < 2} [Press it again, firmly] -> press
* [Read the laminated instructions after all] -> instructions
* [Log a job with Estates] # scope: refer
    -> estates

=== instructions ===
The instructions were laminated in 2019 and run to four pages. The last line says: “If DESCALE appears, do not use. Contact Estates.”
Someone has written “LIES” underneath in biro. # quip
* [Do as the instructions say and log a job with Estates] # scope: refer
    -> estates
* [Descale it yourself with the vinegar from the ward kitchen] -> vinegar

=== vinegar ===
# timeskip: 40 minutes later
The ward smells faintly of chips. The machine works for one cup, then not at all. Estates are now involved anyway, and would like a word about the vinegar.
# outcome: partial
-> debrief

=== estates ===
# timeskip: three days later
A new machine arrives with a note: “Thanks for reporting this through the proper channel.” Below it, in different handwriting: “Please do not use vinegar.”
# outcome: referred
-> debrief

=== debrief ===
The point, such as it is: knowing whose job something is, and handing it over cleanly, is a skill. In the clinical cases this is the “outside my scope, refer” route, and it is never the wrong answer.
-> END
