# Tooling friction

Content sessions append here; the engine session reads it and fixes things in code (a schema, a check, a clearer
error), then moves the entry to "Fixed" with the commit.

One line each, newest at the bottom: `- YYYY-MM-DD <what you were doing>: <what got in the way> (<file or command>)`

## Open

## Fixed

- 2026-12-17 Writing something-for-the-pain: a medicine the patient was already taking but that isn't on her GP record (shop aspirin, found by asking) can only be added with `# start`, which marks it New, as if the learner started it. Want a way to reveal an existing medicine (e.g. `# found: Aspirin, 75 mg once a day`, shown as "Not on record"). (engine/src/tags.ts) **Fixed:** `# found: <drug>, <dose>` (pnpm tags), shown as "Not on record"; the debrief counts it as already taken.
