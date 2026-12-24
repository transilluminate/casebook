# Contributing

Thank you for helping. Casebook is public: anyone can read what you commit, so keep anything internal to a university or trust out of it (see below).

## Set up

Follow "Set up once" in the [README](README.md): Git, Node (the version in `.node-version`), `npm install -g pnpm`, `pnpm install`, `pnpm check`.

## Make a change

1. **Work on a branch** (`git switch -c content/warfarin-bleed`) and open a pull request. Don't push to `main`.
2. **Before you push**, run `pnpm verify`: every check that CI runs (about three minutes). While you work, run just the part you need: `pnpm check` for content, `pnpm test` for code. `pnpm format` fixes layout.
3. **Title the PR and commits** in the conventional style: `content:`, `engine:`, `widget:`, `design:`, `ci:` or `docs:`, then what changed.
4. **Content needs clinical review.** Any PR that touches `content/` or `pathways/` needs the clinical lead's tick (in the PR template) before it merges. Clinical text you write stays `status: draft`, with its UNREVIEWED header. Only the clinical lead publishes.

Building a whole topic? Follow [docs/new-topic/README.md](docs/new-topic/README.md): it covers planning, sourcing, playtesting and review.
Found a problem with the tools (a confusing error, a missing tag)? Add it to [docs/FRICTION.md](docs/FRICTION.md) rather than working round it.

## What stays out of the repo

- Module documents, learning outcome wording, staff or student names, internal links, student feedback or survey data.
- Copyrighted material you can't share: cite guidelines in `content/refs/` instead of copying them.
- Real patient details. All patients are fictional.

## Licences

By contributing you agree that your code is licensed under MIT ([LICENSE](LICENSE)) and your content under CC BY 4.0 ([content/LICENSE.md](content/LICENSE.md)).
