// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
// Foundation, advice line 1 of 3: Ward 6 wants to double an early warfarin dose.
// One decision. Teaches that warfarin takes days, and the heparin overlap covers the gap. Feedback comes three days later.

VAR tier = "foundation"   // set by the player from ?tier=
VAR tier_level = 1        // set by the player: 1, 2 or 3

VAR answer = ""           // double | stop-heparin | as-planned | refer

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
# speaker: kemi
“You'll hear the same few names all afternoon. Listen to the endings.”
Warfarin is the odd one out. It works furthest up the chain, on vitamin K.
Names ending in **-xaban** block factor Xa directly: api**xa**ban, edo**xa**ban, rivaro**xa**ban.
Names ending in **-parin** are heparins, given by injection. They need a helper: they switch on antithrombin, the body's own brake, which mops up Xa. Enoxa**parin**, dalte**parin**, tinza**parin**.
Names ending in **-gatran** block thrombin, the last step: dabi**gatran**.
She points to each one on the chart. # visual: coag-cascade names
# speaker: kemi
“Mind eno**xa**parin. It's got 'xa' in the middle, but it ends in **-parin**: it's a heparin, and it's an injection.” # pearl: read-the-ending
She goes. The phone rings almost at once.
* [Pick up] -> call

=== call ===
# stage: Decision
# speaker: ward
“Hi, it's Ward 6. Mr Adeyemi, 71, has a clot in his leg. He's on enoxaparin injections, and his team started warfarin last night. No metal valve or anything like that: he chose warfarin after they talked it through.”
His INR from this morning has just come through. # report: inr-day2
# speaker: ward
“The doctor's asking if we should double tonight's warfarin, to get him there faster.”
* [Double tonight's dose, then recheck his INR tomorrow]
    ~ answer = "double"
    You suggest doubling tonight's dose. They thank you and ring off.
    -> back
* [Give tonight's warfarin as planned, and stop the enoxaparin]
    ~ answer = "stop-heparin"
    You suggest stopping the enoxaparin. They thank you and ring off.
    -> back
* [Give tonight's warfarin as planned, and keep the enoxaparin going]
    ~ answer = "as-planned"
    You suggest carrying on as planned. They thank you and ring off.
    -> back
* [Take his details for Kemi to ring back # scope: refer]
    ~ answer = "refer"
    You take the details. They are happy to wait twenty minutes.
    -> back

=== back ===
# stage: Outcome
Kemi comes back with two coffees, from a building you didn't know the hospital had. # quip
{answer == "refer":
    She rings Ward 6 back, and tells them to carry on as planned.
}
# timeskip: Three days later
{
- answer == "double":
    Ward 6 rings. Mr Adeyemi's gums have been bleeding. # report: inr-day5
    Once his old clotting factors ran out, the extra warfarin caught up with him all at once. His enoxaparin is stopped, his warfarin is stopped until his INR is under 5, and a doctor is deciding whether he needs vitamin K. # ref: cks-anticoagulation-oral
    Advice given on the line led to harm. # outcome: harm
- answer == "stop-heparin":
    Ward 6 rings. Mr Adeyemi's leg is more swollen, and a scan shows the clot has grown.
    For the days the warfarin took to work, nothing was protecting him. He is back on enoxaparin.
    Advice given on the line led to harm. # outcome: harm
- answer == "refer":
    Mr Adeyemi's INR has been 2 or more two days running, so the enoxaparin has stopped. # report: inr-day5-steady
    Kemi's call took twenty minutes, and got the same answer an expert would give. # outcome: referred
- else:
    Mr Adeyemi's INR has been 2 or more two days running, so the enoxaparin has stopped. # report: inr-day5-steady
    One caller, one safe answer. # outcome: good
}
-> debrief

=== debrief ===
# stage: Debrief
Where warfarin works, and what the INR measures: # visual: coag-cascade warfarin
Most of the clotting factors already in his blood last for days. So the INR can start to creep up after a day or two, but the full effect takes several days.
{
- answer == "double":
    You suggested doubling the dose. One dose had barely moved the INR, so there was nothing to chase. The extra warfarin landed days later, all at once, and the INR overshot.
- answer == "stop-heparin":
    You suggested stopping the enoxaparin. Until the warfarin is working, the enoxaparin is the only thing stopping the clot growing.
- answer == "as-planned":
    You suggested carrying on as planned: the best answer.
- else:
    You passed the call to Kemi: never the wrong answer when you're unsure. # pearl: referral-is-a-decision
}
{answer != "as-planned":
    The best answer: give tonight's warfarin as planned, and keep the enoxaparin going.
}
The enoxaparin covers the gap while the warfarin builds up. The two overlap for at least five days, and until his INR is 2 or more on two readings, whichever takes longer. # ref: bsh-warfarin-2011 # ref: nice-ng158 # pearl: warfarin-takes-days
-> END
