// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
// Foundation: the advice line. Three calls, one each for warfarin, a DOAC and heparin.
// Teaches where each acts and which test tells you what. Feedback comes at the end, five days later.

VAR tier = "foundation"   // set by the player from ?tier=
VAR tier_level = 1        // set by the player: 1, 2 or 3
VAR version = "community" // set by the player from ?version=  (versions: in case.yaml)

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
“Everyone who rings this line is on something that slows this chain down. Usually because blood is sitting still somewhere it shouldn't: a fibrillating heart, a leg that hasn't moved since the operation, the days after a birth.” # why: virchow
The chain ends in a clot. That is the bit you want less of. # visual: coag-cascade chain
She goes. The phone rings almost at once.
* [Pick up] -> call_warfarin

=== call_warfarin ===
# stage: Decision
# speaker: ward
“Hi, it's Ward 6. Mr Adeyemi, 71, has a clot in his leg. He's on enoxaparin injections, and his team started warfarin last night.”
His INR from this morning has just come through. # report: inr-day2
# speaker: ward
“The doctor's asking if we should double tonight's warfarin, to get him there faster.”
* [Double tonight's dose: he's a long way off]
    ~ doubled_warfarin = true
    You suggest doubling it. They thank you and ring off.
    -> call_apixaban
* [Give tonight's dose as the trust's warfarin starting plan says, and keep the enoxaparin going]
    ~ right += 1
    The clotting factors already in his blood last for days, so one dose barely moves the INR. # visual: coag-cascade warfarin
    The enoxaparin protects him in the meantime. The two overlap until his INR is in range on two readings, and for at least five days. # ref: nice-ng158
    They thank you and ring off.
    -> call_apixaban
* [Stop the enoxaparin, now the warfarin has started]
    ~ stopped_heparin = true
    You tell them the warfarin can take over. They thank you and ring off.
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
* [Increase the apixaban: the normal INR says it isn't working]
    ~ raised_apixaban = true
    You suggest a higher dose. She says she'll let the GP know.
    -> call_heparin
* [Switch her to warfarin, which you can at least measure]
    ~ switched_warfarin = true
    You suggest warfarin. She says she'll let the GP know.
    -> call_heparin
* [The INR doesn't show what apixaban is doing. Check her kidneys and blood count, and ask how she takes it]
    ~ right += 1
    The INR was built for warfarin. A normal one says nothing about apixaban, either way. # visual: coag-cascade inr
    What does matter: her kidneys clear it, her blood count shows quiet bleeding, and only she knows whether she takes it. # ref: cks-anticoagulation-oral
    She says she'll ask Mrs Fenwick about missed doses.
    -> call_heparin
* [Take her details for Kemi to ring back # scope: refer]
    ~ handed += 1
    You take the details.
    -> call_heparin

=== call_heparin ===
The phone, a third time.
{version == "postnatal":
    # speaker: midwife-caller
    “Hi, community midwife here. I'm with Priya, three days after her caesarean. She's on enoxaparin injections for the next few weeks.”
    # speaker: midwife-caller
    “Her partner has read that blood thinners need blood tests. Does she need one to check the level? And is it all right with breastfeeding?”
- else:
    # speaker: district-nurse
    “Hello, district nurse. I'm with Mr Clarke, two weeks after his hip replacement. He's on enoxaparin injections for a few more weeks.”
    # speaker: district-nurse
    “His daughter read online that blood thinners need an INR. Does he need one?”
}
* [{version == "postnatal":No blood test of the level is needed. Check the injections are going well, that she knows the signs of bleeding, and that breastfeeding is fine|No blood test of the level is needed. Check the injections are going well, and that he knows the signs of bleeding}]
    ~ right += 1
    Heparin works through the body's own brake, antithrombin, mostly against factor Xa. # visual: coag-cascade heparin
    At the usual doses its level isn't checked. A specialist anti-Xa test is kept for special cases: very low or high body weight, poor kidney function, some pregnancies. # ref: nice-ng158
    {version == "postnatal":
        Heparin is safe while breastfeeding. # ref: rcog-gtg37a
    }
    -> kemi_back
* [Arrange an INR]
    ~ inr_for_heparin = true
    You suggest an INR. The caller books it.
    -> kemi_back
* [Arrange an anti-Xa level, to be safe]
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
    {version == "postnatal": Priya's|Mr Clarke's} INR came back normal, as it would. {version == "postnatal": Her partner|His daughter} decided the injections weren't working, and they nearly stopped. The {version == "postnatal": midwife|district nurse} talked them round.
- routine_antixa:
    The anti-Xa level was fine. It took a trip to the hospital, a needle and two days of worry to find that out.
- else:
    {version == "postnatal": Priya is managing the injections and feeding well.|Mr Clarke is managing his injections. His daughter has stopped googling, mostly.}
}
-> ending

=== ending ===
{
- doubled_warfarin or stopped_heparin or raised_apixaban:
    Advice given on the line led to harm. The debrief below shows why. # outcome: harm
- handed == 3:
    Every call went to Kemi, and every caller got a careful answer twenty minutes later. Knowing what you don't know is a skill. # outcome: referred # pearl: referral-is-a-decision
- right + handed == 3:
    Three callers, three safe answers. # outcome: good
- else:
    Nobody came to harm, but some tests were done that told nobody anything. # outcome: partial
}
-> debrief

=== debrief ===
# stage: Debrief
Kemi takes the pen and goes back over the diagram with you.
Warfarin works upstream and slowly: the old clotting factors have to run out first. Never chase an early INR. # visual: coag-cascade warfarin # pearl: warfarin-takes-days
Apixaban, edoxaban and rivaroxaban block factor Xa directly; dabigatran blocks thrombin. All within hours. # visual: coag-cascade doac
The INR is for warfarin. It cannot tell you whether a DOAC is working. Kidneys, blood count and adherence can. # visual: coag-cascade inr # pearl: inr-is-for-warfarin
Heparin works through antithrombin, and at usual doses its level isn't checked. # visual: coag-cascade heparin # pearl: heparin-no-routine-levels
-> END
