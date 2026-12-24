// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
// Core, wrap-up: the last hour on the advice line. Five quick calls, each a lookup and one best answer from four, as in the exam.
// Mixed on purpose, with drugs the earlier cases didn't use. No feedback until all five are done; then each call in turn, and a tally.

VAR tier = "core"         // set by the player from ?tier=
VAR tier_level = 2        // set by the player: 1, 2 or 3

VAR c1 = ""               // gel | fluconazole | nystatin | clinic
VAR c2 = ""               // herbal | timing | dose | avoid
VAR c3 = ""               // stop | keep | aspirin | halve
VAR c4 = ""               // now | skip | double | stop
VAR c5 = ""               // anytime | night | meal | switch
VAR best = 0              // calls answered with the best answer (or a fair referral)
VAR harmed = 0            // calls where the answer would have hurt the patient

-> opening

=== opening ===
# stage: History
The anticoagulation advice line, the last hour of the day. Kemi's mug has moved on to something orange.
# speaker: kemi
“Last hour's yours. I've got a clinic audit to finish.” # quip
# speaker: kemi
“Five calls, if it's like most days. Look things up: that's what the BNF's open on the desk for.”
* [Pick up] -> call1

=== call1 ===
# stage: Decision
Call 1 of 5.
# speaker: pharmacist
“Hi, it's the pharmacy on the high street. Mr Okafor, 70, has thrush under his dentures. He's on warfarin. He's asking for Daktarin oral gel. Can I sell it to him?”
Look up warfarin's interactions in the BNF. # ref: bnf-interactions-warfarin
* [Yes: it's a gel, so it stays on his gums]
    ~ c1 = "gel"
    ~ harmed++
* [No: ask his GP for fluconazole tablets instead]
    ~ c1 = "fluconazole"
* [No: offer nystatin suspension instead]
    ~ c1 = "nystatin"
    ~ best++
* [Ask his anticoagulation clinic what he can use # scope: refer]
    ~ c1 = "clinic"
    ~ best++
- You tell her. She thanks you and rings off.
* [Next call] -> call2

=== call2 ===
# stage: Decision
Call 2 of 5.
# speaker: patel
“I'm on apixaban for my heart rhythm. My mood's been low since the winter, and my neighbour swears by St John's wort. Can I take it?”
Look up apixaban's interactions in the BNF. # ref: bnf-interactions-apixaban
* [Yes: it's herbal, so it won't interfere]
    ~ c2 = "herbal"
    ~ harmed++
* [Yes, if she takes it at a different time of day from the apixaban]
    ~ c2 = "timing"
    ~ harmed++
* [Yes, and ask her GP to raise her apixaban dose to make up for it]
    ~ c2 = "dose"
* [No: avoid it, and see her GP about her mood]
    ~ c2 = "avoid"
    ~ best++
- You tell her. She thanks you and rings off.
* [Next call] -> call3

=== call3 ===
# stage: Decision
Call 3 of 5.
# speaker: daughter
“It's about my dad, Mr Brennan. He's 88, on apixaban for AF. He tripped on the back step last week. The GP checked him over: no head injury, nothing broken. Shouldn't he come off it now he's falling?”
Look up what NICE says about anticoagulation in AF. # ref: nice-ng196
* [Yes: stop it, because his falls risk now outweighs the benefit]
    ~ c3 = "stop"
    ~ harmed++
* [No: keep it, and ask his GP about a falls assessment]
    ~ c3 = "keep"
    ~ best++
* [Switch him to aspirin, which is gentler]
    ~ c3 = "aspirin"
    ~ harmed++
* [Halve his apixaban dose while he's unsteady]
    ~ c3 = "halve"
- You tell her. She thanks you and rings off.
* [Next call] -> call4

=== call4 ===
# stage: Decision
Call 4 of 5.
A name you know.
# speaker: fenwick
“It's Margaret Fenwick. It's three o'clock and I've just found my morning apixaban still in the pill organiser. What do I do?”
Look up what apixaban's label says about a missed dose. # ref: smpc-apixaban
* [Take it now, then tonight's dose as usual]
    ~ c4 = "now"
    ~ best++
* [Leave it, and take tonight's dose as normal]
    ~ c4 = "skip"
* [Take two tablets tonight to catch up]
    ~ c4 = "double"
* [Stop it until the clinic can check her]
    ~ c4 = "stop"
- You tell her. She thanks you and rings off.
* [Next call] -> call5

=== call5 ===
# stage: Decision
Call 5 of 5.
# speaker: ahmed
“I'm on rivaroxaban, 20 milligrams, for AF. I take it first thing with my coffee. I don't eat breakfast. Is that all right?”
Look up rivaroxaban in the BNF. # ref: bnf-rivaroxaban
* [Yes: any time of day is fine, as long as it's the same time each day]
    ~ c5 = "anytime"
* [Better at night, on an empty stomach]
    ~ c5 = "night"
* [Take it with his main meal of the day instead]
    ~ c5 = "meal"
    ~ best++
* [Ask his GP to switch him to apixaban]
    ~ c5 = "switch"
- You tell him. He thanks you and rings off.
* [Hand back to Kemi] -> outcome

=== outcome ===
# stage: Outcome
# timeskip: A month later
Kemi follows up all five.
{
- harmed > 0:
    Not all five went well. # outcome: harm
- best == 5:
    All five are well. # outcome: good
- else:
    Nobody was hurt. Some got less than the best advice. # outcome: partial
}
-> debrief

=== debrief ===
# stage: Debrief
# speaker: kemi
“Let's go through them.”
-> d1

= d1
Call 1, Mr Okafor's thrush.
{c1:
- "gel":
    You said yes to the gel. Ten days later his INR was 8, his gums wouldn't stop bleeding, and he spent two nights in hospital.
- "fluconazole":
    You suggested fluconazole. It raises the INR too: the BNF rates it severe. His INR was 5 at his next check, and the clinic held a dose.
- "nystatin":
    You offered nystatin. His thrush cleared, and his INR didn't move.
- "clinic":
    You asked his clinic. They suggested nystatin. A fair call: they know his INR history.
}
{c1 != "nystatin":
    The best answer: nystatin suspension instead.
}
The MHRA says people on warfarin shouldn't use over-the-counter miconazole gel: it greatly raises the INR, and some bleeds have been fatal. NICE CKS offers nystatin when miconazole is unsuitable. # ref: mhra-dsu-2017-miconazole # ref: cks-candida-oral
-> d2

= d2
Call 2, Mrs Patel's St John's wort.
{c2:
- "herbal":
    You said yes: it's herbal. Herbal isn't the same as harmless. Six weeks later her speech slurred for twenty minutes: a TIA.
- "timing":
    You said yes, at a different time of day. Timing doesn't help: it lowers apixaban's level all day. Six weeks later her speech slurred for twenty minutes: a TIA.
- "dose":
    You suggested a higher apixaban dose. Her GP said no, and stopped the St John's wort: the label doesn't advise changing the dose for it.
- "avoid":
    You said avoid it. Her GP saw her about her mood the same week.
}
{c2 != "avoid":
    The best answer: avoid it, and see her GP about her mood.
}
St John's wort lowers apixaban's level, and with it her protection from a stroke. The BNF rates it severe: use with caution, or avoid. # ref: bnf-interactions-apixaban # ref: smpc-apixaban
Which way St John's wort tips her: # visual: balance-last-hour sjw
-> d3

= d3
Call 3, Mr Brennan's fall.
{c3:
- "stop":
    You said stop it. Three weeks later he had a stroke.
- "keep":
    You said keep it, and get a falls assessment. He has a rail on the back step now, and his apixaban.
- "aspirin":
    You suggested aspirin. Aspirin alone doesn't prevent strokes in AF, and NICE says not to use it for that. Three weeks later he had a stroke.
- "halve":
    You suggested halving it. No dose rule fits that, so he was less protected than he should have been. His GP put it back the next week.
}
{c3 != "keep":
    The best answer: keep it, and ask his GP about a falls assessment.
}
NICE says don't withhold anticoagulation only because of someone's age or their risk of falls. Make the falls less likely instead. # ref: nice-ng196
-> d4

= d4
Call 4, Mrs Fenwick's missed dose.
{c4:
- "now":
    You said take it now, then tonight's as usual. That's what the label says.
- "skip":
    You said leave it. Nothing happened, but she had half a day with less protection than she needed.
- "double":
    You said take two tonight. Nothing happened, but it isn't what the label says: take the missed one when you remember, then carry on as before.
- "stop":
    You said stop it until the clinic checks her. The clinic couldn't see her for three days: three days unprotected, for no reason.
}
{c4 != "now":
    The best answer: take it now, then tonight's dose as usual.
}
For apixaban, take a missed dose straight away, then carry on twice a day as before. # ref: smpc-apixaban
-> d5

= d5
Call 5, Mr Ahmed's rivaroxaban.
{c5:
- "anytime":
    You said any time is fine. With only coffee, he absorbs less of it, so he was less protected than he should have been.
- "night":
    You suggested night, on an empty stomach. On an empty stomach he absorbs less of it, so he was less protected than he should have been.
- "meal":
    You said take it with his main meal. He takes it with his tea now.
- "switch":
    You suggested switching to apixaban. His GP said there was no need: he only had to take it with food.
}
{c5 != "meal":
    The best answer: take it with his main meal.
}
The MHRA reminds everyone: rivaroxaban 15 mg and 20 mg must be taken with food, or less is absorbed. # ref: mhra-dsu-2019-rivaroxaban-food # ref: bnf-rivaroxaban
-> tally

= tally
# speaker: kemi
“{best} of 5. {best == 5:Not bad for an okay nurse's stand-in.|Every one of those was in the BNF, the label or NICE. Look it up every time, even the ones you're sure of.}”
-> END
