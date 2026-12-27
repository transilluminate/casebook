# Casebook

Branching clinical scenarios for teaching: play a case, see what follows from your choices, then rewind and try another route. The first topics are for prescribing students.
Static, embeddable in Canvas, no accounts or tracking.

**Live:** https://transilluminate.org/casebook/

<img src="docs/images/case.webp" width="720" alt="A case mid-decision: a CT head with a subdural haematoma and midline shift outlined and explained, the registrar asking what the patient needs before anyone looks it up, five choices, and the case notes with his observations alongside">

From _A fall on the ward_, a draft: read the CT before its report, then decide.

> An educational simulation, not clinical guidance. All patients are fictional. Content marked `draft` has not been reviewed by a clinician.

## For humans

Why it works the way it does, and the evidence behind each choice: [PEDAGOGY.md](PEDAGOGY.md).

### Set up once

The easy way, with an AI assistant doing the typing:

1. Install [Claude Code](https://claude.com/claude-code) or [Codex](https://openai.com/codex/). Either needs an account, usually a paid plan.
2. Open it in an empty folder, such as one called `Casebook` in your Documents.
3. Say: **"Set me up with https://github.com/transilluminate/casebook please."**

It installs what is missing, asking you first, then opens every case on your computer, drafts included.

Or by hand:

1. Install [Git](https://git-scm.com/downloads) and [Node](https://nodejs.org/) (the version in `.node-version`).
2. Install pnpm: `npm install -g pnpm`.
3. Get the code and check it works:

   ```sh
   git clone https://github.com/transilluminate/casebook.git
   cd casebook
   pnpm install
   pnpm check
   ```

4. Preview everything, drafts included: `pnpm dev --drafts`, then open the address it prints.

### Build a topic

A topic is a set of cases on one subject (anticoagulation, say), played as a pathway.

1. Open Claude Code or Codex in your Casebook folder.
2. Say: **"I need a topic on anticoagulation."** In Claude Code, `/new-topic anticoagulation` does the same.
3. To carry on another day, say: **"Where is anticoagulation up to?"**

What happens next:

1. **Plan.** It asks where the topic fits in your course, then drafts outcomes, the real-world errors to target, and a storyboard per case. It stops for your approval at each ✋.
2. **Build.** It writes draft cases. Play them with `pnpm dev --drafts`; drafts are watermarked and never reach the live site.
3. **Check.** It lists every clinical claim with its source and page, and blind AI playtesters play every case. You review the claims and answer the questions no source settles.
4. **Peer review.** Set the cases and pathway to `status: review`. They then go live at `/casebook/in-review/`, by link alone, bannered "Unreviewed: not for teaching use yet", for colleagues to try.
5. **Publish.** Only the clinical lead sets `status: published`. The topic then appears on the home page.

Behind step 3 is **`pnpm topic x`**, which says where a topic is up to and what to do next. Read [CONTRIBUTING.md](CONTRIBUTING.md) before you send changes.

### Find an ECG

Real 12-lead ECGs from [PTB-XL](https://physionet.org/content/ptb-xl/) (21,799 of them, CC BY 4.0), drawn from their data.

1. Run **`pnpm ecg`**. A browser opens at the ECG picker. The first time, it downloads PTB-XL's index (about 7 MB); each ECG downloads as you look at it.
2. Filter by what an ECG shows (AF, first-degree block…), by what the machine measured (rate, PR, QRS, QTc), or type to search. Step through with the arrow keys. A chip says if one is already in Casebook, and in which cases.
3. Found one? **Copy its number**, then say to Claude Code or Codex: **"Put ECG ptb-xl:2758 in my case as ecg-af."** By hand: `pnpm media ecg ptb-xl:2758 --id ecg-af`, then fill in the title, alt and marks in the `media.yaml` it writes.
4. In a case: `# ecg: ecg-af` shows it as a rhythm strip (Core) or a 12-lead (Advanced), with marks to turn on, a loupe, and calipers when enlarged. `# monitor: ecg-af` plays lead II live on a patient monitor, its rate alarming outside 55–110. `# bedside: ECG ecg-svt; HR 170; SpO₂ 94; BP 104/62; RR 28` puts a whole monitor beside the story, with a clock: see `content/cases/showcase/4138-show-bedside/`.
5. A cardiac arrest? Real arrest rhythms are in `content/media/rhythm/`: `# bedside: ECG rhythm-vf-coarse; SpO₂ none; RR 10; CO₂ 2.4; CPR on` plays one, under compressions, with a carbon dioxide trace. See `content/cases/showcase/3096-show-arrest/`; `pnpm media` says how to bring in another. One can also be traced from a figure in an open paper (`rhythm-slow-broad`), or drawn (`pnpm media drawn`), and is credited as such; `PACING 70` adds a pacer that never captures.

The picker runs only on your computer: the live site never contacts PhysioNet.

<img src="docs/images/ecg-strip.webp" width="560" alt="A rhythm strip in a case, irregularly irregular, with its marks turned on: arrowheads at each R wave, the gaps between them labelled, and a box where no P waves are seen">

_In a case: the rhythm strip, marks on._

<img src="docs/images/ecg-measure.webp" width="720" alt="An enlarged 12-lead with first-degree heart block: two caliper measurements, 836 ms between R waves and a 312 ms PR interval, and a loupe magnifying a P wave">

_Enlarged: measure with calipers, as on paper, and look closer with the loupe._

<img src="docs/images/monitor.webp" width="480" alt="A patient monitor showing lead II at a heart rate of 170, its HIGH alarm lit">

_The same recordings, live on a monitor that alarms._

ECGs 2758, 9619 and 3476 from PTB-XL (Wagner et al.), PhysioNet, CC BY 4.0; marks added.

### Embed in Canvas

```html
<iframe
  src="https://transilluminate.org/casebook/v1/<course>/<topic>/?case=4271"
  title="Casebook"
  style="width:100%;height:640px;border:0"
  allow="fullscreen; clipboard-write"
></iframe>
```

| Parameter   | Values                                                                                                       | Default                                                                    |
| ----------- | ------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| `case`      | a case's number                                                                                              | the first case for the tier                                                |
| `tier`      | `foundation`, `core`, `advanced`                                                                             | the case's own tier                                                        |
| `version`   | an id from the case's `versions:` (a setting or patient)                                                     | the case's first version, or one at random if the case says `random: true` |
| `rewind`    | `end` (once an ending is reached), `anytime` (live group work), `off`                                        | `end`                                                                      |
| `medicines` | `list` (pick from the pad's own list), `search` (find it among all medicines, as on an e-prescribing system) | `list` at foundation, `search` from core                                   |
| `scope`     | `pathway` ("Case 2 of 7", the list of cases, and "Next case" at the end), `case` (this case alone)           | `pathway`                                                                  |

A case also plays alone at its own address, `https://transilluminate.org/casebook/4271/`, with the same parameters bar `case` and `scope`. That address holds whatever happens to the pathways it is in.

Or let the player write it: open a case, then Settings → For tutors and authors → Embed this case. The same place has a review reminder: a calendar file that reminds you to start a case's clinical review a month before it lapses (after which the case is withheld until it is re-reviewed).

### Licences

Code: MIT ([LICENSE](LICENSE)). Content: CC BY 4.0 ([content/LICENSE.md](content/LICENSE.md)).

## For agents

Read [CLAUDE.md](CLAUDE.md) first (Codex and others: [AGENTS.md](AGENTS.md) points there). It says where things live and the rules.
Asked to set someone up with this repo: they may not be technical, so explain each step plainly and ask before installing anything. Do "Set up once" above: Git, Node (the version in `.node-version`), `npm install -g pnpm`, clone, `pnpm install`, `pnpm check`. Then run `pnpm dev --drafts`, open the address it prints, and point them to "Build a topic".
A topic follows [docs/new-topic/README.md](docs/new-topic/README.md): start with `pnpm topic <name>`, which prints the stage to do next. Log problems with the tools in [docs/FRICTION.md](docs/FRICTION.md).

| Command                         | What it does                                                                                                                                                                                                            |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm topic [name]`             | where a topic is up to, and its next stage of the guide                                                                                                                                                                 |
| `pnpm new:case <topic>/<words>` | starts a case, with a number of its own, by copying `content/_examples/case/`; `--primer` copies `content/_examples/primer/`, the basics taught first; `--practice` copies `content/_examples/practice/`, exam practice |
| `pnpm check`                    | the validator; each error says how to fix it                                                                                                                                                                            |
| `pnpm source <url>`             | a source page as text in `.sources/` (not committed), to check a citation; BLOCKED and the link if the site refuses scripts                                                                                             |
| `pnpm play <case> [moves]`      | the case (its number, or its words) as text, replayed from moves (`3`, `rx:a/b/c`, `pick:1,3`, `quiz:2,1`, `guess:2`, `calc:30`)                                                                                        |
| `pnpm tags`                     | every Ink tag the player understands                                                                                                                                                                                    |
| `pnpm visuals [words]`          | every visual; look before making one                                                                                                                                                                                    |
| `pnpm dmd <zip> <bonus zip>`    | refreshes the searchable medicines from NHS dm+d (content/formulary/)                                                                                                                                                   |
| `pnpm vtm <words>`              | a medicine's dm+d code (the id of its learner-formulary file) and products                                                                                                                                              |
| `pnpm new:medicine <words>`     | starts a learner-formulary file from dm+d: its id, name and products                                                                                                                                                    |
| `pnpm dev --drafts`             | the site with drafts, watermarked                                                                                                                                                                                       |
| `pnpm ecg`                      | the drafts preview, opened at the ECG picker (PTB-XL)                                                                                                                                                                   |
| `pnpm test` · `pnpm test:e2e`   | unit tests · build, Playwright and accessibility checks                                                                                                                                                                 |
| `pnpm typecheck`                | TypeScript                                                                                                                                                                                                              |
