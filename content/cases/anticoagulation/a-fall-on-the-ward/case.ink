// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
// Advanced: the major-bleed partner to a-fall-on-warfarin. A fall overnight on warfarin; who to see first (the
// registrar catches it if the learner doesn't, at no cost); the scan; then predict and prescribe the reversal.
// He does well whatever they choose: the debrief carries the lesson. Doses live in the learner formulary.

VAR tier = "advanced"     // set by the player from ?tier=
VAR tier_level = 3        // set by the player: 1, 2 or 3
VAR night_missed = 0      // set by the player: 1 if Bed 5 wasn't seen first
VAR ct_subdural_found = 0 // set by the player after the spot
VAR ct_subdural_missed = 0
VAR predict = ""          // both | vitamin-k | pcc | ffp
VAR vk = ""               // the vitamin K pad: right | low | other
VAR pcc = ""              // the prothrombin complex pad: right | under | over | other

-> opening

=== opening ===
# stage: History
08:00 on Ward 9. You're covering the ward this morning, and the night FY1 has left a typed handover. # list: night
# stage: Decision
Three patients before the ward round. # pick: night
* [Start the morning] -> start

=== start ===
{night_missed > 0:
    You've barely started when Dr Achebe, the medical registrar, puts her head round the door.
    # speaker: spr
    “Bed 5 fell on warfarin and he's more muddled? I've had a look. He needs a scan now. Come with me.”
- else:
    You go to Bed 5 first. Dr Achebe, the medical registrar, is on the ward, and you ask her to come too.
}
-> bedside

=== bedside ===
# stage: History
Mr Hartley, 84, in hospital with a chest infection. A bruise on his forehead the size of a plum. # medicines
# speaker: patient
“I'm fine, I keep telling them. What day is it?”
# speaker: nurse
“He knew the day yesterday. He's been sleepy since about seven.”
He opens his eyes to your voice and is muddled: GCS 14. His pupils are equal. Pulse 82 and irregular, blood pressure 158/84. # obs: HR 82 irregular; BP 158/84; GCS 14
His INR this morning: # report: bloods
# speaker: spr
“On warfarin, a head injury and new confusion. CT head now, please.”
* [Go with him to the scanner] -> scan

=== scan ===
# stage: Decision
The scan is done by 08:45, and the images are up before the report. You look at them yourself while you wait. # spot: ct-subdural
* [Read the report] -> report

=== report ===
The report comes through. # report: ct-head
{ct_subdural_found > 0:
    You saw it before the report did: fresh blood over the right side, pushing the brain across.
- else:
    Dr Achebe points to the pale crescent on the right, and the midline pushed across.
}
The scan with the findings marked: # image: ct-subdural
# speaker: spr
“I'll ring neurosurgery. The first thing they'll ask is whether his warfarin is reversed. Before you look anything up: what do you think he needs?”
One answer is best.
* [Vitamin K into a vein, and prothrombin complex]
    ~ predict = "both"
    -> agreed
* [Vitamin K into a vein]
    ~ predict = "vitamin-k"
    -> agreed
* [Prothrombin complex]
    ~ predict = "pcc"
    -> agreed
* [Fresh frozen plasma]
    ~ predict = "ffp"
    -> agreed
* [Ask the on-call haematologist before choosing # scope: refer]
    ~ predict = "refer"
    -> agreed

=== agreed ===
{
- predict == "both":
    # speaker: spr
    “Yes. Both.”
- predict == "vitamin-k":
    # speaker: spr
    “Vitamin K, yes, but it takes hours, and his bleed won't wait. He needs prothrombin complex as well.”
- predict == "pcc":
    # speaker: spr
    “Prothrombin complex, yes, but it wears off within hours. Vitamin K as well, so the reversal lasts.”
- predict == "ffp":
    # speaker: spr
    “Not plasma: it's slower and a lot of fluid. Prothrombin complex, with vitamin K.”
- predict == "refer":
    # speaker: spr
    “You can, but don't wait for them. For a bleed in the head, the blood bank releases prothrombin complex straight away, without a haematologist's say-so first. I'll let them know as we go. It'll be prothrombin complex and vitamin K, now.”
}
# speaker: spr
“Stop his warfarin. Then write up both, and I'll ring the blood bank: our guideline says Beriplex.” # hold: warfarin
-> write_vk

=== write_vk ===
# stage: Prescribing
First, the vitamin K. If the system can't find it, the BNF lists every medicine by its drug name. # prescribe: vitamin-k
* [Issue it # rx: right]
    ~ vk = "right"
    -> write_pcc
* [Issue it # rx: low]
    ~ vk = "low"
    -> write_pcc
* [Issue it # rx: other]
    ~ vk = "other"
    -> write_pcc

=== write_pcc ===
Now the prothrombin complex. The trust guideline says Beriplex, 25 to 50 units/kg by intravenous infusion, once. The drug chart says he weighs 70 kg. # prescribe: pcc
* [Issue it # rx: right]
    ~ pcc = "right"
    -> outcome
* [Issue it # rx: under]
    ~ pcc = "under"
    -> outcome
* [Issue it # rx: over]
    ~ pcc = "over"
    -> outcome
* [Issue it # rx: other]
    ~ pcc = "other"
    -> outcome

=== outcome ===
# stage: Outcome
{pcc != "right" or vk != "right":
    Dr Achebe reads your prescriptions before the blood bank sends anything, and puts right what needs it.
}
The prothrombin complex goes in at 09:30. Dr Achebe rechecks his INR twenty minutes later: 1.2.
# timeskip: Ten days later
Neurosurgery took him that afternoon and removed the clot. Mr Hartley is back on Ward 9, knows the day, and is cross about the hospital food. Whether he goes back on an anticoagulant is for his team to weigh up, with him.
{
- predict == "both" and vk == "right" and pcc == "right":
    # outcome: good
- predict == "refer" and vk == "right" and pcc == "right":
    # outcome: referred
- else:
    # outcome: partial
}
-> debrief

=== debrief ===
# stage: Debrief
{night_missed > 0:
    You didn't see Mr Hartley first. A fall on an anticoagulant with new confusion is a bleed in the head until a scan says it isn't: see them first, whatever else is on the list. # ref: nice-ng232
}
{
- predict == "both":
    You predicted both: the best answer.
- predict == "vitamin-k":
    You predicted vitamin K alone.
- predict == "pcc":
    You predicted prothrombin complex alone.
- predict == "ffp":
    You predicted fresh frozen plasma.
- predict == "refer":
    You asked haematology first. Asking is never wrong, but don't let it hold up prothrombin complex: delays have harmed patients, and trusts now agree when the blood bank can release it without waiting for a haematologist. # ref: nhse-pcc-delay # pearl: referral-is-a-decision
}
A head injury with a bleed, on warfarin, needs prothrombin complex straight away, and vitamin K with it: **both**. Prothrombin complex works within minutes, but some of the factors it gives last only hours (factor VII, about 6 hours). Vitamin K keeps the reversal going, as the liver makes new clotting factors over the next hours. # ref: nice-ng24 # ref: franchini-pcc-2010
Then recheck the INR, to be sure it's reversed, and give more if it isn't.
Not fresh frozen plasma: NICE advises against it for reversing warfarin.
{
- vk == "right":
    Vitamin K, written well: 5 mg into a vein, once.
- vk == "low":
    Your vitamin K dose was the smaller one, for a high INR with a minor bleed. For a major bleed it's 5 mg into a vein, once.
- else:
    For a major bleed, vitamin K is 5 mg into a vein, once.
}
Did you search for "vitamin K"? The BNF lists it as **phytomenadione**, and so does the system. Search for the drug name. # ref: bnf-phytomenadione # pearl: vitamin-k-is-phytomenadione
{
- pcc == "right":
    Prothrombin complex, written well: 25 to 50 units/kg, so 1750 to 3500 units for his 70 kg.
- pcc == "under":
    Your prothrombin complex dose was less than 25 units/kg: for his 70 kg, 1750 to 3500 units.
- pcc == "over":
    Your prothrombin complex dose was more than 50 units/kg: for his 70 kg, 1750 to 3500 units. Too much carries a risk of clots.
- else:
    Prothrombin complex: 25 to 50 units/kg into a vein, once; for his 70 kg, 1750 to 3500 units.
}
The BNF lists it as dried prothrombin complex, under its brands. Which brand is local: here, the guideline said Beriplex. # ref: bnf-dried-prothrombin-complex
Compare *A fall on warfarin*: a minor bleed, where vitamin K alone was the answer, and prothrombin complex would have taken away all her protection for nothing. Match the reversal to the bleed.
His medicines as you left them, beside an expert's. # compare
-> END
