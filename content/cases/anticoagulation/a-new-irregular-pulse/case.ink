// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
// Advanced stretch, last: hard on purpose, and it says so. New AF found at a blood pressure check. Read the ECG,
// decide on rate control, take a history (the shop aspirin), score both risks, talk it through, choose, then write
// it on a free pad: at 89 and 52 kg, apixaban is 2.5 mg twice a day. Doses live in the learner formulary.

VAR tier = "advanced"     // set by the player from ?tier=
VAR tier_level = 3        // set by the player: 1, 2 or 3
VAR rhythm = ""           // af | flutter | ectopics | sinus
VAR rate = ""             // none | bisoprolol | digoxin | admit
VAR agent = ""            // doac | warfarin | warfarin-heparin | aspirin | refer
VAR rx = ""               // the pad: right | full-dose | warfarin | aspirin | other
VAR chadsvasc_points = 0  // set by the pick
VAR orbit_points = 0      // set by the pick
VAR talk_harmful = 0      // set by the pick
VAR talk_missed = 0

-> opening

=== opening ===
# stage: History
This one is **a stretch, and hard on purpose**: a lot of decisions in a row. Most people won't get them all right first time, and that's fine: it's where you'll learn most.
The surgery, a Thursday afternoon. Priya, the healthcare assistant, knocks.
# speaker: hca
“Mr Ashby's in for his blood pressure. It's fine, 138 over 82, but his pulse is all over the place. I did an ECG, like the protocol says.”
# speaker: patient
“I feel grand. I only came because the letter said to.”
He's 89, slight, and still walks to the shops every day. The scales say 52 kg. # medicines
* [Look at the ECG] -> ecg

=== ecg ===
# stage: Decision
His ECG. # ecg: ecg-af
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
* [Sinus arrhythmia]
    ~ rhythm = "sinus"
    -> rate_q

=== rate_q ===
{rhythm != "af":
    You look again with the marks on: the beats come at no pattern at all, and there's no P wave before any of them. Atrial fibrillation.
}
His heart rate is about 80 at rest, and he has no symptoms: no palpitations, no breathlessness, no dizziness.
Does he need anything to slow his heart today? One answer is best.
* [No: about 80 at rest and no symptoms. Recheck it at his review]
    ~ rate = "none"
    -> history
* [Start bisoprolol to slow it]
    ~ rate = "bisoprolol"
    -> history
* [Start digoxin to slow it]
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
+ {not ask_history} [Ask about his health: heart, stroke, diabetes, bleeding] -> ask_history
+ {not ask_bloods} [Look at last week's bloods] -> ask_bloods
* [Work out his risks] -> score

=== ask_meds ===
# speaker: patient
“The blood pressure one and the cholesterol one. Oh, and a baby aspirin from the chemist, for my heart. My brother swore by it.”
The aspirin isn't on his GP record.
-> ask

=== ask_history ===
High blood pressure for years. No heart attack, no heart failure, no stroke or mini-stroke, no diabetes. No bleeding he can remember, “bar shaving cuts”. A pint on Sundays.
-> ask

=== ask_bloods ===
Last week's bloods, from his blood pressure review. # report: bloods
-> ask

=== score ===
# stage: Decision
{not ask_meds:
    First, what he takes. He mentions a baby aspirin from the chemist, “for my heart”, which isn't on his record.
}
{not ask_history:
    And his health: high blood pressure, but no heart failure, stroke, diabetes, heart attack or bleeding.
}
{not ask_bloods:
    And his bloods: haemoglobin 138, eGFR 64, creatinine 90.
}
NICE uses CHA₂DS₂-VASc for stroke risk and ORBIT for bleeding risk. # ref: nice-ng196 # ref: mdcalc-cha2ds2-vasc # ref: mdcalc-orbit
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
You explain. # pick: talk
* [Decide on a treatment, with him] -> choose

=== choose ===
He's happy to take something, once he understands why. Look up what NICE offers. # ref: nice-ng196
Which do you offer him? One answer is best.
* [A DOAC, such as apixaban]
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
Check the dose in the BNF for his age, weight and kidneys, then write it. # ref: bnf-apixaban # ref: bnf-warfarin # prescribe: af
* [Issue it # rx: right]
    ~ rx = "right"
    -> outcome
* [Issue it # rx: full-dose]
    ~ rx = "full-dose"
    -> outcome
* [Issue it # rx: warfarin]
    ~ rx = "warfarin"
    -> outcome
* [Issue it # rx: aspirin]
    ~ rx = "aspirin"
    -> outcome
* [Issue it # rx: other]
    ~ rx = "other"
    -> outcome

=== refer ===
You write to the AF clinic, with his ECG, his bloods and his scores.
-> outcome

=== outcome ===
# stage: Outcome
# timeskip: Three months later
{
- agent == "refer":
    The AF clinic saw him five weeks later and started apixaban, 2.5 mg twice a day. Nothing happened in the wait, this time.
    # outcome: referred
- rx == "aspirin":
    Six weeks later his wife found him at breakfast unable to find his words, his right hand useless. A stroke, from a clot made in his heart. Aspirin doesn't prevent those.
    # outcome: harm
- rx == "full-dose":
    At his first review the practice pharmacist spotted the dose: 5 mg twice a day, for a man of 89 who weighs 52 kg. By then he'd had two nosebleeds and a bruise the size of a hand. The dose came down that day.
    # outcome: partial
- rx == "warfarin":
    He's on warfarin, with INR checks every week or two at first, and his INR has been up and down. He's protected, mostly, but a DOAC would have been simpler, and NICE's first choice.
    # outcome: partial
- rx == "right":
    He's taking apixaban twice a day, with no bleeding. {talk_harmful == 0 and talk_missed == 0:The aspirin has gone, and he knows what to come back about.|He's protected, though not everything was said that should have been.}
    {talk_harmful == 0 and talk_missed == 0 and rate == "none":
        # outcome: good
    - else:
        # outcome: partial
    }
- else:
    His prescription wasn't the one for him, and the practice pharmacist rang to sort it out. He's on the right dose now.
    # outcome: partial
}
-> debrief

=== debrief ===
# stage: Debrief
This was a **stretch**. If you got most of it, well done; if not, here's the thinking, step by step.
The rhythm: {rhythm == "af":you read it right, |}atrial fibrillation. No pattern to the beats, and no P waves.
Rate control: {rate == "none":rightly, nothing today|nothing was needed today}. His rate is about 80 at rest and he has no symptoms. {rate == "admit":An emergency shock is for AF that makes someone dangerously unwell. When nobody knows when it began, as with his, NICE offers rate control instead.} # ref: nice-ng196
The scores: CHA₂DS₂-VASc 3 (aged 75 or over 2, high blood pressure 1); ORBIT 2 (aged over 74, and the aspirin). Bleeding scores are mainly a prompt to fix what can be fixed: here, stopping the aspirin. # ref: mdcalc-cha2ds2-vasc # ref: mdcalc-orbit
{
- agent == "doac":
    The choice: a DOAC, the best answer. NICE offers one to anyone with AF and a CHA₂DS₂-VASc of 2 or more.
- agent == "warfarin":
    The choice: warfarin works, but NICE offers a DOAC first, and warfarin only if a DOAC isn't suitable.
- agent == "warfarin-heparin":
    The choice: warfarin with enoxaparin cover is how you start warfarin for a fresh clot, as in *Can we double it?*. New, stable AF has no fresh clot to cover, and NICE offers a DOAC first anyway.
- agent == "aspirin":
    The choice: aspirin doesn't prevent strokes from AF: NICE says not to offer it for that alone.
- agent == "refer":
    The choice: you referred him. Never wrong when you're unsure, but this is a decision a prescriber in primary care can often make: NICE offers a DOAC, and every week without one is a week unprotected.
}
NICE: a DOAC for a CHA₂DS₂-VASc of 2 or more; warfarin if a DOAC isn't suitable; never aspirin alone; and don't withhold it because of age or falls. # ref: nice-ng196
{agent != "refer":
    The dose, and the trap: apixaban is 5 mg twice a day, halved to 2.5 mg twice a day with two of three: age 80 or over, weight 60 kg or less, creatinine 133 or over. At 89 and 52 kg, he has two. # ref: bnf-apixaban # ref: smpc-apixaban
}
His medicines as you left them, beside an expert's. # compare
-> END
