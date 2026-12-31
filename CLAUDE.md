# Casebook

Static, embeddable branching clinical cases (Ink + Preact). Kickoff record: docs/BRIEF.md (frozen, not a spec).

## Commands

- Topics: `pnpm topic [name]` says where one is up to and its next stage of docs/new-topic/README.md (skill: /new-topic) · new case: `pnpm new:case <topic>/<words> [--primer|--practice]` copies the example and picks its number · new medicine: `pnpm new:medicine <name>` (`pnpm vtm <name>`: its dm+d code)
- `pnpm check`: the validator; its errors say how to fix things
- `pnpm dev` (as deployed) · `pnpm dev --drafts` (everything, watermarked; all cases at /casebook/v1/drafts/all-cases/) · `pnpm ecg` (the ECG picker; `--find`/`--png` without a browser; then `pnpm media ecg ptb-xl:<n> --id <id>`) · `pnpm review <PR#|branch>` (a PR's drafts, served from a temp folder)
- **`pnpm verify`: every gate, as CI runs them.** Run it before you push. Its parts: `pnpm lint` (`pnpm format` fixes layout) · `pnpm typecheck` · `pnpm check` · `pnpm test` (unit) · `pnpm test:e2e` (build + Playwright + axe) · and, on their own, `pnpm screenshots`
- `pnpm play <number|words> [moves]`: the case as text, replayed from moves (3, rx:a/b/c, pick:1,3, quiz:2,1, guess:2, calc:30, spot:0.2,0.4); for playtesting; `--routes`: the moves to each ending · `pnpm shot <case> [moves]`: the same, as PNGs (desktop, phone)
- `pnpm tags`: every Ink tag the player understands · `pnpm visuals [words]`: every visual; look before making one · `pnpm names`: every patient and the cast; look before naming anyone

## Where things live

- `content/_examples/`: canonical case, aside, pearl, pathway. **Copy these; don't write from scratch.**
- `content/cases/<topic>/<number>-<words>/` (+ `reports/`; the number is the id and address, /casebook/4271/, for ever; the rest is filing), `content/asides/`, `content/pearls/`, `content/refs/<topic>.yaml`, `content/ranges.yaml`, `content/conditions.yaml`, `content/cast.yaml`, `content/visuals/<subject>/` (our own subjects, principles, demo; ids unique across all)
- `content/ids.yaml`: every id ever deployed, forever; one that goes leaves an alias
- `pathways/<course>/<topic>.yaml`: a list of cases and the outcomes each serves → served at `/casebook/v1/<course>/<topic>/`
- `engine/src/tags.ts`: THE tag registry. `scripts/lib/schemas.ts`: YAML rules. `scripts/lib/checks/`: check rules, by subject
- `scripts/lib/build-content.ts`: the gate (cases in review or published and in date deploy; drafts never)
- `casebook-core` (its own repo, pinned in `package.json`): the tokens and fonts Casebook shares with its sister projects; its `tokens.css` is the only place colours live. `design/`: the tab icon

## Rules

- A new rule goes in code (schema, check or test), not in this file. Keep this file under 30 lines.
- Clinical text you write is `status: draft` with the UNREVIEWED header (a formulary medicine has neither). Only the clinical lead publishes.
- No doses in engine code. No network requests off-site. WCAG 2.2 AA. British English.
- Conventional commits: `content:`, `engine:`, `widget:`, `design:`, `ci:`, `docs:`.
