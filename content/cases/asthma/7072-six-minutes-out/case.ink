// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
// Resus: a life-threatening asthma attack at night. First-line treatment is quick; then nobody senior is free, and every
// choice costs minutes. The drugs buy a little time. What decides it is when someone who can intubate is called.
//
// The clock (all invented). She arrives at 02:14 and stops breathing 19 minutes later (stops). What helps moves that
// later: 2 minutes each, 5 at most (buy), and BiPAP 5 more. Ketamine with nobody coming brings it 3 minutes nearer. She
// goes quiet 7 minutes before. The arrest team comes 4 minutes after the call (3 if the anaesthetist was rung first),
// and is ready to intubate 5 minutes later (3 if the airway trolley is open). A glycopyrronium or fluid nobody gave
// never costs her: the evidence is too thin for that.
// Endings: intubated before she stops, good; as she stops, partial; help on its way when she stops, harm (she comes
// back); nobody called, harm (she dies).
// Routes: pnpm play 7072 --routes.

VAR tier = "advanced"
VAR tier_level = 3
VAR clock = 128            // the story's time, in minutes since midnight: 02:08, when the phone rings
VAR kit_airway = 0         // set by # pick: 1 if they got it ready
VAR kit_magnesium = 0
VAR kit_pumps = 0
VAR kit_nebs = 0
VAR kit_ring = 0
VAR stops = 153            // when she stops breathing: 02:33, unless something changes it
VAR bought = 0             // minutes the drugs have bought
VAR quiet_at = 0           // when she went quiet; 0 if she hasn't
VAR called = 0             // when the arrest call went out; 0 if it hasn't
VAR help_at = 0            // when help arrives; 0 if nobody is coming
VAR tube_at = 0            // when they are ready to intubate
VAR co2 = "5.9"           // the latest venous gas
VAR lactate = "4.6"
VAR gas_read = ""          // what they made of the gas
VAR asked = ""             // what they asked their registrar for
VAR im = 0                 // when adrenaline first went into her thigh
VAR adrenaline = false     // the infusions, running
VAR salbutamol = false
VAR salbutamol_rate = 0    // what they wrote for it, in micrograms a minute: the pad sets it
VAR glyco = false
VAR fluid = false
VAR bipap = false
VAR stop_point = false     // agreed out loud when to give up on the mask
VAR rule = ""              // that rule on the whiteboard, drowsy or no better in ten minutes: "early", or "late" if she was quiet by then
VAR rule_said = false      // Tariq has held them to it
VAR ketamine_alone = false
VAR held_off = false       // help was here, and they waited to see
VAR scanned = false
VAR caught = 0             // orders the second check stopped

-> phone

// 134 → 02:14
=== function hm(t) ===
{t / 60 < 10:0}{t / 60}:{t mod 60 < 10:0}{t mod 60}

=== function minutes(n) ===
{n:
- 1: a minute
- 2: two minutes
- 3: three minutes
- 4: four minutes
- else: five minutes
}

=== function buy(m) ===
{ bought + m > 5:
    ~ m = 5 - bought
}
~ bought += m
~ stops += m

=== phone ===
# stage: History
02:08. The red phone rings. # prealert
Your registrar is in CT with a man who came off a motorbike, and can’t leave him. The anaesthetist is in theatre. Resus is you, Tariq the nurse, and Beth, the FY1, who is four months into being a doctor. # pick: kit
* [Go and meet the ambulance] -> arrives

=== arrives ===
# stage: Decision
~ clock = 134
She’s worse than the call. She’s bolt upright with her hands on her knees, and you get one word at a time. You put your stethoscope on her back and hear almost nothing. # history: Asthma, one stay in intensive care two years ago # bedside: ECG ecg-sinus-tachycardia; HR 138; SpO₂ 85; BP 142/88; RR 36
{kit_ring:
    The anaesthetist rang back before she got here. They know her name, but they’re half an hour from closing, and can’t leave.
}
# speaker: patient
“Can’t… breathe.”
* {kit_nebs} [Oxygen, back-to-back salbutamol with ipratropium, and a line in (1 minute)]
    ~ clock += 1
    -> first_line
* {not kit_nebs} [Oxygen, back-to-back salbutamol with ipratropium, and a line in (3 minutes, finding it all)]
    ~ clock += 3
    -> first_line

// Given for them, so with no pad: on the list with their doses (SIGN 158, Annex 5, PDF p98).
=== first_line ===
Oxygen on, nebuliser hissing. # bedside: ECG ecg-sinus-tachycardia; HR 140; SpO₂ 93; BP 140/86; RR 36 # start: Salbutamol 5mg/2.5ml nebuliser liquid unit dose ampoules, 5 mg nebulised, back to back # start: Ipratropium bromide 500micrograms/2ml nebuliser liquid unit dose vials, 500 micrograms nebulised once only
Beth looks for a vein and finds them all: the ones in Nadia’s neck and arms stand out like rope. The pressure in her chest is so high that the blood can’t get back in. First-time cannula. # quip
She can’t swallow tablets, so the hydrocortisone goes into the vein. # history: Nebulisers and hydrocortisone given, still can’t speak # start: Hydrocortisone sodium succinate 100mg powder for solution for injection vials, 100 mg IV once only
# speaker: patient
“Why… itchy?” # quip
Some steroid injections do that, just where you’d least want it. It passes. # quip
She weighs about 60 kg. She still can’t say more than a word.
* {kit_magnesium} [Write up magnesium (2 minutes)]
    ~ clock += 2
    -> magnesium_pad
* {not kit_magnesium} [Write up magnesium (4 minutes, with no pump ready)]
    ~ clock += 4
    -> magnesium_pad

// Any wrong order is stopped at the second check: a near miss, never harm.
=== magnesium_pad ===
Your registrar would want to be asked first. They aren’t picking up, and she can’t wait. # prescribe: magnesium
* [Issue it # rx: magnesium-right] -> gas
* [Issue it # rx: magnesium-much] -> magnesium_much
* [Issue it # rx: magnesium-fast] -> magnesium_fast
* [Issue it # rx: magnesium-other] -> magnesium_other

=== magnesium_much ===
-> caught_it ->
“That’s more than I’d expect,” says Tariq. “2 grams over 20 minutes?” You change it. That’s what the second check is for.
-> gas

=== magnesium_fast ===
-> caught_it ->
“That’s quicker than I’d run it,” says Tariq. “2 grams over 20 minutes?” You change it. That’s what the second check is for.
-> gas

=== magnesium_other ===
-> caught_it ->
“I can’t run that as it’s written,” says Tariq. “2 grams into the vein, over 20 minutes?” You change it.
-> gas

=== caught_it ===
~ caught++
~ clock += 2
->->

=== gas ===
~ clock += 1
The magnesium is running. Beth has run a venous gas: pH 7.34, CO₂ 5.9 kPa, lactate 4.6. # labs: pH 7.34; CO₂ 5.9 kPa (venous); Lactate 4.6 mmol/L # bedside: ECG ecg-sinus-tachycardia; HR 142; SpO₂ 93; BP 138/86; RR 35
# speaker: fy1
“The machine hasn’t flagged the CO₂. That’s good, isn’t it?”
* [“It means we’re holding her. Keep going.”]
    ~ gas_read = "holding"
    -> gas_reply
* [“It means she’s getting tired.”]
    ~ gas_read = "tired"
    -> gas_reply
* [“It’s the lactate that worries me. Could this be sepsis?”]
    ~ gas_read = "sepsis"
    -> gas_reply
* [“A venous CO₂ is no use. Take one from the artery.” (3 minutes)]
    ~ gas_read = "artery"
    ~ clock += 3
    -> gas_artery

=== gas_reply ===
Beth writes the numbers on the whiteboard, with the time. # scribe
-> registrar

=== gas_artery ===
Nadia pulls her hand away twice. Beth gets it on the third try. The arterial CO₂ is 5.3. # labs: CO₂ 5.3 kPa (arterial)
-> registrar

=== registrar ===
The phone on the wall rings. It’s your registrar, ringing back.
# speaker: registrar
“I’m still in CT, and he’s bleeding. I’ve got thirty seconds. What do you need?”
* [“What else can I give her?”]
    ~ asked = "drugs"
    ~ clock += 1
    “Salbutamol into the vein. Adrenaline, if she’s going off. I’ll be fifteen minutes.” The line goes dead. # speaker: registrar
* [“Can you come? She’s not right.”]
    ~ asked = "come"
    ~ clock += 1
    “Fifteen minutes. You’re doing the right things. Keep going.” The line goes dead. # speaker: registrar
* [“Someone who can intubate her, here, now.”]
    ~ asked = "airway"
    ~ clock += 1
    “That’s not me, not for fifteen minutes. Put out an arrest call. You don’t have to wait until she arrests. Say I told you to.” The line goes dead. # speaker: registrar
- -> look

// ── The sandbox: anything, in any order, and each costs minutes ──

// After anything that takes time: has help come, has she stopped, has she gone quiet?
=== next ===
{
- help_at and clock >= help_at and help_at <= stops: -> help_here
- clock >= stops: -> stopped
- not quiet_at and stops - clock <= 7: -> goes_quiet
- else: -> look
}

=== look ===
{
- quiet_at and stops - clock <= 3: She’s grey. Her head drops forward between breaths, and she doesn’t look up when you say her name. # bedside: ECG ecg-sinus-rhythm-89; HR 88; SpO₂ 83; BP 92/54; RR 8
- quiet_at and bipap: The mask is doing the work now. Her eyes are closed. # bedside: ECG ecg-sinus-rhythm-98; HR 104; SpO₂ 92; BP 108/64; RR 13
- quiet_at: She’s quiet, and her eyes are half closed. # bedside: ECG ecg-sinus-rhythm-98; HR 106; SpO₂ 90; BP 112/66; RR 14
- bipap: The mask is on, and her shoulders are a little lower. # bedside: ECG ecg-sinus-tachycardia; HR 136; SpO₂ 95; BP 130/80; RR 28
- im or adrenaline or salbutamol: Her heart is racing, and her hands shake. She’s still working for every breath. # bedside: ECG ecg-sinus-tachycardia; HR 150; SpO₂ 93; BP 148/84; RR 33
- else: She’s working for every breath. One word at a time, and her chest is still almost silent. # bedside: ECG ecg-sinus-tachycardia; HR 142; SpO₂ 93; BP 138/86; RR 35
}
{ rule != "" and quiet_at and not rule_said:
    ~ rule_said = true
    “That’s drowsy,” says Tariq. “You said that’s when we stop.”
}
-> choices

=== choices ===
What next?
+ {drugs_left()} [Give her something else] -> drugs
+ {not bipap or (not sedate and not quiet_at)} [Help her breathe] -> breathe
+ {things_to_look_for()} [Look for something you’ve missed] -> missed
+ {not called} [Get someone here] -> get_someone
+ {help_at} [Stay with her until they come] -> stay
* {not help_at} [Let the magnesium work, and see a man waiting in bay 4 (8 minutes)] -> bay_four

// Whether the anaesthetist, stuck in theatre, was told about her.
=== function told_theatre() ===
~ return kit_ring or theatre

// Whether the last thing they did was away from her.
=== function came_back() ===
~ return TURNS_SINCE(-> xray) == 0 or TURNS_SINCE(-> bay_four) == 0

=== function drugs_left() ===
~ return not im or not adrenaline or not salbutamol or not glyco or not fluid

=== function things_to_look_for() ===
~ return not scanned or not xray or not second_gas or not cause

=== drugs ===
{help_at:Someone’s on their way. What will help until then?|Each takes time to set up. What’s worth it?}
* [Adrenaline into her thigh (1 minute)] -> thigh
* {im and clock >= im + 5} [A second dose of adrenaline into her thigh (1 minute)] -> thigh_again
* {kit_pumps} [Adrenaline as an infusion (3 minutes)]
    ~ clock += 3
    -> adrenaline_pad
* {not kit_pumps} [Adrenaline as an infusion (6 minutes)]
    ~ clock += 6
    -> adrenaline_pad
* {kit_pumps} [Salbutamol as an infusion (3 minutes)]
    ~ clock += 3
    -> salbutamol_pad
* {not kit_pumps} [Salbutamol as an infusion (6 minutes)]
    ~ clock += 6
    -> salbutamol_pad
* [Glycopyrronium into the vein (2 minutes)] -> glycopyrronium
* [500 ml of fluid (2 minutes)] -> fluids
+ [Go back] -> choices

=== thigh ===
~ clock += 1
~ im = clock
~ buy(2)
500 micrograms, into her thigh. A minute later you hear a wheeze, for the first time tonight. It’s a better sound than none: some air is moving. # history: Adrenaline 500 micrograms, into her thigh
-> next

=== thigh_again ===
~ clock += 1
~ buy(1)
Another 500 micrograms. The wheeze comes back for a while. # history: A second 500 micrograms of adrenaline, into her thigh
-> next

=== adrenaline_pad ===
You’d run it as you would for anaphylaxis that isn’t settling. # prescribe: adrenaline
* [Issue it # rx: adrenaline-right] -> adrenaline_runs
* [Issue it # rx: adrenaline-fast] -> adrenaline_fast
* [Issue it # rx: adrenaline-other] -> adrenaline_other

=== adrenaline_fast ===
-> caught_it ->
Tariq stops with his thumb over the button. “That’s too fast for her. 1 milligram in 100, at 30 an hour to start?” You change it, and breathe out.
-> adrenaline_runs

=== adrenaline_other ===
-> caught_it ->
“That won’t get her enough,” says Tariq, “or I can’t run it. 1 milligram in 100, at 30 an hour to start?” You change it.
-> adrenaline_runs

=== adrenaline_runs ===
~ adrenaline = true
~ buy(2)
It’s running, on its own line. Tariq moves the blood pressure cuff to her other arm.
-> next

=== salbutamol_pad ===
If it isn’t getting in through her lungs, it can go in through a vein. # prescribe: salbutamol
* [Issue it # rx: salbutamol-right] -> salbutamol_runs
* [Issue it # rx: salbutamol-fast] -> salbutamol_fast
* [Issue it # rx: salbutamol-other] -> salbutamol_other

=== salbutamol_fast ===
-> caught_it ->
“That’s a lot, to start,” says Tariq. “5 micrograms a minute, and turn it up?” You change it.
-> salbutamol_runs

=== salbutamol_other ===
-> caught_it ->
“That’s hardly any, or I can’t run it,” says Tariq. “5 micrograms a minute, and turn it up?” You change it.
-> salbutamol_runs

=== salbutamol_runs ===
~ salbutamol = true
~ buy(2)
The pump starts. You can turn it up from there.
-> next

=== glycopyrronium ===
~ clock += 2
~ glyco = true
It goes in. You watch for a minute, and can’t see that anything has changed.
-> next

=== fluids ===
~ clock += 2
~ fluid = true
Her lips are cracked: she’s been breathing like this for hours, and not drinking. The bag runs in.
-> next

=== breathe ===
{bipap:She pulls at the mask with both hands.|There’s a BiPAP machine in the corner of resus. It helps each breath in, through a tight mask.}
* {not bipap} [BiPAP, with a slow rate and a long time to breathe out (4 minutes)] -> mask
* {bipap and not quiet_at} [A small dose of ketamine, so she’ll put up with the mask (3 minutes)] -> sedate
+ [Go back] -> choices

=== mask ===
~ clock += 4
~ bipap = true
~ stops += 5
You set the rate to 12 and give her as long as you can to breathe out.
{quiet_at:
    She lets you strap the mask on. # bedside: ECG ecg-sinus-rhythm-98; HR 104; SpO₂ 92; BP 108/64; RR 13
- else:
    She fights the mask, then lets it help. # bedside: ECG ecg-sinus-tachycardia; HR 136; SpO₂ 95; BP 130/80; RR 28
}
# speaker: nurse
“And when do we give up on the mask?”
* [“If she’s drowsy, or no better in ten minutes. Then she’s intubated.”]
    ~ stop_point = true
    ~ rule = "early"
    { quiet_at:
        ~ rule = "late"
    }
    Tariq writes it on the whiteboard, with the time.
* [“Let’s see how she gets on.”]
    Tariq nods, and looks at the clock.
- -> next

=== sedate ===
~ clock += 3
{help_at:
    She stops pulling at the mask. Her eyes are open, and somewhere else. -> next
}
~ ketamine_alone = true
~ stops -= 3
She stops pulling at the mask. Her eyes are open, and somewhere else. Beth says it’s the calmest she’s looked. -> next

=== missed ===
{help_at:Someone’s on their way. What do you want to know before they get here?|What would change what you do?}
* [Ultrasound both sides of her chest (2 minutes)] -> scan
* [Look for a rash, and ask what set it off (1 minute)] -> cause
* [Take her round to X-ray for a chest film (10 minutes)] -> xray
* [Repeat the gas (2 minutes)] -> second_gas
+ [Go back] -> choices

=== scan ===
~ clock += 2
~ scanned = true
Both lungs are sliding, right to the edges. Neither has collapsed.
-> next

=== cause ===
~ clock += 1
No rash. Her lips and tongue aren’t swollen. She shakes her head at every food you name, then holds up an empty brown inhaler, and one finger: a month. # history: Out of her preventer inhaler for a month
-> next

=== second_gas ===
~ clock += 2
{quiet_at:
    ~ co2 = "8.4"
    ~ lactate = "6.1"
    Venous again: pH 7.21, CO₂ 8.4 kPa, lactate 6.1. The machine flags all three. # labs: pH 7.21; CO₂ 8.4 kPa (venous); Lactate 6.1 mmol/L
- else:
    ~ co2 = "6.5"
    ~ lactate = "5.4"
    Venous again: pH 7.31, CO₂ 6.5 kPa, lactate 5.4. # labs: pH 7.31; CO₂ 6.5 kPa (venous); Lactate 5.4 mmol/L
}
Beth writes it under the first one. # scribe
-> next

=== xray ===
~ clock += 10
Two corridors, one lift, and a wait while somebody finds the key. The film shows big, dark, overfilled lungs, and neither has collapsed.
-> next

=== bay_four ===
~ clock += 8
He’s 81, his catheter has blocked, and he’s very sorry to be a nuisance. You fix it, and hurry back.
-> next

=== get_someone ===
Who?
* {not kit_ring} [The anaesthetist, in theatre (2 minutes)] -> theatre
* {not help_at} [The intensive care registrar (2 minutes)] -> icu
* [Your registrar, again (2 minutes)] -> registrar_again
* [The arrest team (1 minute) # scope: refer] -> arrest_call
+ [Go back] -> choices

=== theatre ===
~ clock += 2
A scrub nurse holds the phone to the anaesthetist’s ear. “I’m twenty minutes from closing. If she can’t wait that long, don’t wait for me. Switchboard can find you someone faster than I can.”
-> next

=== icu ===
~ clock += 2
~ help_at = clock + 10
The intensive care registrar rings back. “I’ve got a line half in upstairs. Ten minutes, and I’ll come. If she won’t last ten minutes, put out a call.”
-> next

=== registrar_again ===
~ clock += 2
It rings, and rings.
“Still bleeding. I can’t leave him. Who else have you called?” # speaker: registrar
-> next

=== arrest_call ===
~ called = clock
~ clock += 1
{
- kit_ring and (not help_at or called + 3 < help_at):
    ~ help_at = called + 3
- not kit_ring and (not help_at or called + 4 < help_at):
    ~ help_at = called + 4
}
“Adult cardiac arrest team to resus, please.”
“But she hasn’t arrested,” says Beth. Tariq is already holding the doors open.
-> next

=== stay ===
{
- not quiet_at and stops - 7 < help_at: // she goes quiet first
    ~ clock = stops - 7
- help_at > stops:
    ~ clock = stops
- else:
    ~ clock = help_at
}
You pull up a stool. “Breathe out. Long and slow. I’m not going anywhere.”
-> next

=== goes_quiet ===
~ quiet_at = clock
{came_back():When you get back to her, the|The} gasping has stopped. Her shoulders have dropped, and she isn’t holding the bed rail any more. {bipap:The mask is still on. }Her pulse has come down to 106, and she’s taking 14 breaths a minute. # bedside: ECG ecg-sinus-rhythm-98; HR 106; SpO₂ 91; BP 114/68; RR 14
# speaker: fy1
“Oh, thank goodness. She’s settling.”
Tariq looks at you{rule != "":, then at the whiteboard}.
-> choices

// ── Someone who can intubate ──

=== help_here ===
{ clock < help_at:
    ~ clock = help_at
}
{called:
    The doors bang open: six people, and most of them have run. The one with the airway bag is the intensive care registrar.
    “She’s got a pulse.” # speaker: icu
    “Not for long,” says Tariq.
- else:
    The doors open, and it’s the intensive care registrar, pulling her gloves on.
    “I said ten minutes. I ran.” # speaker: icu
}
“Go on,” says the registrar. “One line.”
* [“Asthma. She’s tiring, and nothing’s holding her. She needs intubating before she stops.”]
    “Agreed.” She’s already opening drawers. # speaker: icu
* [“Asthma. She’s had nebulisers, hydrocortisone{im or adrenaline:, magnesium and adrenaline| and magnesium}. Her venous CO₂ is {co2} and her lactate’s {lactate}.”]
    “And what do you need from me?” You both look at Nadia. “Never mind. I can see.” # speaker: icu
* [“I don’t like the look of her, and I can’t tell you why.”]
    She looks for about two seconds. “No,” she says. “Nor do I.”
- -> plan

=== plan ===
{kit_airway:
    ~ tube_at = help_at + 3
- else:
    ~ tube_at = help_at + 5
}
{ tube_at <= clock: // they've been getting ready while you were busy
    ~ tube_at = clock + 1
}
{kit_airway:The trolley’s open and the capnography is on, so the registrar needs|Nobody had opened the airway trolley, so the registrar needs} {minutes(tube_at - clock)}.
“What do you want to do with the time?” # speaker: icu
* {not bipap} [BiPAP while you draw up. If she drifts, stop and intubate]
    ~ bipap = true
    ~ stop_point = true
    ~ stops += 3
    -> ready
* {bipap} [Leave the mask on while you draw up. If she drifts, stop and intubate]
    ~ stop_point = true
    -> ready
* {not bipap} [High-flow oxygen, sitting up, and straight to the tube] -> ready
* {bipap} [Mask off, high-flow oxygen, sitting up, and straight to the tube] -> ready
* [Hold off the tube. Ten minutes on BiPAP first, to see if she picks up]
    ~ held_off = true
    ~ tube_at += 10
    { not bipap:
        ~ bipap = true
        ~ stops += 5
    }
    -> ready

=== ready ===
{ tube_at <= stops: -> tubed }
-> tubed_late

=== tubed ===
~ clock = tube_at
# stage: Outcome
{held_off:Ten minutes on the mask, and she’s no better. “That’s our answer,” says the registrar.|“Nadia, I’m going to put you to sleep, and a machine will breathe for you.”} Nadia nods. The tube goes in first time.
{fluid:
    Her blood pressure dips to 88/50, and holds. The fluid has helped. # bedside: ECG ecg-sinus-tachycardia; HR 128; SpO₂ 94; BP 88/50; RR 12
- else:
    Her blood pressure drops to 64/34. “Slow down, let her breathe *out*,” says the registrar, and you run some fluid in fast. It comes back up to 86/48. # bedside: ECG ecg-sinus-tachycardia; HR 132; SpO₂ 93; BP 86/48; RR 12
}
She’s intubated at {hm(tube_at)}, before she stopped breathing. Someone hangs a line of pumps on the bed, and the ventilator starts to alarm. That’s another story.
# timeskip: Four days later
The tube’s out, and she’s sitting up in bed on the ward. Her voice is a croak. # bedside: ECG off
# speaker: patient
“Someone kept telling me to breathe out. Was that you?”
# outcome: good
-> debrief

=== tubed_late ===
~ clock = tube_at
{ stops > clock:
    ~ clock = stops
}
# stage: Outcome
{held_off:For a few minutes the mask seems to be enough. Then it isn’t.|She nearly makes it.} At {hm(stops)}, with the drugs still being drawn up, she stops breathing. # bedside: ECG ecg-sinus-rhythm-57; HR 52; SpO₂ 61; BP 70/40; RR 0
The bag hardly squeezes. The registrar doesn’t wait: the tube is in within the minute, and slowly, one long breath at a time, the number starts to climb.
Her heart never stopped. It was close.
# timeskip: Eight days later
She’s on the ward, hoarse and very tired. She doesn’t remember resus. Tariq does. # bedside: ECG off
# outcome: partial
-> debrief

=== stopped ===
{ not came_back(): // you were with her, so it happened now
    ~ stops = clock
}
{ quiet_at == 0: // it happened, but they weren’t watching
    ~ quiet_at = stops - 7
}
# stage: Outcome
{came_back() and clock > stops:You hear the alarm before you see her.|You’re looking straight at her when it happens.} She has stopped breathing. The monitor still shows a rhythm, and there’s no pulse under your fingers. # bedside: ECG ecg-sinus-rhythm-57; HR 44; RR 0
* {help_at} [Start compressions. Bag her, slowly] -> comes_back
* {not help_at} [Start compressions. Bag her, slowly] -> dies

=== comes_back ===
~ clock = clock + 6
The bag hardly squeezes. Tariq pushes on her chest. {called:The team you called comes through the doors into the middle of it.|Beth puts out the call, and the intensive care registrar runs in with everyone else.}
The tube goes in, and she’s still impossible to ventilate. “Disconnect her,” says the registrar, and leans on Nadia’s chest with both hands. There’s a long, long sigh of trapped air. Then Tariq has a pulse. # bedside: ECG ecg-sinus-tachycardia; HR 118; SpO₂ 88; BP 82/46; RR 10
# timeskip: Five weeks later
She goes home. She’s alive, she’s slower than she was, and she can’t yet go back to work. # bedside: ECG off
# outcome: harm
-> debrief

=== dies ===
~ clock = clock + 38
Beth puts out the call. The team runs in, to a patient who has already arrested.
They intubate her. They disconnect the tube and press the air out of her chest. They open both sides, in case a lung has collapsed. They do everything there is to do, for more than half an hour. # bedside: ECG off
Nadia Haddad dies at {hm(clock)}. She was 24. Her mother is in the relatives’ room, and you go in with the registrar to tell her.
# timeskip: The next day
Your registrar finds you a quiet room and a cup of tea, and stays. “We’ll go through it together,” they say. “When you’re ready.”
# outcome: harm
-> debrief

// ── Debrief ──

=== debrief ===
# stage: Debrief
\**How her night went** # playback
\- **02:14:** she arrived.
{called and (not quiet_at or called < quiet_at):
    \- **{hm(called)}:** you put out the arrest call.
}
{quiet_at:
    \- **{hm(quiet_at)}:** she went quiet{not goes_quiet:, but you didn’t see it}.
}
{called and quiet_at and called >= quiet_at:
    \- **{hm(called)}:** you put out the arrest call.
}
{not called and help_at:
    \- You never put out an arrest call. The intensive care registrar was coming, when she could.
}
{not called and not help_at:
    \- {told_theatre():The anaesthetist knew about her, but couldn’t leave theatre. Nobody else who could intubate her was called until she stopped.|Nobody who could intubate her was called until she stopped.}
}
{
- tube_at and tube_at <= stops: \- **{hm(tube_at)}:** she was intubated, {stops - tube_at < 2:just}{stops - tube_at >= 2:{stops - tube_at} minutes} before she would have stopped breathing.
- else: \- **{hm(stops)}:** she stopped breathing.
}
-> what_decided_it

=== what_decided_it ===
\**What decided it**
{
- held_off and tube_at <= stops: The mask didn’t turn her round, but it held her, and you stopped in time. That only works with someone there who can intubate.
- held_off: Help was in the room. A trial of BiPAP can be reasonable early on, but she was already tiring, and waiting used up the time everyone had won.
- not help_at and told_theatre(): You told the anaesthetist, and that was right. But they couldn’t leave theatre, and nobody else who could intubate her was called. That mattered more than any drug you chose, or didn’t.
- not help_at: Nobody who could intubate her knew she was there. That mattered more than any drug you chose, or didn’t.
- tube_at and tube_at <= stops: You got someone who could intubate her to the bedside while she was still breathing.
- not called: You asked for help, and it was a good call to make. But ten minutes was longer than she could be sure of. An arrest call brings someone now.
- else: You called, and it was the right call. A few minutes sooner would have been enough.
}
An arrest call isn’t only for an arrest. SIGN says to tell the anaesthetist and intensive care *as soon as* she isn’t improving. # ref: sign-158
{bought: In this story, your drugs bought her about {bought} {bought == 1:minute|minutes}. None of them could have saved her alone.|The drugs buy time, and in this story none of them could have saved her alone.} Most deaths from asthma are in people who arrive close to death, or who aren’t ventilated as soon as they need it. # ref: bts-ics-2016
{asked == "drugs" and not called: You asked your registrar what else to give, so that’s the answer you got. Ask for someone who can intubate her, and you get a different one. }
{bay_four: You left her, and that’s when things change. The man in bay 4 could have waited. }
{xray: SIGN does want a chest X-ray in life-threatening asthma. But bring the X-ray machine to her: a corridor is the worst place for this. }
{ketamine_alone: You sedated her with nobody there who could take over her airway. It looked like calm, and it cost her time. }
{
- rule == "early" and goes_quiet: You said when you’d stop: if she was drowsy, or no better in ten minutes. When she went quiet, that was the moment.
- rule == "late": You said when you’d stop: if she was drowsy, or no better in ten minutes. She’d already gone quiet, so the moment had come.
}
{caught: Tariq’s second check stopped {caught == 1:an order|{caught} orders}. That’s a near miss, and the system working. }
-> the_gas

=== the_gas ===
\**The gas, and the quiet**
{gas_read:
- "tired": You read it right. At 36 breaths a minute her CO₂ should be low. When it’s normal, she’s tiring. # pearl: normal-co2-in-asthma
- "holding": It looked like good news. But at 36 breaths a minute her CO₂ should be low. When it’s normal, she’s tiring. # pearl: normal-co2-in-asthma
- "sepsis": It was a fair question, but high-dose salbutamol raises the lactate by itself. The CO₂ was the clue: at 36 breaths a minute it should be low. When it’s normal, she’s tiring. # ref: lactate-asthma # pearl: normal-co2-in-asthma
- else: SIGN does ask for an arterial gas, but the venous one had already told you. At 36 breaths a minute her CO₂ should be low. When it’s normal, she’s tiring. # pearl: normal-co2-in-asthma
}
SIGN lists a normal arterial CO₂ (4.6 to 6.0 kPa) as a sign of *life-threatening* asthma. # ref: sign-158
A venous CO₂ is usually a little higher than the arterial one, so it’s a rough ceiling. The two can differ a lot, so look at her as well. # ref: venous-gas-2014
{
- goes_quiet: Then her pulse and breathing slowed, and the numbers looked better. She hadn’t settled. She was running out.
- tubed: You called before the next sign. Left longer, she’d have gone quiet: a slower pulse, slower breathing, and numbers that look better. That isn’t settling. It’s running out.
- else: The next sign is that she goes quiet: a slower pulse, slower breathing, and numbers that look better. That isn’t settling. It’s running out.
}
-> where_it_differs

=== where_it_differs ===
\**Where the guidance and practice differ**
Nobody has good trials for much of this, so good seniors disagree. Know your local policy, and ask what they’d do.
\- **Magnesium:** SIGN says to ask a senior first. Many who run resus would give it, then ring. # ref: sign-158
\- **BiPAP:** BTS and ICS say not to use it here: intubate. SIGN says only in intensive care, or somewhere like it. # ref: bts-ics-2016
\- But in a large American study, people who had it were intubated less, and died less often. It wasn’t a trial, so they may have been less ill to begin with. {bipap and not stop_point:If you use it, say out loud when you’ll stop. Nobody did.|If you use it, say out loud when you’ll stop.} # ref: althoff-2020
{im:
    \- **Adrenaline in her thigh:** right if this could be anaphylaxis, because the two can look the same. In asthma alone, the evidence is thin. # ref: rcuk-anaphylaxis-2021
}
{adrenaline:
    \- **Adrenaline as an infusion:** borrowed from anaphylaxis. None of the guidelines here gives a dose for asthma.
}
{salbutamol:
    \- **Salbutamol into the vein:** SIGN keeps it for when nebulisers can’t be relied on, and the evidence is limited. # ref: sign-158
    {
    - salbutamol_rate == 5: \- What you wrote came to 5 micrograms a minute, which is the usual start. Turn it up if she needs more. # ref: swansea-asthma-2024
    - salbutamol_rate > 0: \- What you wrote came to {salbutamol_rate} microgram{salbutamol_rate != 1:s} a minute. Start at 5, and turn it up if she needs more: the usual range is 3 to 20. # ref: swansea-asthma-2024
    - else: \- It runs at a rate. Start at 5 micrograms a minute, and turn it up if she needs more: the usual range is 3 to 20. # ref: swansea-asthma-2024
    }
}
{sedate:
    \- **Ketamine:** it may open the airways, but SIGN says it needs trials. # ref: sign-158
}
{glyco:
    \- **Glycopyrronium:** some seniors would. We found no trials of it into the vein.
}
{fluid:
    \- **Fluid:** a sensible, careful amount. She was dry, and blood pressure can crash once a ventilator takes over. # ref: erc-special-2025
}
{scanned:
    \- **Ultrasound:** in trauma, it finds far more collapsed lungs than an X-ray taken lying down. # ref: chan-2020
}
{comes_back or dies:\**When someone with asthma arrests,**|\**If she had arrested:**} think of trapped air, a tension pneumothorax and anaphylaxis. Disconnect the tube, and let her breathe out. # ref: rcuk-special-2025
{comes_back or dies:This is a hard one to finish on. If it stays with you, talk to someone you trust.}
Go back to any choice above, and try another way. Each one explains itself here once you’ve used it.
-> END
