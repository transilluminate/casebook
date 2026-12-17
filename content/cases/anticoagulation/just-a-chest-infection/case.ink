// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
// Core: Mr Adeyemi (from the advice line) is on warfarin and has a chest infection. You're prescribing the antibiotic,
// not the warfarin. Look it up, choose the antibiotic, then decide what his warfarin needs. Consequences a week later.

VAR tier = "core"         // set by the player from ?tier=
VAR tier_level = 2        // set by the player: 1, 2 or 3

VAR abx = ""              // clarithromycin | doxycycline | amoxicillin | refer
VAR plan = ""             // none | check | hold | halve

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
# obs: Temp 38.1; HR 88; RR 20; BP 132/80; SpO₂ 96%
Crackles at his right base. He is alert, and talking in full sentences.
His CRB-65 (confusion, breathing rate 30 or more, low blood pressure, age 65 or over) is 1, for his age alone. # ref: nice-ng250
He is otherwise well, eating and drinking, with his wife at home. With clinical judgement, you treat him at home.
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
    -> warfarin_plan
* [Amoxicillin for 5 days]
    ~ abx = "amoxicillin"
    -> warfarin_plan
* [Clarithromycin for 5 days]
    ~ abx = "clarithromycin"
    -> warfarin_plan
* [Ask a GP to see him: you're not sure what's safe with his warfarin # scope: refer]
    ~ abx = "refer"
    -> refer

=== warfarin_plan ===
And his warfarin? Again, one answer is best.
* [Hold his warfarin until the course finishes, then restart his usual dose]
    ~ plan = "hold"
    -> prescribe
* [Check his INR in 3 to 5 days, and tell his anticoagulation clinic]
    ~ plan = "check"
    -> prescribe
* [Carry on as usual: his INR is stable, and his routine check is soon]
    ~ plan = "none"
    -> prescribe
* [Halve his warfarin until the course finishes, then back to his usual dose]
    ~ plan = "halve"
    -> prescribe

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
{
- plan == "check":
    You book an INR check for Friday, and ring the anticoagulation clinic to tell them he has started an antibiotic.
- plan == "hold":
    You tell him to stop his warfarin until the antibiotic is finished. # hold: warfarin
- plan == "halve":
    You tell him to take half his usual warfarin until the antibiotic is finished. # change: warfarin, Half his usual dose, until the antibiotic is finished
}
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
{
- abx == "refer":
    -> outcome_referred
- plan == "hold" or plan == "halve":
    -> outcome_low
- abx == "clarithromycin" and plan == "none":
    -> outcome_high
- plan == "check" and abx == "amoxicillin":
    -> outcome_checked
- plan == "check":
    -> outcome_caught
- else:
    -> outcome_drift
}

=== outcome_high ===
# timeskip: One week later
His chest is better. But his gums have been bleeding, and this morning there was blood in his urine. # report: inr-high
Clarithromycin made his warfarin build up, so his INR climbed. His warfarin is held, and the hospital is reviewing him today. # outcome: harm
-> debrief

=== outcome_low ===
# timeskip: Two weeks later
His chest cleared. His INR fell to 1.3 while his warfarin was {plan == "hold": stopped|halved}, so for that week he had almost no protection against a new clot. Nothing happened, this time.
Nobody had told the clinic. Restarting knocked his INR about for a fortnight while they worked his dose out again. # outcome: partial
-> debrief

=== outcome_caught ===
# timeskip: Four days later
His INR on Friday was {abx == "clarithromycin": 5.8|4.1}: too high, but caught because you asked for it.
The clinic held a dose and he was back in range by the next check. {abx == "clarithromycin": Clarithromycin was never needed: he can take penicillin.|Doxycycline wasn't the first choice: he can take penicillin.} # outcome: partial
-> debrief

=== outcome_drift ===
# timeskip: Ten days later
His chest cleared. At his next routine clinic visit, his shins are covered in bruises. # report: inr-drift
The infection, a few days off his food, and the {abx} all pushed his INR up. Nobody had told the clinic, so nobody was looking. # outcome: partial
-> debrief

=== outcome_checked ===
# timeskip: Four days later
His INR on Friday was a little high. # report: inr-checked
The clinic had been expecting it. They trimmed his warfarin for a few days, and he was back in range by the next check. His chest cleared. # outcome: good
-> debrief

=== outcome_referred ===
# timeskip: One week later
The GP chose amoxicillin, booked an INR check, and told the clinic. His chest cleared, and his INR barely wobbled. # outcome: referred
-> debrief

=== debrief ===
# stage: Debrief
{
- abx == "refer":
    You asked a GP to see him: never the wrong answer when you're unsure. Here is what the GP was weighing.
- plan == "check":
    You chose {abx}, with an INR check and a call to the clinic.
- plan == "hold":
    You chose {abx}, and held his warfarin.
- plan == "halve":
    You chose {abx}, and halved his warfarin.
- else:
    You chose {abx}, and nothing extra for his warfarin.
}
The antibiotic, as an examiner would explain it:
Amoxicillin: first choice for a chest infection like his. The best answer. # ref: nice-ng250
Clarithromycin and doxycycline: for people who can't take penicillin, or when amoxicillin isn't suitable. Clarithromycin is one of the best-known warfarin interactions: it makes warfarin build up, and the INR can climb fast. Doxycycline can raise it too. In fact the BNF lists an interaction with warfarin for all three, which is why the second question mattered. # ref: bnf-interactions-warfarin # pearl: macrolides-and-warfarin
And his warfarin:
Check his INR in a few days and tell the clinic: the best answer. An infection, eating less and many antibiotics can push the INR up, so someone needs to be looking. # pearl: tell-the-clinic
Holding or halving it swaps a bleeding risk you could have monitored for a clotting risk you can't see, and leaves the clinic guessing.
Nothing extra: fine if nothing changes, but something always does when someone is ill. His routine check may be too late to catch it.
His medicines as you left them, beside an expert's. # compare
-> END
