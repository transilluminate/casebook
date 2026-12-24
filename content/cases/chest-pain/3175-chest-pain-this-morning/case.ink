// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
// Ten patients, one opening line. The player draws one (VAR version). The learner makes the dangerous causes unlikely
// enough, says whether they're certain, and chooses a safe next step. The case stops there: treatment is for each topic's own.
// Everyone starts the same way: triage (something for the pain, her observations, an ECG), then how she looks and eight
// questions, two tests, and where they stand; then a plan, or two hours' wait and another look (a second ECG and
// troponin, a HEART score).
// Knowing early isn't enough: before anything that thins her blood, someone asks what makes a tear unlikely, and before
// antibiotics, a clot. The questions are for that. Someone who asked nothing has to go back.
// The consultant hears the story at the desk, as they mostly do, and leaves it only for a tear.
// The rule: she never goes home while she looks ill or still has the pain, whatever the tests say.
// Someone always steps in before the wrong plan reaches her: a near miss teaches, and nobody is harmed.
// Everyone is offered the same questions, tests and plans, and safe and dangerous patients share their first ECGs, so
// none of it gives anything away.
// Routes: pnpm play 3175-chest-pain-this-morning --version=eight --routes.
// one: a clot in the lung. two: pneumonia. three: a heart attack, plain on the first ECG. four: a torn aorta.
// five: a collapsed lung. six: a pulled muscle. seven: acid reflux. eight: a heart attack with a normal first ECG.
// nine: never found out. ten: angina that is getting worse, with every test normal: only her story says so.

VAR tier = "core"
VAR tier_level = 2
VAR version = "one"
VAR first_top = ""                               // set by # stand and # commit: what they think it is
VAR first_certain = 0                            // 1 once they tick it
VAR first_open = 4                               // set by # commit: how many of the four are still possible
VAR first_open_acute_coronary_syndrome = 1
VAR first_open_pulmonary_embolism = 1
VAR first_open_aortic_dissection = 1
VAR first_open_pneumothorax = 1
VAR first_counts = 0                             // of what they said mattered most, how many do (model: in case.yaml)
VAR first_best = ""                              // the first that does
VAR first_against = ""                           // one that points away from what they think it is
VAR first_leg_swelling = 0                       // set by # gather: 1 if they asked
VAR first_recent_surgery = 0
VAR first_both_arms = 0
VAR first_past_clots = 0
VAR first_pain_onset = 0
VAR first_pain_spread = 0
VAR first_heart_sounds = 0
VAR first_family_history = 0
VAR tear_asked = false                           // someone has asked what makes a tear unlikely
VAR film = false                                 // asked for, or shown
VAR troponin = false                             // the first
VAR dimer = false
VAR tests = 0                                    // before they say where they stand
VAR looked = false                               // waited, and looked again
VAR soon = false                                 // she got worse, so they were called back early
VAR ecg_early = false                            // a second ECG straight away, while it still hurts
VAR ecg_again = false                            // a second ECG at any time
VAR troponin_again = false
VAR scored = false                               // her HEART score
VAR bounced = 0                                  // plans someone had to stop
VAR reminded = false                             // sent home only once someone asked for what was missing

-> arrival

=== arrival ===
# stage: History
The emergency department, late morning. Helen Marsh is 52. She has had chest pain since this morning, and she’s short of breath on the stairs. That could be almost anything. # patients # history: Chest pain since this morning; Short of breath on the stairs
# speaker: nurse
“She’s all yours. I’ve done her observations and an ECG, and given her something for the pain. The consultant’s at the desk, when you want to talk it through.”
* [Look at her triage notes] -> triage

=== triage ===
-> observations ->
-> first_ecg ->
* [Go and see her] -> see_her

=== see_her ===
-> how_she_looks ->
You have time for eight questions. You may have an idea already, so use them to test it. What backs it up? What else could it be, and what would make that unlikely? # gather: first
* [Step outside and think] -> bench

=== how_she_looks ===
{version:
- "one": She’s sitting bolt upright, and stops for breath halfway through her name.
- "two": She’s flushed and shivering, and breathing fast under two blankets.
- "three": She’s grey and sweating, with one hand flat on the middle of her chest.
- "four": She’s pale and clammy, and can’t get comfortable. She shifts every few seconds.
- "five": She’s sitting very still, taking small, quick breaths.
- "six": She looks well. She winces as she turns to say hello.
- "seven": She looks well, if tired. She’s sitting up, sipping water.
- "eight": She’s a little pale. She rubs the middle of her chest while she talks.
- "nine": She looks well, but worried. She keeps glancing at the monitor.
- "ten": She looks well. She’s chatting to Tariq, with her coat still on.
}
->->

=== observations ===
{version:
- "one": Pulse 105, blood pressure 126/78, breathing 24 a minute, oxygen 93% on air, temperature 36.9 °C. Tariq has put her on oxygen. # obs: HR 105 regular; BP 126/78; RR 24; SpO₂ 93% on air; Temp 36.9 °C
- "two": Pulse 106, blood pressure 108/66, breathing 30 a minute, oxygen 90% on air, temperature 38.9 °C. Tariq has put her on oxygen. # obs: HR 106 regular; BP 108/66; RR 30; SpO₂ 90% on air; Temp 38.9 °C
- "three": Pulse 90, blood pressure 138/84, breathing 18 a minute, oxygen 97% on air, temperature 36.6 °C. # obs: HR 90 regular; BP 138/84; RR 18; SpO₂ 97% on air; Temp 36.6 °C
- "four": Pulse 98, blood pressure 168/94, breathing 20 a minute, oxygen 96% on air, temperature 36.7 °C. # obs: HR 98 regular; BP 168/94 right arm; RR 20; SpO₂ 96% on air; Temp 36.7 °C
- "five": Pulse 96, blood pressure 128/76, breathing 24 a minute, oxygen 93% on air, temperature 36.6 °C. Tariq has put her on oxygen. # obs: HR 96 regular; BP 128/76; RR 24; SpO₂ 93% on air; Temp 36.6 °C
- "six": Pulse 68, blood pressure 132/80, breathing 16 a minute, oxygen 98% on air, temperature 36.5 °C. # obs: HR 68 regular; BP 132/80; RR 16; SpO₂ 98% on air; Temp 36.5 °C
- "seven": Pulse 66, blood pressure 136/82, breathing 16 a minute, oxygen 98% on air, temperature 36.6 °C. # obs: HR 66 regular; BP 136/82; RR 16; SpO₂ 98% on air; Temp 36.6 °C
- "eight": Pulse 67, blood pressure 142/86, breathing 18 a minute, oxygen 97% on air, temperature 36.6 °C. # obs: HR 67 regular; BP 142/86; RR 18; SpO₂ 97% on air; Temp 36.6 °C
- "nine": Pulse 97, blood pressure 138/84, breathing 18 a minute, oxygen 98% on air, temperature 36.7 °C. # obs: HR 97 regular; BP 138/84; RR 18; SpO₂ 98% on air; Temp 36.7 °C
- "ten": Pulse 68, blood pressure 138/82, breathing 16 a minute, oxygen 98% on air, temperature 36.5 °C. # obs: HR 68 regular; BP 138/82; RR 16; SpO₂ 98% on air; Temp 36.5 °C
}
->->

=== first_ecg ===
{version:
- "one": Her ECG. # ecg: ecg-sinus-tachycardia
- "two": Her ECG. # ecg: ecg-sinus-tachycardia
- "three": Her ECG. # ecg: ecg-inferior-stemi
- "four": Her ECG. # ecg: ecg-sinus-rhythm-98
- "five": Her ECG. # ecg: ecg-sinus-rhythm-98
- "nine": Her ECG. # ecg: ecg-sinus-rhythm-98
- else: Her ECG. # ecg: ecg-sinus-rhythm-67
}
->->

// ── Two tests, then where they stand ──

=== bench ===
# stage: Decision
# speaker: nurse
“What do you need? The lab and X-ray are busy, so pick two at most. Another ECG only takes me a minute.”
-> menu

=== menu ===
* [Repeat her ECG # test: second-ecg] -> see_ecg
* {tests < 2} [Ask for a chest X-ray # test: film] -> see_film
* {tests < 2} [Ask for a troponin # test: troponin] -> see_troponin
* {tests < 2} [Ask for a D-dimer # test: d-dimer] -> see_dimer
* [That’s enough. Say where you stand] -> commit

// Tariq does it there and then, so it isn't one of the two.
=== see_ecg ===
~ ecg_early = true
-> second_ecg ->
Has that changed your mind? # stand: first
-> menu

=== see_film ===
~ tests++
-> her_film ->
Has that changed your mind? # stand: first
-> menu

=== see_troponin ===
~ tests++
~ troponin = true
It’s more than three hours since the pain began.
{version == "five" or version == "six":
    Her first troponin is too low to measure. # labs: Troponin too low to measure, over three hours in
- else:
    Her first troponin is normal: there’s enough to measure, but it’s under the limit. # labs: Troponin normal, over three hours in
}
Has that changed your mind? # stand: first
-> menu

=== see_dimer ===
~ tests++
-> her_dimer ->
Has that changed your mind? # stand: first
-> menu

=== her_film ===
~ film = true
{version:
- "two": Her X-ray. # image: cxr-pneumonia
- "five": Her X-ray. # image: cxr-pneumothorax
- else: Her X-ray. # image: cxr-normal
}
->->

=== her_dimer ===
~ dimer = true
{version == "one" or version == "two" or version == "four":
    Her D-dimer is raised. # labs: D-dimer raised
- else:
    Her D-dimer is normal. # labs: D-dimer normal
}
->->

=== commit ===
The consultant is at the desk, with a phone at each ear. Before you go over, where do you stand? # commit: first
* [Tell the consultant] -> consult

=== consult ===
The consultant puts one phone down. “What have you got?”
{
- first_against != "": “{first_against}?” she says. “That points away from what you think it is. What would it fit?”
- first_counts == 0: “None of that would change what I do next,” she says. “What would?”
- else: “{first_best}.” She writes it down. “Good. That counts.”
}
# speaker: consultant
{
- first_certain and also_possible() != "": “Certain? But you’ve told me it could still be {also_possible()}. So what does she need that’s safe either way?”
- first_certain: “You’re certain. Good. Then what does she need?”
- first_open == 4: “So it could be any of the four. Fair enough. How will you keep her safe while you find out?”
- else: “You don’t have to be certain. How will you keep her safe while you find out?”
}
-> options

// One of the four they called possible, besides what they think it is: the tear first, since it changes the most.
=== function also_possible() ===
{
- first_open_aortic_dissection and first_top != "aortic-dissection": ~ return "a tear"
- first_open_pulmonary_embolism and first_top != "pulmonary-embolism": ~ return "a clot"
- first_open_acute_coronary_syndrome and first_top != "acute-coronary-syndrome": ~ return "her heart"
- first_open_pneumothorax and first_top != "pneumothorax": ~ return "a collapsed lung"
}
~ return ""

// A plan for something they had just called unlikely enough: people change their minds, and should be able to say why.
=== said_unlikely(still, thought) ===
{not still and not thought: “You told me that was unlikely enough,” says the consultant. “What changed your mind?”}
->->

// ── The next step ──

=== options ===
{looked: What does she need now? | What does she need? }
* {not looked} [Her heart: ring the heart centre] -> heart
* {looked} [Her heart: ring the heart centre] -> heart
* [A clot in the lung: ask for a scan of her lungs] -> lungs
* [A torn aorta: ask for a scan of her whole aorta] -> aorta
* [A collapsed lung: call the chest team] -> chest_team
* [An infection: antibiotics, and a bed on the ward] -> infection
* {not looked} [Not settled: keep her here, and look again in two hours] -> wait
* {not looked} [Home, with clear advice on when to come back] -> home
* {looked} [Home, with clear advice on when to come back] -> home
* [Tell the consultant what you’ve found, and ask them to take over # scope: refer] -> refer

// The plan was for something else, and nobody was hurt: think again, with that one crossed off.
=== think_again ===
~ bounced++
{version:
- "three": “So it isn’t that. Show me her ECG again.” She points at three of the leads. “Should those be up like that?” # speaker: consultant
- "four": “So it isn’t that. Has anyone asked how the pain started?” # speaker: consultant
- "six": “So it isn’t that. Where exactly does it hurt?” # speaker: consultant
- else: “So it isn’t that. What doesn’t fit?” # speaker: consultant
}
-> options

// Home, or a two-hour wait, for someone who can’t have either yet.
=== not_yet ===
~ bounced++
-> options

// ── Wait, and look again ──

=== wait ===
{version == "three":
    Tariq puts her ECG in front of you. “I wouldn’t leave this for two hours,” he says. “Would you?”
    -> not_yet
}
{version == "four":
    “Two hours is a long time, if this is her aorta,” says the consultant. “What are her arms doing?” {first_both_arms:You tell her: the|You go back and check. The} left is 36 mmHg lower. # history: Blood pressure 36 mmHg lower in the left arm
    -> not_yet
}
{version == "eight" and ecg_again:
    Tariq lays her two ECGs side by side. “This one’s changed,” he says. “I wouldn’t leave it for two hours.”
    -> not_yet
}
~ looked = true
{version:
- "one": -> called_back
- "two": -> called_back
- "five": -> called_back
}
-> aspirin ->
# timeskip: Two hours later
It’s six hours since the pain began.
{version:
- "six": She’s reading a magazine. It only hurts when she turns the page. Pulse 66, blood pressure 130/78. # obs: HR 66 regular; BP 130/78
- "seven": The burning has gone, and she’s asking about lunch. Pulse 60, blood pressure 132/80. # obs: HR 60 regular; BP 132/80
- "eight": She says it’s fine. But she’s paler, her forehead is wet, and her hand is back on her chest. Pulse 62, blood pressure 136/84. # obs: HR 62 regular; BP 136/84
- "ten": “It came back while you were away,” says Tariq. “Ten minutes, and she was only sitting there.” It’s gone again, and she looks well. Pulse 60, blood pressure 134/80. # obs: HR 60 regular; BP 134/80
- else: “I think it’s gone,” she says. She has some colour back. Pulse 88, blood pressure 134/80. # obs: HR 88 regular; BP 134/80
}
-> again

// Before a long wait, or the heart ward: a tear made unlikely first.
=== aspirin ===
Tariq has some aspirin for her, in case it’s her heart.
{not tear_asked: -> why_not_tear -> }
So a tear is unlikely, and she has it now. NICE says to give it as soon as possible, unless she’s allergic. She isn’t. # ref: nice-cg95
->->

// ── Why not the other thing? What the questions were for ──

// Before anything that thins her blood. Not for four: hers can't be made unlikely (near_tear).
=== why_not_tear ===
~ tear_asked = true
“Before anything that thins her blood,” says the consultant, “what makes a tear unlikely?”
{first_pain_onset + first_pain_spread + first_both_arms:
- 3: You asked how it started and where it goes, and you checked both arms. So you can tell her.
- 0:
    You haven’t asked how it started or where it goes, or checked both arms. “Then go and find out. It takes two minutes.”
    ~ reminded = true
- else: You know part of it, and you go back for the rest.
}
{version == "one" or version == "five":
    It did come on suddenly, so it’s a fair question. But it stays on one side, and both arms match. # history: Blood pressure the same in both arms
- else:
    It came on gradually, it doesn’t go to her back, and both arms match. # history: Blood pressure the same in both arms
}
->->

// Four, about to have her blood thinned: the same question, and this time the answer stops everyone.
=== near_tear(what) ===
“Before that goes in,” says the consultant, “what makes a tear unlikely?”
{first_both_arms:
    You start to answer, and stop. Her left arm is 36 mmHg lower than her right. # history: Blood pressure 36 mmHg lower in the left arm
- else:
    You go back and check both arms. The left is 36 mmHg lower than the right. # history: Blood pressure 36 mmHg lower in the left arm
}
Tariq puts the {what} down very slowly. The consultant is already out of her chair.
# timeskip: Twenty minutes later
A CT shows it. # image: ct-aortic-dissection
# stage: Outcome
It’s a torn aorta, and the {what} was a minute away. That was a near miss. It would have made her surgery far more dangerous, so with sudden, severe chest pain, check both arms before you thin the blood. # ref: nhse-dissection-2024
{dimer:
    A raised D-dimer never says “clot” by itself: a tear raises it too. # ref: rcem-dissection-2026
}
# outcome: partial
-> look_back

// Before antibiotics and a bed: low oxygen and a fast pulse fit a clot too.
=== why_not_clot ===
“Low oxygen and a fast pulse,” says the consultant. “What makes a clot unlikely?”
{first_leg_swelling + first_recent_surgery + first_past_clots:
- 3: You looked at her legs, and asked about operations and past clots. So you can tell her.
- 0:
    You haven’t looked at her legs, or asked about operations or past clots. “Then go and find out. It takes two minutes.”
    ~ reminded = true
- else: You know part of it, and you go back for the rest.
}
Her legs aren’t swollen. She’s had no operation and no clot before, and this built up over days, with a fever. # history: Legs not swollen
->->

// Before a scan of her whole aorta: whoever runs the scanner will want a reason.
=== why_a_tear ===
“The scanner will want a reason,” says the consultant. “What have you got?”
{first_pain_onset + first_pain_spread + first_both_arms + first_heart_sounds + first_family_history:
- 0:
    A bad feeling, and not much else. “It’s a good feeling. Go and get me something to back it up.”
    ~ reminded = true
- else: {first_pain_onset:It was like being hit. }{first_pain_spread:It goes straight through to her back. }{first_family_history:Her father’s aorta burst at 55. }{first_heart_sounds:There’s a new murmur. }{first_both_arms:And her left arm is 36 mmHg lower than her right.}
}
{not first_both_arms:
    You go back and check both arms. The left is 36 mmHg lower. # history: Blood pressure 36 mmHg lower in the left arm
}
“That’ll do,” she says, and picks up the phone.
->->

=== called_back ===
~ soon = true
# timeskip: Twenty minutes later
# speaker: nurse
“Can you come back? She’s not right.”
{version:
- "one": She can’t finish a sentence. Pulse 116, blood pressure 112/70, breathing 28 a minute, oxygen 90% even with the mask on. # obs: HR 116 regular; BP 112/70; RR 28; SpO₂ 90% on oxygen
- "two": She’s shivering harder. Pulse 114, blood pressure 102/62, breathing 32 a minute, oxygen 88% even with the mask on. # obs: HR 114 regular; BP 102/62; RR 32; SpO₂ 88% on oxygen
- else: She’s breathing faster, and she’s frightened. Pulse 108, blood pressure 122/74, breathing 28 a minute, oxygen 91% even with the mask on. # obs: HR 108 regular; BP 122/74; RR 28; SpO₂ 91% on oxygen
}
-> again

=== again ===
* [{ecg_early:Do a third ECG|Repeat her ECG} # test: second-ecg] -> repeat_ecg
* [{troponin: Repeat her troponin | Ask for a troponin } # test: second-troponin] -> repeat_troponin
* {not film} [Ask for a chest X-ray # test: film] -> film_now
* {not dimer} [Ask for a D-dimer # test: d-dimer] -> dimer_now
* {troponin or troponin_again} [Add up her HEART score] -> heart_score
* [That’s enough. Say where you stand now] -> commit_again

=== repeat_ecg ===
{ecg_early:
    Her third ECG is the same as her second.
- else:
    -> second_ecg ->
}
-> again

=== second_ecg ===
~ ecg_again = true
{version:
- "one": Her second ECG is as fast as the first, and otherwise no different.
- "two": Her second ECG is as fast as the first, and otherwise no different.
- "three": Her second ECG shows the same as the first.
- "eight": Her second ECG. # ecg: ecg-sinus-rhythm-62
- "five": Her second ECG. # ecg: ecg-sinus-rhythm-89
- "nine": Her second ECG. # ecg: ecg-sinus-rhythm-89
- else: Her second ECG. # ecg: ecg-sinus-rhythm-57
}
->->

=== repeat_troponin ===
{soon:
    {troponin: The lab wants another hour and a half between them.|The lab says forty minutes.} Tariq looks at her, then at you. “Can she wait for that?”
    -> again
}
-> second_troponin ->
-> again

=== second_troponin ===
~ troponin_again = true
{version:
- "eight": Her troponin is raised. {troponin:The first was normal.} # labs: Troponin raised at six hours
- "six": Her troponin is {troponin:still }too low to measure. # labs: Troponin too low to measure at six hours
- else: Her troponin is normal{troponin:, and the same as the first}. # labs: Troponin normal at six hours
}
->->

=== film_now ===
-> her_film ->
-> again

=== dimer_now ===
-> her_dimer ->
-> again

=== heart_score ===
HEART gives 0, 1 or 2 for each of five things. # ref: fanaroff-2015
History: 0 if her story hardly sounds like her heart, 1 if it might, 2 if it does.
ECG: 0 if normal, 1 if there are unclear changes, 2 if the ST segment is clearly down.
Age: 0 under 45, 1 from 45 to 65, 2 over 65.
Risk factors, such as smoking or high blood pressure: 0 for none, 1 for one or two, 2 for three or more, or known heart disease.
Troponin: 0 if normal, 1 up to three times the limit, 2 above that.
What does she come to?
* [0 to 3: low] -> her_score
* [4 to 6: medium] -> her_score
* [7 to 10: high] -> her_score

=== her_score ===
~ scored = true
{version == "eight" or version == "ten": -> score_high}
{version == "one" or version == "two" or version == "five":
    The consultant makes it {version == "two":1|2}, which is low. “So it’s probably not her heart. Does that make her well?”
    HEART only asks about her heart. It says nothing about why her oxygen is falling.
    -> again
}
-> score_line("The consultant makes it") ->
-> again

=== score_line(who) ===
{version:
- "six": {who} 1, for her age. That’s low.
- "seven": {who} 3: one each for her story, her age and her smoking. That’s low.
- else: {who} 2: one each for her age and her blood pressure. Stabs that come and go hardly sound like her heart. That’s low.
}
Put together, the studies suggest about 3 in 100 people who score 0 to 3 have a heart attack or unstable angina. That’s only for someone whose pain isn’t explained by something else. # ref: fanaroff-2015
->->

=== score_high ===
{version == "eight" and (ecg_again or troponin_again):
    The consultant makes it at least {ecg_again and troponin_again:6|5}: two for her story, one each for her age and her blood pressure, and the rest for what has changed. That isn’t low.
- else:
    The consultant makes it 4: two for her story, and one each for her age and her blood pressure. That isn’t low, and nothing she has had done was abnormal.
}
Put together, the studies suggest about 3 in 100 people who score 0 to 3 have a heart attack or unstable angina. With 4, it’s about 11 in 100, and with 5 or 6, about 26. # ref: fanaroff-2015
-> again

=== commit_again ===
You’ve looked twice. Where do you stand now? # commit: first
* [Decide what she needs] -> options

// ── Her heart ──

=== heart ===
# stage: Decision
-> said_unlikely(first_open_acute_coronary_syndrome, first_top == "acute-coronary-syndrome") ->
{version == "three": -> heart_now}
{version == "eight" and (looked or ecg_again): -> heart_changed}
{version == "ten" and looked: -> heart_angina}
{version == "eight" or version == "ten": -> heart_early}
{version == "four":
    Tariq has the aspirin ready.
    -> near_tear("aspirin")
}
{looked and not soon:
    “Two ECGs, and nothing on either? She doesn’t need us,” says the heart centre. “What else could it be?”
- else:
    “There’s no heart attack on this ECG,” says the heart centre. “Give her nothing yet. {soon:And with that oxygen, look at her lungs.|What else could it be?}”
}
-> think_again

=== heart_now ===
The heart centre has her ECG. Three leads that look at the bottom of the heart show the same thing: an artery is blocked. “Send her now,” they say. “We’ll have the table ready.”
Tariq has the aspirin in his hand, and the ambulance is five minutes away.
{not tear_asked: -> why_not_tear -> }
She chews her aspirin as the crew wheel her out.
# timeskip: Two hours later
# stage: Outcome
One artery was blocked, and it’s open again. She’s asking for a cup of tea.
The ECG settled it. A normal troponin this early wouldn’t have changed the plan. # ref: nice-ng185
-> second_go ->
-> verdict ->
-> look_back

=== heart_early ===
“{ecg_again:Both ECGs are|Her ECG’s} normal, so I can’t take her straight to the table,” says the heart centre. “But I don’t like the story. Don’t let her go. Do it all again.”
NICE says not to rule out a heart attack because an ECG is normal. # ref: nice-cg95
-> wait

=== heart_changed ===
{looked and not ecg_again:
    “What does her second ECG show?” asks the heart centre. Nobody has done one. Tariq is already sticking the leads on.
    -> second_ecg ->
    ~ reminded = true
}
{looked and not troponin_again:
    They want a second troponin as well.
    -> second_troponin ->
    ~ reminded = true
}
{not looked: -> aspirin -> }
“That’s changed,” says the heart centre. “We’ll have her on the heart ward today{not looked:, and repeat her troponin here}.”
# timeskip: The next day
# stage: Outcome
It was a heart attack. They find one badly narrowed artery, and open it. NICE aims for that within 72 hours in someone at her risk. # ref: nice-ng185
Her first ECG was normal, and so {troponin:was her first troponin|would her first troponin have been}. Her story wasn’t. {looked:You kept her because of the story.|It still hurt, so you looked again straight away.} # ref: nice-cg95
-> second_go ->
-> verdict ->
-> look_back

=== heart_angina ===
{not ecg_again or not troponin_again:
    “What did her ECG and troponin show the second time?” asks the heart centre.
    ~ reminded = true
}
{not ecg_again: -> second_ecg ->}
{not troponin_again: -> second_troponin ->}
“So it isn’t a heart attack,” says the heart centre. “But it’s coming more often, and now while she’s sitting still. We’ll have her on the heart ward today.”
# timeskip: Two days later
# stage: Outcome
It was unstable angina. One artery was badly narrowed, and they’ve opened it. She takes the stairs to prove it.
Normal troponins rule out a heart attack. They don’t rule out angina that’s getting worse: the heart is short of blood, but not yet damaged. When the story is this strong, the European guideline looks at the arteries before she goes home. # ref: esc-acs-2023
-> second_go ->
-> verdict ->
-> look_back

// ── A clot in the lung ──

=== lungs ===
# stage: Decision
-> said_unlikely(first_open_pulmonary_embolism, first_top == "pulmonary-embolism") ->
{version == "one": -> lungs_scan}
{version == "three":
    “Before I take her anywhere,” says Tariq, “look at this again.” He’s holding her ECG.
    -> think_again
}
{version == "two": Her pulse is over 100, so she scores 1.5 on the Wells score. | She scores nothing on the Wells score. }
{first_leg_swelling: | Her legs aren’t swollen. } With 4 or less, she has a D-dimer first, not a scan. # ref: nice-ng158
{version == "four":
    ~ dimer = true
    It’s raised, and the scanner is busy. Tariq has an anticoagulant ready, for while she waits.
    -> near_tear("anticoagulant")
}
{version == "two":
    It’s raised, so she needs the scan.
    # timeskip: Two hours later
    There’s no clot. Both lungs are full of pneumonia{film:, as they were on the X-ray}.
    # stage: Outcome
    She starts antibiotics now. NICE says within 4 hours of arriving, and she only just makes it. A raised D-dimer isn’t only a clot: infection raises it too. # ref: nice-ng250
    # outcome: partial
    -> look_back
}
~ dimer = true
It’s normal. With a low score, that makes a clot very unlikely, and she doesn’t need the scan.
-> think_again

=== lungs_scan ===
{not film:
    The scan team want an X-ray first.
    -> her_film ->
}
{first_leg_swelling == 0:
    As Tariq helps her onto the trolley, he stops. One calf is swollen, on the side of her new knee. # history: One calf swollen, and sore along the deep veins
}
A knee replacement two weeks ago, one swollen calf and a pulse over 100 take her Wells score well past 4. So she goes straight to a scan, with no need for a D-dimer. # ref: nice-ng158 # history: Knee replacement two weeks ago
The scanner is two hours away, so she needs an anticoagulant now.
{not tear_asked: -> why_not_tear -> }
She has it at once. NICE suggests that when a scan can’t be done straight away. # ref: nice-ng158
# timeskip: Two hours later
Her scan is reported. # report: ctpa
# stage: Outcome
It’s a clot in her lung, and she has been on treatment for it since before the scan. {film:A clear X-ray in someone this breathless is a clue, not an all-clear.}
-> second_go ->
-> verdict ->
-> look_back

// ── A torn aorta ──

=== aorta ===
# stage: Decision
-> said_unlikely(first_open_aortic_dissection, first_top == "aortic-dissection") ->
{version == "four": -> aorta_scan}
{version == "three":
    Tariq stops the trolley at the door. “Before I take her anywhere, look at this again.” He’s holding her ECG.
    -> think_again
}
The scan shows a healthy aorta.
{version:
- "one":
    It was timed for her aorta, not her lungs, so it can’t rule out a clot. She goes back for another. # report: ctpa
    # stage: Outcome
    It’s a clot in her lung. She starts treatment three hours late. Nothing got worse, but that was luck.
    # outcome: partial
    -> look_back
- "two":
    It shows {film:what the X-ray did|something else}: pneumonia in both lungs.
    # stage: Outcome
    She starts antibiotics two hours late. NICE says within 4 hours of arriving, so she’s inside it, just. # ref: nice-ng250
    # outcome: partial
    -> look_back
- "five":
    It shows {film:what the X-ray did|something else}: one lung has collapsed.
    # stage: Outcome
    The chest team put a drain in, and she can breathe again. She could have had that two hours ago.
    # outcome: partial
    -> look_back
}
That’s a big dose of X-rays, for pain that built up slowly and blood pressures that match.
-> think_again

=== aorta_scan ===
-> why_a_tear ->
{film:Her X-ray was normal, but a|You don’t wait for an X-ray: a} torn aorta can hide behind a normal one. She’s in the scanner within twenty minutes. # ref: rcem-dissection-2026
One slice, through the arch of her aorta. # image: ct-aortic-dissection
The consultant has left the desk for this one. She stands beside the trolley as a drip brings the blood pressure down. Tariq puts the aspirin back in the cupboard: with a tear, nothing that thins her blood. # ref: nhse-dissection-2024
# timeskip: Two days later
# stage: Outcome
It was a torn aorta, and the surgeons have replaced that part of it. She’s sitting up, and complaining about the food.
-> second_go ->
-> verdict ->
-> look_back

// ── A collapsed lung ──

=== chest_team ===
# stage: Decision
-> said_unlikely(first_open_pneumothorax, first_top == "pneumothorax") ->
{version == "five": -> lung_down}
The chest doctor comes at once{not film:, and asks for an X-ray}. “Both lungs are up,” she says. “I’m glad you asked. Now go and find out what it is.”
{not film: -> her_film -> }
-> think_again

=== lung_down ===
{not film:
    The consultant wants an X-ray before anyone touches anything.
    -> her_film ->
}
“There it is: the left lung’s down,” says the consultant. “Let’s get her a bed in resus, and set up for a chest drain in case she gets worse. Ask the chest team if they want to try drawing the air off with a needle first. But she’s breathless, and her oxygen’s {soon:dropping|borderline}, so I reckon they’ll want a drain.”
They do. It goes in within the hour, and she takes her first proper breath since this morning. # ref: bts-pleural-2023
# timeskip: Three days later
# stage: Outcome
It was a collapsed lung. It’s up again on the X-ray, the drain is out, and she’s going home. She knows to come straight back if the pain or breathlessness does.
-> second_go ->
-> verdict ->
-> look_back

// ── Pneumonia ──

=== infection ===
# stage: Decision
{version == "two": -> infection_ward}
Tariq asks about allergies. {film:The consultant opens the X-ray|An X-ray comes back}: “Where’s the pneumonia? {version == "five":Look at the edge of that lung.|This is clear, and she has no fever.}”
{not film: -> her_film -> }
-> think_again

=== infection_ward ===
{not film: -> her_film -> }
-> why_not_clot ->
She has her first antibiotics within the hour, and stays on the oxygen. NICE says to start within 4 hours of arriving. # ref: nice-ng250
Tariq swabs her nose and throat for viruses. Everyone being admitted here has that, so the ward knows which bay is safe for them.
# timeskip: Three days later
# stage: Outcome
It was pneumonia. Her temperature is down, she’s off the oxygen, and she’s going home tomorrow. She needed oxygen, so she needed a bed, whatever any score said.
-> second_go ->
-> verdict ->
-> look_back

// ── Home ──

=== home ===
# stage: Decision
{version == "ten" and looked:
    “So she looks well, and it’s all normal,” says the consultant. “But her pain came back while she was sitting still. What can’t a normal troponin rule out?” # speaker: consultant
    -> not_yet
}
{version:
- "six": -> home_muscle
- "seven": -> home_settled
- "nine": -> home_settled
- "ten": -> home_settled
}
“What does she look like?” asks the consultant, from the desk. You have to say it out loud.
{version:
- "one": She can’t finish a sentence.
- "two": She’s under two blankets, and her oxygen’s {soon:88|90}.
- "three": She’s grey, and she’s dripping.
- "four": She’s clammy, and she can’t keep still.
- "five": She can’t take a proper breath.
- else: {looked:She’s sweating, and her hand’s on her chest.|She’s pale, and it still hurts.}
}
“Nobody goes home looking like that. I don’t care what the tests say.” # speaker: consultant
-> not_yet

=== home_muscle ===
{not troponin and not troponin_again:
    “Nearly,” says the consultant. “One troponin first.” Pain you can bring on by pressing makes a heart attack less likely, but it can’t rule one out. # ref: fanaroff-2015
    ~ reminded = true
    ~ troponin = true
    It comes back too low to measure. # labs: Troponin too low to measure, over three hours in
}
{not troponin_again:
    Too low to measure is lower than normal. At that level, NICE accepts one test in someone at low risk. # ref: nice-cg95
}
-> going_home

=== home_settled ===
{not looked:
    “{ecg_again:Two normal ECGs|One normal ECG},” says the consultant. “A heart attack can look like that at first. If she’s comfortable, use the time. Do it again in two hours.”
    NICE says not to rule out a heart attack because an ECG is normal. # ref: nice-cg95
    ~ reminded = true
    -> wait
}
{not ecg_again or not troponin_again:
    “Nearly,” says the consultant. “What have we looked at twice?”
    ~ reminded = true
}
{not ecg_again: -> second_ecg ->}
{not troponin_again: -> second_troponin ->}
-> going_home

=== going_home ===
At 30 or over, nobody with chest pain should go home until a consultant has signed them off. The Royal College of Emergency Medicine says that normally means seeing them. Today, she’s staying at the desk. She’ll only know what you tell her. # ref: rcem-signoff-2016
{first_open > 0:
    “You told me it could still be {first_open == 1:one|some} of the four,” says the consultant. You go through them, one at a time. {version == "six":Pressing on one spot brings on her pain|It didn’t start suddenly}, her oxygen and her legs are normal, and both arms match. Nothing points to any of the four. That’s what unlikely enough means.
- else:
    You say why each of the four is unlikely enough, and the consultant nods.
}
{version != "six" and not scored:
    “And her HEART score?” asks the consultant. You add it up together: her history, ECG, age, risk factors and troponin.
    -> score_line("It comes to") ->
}
You go back and tell Mrs Marsh the truth: {version == "nine":you don’t know what it is, but you know what it’s very unlikely to be|what you think it is, and that you can’t be certain}. If the pain comes back and stays, or she’s sweaty, faint or breathless, she’s to call 999. She says it back to you.
{version:
- "six":
    # timeskip: One week later
    # stage: Outcome
    It was a pulled muscle. It ached for five days, and then it didn’t.
- "seven":
    # timeskip: Three weeks later
    # stage: Outcome
    It was acid reflux. Her GP has treated her for it, and she’s sleeping through. Burning pain didn’t tell you that by itself: a heart can burn too. # ref: fanaroff-2015
- else:
    # timeskip: One month later
    # stage: Outcome
    Her GP has seen her twice. It never came back, and nobody ever found out what it was. “Very unlikely to be her heart, a clot or a tear, and we don’t know what it was” was the right answer, and she was safe with it.
}
-> second_go ->
-> verdict ->
-> look_back

// ── Handed over ──

=== refer ===
You give the consultant what you’ve found, what you think it is, and what else it could be.
{version:
- "one":
    She has a clot in mind before you finish. She books the scan, and starts an anticoagulant while it’s arranged.
    # timeskip: Two hours later
    Her scan is reported. # report: ctpa
    # stage: Outcome
    It’s a clot in her lung.
- "two":
    She {film:opens the X-ray|asks for an X-ray}, and points to both lungs. The antibiotics go in while she’s talking, and a bed is found on the ward.
    # stage: Outcome
    It’s pneumonia.
- "three":
    She looks at the ECG, and picks up the phone. Mrs Marsh is on her way to the heart centre in fifteen minutes.
    # stage: Outcome
    It’s a heart attack.
- "four":
    “Both arms?” she says, and she’s out of her chair. The left is 36 mmHg lower. She walks Mrs Marsh to the scanner herself. # image: ct-aortic-dissection
    # stage: Outcome
    It’s a torn aorta.
- "five":
    She {film:opens the X-ray|asks for an X-ray}, and traces the edge of the lung with her finger. The chest team put a drain in, and she’s admitted.
    # stage: Outcome
    It’s a collapsed lung.
- "eight":
    {ecg_again:She lays the two ECGs side by side|She listens to the story again, and asks for a second ECG}. “There,” she says. “It’s changed.” # ecg: ecg-sinus-rhythm-62
    # stage: Outcome
    It’s a heart attack, and she’s on the heart ward by the afternoon.
- "ten":
    “It comes on sitting still now?” she asks. She has both troponins done, and both are normal. She rings the heart ward anyway.
    # stage: Outcome
    It’s unstable angina. Normal troponins rule out a heart attack, not this. # ref: esc-acs-2023
- else:
    She goes through the four with you, one at a time, and looks at a second ECG and a six-hour troponin. All normal. Mrs Marsh goes home, knowing when to come back.
    # stage: Outcome
    {version == "six":It was a pulled muscle.|{version == "seven":It was acid reflux.|Nobody ever found out what it was, and it never came back.}}
}
Handing over what you found, and what you weren’t sure of, got her what she needed.
# outcome: referred
-> look_back

=== second_go ===
{bounced: It wasn’t your first plan. But you changed your mind when the facts didn’t fit, and that’s the hard part.}
{soon and not bounced: You weren’t sure, so you watched her, and that’s how you saw her get worse. It would have been safer to act on how she looked when you met her.}
{first_counts == 0 and not bounced and not soon: The plan was right. But nothing you told the consultant explained why, and next time it might not be.}
{reminded and first_counts > 0 and not bounced and not soon: You got there. Someone had to ask you for something first, so have it ready next time.}
->->

=== verdict ===
{bounced or reminded or soon or first_counts == 0:
    # outcome: partial
- else:
    # outcome: good
}
->->

=== look_back ===
* [See how your thinking went] -> debrief

=== debrief ===
# stage: Debrief
{version:
- "one": -> placed("pulmonary-embolism", "a clot in the lung", first_open_pulmonary_embolism) ->
- "two": -> placed("pneumonia", "pneumonia", 1) ->
- "three": -> placed("acute-coronary-syndrome", "a heart attack", first_open_acute_coronary_syndrome) ->
- "four": -> placed("aortic-dissection", "a torn aorta", first_open_aortic_dissection) ->
- "five": -> placed("pneumothorax", "a collapsed lung", first_open_pneumothorax) ->
- "six": -> placed("chest-wall-pain", "a pulled muscle", 1) ->
- "seven": -> placed("acid-reflux", "acid reflux", 1) ->
- "eight": -> placed("acute-coronary-syndrome", "a heart attack", first_open_acute_coronary_syndrome) ->
- "ten": -> placed("acute-coronary-syndrome", "unstable angina", first_open_acute_coronary_syndrome) ->
- else: -> placed("unexplained-chest-pain", "pain nobody could explain", 1) ->
}
How did you get there? # trail: first
{version:
- "one":
    No single answer settles this one. A new knee, a swollen calf and sudden breathlessness each push a little. A score like Wells adds the small pushes together. # ref: wells-2000
    There’s another rule for a clot in the lung, for when you doubt it’s one at all. # why: perc
- "two":
    The cough isn’t much help: plenty of people with a cough don’t have pneumonia. A fever, fast breathing, low oxygen and crackles each push a little, and all the same way. # ref: ebell-2020
- "three":
    The ECG told you before you asked anything. That’s why everyone with chest pain has one straight away. # ref: nice-ng185
    So what were the questions for? The thing that can look the same. A tear can starve the heart of blood too. # ref: rcem-dissection-2026
    Thinning her blood helps one, and is dangerous in the other. How it started, where it goes and both arms take two minutes, while the ambulance comes. # ref: nhse-dissection-2024
- "four":
    It’s rare, so it has to be looked for. Pain that is worst the moment it starts, a gap in pressure between the arms, a new murmur, or an aorta that burst in the family: with chest pain, any of them means a scan, unless something else clearly explains it. A normal D-dimer doesn’t rule it out by itself. # ref: rcem-dissection-2026
    If you already suspect it, the ADD-RS score adds them up: one point each for background, pain and examination. She scores all three. In three groups of patients, 2 or more had a likelihood ratio of 2.25 to 4.26. That’s still a small push, and a low score doesn’t rule it out. # ref: morello-2021
- "five":
    Pain and breathlessness that start in the same moment fit a clot too. Tapping and listening to both sides is what tells them apart, though we found no study that puts a number on it.
- "six":
    Pain you can bring on by pressing is one of the few answers that pushes away from her heart. It’s a small push, so it still took an ECG and a troponin to get her home. # ref: fanaroff-2015
    One troponin was enough because it was too low to measure, and her pain began more than three hours before. Normal isn’t the same: that needs a second. # ref: esc-acs-2023
- "seven":
    Burning pain tells you almost nothing: people with a heart attack say it too. # ref: fanaroff-2015
    What made her heart unlikely enough was looking twice: a second ECG, and a second troponin. NICE accepts one taken 30 minutes to 3 hours after the first. # ref: nice-htg552
- "eight":
    A tight pain that comes with effort sounds like her heart. The first ECG and the first troponin can both be normal in the first few hours, so a story like this earns a second look: straight away if it still hurts, and again later. # ref: nice-cg95
- "ten":
    Pain that comes with less and less effort, then with none, is the warning. Everything you can measure may be normal between times, so the story has to count. # ref: nice-cg95
- else:
    Normal troponins rule out a heart attack, not angina, so go back to her story. Stabs that come and go, and a walk that didn’t bring them on, don’t sound like angina. # ref: nice-cg95
    You don’t need a name for the pain to know what’s safe. You need the four to be unlikely enough, someone who looks well, and a plan for if you’re wrong.
}
What helped, and how did it add up? # reasoning: first
// Table 1, chest pain column: heart attack 1,054 (10.5%), clot 77 (0.8%), tear 21 (0.2%), no final diagnosis 5,068 (50.5%).
Most of the people you meet here have something dangerous. Real life isn’t like that. Of 10,033 people brought to hospital by ambulance with chest pain in one part of Denmark, about 1 in 10 had a heart attack, 1 in 130 a clot in the lung and 1 in 480 a torn aorta. Half were given no cause. # ref: pedersen-2019
So a torn aorta starts out very unlikely, and what you ask moves it from there.
Two rarer causes weren’t among your four. Fluid can squeeze the heart: think of it if her blood pressure is low and her neck veins stand out. # ref: esc-pericardial-2025
And the gullet can tear, most often after hard vomiting. # ref: wses-oesophagus-2019
The next patient starts with the same story. It may not end the same way.
-> END

=== placed(truth, what, open) ===
{
- first_top == truth and truth == "unexplained-chest-pain":
    It was {what}. You weren’t sure what it was, and you said so. That was the right answer.
- first_top == truth and first_certain:
    It was {what}. You were certain, and you were right.
- first_top == truth:
    It was {what}. You thought so, and you were right.
- first_certain:
    It was {what}, and you were certain it was something else. That happens to everyone. It’s why it helps to ask, before you act: what doesn’t fit?
- first_top == "unexplained-chest-pain":
    It was {what}. You weren’t sure what it was, and you said so.
- else:
    It was {what}. You thought it was something else, but you weren’t certain.
}
{first_top != truth:
    {
    - open == 0: You had called it unlikely enough to leave. What was that based on?
    - truth == "pulmonary-embolism" or truth == "acute-coronary-syndrome" or truth == "aortic-dissection" or truth == "pneumothorax": {first_certain:But you}{not first_certain:You} also said it was possible, and that’s what keeps you looking.
    - not first_certain: That’s what keeps you looking.
    }
}
->->
