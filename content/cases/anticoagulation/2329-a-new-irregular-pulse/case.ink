// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
// Advanced stretch, last: hard on purpose, and it says so. New AF found at a blood pressure check. Read the ECG,
// decide on the rate (bisoprolol), take a history (the shop aspirin joins his list), score both risks, decide
// through, choose, then work out his creatinine clearance and write up his medicines chart: start bisoprolol low,
// start any DOAC at his dose, stop the aspirin. Doses live in the learner formulary; the chart is judged against the
// plan in case.yaml.

VAR tier = "advanced"     // set by the player from ?tier=
VAR tier_level = 3        // set by the player: 1, 2 or 3
VAR rhythm = ""           // af | flutter | ectopics | sinus
VAR rate = ""             // none | bisoprolol | digoxin | admit
VAR agent = ""            // doac | warfarin | warfarin-heparin | aspirin | refer
VAR rx = ""               // the chart: stroke | double | bleed | slow | partial | good
VAR chadsvasc_points = 0  // set by the pick
VAR orbit_points = 0      // set by the pick
VAR discuss_harmful = 0   // set by the picks
VAR discuss_missed = 0
VAR counsel_harmful = 0
VAR counsel_missed = 0
VAR crcl = 0              // the learner's answer, entered in the calculator
VAR crcl_expected = 0     // the case's, from case.yaml
VAR crcl_right = 0        // 1 if their answer matches

-> opening

=== opening ===
# stage: History
This one is **a stretch, and hard on purpose**: a lot of decisions in a row. Most people won't get them all right first time, and that's fine: it's where you'll learn most.
The surgery, a Thursday afternoon. Priya, the healthcare assistant, knocks.
# speaker: hca
“Mr Ashby's in for his blood pressure. It's fine, 138/82, but his pulse is all over the place: irregular, and fast. I did an ECG, like the protocol says.” # obs: BP 138/82; Pulse irregular, fast
# speaker: patient
“I feel grand. My heart does a funny dance now and then, mind, since the summer. I only came because the letter said to.”
He's 89, slight, and still walks to the shops every day. The scales say 52 kg. # obs: Weight 52 kg # medicines
* [Look at the ECG] -> ecg

=== ecg ===
# stage: Decision
His ECG. # ecg: ecg-af-fast
What's the rhythm? One answer is best.
* [Atrial fibrillation]
    ~ rhythm = "af"
    -> rate_q
* [Atrial flutter]
    ~ rhythm = "flutter"
    -> rate_q
* [Sinus rhythm with frequent ectopic beats]
    ~ rhythm = "ectopics"
    -> rate_q
* [Sinus tachycardia]
    ~ rhythm = "sinus"
    -> rate_q

=== rate_q ===
{rhythm != "af":
    It's atrial fibrillation: the beats come at no pattern at all, and there's no P wave before any of them.
}
His heart rate is about 105 at rest. You pin down the funny dance: an uneven thumping in his chest, worse going up the stairs, there most days since the summer. It has never made him faint or dizzy. Otherwise he feels well: no chest pain, no breathlessness. # obs: HR 105 irregular # history: Palpitations since the summer, worse on the stairs
What's your plan for his heart rate? You'll write any medicines up later, on his chart. One answer is best.
* [Nothing for now: his blood pressure is fine. Recheck it at his review]
    ~ rate = "none"
    -> history
* [Plan to start a beta-blocker, such as bisoprolol]
    ~ rate = "bisoprolol"
    -> history
* [Plan to start digoxin]
    ~ rate = "digoxin"
    -> history
* [Send him to hospital today for a shock to restore the rhythm]
    ~ rate = "admit"
    -> history

=== history ===
# stage: History
Before deciding anything else, you find out more.
-> ask

=== ask ===
+ {not ask_meds} [Ask what he takes, including anything from a shop] -> ask_meds
+ {not ask_history} [Ask about his health: heart, valves, stroke, diabetes, bleeding] -> ask_history
+ {not ask_bloods} [Look at last week's bloods] -> ask_bloods
* [Work out his risks] -> score

=== ask_meds ===
# speaker: patient
“The blood pressure one and the cholesterol one. Oh, and a baby aspirin from the chemist, for my heart. My brother swore by it.”
The aspirin isn't on his GP record. You add it to his list. # found: Aspirin 75mg dispersible tablets, 75 mg oral once a day
-> ask

=== ask_history ===
High blood pressure for years. No heart attack, no heart failure, no stroke or mini-stroke, no diabetes. No heart valve trouble: no replacement valve, and no murmur ever heard. No bleeding he can remember, “bar shaving cuts”. A pint on Sundays. # history: Alcohol: a pint on Sundays
-> ask

=== ask_bloods ===
Last week's bloods, from his blood pressure review. # report: bloods
-> ask

=== score ===
# stage: Decision
{not ask_meds:
    He mentions a baby aspirin from the chemist, “for my heart”, which isn't on his record. You add it to his list. # found: Aspirin 75mg dispersible tablets, 75 mg oral once a day
}
{not ask_history:
    And his health: high blood pressure, but no heart failure, valve trouble, stroke, diabetes, heart attack or bleeding.
}
{not ask_bloods:
    And last week's bloods. # report: bloods
}
NICE uses CHA₂DS₂-VASc for stroke risk and ORBIT for bleeding risk. He's 89; everything else you need is in his notes. # ref: nice-ng196 # ref: mdcalc-cha2ds2-vasc # ref: mdcalc-orbit
His stroke risk first. # pick: chadsvasc
* [Now his bleeding risk] -> score_orbit

=== score_orbit ===
His bleeding risk. # pick: orbit
* [Talk it through with him] -> talk

=== talk ===
His CHA₂DS₂-VASc is 3: a high stroke risk. His ORBIT is 2: a low bleeding risk, and one point of it is the aspirin.
{chadsvasc_points != 3 or orbit_points != 2: You scored {chadsvasc_points} and {orbit_points}.}
# speaker: patient
“So what does all that mean for me?”
You talk it through, so he can decide. # pick: discuss
* [Decide together] -> choose

=== choose ===
He'd like to take something, now he understands why. Look up what NICE offers. # ref: nice-ng196
Which do you offer him? One answer is best.
* [A DOAC]
    ~ agent = "doac"
    -> write
* [Warfarin]
    ~ agent = "warfarin"
    -> write
* [Warfarin, with enoxaparin injections until his INR is in range]
    ~ agent = "warfarin-heparin"
    -> write
* [Aspirin, at a proper dose rather than the baby one]
    ~ agent = "aspirin"
    -> write
* [Refer him to the AF clinic before starting anything # scope: refer]
    ~ agent = "refer"
    -> refer

=== write ===
# stage: Prescribing
Check the doses for his age, weight and kidneys. Kidneys first: work out his creatinine clearance, by hand or with an online calculator. # ref: mdcalc-crcl # widget: crcl
{rate == "bisoprolol":
    You planned a beta-blocker for his rate, so bisoprolol goes on the chart too. The BNF gives no dose for AF: it's used off-label. Its lowest starting dose is the one for heart failure. Think about who he is. # ref: bnf-bisoprolol
}
Now write up his chart: decide on each medicine he takes, and start what he needs. # ref: bnf-apixaban # ref: bnf-rivaroxaban # ref: bnf-edoxaban # ref: bnf-dabigatran # ref: bnf-warfarin # prescribe: chart
* [Sign it # rx: stroke]
    ~ rx = "stroke"
    -> counsel
* [Sign it # rx: double]
    ~ rx = "double"
    -> counsel
* [Sign it # rx: bleed]
    ~ rx = "bleed"
    -> counsel
* [Sign it # rx: slow]
    ~ rx = "slow"
    -> counsel
* [Sign it # rx: partial]
    ~ rx = "partial"
    -> counsel
* [Sign it # rx: good]
    ~ rx = "good"
    -> counsel

=== counsel ===
# stage: Safety-netting
His prescription is ready. # pick: counsel
* [Book his review, a week from now] -> outcome

=== refer ===
You write to the AF clinic, with his ECG, his bloods and his scores.
-> outcome

=== outcome ===
# stage: Outcome
# timeskip: Three months later
{
- agent == "refer":
    The AF clinic saw him five weeks later, slowed his heart and started apixaban, 2.5 mg twice a day. Nothing happened in the wait. In a few weeks, it seldom does.
    # outcome: referred
- rx == "stroke":
    Six weeks later his wife found him at breakfast unable to find his words, his right hand useless. A stroke, from a clot made in his heart. Nothing on his chart was preventing those.
    # outcome: harm
- rx == "double":
    Ten days later he was in hospital, breathless and grey, with black stools. He needed a blood transfusion. There were two anticoagulants on his chart, each doing the other's job.
    # outcome: harm
- rx == "bleed":
    At his first review he'd had two nosebleeds and a bruise the size of a hand. The practice pharmacist found why on his chart, and sorted it that day.
    # outcome: partial
- rx == "slow":
    At his one-week review he'd been dizzy, with a pulse of 48. The bisoprolol came down.
    # outcome: partial
- rx == "partial":
    He's protected, mostly, but his chart wasn't the one an expert would have signed. The practice pharmacist sorted out the difference at his review.
    # outcome: partial
- else:
    He's taking his anticoagulant, with no bleeding, and his pulse has settled. {discuss_harmful + counsel_harmful + discuss_missed + counsel_missed == 0:The aspirin has gone, and he knows what to come back about.|He's protected, though not everything was said that should have been.}
    {discuss_harmful + counsel_harmful + discuss_missed + counsel_missed == 0:
        # outcome: good
    - else:
        # outcome: partial
    }
}
-> debrief

=== debrief ===
# stage: Debrief
This was a **stretch**. If you got most of it, well done; if not, here's the thinking, step by step.
The rhythm: {rhythm == "af":you read it right, |}atrial fibrillation. No pattern to the beats, and no P waves.
Rate control: {rate == "bisoprolol":rightly, |}bisoprolol. At about 105 at rest, NICE offers rate control, with a beta-blocker (or diltiazem or verapamil) first. It's off-label for AF, so the BNF gives no dose: start low at 89 and 52 kg, 1.25 or 2.5 mg once a day, and review within a week. # ref: nice-ng196 # ref: cks-atrial-fibrillation
{rate == "none":His blood pressure is fine, but his rate isn't: at 105, with palpitations on the stairs, it needs slowing.}{rate == "digoxin":Digoxin is for someone who barely moves; he walks to the shops every day.}{rate == "admit":An emergency shock is for AF that makes someone dangerously unwell. His has been going on for months, well past the first 48 hours, so NICE offers rate control instead.}
The scores: CHA₂DS₂-VASc 3 (aged 75 or over 2, high blood pressure 1); ORBIT 2 (aged over 74, and the aspirin, an antiplatelet). Bleeding scores are mainly a prompt to fix what can be fixed: stopping the aspirin takes his ORBIT down to 1. # ref: mdcalc-cha2ds2-vasc # ref: mdcalc-orbit
{
- agent == "doac":
    The choice: a DOAC, the best answer. NICE offers one to anyone with AF and a CHA₂DS₂-VASc of 2 or more.
- agent == "warfarin":
    The choice: warfarin works, but NICE offers a DOAC first, and warfarin only if a DOAC isn't suitable.
- agent == "warfarin-heparin":
    The choice: our anticoagulation protocol starts warfarin for AF slowly, with no heparin cover: 3 mg a day for a week, then by the INR. Enoxaparin cover is for a fresh clot, as in *Can we double it?*. And NICE offers a DOAC first anyway. # ref: ouh-anticoagulant-protocols
- agent == "aspirin":
    The choice: aspirin doesn't prevent strokes from AF: NICE says not to offer it for that alone.
- agent == "refer":
    The choice: you referred him, and a few weeks' wait for the clinic is usually fine: an anticoagulant for AF prevents strokes over years. In one large study, about 6 in 100 people with his score and no anticoagulant had a stroke or another clot within a year, or roughly 1 in 900 for each week of waiting. Months of delay do add up, and AF with a recent stroke or TIA is urgent. Otherwise, a prescriber in primary care who is confident with DOACs can often start one. # ref: olesen-2011
}
NICE: a DOAC for a CHA₂DS₂-VASc of 2 or more; warfarin if a DOAC isn't suitable; never aspirin alone; and don't withhold it because of age or falls. A DOAC suited him: his AF isn't from a valve problem, and he has no replacement valve, either of which would mean warfarin. # ref: nice-ng196 # ref: smpc-apixaban
{agent != "refer":
    The doses: any DOAC at his dose was right. Each has its own reductions, and he meets them: # ref: bnf-apixaban # ref: smpc-rivaroxaban # ref: smpc-edoxaban # ref: bnf-dabigatran
    • Apixaban 2.5 mg twice a day: with two of age 80 or over, weight 60 kg or less, creatinine 133 or over. He has the first two.
    • Rivaroxaban 15 mg once a day: with a creatinine clearance under 50.
    • Edoxaban 30 mg once a day: with a creatinine clearance of 50 or less, or a weight of 60 kg or less. He has both.
    • Dabigatran 110 mg twice a day: from age 80.
    Warfarin works too, but it isn't the best choice: NICE offers it only if a DOAC isn't suitable. # ref: nice-ng196
    His eGFR is 64, but his creatinine clearance is about 36: DOACs are dosed on creatinine clearance, not eGFR. # ref: mhra-dsu-2019-renal
}
{rx == "double":
    Two anticoagulants together: he needed one. A second adds bleeding and very little else, so before you start one, check for another, and stop it.
}
His medicines as you left them, beside an expert's. # compare
-> END
