// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
// Advanced: the major-bleed partner to 4294-a-fall-on-warfarin. A fall overnight on warfarin; who to see first (the
// registrar catches it if the learner doesn't, at no cost); the scan; then predict and prescribe the reversal.
// He does well whatever they choose: the debrief carries the lesson. Doses live in the learner formulary.

VAR tier = "advanced"     // set by the player from ?tier=
VAR tier_level = 3        // set by the player: 1, 2 or 3
VAR night_missed = 0      // set by the player: 1 if Bed 5 wasn't seen first
VAR ct_subdural_found = 0 // set by the player after the spot
VAR ct_subdural_missed = 0
VAR predict = ""          // both | vitamin-k | pcc | ffp
VAR rx = ""               // the chart: fix | good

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
The scan is done by 08:45. The images come up on the screen in the scanner's control room, long before any report. You look at them yourself. # spot: ct-subdural
* [Show Dr Achebe] -> report

=== report ===
Dr Achebe comes down to look at them with you.
{ct_subdural_found > 0:
    You show her what you found: fresh blood over the right side, pushing the brain across. She nods.
- else:
    She points to the pale crescent on the right, and the midline pushed across.
}
The scan again, with what she pointed to under Findings: # image: ct-subdural
The phone in the control room rings: the radiologist, who has seen it too. “Acute subdural on the right, with midline shift. Talk to neurosurgery. The written report will follow.”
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
“Hold his warfarin. He needs vitamin K into a vein, and Beriplex: our guideline says 25 to 50 units/kg. Write them up on his chart, and I'll ring the blood bank.”
-> write

=== write ===
# stage: Prescribing
His drug chart. He weighs 70 kg. If the system can't find a medicine, the BNF lists every medicine by its drug name. # obs: Weight 70 kg # prescribe: chart
* [Sign it # rx: fix]
    ~ rx = "fix"
    -> outcome
* [Sign it # rx: good]
    ~ rx = "good"
    -> outcome

=== outcome ===
# stage: Outcome
{rx == "fix":
    Dr Achebe reads your chart before the blood bank sends anything, and puts right what needs it.
}
The written CT report lands on the system while the blood bank is sending the prothrombin complex. # report: ct-head
The prothrombin complex goes in at 09:30. Dr Achebe rechecks his INR twenty minutes later: 1.2.
# timeskip: Ten days later
The neurosurgical centre took him that morning. On their repeat scan the clot had grown, and they drained it that afternoon. A week later they sent him back to Ward 9. Mr Hartley knows the day, and is cross about the hospital food. Whether he goes back on an anticoagulant is for his team to weigh up, with him.
{
- predict == "both" and rx == "good":
    # outcome: good
- predict == "refer" and rx == "good":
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
What the neurosurgeons do depends on the scan. A small subdural is often watched, with neuro obs and a repeat scan if he gets worse; one thicker than 10 mm, or pushing the midline across by more than 5 mm, is usually taken out, whatever his GCS. Either way, they'll want his warfarin reversed first. # ref: btf-subdural
Not fresh frozen plasma: NICE advises against it for reversing warfarin.
For a major bleed, vitamin K is 5 mg into a vein, once.
Did you search for "vitamin K"? The BNF lists it as **phytomenadione**, and so does the system. Search for the drug name. # ref: bnf-phytomenadione # pearl: vitamin-k-is-phytomenadione
Prothrombin complex: 25 to 50 units/kg into a vein, once; for his 70 kg, 1750 to 3500 units. Too much carries a risk of clots.
The BNF lists it as dried prothrombin complex, under its brands. Each hospital stocks its own brand, and its guideline names it: here, Beriplex. # ref: bnf-dried-prothrombin-complex
Compare *A fall on warfarin*: a minor bleed, where vitamin K alone was the answer, and prothrombin complex would have taken away all her protection for nothing. Match the reversal to the bleed.
His medicines as you left them, beside an expert's. # compare
-> END
