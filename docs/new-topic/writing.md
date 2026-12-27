# Writing text, quizzes, differentials and diagrams

What the player can do with words and pictures, for whoever writes a topic's cases. `pnpm tags` lists every Ink tag
and `pnpm visuals` every diagram; this page covers what they don't: how text is marked up, how a quiz is written,
and how to build a diagram step by step. `pnpm check` checks all of it and says how to fix what's wrong.

## Text

Story lines and choices (Ink), visual captions, pearls and pathway takeaways all take the same small markup:

| Write                    | Shows        | Notes                                                                                                                                         |
| ------------------------ | ------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `**bold**`               | **bold**     | Works inside a word, to pick out a stem: `api**xa**ban`.                                                                                      |
| `*italic*` or `_italic_` | _italic_     | Start a line with `_`: in Ink a line starting with `*` is a choice, and in YAML a value starting with `*` is an alias (or quote the value).   |
| `- item` lines           | a list       | In a caption or a pearl's fact, use a YAML block (`caption: \|`, then indented lines). In Ink, write `\- item`: a bare `-` there is a gather. |
| a line break             | a line break | In a YAML block. A blank line starts a new paragraph.                                                                                         |

Nothing else is markup: HTML, and stars with spaces (`2 * 3`), show as typed. `pnpm check` warns about a `**` left
open. Use bold sparingly, for what the learner must notice.

## Before a case that can end badly

Nobody should meet a bad ending by surprise ([why](../../PEDAGOGY.md#choices-made-once-real-cases-were-written)). A case
with a `# outcome: harm` ending says so under its title, in the same words every time: you write nothing.

An emergency, or a story where someone can die, starts with **Before you start**: write `prebrief:` in `case.yaml`
([7072](../../content/cases/asthma/7072-six-minutes-out/case.yaml) has one). You say who the learner is, what's in it,
whether it can end badly, and whether that happens whatever they do, without giving away what decides it. The player adds what is true of every case: there's
no countdown, they can stop or start again, nobody is marking them, and who to talk to. A case with a pre-alert can't go
without one.

## Quizzes

A quiz is single-best-answer questions, all on one page. The learner answers every one, then Submit marks them in
place: a score, their answer beside the best, and why for every option, with harmful ones marked. It's for teaching
and practice, never inside a case, where one decision per moment stays:

- **A primer's check-yourself**, at its end: see [content/_examples/primer/](../../content/_examples/primer/).
- **Exam practice**, a page of its own (`kind: practice`, `pnpm new:case <topic>/<words> --practice`). It's last in
  the pathway, and the player offers it after the takeaways: see
  [content/_examples/practice/](../../content/_examples/practice/).

Write the questions under `quizzes:` in case.yaml, and show them with `# quiz: <id>` at the end of a line. Each
question has 3 to 5 options; exactly one is `best: true`, any that would do harm if acted on are `harmful: true`,
and **every option has a `why:`**, sourced like the cases. Wrong options need a source too. `bnf:` says what to look
up, e.g. `"warfarin: interactions"`, so they practise finding it; `refs:` show under the question once it's marked.
The quiz's scene needs a choice after it, which appears once they submit (`* [On to the summary] -> done`). The story
can read the score: declare `VAR <id>_score` (best answers) or `VAR <id>_harmful`. Play it with
`pnpm play <number> quiz:2,1,4` (an option number per question, in order).

## Differentials

A differential works in the order a clinician does. See
[content/cases/chest-pain/3175-chest-pain-this-morning/](../../content/cases/chest-pain/3175-chest-pain-this-morning/).

| Tag                 | The learner                                                                                                   |
| ------------------- | ------------------------------------------------------------------------------------------------------------- |
| `# patients`        | is told the patient was picked at random, never which, and can pick again                                     |
| `# stand: <id>`     | says what it most likely is (or not sure), and ticks a box if they're certain: beside each test               |
| `# gather: <id>`    | chooses what to ask and examine, with only so many looks, saying what they think as soon as they have an idea |
| `# commit: <id>`    | says it once more, marks each one they can't miss (unlikely enough, or possibly), and says what matters most  |
| `# trail: <id>`     | sees their own way, with where their mind changed: no count and no score                                      |
| `# reasoning: <id>` | sees everything there was to find, asked or not: one good way to ask, how it adds up, what settled each one   |

`# stand`, `# gather` and `# commit` each need a choice after them (or a divert to a menu of choices). Nothing is
marked: the evidence says what each answer is worth, and the story says what it was.

- **What an answer is worth** is in [content/findings.yaml](../../content/findings.yaml), once for every case: each
  question's possible answers, and a likelihood ratio for each diagnosis it moves, with its paper (`ref:`) and its
  place in it (`where:`). Never estimate one. With no figure, leave the diagnosis out, and the learner is told.
- **What's true of each patient** is under `differentials:` in case.yaml. It's fixed when they're drawn and never
  depends on what's asked. Every patient answers every question, so what can be asked gives nothing away.
- **What settled each one they can't miss** (`settled:`) is a sentence or two for every patient: everything that made it
  unlikely enough, taken together, or what gave it away. It's what they'd write in the notes, not the quickest route.
  It's an opinion, so the clinical lead checks it.
- **One good way to spend the questions** (`model:`) for every patient: what she had and the questions that back it up,
  then the dangerous one most worth excluding and the questions that make it unlikely. Also the clinical lead's to check.
- **What matters most.** At `# commit` they pick one to three of all they know: answers, observations and tests. They
  can't go on without, because the right plan can rest on nothing. List each test under `tests:` with a name that never
  gives its result, and the same id on its choice (`# test: film`). What counts for a patient is `model:`, plus `also:`
  for observations and tests. Have the senior respond: `VAR <id>_counts` is how many of theirs count, `VAR <id>_best`
  names the first, and `VAR <id>_against` names one that points away from what they think it is.
- **Say how common each cause really is**, near the end. A replayable case is full of rare things, so learners need the
  real numbers, with their source.
- **Don't reward the quickest guess.** Someone may know from the first ECG. What are the questions for, then? To exclude
  the thing that looks the same. So before anything risky, have someone ask "what makes a tear unlikely?". Whoever asked
  can answer; whoever didn't goes back and finds out. Ask it because of the plan, never because of the patient.
- **A senior mostly hears the story at the desk**, and leaves it for someone frightening. How the learner tells it matters.
- **Patients are versions**: list them under `versions:` with `random: true`, and give each its answers. The story
  reads `{version}`. `?version=<id>` plays one on purpose, for a class or a check.
- **Give nothing away before they commit**: the same story, lists and choices for every patient. Let safe and dangerous
  patients share an ECG, or people learn the trace. Marks on an ECG or image wait for the end of the story.
- **Start with what everyone gets**, as triage does: her observations and a first ECG, then how she looks. List those questions under `given:`,
  so they can't be asked but still count at the end.
- **Say what a normal test can't rule out.** Have one patient whose tests are all normal and who still can't go home.
- **The basics are done**: pain relief, and oxygen if it's low. A learner notices when nobody has.
- **Mix in people who can safely go home**, and one nobody can explain. If everyone is seriously ill, "home" is always
  wrong. How the patient looks has to agree: nobody goes home looking ill, whatever the tests say.
- **`# commit` twice is fine**: once before a plan, and again after another look. It opens on what they marked before.
- **Stop at the safe next step.** Treatment belongs in that topic's own cases.
- **Don't ask what they think before there's something to go on.** If every patient opens the same way, it's a coin toss.
- **Other tests have to be asked for**, and only so many. Put `# test: <id>` on each choice that asks for one, so
  `# trail` lists it.
- **Someone always steps in** before a dangerous treatment reaches the patient: a nurse, a pharmacist, a phone call.
  A near miss, with why, teaches more than a death. Nobody dies.
- The story can respond: `VAR <id>_<question>` is 1 if they asked it, `VAR <id>_top` is what they think it is,
  `VAR <id>_certain` is 1 if they ticked it, `VAR <id>_open` is how many they left possible, and
  `VAR <id>_open_<condition>` is 1 for each of those, with `_` for `-` in each name. Tell them anything the next decision needs that they didn't find.
- Play it with `pnpm play <number> 1 'gather:2,17,~11' 1`: numbers from the lists it prints (`~11`: now they think it's
  diagnosis 11; `~11c`: and are certain). To commit: `stand:11c,3+5` (3 and 5 still possible; or `all`, or `none`),
  then `weigh:1,4` (what matters most).
- **Never make them press the same thing twice.** A sheet opens on what they last said, "Not sure what it is" is an answer
  from the start (`unsure:`), and each one they can't miss is possible until they say it's unlikely enough. People replay
  these, and what's fair once is a chore the fifth time.

## Diagrams

Six kinds, each with one job, so learners come to recognise them (`pnpm visuals <kind>` lists the ones that exist):

| Kind    | Shows                                                    | Example                            |
| ------- | -------------------------------------------------------- | ---------------------------------- |
| pathway | a chain of steps, and where a drug acts on it            | `blood-and-clotting/coag-cascade`  |
| loop    | a feedback loop that steadies itself, or runs away       | `heart-and-circulation/baroreflex` |
| tank    | a level set by what goes in and what clears              | `principles/renal-clearance`       |
| curve   | one thing against another; doses building up over time   | `demo/caffeine`                    |
| counts  | 100 people: how many are harmed, with and without        | `demo/machines`                    |
| balance | weights on a beam: what tips it, e.g. clot against bleed | `demo/extraction`                  |

Look before you make one: reuse an existing diagram at a new step rather than drawing a near copy. The rules for
each kind are in `scripts/lib/schemas.ts` (search for `kind: z.literal`), with a comment on every field.

### A pathway, step by step

The worked example is [content/visuals/demo/descale.yaml](../../content/visuals/demo/descale.yaml). Clinical models
that use the same parts: `blood-and-clotting/reversing-warfarin` (side nodes feeding past a block) and
`blood-and-clotting/anticoagulant-names` (one at a time, and a brake).

**1. The chain.** Nodes are id → words; arrows run `from -> to`, top to bottom, and set the rows.

```yaml
nodes: { water: Tap water, heater: Heater, hot: Hot water, pump: Pump, coffee: Coffee }
edges: [water -> heater, heater -> hot, hot -> pump, pump -> coffee]
```

**2. Steps, in story order.** A case shows one with `# visual: descale scaled`. `show:` adds nodes and they stay
for every later step. **The first step must say `show:`**, or every node appears at once, including the ones
meant for later.

**3. A block.** `block: { Limescale: heater -> hot }` puts a bar on that arrow, named, and everything the chain can no
longer reach fades. The learner can turn it off and on.

**4. Comparisons and toggles.** `compare:` adds another drug, off to start, labelled "Compare …"; `toggle:` is the
same with a plain label, in the order written (write them down the chain). By default they add up (warfarin beside
apixaban). `toggles: one` makes them a choice of one at a time ("where does _this_ one work"); then at most one
goes under `block:`, as the one shown first.

**5. A side node.** `side: [kettle]` puts a node beside the one its single arrow points at, with the arrow coming
across. A side node's `->` arrow feeds the chain like any other, so `kettle -> hot` lights everything after Hot
water again, past the block above it (as IV vitamin K does past warfarin). Side nodes widen every step of the
diagram, which shrinks it on a phone: keep their words short, and make a separate diagram if only one step needs
the side node (as `anticoagulant-names` is kept apart from `coag-cascade`).

**6. A brake.** `timer -| heater: switches off` is an arrow that holds its target back, drawn with a flat head. At
rest it is faint and changes nothing, like the body's own brakes. A drug that names a brake under `block:`,
`compare:` or `toggle:` **boosts** it instead of blocking: the brake turns solid, "+ drug" sits beside it, and
everything after its target fades. That's how heparin works through antithrombin, not as a second -xaban.

Arrow labels go after a colon; quote the whole arrow in YAML when it has one: `- "kettle -> hot: tops up"`.
Then play it: `pnpm dev --drafts`, and the visual gallery shows every step of every diagram.
