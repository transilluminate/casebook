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
His GP record lists his medicines, and something new since last winter. # medicines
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
# obs: Temp 38.0; HR 90; RR 20; BP 134/82; SpO₂ 96%
Crackles at his left base. He is alert, and talking in full sentences.
His CRB-65 is 1, for his age alone. He is eating and drinking, and his wife is at home. With clinical judgement, you treat him at home. # ref: nice-ng250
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
One last thing. # pick: safety-net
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
{
- plan == "refer":
    You asked a GP to see him: never the wrong answer when you're unsure. Here is what the GP was weighing. # pearl: referral-is-a-decision
- plan == "check":
    You chose an INR check in a few days, and a call to the clinic.
- plan == "hold":
    You chose to hold his warfarin.
- plan == "halve":
    You chose to halve his warfarin.
- else:
    You chose to carry on as usual.
}
Sometimes the antibiotic someone needs interacts with their warfarin. You can't avoid it, so you watch for it. # ref: bnf-interactions-warfarin
The four answers, as an examiner would explain them:
Checking his INR in 3 to 5 days and telling the clinic: the best answer. An infection, eating less and the antibiotic can all push the INR up, so someone needs to be looking, and the clinic adjusts the dose. # ref: bsh-warfarin-2011 # pearl: tell-the-clinic
Holding it: swaps a bleeding risk you could have monitored for a clotting risk you can't see, and leaves the clinic guessing.
Halving it: the same problem, just slower. Dosing warfarin is the clinic's job, with an INR to go on.
Carrying on as usual: fine if nothing changes, but something always does when someone is ill. His routine check may be too late to catch it.
His medicines as you left them, beside an expert's. # compare
-> END
