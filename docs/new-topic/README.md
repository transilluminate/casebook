# Building a new topic

How to go from "I need a topic on X" to playable, sourced draft cases that a clinician can review.

## For humans

1. Set up the repo once (see the main README). Then open your AI assistant in the repo folder. Claude Code, Claude desktop, Codex or similar all work.
2. Say: **"I need a topic on X. Follow docs/new-topic/README.md."** (In Claude Code: `/new-topic x`.) To pick up later, say "Where is topic X up to?", or run `pnpm topic x` yourself.
3. Your part:
   - **answer its questions about where the topic fits:** the course, the learners, what they already know, how they're assessed;
   - **approve** the outcomes, the path and the storyboards at each ✋;
   - **play the drafts yourself**: ask the assistant to start the preview, or run `pnpm dev --drafts`, and open the links it gives you. Drafts never appear on the live site until a clinician publishes them;
   - **review the claims list**: every clinical statement, with its source and page;
   - **get colleagues to test-drive** the cases before learners do.
4. Expect it to take a session or two per topic. Everything it makes is a draft until a clinician reviews it.

## For agents

Any AI assistant (Claude Code, Claude desktop, Codex, ChatGPT with files…) or a person can follow this. Nothing here assumes a particular operating system, editor or AI tool.

The stages are in order. **Stop at every ✋ and wait for the clinical lead.** Every stage leaves a file behind
(templates in [templates/](templates/)), so another session or person can pick up where you left off.

**Start with `pnpm topic <name>`** (folder name, e.g. `heart-failure`). It reads the repo (the pathway, each case's status, what `pnpm check` finds, references nobody has dated) and prints the stage to do next, from this guide. Run it again after each stage; `pnpm topic --stage <n>` prints any one stage. It can't see what stays out of the repo (the topic plan, claims list, playtest reports), so ask the clinical lead about those.

| Stage                                | You produce                                         | Template                                                   |
| ------------------------------------ | --------------------------------------------------- | ---------------------------------------------------------- |
| 0. Set up                            | A working checkout and readable sources             | none                                                       |
| 1. Where it fits ✋                  | The answers to the fit questions                    | [topic-plan.md](templates/topic-plan.md) §1                |
| 2. Outcomes and errors ✋            | Outcomes, and the real-world mistakes to target     | topic-plan.md §2–3                                         |
| 3. Path and storyboards ✋           | Which cases, at which tier; one storyboard per case | topic-plan.md §4, [storyboard.md](templates/storyboard.md) |
| 4. Build                             | Draft cases that pass `pnpm check`                  | `pnpm new:case`                                            |
| 5. Claims list                       | Every clinical statement, with a located source     | [claims.md](templates/claims.md)                           |
| 6. AI playtests                      | Two blind persona playthroughs, fixes made          | [playtest-brief.md](templates/playtest-brief.md)           |
| 7. Clinical review and test drive ✋ | Reviewed claims, human feedback                     | [feedback-survey.md](templates/feedback-survey.md)         |

### 0. Set up

- **Tools:** Git, Node (the version in `package.json` → `engines`) and pnpm (`npm install -g pnpm`). Then `pnpm install` and `pnpm check`. Both should pass before you change anything.
- **Work on a branch** and open a pull request. Don't push to `main`. If other sessions or people share your checkout, give each branch its own git worktree (`git worktree add`), so nobody's half-done work gets committed by mistake. A PR that touches `content/` needs the clinical lead's review tick; once it's ticked and CI passes, merge it and delete the branch.
- **What's public:** this repo is public, and anything committed is effectively published. Never commit material that is internal to a university or trust: module documents, outcome wording, staff names, links to internal sites, student feedback. Keep that in a private folder outside the repo. Cases and claims lists cite public sources only.
- **Sources:** you'll need the current guideline PDFs (NICE, BNF or SmPC pages, society guidelines) as text you can quote with page numbers.
  - Get text from a PDF with whatever is available. Poppler's `pdftotext -layout` is good: it comes from `brew install poppler` (macOS), `apt install poppler-utils` (Debian/Ubuntu) or `choco install poppler` (Windows). Python's `pypdf` or `pdfplumber` (`pip install pdfplumber`) also work. Or have your AI tool read the PDF directly.
  - **Check the extraction before you rely on it.** Compare one page of text with the PDF itself. Look for:
    - two-column pages read in the wrong order;
    - tables flattened into nonsense;
    - lost symbols (≥, µ, ₂);
    - page numbers that don't match the PDF's own page count.
  - If the text is poor, use a different tool or quote from the PDF by hand. Record the PDF page, not the printed page number, unless the two match.
  - **Web pages:** `pnpm source <url>` saves a page as text in `.sources/` (git ignores it), to check a claim against. It says who it is, follows each site's robots.txt and waits between requests, so it suits a handful of pages, not scraping. Never copy the text into `content/`: cite the page in `content/refs/<topic>.yaml`.
  - **SmPCs:** a medicine authorised across the EU (most newer ones: the DOACs) is in the EMA's data. `pnpm ema apixaban` lists its brands and their SmPCs with when each last changed, and `pnpm ema eliquis --pi` saves one and says on which PDF page each strength's sections 4.1 and 4.2 start. Medicines licensed nationally (aspirin, warfarin) aren't there: read their SmPC on the eMC with `pnpm source`.
  - **NICE, CKS and the BNF:** NICE's licence rules out automated downloading, and the other two turn scripts away, so `pnpm source` says BLOCKED with the link. Download the guideline's PDF yourself (or open the page in a browser and quote it), or ask the clinical lead to paste the passage. Don't guess what a page says.

### 1. Where it fits ✋ (ask every time)

Course plans change, so **ask the clinical lead these questions every time**, even if an earlier topic answered them. Write the answers in topic-plan.md §1.

1. Which course and pathway is this for? Where does it sit in the course (week, before or after what)?
2. Who are the learners? Their professions, their experience, and how mixed the cohort is.
3. **Will most of them prescribe these drugs, or meet patients already on them?** This one question changes the whole design.
4. What should they already know? Can you test recall, rather than re-teach?
5. How are they assessed? (For example, using the BNF to look up interactions, then a single best answer from four plausible options.) Cases should practise that exact skill.
6. Which guidelines and formularies apply? Are learners from one area, or many?
7. What's taught elsewhere (lectures, tabletop simulation), so the cases don't repeat it?
8. Is there a date to work to (a session, a cohort)? That sets how many cases.

### 2. Outcomes and errors ✋

- Ask: **what do you want learners to be able to _do_ by the end?** Many contributors won't know yet, and that's fine. Rough outcomes are enough for now, or none: you'll draft or redraft them after storyboarding (stage 3), from what the cases actually have learners do.
- Outcomes live in the pathway yaml, under `outcomes:` (copy `content/_examples/pathway.yaml`), for transparency: learners never see them, but authors and reviewers do. Aim for 4–8, each starting with something a learner does that you could see in a case or an exam: identify, interpret, calculate, select, explain, counsel, weigh up. "Understand" or "know" names nothing anyone could see (Mager's performance objectives). Map each to the course's outcome codes under `serves:`, as **neutral codes** in public files (`LO2`, not a module code). Your own outcome wording can be public; the course's outcome wording can't.
- Under `cases:`, each case is followed by the outcomes it serves there (`- 4271-a-fall-on-warfarin: [T2, T4]`); another pathway can use the same case for others. Once a pathway has outcomes, `pnpm check` says if one has no case, or a case serves none, and nudges weak verbs. `pnpm topic` lists each outcome with the cases that serve it.
- List the **real-world errors** the topic should target. Use safety alerts, litigation and adverse-event data, guideline "do not" recommendations, and audits. Each case is built around one or two of them. This is what makes a case worth playing: a gotcha learners remember, plus the habit of looking it up again.

### 3. Path and storyboards ✋

Tiers: **Foundation** (mechanism and principles; usually one case, or a **primer**: the basics taught first for a cohort new to the topic, `pnpm new:case <topic>/<words> --primer`, first in the pathway), **Core** (the situations most learners will meet), **Advanced** (specialist, or for those whose scope covers it). For practice in the exam's format, a pathway can end with **exam practice**: single-best-answer questions in a quiz, offered after the takeaways (`pnpm new:case <topic>/<words> --practice`; [writing.md](writing.md#quizzes)). Then storyboard each case, beat by beat. If a design choice turns on clinical judgement (which drug, which patient), ask the clinical lead now, the stage 7 way: one question, with context and sources. Once the storyboards exist, draft or redraft the outcomes from them: what does each case have the learner do? Match every beat to a building block that already exists (`pnpm tags`, `pnpm visuals`, `content/_examples/`; [writing.md](writing.md) covers text markup and building a diagram step by step). Anything missing becomes a request in `docs/FRICTION.md`. Don't build engine code from a content session.

**Patterns that worked:**

- **Core case:**
  1. history, in any order (sticky `+` choices; hidden facts surface only if asked);
  2. **look it up** (a `# ref:` chip: a link to the guideline page, or the BNF by name);
  3. a **single best answer** from four plausible options;
  4. **delayed consequences** after a `# timeskip`;
  5. a debrief that explains **the learner's own answer**, then names the best one and why. The other paths are left to explore: the ↶ beside each choice goes back to it once the case has ended, and their pearls reward exploring.
- **Feedback comes later, not at the moment of choice.** Respond to every option the same neutral way when it's chosen. If only the right answer gets an explanation straight away, it gives itself away. (A primer is the exception: it teaches, so its check-yourself questions are answered on the spot, or together in a quiz at its end. See `content/_examples/primer/`.)
- **Avoid answer-shape tells.** Make wrong options as specific and as long as the right one, vary where the best answer sits, and don't make "to be safe" options always wrong (or always right).
- **Referral (`# scope: refer`) is always on offer and never punished.** The debrief says what the referral weighed.
- **The debrief responds to what the learner chose**, and gives the clinical reason first, never a verdict.
- **Safety-netting tick-lists must make sense on every route.** Put advice that belongs to one drug in that route's prescribing line instead.
- **Delayed outcomes should come from the state the story has built up** (Ink variables), and there should be more than one way to reach each ending.
- **Cases don't vary by profession.** `versions:` (setting or patient) only where it earns its place.
- **Humour is in the world, never in harm, and never at a patient's expense.** Tag it `# quip`.
- **Recurring patients** give spaced recall across cases.
- **Put the facts that rule a choice in or out in the stem** (no metal valve, an unprovoked clot, never taken codeine), so a sharp learner isn't left asking why.
- **Where the sources differ, show both and point to local policy.** Don't pick a winner the evidence hasn't picked.
- **Several decisions, each traceable.** A case can ask several decisions, one at a time, but a delayed consequence only teaches if the learner can trace it back to the choice that caused it. If two choices would tangle their consequences, split the case in two; recurring patients keep them feeling like a set.
- **Distractors are sourced too.** A wrong option in a tick-list or a single best answer needs a source that says it's wrong, ideally a guideline's "do not" recommendation. If nobody can know for sure, leave it out.
- **What changes management goes in the story, not only the case notes.** Learners may keep the notes folded. `# obs` updates only the notes, so write the numbers in the line too.
- **Let them work it out.** Where a score or calculation feeds the decision (CRB-65, CHA₂DS₂-VASc), ask for it with a quick choice, then give the answer and how it adds up. For creatinine clearance, use the calculator (`# widget: crcl`, with `# ref:` to MDCalc on the same line). The learner works it out their own way and enters the number. The calculator then shows the working, and names the trap their answer matches (the eGFR, eGFR typed for creatinine).
- **Diagrams: build up once, then one per case.** Reveal a diagram step by step the first time it's met; after that, show it once per case, in the debrief, with the drug and the test on it. A bare reminder adds a diagram without adding anything.
- **Grade outcomes by what happens to the patient.** Any harm to the patient is `harm`, even a nosebleed managed at home. An error caught before it hurts anyone (say, at a pharmacist's audit), or a choice that protects the patient less well than it should, is `partial`.
- **Every line serves the case's decision.** Sourcing turns up true, interesting things; leave out what this case's decision doesn't need, however well sourced.

**Sounds like the ward.** No check catches these; each came up in clinical review:

- **Pin down what the patient means.** Patients say "a funny dance in my chest", not a diagnosis. Never put the name of a wrong answer in their mouth ("flutter" points to atrial flutter), and say how long it has gone on when that changes management (AF for more than 48 hours).
- **Consent before counselling.** Decide with the patient first; explain how to take it only once they've agreed.
- **A history holds positive findings.** "No chest pain, no breathlessness" reads as a form. A negative that rules a choice in or out goes in the stem.
- **Results arrive as they do in practice.** The images at the scanner, then a senior's look, then the radiologist's phone call, then the written report.
- **Outcomes take the real path.** Transferred to the neurosurgical centre, drained, back on the ward a week later; not "Neurosurgery removed the clot".
- **Nothing reads as a note to the author.** "Which brand is local: here, Beriplex" is an author's aside. Write it as a fact someone in the story would say: "Each hospital stocks its own brand, and its guideline names it: here, Beriplex."
- **A colleague gives the plan as they would.** The registrar names the drugs and the guideline's number; finding the rest (the vitamin K dose) is the learner's job.
- **A step for later is a plan.** "Plan to start a beta-blocker, such as bisoprolol", not an order to write now.
- **Every answer a clinician would accept counts.** Hold and stop can both be right; several DOACs, each at the right dose, are all good.
- **Remind at the decision what it needs.** If a score turns on his age, say his age there, even if it's in the notes.
- **Debriefs in short lists**, not paragraphs: one line per option or per reason.

### 4. Build

`pnpm new:case <topic>/<words>` (`anticoagulation/a-fall-on-warfarin`), which makes the folder `4271-a-fall-on-warfarin`. The number is the case's for ever: its address, and what a Canvas page embeds, so the address gives nothing away. The words are for us, and can change. Then write case.ink, case.yaml and reports/. Run `pnpm check` until it's clean. Its errors say how to fix things. Every case needs a route marked `# scope: refer`, or it can't go to review. Text markup (bold, lists) and diagrams: [writing.md](writing.md). Cite sources by id from `content/refs/<topic>.yaml`. Before naming anyone, run `pnpm names`: give patients and colleagues the spread of the people we serve, and bring in a recurring colleague from `content/cast.yaml` with `kemi: cast` under `speakers:`. A patient who recurs keeps their NHS number; a new one gets a new 999 test number. Name what each case is about in its case.yaml, `conditions: [atrial-fibrillation]`, from `content/conditions.yaml` (add any it lacks, one name each), so learners can find cases by condition; medicines are read from the case itself, and `mentions:` adds any it never lists. A medicine the case prescribes that the learner formulary lacks: `pnpm new:medicine <name>`, then write its indications and doses as the generally accepted ones, in your own words, and check each against two publishers: the manufacturer's SmPC on emc (medicines.org.uk) and one more (the BNF or NICE, a trust guideline, a society guideline). A source a script can't read (the BNF, CKS, a journal, the ESC) is no dead end: ask the clinical lead to open it with their institutional access and say what it gives and where (table, page). Checked somewhere is enough. The BNF and CKS are for checking, never for copying: nothing pasted from them goes in the repo ([formulary README](../../content/formulary/README.md)). Every clinical file starts with the UNREVIEWED DRAFT header and stays `status: draft`, bar a formulary medicine, which has neither. List the case in its pathway, by its folder's name. Play every route with `pnpm play <number> [moves]` (`pnpm play <number> --routes` gives the shortest moves to each ending, and `--to=<knot>` to any knot), and read at least the best and worst routes from start to finish. Then look at each scene that shows something (a report, an image, a chart, a pad) with `pnpm shot <number> [moves] --notes`: the same moves, as the screen looks on a laptop and a phone, so a line the eye skips or notes that don't update are caught before review.

Then start the drafts preview (`pnpm dev --drafts`, left running) and give the clinical lead the links it prints: the pathway at `/casebook/v1/<course>/<topic>/`, and each case at its own address, `/casebook/<number>/`. Tell them the order to play the cases in. Say that drafts are watermarked, and that they reach the live site only once published (stage 7).

### 5. Claims list

List every clinical statement a learner reads, including in the YAML (medicines, plan, pick lists with expert views, reports, pearls, asides, visual captions). Use [claims.md](templates/claims.md). **Numbers matter most:** doses, durations, thresholds, scores, lab values. Each one either traces to a source with its URL or DOI, its section or recommendation number and its PDF page, or is marked as an invented teaching value. Put the contradicted items, the ones to reword, and every dose in a "read these first" list. Never cite a source you haven't opened, and check it's still current: NICE withdraws and replaces guidelines, and its page then says so (NG138 became NG250 in 2025). Where sources disagree, quote both; the case should say so and point to local policy.

Then draft the **clinical questions**: only the items a guideline doesn't settle, or where the sources differ or there is genuine equipoise. Everything a source answers is fixed by you, not asked. Write each one in the claims list's "Clinical questions" section: what the case says now, what the sources say (with links), and the options you can see.

### 6. AI playtests

Run **two personas** who differ in confidence and experience (for example, a nervous practitioner who rarely sees these drugs, and a confident one who skims). Use [playtest-brief.md](templates/playtest-brief.md).

- Each playtest runs in a **fresh session** with no memory of the build. If your tool can start sub-agents, use those; if not, open a new chat. Paste in the brief, and nothing else.
- They play only through `pnpm play`, and must not read the case source.
- Read both reports, fix what they agree on, and list what they disagree on for the clinical lead.
- Then rerun with fresh personas to check the fixes worked.
- Re-read the outcomes beside what the playtesters actually did (`pnpm topic <name>` lists them with their cases), and nudge weak verbs towards better ones.

### 7. Clinical review and test drive ✋

The clinical lead works through the claims list. Then ask: **"Ready to answer the clinical questions?"** and, once they say yes, ask them **one at a time**:

- Give each question its context in a few lines (what the case says, what the sources say), because the question box may be all they can see.
- Offer two or three likely answers, and always a free-text box. In Claude Code, the ask-the-user tool's "Other" option is the text box; in other tools, use their question feature, or plain chat.
- If a source blocked you, say so in the question. The clinical lead can often paste the passage in their answer.
- Write each answer into the claims list with the date, apply it, and say what you changed.

Answers that set a general rule ("show both and point to local policy") go into this guide, so the next topic starts with them.

**Check the outcomes against the cases**, especially if the topic has grown since stage 2. This is part of the loop, not a gate. Run `pnpm topic <name>` and read each outcome beside the cases that serve it. The outcome's verb, what the case has the learner do, and how they're assessed should line up (constructive alignment; Biggs, 1996). If an outcome says "calculate" and no case has anyone calculate, change the case or the outcome: either may be right, and it may change the design. Does a case teach something no outcome names? Reword, add or drop outcomes, and show the clinical lead the changes. Before real learners, colleagues play it. For colleagues without git, the clinical lead can set the cases and their pathway to `status: review`: CI then deploys them, bannered "Unreviewed: not for teaching use yet" and left off the home page, so only a link reaches them. One link has them all, `transilluminate.org/casebook/in-review/`, which lists whatever is in review, by its status; or send a pathway's, or a case's own (`transilluminate.org/casebook/4271/`). Record each peer reviewer under `peer_review:` (initials or a role, never a name: the repo is public). Use [feedback-survey.md](templates/feedback-survey.md) for a short, anonymous form about friction. Only the clinical lead marks anything `published`.

**Publishing** is the clinical lead's step, never an agent's on its own. For each case, `case.yaml` gets `status: published`, `reviewer:` and `reviewed_on:`; then the pathway gets `status: published` too. You can prepare this as a PR for them to tick. CI deploys published, in-date cases in published pathways (and review pathways by link, bannered), so publishing is when the topic appears on the live site's home page. To be reminded before a review lapses, open a published case, then Settings → For tutors and authors → Review reminder.

### When the tools get in the way

Add one dated line to `docs/FRICTION.md`. Someone working on the engine reads it and fixes the problem in code.
