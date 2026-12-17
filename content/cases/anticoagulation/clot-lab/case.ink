// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
// Foundation: the advice line. Three calls, one each for warfarin, a DOAC and heparin.
// Teaches where each acts and which test tells you what. Feedback comes at the end, five days later.

VAR tier = "foundation"   // set by the player from ?tier=
VAR tier_level = 1        // set by the player: 1, 2 or 3

VAR right = 0             // calls answered as an expert would
VAR handed = 0            // calls passed to Kemi to ring back: never wrong
VAR doubled_warfarin = false
VAR stopped_heparin = false
VAR raised_apixaban = false
VAR switched_warfarin = false
VAR inr_for_heparin = false
VAR routine_antixa = false

-> opening

=== opening ===
# stage: History
The anticoagulation advice line. One phone, one chair, and a mug that says WORLD'S OKAYEST NURSE. # quip
You're covering for the afternoon.
# speaker: kemi
“I'm going for a coffee. The machine on this floor is broken, so I may be some time.” # quip
# speaker: kemi
“Anything you're not sure about, take a number and I'll ring them back. That's what the line is for.”
She taps the diagram pinned above the desk. # visual: coag-cascade start
# speaker: kemi
“Everyone who rings this line is on something that slows this chain down. Usually because blood is sitting still, or clotting too easily: a fibrillating heart, a leg that hasn't moved since the operation, the weeks after a birth.” # why: virchow
The chain ends in a clot. That is the bit you want less of. # visual: coag-cascade chain
She goes. The phone rings almost at once.
* [Pick up] -> call_warfarin

=== call_warfarin ===
# stage: Decision
# speaker: ward
“Hi, it's Ward 6. Mr Adeyemi, 71, has a clot in his leg. He's on enoxaparin injections, and his team started warfarin last night. No metal valve or anything like that: he chose warfarin after they talked it through.”
His INR from this morning has just come through. # report: inr-day2
# speaker: ward
“The doctor's asking if we should double tonight's warfarin, to get him there faster.”
* [Double tonight's dose, then recheck his INR tomorrow]
    ~ doubled_warfarin = true
    You suggest doubling tonight's dose. They thank you and ring off.
    -> call_apixaban
* [Give tonight's warfarin as planned, and stop the enoxaparin]
    ~ stopped_heparin = true
    You suggest stopping the enoxaparin. They thank you and ring off.
    -> call_apixaban
* [Give tonight's warfarin as planned, and keep the enoxaparin going]
    ~ right += 1
    You suggest carrying on as planned. They thank you and ring off.
    -> call_apixaban
* [Take his details for Kemi to ring back # scope: refer]
    ~ handed += 1
    You take the details. They are happy to wait twenty minutes.
    -> call_apixaban

=== call_apixaban ===
The phone again.
# speaker: practice
“Hello, it's the practice nurse at Elm Road surgery. Mrs Fenwick is on apixaban for AF. Someone added a clotting screen to her routine bloods.”
She reads them out. # report: apixaban-routine
# speaker: practice
“Her INR's completely normal. So is the apixaban even doing anything? Should we increase it?”
Before you answer: what would actually tell you something useful about her apixaban? # pick: apixaban-checks
* [Keep her dose; check her kidneys, blood count and missed doses instead]
    ~ right += 1
    You suggest those checks. She says she'll let the GP know.
    -> call_heparin
* [Increase her apixaban dose, and recheck her INR in a week]
    ~ raised_apixaban = true
    You suggest a higher dose. She says she'll let the GP know.
    -> call_heparin
* [Switch her to warfarin, so her clotting can be monitored]
    ~ switched_warfarin = true
    You suggest warfarin. She says she'll let the GP know.
    -> call_heparin
* [Take her details for Kemi to ring back # scope: refer]
    ~ handed += 1
    You take the details.
    -> call_heparin

=== call_heparin ===
The phone, a third time.
# speaker: district-nurse
“Hello, district nurse. I'm with Mr Clarke, two weeks after his hip replacement. He's on enoxaparin injections for a few more weeks.”
# speaker: district-nurse
“His daughter read online that blood thinners need an INR. Does he need one?”
* [Check an INR this week, to show the injections are working]
    ~ inr_for_heparin = true
    You suggest an INR. The caller books it.
    -> kemi_back
* [No level needed; check his injection technique and that he knows the signs of bleeding]
    ~ right += 1
    You suggest that. The caller says she'll go through it with him.
    -> kemi_back
* [Check an anti-Xa level this week, to make sure the dose is right]
    ~ routine_antixa = true
    You suggest an anti-Xa level. The caller says she'll find out where that's done.
    -> kemi_back
* [Take the details for Kemi to ring back # scope: refer]
    ~ handed += 1
    You take the details.
    -> kemi_back

=== kemi_back ===
# stage: Outcome
Kemi comes back with two coffees, from a building you didn't know the hospital had. # quip
{handed > 0:
    She works through the numbers you took, ringing each one back.
}
# timeskip: Five days later
-> outcome_warfarin

=== outcome_warfarin ===
{
- doubled_warfarin:
    Ward 6 rings. Mr Adeyemi's gums have been bleeding. # report: inr-day5
    Once his old clotting factors ran out, the extra warfarin caught up with him all at once. His warfarin is held and a doctor is reviewing him.
- stopped_heparin:
    Ward 6 rings. Mr Adeyemi's leg is more swollen, and a scan shows the clot has grown.
    For the days the warfarin took to work, nothing was protecting him. He is back on enoxaparin.
- else:
    Mr Adeyemi's INR has been in range two days running, so the enoxaparin has stopped. # report: inr-day5-steady
}
-> outcome_apixaban

=== outcome_apixaban ===
{
- raised_apixaban:
    Mrs Fenwick came into A&E with a nosebleed that took an hour to stop. She had been taking a dose higher than she needed.
- switched_warfarin:
    Mrs Fenwick is on warfarin now, with INR checks every week, and is not sure why she was moved.
- else:
    Mrs Fenwick's kidneys and blood count were fine. She admitted she often forgot the evening dose, and now has a pill organiser.
}
-> outcome_heparin

=== outcome_heparin ===
{
- inr_for_heparin:
    Mr Clarke's INR came back normal, as it would. His daughter decided the injections weren't working, and he nearly stopped them. The district nurse talked him round.
- routine_antixa:
    The anti-Xa level was fine. It took a trip to the hospital, a needle and two days of worry to find that out.
- else:
    Mr Clarke is managing his injections. His daughter has stopped googling, mostly.
}
-> ending

=== ending ===
{
- doubled_warfarin or stopped_heparin or raised_apixaban:
    Advice given on the line led to harm. The debrief below shows why. # outcome: harm
- handed == 3:
    Every call went to Kemi, and every caller got a careful answer twenty minutes later. Knowing what you don't know is a skill. # outcome: referred
- right + handed == 3:
    Three callers, three safe answers. # outcome: good
- else:
    Nobody came to harm, but some tests were done that told nobody anything. # outcome: partial
}
-> debrief

=== debrief ===
# stage: Debrief
Kemi takes the pen and goes back over your three calls with you.
{
- doubled_warfarin:
    Mr Adeyemi: warfarin works upstream and slowly, because most of the clotting factors already in his blood last for days. The INR can start to creep up after a day or two, but the full effect takes several days. After one dose, doubling chased a number that hadn't had time to move. # visual: coag-cascade warfarin
- stopped_heparin:
    Mr Adeyemi: warfarin works upstream and slowly, because most of the clotting factors already in his blood last for days. The INR can start to creep up after a day or two, but the full effect takes several days. Stopping the enoxaparin left him with nothing working in the meantime. # visual: coag-cascade warfarin
- else:
    Mr Adeyemi: warfarin works upstream and slowly, because most of the clotting factors already in his blood last for days. The INR can start to creep up after a day or two, but the full effect takes several days. So one dose barely moved his INR, and the enoxaparin covers the gap. # visual: coag-cascade warfarin
}
The two overlap for at least five days, and until his INR is 2 or more on two readings, whichever takes longer. # ref: bsh-warfarin-2011 # pearl: warfarin-takes-days
Mrs Fenwick: apixaban, edoxaban and rivaroxaban block factor Xa directly; dabigatran blocks thrombin. All within hours. # visual: coag-cascade doac
{raised_apixaban or switched_warfarin:
    The INR was built for warfarin, so her normal INR said nothing about her apixaban, either way. Changing her treatment to fix a number that doesn't apply put her at risk or made her life harder for no gain. # visual: coag-cascade inr
- else:
    The INR was built for warfarin, so her normal INR said nothing about her apixaban, either way. What does matter: her kidneys clear part of it, her blood count shows quiet bleeding, and only she knows whether she takes it. # visual: coag-cascade inr
}
For a DOAC: kidneys, blood count and adherence. # ref: cks-anticoagulation-oral # pearl: inr-is-for-warfarin
Mr Clarke: heparin switches on antithrombin, the body's own brake, which mostly mops up factor Xa. # visual: coag-cascade heparin
{inr_for_heparin or routine_antixa:
    At usual doses its level isn't checked. The INR doesn't measure it at all, and an anti-Xa level is a specialist test for special cases: very low or high body weight, poor kidney function, some pregnancies.
- else:
    At usual doses its level isn't checked. An anti-Xa level is a specialist test for special cases: very low or high body weight, poor kidney function, some pregnancies. Platelet checks after an operation are where the sources differ: the product information advises checking them regularly, and UK haematology guidance says it isn't routinely needed after most operations. Follow your local policy. # ref: smpc-enoxaparin # ref: bsh-hit-2023
}
Getting the injections in, and spotting bleeding, matter more. # ref: nice-ng158 # pearl: heparin-no-routine-levels
{handed > 0:
    The calls you passed to Kemi: never the wrong answer when you're unsure. She answered them with exactly the points above, and you'll know them next time. # pearl: referral-is-a-decision
}
-> END
