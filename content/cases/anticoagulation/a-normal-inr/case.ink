// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
// Foundation, advice line 2 of 3: a practice nurse wants to raise apixaban because the INR is normal.
// One decision. Teaches that the INR is for warfarin, and what to check on a DOAC. Feedback comes two weeks later.

VAR tier = "foundation"   // set by the player from ?tier=
VAR tier_level = 1        // set by the player: 1, 2 or 3

VAR answer = ""           // increase | switch | keep | refer

-> opening

=== opening ===
# stage: History
The anticoagulation advice line again. Kemi has heard a rumour about a working coffee machine on the fourth floor, and gone to check. # quip
# speaker: kemi
“Same as before: anything you're not sure about, take a number.”
The diagram above the desk: the chain that ends in a clot, and the drugs that slow it down. # visual: coag-cascade chain
* [Pick up] -> call

=== call ===
# stage: Decision
# speaker: practice
“Hello, it's the practice nurse at Elm Road surgery. Mrs Fenwick, 78, is on apixaban for AF. Someone added a clotting screen to her routine bloods.”
She reads them out. # report: apixaban-routine
# speaker: practice
“Her INR's completely normal. So is the apixaban even doing anything? Should we increase it?”
* [Increase her dose, and recheck her INR in a week]
    ~ answer = "increase"
    You suggest a higher dose. She says she'll let the GP know.
    -> checks
* [Switch her to warfarin, and check her INR in a week]
    ~ answer = "switch"
    You suggest warfarin. She says she'll let the GP know.
    -> checks
* [Keep her dose as it is, and check her kidneys and blood count]
    ~ answer = "keep"
    You suggest those checks. She says she'll let the GP know.
    -> checks
* [Take her details for Kemi to ring back # scope: refer]
    ~ answer = "refer"
    You take the details.
    -> checks

=== checks ===
While you write up the call: what would actually tell you something useful about her apixaban? # pick: apixaban-checks
* [Done] -> back

=== back ===
# stage: Outcome
Kemi is back. The fourth-floor machine was a myth. # quip
{answer == "refer":
    She rings the practice back, and tells them to keep the dose and check her kidneys, blood count and missed doses.
}
# timeskip: Two weeks later
{
- answer == "increase":
    Mrs Fenwick came into A&E with a nosebleed that took an hour to stop. She had been taking a dose higher than she needed. # outcome: harm
- answer == "switch":
    Mrs Fenwick is on warfarin now, with INR checks every week, and is not sure why she was moved. # outcome: partial
- answer == "refer":
    Her kidneys and blood count were fine. She admitted she often forgot the evening dose, and now has a pill organiser. # outcome: referred
- else:
    Her kidneys and blood count were fine. She admitted she often forgot the evening dose, and now has a pill organiser. # outcome: good
}
-> debrief

=== debrief ===
# stage: Debrief
{
- answer == "increase":
    You suggested increasing her apixaban.
- answer == "switch":
    You suggested switching her to warfarin.
- answer == "keep":
    You suggested keeping her dose and checking her kidneys and blood count.
- else:
    You passed the call to Kemi: never the wrong answer when you're unsure. # pearl: referral-is-a-decision
}
Where apixaban works: # visual: coag-cascade doac
And what the INR measures: # visual: coag-cascade inr
The three answers, as an examiner would explain them:
Increasing the dose: chasing a number that doesn't apply. A higher dose than she needs raises her bleeding risk for no gain.
Switching to warfarin: it would make the INR mean something, but swaps a tablet that needs no routine blood test for one that needs them often, and more interactions. A number is not a reason to switch.
Keeping her dose, and checking her kidneys and blood count: the best answer. Her kidneys clear part of her apixaban, her blood count shows quiet bleeding, and only she knows whether she takes it. # ref: cks-anticoagulation-oral # pearl: inr-is-for-warfarin
-> END
