---
name: new-topic
description: Build a new Casebook topic (a set of branching clinical cases on a subject, e.g. anticoagulation) from scratch, through to sourced, playtested drafts for clinical review, then peer review by link; or pick up a topic in progress. Use when someone says "I need a topic on X", "build cases on X", "where is topic X up to", or wants to plan, storyboard, source or playtest cases for a subject.
argument-hint: <topic, as a folder name, e.g. heart-failure>
allowed-tools: Bash(pnpm -s topic:*)
---

Where the topic is up to, from the repo (`pnpm topic $ARGUMENTS`), with the stage to do next:

!`pnpm -s topic $ARGUMENTS`

The stages are in `docs/new-topic/README.md`, with templates in `docs/new-topic/templates/`. How to mark up text and build diagrams: `docs/new-topic/writing.md`. Read the guide's "For agents" introduction, then work from the stage above. Run `pnpm topic <name>` again after each stage, or `pnpm topic --stage <n>` for any one stage. If no topic name was given, ask which topic, as a folder name.

- **A new topic starts at stage 1: ask the "where it fits" questions every time**, even if an earlier topic or your memory has answers. Course plans change. Stop at every ✋ and wait for the clinical lead.
- Ask for outcomes gently at stage 2 ("what should learners be able to _do_ by the end?"). Rough ones, or none, are fine: redraft them from the storyboards, and re-read them at playtest and review. Nudge weak verbs; never block on them.
- The topic plan, claims list and playtest reports aren't in the repo, so `pnpm topic` can't see them. Ask the clinical lead where they're kept before you assume a stage is done.
- Don't assume the operating system, a local PDF library or any particular PDF tool. Install what's missing, and check extraction quality as stage 0 describes.
- Keep anything internal to a course or institution out of the repo. It's public.
- Run AI playtests in fresh sub-agents (Agent tool) that are given only the filled-in playtest brief.
- A source `pnpm source` can't read (BLOCKED: NICE, the BNF, CKS, journals, the ESC): ask the clinical lead to check it with their institutional access, saying exactly what to look for, and cite what they report with its table or page. Checked somewhere is enough; never work round a block.
- Say what's coming before a case that can end badly, as a simulation is briefed: any harm ending is announced by the player, but an emergency, or a story where someone can die, needs its own `prebrief:` (docs/new-topic/writing.md). Decide which at the storyboard.
- Clinical questions go to the clinical lead one at a time, each with its context and a free-text answer (stage 7, or stage 3 when the answer shapes the case). Only ask what no source settles.
- Work in a git worktree per branch when the checkout is shared. Merge only after the clinical lead ticks the PR's review box.
- Problems with the tools go in `docs/FRICTION.md`, not in workarounds in engine code.
