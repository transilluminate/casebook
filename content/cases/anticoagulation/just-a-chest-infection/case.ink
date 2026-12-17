// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
// Core: Mr Adeyemi (from the advice line) is on warfarin and has a chest infection. You're prescribing the antibiotic,
// not the warfarin. Look it up, then a single best answer, then plan the INR.

VAR tier = "core"         // set by the player from ?tier=
VAR tier_level = 2        // set by the player: 1, 2 or 3

VAR choice = ""           // clarithromycin | doxycycline | amoxicillin | amoxicillin-inr | refer

-> opening

=== opening ===
# stage: History
A same-day appointment at Elm Road surgery. Mr Adeyemi has had a cough for four days, and now a fever.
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
# obs: Temp 38.2; HR 96; RR 22; BP 132/80; SpO₂ 95%
Crackles at his right base. He is alert, and talking in full sentences.
Not confused, breathing under 30, blood pressure fine. His only CRB-65 point is his age, so treating him at home is reasonable. # ref: nice-ng138
-> ask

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
    You haven't examined him yet, so you listen to his chest first. Crackles at his right base; otherwise well. # obs: Temp 38.2; HR 96; RR 22; BP 132/80; SpO₂ 95%
}
Before you choose, look up warfarin's interactions in the BNF. # ref: bnf-interactions-warfarin
What do you do? One answer is best.
* [Clarithromycin for 5 days]
    ~ choice = "clarithromycin"
    -> rx_clarithromycin
* [Doxycycline for 5 days]
    ~ choice = "doxycycline"
    -> rx_doxycycline
* [Amoxicillin for 5 days]
    ~ choice = "amoxicillin"
    -> rx_amoxicillin
* [Amoxicillin for 5 days, an INR check in 3 to 5 days, and a call to his anticoagulation clinic]
    ~ choice = "amoxicillin-inr"
    -> rx_amoxicillin
* [Ask a GP to see him: you're not sure what's safe with his warfarin # scope: refer]
    ~ choice = "refer"
    -> refer

=== rx_clarithromycin ===
# stage: Prescribing
You prescribe clarithromycin. # start: Clarithromycin, 500 mg twice a day for 5 days
-> safety

=== rx_doxycycline ===
# stage: Prescribing
You prescribe doxycycline. # start: Doxycycline, 200 mg on the first day, then 100 mg once a day, 5 days in all
-> safety

=== rx_amoxicillin ===
# stage: Prescribing
You prescribe amoxicillin. # start: Amoxicillin, 500 mg three times a day for 5 days
{choice == "amoxicillin-inr":
    You book an INR check for Friday, and ring the anticoagulation clinic to tell them he has started an antibiotic.
}
-> safety

=== safety ===
# stage: Safety-netting
Before he goes, what do you make sure he knows? # pick: safety-net
* [Let him go] -> outcome

=== refer ===
You ask the duty GP to see him, and explain why: he's on warfarin and you're not sure which antibiotic is safe.
-> outcome

=== outcome ===
# stage: Outcome
{
- choice == "clarithromycin":
    -> outcome_high
- choice == "doxycycline":
    -> outcome_doxy
- choice == "amoxicillin":
    -> outcome_drift
- choice == "amoxicillin-inr":
    -> outcome_checked
- else:
    -> outcome_referred
}

=== outcome_high ===
# timeskip: One week later
His chest is better. But his gums have been bleeding, and this morning there was blood in his urine. # report: inr-high
Clarithromycin slows how the liver clears warfarin, so the warfarin built up. His warfarin is held, and the hospital is reviewing him today. # outcome: harm
-> debrief

=== outcome_doxy ===
# timeskip: One week later
His chest is better. He has a few new bruises, and the clinic found his INR at 4.1 when he happened to mention the antibiotic.
They held a dose and he is back in range. Doxycycline wasn't the first choice, and it nudged his INR. No harm done, this time. # outcome: partial
-> debrief

=== outcome_drift ===
# timeskip: Ten days later
His chest cleared. At his next clinic visit, his shins are covered in bruises. # report: inr-drift
The infection, a few days off his food, and the antibiotic all pushed his INR up. Nobody had told the clinic, so nobody was looking. # outcome: partial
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
The four answers, as an examiner would explain them:
Clarithromycin: a second choice for chest infections, used when someone can't take penicillin. With warfarin it is one of the classic interactions: it slows how the liver clears warfarin, and the INR can climb fast. # ref: bnf-interactions-warfarin # pearl: macrolides-and-warfarin
Doxycycline: also a second choice here, and it can raise the INR too, less dramatically. # ref: nice-ng138
Amoxicillin on its own: the right drug, first choice for a low-severity chest infection. But an infection, eating less and almost any antibiotic can all nudge the INR, so the plan was missing its second half.
Amoxicillin plus an INR check and a call to the clinic: the right drug, and the right follow-up. This was the best answer. # pearl: tell-the-clinic
His medicines as you left them, beside an expert's. # compare
-> END
