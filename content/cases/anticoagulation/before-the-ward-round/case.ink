// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
// Advanced, part 2 of 2: the medical ward, the morning after Mrs Lowe's fall. A stretch: score her risks, predict the consultant's call on her anticoagulation, then review her medicines for falls.
// The decision on anticoagulation is the consultant's; the learner's is what to raise. Consequences three months later.

VAR tier = "advanced"     // set by the player from ?tier=
VAR tier_level = 3        // set by the player: 1, 2 or 3

VAR predict = ""          // warfarin | stop | aspirin | switch
VAR chadsvasc_points = 0  // set by the pick
VAR orbit_points = 0      // set by the pick
VAR ward_round_harmful = 0
VAR ward_round_missed = 0

-> opening

=== opening ===
# stage: History
The care of older people ward, 08:30. You're the advanced practitioner, getting the patients ready for Dr Mensah's ward round at ten.
Mrs Lowe came up overnight: the fall, the scalp cut, the INR of 6.4 and the clear scan. Her warfarin is held, and she had vitamin K last night.
# speaker: patient
“They tell me I'm here so you can find out why I keep falling. I could have told you: I stand up and it all goes grey.”
-> ask

=== ask ===
+ {not ask_bp} [Check her lying and standing blood pressure] -> ask_bp
+ {not ask_clinic} [Look at her anticoagulation clinic record] -> ask_clinic
+ {not ask_bloods} [Look at this morning's bloods] -> ask_bloods
+ {not ask_meds} [Go through her medicines with her] -> ask_meds
* [Get ready for the ward round] -> score

=== ask_bp ===
-> bp ->
-> ask

=== bp ===
Lying, 142/80. After three minutes standing, 112/70, and she grips the rail: “There it goes.” A drop of 30. # obs: BP 142/80 lying, 112/70 standing
->->

=== ask_clinic ===
-> clinic ->
-> ask

=== clinic ===
Her time in the therapeutic range over the last six months is 58%, and her INRs have swung from 1.6 to 4.4, before last night's 6.4. # report: clinic-record
->->

=== ask_bloods ===
Her INR is 2.4 this morning. Haemoglobin 124, eGFR 64. She weighs 58 kg. # report: bloods
-> ask

=== ask_meds ===
Her medicines. # medicines
# speaker: patient
“The little white one for my blood pressure was added in the spring. The sleeping tablet I've had for years. I can't sleep without it.”
-> ask

=== score ===
# stage: Decision
{not ask_bp:
    First her lying and standing blood pressure.
    -> bp ->
}
{not ask_clinic:
    And her clinic record.
    -> clinic ->
}
Dr Mensah likes the scores worked out before she arrives. NICE uses CHA₂DS₂-VASc for stroke risk, and ORBIT for bleeding risk. # ref: nice-ng196 # ref: mdcalc-cha2ds2-vasc # ref: mdcalc-orbit
Her stroke risk first. # pick: chadsvasc
* [Now her bleeding risk] -> score_orbit

=== score_orbit ===
Her bleeding risk. # pick: orbit
* [Then predict the decision] -> predict_it

=== predict_it ===
Her CHA₂DS₂-VASc is 4, and her ORBIT is 1: a high stroke risk, and a low bleeding risk. {chadsvasc_points != 4 or orbit_points != 1: You scored {chadsvasc_points} and {orbit_points}.}
The decision about her anticoagulation is Dr Mensah's. But what do you think she'll decide? Look up what NICE says about falls, and about poor control on warfarin. # ref: nice-ng196
* [Restart her warfarin as before, once her INR is under 5]
    ~ predict = "warfarin"
    -> round
* [Stop her anticoagulation: she's falling]
    ~ predict = "stop"
    -> round
* [Swap her warfarin for aspirin]
    ~ predict = "aspirin"
    -> round
* [Keep her anticoagulated, but switch her from warfarin to a DOAC]
    ~ predict = "switch"
    -> round

=== round ===
# stage: Prescribing
Ten o'clock. Dr Mensah listens to your summary, and looks at the clinic record.
# speaker: consultant
“Falls aren't a reason to stop. Her stroke risk is high and her bleeding risk is low. But her warfarin is all over the place: an INR of 6.4 this week, and 58% in range. Let's switch her to apixaban.”
{predict == "switch": You called it.|You predicted something else.}
# speaker: consultant
“Which dose? She's 86, and 58 kg.”
She meets two of the three criteria for the lower dose: aged 80 or over, and 60 kg or less. So 2.5 mg twice a day, started once her INR is under 2. # ref: smpc-apixaban
You stop the warfarin, and write up apixaban. # stop: warfarin
# start: Apixaban, 2.5 mg twice a day, from when her INR is under 2
# speaker: consultant
“And the falls? What else is on her chart?” # pick: ward-round
* [Finish the ward round] -> outcome

=== outcome ===
# stage: Outcome
{
- ward_round_harmful == 0 and ward_round_missed == 0:
    Dr Mensah agrees with all of it.
- ward_round_harmful > 0:
    Dr Mensah shakes her head at part of your list: her anticoagulation stays, and nothing gets added to it.
- else:
    Dr Mensah adds what you missed.
}
The doxazosin stops today, a plan to taper the zopiclone goes in her discharge letter, and the anticoagulation clinic hears about the switch. # stop: doxazosin
# timeskip: Three months later
At the falls clinic, Mrs Lowe's standing blood pressure barely drops. She's down to half a zopiclone, and no falls since she went home. No bleeds on apixaban.
{
- ward_round_harmful == 0 and ward_round_missed == 0:
    Everything you raised made it onto her plan. # outcome: good
- else:
    She got there, but because the consultant caught what your list didn't. # outcome: partial
}
-> debrief

=== debrief ===
# stage: Debrief
This was a **stretch**: deciding about anticoagulation was Dr Mensah's call. Gathering the facts, scoring them and having a view is where you help most.
Her scores: CHA₂DS₂-VASc 4 (aged 75 or over 2, female 1, high blood pressure 1); ORBIT 1 (aged over 74). # ref: mdcalc-cha2ds2-vasc # ref: mdcalc-orbit
NICE says don't withhold anticoagulation only because of someone's age or falls. Bleeding scores are mainly a prompt to fix what can be fixed. # ref: nice-ng196
NICE also says to reassess warfarin when control is poor: two INRs over 5, or one over 8, in six months, or a time in range under 65%. Hers was 58%, with a 6.4. # ref: nice-ng196
{
- predict == "warfarin":
    You predicted restarting warfarin as before. Safe for a while, but it would have left her with the swings that put her here.
- predict == "stop":
    You predicted stopping. With a CHA₂DS₂-VASc of 4, that leaves her stroke risk unprotected, for a risk that can be reduced.
- predict == "aspirin":
    You predicted aspirin. It doesn't prevent strokes from AF, and it still adds to bleeding.
}
The apixaban dose is a callback: two of the three criteria (aged 80 or over, 60 kg or less, creatinine 133 or more) mean 2.5 mg twice a day. One alone doesn't. # ref: smpc-apixaban
Her falls: NICE's falls guideline includes a medication review, and adjusting medicines that raise the risk. # ref: nice-ng249
The doxazosin: the BNF cautions postural hypotension, and her grey-outs began when it was added. # ref: bnf-doxazosin
The zopiclone: STOPP flags Z-drugs in older people, for daytime sedation and unsteadiness. After years on it, reduce it gradually. # ref: bnf-zopiclone # pearl: falls-are-a-medicines-question
Her medicines as you left them, beside an expert's. # compare
-> END
