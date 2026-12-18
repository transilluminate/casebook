// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
// Core: Mr Whitlow's yearly medication review. Rivaroxaban 20 mg was right two years ago. One decision: his dose now.
// Teaches: dose a DOAC on creatinine clearance, not eGFR, and recheck it as people age. Feedback months later.

VAR tier = "core"         // set by the player from ?tier=
VAR tier_level = 2        // set by the player: 1, 2 or 3

VAR crcl = 0              // the learner's answer, entered in the calculator
VAR crcl_expected = 0     // the case's, from case.yaml
VAR crcl_right = 0        // 1 if their answer matches
VAR answer = ""           // keep | reduce | ten | stop | refer

-> opening

=== opening ===
# stage: History
Mr Whitlow's yearly medication review at Elm Road surgery. He's 84, in a tie, and early.
# speaker: patient
“My daughter made the appointment. She says I've shrunk.” # quip
She's right. He weighs 68 kg today, and he's 172 cm tall. Two years ago, when his rivaroxaban was started, he weighed 76 kg. # obs: Weight 68 kg (76 kg two years ago); Height 172 cm
His GP looked into the weight loss last year and found nothing worrying: he eats less since his wife died.
His blood pressure is 128/74. His pulse is 72 and irregular, as it always is with his AF. # obs: BP 128/74; HR 72, irregular
His GP record lists his medicines. # medicines
-> ask

=== ask ===
+ {not ask_tablets} [Ask how he gets on with the rivaroxaban] -> ask_tablets
+ {not ask_bleeding} [Ask about any bleeding or bruising] -> ask_bleeding
* [Look at his bloods, then check his dose] -> bloods

=== ask_tablets ===
# speaker: patient
“Every night with my tea, like the label says. Never missed one. It's in the pill organiser.”
-> ask

=== ask_bleeding ===
# speaker: patient
“I bruise if I look at the door. Nothing else.”
No nosebleeds, no blood in his urine, and no black stools.
-> ask

=== bloods ===
His bloods from last week, beside the ones from when the rivaroxaban was started. # report: bloods
His creatinine has crept up from 92 to 105, still inside the normal range. His eGFR has dropped from 66 to 56.
-> decide

=== decide ===
# stage: Decision
Look up rivaroxaban's dose for AF in the BNF. # ref: bnf-rivaroxaban
Then work out his creatinine clearance, by hand or with an online calculator. # ref: mdcalc-crcl # widget: crcl
What do you do about his rivaroxaban? One answer is best.
* [Keep 20 mg once a day: his eGFR is 56, so his kidneys are fine for it]
    ~ answer = "keep"
    You keep his dose as it is.
    -> outcome
* [Reduce it to 15 mg once a day, with his evening meal]
    ~ answer = "reduce"
    You reduce his dose, and explain why. # change: rivaroxaban, 15 mg once a day, with his evening meal
    -> outcome
* [Reduce it to 10 mg once a day, to be on the safe side]
    ~ answer = "ten"
    You reduce his dose to 10 mg. # change: rivaroxaban, 10 mg once a day
    -> outcome
* [Stop it: his kidneys are getting worse]
    ~ answer = "stop"
    You stop his rivaroxaban. # stop: rivaroxaban
    -> outcome
* [Ask his GP to review the dose: you're not sure # scope: refer]
    ~ answer = "refer"
    You ask his GP to look at it this week.
    -> outcome

=== outcome ===
# stage: Outcome
# timeskip: Six months later
{
- answer == "reduce":
    He takes 15 mg with his tea, and his next bloods are booked. No bleeds, and no strokes. # outcome: good
- answer == "keep":
    In the winter he noticed black stools, and felt faint on the stairs. In hospital: a bleed from his stomach, and two units of blood. His rivaroxaban is on hold while the team decides what's safe. # outcome: harm
- answer == "ten":
    No bleeds, and no strokes. But the practice pharmacist's audit flagged the 10 mg: it isn't a stroke-prevention dose for AF on its own, so he was less protected than he should have been. He's on 15 mg now. # outcome: partial
- answer == "stop":
    In the winter his left arm went weak and his speech slurred for half an hour. A TIA: a warning stroke. He's back on rivaroxaban, at 15 mg. # outcome: harm
- else:
    His GP worked out his creatinine clearance, 45, and reduced the rivaroxaban to 15 mg once a day. # outcome: referred
}
-> debrief

=== debrief ===
# stage: Debrief
{crcl_right == 0:
    You worked his creatinine clearance out as {crcl} mL/min. With his numbers, it comes to about {crcl_expected}.
}
{
- answer == "keep":
    You kept 20 mg because his eGFR is 56. But the dose goes by creatinine clearance: in AF, rivaroxaban is 15 mg once a day when it's 15 to 49. # ref: smpc-rivaroxaban
- answer == "ten":
    You reduced it to 10 mg. On its own, that isn't a dose for stroke prevention in AF, so he was less protected than he should have been. A lower dose isn't automatically a safer one. # ref: smpc-rivaroxaban
- answer == "stop":
    You stopped it. His kidneys aren't too poor for rivaroxaban: the label only advises against it below 15. Without it, his risk of a stroke from AF comes back. # ref: smpc-rivaroxaban
- answer == "reduce":
    You reduced it to 15 mg: the best answer.
- else:
    You asked his GP to review the dose: never the wrong answer when you're unsure. # pearl: referral-is-a-decision
}
{answer != "reduce":
    The best answer: reduce it to 15 mg once a day, still with his evening meal.
}
His eGFR of 56 looks fine beside a cut-off of 50. His creatinine clearance, about 45, doesn't. The MHRA says to dose every DOAC on creatinine clearance (Cockcroft–Gault): eGFR overestimates kidney function in many older people, so they get too much. # ref: mhra-dsu-2019-renal # pearl: crcl-for-doacs
Why the same dose now tips him: # visual: balance-dose-review now
Two years ago, 20 mg was right: his creatinine clearance was about 59. Nobody changed his dose. He changed: older, lighter, and his creatinine higher.
His medicines as you left them, beside an expert's. # compare
-> END
