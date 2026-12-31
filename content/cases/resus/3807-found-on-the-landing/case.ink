// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
// Resus: a slow, broad rhythm that everyone calls complete heart block. It is a potassium of 8.9, in a man on dialysis
// who missed two sessions, and nobody knows. It is there to be found: his arm, the gas, his GP record, his neighbour.
//
// The clock (all invented). He arrives at 07:10, and his heart stops 15 minutes later (stops). Atropine, pacing,
// adrenaline and fluid buy nothing, and adrenaline makes his chest tight. Intensive care, rung early, can't come in time.
// Too little calcium holds him while it goes in, and 2 minutes more. A full dose,
// 3 minutes in, holds him: the clock can't hurt him after that. He gets worse 5 minutes before he stops.
// Endings: enough calcium in time, then 10% glucose with him, good; the same without the glucose, a low sugar, partial;
// his heart stops and they treat the potassium, harm (he comes back); they try two other causes first, and the calcium
// goes in too late, harm (he dies).
// The pacer never captures: spikes with no beat after them, at any current, so his pulse and blood pressure stay low.
// Fentanyl 25 micrograms (our choice: half of the 50 micrograms IV that NHS England 2020, PDF p83, and PHECC, in EUSEM
// 2025, PDF p18, give for severe pain, because he is so shocked). Named but not on his chart, as the atropine is, so the
// debrief's comparison doesn't mark it as a mistake.
// Before the answer, nothing but his results and what they go and find may name kidneys, dialysis or potassium.
// Routes: pnpm play 3807 --routes.

VAR tier = "advanced"
VAR tier_level = 3
VAR clock = 425            // the story's time, in minutes since midnight: 07:05, when the phone rings
VAR kit_bone = 0           // set by # pick: 1 if they got it ready
VAR kit_pads = 0
VAR kit_gas = 0
VAR journey_glucose = 0    // set by # pick: 1 if it goes with him
VAR journey_sugars = 0
VAR journey_more = 0
VAR journey_saline = 0
VAR stops = 445            // when his heart stops: 07:25, unless something changes it
VAR worse = false          // the turn for the worse has been told
VAR looked = 0             // when they looked him over; 0 if they haven't. So too the rest
VAR gas_at = 0
VAR record_at = 0
VAR neighbour_at = 0
VAR ecg_at = 0
VAR atropine = false
VAR paced = false
VAR turned_up = false      // the pacer, as far as it goes
VAR eased = false          // had something for the pain of it
VAR ready = 431            // when there was a way in, so when they could first have looked for the cause
VAR infusion = false
VAR fluid = false
VAR rang_consultant = false
VAR rang_renal = false
VAR second_gas = false
VAR waited_lab = false
VAR short_dose = false     // too little calcium went in
VAR too_late = false       // they went for calcium, but his heart stopped before it worked
VAR wrote_calcium = false  // and it had been written up
VAR calcium_at = 0         // when a full dose had worked; 0 if it hasn't
VAR salt = ""              // which calcium
VAR blind = false          // calcium before the gas
VAR done = ""              // what they said when asked if they were done
VAR insulin = false
VAR insulin_low = false
VAR salbutamol = false
VAR icu_at = 0             // when they rang intensive care about him, before he was any better; 0 if they didn't
VAR told_icu = false       // rang them only once the calcium had worked
VAR caught = 0             // orders the second check stopped
VAR misses = 0             // rounds of the arrest spent on something else
VAR arrested = false

-> phone

// 434 → 07:14
=== function hm(t) ===
{t / 60 < 10:0}{t / 60}:{t mod 60 < 10:0}{t mod 60}

=== phone ===
# stage: History
07:05. The red phone rings. # prealert
Your consultant is driving in, twenty minutes away. Resus is you, Tariq the nurse, and Beth, the FY1, who is five months into being a doctor. # pick: kit
* [Go and meet the ambulance] -> arrives

=== arrives ===
# stage: Decision
~ clock = 430
He’s grey, and cold to touch, in a thick jumper and one slipper. There’s confetti stuck to the slipper. He opens his eyes when you say “Leon?”, and closes them again. The crew hand over in two breaths. There’s nothing new. # history: Found collapsed on the landing at 06:25; how long he’d been there isn’t known # bedside: ECG rhythm-slow-broad; HR 40; SpO₂ 94; BP 78/40; RR 26
His pulse is 40, and his blood pressure 78/40.
There’s a bank card in his pocket. Tariq writes *Leon Baptiste* on a wristband, then presses along his right arm and shakes his head.
“They’ve had the only two veins. I’ll go into the bone.” # speaker: nurse
* {kit_bone} [Into the bone, just below his knee (1 minute)]
    ~ clock += 1
    -> way_in
* {not kit_bone} [Into the bone, just below his knee (3 minutes, finding the drill)]
    ~ clock += 3
    -> way_in

=== way_in ===
~ ready = clock
The needle’s in, and it flushes. Leon hardly flinches.
# speaker: fy1
“Complete heart block, then. Atropine, and pace him?”
* [“Atropine first. Then we’ll see.” (1 minute)] -> give_atropine
* [“Get them ready. I’m not sure yet.”]
    Beth lines them up on the trolley.
    -> next
* [“What else makes a heart go this slowly?”]
    “I’d have to look it up,” says Beth, and reaches for a phone.
    -> next

// ── The sandbox: anything, in any order, and each costs minutes ──

// After anything that takes time: has his heart stopped, or is he about to?
=== next ===
{
- clock >= stops: -> runs_together
- not worse and stops - clock <= 5: -> turns
- else: -> look
}

=== turns ===
-> worsens ->
-> choices

=== worsens ===
~ worse = true
His head rolls to one side, and it takes a hard squeeze of his shoulder to get his eyes open. His blood pressure is 62/34. # bedside: ECG rhythm-slow-broad; HR 40; SpO₂ 90; BP 62/34; RR 28
# speaker: nurse
“He’s going the wrong way. What are we treating?”
->->

=== look ===
{
- worse: He’s barely answering. The pulse is still 40, and the complexes look wider than when he came in. # bedside: ECG rhythm-slow-broad; HR 40; SpO₂ 90; BP 60/32; RR 28
- else: He’s drowsy, and cold, and breathing fast. The pulse is still 40. # bedside: ECG rhythm-slow-broad; HR 40; SpO₂ 94; BP 78/40; RR 26
}
-> choices

=== choices ===
What next?
+ {things_to_find()} [Find out more] -> find_out
+ [Give him something] -> give
* {kit_pads} [Pace him through the pads (4 minutes)]
    ~ clock += 4
    -> pace
* {not kit_pads} [Pace him through the pads (6 minutes, setting up)]
    ~ clock += 6
    -> pace
+ {not rang_consultant or not icu_at or ((record_at or gas_at) and not rang_renal)} [Ring someone] -> ring

=== function things_to_find() ===
~ return not looked or not gas_at or not ecg_at or not record_at or not neighbour_at or not second_gas

=== find_out ===
What do you want to know?
* [A 12-lead ECG (2 minutes)] -> twelve_lead
* [What his neighbour knows (1 minute)] -> ask_neighbour
* {kit_gas} [A blood gas (2 minutes)]
    ~ clock += 2
    -> gas
* {not kit_gas} [A blood gas (3 minutes, finding a syringe)]
    ~ clock += 3
    -> gas
* [What’s in his GP record (3 minutes)] -> gp_record
* [Look him over, top to toe (1 minute)] -> look_him_over
+ {gas_at} [Go back to the gas] -> gas_again
+ [Go back] -> choices

=== twelve_lead ===
~ clock += 2
~ ecg_at = clock
Beth peels it off the machine and holds it up. # ecg: ecg-slow-broad
# speaker: fy1
“It is heart block. Look, the P waves and the wide bits don’t match.”
-> next

=== ask_neighbour ===
~ clock += 1
~ neighbour_at = clock
# speaker: neighbour
“I only know him to nod to. A minibus picks him up, three mornings a week. Brings him back at lunchtime, looking done in. I haven’t seen it for a week, now you say it.” # history: A minibus picks him up, three mornings a week, but not for the last week
-> next

=== gp_record ===
~ clock += 3
~ record_at = clock
Beth finds him by his name and roughly his age. The last nineteen letters are from the same place, and they all start the same way: “Reviewed on haemodialysis, Monday, Wednesday and Friday.” Nothing on his list slows the heart, and he’s never had heart trouble. # history: On haemodialysis, Monday, Wednesday and Friday, and no medicines that slow the heart
Today is Tuesday.
-> next

=== look_him_over ===
~ clock += 1
~ looked = clock
You cut the jumper off, and start at the top. No bump on his head, and his pupils are the same size. His ankles are swollen. Inside his left elbow there’s a long, old scar over a vein as thick as your finger. You put a hand on it, and it buzzes. # history: Old scar over a thick vein inside his left elbow, and it buzzes # history: Swollen ankles
-> next

=== gas ===
~ gas_at = clock
Beth comes back at a run, holding the printout. pH 7.12, potassium 8.9, creatinine 1,140, glucose 5.8. # labs: pH 7.12; Potassium 8.9 mmol/L; Creatinine 1140 µmol/L; Glucose 5.8 mmol/L
# speaker: fy1
“8.9? {looked or record_at or neighbour_at:Can it even be 8.9?|Nobody said anything about his kidneys.} It’ll be haemolysed: burst blood cells. Shall I run another?”
{
- clock >= stops: -> runs_together
- not worse and stops - clock <= 5: -> worsens ->
}
-> gas_choices

=== gas_again ===
pH 7.12, potassium 8.9, creatinine 1,140, glucose 5.8. Beth has underlined the second one.
-> gas_choices

=== gas_choices ===
* {not second_gas} [“Run it again. We need to be sure.” (4 minutes)] -> repeat_gas
* {not waited_lab} [“Send one to the lab, and we’ll wait for their number.” (2 minutes)] -> lab
+ {not short_dose} [“I believe it. Get the calcium.” (2 minutes)]
    ~ clock += 2
    -> calcium_pad
* {short_dose} [“I believe it. He needs more calcium.” (1 minute, to draw it up)]
    ~ clock += 1
    -> rest_of_it
+ [“Hold on to that. Something else first.”] -> look

=== repeat_gas ===
~ clock += 4
~ second_gas = true
Someone has got to the machine first, and Beth waits. pH 7.10, potassium 9.0, creatinine 1,150, glucose 5.7. # labs: pH 7.10; Potassium 9.0 mmol/L; Creatinine 1150 µmol/L; Glucose 5.7 mmol/L
“So that’s two,” says Beth.
-> next

=== lab ===
~ clock += 2
~ waited_lab = true
The tube goes off to the lab. They ring down straight away: they’ll be quick, and quick is forty minutes.
-> next

=== give ===
What are you giving him?
* [Adrenaline as an infusion (6 minutes)] -> adrenaline
* {not atropine} [Atropine (1 minute)] -> give_atropine
* {not short_dose} [Calcium (2 minutes, to draw it up)]
    ~ clock += 2
    -> calcium_pad
* {short_dose} [More calcium (1 minute, to draw it up)]
    ~ clock += 1
    -> rest_of_it
* [250 ml of fluid (2 minutes)] -> fluids
* {paced and not eased} [Something for the pain (2 minutes)]
    -> fentanyl ->
    His face loosens a little.
    -> next
+ [Go back] -> choices

=== give_atropine ===
~ clock += 1
~ atropine = true
500 micrograms, and a flush. You all watch the screen for a minute. 40. Still 40.
-> next

=== adrenaline ===
~ clock += 6
~ infusion = true
Tariq finds a pump, makes it up and sets it going. You turn it up, and turn it up again. His pulse is still 40. Then Leon {worse:groans, and drags a hand across his chest|presses a fist to his chest. “Tight,” he says}, and you turn it off.
-> next

=== fluids ===
~ clock += 2
~ fluid = true
It goes in slowly, through the bone. His blood pressure stays where it was.
-> next

=== pace ===
~ paced = true
{
- worse: Tariq sets it to 70, and starts turning up the current. Leon’s whole chest jerks with every spike, and he cries out. # bedside: ECG rhythm-slow-broad; HR 40; SpO₂ 90; BP 60/32; RR 30; PACING 70
- else: Tariq sets it to 70, and starts turning up the current. Leon’s whole chest jerks with every spike, and he cries out. # bedside: ECG rhythm-slow-broad; HR 40; SpO₂ 92; BP 76/40; RR 30; PACING 70
}
“It’s working! It says 70,” says Beth.
Your fingers are on the pulse in his neck. It’s 40.
-> pacing

=== pacing ===
* [“Turn it up.” (1 minute)]
    ~ clock += 1
    ~ turned_up = true
    Tariq turns it up, and then all the way up. Leon’s arms are jerking now as well. {eased:He groans|He cries out again}. Under your fingers, it’s still 40.
    -> still_pacing
* {not eased} [“Give him something for the pain.” (2 minutes)]
    -> fentanyl ->
    He stops crying out, but his chest still jerks with every spike. His pulse is still 40.
    -> still_pacing
* [“That’s not his pulse. Turn it off.”]
    The jerking stops. {eased:He|He stops crying out, and} lies still. Nothing else has changed.
    -> next

// Both of those take time, and his heart may not have it.
=== still_pacing ===
{ clock >= stops:
    Tariq turns the pacer off.
    -> runs_together
}
-> pacing

=== fentanyl ===
~ clock += 2
~ eased = true
Tariq unlocks the cupboard, and Beth checks it with him: 25 micrograms of fentanyl, given slowly.
->->

=== ring ===
Who?
* {not rang_consultant} [Your consultant (1 minute) # scope: refer] -> ring_consultant
* {not icu_at} [Intensive care (1 minute) # scope: refer] -> ring_icu
* {(record_at or gas_at) and not rang_renal} [The kidney team (1 minute) # scope: refer] -> ring_renal_early
+ [Go back] -> choices

=== ring_consultant ===
~ clock += 1
~ rang_consultant = true
{
- gas_at: “8.9? Then you know more than the ambulance did. What’s his heart doing, and what are you giving it?” An indicator ticks. “I’m {clock < 438:ten minutes away|stuck in traffic}. Don’t wait for me.” # speaker: consultant
- record_at: “Dialysis. And when did he last have it?” You don’t know. An indicator ticks. “Then think what that could be doing to his heart. Don’t wait for me.” # speaker: consultant
- looked: “A scar, over a vein that buzzes,” says your consultant, slowly. An indicator ticks. “Somebody made that on purpose. What for?”
- neighbour_at: “A minibus, three mornings a week,” says your consultant, slowly. An indicator ticks. “Where does it take him?”
- else: “Tell me about him.” You tell them about the pulse, the pressure and the wide complexes. “That’s the monitor.” An indicator ticks. “What does the rest of him look like?” # speaker: consultant
}
-> next

=== ring_icu ===
~ clock += 1
~ icu_at = clock
{
- gas_at: “8.9, with a pulse of 40? He’ll need to come to us. I’ve got somebody up here I can’t leave yet, so don’t wait for me. Treat that number now.” # speaker: icu
- record_at: “On dialysis, with complexes that wide? He’ll need to come to us. I’ve got somebody up here I can’t leave yet, so don’t wait for me. You know enough to treat him.” # speaker: icu
- else: “Slow, wide, drowsy, and no blood pressure to speak of. He’ll need to come to us. But I’ve got somebody up here I can’t leave yet, so find out what’s done this to him.” # speaker: icu
}
-> next

=== ring_renal_early ===
~ clock += 1
~ rang_renal = true
“*Leon?* We’ve been ringing him since Friday. He’s missed two sessions. {gas_at:8.9 will be right|His potassium will be sky high}. If his ECG’s changed, get calcium into him now, then ring me back.” # speaker: renal
-> next

// ── Calcium ──

=== calcium_pad ===
{ clock >= stops:
    ~ too_late = true
    -> runs_together
}
~ wrote_calcium = true
# stage: Prescribing
Tariq has both boxes open: calcium chloride, and calcium gluconate. “Which one, how much, and how fast?” # prescribe: calcium
* [Issue it # rx: calcium-chloride]
    ~ salt = "chloride"
    -> goes_in
* [Issue it # rx: calcium-gluconate]
    ~ salt = "gluconate"
    -> goes_in
* [Issue it # rx: calcium-too-little] -> too_little
* [Issue it # rx: chloride-too-much]
    ~ salt = "chloride"
    -> too_much
* [Issue it # rx: gluconate-too-much]
    ~ salt = "gluconate"
    -> too_much
* [Issue it # rx: chloride-too-fast]
    ~ salt = "chloride"
    -> too_fast
* [Issue it # rx: gluconate-too-fast]
    ~ salt = "gluconate"
    -> too_fast
* [Issue it # rx: chloride-other]
    ~ salt = "chloride"
    -> cant_give
* [Issue it # rx: gluconate-other]
    ~ salt = "gluconate"
    -> cant_give

// Tariq offers a right dose of the one they chose.
=== function one_dose() ===
{salt == "gluconate":30 ml of the gluconate, all three ampoules, over 10 minutes|10 ml of the 10% chloride, over 5 minutes}

=== caught_it ===
~ caught++
~ clock += 1
->->

=== too_much ===
-> caught_it ->
“That’s more than one dose,” says Tariq, turning the box round. “{one_dose()}?” You change it.
-> goes_in

=== too_fast ===
-> caught_it ->
“Not that quickly. He’s still got a pulse,” says Tariq. “{one_dose()}?” You change it.
-> goes_in

=== cant_give ===
-> caught_it ->
“That won’t be enough, or I can’t give it as it’s written,” says Tariq. “{one_dose()}?” You change it.
-> goes_in

=== too_little ===
~ clock += 3
{ clock > stops:
    ~ too_late = true
    -> runs_together
}
~ short_dose = true
~ clock += 7
~ stops += 12
~ worse = false
It goes in, slowly. Three minutes in, the complexes pull in a little, and his blood pressure comes up to 84/46. # bedside: ECG rhythm-slow-broad; HR 40; SpO₂ 94; BP 84/46; RR 26
By the time the syringe is empty, they’re as wide as they were.
“Did it work?” says Beth.
-> choices

// A full dose is 30 ml over 10 minutes (UKKA 2026, Table 12, PDF p78; RCUK 2025), so 3 ml a minute. Neither gives a
// speed for the rest of a split dose: the same one is the clinical lead's decision.
=== rest_of_it ===
“How much has he had?” says Tariq, and you tell him. He turns the box round. “A dose of this one is three ampoules. So the rest, at the same speed as a full dose: 3 ml a minute.” It starts to go in. # change: Calcium gluconate 10% solution for injection 10ml ampoules, 30 ml in all, undiluted IV at 3 ml a minute
~ salt = "gluconate"
-> goes_in

=== goes_in ===
~ clock += 3
{ clock > stops:
    ~ too_late = true
    -> runs_together
}
~ calcium_at = clock
You don’t take your eyes off the screen. Three minutes in, the complexes start to narrow. Then they speed up. Then there’s a P wave in front of every one. # bedside: ECG rhythm-narrowing; HR 75; SpO₂ 96; BP 104/62; RR 22
His pulse is 75, and his blood pressure is 104/62. He opens his eyes, and leaves them open.
{ not gas_at:
    ~ blind = true
    Beth has run a gas while you were busy: pH 7.12, potassium 8.9, creatinine 1,140, glucose 5.8. # labs: pH 7.12; Potassium 8.9 mmol/L; Creatinine 1140 µmol/L; Glucose 5.8 mmol/L
}
“What happened to the heart block?” Beth looks at the empty box, and then at you. “So are we done?”
* [“Nearly. Cardiology can have him, for a pacemaker.” (2 minutes)]
    ~ done = "cardiology"
    ~ clock += 2
    “What’s his potassium?” You tell them. “Then it’s not a pacemaker he needs.” # speaker: cardiology
* [“For now. Let’s watch him, and see if it holds.” (10 minutes)]
    ~ done = "watch"
    ~ clock += 10
    It holds. The phone goes, and it’s your consultant, from a queue of traffic.
    “Lovely. And what have you done about his potassium?” # speaker: consultant
    Nothing, so far. It’s as high as it was.
* [“No. This won’t last.”]
    ~ done = "no"
    It’s steadied his heart, and that’s all it’s done. His potassium hasn’t moved. Beth writes the time on the whiteboard.
- -> shift

// ── Shifting it: insulin with glucose, and salbutamol, in either order ──

=== shift ===
{insulin or salbutamol:And now?|What will bring it down?}
* {not insulin} [Write up insulin (5 minutes)] -> insulin_pad
* [Write up salbutamol (1 minute)] -> salbutamol_pad
+ {insulin or salbutamol} [Ring the kidney team (1 minute) # scope: refer] -> renal_call

=== insulin_pad ===
~ clock += 5
Tariq gets the insulin out of the fridge, a vial of Actrapid, and an insulin syringe. # prescribe: insulin
* [Issue it # rx: insulin-right] -> insulin_runs
* [Issue it # rx: insulin-no-glucose] -> insulin_alone
* [Issue it # rx: insulin-too-much] -> insulin_much
* [Issue it # rx: insulin-too-little] -> insulin_five
* [Issue it # rx: insulin-other] -> insulin_odd

=== insulin_alone ===
-> caught_it ->
“And the glucose?” says Tariq. “On its own, that’ll drop his sugar through the floor. 10 units, in 25 grams of glucose?” You change it.
-> insulin_runs

=== insulin_much ===
-> caught_it ->
“Say that number out loud for me,” says Tariq. You do. “10 units, in 25 grams of glucose?” You change it, and breathe out.
-> insulin_runs

=== insulin_five ===
-> caught_it ->
~ insulin_low = true
“I’ve seen five used,” says Tariq, “but the kidney guideline still says ten, for one this high.” You change it to 10 units, in 25 grams of glucose.
-> insulin_runs

=== insulin_odd ===
-> caught_it ->
“I can’t give that as it’s written,” says Tariq. “10 units, in 25 grams of glucose, over 15 minutes?” You change it.
-> insulin_runs

=== insulin_runs ===
~ insulin = true
Tariq and Beth check it together, out loud, and set it going.
{ renal_call:
    You ring the kidney team back.
    -> machine
}
-> shift

=== salbutamol_pad ===
~ clock += 1
Beth finds a mask and a box of nebules. # prescribe: salbutamol
* [Issue it # rx: salbutamol-right] -> salbutamol_runs
* [Issue it # rx: salbutamol-asthma-dose] -> salbutamol_small
* [Issue it # rx: salbutamol-other] -> salbutamol_odd

=== salbutamol_small ===
-> caught_it ->
“That’s what I’d give for asthma,” says Tariq. “For this it’s 10, at least.” You change it.
-> salbutamol_runs

=== salbutamol_odd ===
-> caught_it ->
“I can’t give that as it’s written,” says Tariq. “10 milligrams, through the nebuliser?” You change it.
-> salbutamol_runs

=== salbutamol_runs ===
~ salbutamol = true
The mask hisses. Leon frowns at it, which is the most he’s done all morning.
-> shift

=== renal_call ===
~ clock += 1
# stage: Safety-netting
{rang_renal:“Good, you’ve got him back.”|“Leon? *Leon Baptiste?* We’ve been ringing him since Friday.” There’s a hand over the phone, and a shout across a room. “He’s ours. Three mornings a week, through the fistula in his left arm. He’s missed two sessions.”} # speaker: renal
{ insulin: -> machine }
“What’s he had? Salbutamol won’t do it by itself. Get insulin into him now, with glucose.” # speaker: renal
* [Write up the insulin (5 minutes)] -> insulin_pad

=== machine ===
“We can have him on a machine in ninety minutes. If he can’t wait that long, or he won’t hold his blood pressure, intensive care can filter his blood instead.{not icu_at: Who else knows about him?}” # speaker: renal
{ icu_at: -> icu_comes }
* [Ring intensive care too (1 minute) # scope: refer]
    ~ told_icu = true
    ~ clock += 1
    “If it goes wide again, or his pressure drops, ring me, and I’ll come down with a filter. Don’t wait for the ninety minutes.” # speaker: icu
* {rang_consultant} [Ring your consultant again (1 minute)] -> ring_back
* {not rang_consultant} [Ring your consultant (1 minute)] -> ring_back
* [“Just us. He’s much better than he was.”]
    “For an hour, maybe. That potassium is still inside him. I’ll let intensive care know, in case he can’t wait.” # speaker: renal
- -> journey_up

=== icu_comes ===
The intensive care registrar has come down, and is reading the screen from the end of the bed.
“You rang early. Thank you. If it goes wide again, or his pressure drops, ring me, and I’ll bring a filter. Don’t wait for the ninety minutes.” # speaker: icu
-> journey_up

=== ring_back ===
~ clock += 1
“Well done. I’ll let intensive care know, so there’s a plan if he can’t wait.” # speaker: consultant
-> journey_up

=== journey_up ===
~ clock += 20
You watch the screen for the next twenty minutes. The complexes stay narrow. Your consultant comes in with their coat still on, and takes over resus.
Beth finds a phone number in his wallet, on a card for a wedding car. His daughter picks up on the second ring.
The kidney unit want him up there while they set the machine going. # pick: journey
* [Take him up] -> go_up

// The pick only counts once its scene is over, so where he ends up is settled here.
=== go_up ===
# stage: Outcome
{ journey_more:
    ~ caught++
    The nurse on the unit meets you at the door, and stops the second insulin. “Not until we’ve seen another potassium.”
}
{ journey_saline:
    ~ caught++
    {journey_more:They stop the saline as well.|The nurse on the unit meets you at the door, and stops the saline.} “Where did you think that was going to come out?”
}
{ journey_glucose: -> on_the_machine }
-> sugar_drops

// ── Endings ──

=== on_the_machine ===
# timeskip: Two hours after the insulin
Leon’s on the machine, and his potassium is 5.9 and falling. His blood sugar is 6.2. He’s asked three people for a sandwich. # bedside: ECG off
# speaker: patient
“She only gets married once. I wasn’t missing that for a needle in my arm.”
“Next time, ring us first,” says the nurse on the unit. “We can move a session. We like a wedding.”
# outcome: good
-> debrief

=== sugar_drops ===
{ journey_sugars:
    # timeskip: Ninety minutes after the insulin
    Leon’s waiting to go on the machine. The check on the half hour shows a blood sugar of 3.1. He says he feels a bit odd. # bedside: ECG off
    Glucose goes into his vein, and ten minutes later he’s back to normal. It was found because somebody was looking.
- else:
    # timeskip: Two hours after the insulin
    Leon’s on the machine, sweating through his gown. He’s pulling at the lines and calling the nurse by his daughter’s name. His blood sugar is 2.1. # bedside: ECG off
    Glucose goes into his vein. It’s twenty minutes before he knows where he is.
}
His potassium is coming down. By lunchtime he’s showing everybody the wedding.
# outcome: partial
-> debrief

=== runs_together ===
~ arrested = true
~ stops = clock
{
- too_late and rest_of_it: It isn’t all in him yet.
- too_late and wrote_calcium and salt == "chloride": The calcium’s written up. It isn’t in him yet. # stop: Calcium chloride 10% solution for injection 10ml pre-filled syringes # stop: Calcium chloride 14.7% solution for injection 10ml ampoules
- too_late and wrote_calcium: The calcium’s written up. It isn’t in him yet. # stop: Calcium gluconate 10% solution for injection 10ml ampoules
- too_late: Tariq is still opening the calcium. None of it’s in him yet.
- else: You’re all looking at the screen when it changes.
}
The complexes run into each other, until there’s only one smooth wave after another. # bedside: ECG rhythm-sine-wave; HR 90; SpO₂ none
# speaker: fy1
“His rate’s come up! It’s 90!”
* [Feel for a pulse] -> no_pulse

=== no_pulse ===
~ clock += 2
There isn’t one. Tariq starts compressions, and you put out the arrest call. Two minutes later the airway’s in, the carbon dioxide trace is on, and he’s had the first adrenaline. # bedside: ECG rhythm-sine-wave; HR 90; SpO₂ none; RR 10; CO₂ 1.9; CPR on
Beth reads from the card on the wall, loudly: “Hypoxia. Hypovolaemia. Hypo- or hyperkalaemia. Hypothermia. Thrombosis. Tension pneumothorax. Tamponade. Toxins.”
{not looked:Someone has cut off his jumper. Inside his left elbow there’s a long, old scar, over a vein as thick as a finger.}
“{looked:What did we say about that arm|What’s this on his arm}?” Tariq gets it out between compressions.
-> reasons

=== reasons ===
{misses:“So which is it?” says Tariq.|What are you treating?}
* [“Thrombosis. Get the ultrasound on his heart.” (2 minutes)]
    ~ clock += 2
    ~ misses++
    The right side of his heart isn’t stretched, and there’s no fluid round it. Compressions start again.
    -> another_round
* [“Hypothermia. He was cold when he came in.” (2 minutes)]
    ~ clock += 2
    ~ misses++
    34.8 degrees. Cold, but not cold enough for this. Compressions start again.
    -> another_round
* [“Potassium. Get the calcium chloride in.” (2 minutes)] -> comes_back
* {paced} [“It was heart block. Turn the pacer on again.” (2 minutes)] -> pace_arrest
* {not paced} [“It was heart block. Turn the pacer on.” (2 minutes)] -> pace_arrest

=== pace_arrest ===
~ clock += 2
~ misses++
Spikes, and nothing after them. No pulse. Compressions start again.
-> another_round

=== another_round ===
{ misses >= 2: -> dies }
{gas_at:“His potassium was {second_gas:9.0|8.9},” says Beth, holding up the gas. “We haven’t fixed that.”|“We never got a gas,” says Beth. “Hyperkalaemia. Do we know that it’s not?”}
-> reasons

=== comes_back ===
~ clock += 2
# stage: Outcome
10 ml of 10% calcium chloride, and a flush. 50 mmol of bicarbonate. Then insulin, with its glucose. Nobody stops compressions for any of it. # start: Calcium chloride 10% solution for injection 10ml pre-filled syringes, 10 ml, then a flush
{not gas_at:Beth runs a gas in the middle of it all. His potassium is 8.9.}
The carbon dioxide has been 1.9 since you started. It jumps to 6.3. “Pulse,” says Tariq. # bedside: ECG rhythm-narrowing; HR 75; SpO₂ 95; BP 96/54; RR 12; CO₂ 6.3
The intensive care registrar has run down two flights of stairs.
“He won’t hold his pressure on a dialysis machine. I’ll take him, and filter his blood.” # speaker: icu
The kidney team know him straight away. They’ve been ringing him since Friday. He’d missed two sessions of dialysis, for his daughter’s wedding.
# timeskip: Nine days later
He’s out of intensive care, with six cracked ribs. His hands shake too much to hold a cup, and he can’t remember the wedding. His daughter has brought the photographs. # bedside: ECG off
# outcome: harm
-> debrief

=== dies ===
~ clock += 26
# stage: Outcome
For ten minutes, nobody stops. You go through the list again, and the team goes through it after you.
Then your consultant arrives, still in a coat. They look at his left arm, and at the screen. “Has he had calcium?”
{
- short_dose: “One ampoule,” says Tariq. “Before he stopped.”
- too_late and wrote_calcium: “It’s written up,” says Tariq. “It never went in.”
- else: “No,” says Tariq.
}
Calcium chloride goes in, and a flush. Then bicarbonate, then insulin with its glucose. The team goes on for another quarter of an hour, but his heart doesn’t start again. # start: Calcium chloride 10% solution for injection 10ml pre-filled syringes, 10 ml, then a flush # bedside: ECG off
Leon Baptiste dies at {hm(clock)}. He was 52.
A few minutes later the lab rings. Beth had sent them blood early in the arrest, and his potassium was 9.4. They’ve checked it twice.
Beth finds a phone number in his wallet, on a card for a wedding car. His daughter comes in, and you and your consultant sit down with her.
# timeskip: The next day
Your consultant finds a quiet room and two cups of tea. “We’ll go through it together,” they say. “When you’re ready.”
# outcome: harm
-> debrief

// ── Debrief ──

=== debrief ===
# stage: Debrief
\**How his morning went** # playback
{
- arrested: He arrived at 07:10, and his heart stopped at {hm(stops)}.
- short_dose: He arrived at 07:10. The first calcium held him for a while, and the full dose was working by {hm(calcium_at)}. Without the rest of it, his heart would have stopped at about {hm(stops)}.
- else: He arrived at 07:10, and the calcium was working by {hm(calcium_at)}. Without it, his heart would have stopped at about {hm(stops)}.
}
It looked like complete heart block, and in a way it was. The cause was a potassium of {dies and not gas_at:9.4|8.9}. He had dialysis three times a week, and he’d missed the last two.
-> what_decided_it

=== what_decided_it ===
\**What decided it**
{
- calcium_at and blind: You gave the calcium before you had a number. With an ECG like his, the UK Kidney Association supports that when you suspect the potassium. # ref: ukka-potassium-2026
- calcium_at and short_dose: You believed the gas, and when the first calcium wasn’t enough, you gave the rest. # ref: ukka-potassium-2026
- calcium_at: You believed the gas, and got a full dose of calcium in while his heart was still beating. # ref: ukka-potassium-2026
- short_dose: You gave the right drug, but not enough of it. One ampoule of gluconate is a third of a dose, so it wore off, and his heart stopped.
- too_late: You chose calcium, and that was right. It came a few minutes too late.
- gas_at: You had the answer on the gas. But he had no calcium before his heart stopped.
- looked or record_at or neighbour_at: You’d found a clue that he has dialysis. Nobody joined it up with his heart, or ran a gas.
- else: Nobody knew about the potassium when his heart stopped. A gas, or his left arm, would have told you.
}
{comes_back: Then, in the middle of the arrest, you steadied his heart with calcium, and moved some of the potassium into his cells. That’s what brought him back, for long enough to get the potassium out.}
{dies: In the arrest, two other causes came first. The calcium went in more than ten minutes later, and that was too late. While his potassium was that high, nothing else on the list was likely to help him.}
{short_dose:
    The medicines regulator has reviewed deaths where too little gluconate was given. # ref: mhra-calcium-2023
}
{second_gas: The second gas took four minutes, and said the same. A surprising potassium in someone whose kidneys work does deserve another. But his creatinine was 1,140, on the same bit of paper.}
{waited_lab: The lab was always going to be slower than his heart. Send the sample, and treat on the gas.}
{second_gas or waited_lab:
    Beth’s worry was a fair one: burst blood cells can push up the potassium on a gas too. The guideline still says to start on the gas, while the lab’s number is on its way. # ref: ukka-potassium-2026
}
{done == "watch": Watching felt safe, but it used up ten of the calcium’s minutes.}
{done == "cardiology": You offered him to cardiology for a pacemaker. But his heart was slow because of his potassium, and it sped up within minutes of the calcium. Bring the potassium down, and he shouldn’t need one.}
{caught: {caught == 1:Somebody stopped an order before it reached him. That’s a near miss.|Somebody stopped {caught} orders before they reached him. Those are near misses, and that’s a lot to ask of the people around you.} Say the drug, the dose and the speed out loud before you sign.}
-> where_it_was

=== where_it_was ===
\**Where you could have found it**
A slow heart with wide complexes is a high potassium until you’ve shown it isn’t. # pearl: slow-and-broad
A high potassium can copy almost any rhythm, but when it turns dangerous, it’s usually slow. In one study, 28 patients with a very high potassium got worse: 22 had a slow heart that needed treatment, and 2 had VT. # ref: durfey-2017
\- **His left arm**, by {hm(ready + 1)}. {looked:You looked at {hm(looked)}.} A buzzing vein under a scar is a fistula, made for dialysis.
\- **The gas**, by {kit_gas:{hm(ready + 2)}|{hm(ready + 3)}}. {gas_at:You had it at {hm(gas_at)}.|You didn’t have one before {arrested:his heart stopped|the calcium}.}
\- **His neighbour**, by {hm(ready + 1)}. {neighbour_at:You asked at {hm(neighbour_at)}.} Three mornings a week in a minibus is often dialysis.
\- **His GP record**, by {hm(ready + 3)}. {record_at:You opened it at {hm(record_at)}.}
{ecg_at:
    \- **The 12-lead**, at {hm(ecg_at)}. Beth was right about the P waves. The clue was the tall, pointed T waves. # ecg: ecg-slow-broad # ref: diribe-2019
}
-> the_other_treatments

=== the_other_treatments ===
\**Atropine and pacing**
The chart for a slow heart puts the cause before any drug, and its example is electrolytes. # ref: rcuk-slow-heart-2025
\- **Atropine:** the chart gives it to anyone this ill. The guideline beside it says not to, in high-grade heart block with wide complexes. With a high potassium, it may do nothing. # ref: rcuk-als-2025 # ref: slade-2008
\- **Pacing:** {paced:for Leon it was the wrong choice. It took minutes he needed for calcium, and it couldn’t fix the cause. The Kidney Association says pacing may help while treatment starts, but it may not work, and can set off other rhythms. Calcium comes first.|the Kidney Association says two things. It may not work, and can set off other rhythms. And it may be useful while treatment starts. So it’s no reason to hold up the calcium.} # ref: ukka-potassium-2026
{paced:
    \- **Did it capture?** Check two things. On the screen, every spike needs a wide beat straight after it. Then feel for a pulse at the same rate. Leon’s spikes had no beats after them, and the 70 was only the pacer counting itself. # ref: mod-pacing-2026
    \- **If it doesn’t:** turning it up is the usual next step.{turned_up: You did, and it cost a minute and more pain.} But a high potassium makes the heart harder to pace, so it may not answer at any current. If it had worked, he’d have needed it left on. # ref: mod-pacing-2026 # ref: ukka-potassium-2026
    \- **The pain:** pacing hurts, so anyone awake needs pain relief, whether or not it works. {eased:You gave him some.|He didn’t get any.} Fentanyl suits him better than morphine, which builds up when kidneys fail. Keep each dose small, and watch his breathing. # ref: mod-pacing-2026 # ref: think-kidneys-2015
}
{infusion:
    \- **An adrenaline infusion:** it’s on the chart too, for when atropine fails. But it was more likely to harm him than help. It narrows the arteries that feed the heart, makes the heart push harder, and can set off dangerous rhythms. His heart was already struggling. He needed calcium to steady it until dialysis could treat the cause, and this took six of the minutes he had.
}
{fluid:
    \- **Fluid:** a small amount, with a look at him afterwards, was a reasonable thing to try. It wasn’t why his blood pressure was low, and his kidneys can’t get rid of it, so don’t keep going.
}
-> the_treatment

=== the_treatment ===
{
- shift: \**What you wrote, and why** # compare
- else: \**What he needed**
}
\- **Protect his heart:** calcium. It lasts 30 to 60 minutes, and moves no potassium at all. # why: which-calcium # pearl: three-ampoules-of-gluconate
\- **Shift the potassium:** {shift:insulin with glucose, and salbutamol beside it.|10 units of insulin with 25 g of glucose, and 10 to 20 mg of salbutamol beside it.} They take time, so check it again at 1, 2, 4, 6 and 24 hours. # ref: ukka-potassium-2026
{insulin_low:
    \- **Why not 5 units?** Fewer low sugars, perhaps, but it may move less potassium. The guideline wants better trials before it changes. # ref: ukka-potassium-2026
}
\- **Get it out of him:** dialysis. Only this treats the cause: the other two buy time for it. If he can’t wait, or his blood pressure won’t stand it, intensive care can filter his blood.
\- **Who to ring:** with a potassium this high, and trouble with his breathing, blood pressure or consciousness, the guideline sends him to critical care first. {icu_at:You rang them at {hm(icu_at)}.|{told_icu:You rang them once he was steadier, but they could have known from the start.|You could have rung them from the start.}} The kidney team need to know as well. # ref: ukka-potassium-2026
-> the_sugar

=== the_sugar ===
\**The insulin outlasts the glucose**
About one in six people have a low sugar after this treatment, typically two hours later. # ref: chothia-2022
If the sugar is under 7 before the insulin, follow it with 10% glucose, at 50 ml an hour for 5 hours. His was {gas_at or blind:5.8|5.9 in the ambulance}. Check it every half hour to 2 hours, then hourly to 6. # ref: ukka-potassium-2026
{sugar_drops:{journey_sugars:You didn’t send the glucose, but you did send the checks, and they caught it early.|You didn’t send the glucose, or a plan to check. So his sugar fell, and nobody knew until he was confused.}}
{on_the_machine:You sent the glucose with him, so you never saw this. That’s what getting it right looks like. {not journey_sugars:But send the checks as well: some people drop even with the glucose running.}}
{journey_more:A second insulin would make a low sugar likelier. Repeat it only if the potassium still isn’t under control at two hours.}
{journey_saline:A fast litre of saline is a bad idea for someone on dialysis. His kidneys can’t get rid of it, so it could end up in his lungs. If his blood pressure falls, try a small amount, then look at him again.}
-> last_word

=== last_word ===
{arrested:\**When a heart stops from a high potassium,**|\**If his heart had stopped:**} give 10 ml of 10% calcium chloride, then 50 mmol of bicarbonate, with a flush between. Then insulin with glucose. # ref: rcuk-special-2025
{arrested:The list of Hs and Ts only works if you stop at each one and ask how you’d know.}
{arrested:This is a hard one to finish on. If it stays with you, talk to someone you trust.}
Your {shift:two lists above now say|list above now says} why each thing mattered, or didn’t. Go back to any choice, and try another way.
-> END
