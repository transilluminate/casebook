// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
// The example case: copy it with `pnpm new:case <topic>/<id>`. Every tag, and where it goes: `pnpm tags`.

VAR tier = "core"     // set by the player from ?tier=  (foundation | core | advanced)
VAR tier_level = 2    // set by the player too: 1, 2 or 3, handy for "at or above"
VAR version = "clinic" // set by the player from ?version=  (versions: in case.yaml, the default first)
VAR rapport = 0       // shared state: later knots read it, so consequences arrive later

-> opening

=== opening ===
# stage: History
{version == "home":
    A kitchen table. The tea you were offered is going cold.
- else:
    A ten-minute slot, already running seven minutes late.
}
// Observations, decided case by case:
// - Seen without asking (a BP review's BP): # obs in the scene, and say the values in it (notes may be folded).
// - Only if the learner asks, and it matters: make it a decision. Offer "Check her observations" and put the # obs
//   in the scene it leads to; skip it, and the case notes stay empty.
// - Not normally taken, and changes nothing: leave them out. Every number on screen is one more thing to read.
# obs: HR 72 regular; BP 128/76
// The bloods report's results join the case notes once the learner opens it. For results the story simply tells
// ("Ten days later, his eGFR is 62"), use # labs: eGFR 62 mL/min/1.73m²
Mrs Hale has come for her own blood pressure review. Her BP is 128/76, pulse 72 and regular: ramipril is doing its job. # visual: raas ace-inhibitor
Her bloods are back. # report: bloods
Her ECG is on file too. # report: ecg
Her GP record lists her medicines. # medicines
// Text can be **bold** or *italic* (_italic_ to start a line: a line starting with * is a choice). Bold works inside
// a word, to pick out a stem: rami**pril**. Use it sparingly, for what the learner must notice.
// A list: lines starting \- (a bare - is an Ink gather). In captions and pearl facts, "- " lines, and line breaks.
# speaker: patient
“Before you go, can you change the dose of my brother’s tablets? He’s *in the car*.”
* [Ask what has prompted this]
    ~ rapport += 1
    -> ask
* [Write him a new prescription]
    -> outside
* [Explain that you can’t prescribe for someone you haven’t assessed # scope: refer]
    -> refer

=== ask ===
# speaker: patient
“His GP is impossible to get hold of. The receptionist has a waiting list for the waiting list.” # quip
She mentions, in passing, that the nurse dipped her urine this morning. # report: urine-dip
// What the learner finds out and will need later goes in the case notes' History, so no one scrolls back for it.
The knee has ached since the summer. There was no fall, and it is not hot or swollen. # history: Knee pain since the summer, no injury
And the ibuprofen for her knee is not helping much anyway. You agree she should stop it. # stop: ibuprofen
# stage: Decision
Her knee still hurts.
* [Prescribe something else for her knee] -> knee_pad
* [Nothing for now] -> refer

=== knee_pad ===
# stage: Prescribing
What would you offer instead? # prescribe: knee-pain
// A pad's scene offers only its # rx choices: issuing the pad takes the matching one, and they are never buttons.
// Any other way on (here, "Nothing for now") is a choice in the scene before.
* [Issue it # rx: paracetamol] -> knee_paracetamol
* [Issue it # rx: nsaid] -> knee_nsaid
* [Issue it # rx: not-quite] -> knee_not_quite

=== knee_paracetamol ===
Paracetamol at a full dose first: simple, and safe alongside her ramipril.
# stage: Safety-netting
Before she goes, what do you make sure she knows? # pick: knee-advice
// A pick list's choices appear once the learner is done with it and has seen an expert's view: put one after it.
* [Let her go] -> refer

=== knee_nsaid ===
Another anti-inflammatory with ramipril is the same problem in a different box.
-> refer

=== knee_not_quite ===
Worth another look: most would start with paracetamol, at its usual full dose.
-> refer

=== outside ===
You have not assessed him, you do not have his records, and he is in a car park. # why: scope-of-practice
-> refer

=== refer ===
# stage: Outcome
You explain why, and help her book him in with someone who can assess him properly.
You also note the conversation in her record, in case it comes up again. # tier: advanced
Prescribing for someone you have not assessed is outside any prescriber’s competence. # ref: rps-prescribing-framework # pearl: referral-is-a-decision
# timeskip: Two weeks later
Her urine culture came back while she was away. # report: urine-mcs
{rapport > 0:
    She sends a card. Her brother has been seen, and so has his blood pressure. # outcome: referred
- else:
    He was seen in the end, after a second, crosser phone call. # outcome: partial
}
Her medicines as you left them, beside an expert’s. # compare
-> END
