// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
// Core: Mrs Fenwick is on apixaban and has hurt her back. You're prescribing for the back, not the anticoagulant,
// which is how most prescribers will meet one. One decision: the painkiller. Look it up, choose, then write it.

VAR tier = "core"         // set by the player from ?tier=
VAR tier_level = 2        // set by the player: 1, 2 or 3

VAR choice = ""           // ibuprofen | naproxen | paracetamol | cocodamol | refer
VAR cc = ""               // the co-codamol pad: right | strong | over | long | not-quite
VAR lax = ""              // senna | if-needed | none
VAR safety_net_harmful = 0 // set by the player after the safety-net pick

-> opening

=== opening ===
# stage: History
A ten-minute slot at Elm Road surgery. Your next patient, 78, lowers herself into the chair, very carefully.
Kemi on the advice line would know her: Mrs Fenwick, she of the new pill organiser. # quip
# speaker: patient
“It's my back. I was lifting a bag of compost out of the car on Sunday, and I twisted. It's been murder ever since.”
Her GP record lists her medicines. # medicines
# speaker: patient
“Could I have the ibuprofen I had last time? It worked a treat.”
-> ask

=== ask ===
+ {not ask_tried} [Ask what she has tried already] -> ask_tried
+ {not ask_shop} [Ask what else she takes, including anything from a shop] -> ask_shop
+ {not ask_flags} [Check for red flags] -> ask_flags
+ {not ask_bloods} [Look at her recent bloods] -> ask_bloods
* [Decide what to offer] -> lookup

=== ask_tried ===
# speaker: patient
“Paracetamol, a couple when it's at its worst. It barely touched it.”
-> ask

=== ask_shop ===
# speaker: patient
“Nothing now. They stopped my little aspirin at my blood pressure review.”
-> ask

=== ask_flags ===
No numbness between her legs, no trouble with her bladder or bowels, no fever, no weight loss, no history of cancer, no fall. It started the moment she twisted with the compost.
You press along her spine: sore muscles either side, but no tenderness over the bones themselves.
At 78, and on apixaban, your threshold for worrying is lower: a heavy lift can crack a thinning spine, and rarely there's a bleed. With no bony tenderness, normal legs and no fall, a strain is most likely. If it doesn't settle, think again.
-> ask

=== ask_bloods ===
Her bloods from last month. # report: bloods
Her kidneys are a little below par. That matters for NSAIDs, which can strain them, more than for most painkillers.
-> ask

=== lookup ===
# stage: Decision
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
She is 78, and has never taken codeine. Check the dose in the BNF. # ref: bnf-co-codamol
Write her prescription. # prescribe: cocodamol
* [Issue it # rx: right]
    ~ cc = "right"
    -> laxative
* [Issue it # rx: strong]
    ~ cc = "strong"
    -> laxative
* [Issue it # rx: over]
    ~ cc = "over"
    -> laxative
* [Issue it # rx: long]
    ~ cc = "long"
    -> laxative
* [Issue it # rx: not-quite]
    ~ cc = "not-quite"
    -> laxative

=== laxative ===
It already contains paracetamol, so you tell her to stop taking her own while she's on it.
Anything to go with it?
* [Senna at night, starting today, while she takes the co-codamol]
    ~ lax = "senna"
    You add senna. # start: Senna, 7.5 to 15 mg at night, while she takes the co-codamol
* [Senna only if she gets bunged up, and to ring if she needs it]
    ~ lax = "if-needed"
    You tell her to ring if she gets bunged up.
* [Nothing more: it's only for a short time, and she can ring]
    ~ lax = "none"
    You leave it there.
- You tell her to drink plenty and eat some fibre, to take care getting up at night, and that keeping moving will help most. # ref: cks-palliative-constipation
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
{safety_net_harmful > 0 and choice != "refer":
    {
    - choice == "ibuprofen" or choice == "naproxen" or cc == "strong" or cc == "over":
        You'd told her to stop her apixaban until her back settled. Her daughter talked her out of it.
    - else:
        She stopped her apixaban for ten days, as you'd told her. For those days, nothing was protecting her from a stroke. Nothing happened, this time.
    }
}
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
Her apixaban was paused for a week or so, and her stroke protection with it. # ref: bsg-esge-antithrombotics-2021 # outcome: harm
-> debrief

=== outcome_shop ===
The paracetamol didn't touch her back, so she went back to what worked last time: ibuprofen from the supermarket.
Her daughter spotted the box and rang the surgery before any harm was done. # outcome: partial
-> debrief

=== outcome_settled ===
{
- cc == "strong" or cc == "over":
    -> outcome_fell
- cc == "long":
    Her back settled within a fortnight. She kept taking the co-codamol "just in case" until the box ran out, and asked for more.
- cc == "not-quite":
    Her back settled within a fortnight, though the first few days were harder than they needed to be.
- else:
    Her back settled within a fortnight. The lowest strength was enough, and she was a bit sheepish about the compost. # quip
}
{
- lax == "if-needed":
    By the time she rang about her bowels, she hadn't been for four days.
- lax == "none":
    By day four she was badly bunged up, and felt faint straining on the toilet.
}
{
- cc == "right" and lax == "senna" and safety_net_harmful == 0:
    Nothing she didn't need, and nothing that hurt her. # outcome: good
- else:
    No lasting harm, but it could have gone more smoothly. # outcome: partial
}
-> debrief

=== outcome_fell ===
{cc == "over":The extra tablets|The 30/500} left her drowsy and muddled. On the second night she got up for the toilet and fell, knocking her head on the bedside table.
Because she's on apixaban, A&E scanned her head. It was clear, and she went home the next day, with a bruise and a fright. # ref: nice-ng232 # outcome: harm
-> debrief

=== outcome_referred ===
The GP saw her that afternoon, and chose a short course of co-codamol at the lowest strength, with senna. Her back settled within a fortnight. # outcome: referred
-> debrief

=== debrief ===
# stage: Debrief
{
- choice == "ibuprofen" or choice == "naproxen":
    You chose {choice}, with omeprazole. It is the usual first choice for a strained back, which is what makes it the trap. An NSAID with apixaban raises the risk of bleeding, especially from the gut. Omeprazole lowers that risk; it doesn't remove it. It also strains her kidneys, all the more with her ramipril.
    The sources differ on how firm to be: the apixaban product information asks for care, and the BNF rates the interaction as severe. For her, at 78, on ramipril, with kidneys that are slowing, most prescribers would avoid it. Where you work may have its own guidance. # ref: smpc-apixaban
- choice == "paracetamol":
    You chose paracetamol on its own: safe with apixaban, but NICE advises against it alone for back pain{ask_tried:, and it had already barely touched hers|. She'd already tried it, which you'd have found out by asking}. Pain relief that doesn't work sends people back to the shop. # pearl: pain-relief-that-works
- choice == "cocodamol":
    You chose co-codamol for a short time: the best answer.
    {
    - cc == "right":
        And you wrote it well: the lowest strength, as needed up to four times a day, for no more than a week.
    - cc == "strong":
        But 30/500 is the strongest, and too much to start with for a 78-year-old who has never had codeine. Start at 8/500 and go up only if she needs it and copes.
    - cc == "over":
        But that's more than 8 tablets a day, the most the BNF allows: too much codeine for a 78-year-old who has never had it, and more paracetamol than is safe. One or two tablets, up to four times a day.
    - cc == "long":
        But that's longer than she needs: a strain usually settles in a fortnight, and codeine for weeks risks her relying on it. A week, then review.
    - else:
        The expert would have written 8/500, one or two tablets up to four times a day, for up to a week: the lowest strength, often enough to work.
    }
    {
    - lax == "senna":
        With senna from the start, because codeine bungs most people up.
    - else:
        Codeine bungs most people up, so a stimulant laxative such as senna starts with it, not after the problem.
    }
- else:
    You asked a GP to see her: never the wrong answer when you're unsure. # pearl: referral-is-a-decision
}
{choice != "cocodamol":
    The best answer: co-codamol for a short time, at the lowest strength, with a laxative.
}
Co-codamol is NICE's fallback for back pain when an NSAID isn't suitable, and for her, on apixaban, it isn't. Not risk-free: drowsiness, constipation and falls, and anyone on an anticoagulant who knocks their head should be considered for a scan. # ref: nice-ng59 # ref: nice-ng232 # pearl: nsaid-plus-anticoagulant
What would tip her balance: # visual: balance-pain pain
{not ask_flags:
    You didn't check for red flags. At 78 and on apixaban, a heavy lift can crack a thinning spine, and rarely there's a bleed. It was a strain this time; ask every time.
}
Her medicines as you left them, beside an expert's. # compare
-> END
