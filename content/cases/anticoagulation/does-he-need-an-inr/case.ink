// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
// Foundation, advice line 3 of 3: a district nurse asks whether a man on enoxaparin needs an INR.
// One decision. Teaches that heparin needs no routine level, and the INR doesn't measure it. Feedback comes a week later.

VAR tier = "foundation"   // set by the player from ?tier=
VAR tier_level = 1        // set by the player: 1, 2 or 3

VAR answer = ""           // inr | none | antixa | refer

-> opening

=== opening ===
# stage: History
Last call of the afternoon on the advice line. Kemi has given up on coffee and is drinking something green. # quip
# speaker: kemi
“You know the drill. Not sure? Take a number.”
The diagram above the desk: the chain that ends in a clot, and the drugs that slow it down. # visual: coag-cascade chain
* [Pick up] -> call

=== call ===
# stage: Decision
# speaker: district-nurse
“Hello, district nurse. I'm with Mr Clarke, two weeks after his hip replacement. He's on enoxaparin injections for a few more weeks.”
# speaker: district-nurse
“His daughter read online that blood thinners need an INR. Does he need one?”
* [Book an INR this week, and ring back with the result]
    ~ answer = "inr"
    You suggest an INR. The caller books it.
    -> back
* [No blood test needed; check his injection technique and the signs of bleeding]
    ~ answer = "none"
    You suggest that. The caller says she'll go through it with him.
    -> back
* [Book an anti-Xa level this week, and adjust his dose to it]
    ~ answer = "antixa"
    You suggest an anti-Xa level. The caller says she'll find out where that's done.
    -> back
* [Take the details for Kemi to ring back # scope: refer]
    ~ answer = "refer"
    You take the details.
    -> back

=== back ===
# stage: Outcome
{answer == "refer":
    Kemi rings the district nurse back: no blood test, just his technique and the signs of bleeding.
}
# timeskip: A week later
{
- answer == "inr":
    Mr Clarke's INR came back normal, as it would. His daughter decided the injections weren't working, and he nearly stopped them. The district nurse talked him round. # outcome: partial
- answer == "antixa":
    The anti-Xa level was fine. It took a trip to the hospital, a needle and two days of worry to find that out. # outcome: partial
- answer == "refer":
    Mr Clarke is managing his injections. His daughter has stopped googling, mostly. # outcome: referred
- else:
    Mr Clarke is managing his injections. His daughter has stopped googling, mostly. # outcome: good
}
-> debrief

=== debrief ===
# stage: Debrief
Where heparin works: # visual: coag-cascade heparin
And what the INR measures: # visual: coag-cascade inr
{
- answer == "inr":
    You suggested an INR. It measures the part of the chain warfarin slows, not heparin. A normal result said nothing, and made his daughter think the injections weren't working.
- answer == "antixa":
    You suggested an anti-Xa level: a specialist test for special cases, such as very low or high body weight, poor kidney function and some pregnancies. Not for a routine check after a hip replacement.
- answer == "none":
    You suggested no blood test, and a check of his technique and the signs of bleeding: the best answer.
- else:
    You passed the call to Kemi: never the wrong answer when you're unsure. # pearl: referral-is-a-decision
}
{answer != "none":
    The best answer: no blood test; check his injection technique and the signs of bleeding.
}
At usual doses, low molecular weight heparin needs no routine level. Getting the injections in, and spotting bleeding, matter more. # ref: nice-ng158 # pearl: heparin-no-routine-levels
-> END
