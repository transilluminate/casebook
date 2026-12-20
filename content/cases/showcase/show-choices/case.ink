// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
// Showcase: non-clinical. Choices, stages, a timeskip, flavour text and the four kinds of ending. Every tag: pnpm tags.

VAR tier = "core"
VAR tier_level = 2

-> start

=== start ===
# stage: History
# timeskip: 07:58
The staff room. The coffee machine says DESCALE. Every case is scenes like this one, and choices like these.
Someone has drawn a sad face on it in biro. # quip
# stage: Decision
What do you do?
* [Press the big button, firmly] -> harm
* [Descale it yourself with what is in the cupboard] -> partial
* [Log a job with Estates, and put a note on it] -> good
* [Log a job with Estates # scope: refer] -> referred

=== harm ===
# stage: Outcome
An amber light comes on, labelled SERVICE. Nobody gets coffee today.
# outcome: harm
-> debrief

=== partial ===
# stage: Outcome
# timeskip: 20 minutes later
It works, just. But the SERVICE light stays on: the pump is worn, and only Estates can see to that.
# outcome: partial
-> debrief

=== good ===
# stage: Outcome
# timeskip: Three days later
Estates fix it on Thursday, and your note stopped anyone pressing the button in the meantime.
# outcome: good
-> debrief

=== referred ===
# stage: Outcome
# timeskip: Three days later
Estates fix it on Thursday. Handing it to the people whose job it is was the right call.
# outcome: referred
-> debrief

=== debrief ===
# stage: Debrief
Every ending is one of four kinds: good, harm, partial (it helped, but less than it could), or referred, which is never the wrong answer. The map shows the way you came, and an earlier scene can be tried again.
How it's made: a scene is a few lines and some choices. Each ending is marked good, harm, partial or referred, and a line can be marked as flavour, so anyone who wants it plain can hide it.
-> END
