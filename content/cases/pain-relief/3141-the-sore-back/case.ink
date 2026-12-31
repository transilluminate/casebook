// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
// Core, and a true start: a healthy man with a strained back. Which painkiller, if any, how much and for how long; and
// what else he is taking that nobody would call a painkiller. The first case on ibuprofen and paracetamol.

VAR tier = "core"         // set by the player from ?tier=
VAR tier_level = 2        // set by the player: 1, 2 or 3

VAR choice = ""           // paracetamol | cocodamol | ibuprofen | none | refer
VAR rx = ""               // the ibuprofen pad: right | over (harm) | long | not-quite
VAR para = ""             // his own paracetamol, on top: yes | count | no
VAR doubled = false       // the cold sachets on top of a full day's paracetamol
VAR safety_net_harmful = 0 // both set by the player after the safety-net pick
VAR safety_net_missed = 0

-> opening

=== opening ===
# stage: History
A ten-minute slot at Elm Road surgery. Rafael Costa, 38, teaches music at the primary school. He'd rather stand, thanks, and has a tissue up his sleeve.
# speaker: patient
“We were moving the piano for the school concert. The piano stayed where it was. My back didn't.” # quip
That was three days ago. It aches low down on the right, and catches when he bends. He's otherwise well, and his GP record is short: no medicines, no allergies, no past illnesses.
# speaker: patient
“What can I take for it?”
-> ask

=== ask ===
+ {not ask_tried} [Ask what he has tried already] -> ask_tried
+ {not ask_shop} [Ask what else he's taking, including anything from a shop] -> ask_shop
+ {not ask_safe} [Ask about his stomach, kidneys and asthma, and any bad reaction to a painkiller] -> ask_safe
+ {not ask_flags} [Check for red flags, and examine his back] -> ask_flags
* [Decide what to offer] -> decide

=== ask_tried ===
# speaker: patient
“A couple of paracetamol, when it's bad. Takes the edge off, then it's back.” # history: Two paracetamol 500 mg now and then, with little effect
-> ask

=== ask_shop ===
# speaker: patient
“Nothing. Well, I've had a cold all week. One of those hot lemon sachets at bedtime.”
He finds a photo of the box on his phone. Each sachet holds 1,000 mg of paracetamol. # found: Cold and flu sachets, one at bedtime (paracetamol 1,000 mg each)
-> ask

=== ask_safe ===
# speaker: patient
“No, none of that. I've had most things from the chemist, one time or another, and never any trouble. Should I be worried?”
He needn't be. You ask everyone.
-> ask

=== ask_flags ===
No numbness between his legs, no trouble with his bladder or bowels, no fever, no weight loss, no fall. His legs are strong and feel normal.
The muscles to the right of his spine are tight and sore. The bones aren't. It looks like a strain. # history: Low back strain, three days, moving a piano
-> ask

=== decide ===
# stage: Decision
What do you offer him for his back? One answer is best.
* [Paracetamol for a few days, taken regularly]
    ~ choice = "paracetamol"
    -> rx_paracetamol
* [Co-codamol for a few days, and keep moving]
    ~ choice = "cocodamol"
    -> rx_cocodamol
* [Ibuprofen for a few days, and keep moving]
    ~ choice = "ibuprofen"
    -> rx_ibuprofen
* [No medicine from you: heat, and keep moving]
    ~ choice = "none"
    -> rx_none
* [Ask a GP to see him today: you're not sure what's safe # scope: refer]
    ~ choice = "refer"
    -> refer

=== rx_paracetamol ===
# stage: Prescribing
You write it down for him: two tablets, four times a day. # start: Paracetamol 500mg tablets, 1 g oral four times a day for 5 days
{ask_shop:
    That's a full day's paracetamol, so the sachets have to go. You tell him. # stop: Cold and flu sachets
- else:
    ~ doubled = true
}
-> safety

=== rx_cocodamol ===
# stage: Prescribing
You choose the lowest strength, for five days. # start: Co-codamol 8mg/500mg tablets, 1 to 2 tablets oral four times a day when required for 5 days
It contains paracetamol, so you tell him not to take any other paracetamol tablets with it.
{ask_shop:
    The sachets have to go too. You tell him. # stop: Cold and flu sachets
- else:
    ~ doubled = true
}
-> safety

=== rx_ibuprofen ===
# stage: Prescribing
He's happy to buy it, so there's nothing to collect. Look up how to take it, then write it out for him as carefully as any prescription: how much, how often and for how long. # ref: nhs-ibuprofen
What goes on the note? # prescribe: ibuprofen
* [Issue it # rx: right]
    ~ rx = "right"
    -> own_paracetamol
* [Issue it # rx: over]
    ~ rx = "over"
    -> own_paracetamol
* [Issue it # rx: long]
    ~ rx = "long"
    -> own_paracetamol
* [Issue it # rx: not-quite]
    ~ rx = "not-quite"
    -> own_paracetamol

=== rx_none ===
# stage: Prescribing
You explain that most strains settle by themselves in a few weeks, and that heat and moving about will help. He nods, a little stiffly.
-> own_paracetamol

=== own_paracetamol ===
{choice == "ibuprofen": With or after food, you add, and no aspirin or other anti-inflammatory alongside.}
# speaker: patient
“And I can take my paracetamol as well, if I need it?”
* [Yes: two tablets up to four times a day]
    ~ para = "yes"
    ~ doubled = true
    You tell him so. He makes a note.
* {ask_shop} [Yes, but count the sachets as well]
    ~ para = "count"
    “I never thought of that as paracetamol.” You do the sum together: 4 g a day at most, from everything, and each sachet is 1 g of it.
* {not ask_shop} [First, ask what else he's taking]
    ~ para = "count"
    “Only a hot lemon sachet at bedtime, for this cold.” You look at the box together: 1,000 mg of paracetamol in each. # found: Cold and flu sachets, one at bedtime (paracetamol 1,000 mg each)
    Yes, you tell him, but they count: 4 g a day at most, from everything.
* [Not for now: see how you get on without it first]
    ~ para = "no"
    He's happy with that.
- -> safety

=== safety ===
# stage: Safety-netting
Before he goes, what do you make sure he knows? # pick: safety-net
* [Let him go] -> later

=== refer ===
You ask the duty GP to see him this afternoon, and say why: you're not sure what's safe for his back.
-> outcome_referred

=== later ===
# stage: Outcome
{
- rx == "over":
    -> too_much
- doubled:
    -> pharmacist
- else:
    -> outcome
}

=== too_much ===
// More than the box allows is harm (the clinical lead, 2026-12-31): the risk of a bleed or kidney damage rises with the dose.
# timeskip: The following Monday
The hospital rings. He came to A&E last night, pale and dizzy, with black, sticky stools. They've found a bleeding stomach ulcer.
The doctor has your note there. He'd done exactly what it said.
* [Ask how he is] -> outcome_harm

=== outcome_harm ===
# timeskip: Three weeks later
He's home, tired, and over the worst of it. He missed the school concert, and he's to keep off ibuprofen. # outcome: harm
-> debrief

=== pharmacist ===
# timeskip: That Friday
The pharmacist on the high street rings.
# speaker: pharmacist
“I've got your Mr Costa here, buying cold and flu sachets. He says you've told him up to eight {choice == "cocodamol":co-codamol|paracetamol} a day. You know there's a gram of paracetamol in every one of these?”
{ask_shop: You knew about the sachets. You hadn't added them up.|You didn't know he was taking them, because nobody had asked. By luck, the box was empty before he saw you.} He goes home with a lemon, and some honey. # quip
* [Thank the pharmacist] -> outcome

=== outcome ===
# timeskip: Three weeks later
{safety_net_harmful > 0:
    He took to his bed, as you'd told him. After a week of it he was stiffer than when he started.
}
{
- choice == "paracetamol":
    The paracetamol took the edge off, and no more. On day four he bought some ibuprofen himself, and that helped. # outcome: partial
- choice == "cocodamol":
    The co-codamol helped his back. It also left him foggy, and constipated by the Friday. He stopped it early, and his back got better anyway. # outcome: partial
- choice == "none":
    -> outcome_none
- else:
    -> outcome_ibuprofen
}
-> debrief

=== outcome_none ===
{safety_net_harmful == 0:The first week was sore. |}By the third week he'd forgotten which side it was.
-> gaps ->
{
- doubled or safety_net_harmful > 0 or safety_net_missed > 0 or not ask_flags:
    He got better, as most people do. The care could have been better too. # outcome: partial
- else:
    He got better without a prescription, and knew what to look out for. # outcome: good
}
-> debrief

=== outcome_ibuprofen ===
{
- rx == "long":
    His back settled in the second week. He carried on with the ibuprofen for longer than he needed, because your note let him.
- rx == "not-quite":
    His back settled, though the first week was harder than it needed to be.
- else:
    He took the ibuprofen while it hurt, then forgot to, which is how it should end.
}
{not ask_safe:
    It agreed with him. Nobody had asked whether it would.
}
-> gaps ->
{
- rx == "right" and not doubled and safety_net_harmful == 0 and safety_net_missed == 0 and ask_safe and ask_flags:
    The concert went ahead. Somebody else moved the piano. # outcome: good
- else:
    His back got better. The care could have been better too. # outcome: partial
}
-> debrief

=== gaps ===
{
- not ask_flags and safety_net_missed > 0:
    You never checked for red flags, and he left without hearing everything that should bring him back. He didn't need it, this time.
- not ask_flags:
    You never checked for red flags. There were none to find, this time.
- safety_net_missed > 0:
    He left without hearing everything that should bring him back. He didn't need it, this time.
}
->->

=== outcome_referred ===
# stage: Outcome
# timeskip: Three weeks later
The GP saw him that afternoon, asked what he'd been taking, and suggested ibuprofen from the pharmacy for a few days. It settled. # outcome: referred
-> debrief

=== debrief ===
# stage: Debrief
{
- choice == "paracetamol":
    You chose paracetamol. It's a good first choice for many pains, but NICE advises against it alone for low back pain{ask_tried:, and it had already done little for his|. He'd already tried some, with little effect, which you'd have found out by asking}.
- choice == "cocodamol":
    You chose co-codamol. It works, but NICE keeps weak opioids for when an anti-inflammatory isn't suitable or hasn't helped. For him it was all side effects he didn't need.
- choice == "none":
    You gave him no new medicine. That's a fair choice if he's happy with it: NICE says to consider an anti-inflammatory, not that everyone needs one.
- choice == "refer":
    You asked a GP to see him: never the wrong answer when you're unsure. # pearl: referral-is-a-decision
    {ask_shop and ask_safe and ask_flags: You'd already found out all you needed: a strain, no red flags, nothing to rule ibuprofen out, and a sachet to count. Next time, this one could be yours.}
- else:
    You chose ibuprofen{rx == "over":: the right medicine, but too much of it| for a few days: the best answer}.
    {
    - rx == "right":
        And you wrote it well: how much, how often, and when to stop.
    - rx == "over":
        The box stops at 400 mg a dose, three times a day. Most people who go over it come to no harm, but the risk of a bleeding stomach or damaged kidneys climbs with the dose. A prescriber can go higher for a good reason. A strain isn't one. # ref: nhs-ibuprofen
    - rx == "long":
        But make it a few days, and write that down. With a long course, or no end to it, people carry on after the pain has gone.
    - else:
        An expert would have written 200 to 400 mg by mouth, up to three times a day, for a few days.
    }
}
\- **Ibuprofen:** the lowest dose that works, for the shortest time: 200 to 400 mg up to three times a day, with or after food, and ten days at most without a review. # ref: nhs-ibuprofen # ref: nice-ng59
\- **{rx == "over":At the box's dose it would have suited him,|It suits him}** because he {rx == "over":had|has} no ulcer, kidney trouble or asthma, no bad reactions to painkillers, and {rx == "over":took|takes} nothing it clashes with. {not ask_safe:You didn't ask{choice == "ibuprofen" and rx != "over":, so that was luck}. |}The next person may answer differently.
\- **Paracetamol:** for an adult of usual weight, 4 g a day at most, from everything: eight 500 mg tablets, or fewer if there's a cold remedy too. # ref: nhs-paracetamol # pearl: every-box-counts
{
- doubled and ask_shop:
    Eight tablets and a sachet is 5 g. You'd found the sachets: the next step was to add them up.
- doubled:
    Eight tablets and a sachet is 5 g. People don't think of a cold remedy as a painkiller, so ask about it by name.
}
\- **He didn't need a prescription.** NHS England says most people can treat a sore back with medicines they buy, unless they can't manage that safely. What he needed was the right one, written down. # ref: nhse-otc-2024
{not ask_flags or safety_net_missed > 0:
    \- **Red flags:** numbness between the legs, weak or numb legs, or trouble with bladder or bowels means A&E straight away. Ask about them, then tell him to watch for them. # ref: nhs-back-pain
}
-> END
