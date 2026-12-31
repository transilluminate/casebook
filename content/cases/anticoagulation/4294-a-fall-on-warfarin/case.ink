// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
// Advanced, part 1 of 2: the emergency department. Mrs Lowe, 86, on warfarin for AF, falls and cuts her scalp. INR 6.4: clarithromycin from out of hours.
// One decision: what her warfarin and her head need tonight. Consequences the next morning.

VAR tier = "advanced"     // set by the player from ?tier=
VAR tier_level = 3        // set by the player: 1, 2 or 3

VAR plan = ""             // vitamin-k | pcc | home | stop | refer

-> opening

=== opening ===
# stage: History
The emergency department, the evening shift. You're the advanced practitioner in majors.
The ambulance crew hand over Mrs Lowe, 86. She got up from her chair at six, the room went grey, and she went down and caught the back of her head on the coffee table.
# speaker: patient
“I'm a nuisance. It's only a little cut, but it won't stop.”
She's on warfarin for AF. # medicines
-> ask

=== ask ===
+ {not ask_head} [Look at her head, and check her neurology] -> ask_head
+ {not ask_fall} [Ask about the fall] -> ask_fall
+ {not ask_new} [Ask if anything has changed lately] -> ask_new
+ {not ask_bloods} [Look at her bloods] -> ask_bloods
* [Decide what to do] -> decide

=== ask_head ===
-> head ->
-> ask

=== head ===
A 4 cm cut over the back of her scalp, still oozing through the dressing. No boggy swelling.
She is alert, GCS 15, and remembers the whole fall. No headache to speak of, no vomiting, and her neurology is normal.
Pulse 88 and irregular, blood pressure 136/78 lying, breathing 16 a minute, oxygen 96% on air. # obs: HR 88 irregular; BP 136/78 lying; RR 16; SpO₂ 96%
->->

=== ask_fall ===
# speaker: patient
“I stood up too quick. It goes grey sometimes, since the new blood pressure tablet. Then I was on the floor.”
She didn't black out, and she remembers hitting her head.
-> ask

=== ask_new ===
# speaker: patient
“I had a chest infection last week. The out-of-hours doctor gave me some antibiotics. I finished them on Sunday.”
Her daughter has the empty box in her bag: clarithromycin, 500 mg twice a day for 5 days.
-> ask

=== ask_bloods ===
-> bloods ->
-> ask

=== bloods ===
Her INR is 6.4. It was 2.5 at the clinic two weeks ago. Her blood count is fine. # report: bloods
->->

=== decide ===
# stage: Decision
{not ask_head:
    You check her head and her neurology first.
    -> head ->
}
{not ask_bloods:
    And her bloods.
    -> bloods ->
}
Look up what to do when the INR is high and someone is bleeding, and when someone on an anticoagulant hits their head. # ref: cks-anticoagulation-oral # ref: bsh-warfarin-2011 # ref: nice-ng232
In the BNF, vitamin K is under its drug name, **phytomenadione**: a search for "vitamin K" won't find it. # ref: bnf-phytomenadione
# speaker: nurse
“The cut's still going. What's the plan for her?”
One answer is best.
* [Give clotting-factor concentrate and IV vitamin K, close the cut, and get an urgent CT of her head]
    ~ plan = "pcc"
    You ask for prothrombin complex concentrate and intravenous vitamin K, then a CT. # hold: warfarin
    -> outcome
* [Close the cut, hold tonight's warfarin, and send her home with head-injury advice]
    ~ plan = "home"
    You close the cut, and send her home with her daughter and a head-injury leaflet. # hold: warfarin
    -> outcome
* [Stop her warfarin, give IV vitamin K, close the cut, and get an urgent CT of her head]
    ~ plan = "vitamin-k"
    You stop her warfarin, give vitamin K, close the cut and ask for an urgent CT. # hold: warfarin
    # start: Phytomenadione (vitamin K1), 1 to 3 mg by slow intravenous injection, once
    -> outcome
* [Stop her warfarin for good as she keeps falling, close the cut, and get an urgent CT of her head]
    ~ plan = "stop"
    You stop her warfarin, close the cut and ask for a CT. # stop: warfarin
    -> outcome
* [Ask the ED consultant before you decide # scope: refer]
    ~ plan = "refer"
    -> outcome

=== outcome ===
# stage: Outcome
{
- plan == "refer":
    The consultant stops her warfarin, gives IV vitamin K, and asks for an urgent CT. You close the cut.
    # timeskip: Later that evening
    The scan is clear: no bleed inside her head. # report: ct-head
    By the morning her INR is 2.4 and the cut is dry. She's admitted under the medical team for a falls assessment. # outcome: referred
- plan == "vitamin-k":
    # timeskip: Later that evening
    The scan is clear: no bleed inside her head. # report: ct-head
    By the morning her INR is 2.4 and the cut is dry. She's admitted under the medical team for a falls assessment. # outcome: good
- plan == "pcc":
    # timeskip: Later that evening
    The scan is clear: no bleed inside her head. # report: ct-head
    Within the hour her INR was 1.1. The cut stopped, but so did all her protection against a stroke, for a bleed that vitamin K would have handled. She's admitted for a falls assessment. Nothing happened, this time. # outcome: partial
- plan == "home":
    # timeskip: The next morning
    Her daughter rang 999: her mum was drowsy and muddled, with a headache. Back in the department, her INR was 6.1. # report: ct-head-later
    A small bleed under the skull, there since the fall. She's admitted, and the neurosurgeons are advising. # outcome: harm
- plan == "stop":
    # timeskip: Later that evening
    The scan was clear. # report: ct-head
    # timeskip: Five weeks later
    Off warfarin, at home, her speech slurred and her right hand went weak. A stroke. Her falls were the problem to fix, not her anticoagulant. # outcome: harm
}
-> debrief

=== debrief ===
# stage: Debrief
{
- plan == "vitamin-k":
    You stopped her warfarin, gave IV vitamin K, closed the cut and scanned her head: the best answer.
- plan == "refer":
    You asked the consultant: never the wrong answer when you're unsure. # pearl: referral-is-a-decision
- plan == "pcc":
    You reversed her warfarin completely, before the scan.
- plan == "home":
    You sent her home without a scan.
- plan == "stop":
    You stopped her warfarin for good.
}
{plan != "vitamin-k":
    The best answer: stop her warfarin for now, give 1 to 3 mg of IV vitamin K, close the cut, and get an urgent CT of her head.
}
First, her **head**. On warfarin, the BSH says a cut or bruised scalp needs an urgent CT. NICE is softer: when nothing else prompts a scan, consider one within 8 hours. With an INR of 6.4 and a cut that won't stop, she needs hers at once. People on warfarin can bleed into the head after smaller knocks, and later. # ref: bsh-warfarin-2011 # ref: nice-ng232 # pearl: cut-head-on-warfarin
Then her **INR**. Between 5 and 8, with a minor bleed: stop the warfarin, and give vitamin K. The BSH gives 1 to 3 mg IV for a bleed that isn't major. It brings the INR down within 6 to 8 hours. Restart warfarin when the INR is under 5. # ref: cks-anticoagulation-oral # ref: bsh-warfarin-2011
Where warfarin works: # visual: reversing-warfarin warfarin
And how a dose of vitamin K overrides it: # visual: reversing-warfarin vitamin-k
Why not **clotting-factor concentrate**? It replaces the clotting factors at once, so it's for major bleeding, or a strong suspicion of a bleed inside the head. It's a reversal for emergencies. For her, it {plan == "pcc":took|would have taken} away all her protection for a cut that vitamin K would stop.
How the concentrate is faster: # visual: reversing-warfarin concentrate # ref: bsh-warfarin-2011
And why was her INR 6.4? **Clarithromycin**, from the week before: it makes warfarin build up. The BSH also says to look for the cause of a high INR. # ref: bnf-interactions-warfarin # pearl: macrolides-and-warfarin
Her medicines as you left them, beside an expert's. # compare
-> END
