# Tooling friction

Content sessions append here; the engine session reads it and fixes things in code (a schema, a check, a clearer
error), then moves the entry to "Fixed" with the commit.

One line each, newest at the bottom: `- YYYY-MM-DD <what you were doing>: <what got in the way> (<file or command>)`

## Open

- 2026-12-17 AI playtests of anticoagulation (pnpm play): the aside's draft header `<!-- UNREVIEWED DRAFT ... -->` (content/asides/virchow.md) prints as raw text in play; does the widget show it too? Where should an aside's UNREVIEWED header go? (engine aside renderer, content/_examples/aside.md)
- 2026-12-17 AI playtests (pnpm play): "A report is waiting for your guess" still accepts a plain choice, so the learner never sees the predicted INR (clot-lab 1 2). Does the widget allow skipping too? (pnpm play, # report predict)
- 2026-12-17 AI playtests (# compare): compares drugs, not actions. Skipping the INR check still shows "Warfarin (same)", and aspirin the learner never found shows "You: not started" (they couldn't act on it). The "N of M" count changes between routes. (# compare)
- 2026-12-17 AI playtests (pick lists): "You included all 2 essentials" should read "both"; ticking a harmful option has no route into Ink, so the story can't respond to it. Could the case read pick results? (# pick)
- 2026-12-17 AI playtests (pnpm play): --help exits 1, doesn't explain moves or --last, and lists coffee-machine, decaf and example-case alongside real cases; a pick: or guess: move doesn't advance the step number; reference chips print no URL, so testers can't tell where a link lands. (scripts play)
- 2026-12-17 AI playtests (pearls): the flavour line runs on from the fact on the same line, so a dyslexic reader can't see where the fact ends. (pearl renderer)
## Fixed

- 2026-12-17 Writing something-for-the-pain: a medicine the patient was already taking but that isn't on her GP record (shop aspirin, found by asking) can only be added with `# start`, which marks it New, as if the learner started it. Want a way to reveal an existing medicine (e.g. `# found: Aspirin, 75 mg once a day`, shown as "Not on record"). (engine/src/tags.ts) **Fixed:** `# found: <drug>, <dose>` (pnpm tags), shown as "Not on record"; the debrief counts it as already taken.
