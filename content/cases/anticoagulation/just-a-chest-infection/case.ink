// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
// Core: Mr Adeyemi is on warfarin and has a chest infection. You're prescribing the antibiotic, not the warfarin.
// One decision: which antibiotic. The practice checks his INR whatever you choose, so the consequence comes from the antibiotic.

VAR tier = "core"         // set by the player from ?tier=
VAR tier_level = 2        // set by the player: 1, 2 or 3

VAR abx = ""              // clarithromycin | doxycycline | amoxicillin | refer

-> opening

=== opening ===
# stage: History
A same-day appointment at Elm Road surgery. Mr Adeyemi, 71, has had a cough for four days, and now a fever.
Ward 6 would remember him: the warfarin, the leg, the five-day overlap. He has been on warfarin ever since. # quip
# speaker: patient
“My wife says it's man flu. It isn't man flu.” # quip
His GP record lists his medicines. # medicines
-> ask

=== ask ===
+ {not ask_exam} [Check his observations and chest] -> ask_exam
+ {not ask_inr} [Ask how his INR has been] -> ask_inr
+ {not ask_allergy} [Ask about allergies] -> ask_allergy
* [Decide what to do] -> decide

=== ask_exam ===
-> exam ->
-> ask

=== exam ===
Temperature 38.1, pulse 88, breathing 20 a minute, blood pressure 132/80, oxygen 96% on air. # obs: Temp 38.1; HR 88; RR 20; BP 132/80; SpO₂ 96%
Crackles at his right base. He is alert, and talking in full sentences.
-> crb65 ->
He is otherwise well, eating and drinking, with his wife at home. With clinical judgement, you treat him at home.
->->

=== crb65 ===
Work out his CRB-65. One point each for: confusion (new disorientation, or an abbreviated mental test score of 8 or less); breathing 30 or more a minute; low blood pressure (systolic under 90, or diastolic 60 or less); age 65 or over. # ref: nice-ng250 # ref: mdcalc-crb65
* [0] -> crb65_answer
* [1] -> crb65_answer
* [2] -> crb65_answer
* [3] -> crb65_answer

=== crb65_answer ===
It's 1, for his age alone. He isn't confused, he's breathing 20 a minute, and his blood pressure is 132/80. NICE puts 1 or 2 at intermediate risk: clinical judgement decides home or hospital.
->->

=== ask_inr ===
# speaker: patient
“Steady as a rock. The clinic says I'm their best customer.”
His yellow book agrees. # report: inr-clinic
-> ask

=== ask_allergy ===
# speaker: patient
“None that I know of. Penicillin's never bothered me.”
-> ask

=== decide ===
# stage: Decision
{not ask_exam:
    You haven't examined him yet, so you do that first.
    -> exam ->
}
Before you choose, look up warfarin's interactions in the BNF. # ref: bnf-interactions-warfarin
Which antibiotic? One answer is best.
* [Doxycycline for 5 days]
    ~ abx = "doxycycline"
    -> prescribe
* [Amoxicillin for 5 days]
    ~ abx = "amoxicillin"
    -> prescribe
* [Clarithromycin for 5 days]
    ~ abx = "clarithromycin"
    -> prescribe
* [Ask a GP to see him: you're not sure what's safe with his warfarin # scope: refer]
    ~ abx = "refer"
    -> refer

=== prescribe ===
# stage: Prescribing
{
- abx == "clarithromycin":
    You prescribe clarithromycin. # start: Clarithromycin, 500 mg twice a day for 5 days
- abx == "doxycycline":
    You prescribe doxycycline. # start: Doxycycline, 200 mg on the first day, then 100 mg once a day, 5 days in all
- else:
    You prescribe amoxicillin. # start: Amoxicillin, 500 mg three times a day for 5 days
}
The practice has a routine for anyone on warfarin who starts an antibiotic: an INR check in 3 to 5 days, and a call to the anticoagulation clinic. The receptionist books his for Friday. # pearl: tell-the-clinic
-> safety

=== safety ===
# stage: Safety-netting
One last thing. # pick: safety-net
* [Let him go] -> outcome

=== refer ===
You ask the duty GP to see him, and explain why: he's on warfarin and you're not sure which antibiotic is safe.
-> outcome

=== outcome ===
# stage: Outcome
# timeskip: Four days later
{
- abx == "clarithromycin":
    His INR on Friday was high, and his gums had started bleeding. # report: inr-high
    Clarithromycin made his warfarin build up, so his INR climbed fast. His warfarin is stopped until his INR is under 5, and the hospital is seeing him today about vitamin K. # ref: cks-anticoagulation-oral # outcome: harm
- abx == "doxycycline":
    His INR on Friday was too high, but caught because it was checked. # report: inr-doxy
    The clinic held a dose, and he was back in range by the next check. Doxycycline wasn't the first choice, though: he can take penicillin. # outcome: partial
- abx == "amoxicillin":
    His INR on Friday was a little high. # report: inr-checked
    The clinic had been expecting it. They trimmed his warfarin for a few days, and he was back in range by the next check. His chest cleared. # outcome: good
- else:
    The GP chose amoxicillin, and the practice checked his INR. It barely wobbled, and his chest cleared. # outcome: referred
}
-> debrief

=== debrief ===
# stage: Debrief
{
- abx == "doxycycline":
    You chose doxycycline: an alternative when someone can't take penicillin, and he can. It can raise the INR too, so it gained nothing here.
- abx == "clarithromycin":
    You chose clarithromycin: also for people who can't take penicillin, and one of the best-known warfarin interactions. It makes warfarin build up, and the INR can climb fast. # pearl: macrolides-and-warfarin
- abx == "amoxicillin":
    You chose amoxicillin: the best answer.
- else:
    You asked a GP to see him: never the wrong answer when you're unsure. # pearl: referral-is-a-decision
}
{abx != "amoxicillin":
    The best answer: amoxicillin.
}
Amoxicillin is first choice for a chest infection like his, and he can take penicillin. # ref: nice-ng250
Even so, the BNF lists an interaction with warfarin for many antibiotics, and an infection can push the INR up on its own. That's why the practice checks the INR whichever antibiotic he takes. # ref: bnf-interactions-warfarin
What tips his balance: # visual: balance-chest-infection antibiotic
His medicines as you left them, beside an expert's. # compare
-> END
