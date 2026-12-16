# Casebook: branching clinical scenarios, Claude Code brief

Dec 16, 2026 · Adrian Robinson · @transilluminate

## Purpose and how to use this brief

Build a polished proof of concept of **Casebook**: a static, embeddable engine for low-stakes branching clinical scenarios, with anticoagulation for non-medical prescribing (V300) as the first pathway. "Casebook" is a working name.

The product serves a mixed cohort of prescribing students (nurses, paramedics, physiotherapists and other allied health professionals) whose pathophysiology knowledge and experience vary widely. It must be reusable by other modules without forking.

**Who reads this brief**

- Claude Code, as the kickoff brief for the build.
- Adrian (clinical content, pedagogy) and a co-maintaining colleague (engine, git workflow).

**How to use it**

1. Export this doc as Markdown to `docs/BRIEF.md` in an empty repo.
2. First prompt: *"Read docs/BRIEF.md. Propose the repo skeleton and the milestone 1 plan. Do not write feature code yet."*
3. After the proof of concept, the code's conventions, examples and checks are the documentation. This brief is a historical kickoff record, not a living spec.

**Non-goals**

- No accounts, backend, database, analytics or tracking.
- No grade passback or LTI integration with Canvas.
- No AI at runtime: content is authored with AI help, reviewed by a clinician, and shipped as static files.
- No personal data, cookies or third-party requests. That keeps data protection simple and means no consent banner.

## Learning theory: what each feature is for

Every mechanic maps to an established theory. That is the defence when colleagues ask whether it is "just a game", and the test for any new feature: if it maps to nothing, cut it.

| Theory | Core idea | Casebook feature that targets it |
| --- | --- | --- |
| Cognitive load theory (Sweller) | Working memory is small; manage intrinsic load, remove extraneous load | Progressive disclosure, optional "Why?" asides, side rail keeps obs and labs out of the narrative |
| Expertise reversal effect (Kalyuga et al., 2003) | Guidance that helps novices hinders experts | Tiered entry by self-rated confidence; asides are opt-in, never forced |
| Scaffolding and the zone of proximal development (Vygotsky; Wood, Bruner and Ross) | Support pitched just beyond current ability, then faded | Foundation, Core and Advanced tiers; hints fade at higher tiers |
| Andragogy (Knowles) | Adults learn best when it is relevant, problem-centred and self-directed | Profession picker tailors setting; learners choose their route and depth |
| Experiential learning (Kolb) | Experience, reflection, conceptualisation, experimentation | Play a case, see consequences, read the rationale, rewind and try another branch |
| Situated and authentic learning (Lave and Wenger; Herrington) | Knowledge sticks when learned in realistic context | Real-feeling patients, drug charts, labs, time pressure (optional) |
| Productive failure (Kapur) and desirable difficulties (Bjork) | Struggle and error, then instruction, deepen learning | Low-stakes wrong turns with delayed consequences; feedback after the outcome, not before |
| Retrieval practice (testing effect) | Recalling strengthens memory more than rereading | Decision points require recall before any explanation appears |
| Illness scripts and clinical reasoning (Schmidt; dual-process theory) | Experts reason through pattern plus deliberate checking | Cases built around one recognisable script, with a deliberate "check yourself" step (calculations, interactions) |
| Dual coding and multimedia principles (Paivio; Mayer) | Words plus visuals beat either alone | Coagulation cascade sandbox, lab trend charts, branch map |
| Self-determination theory (Deci and Ryan) | Autonomy, competence and relatedness drive intrinsic motivation | Gamification rewards exploration and reasoning, never rank; no leaderboards |
| Miller's pyramid | Knows, knows how, shows how, does | Lectures cover "knows"; Casebook targets "knows how" and "shows how" before practice |
| Constructive alignment (Biggs) | Activities and assessment align with outcomes | Each case lists the module learning outcomes and RPS prescribing competencies it serves |

The one-line pitch for a sceptical department: *safe, repeatable, consequence-driven practice at the right level for each learner, which a lecture alone cannot give a mixed cohort.*

## Architecture: one shared core, many pathways, nothing leaks

One shared core, one content library and per-course pathway manifests feed a single build step. That build step is the gate: only published content listed in a pathway is ever deployed.

*Diagram: Only published content reaches a pathway site (Casebook architecture · 3 sources, 1 gate, 2 outputs)*

Every course gets the same engine version; courses differ only in which published cases their manifest lists. Content is always live: a fix deploys to every embed at once, and only the URL schema is versioned.

**Three layers of gating**

1. **Editorial (repo).** `status` in `case.yaml` moves through `draft`, `review` and `published`. The build includes only `published` cases. `pnpm dev --drafts` shows everything locally, watermarked DRAFT. The repo is public, so drafts are readable in source; the build, not privacy, is the gate.
2. **Curricular (pathway).** A case appears only in pathways that list it. A case is reused by listing it in another pathway, never by copying it, so a fix lands everywhere.
3. **Learner (in the browser).** Within a pathway, tiers unlock in order. Without accounts, finishing a tier reveals a short unlock word, saved in the browser where storage works; tutors can also give words out in class. This paces learning; it is not security.

**Embedding**

- Each pathway is a folder on the site, for example `/v1/nmp-v300/anticoagulation/`.
- Canvas pages embed it with an iframe. URL parameters choose the starting case, tier and role, for example `?case=af-renal-doac&tier=core&role=paramedic`.
- Canvas does not resize iframes, so the player fits a fixed height, scrolls internally, and has an "open full screen" link.
- Hosting must not send headers that block framing. GitHub Pages does not.

## Repo conventions: the code is the documentation

A new contributor, human or model, should learn how to add a case by copying an example and running one check. They should not need to read a manual.

**Stack**

- Vite, TypeScript (strict), Preact. Preact is small, and any model or developer already knows React-style components.
- inkjs, with Ink compiled at build time. No compiler ships to the browser.
- zod schemas for all YAML. Vitest for units. Playwright plus axe-core for end-to-end and accessibility checks.
- pnpm. Self-hosted fonts. No CDN calls at runtime.

**Layout**

```
casebook/
  CLAUDE.md              # 30 lines max: commands + pointers to examples
  engine/                # shared core: player, tag handlers, layout
    src/tags.ts          # THE tag registry: single source of truth
  widgets/               # one folder per widget: index.tsx, schema.ts, example.yaml, test
  design/                # tokens.css, fonts, the only place colours live
  content/
    _examples/           # canonical case, aside, pearl, pathway: copy these
    cases/<topic>/<case-id>/
      case.ink           # the story
      case.yaml          # metadata: status, tier, outcomes, refs, reviewer
      assets/
    asides/<id>.md       # "Why?" explainers, reusable across cases
    pearls/<id>.yaml     # collectible clinical pearls
    refs.yaml            # every reference, once, with URL + last-checked date
  pathways/<course>/<topic>.yaml   # which cases, which tiers, in which order
  scripts/               # new-case generator, validator, build
  docs/BRIEF.md          # this brief, frozen
```

**Rules that replace documentation**

- **One canonical example per thing.** `content/_examples/` holds a minimal working case, aside, pearl and pathway. Anything new starts as a copy, via `pnpm new:case <topic>/<id>`.
- **The validator is the spec.** `pnpm check` compiles every Ink file and fails on: unknown tags, dead diverts, unreferenced knots, missing refs, schema errors, a pathway listing a non-published case, or a review date that has lapsed. Error messages say how to fix the problem and point at the example.
- **Types are the tag manual.** `engine/src/tags.ts` declares every tag, its argument shape and a one-line description. The validator, the player and an auto-generated `pnpm tags` listing all read from it.
- **Tests are worked examples.** Each widget has a test that renders its `example.yaml`.
- **CLAUDE.md stays short.** Commands, the folder map above, and "copy the example". If it grows past 30 lines, a convention is missing from the code.

**Separation of concerns**

- `CODEOWNERS`: `content/` and `pathways/` belong to the clinical lead; `engine/`, `widgets/`, `design/` and `scripts/` to the technical lead. Each reviews the other's PRs only for their own area.
- Branch protection on `main`. Every PR runs `pnpm check`, unit tests and axe.
- The PR template has a clinical-review tick box that is required whenever `content/` changes.
- Conventional commits (`content:`, `engine:`, `widget:`), so release notes write themselves.

**Hosting**

- **One public GitHub repo** on the free plan. GitHub Actions builds and deploys to GitHub Pages on every merge to `main`.
- **The build is the gate, not privacy.** Draft and in-review content is readable in the public source but never deployed. Every draft file opens with a comment saying it is unreviewed and not for clinical use.
- **Optional private drafting.** If a draft must not be seen at all, author it on the private Forgejo instance and push to GitHub only when it is ready for review.
- **Versioned URLs, live content.** The URL contract is `/v1/<course>/<topic>/?case=<id>&tier=<tier>&role=<role>`. `v1` versions the URL schema, not the content: a fix merged to `main` reaches every embed on the next deploy.
- **Permanent ids.** Case, pathway, tier and role ids never change. A rename goes through an alias map that the validator enforces, so old links keep working.
- **Breaking changes.** A breaking URL change ships as `/v2/`, and `/v1/` keeps working through redirects.
- **Changelog.** A public changelog page, generated from `content:` commits, tells tutors what changed and when.
- **Big rewrites.** Consider shipping a substantial rewrite as a new case id, so a cohort partway through a case is not surprised.

## Ink authoring and tag vocabulary

Ink carries the story and the state; tags tell the player what to render beside it. Authors never write HTML, and the validator rejects any tag not declared in `tags.ts`.

**Story conventions**

- Knots are named for stages: `=== history ===`, `=== assess_stroke_risk ===`, `=== counsel ===`, `=== outcome_bleed ===`.
- Shared state lives in declared variables: `VAR clot_risk`, `VAR bleed_risk`, `VAR rapport`, `VAR found_nsaid`. Outcomes read these variables, so consequences arrive later, not at the moment of choice.
- The player sets `tier` and `role` from the URL. Ink can branch on them with conditions such as `{tier == "advanced": …}` or `{role == "paramedic": …}`.
- Every case has at least one route where the right answer is "outside my scope, refer", and that route is never punished.
- Feedback lines start with the clinical reason, not a verdict. Write "CrCl by Cockcroft–Gault is 34 mL/min, so…", never "Wrong!".

**Starter tag set** (extend only via `tags.ts`)

| Tag | Example | Renders |
| --- | --- | --- |
| `speaker` | `# speaker: patient` | Attributed dialogue styling |
| `obs` | `# obs: HR 118 irregular; BP 146/88` | Updates the side-rail observations |
| `labs` | `# labs: creatinine 142; weight 58` | Lab panel, with trend if repeated |
| `chart` | `# chart: drug-chart-01` | Drug chart or medicines reconciliation view from YAML |
| `widget` | `# widget: crcl` | Inline interactive widget; its result is written back to an Ink variable |
| `why` | `# why: virchow` | "Why?" button that opens an aside from `content/asides/` |
| `pearl` | `# pearl: cg-actual-weight` | Awards a collectible pearl card |
| `scope` | `# scope: refer` | Marks a choice as a scope-of-practice decision |
| `timeskip` | `# timeskip: 3 months` | Interstitial transition: "Three months later…" |
| `outcome` | `# outcome: harm` | Ending type: `good`, `partial`, `harm` or `referred` |
| `ref` | `# ref: nice-ng196` | Citation chip resolved from `refs.yaml` |
| `tier` | `# tier: advanced` | Content block shown only at or above that tier |

**case.yaml (illustrative)**

```yaml
id: af-renal-doac
title: New AF, borderline kidneys
tier: core
status: draft            # draft | review | published
reviewer: null
reviewed_on: null
review_interval_months: 12
outcomes: [V300-LO3, V300-LO5]
competencies: [RPS-1, RPS-2, RPS-4]
refs: [nice-ng196, bnf-doacs, smpc-apixaban]
est_minutes: 15
```

## Widgets and gamification

Gamify exploration, curiosity and reasoning, and never rank people on correctness. Points for "right answers" raise the stakes and undermine intrinsic motivation, which defeats the purpose.

**Widgets** (each is generic, configured by YAML, reusable beyond anticoagulation)

| Widget | What the learner does | Reuse beyond this module |
| --- | --- | --- |
| Calculator | Enters values into a formula (Cockcroft–Gault first); shows working; flags common traps such as eGFR versus CrCl or the wrong weight | Any dose or renal calculation; numeracy practice |
| Score builder | Ticks criteria to build a score (CHA₂DS₂-VASc, ORBIT); sees the points add up | Wells, NEWS2, CURB-65, frailty scores |
| Mechanism sandbox | Toggles a drug on a pathway diagram; sees where it acts and which test changes (PT/INR, APTT, anti-Xa) | Any pathway: RAAS, insulin, pain |
| Drug chart viewer | Reviews a chart or medicines list and flags problems | Polypharmacy, medicines reconciliation |
| History taker | Asks questions from a limited budget; hidden facts surface only when asked | Every case with a history component |
| Lab panel | Reads results with trends and reference ranges | Every case |

**Mechanics**

| Mechanic | How it works | Why it is there |
| --- | --- | --- |
| Rewind | Step back to any decision and choose differently | Kolb: experimentation without cost |
| Branch map | Fog-of-war map of the case revealed as paths are explored; "4 of 9 paths found" | Rewards curiosity; shows that clinical choices branch |
| Delayed consequences | Outcomes depend on accumulated variables, revealed after a time skip | Productive failure; mirrors real prescribing |
| Pearl deck | Collectible cards of key clinical facts, saved in the browser if storage works | Retrieval cue; low-pressure collection goal |
| Unlock words | Finishing a tier shows a short word that unlocks the next tier; tutors can hand words out in class | Pacing without accounts |
| Endings gallery | Good, partial, harm and referred endings to discover, with "referred" celebrated where right | Normalises referral as competent practice |
| On-shift mode | Optional countdown at Advanced tier, off by default and adjustable | Situated pressure; WCAG timing compliance |
| Lecture mode | Projector layout, large type, choices labelled A to D for a show-of-hands vote, "reveal" key | Turns the live session into a group case |
| Reflection export | End-of-case summary of choices, outcomes and pearls as printable or Markdown, for portfolios | Links play to assessed reflection |

No leaderboards, streaks or default timers, and sound is off by default. Delight comes from craft and wit, not from rewards: see Tone, humour and delight.

## Tone, humour and delight

The aim is a case people finish and immediately want another of, and that gets a laugh in the staff room. The rule is **the world is funny, the medicine is serious.** Jokes live in characters, settings and flavour text. Clinical reasoning, harm and the patient's dignity are never the punchline.

This is defensible: instructional humour processing theory (Wanzer, Frymier and Irwin, 2010) finds that humour related to the content supports attention and recall, while unrelated or disparaging humour hurts. So every joke should point at a teaching point.

**Where the humour goes** (examples set the tone; the clinical lead rewrites them)

| Where | Example |
| --- | --- |
| Patients with personality | A man who keeps every tablet he has ever owned in a biscuit tin. Asking to see the tin is the only way to find the ibuprofen. |
| Pearl cards with flavour text | Warfarin: "Vintage. Temperamental. Has strong feelings about kale." |
| History taker | Asking about the dog costs a question but gains rapport, and it turns out the fall was the dog's fault. |
| Time skips and loading lines | "Three months later. The coffee machine is still broken." |
| Plausible-but-daft options | "Google it in front of the patient" earns a dry, specific comeback, not a telling-off. |
| Endings gallery | Named endings to collect, such as "The Tactical Referral". Harm endings are titled plainly and handled seriously. |
| Tongue-in-cheek achievements | "Read an SmPC to the end." "Asked about the over-the-counter stuff." "Found every branch." No scores attached. |
| Role-flavoured detail | Settings each profession recognises: the paramedic's kitchen-table consultation, the practice nurse's ten-minute slot. Affectionate, never mocking. |

**Delight beyond jokes**

- **Satisfying micro-interactions.** Stamping a drug chart, striking through a stopped drug, flipping a pearl card. Fast, subtle and aware of reduced-motion settings.
- **Callbacks.** Recurring patients across cases and modules who remember what you did: "You're the one who stopped my ibuprofen."
- **"One more case" pull.** Cases take 10 to 15 minutes and end with the next patient's one-line referral and a "Next patient" button.
- **Secrets.** One hidden branch per case for the curious.
- **Compulsive in the good sense.** Curiosity and story, never streak anxiety or other dark patterns.

**Guardrails**

- Aim humour at systems (IT, rotas, the bleep, the coffee machine). Never at patients, conditions, professions, bodies, age or culture.
- No humour in harm endings, safeguarding, end-of-life care or breaking bad news.
- **Straight mode.** A setting hides flavour text tagged `# quip` (add it to `tags.ts`), for learners who find it distracting and screen-reader users who want brevity.
- Every case gets a humour and sensitivity read before it is marked `published`.

## Design direction: no AI-slop tells

It should feel like a well-made clinical handbook that happens to be interactive, not a SaaS landing page. Quiet, typographic and confident, with colour reserved for meaning.

**Do**

- **Type does the work.** Atkinson Hyperlegible Next for interface and body text, a sturdy serif (such as Source Serif 4) for the case narrative, and a monospace face for observations, labs and calculations. All fonts self-hosted.
- **Paper and ink.** Warm off-white background, near-black text, one restrained accent. Clinical colours (amber, red) appear only when they mean something. A proper dark theme from tokens, not an inversion.
- **Layout.** Narrative column about 65 characters wide. A side rail for the patient (obs, labs, meds) that collapses into a drawer on small screens. Works in a Canvas iframe of 700 to 900 px wide.
- **Clinical artefacts look like artefacts.** Drug charts, obs and lab panels borrow the visual logic of real documents (ruled tables, tabular numbers) without copying any NHS or trust form or branding.
- **Copy.** Plain British English, second person, short sentences. Feedback is specific and clinical. Patients speak like people, and the world is allowed to be funny (see Tone, humour and delight).
- **Motion.** Small, functional transitions only; everything respects `prefers-reduced-motion`.

**Do not**

- Purple or blue gradients, gradient text, glassmorphism, floating blobs, glowing borders.
- Emoji as icons, sparkle icons, or "✨" anywhere. Use one icon set (Lucide or Phosphor), sparingly.
- Inter or the system default as the whole identity; everything centred; oversized rounded cards with soft drop shadows.
- Hero sections, marketing copy, "Let's dive in", "Great job!", "Unlock your potential", exclamation marks in feedback.
- Confetti per answer, cartoon mascots, stock 3D illustrations, generic doctor clip art.
- NHS blue, the NHS logo or anything that imitates NHS or university identity.

**Check before each milestone closes**: Playwright captures screenshots at 375, 768 and 1280 px, light and dark. Claude Code reviews them against this list and fixes anything that trips it before reporting the milestone done.

## Accessibility

The target is WCAG 2.2 AA from the first commit, because UK public sector accessibility regulations apply to university VLE content and retrofitting costs more than building it in.

- **Keyboard first.** Every action is reachable by keyboard with a visible focus ring. Choices are a list of buttons with 1 to 9 shortcuts. Rewind and the map have shortcuts too.
- **Screen readers.** New narrative arrives in a polite live region. Headings give structure; focus moves to the new passage after a choice. Test with NVDA and VoiceOver at each milestone.
- **Never colour alone.** Outcomes, risk and status always have a word or icon as well as colour. Contrast is at least 4.5:1 for text and 3:1 for interface parts, in both themes.
- **Reflow and zoom.** Usable at 320 px wide and 200% zoom, inside the Canvas iframe as well as full screen.
- **Reader settings.** Text size, line spacing and a reduced-motion switch, remembered in the browser where storage works.
- **Text alternatives.** Every visual widget has an equivalent text or table view; the mechanism sandbox has a "show as table" toggle. Any audio or video has captions and a transcript.
- **Timing.** No time limits by default. On-shift mode can be paused, extended or switched off (WCAG 2.2.1).
- **Language.** `lang="en-GB"`; drug names and abbreviations get an expansion on first use.
- **Automated checks.** axe-core runs on every case in CI; a failure blocks merge.
- **Accessibility statement.** A short statement page, linked from the footer, listing known issues.

## First consumer: anticoagulation pathway

The proof of concept ships one complete Core case, the Foundation sandbox, and one Advanced stub that proves tier gating. Claude Code drafts clinical text with `status: draft`. Adrian verifies every clinical statement against the current BNF, SmPCs, NICE NG196 and local formulary before anything is marked `published`. No dose appears in the engine or this brief; doses live only in reviewed content.

**Pathway: `pathways/nmp-v300/anticoagulation.yaml`**

| Tier | Case or activity | Focus | Widgets | In proof of concept |
| --- | --- | --- | --- | --- |
| Foundation | Clot lab | Haemostasis, Virchow's triad, where each drug class acts, which test reflects which drug | Mechanism sandbox | Full |
| Core | New AF, borderline kidneys | Stroke and bleeding risk, CrCl versus eGFR, agent and dose choice, counselling | History taker, score builder, calculator, drug chart | Full |
| Core | INR out of range | Warfarin monitoring, interactions, when to seek advice | Lab panel, drug chart | Later |
| Advanced | The bleeding patient | Recognise, stop, escalate; reversal as a refer-and-know-why decision | Lab panel | Stub only, to prove gating |
| Advanced | Around a procedure | Interruption planning and why bridging is rarely needed | Calculator | Later |

**Core case outline: New AF, borderline kidneys** (fictional patient, details to be finalised by the clinical lead)

1. **Opening.** An older adult with newly found irregular pulse at a routine review; the learner's setting adapts to their chosen role.
2. **History taker.** Limited question budget. Hidden facts include over-the-counter NSAID use, a recent fall and alcohol intake.
3. **Stroke risk.** Score builder for CHA₂DS₂-VASc. Pearl on why age and fall risk alone are not reasons to withhold anticoagulation (verify wording against NG196).
4. **Bleeding risk.** ORBIT, plus modifiable factors. Stopping the NSAID changes `bleed_risk`.
5. **Kidney function.** Calculator trap: eGFR is given, but DOAC dosing in the SmPC uses CrCl by Cockcroft–Gault with the right weight. A wrong path leads to a delayed harm ending.
6. **Decision.** Choose an agent and dose, or refer. Referral is the right ending if the learner's role or competence does not cover it.
7. **Counselling.** Pick explanations and test them with teach-back; `rapport` affects adherence later.
8. **Three months later.** Outcome depends on accumulated variables: good, partial (missed doses), harm (bleed or stroke), or referred.
9. **Debrief.** Rationale per decision with reference chips, pearls earned, branch map and reflection export.

## Governance, clinical review, IP and licensing

Clinical safety and ownership are settled before anything is public, because those are the first two questions any sceptic will ask.

**Clinical review**

- Every case moves through `draft`, `review` and `published`, recorded in `case.yaml` with reviewer and date. Only the reviewer named in `CODEOWNERS` can merge a change to `published`.
- Each case has a review interval (default 12 months). The validator warns 30 days before it lapses and fails the build after, so stale guidance cannot linger silently.
- `refs.yaml` holds every source once, with its URL and last-checked date. Cases cite by id; nothing is copied from the BNF or SmPCs, only linked.
- All patients are fictional. No real patient data, images or cases are used, even anonymised.
- Every page footer states that this is an educational simulation, not clinical guidance, and that learners should check current BNF, SmPC and local policy.

**Intellectual property** (open question for Adrian, not for Claude Code)

- Check the university's IP policy before public release. Many UK universities claim teaching materials made "in the course of employment" even when made out of hours.
- Releasing under an open licence from day one, with the university's agreement, protects both sides and keeps it reusable.

**Licences**

- Code: MIT.
- Content (cases, asides, pearls): CC BY 4.0, or CC BY-NC-SA 4.0 if commercial reuse is a concern.
- Fonts and icons: confirm their licences permit self-hosting (OFL and ISC or MIT do).

**Data protection**

- No accounts, cookies, analytics or third-party requests. Optional browser storage holds only settings, pearls and unlocks on the learner's own device.
- This is the simplest possible privacy position and should make any data protection screening quick.

## Proof of concept: milestones and acceptance criteria

Five milestones, each ending with a working deploy and a short report from Claude Code. Stop after each one for review; do not start the next milestone unprompted.

1. **Skeleton.** Repo layout, tooling, `CLAUDE.md`, the example case, the validator and the generator. CI deploys a hello-world case to GitHub Pages, and it loads inside a test Canvas page.
2. **Player.** Ink story, choices, side rail, the tag registry and handlers, asides, rewind, branch map, URL parameters for tier and role, keyboard and screen-reader support.
3. **Widgets.** Calculator, score builder, mechanism sandbox, history taker, drug chart, lab panel, each with an example and a test.
4. **Content.** The anticoagulation pathway: Clot lab, the full Core case, and the Advanced stub behind an unlock word. All marked `draft` for clinical review.
5. **Polish.** Design pass against the design rules, a humour and sensitivity pass on every case, a full accessibility audit, lecture mode, reflection export, pearl deck, and screenshots at three widths in both themes.

**Acceptance criteria**

- [ ] `pnpm check` passes, and fails with a clear, fix-it message when an unknown tag, dead divert or unpublished case in a pathway is introduced.
- [ ] A new case can be added by running `pnpm new:case`, editing the copied files and running `pnpm check`, without opening any engine code.
- [ ] A draft case never appears in the deployed site.
- [ ] Embedding a pathway URL in a Canvas page works, including at 320 px wide and 200% zoom.
- [ ] The whole Core case is playable by keyboard alone and by screen reader.
- [ ] axe-core reports no violations on any page.
- [ ] No network requests leave the site's own origin.
- [ ] Screenshots pass the design "do not" list.
- [ ] Lighthouse performance and accessibility are 95 or above on a mid-range mobile profile.
- [ ] `CLAUDE.md` is 30 lines or fewer, and a fresh Claude Code session can add a trivial case using only the repo.
