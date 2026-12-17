---
name: new-topic
description: Build a new Casebook topic (a set of branching clinical cases on a subject, e.g. anticoagulation) from scratch, through to sourced, playtested drafts for clinical review, then peer review by link. Use when someone says "I need a topic on X", "build cases on X", or wants to plan, storyboard, source or playtest cases for a new subject.
---

Follow `docs/new-topic/README.md` stage by stage, using the templates in `docs/new-topic/templates/`.

- **Start at stage 1 and ask the "where it fits" questions every time**, even if an earlier topic or your memory has answers. Course plans change. Stop at every ✋ and wait for the clinical lead.
- Don't assume the operating system, a local PDF library or any particular PDF tool. Install what's missing, and check extraction quality as stage 0 describes.
- Keep anything internal to a course or institution out of the repo. It's public.
- Run AI playtests in fresh sub-agents (Agent tool) that are given only the filled-in playtest brief.
- Clinical questions go to the clinical lead one at a time, each with its context and a free-text answer (stage 7, or stage 3 when the answer shapes the case). Only ask what no source settles.
- Work in a git worktree per branch when the checkout is shared. Merge only after the clinical lead ticks the PR's review box.
- Problems with the tools go in `docs/FRICTION.md`, not in workarounds in engine code.
