# Writing text, quizzes and diagrams

What the player can do with words and pictures, for whoever writes a topic's cases. `pnpm tags` lists every Ink tag
and `pnpm visuals` every diagram; this page covers what they don't: how text is marked up, how a quiz is written,
and how to build a diagram step by step. `pnpm check` checks all of it and says how to fix what's wrong.

## Text

Story lines and choices (Ink), visual captions, pearls and pathway takeaways all take the same small markup:

| Write | Shows | Notes |
| --- | --- | --- |
| `**bold**` | **bold** | Works inside a word, to pick out a stem: `api**xa**ban`. |
| `*italic*` or `_italic_` | *italic* | Start a line with `_`: in Ink a line starting with `*` is a choice, and in YAML a value starting with `*` is an alias (or quote the value). |
| `- item` lines | a list | In a caption or a pearl's fact, use a YAML block (`caption: \|`, then indented lines). In Ink, write `\- item`: a bare `-` there is a gather. |
| a line break | a line break | In a YAML block. A blank line starts a new paragraph. |

Nothing else is markup: HTML, and stars with spaces (`2 * 3`), show as typed. `pnpm check` warns about a `**` left
open. Use bold sparingly, for what the learner must notice.

## Quizzes

A quiz is single-best-answer questions, all on one page. The learner answers every one, then Submit marks them in
place: a score, their answer beside the best, and why for every option, with harmful ones marked. It's for teaching
and practice, never inside a case, where one decision per moment stays:

- **A primer's check-yourself**, at its end: see [content/_examples/primer/](../../content/_examples/primer/).
- **Exam practice**, a page of its own (`kind: practice`, `pnpm new:case <topic>/<id> --practice`). It's last in
  the pathway, and the player offers it after the takeaways: see
  [content/_examples/practice/](../../content/_examples/practice/).

Write the questions under `quizzes:` in case.yaml, and show them with `# quiz: <id>` at the end of a line. Each
question has 3 to 5 options; exactly one is `best: true`, any that would do harm if acted on are `harmful: true`,
and **every option has a `why:`**, sourced like the cases. Wrong options need a source too. `bnf:` says what to look
up, e.g. `"warfarin: interactions"`, so they practise finding it; `refs:` show under the question once it's marked.
The quiz's scene needs a choice after it, which appears once they submit (`* [On to the summary] -> done`). The story
can read the score: declare `VAR <id>_score` (best answers) or `VAR <id>_harmful`. Play it with
`pnpm play <id> quiz:2,1,4` (an option number per question, in order).

## Diagrams

Six kinds, each with one job, so learners come to recognise them (`pnpm visuals <kind>` lists the ones that exist):

| Kind | Shows | Example |
| --- | --- | --- |
| pathway | a chain of steps, and where a drug acts on it | `cardiovascular/coag-cascade` |
| loop | a feedback loop that steadies itself, or runs away | `cardiovascular/baroreflex` |
| tank | a level set by what goes in and what clears | `principles/renal-clearance` |
| curve | one thing against another; doses building up over time | `demo/caffeine` |
| counts | 100 people: how many are harmed, with and without | `demo/machines` |
| balance | weights on a beam: what tips it, e.g. clot against bleed | `demo/extraction` |

Look before you make one: reuse an existing diagram at a new step rather than drawing a near copy. The rules for
each kind are in `scripts/lib/schemas.ts` (search for `kind: z.literal`), with a comment on every field.

### A pathway, step by step

The worked example is [content/visuals/demo/descale.yaml](../../content/visuals/demo/descale.yaml). Clinical models
that use the same parts: `cardiovascular/reversing-warfarin` (side nodes feeding past a block) and
`cardiovascular/anticoagulant-names` (one at a time, and a brake).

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
apixaban). `toggles: one` makes them a choice of one at a time ("where does *this* one work"); then at most one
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
