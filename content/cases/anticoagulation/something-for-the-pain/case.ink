// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
// Core: Mrs Fenwick (from the advice line) is on apixaban and has hurt her back. You're prescribing for the back,
// not the anticoagulant, which is how most prescribers will meet one. Look it up, then a single best answer.

VAR tier = "core"         // set by the player from ?tier=
VAR tier_level = 2        // set by the player: 1, 2 or 3

VAR found_aspirin = false // only if the learner asks about medicines from a shop
VAR stopped_aspirin = false
VAR choice = ""           // ibuprofen | naproxen | paracetamol | cocodamol | refer

-> opening

=== opening ===
# stage: History
A ten-minute slot at Elm Road surgery. Your next patient, 78, lowers herself into the chair, very carefully.
Kemi on the advice line would know her: Mrs Fenwick, she of the new pill organiser. # quip
# speaker: patient
“It's my back. I turned the mattress on Sunday, and it's been murder ever since.”
Her GP record lists her medicines. # medicines
# speaker: patient
“Could I have the ibuprofen I had last time? It worked a treat.”
-> ask

=== ask ===
+ {not ask_tried} [Ask what she has tried already] -> ask_tried
+ {not ask_shop} [Ask what else she takes, including anything from a shop] -> ask_shop
+ {not ask_flags} [Check for red flags] -> ask_flags
+ {not ask_bloods} [Look at her recent bloods] -> ask_bloods
* [Decide what to offer] -> aspirin

=== ask_tried ===
# speaker: patient
“Paracetamol, a couple when it's at its worst. It barely touched it.”
-> ask

=== ask_shop ===
# speaker: patient
“Only my little aspirin, from the supermarket. My sister takes one for her heart, so I thought I would too.”
~ found_aspirin = true
She has taken it every day for about a year. It isn't on her GP record. # found: Aspirin, 75 mg once a day
-> ask

=== ask_flags ===
No numbness between her legs, no trouble with her bladder or bowels, no fever, no weight loss, no history of cancer, no fall. It started the moment she lifted the mattress.
You press along her spine: sore muscles either side, but no tenderness over the bones themselves.
At 78, and on apixaban, your threshold for worrying is lower: a heavy lift can crack a thinning spine, and rarely there's a bleed. With no bony tenderness, normal legs and no fall, a strain is most likely. If it doesn't settle, think again.
-> ask

=== ask_bloods ===
Her bloods from last month. # report: bloods
Her kidneys are a little below par. That matters for NSAIDs, which can strain them, more than for most painkillers.
-> ask

=== aspirin ===
# stage: Decision
{found_aspirin:
    First, the aspirin.
- else:
    -> lookup
}
* [Advise her to stop the aspirin, and let her GP know]
    ~ stopped_aspirin = true
    On top of apixaban, aspirin adds to her bleeding risk, and she has no reason to take it: the apixaban is what protects her from a stroke. She's happy to stop: it was her sister's idea anyway. # stop: aspirin # ref: nice-ng196
    -> lookup
* [Leave it: it's a small dose, and her choice]
    -> lookup

=== lookup ===
Before you choose, look up apixaban's interactions in the BNF. # ref: bnf-interactions-apixaban
What do you offer for her back? One answer is best.
* [Ibuprofen, with omeprazole to protect her stomach]
    ~ choice = "ibuprofen"
    -> rx_ibuprofen
* [Co-codamol for a short time, and keep moving]
    ~ choice = "cocodamol"
    -> rx_cocodamol
* [Paracetamol, taken regularly rather than now and then]
    ~ choice = "paracetamol"
    -> rx_paracetamol
* [Naproxen, with omeprazole to protect her stomach]
    ~ choice = "naproxen"
    -> rx_naproxen
* [Ask a GP to see her: you're not sure what's safe with her apixaban # scope: refer]
    ~ choice = "refer"
    -> refer

=== rx_ibuprofen ===
# stage: Prescribing
You prescribe ibuprofen, with omeprazole alongside. # start: Ibuprofen, 400 mg three times a day with food, for up to a week
# start: Omeprazole, 20 mg once a day
-> safety

=== rx_naproxen ===
# stage: Prescribing
You prescribe naproxen, with omeprazole alongside. # start: Naproxen, 250 mg three times a day with food, for up to a week
# start: Omeprazole, 20 mg once a day
-> safety

=== rx_paracetamol ===
# stage: Prescribing
You suggest paracetamol, taken regularly rather than now and then. # start: Paracetamol, 1 g four times a day
-> safety

=== rx_cocodamol ===
# stage: Prescribing
You prescribe the lowest strength of co-codamol for up to a week: she has never taken codeine, and she is 78. If it isn't enough and she's coping with it, the strength can go up. # start: Co-codamol, 8/500, one or two tablets up to four times a day, for up to a week
It already contains paracetamol, so she stops taking her own while she's on it.
Codeine bungs most people up, so you add a laxative from the start, and tell her to drink plenty and eat some fibre. # ref: cks-palliative-constipation
# start: Senna, 7.5 to 15 mg at night, while she takes the co-codamol
It can make her drowsy, so you tell her to take care getting up at night. Keeping moving will help most.
-> safety

=== safety ===
# stage: Safety-netting
One last thing. # pick: safety-net
* [Let her go] -> outcome

=== refer ===
You ask the duty GP to see her this afternoon, and explain why: she's on apixaban and you're not sure what's safe for her back.
-> outcome

=== outcome ===
# stage: Outcome
# timeskip: Three weeks later
{
- choice == "ibuprofen" or choice == "naproxen":
    -> outcome_bleed
- choice == "paracetamol":
    -> outcome_shop
- choice == "cocodamol":
    -> outcome_settled
- else:
    -> outcome_referred
}

=== outcome_bleed ===
Mrs Fenwick was admitted on Saturday with black, tarry stools. # report: bloods-later
A camera test found a bleeding stomach ulcer: the blood she digested is why her urea climbed. She was short of breath and dizzy when she stood, and needed a blood transfusion.
{not stopped_aspirin:
    She had been taking her shop aspirin all along, too.
}
Her apixaban is paused while the ulcer heals, and her stroke protection with it. # outcome: harm
-> debrief

=== outcome_shop ===
The paracetamol didn't touch her back, so she went back to what worked last time: ibuprofen from the supermarket.
Her daughter spotted the box and rang the surgery before any harm was done. # outcome: partial
-> debrief

=== outcome_settled ===
Her back settled within a fortnight. Two of the lowest strength were enough, the senna kept things moving, and she was a bit sheepish about the mattress. # quip
{
- stopped_aspirin:
    The aspirin is gone, and her GP has noted why. # outcome: good
- found_aspirin:
    The aspirin is still in her handbag. Her bleeding risk is higher than it needs to be, every day. # outcome: partial
- else:
    At her next review, the practice nurse finds aspirin in her handbag. Nobody had asked about the shop. # outcome: partial
}
-> debrief

=== outcome_referred ===
The GP saw her that afternoon, chose a painkiller to suit her apixaban, and {found_aspirin: agreed the aspirin should go|found the shop aspirin while she was at it}. # outcome: referred
-> debrief

=== debrief ===
# stage: Debrief
{
- choice == "ibuprofen" or choice == "naproxen":
    You chose {choice}, with omeprazole. It is the usual first choice for a strained back, which is what makes it the trap.
- choice == "paracetamol":
    You chose paracetamol on its own: safe with apixaban, but NICE advises against it alone for back pain.
- choice == "cocodamol":
    You chose co-codamol for a short time: the best answer here.
- else:
    You asked a GP to see her: never the wrong answer when you're unsure. Here is what the GP was weighing.
}
The four drug answers, as an examiner would explain them:
Ibuprofen or naproxen, even with omeprazole: an NSAID with apixaban raises the risk of bleeding, especially from the gut. Omeprazole lowers that risk; it doesn't remove it. With her ramipril and kidneys, it strains those too. # ref: nice-ng59 # pearl: nsaid-plus-anticoagulant
The sources differ on how firm to be: the apixaban product information asks for care, and the BNF rates the interaction as severe. For her, at 78, on ramipril, with kidneys that are slowing, most prescribers would avoid it. Where you work may have its own guidance. # ref: smpc-apixaban
Paracetamol on its own: NICE advises against offering it alone for back pain{ask_tried:, and it had already barely touched hers|. She'd already tried it, which you'd have found out by asking}. Pain relief that doesn't work sends people back to the shop. # pearl: pain-relief-that-works
Co-codamol, short term: NICE's fallback when an NSAID isn't suitable. Start at the lowest strength in someone older who hasn't had codeine, with a laxative. Not risk-free: drowsiness, constipation and falls, and anyone on an anticoagulant who knocks their head should be considered for a scan. # ref: nice-ng59 # ref: nice-ng232
{found_aspirin:
    And the aspirin you found: on top of apixaban it adds to her bleeding risk, with no reason to take it. # pearl: ask-about-the-shop
- else:
    And the aspirin nobody found: she'd been buying it for a year. Always ask about the shop. # pearl: ask-about-the-shop
}
{not ask_flags:
    You didn't check for red flags. At 78 and on apixaban, a heavy lift can crack a thinning spine, and rarely there's a bleed. It was a strain this time; ask every time.
}
Her medicines as you left them, beside an expert's. # compare
-> END
