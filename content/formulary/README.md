# Formulary

The medicines learners can search for on a prescription pad (in search mode: `?medicines=search`, the default from
core tier up). A pad's own options are always the ones its story responds to; anything else a learner finds here
gets "no path for that in this case: talk it over with your tutor".

- `dmd.tsv`: every valid, available, prescribable generic product in the NHS Dictionary of Medicines and Devices
  (dm+d), with its VTM code (the medicine it is a form of) and, for ordinary oral forms, an equivalence
  group. Written by `pnpm dmd`; never edit it by hand.
- `vtm.tsv`: those medicines (VTMs) by name, also written by `pnpm dmd`.
- `scope.yaml`: which of those learners see: every medicine (a product with a VTM code), adjusted by two lists of our
  own. Never the BNF's codes or chapters: its publisher asks for a licence to use its structure.

## Equivalent forms

A product in the same group as one a pad lists (same medicine, same strength, an ordinary oral form) counts as that
one: a learner who searches for capsules or effervescent tablets where the pad lists tablets gets the tablets'
outcomes, with the dose worded for what they chose ("two capsules"). The forms that count: tablets, capsules, and
effervescent, soluble, dispersible, orodispersible and chewable tablets. Modified-release, gastro-resistant,
sublingual, buccal and liquid forms are each their own medicine. So list one form per medicine on a pad; `pnpm check`
warns when two listed are equivalent.

## Refreshing it

1. Sign in to [NHS TRUD](https://isd.digital.nhs.uk/trud/) (free) and download the latest "NHSBSA dm+d"
   release (one zip; not the supplementary one, which has the BNF codes).
2. Run `pnpm dmd <dm+d zip>`, then `pnpm check`. Pad medicines no longer in dm+d are flagged.

## Licence

dm+d is © NHS Business Services Authority, released through NHS TRUD.
Contains public sector information licensed under the
[Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/).
`dmd.tsv` and `vtm.tsv` are not covered by the CC BY licence in `content/LICENSE.md`; the learner formulary
(`medicines/`) is our own content, and is.

## The learner formulary (proof of concept)

`medicines/*.yaml`: a few medicines, each with selected indications, not a monograph: the ones our cases use, and
their neighbours. Each file is keyed by its dm+d VTM code (`dmd:777067000`: `pnpm vtm <name>` finds it, and `pnpm new:medicine <name>`
starts the file with it and the products), or `local:<name>` for
a medicine dm+d has no generic for (it lists prothrombin complex by brand only), whose products are then named as in
the BNF; order pads still search them, as they search every product here. Each holds, per indication (regimen), dose rules: the first whose `when:` fits the patient (weight, creatinine clearance,
eGFR, serum creatinine, liver, age) applies, as a dose-range check picks its row. Write a kidney rule on the number its source uses: `crcl` for a DOAC, `egfr` for
trimethoprim. A rule on `egfr` is read by creatinine clearance from age 75, as the MHRA advises (Drug Safety Update, October 2019), so a case with an older patient gives `crcl:` too;
`kidneys_by: crcl` or `egfr` under its `patient:` decides it for that patient, whatever their age (someone very thin, say). `egfr_any_age` is for a medicine with a reason not to switch at 75, as in `nitrofurantoin.yaml` (short courses) and `metformin.yaml` (the convention). A band takes its line as the source words it: `under` or `at_most` ("60 kg or less"), `at_least` or
`over`. A patient who shouldn't have it at all is a rule with no dose, before the others (`avoid: true` with a `when:`, as in
`apixaban.yaml`). Then its ready-made prescriptions (what Cerner calls order
sentences), each written for one regimen, in standard words ("40 mg oral once a day for 5 days"), modelled on HL7 FHIR's Dosage.

An order pad (a case's `prescriptions/*.yaml` with `order: { medicines, indication }`; the annotated one is
`tests/fixtures/cases/0001-analgesia-order/prescriptions/pain.yaml`) offers its medicines' products, searched among the learner
formulary only, then the dose and directions in parts, as on a ward system: dose and unit, route, how often, when
required, how long. A ready-made prescription fills them in, and any part can be changed. Doses can be written in mg,
g or micrograms, or in tablets, capsules or ml, worked out from the product's strength (25 ml of 120mg/5ml is
600 mg); a combination such as co-codamol is written in tablets; a medicine dosed by its activity (a clotting-factor
concentrate) in units, never converted. What is issued is judged for the case's patient:
right, avoid, over, under, too-fast, too-slow, wrong-fluid, wrong-unit, wrong-route, other-indication, too-short or too-long. Outcomes turn on the verdict, the
medicine, the product, or all three, so no dose is typed into a case. After the outcome, a note lists everything wrong
with the order as written, with the patient's numbers. `pnpm play --author` shows each ready-made's verdict and why
(without `--author`, `pnpm play` keeps them hidden, so a playtest is blind).

When the story has someone put a wrong order right, say what it became: `corrected: "10 units"` on the outcome, or
`corrected: { product, dose }` if the product changes too. The case notes and the playback then show the change, and
`pnpm check` makes sure the corrected order is right for the patient.

A dose given once only (the BNF's "for 1 dose": a reversal agent, a loading dose) is a rule with `once: true` and no
frequency or duration; the pad's How often offers "Once only" (written "5 mg IV once only"; "stat" and "for 1 dose"
are read too). A regular order for a once-only rule is too long; once only for a regular one, too short. A pad can
list a medicine on purpose with no regimen for its indication (`not_indicated: [aspirin]`, on a pad for stroke
prevention in AF): whatever is ordered for it is judged other-indication, and `{ medicine: aspirin }` routes its outcome.

An infusion is written as on a paper infusion chart: How often offers "Infusion or slow IV" on a pad with a medicine given
that way, and choosing it unrolls the fluid, its volume and how fast (ml/hour, or the minutes the bag takes). As an
order: "2 g in 100 ml sodium chloride 0.9% IV over 20 minutes", or "5 mg in 500 ml glucose 5% IV at 30 ml/hour". The
dose is all the medicine in the bag. Once signed, the pad works out what reaches the patient each minute, and says
nothing of whether it is right. There are two kinds of rule. A dose run in once has `over_minutes: { min: 20, max: 20 }`
and `once: true` (`magnesium-sulfate.yaml`): quicker, or injected, is too-fast; slower, too-slow. One that keeps running
is a rate, `dose: { min: 3, max: 20, unit: microgram, per: minute }` (`per_kg: true` too, if it is by weight;
`salbutamol.yaml`): judged on what reaches the patient, however the bag is made up. A ready-made can fill in the whole
order, or end ", rate to write" and leave that sum to the learner. A slow injection is made up in "nothing: undiluted"
and given over so many minutes ("10 ml undiluted IV over 5 minutes", `calcium-chloride.yaml`), judged by `over_minutes:`
too. A medicine that has to go in with glucose says how much: `glucose_g: { min: 20, max: 50 }` (`insulin-soluble.yaml`);
with less, or none, the order is wrong-fluid. The annotated case is
`tests/fixtures/cases/0004-infusion-order/`.

A day's most by weight can have a ceiling, in the same unit: `daily_max: { amount: 60, unit: mg, per_kg: true,
never_over: 2000 }` is 60 mg/kg a day and never over 2 g (`paracetamol.yaml`).

A medicine that has to be taken every time (an anticoagulant, a steroid course) has `regular: true` on its rules: an
order for it "when required" is then too little. Leave it off where either is good practice, as for most pain relief.

A medicine taken once a week (methotrexate) has `weekly: true` on its rules, and no `times_a_day:`: an order for every
day is then too much. The pad's How often offers "Once a week", and only then asks on which day ("10 mg oral once a week
on Monday"). Leave the day off a ready-made and choosing it stays the learner's: if they issue it with none, the
pharmacist rings to ask which, as the MHRA says to write the day in full (Drug Safety Update, September 2020). Which day
it is, is never judged.

A regimen can also say what is `usual:` (`usual: { days: { max: 14 } }`): past it, the order isn't wrong, but on issuing
it the dispensing pharmacist rings to ask "is that what you meant?", and the learner can change it or keep it. Anything
over a year rings for every medicine. The pharmacist never rings about what the rules judge (that is the case's to
teach), and the third call in a pathway files a near-miss report, for learning. There are no dose-range alerts while
writing: deciding when to follow or override an alert is learned in practice.

Controlled drugs carry their schedule (`controlled: { schedule: 2, products: { <product>: 5 } }`, per product where
the BNF marks a form differently, as morphine's 10mg/5ml oral solution is Schedule 5). Where the form changes the dose,
a rule can be for some products only (`products: [...]`), and a ready-made for one (`product:`). A pad a pharmacy
dispenses (community, outpatients, discharge: `order: { supply: true }`) asks for the total to supply, in figures and
in words, counted in the product's tablets, capsules or ml; a ward chart directs giving, not supply, so it never asks.
For a Schedule 2 or 3 controlled drug, the law needs that total in words and figures: without it, or with words and
figures that disagree, the pharmacist can't dispense, and rings every time with only "Change it" (each call counts
towards the near-miss report). Only words or only figures, the pharmacist may add the other, and rings to say so; more
than 30 days of a Schedule 2, 3 or 4 drug, they ring too. The annotated supply pad is
`content/cases/pain-relief/6604-morphine-supply/prescriptions/home.yaml`.

A medicines chart (`chart:`, for admission or discharge; the annotated one is
`content/cases/discharge/5498-going-home/prescriptions/chart.yaml`) is one list: a row for each medicine on the chart now, its
dose under its name and a decision beside it (continue, hold, stop or change; a held one is restarted or left held),
then the medicines the learner adds, then "New" with Add medication, always last. Change, or Add, unrolls the order
pad's form under its row, one at a time; Change opens it at the dose the medicine is on now, with `doses:` as its
ready-mades, and any order the form writes counts, so a plan's dose on a chart must read as one (`5 mg oral once a
day`). An added line is searched for and given a ready-made prescription as on an order pad; Remove takes it off.
How many to start is never shown (`most:`, 4 if left out, only caps it), and every chart should offer some
`medicines:`, even where the plan starts nothing: a chart with no way to start anything gives that away, and `pnpm
check` warns. Where its medicines are for different indications, `indication:` is a list (`[af, af-rate]`), and each
is judged by the first it has a regimen for.

An `else:` can split by how a row differs: `{ missing: stroke, over: bleed, doubled: double, other: partial }`. Missing is not on it
at the end where an expert would be (never started, stopped or held); over and under, on it at a dose the rules judge
so; doubled, started two of the item's own medicines (two DOACs); other, any other difference. A way left out goes to `other:`, then to the second-worst outcome. A medicine an
expert would not start, but a learner might, is a plan item with `do: avoid` (`- { drug: Warfarin 1mg tablets, do:
avoid, else: partial }`): starting it, at any strength, leads to its `else:`, and `# compare` shows it as not
started. One that does an item's job, but is not an expert's choice, is an `or:` with `rx:` (`or: [{ drug: Warfarin
3mg tablets, rx: partial }]` on the DOAC item): started in its place, it leads to that outcome, and `# compare` shows
the item as a different medicine, not missing. Another decision an expert counts the same, on the same medicine, is an `or:` with `do:` (`do: hold, or: [{ do: stop }]` where stopping is as right as holding): either is Same, and `# compare` shows the other as Or:. A medicine he already takes that the story brings to light (a shop
aspirin) joins with `# found:`, not `# start:`, so it counts as his, not the learner's. It is signed as a whole, then judged against the case's `plan:`: a row
that differs from the plan leads to that item's `else:` (the chart's second-worst outcome if none), and the worst
row's outcome is the one taken. `outcomes:` lists the story's `# rx:` choices, worst first; the last is for a chart
an expert would sign.

Faculty read all this at `/casebook/formulary/`, without YAML: a row for each indication, its rules as sentences made
from the numbers (`engine/src/formulary/words.ts`), the usual dose first. Where a dose depends on the patient, there is one
to try all the medicine's indications on, with each ready-made judged as a learner's is. Elsewhere a ready-made is only
marked if it is wrong (some are, on purpose). Every medicine is
there, so that faculty can read them through before a case needs them, but only the cases on the site are named. Only
`/casebook/in-review/` links to it, and search engines are asked to pass it over. What is in a comment isn't shown there.
At the foot they can say they agree with the whole page, or what they would change: that opens a GitHub issue, filled in
(`.github/ISSUE_TEMPLATE/dose.yml`), or copies as text to email. Either says what the page said, and the version of each
indication: a code that changes when its words, its dose, its ready-mades or its products do (`regimenVersion`,
`scripts/lib/medicines.ts`). An issue changes nothing by itself: someone makes the change here, as a pull request.

What a regimen is for is in parts, so that it can't be a sentence from a label or the BNF:

- `indication:` a short label a colleague would say, in our own words ("Preventing stroke in AF"), 40 characters at most.
- `who:` whom the dose is for, with every limit on that ("Adults with non-valvular AF and a risk factor for stroke"). Dropping one widens who gets the
  dose, so check it against the sources as you would a number.
- `conditions:` what it is about, from `content/conditions.yaml`, as a case has. Add one there if it lacks it.
- `icd11:` the nearest ICD-11 codes, if any fit, from `icd11.yaml` here, which keeps WHO's title and address with each, as its
  licence asks. A code says the condition only, never the indication: "Atrial fibrillation" doesn't say who should have an
  anticoagulant. Leave it out where none fits (reversing warfarin).

Add medicines as cases need them, not for completeness: this is not a formulary to prescribe from.

Doses are clinical text: the generally accepted indication and dose, in our own words. A medicine has no status and needs no sign-off: the clinical lead ticks each pull request that changes one, as any content, and each case that uses it has its own review. The way to write one: decide the indication and dose as a prescriber would state them, then open the manufacturer's SmPC (section 4.2, on emc, or the EMA's product information) and a second publisher, and check every number and band line against both. Where they differ, say so in a comment and ask the clinical lead. The BNF, CKS and most journals can't be read by script (`pnpm source` says BLOCKED): read them in a browser, or ask the clinical lead, who has institutional access, to say what the page gives and where (table, page), to check against, but keep any paste out of the repo.
Each regimen lists what it was `checked_against:`, two or more sources from different publishers (an SmPC, NICE, a
trust guideline, the clinical lead's practice), never derived from one: the manufacturer's product information first, the
BNF last. `pnpm check` counts publishers by web address:
www.nice.org.uk and cks.nice.org.uk are both NICE, but the BNF (the BMJ's and the Royal Pharmaceutical Society's,
hosted by NICE) is its own. Each entry has a `title:`, a `url:` (left out only for practice with
nothing published), a `where:` that only says where to look (`Indications and dose`, `section 4.2`, `rec 1.3.12`, at
most 60 characters, never what the page says), and `checked:`, the date the numbers there were last checked (`null` is an error: this is the only check a dose has before its case's review). An
indication sharing six words in a row with a `where:` is flagged as copied. `pnpm ema --recheck` lists checks against
an EMA SmPC that has changed since its `checked:` date, with the EMA's document of what changed. Never copied from the BNF or an SmPC.
