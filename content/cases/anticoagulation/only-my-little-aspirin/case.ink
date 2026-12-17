// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
// Core: Mrs Fenwick's blood pressure review. She has been buying aspirin. One decision: what to do about it.
// Teaches: ask about the shop, and aspirin on top of a DOAC adds bleeding risk with no benefit. Feedback months later.

VAR tier = "core"         // set by the player from ?tier=
VAR tier_level = 2        // set by the player: 1, 2 or 3

VAR asked_shop = false    // did the learner ask, or did she have to tell them?
VAR answer = ""           // stop | ppi | leave | swap | refer

-> opening

=== opening ===
# stage: History
Mrs Fenwick's blood pressure review at Elm Road surgery. She's 78, and brisk about it.
# speaker: patient
“My blood pressure's always fine. I only come so you don't worry.” # quip
# obs: BP 134/78; HR 76, irregular
Her blood pressure is on target. Her GP record lists her medicines. # medicines
-> ask

=== ask ===
+ {not ask_tablets} [Ask how she gets on with her tablets] -> ask_tablets
+ {not ask_shop} [Ask what else she takes, including anything from a shop] -> ask_shop
+ {not ask_bloods} [Look at her recent bloods] -> ask_bloods
* [Finish the review] -> finish

=== ask_tablets ===
# speaker: patient
“No bother. The pill organiser was the best thing that ever happened to me.”
-> ask

=== ask_shop ===
~ asked_shop = true
-> aspirin_found ->
-> ask

=== aspirin_found ===
# speaker: patient
“Only my little aspirin, from the supermarket. My sister takes one for her heart, so I thought I would too.”
She has taken it every day for about a year. It isn't on her GP record. # found: Aspirin, 75 mg once a day
->->

=== ask_bloods ===
Her bloods from last month. # report: bloods
Her kidneys are a little below par, and her blood count is normal.
-> ask

=== finish ===
{not asked_shop:
    As she stands up, she rummages in her handbag.
    # speaker: patient
    “Oh, while I'm here. Should I keep taking these?”
    -> aspirin_found ->
}
-> decide

=== decide ===
# stage: Decision
Before you answer, look up apixaban's interactions in the BNF. # ref: bnf-interactions-apixaban
What do you advise about the aspirin? One answer is best.
* [Stop the aspirin, and let her GP know why]
    ~ answer = "stop"
    You advise her to stop it. # stop: aspirin
    -> outcome
* [Keep the aspirin, and add omeprazole to protect her stomach]
    ~ answer = "ppi"
    You suggest omeprazole alongside. # start: Omeprazole, 20 mg once a day
    -> outcome
* [Leave it: a small dose, and her choice to make]
    ~ answer = "leave"
    You leave it.
    -> outcome
* [Stop the apixaban instead, and keep the aspirin for her heart]
    ~ answer = "swap"
    You suggest she stops the apixaban. # stop: apixaban
    -> outcome
* [Ask her GP to review it: you're not sure what's safe # scope: refer]
    ~ answer = "refer"
    You ask her GP to look at it this week.
    -> outcome

=== outcome ===
# stage: Outcome
# timeskip: Six months later
{
- answer == "stop":
    The aspirin is gone, and her GP has noted why. She told her sister, too. # outcome: good
- answer == "ppi":
    Her stomach has been fine. But in the spring she had a nosebleed that took an hour to stop. Omeprazole protects the stomach, not the nose. # outcome: partial
- answer == "leave":
    In the spring she came into A&E with a nosebleed that wouldn't stop: two hours, and a pack in her nose. The aspirin was still in her handbag. # outcome: harm
- answer == "swap":
    In the spring her speech went muddled for twenty minutes, and her right hand wouldn't work. A TIA: a warning stroke. She is back on apixaban. # outcome: harm
- else:
    Her GP agreed the aspirin should go, stopped it, and noted why. # outcome: referred
}
-> debrief

=== debrief ===
# stage: Debrief
{
- answer == "stop":
    You advised her to stop the aspirin.
- answer == "ppi":
    You kept the aspirin, and added omeprazole.
- answer == "leave":
    You left the aspirin.
- answer == "swap":
    You suggested stopping the apixaban, and keeping the aspirin.
- else:
    You asked her GP to review it: never the wrong answer when you're unsure. Here is what the GP was weighing. # pearl: referral-is-a-decision
}
{asked_shop:
    You found it because you asked. Shop medicines are often missing from the record. # pearl: ask-about-the-shop
- else:
    You didn't ask about the shop: she only mentioned it on the way out. Many people wouldn't. # pearl: ask-about-the-shop
}
The four answers, as an examiner would explain them:
Stopping the aspirin: the best answer. On top of apixaban it adds to her bleeding risk, and she has no reason to take it: the apixaban is what protects her from a stroke. Her GP needs to know, so the record is right. # ref: cks-anticoagulation-oral
Adding omeprazole: it lowers the risk of a bleed from the stomach, not from anywhere else, and it adds a tablet. The aspirin still has no reason to be there.
Leaving it: a small dose still adds to her bleeding risk, every day, with no benefit. Her choice matters, and she can only make it once someone explains.
Stopping the apixaban instead: aspirin does not protect against strokes from AF. NICE advises against aspirin alone for stroke prevention in AF. # ref: nice-ng196
Her medicines as you left them, beside an expert's. # compare
-> END
