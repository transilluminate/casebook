// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
// Core: Mr Adeyemi again, a year on. Since last time, a rash with amoxicillin, so the antibiotic he needs interacts with warfarin.
// One decision: what his warfarin needs. Consequences up to two weeks later.

VAR tier = "core"         // set by the player from ?tier=
VAR tier_level = 2        // set by the player: 1, 2 or 3

VAR plan = ""             // check | hold | halve | none | refer

-> opening

=== opening ===
# stage: History
A same-day appointment at Elm Road surgery. Mr Adeyemi, 72 now, has another cough, and a fever since last night.
# speaker: patient
“Before you say it: yes, it's another chest infection. And no, it isn't man flu.” # quip
His GP record lists his medicines, and something new since last winter: an allergy to penicillin. # medicines
-> ask

=== ask ===
+ {not ask_exam} [Check his observations and chest] -> ask_exam
+ {not ask_inr} [Ask how his INR has been] -> ask_inr
+ {not ask_allergy} [Ask about the allergy on his record] -> ask_allergy
* [Decide what to do] -> decide

=== ask_exam ===
-> exam ->
-> ask

=== exam ===
Temperature 38.0, pulse 90, breathing 20 a minute, blood pressure 134/82, oxygen 96% on air. # obs: Temp 38.0; HR 90; RR 20; BP 134/82; SpO₂ 96%
Crackles at his left base. He is alert, and talking in full sentences.
-> crb65 ->
He is eating and drinking, and his wife is at home. With clinical judgement, you treat him at home.
->->

=== crb65 ===
Work out his CRB-65. One point each for: confusion (new disorientation, or an abbreviated mental test score of 8 or less); breathing 30 or more a minute; low blood pressure (systolic under 90, or diastolic 60 or less); age 65 or over. # ref: nice-ng250 # ref: mdcalc-crb65
* [0] -> crb65_answer
* [1] -> crb65_answer
* [2] -> crb65_answer
* [3] -> crb65_answer

=== crb65_answer ===
It's 1, for his age alone. He isn't confused, he's breathing 20 a minute, and his blood pressure is 134/82. NICE puts 1 or 2 at intermediate risk: clinical judgement decides home or hospital.
->->

=== ask_inr ===
# speaker: patient
“Steady. The clinic still says I'm their best customer.”
His yellow book agrees. # report: inr-clinic
-> ask

=== ask_allergy ===
# speaker: patient
“The amoxicillin last winter. Itchy rash all over, three days in. The doctor said never again.”
-> ask

=== decide ===
# stage: Decision
{not ask_exam:
    You haven't examined him yet, so you do that first.
    -> exam ->
}
With a penicillin allergy, NICE's alternatives for him are doxycycline or clarithromycin. Doxycycline it is. # ref: nice-ng250
Look up warfarin's interactions in the BNF: doxycycline is on the list. # ref: bnf-interactions-warfarin
So what does his warfarin need? One answer is best.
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
* [Ask a GP to see him: you're not sure what his warfarin needs # scope: refer]
    ~ plan = "refer"
    -> refer

=== prescribe ===
# stage: Prescribing
You prescribe doxycycline. # start: Doxycycline, 200 mg on the first day, then 100 mg once a day, 5 days in all
{
- plan == "check":
    You book an INR check for Friday, and ring the anticoagulation clinic to tell them he has started an antibiotic.
- plan == "hold":
    You tell him to stop his warfarin until the antibiotic is finished. # hold: warfarin
- plan == "halve":
    You tell him to take half his usual warfarin until the antibiotic is finished. # change: warfarin, Half his usual dose, until the antibiotic is finished
- else:
    You leave his warfarin as it is.
}
-> safety

=== safety ===
# stage: Safety-netting
# speaker: patient
“I know the drill from last winter: watch for bleeding, show the yellow book, paracetamol not ibuprofen. What's different this time?”
This antibiotic is new to him. # pick: safety-net # ref: smpc-doxycycline # ref: bnf-doxycycline
* [Let him go] -> outcome

=== refer ===
You ask the duty GP to see him, and explain why: he needs doxycycline, and you're not sure what his warfarin needs.
-> outcome

=== outcome ===
# stage: Outcome
{
- plan == "refer":
    # timeskip: Four days later
    The GP prescribed doxycycline, booked an INR check for Friday, and told the clinic. It was a little high; the clinic held a dose, and he was back in range by the next check. # outcome: referred
- plan == "check":
    # timeskip: Four days later
    His INR on Friday was too high, but caught because you asked for it. # report: inr-doxy
    The clinic had been expecting your call. They held a dose, and he was back in range by the next check. His chest cleared. # outcome: good
- plan == "none":
    # timeskip: Ten days later
    His chest cleared. At his next routine clinic visit, his shins are covered in bruises. # report: inr-drift
    The infection, a few days off his food, and the doxycycline all pushed his INR up. Nobody had told the clinic, so nobody was looking. # outcome: partial
- else:
    # timeskip: Two weeks later
    His chest cleared. His INR fell to 1.3 while his warfarin was {plan == "hold": stopped|halved}, so for that week he had almost no protection against a new clot. Nothing happened, this time.
    Nobody had told the clinic. Restarting knocked his INR about for a fortnight while they worked his dose out again. # outcome: partial
}
-> debrief

=== debrief ===
# stage: Debrief
Sometimes the antibiotic someone needs interacts with their warfarin. You can't avoid it, so you watch for it. # ref: bnf-interactions-warfarin
It can matter a lot: in one published case, a man's INR passed 8 on doxycycline, with a large bleed into his abdominal wall. # ref: ansong-2025-doxycycline-warfarin
Which way he could tip: # visual: balance-no-penicillin doxycycline
{
- plan == "hold":
    You held his warfarin. That swapped a bleeding risk you could have monitored for a clotting risk you couldn't see, and left the clinic guessing.
- plan == "halve":
    You halved his warfarin: the same problem as holding it, just slower. Dosing warfarin is the clinic's job, with an INR to go on.
- plan == "none":
    You carried on as usual. Fine if nothing changes, but something always does when someone is ill, and his routine check came too late.
- plan == "check":
    You chose an INR check in a few days, and a call to the clinic: the best answer.
- else:
    You asked a GP to see him: never the wrong answer when you're unsure. # pearl: referral-is-a-decision
}
{plan != "check":
    The best answer: check his INR in 3 to 5 days, and tell the clinic.
}
An infection, eating less and the antibiotic can all push the INR up. Someone needs to be looking, and the clinic adjusts the dose. # ref: bsh-warfarin-2011 # pearl: tell-the-clinic
How to take doxycycline: the BNF says only that counselling is advised. The SmPC on the emc says what: plenty of water, sitting or standing, not just before bed, and indigestion remedies or iron kept apart. # ref: bnf-doxycycline # ref: smpc-doxycycline
When the BNF is brief, the SmPC often has the detail, doses included. # pearl: the-smpc-has-the-detail
His medicines as you left them, beside an expert's. # compare
-> END
