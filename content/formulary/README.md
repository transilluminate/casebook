# Formulary

The medicines learners can search for on a prescription pad (in search mode: `?medicines=search`, the default from
core tier up). A pad's own options are always the ones its story responds to; anything else a learner finds here
gets "no path for that in this case: talk it over with your tutor".

- `dmd.tsv`: every valid, available, prescribable generic product in the NHS Dictionary of Medicines and Devices
  (dm+d), with its BNF code and, for ordinary oral forms, an equivalence group. Written by `pnpm dmd`; never edit it
  by hand.
- `scope.yaml`: which BNF chapters and sections learners see. Edit this to widen or narrow the search.

## Equivalent forms

A product in the same group as one a pad lists (same medicine, same strength, an ordinary oral form) counts as that
one: a learner who searches for capsules or effervescent tablets where the pad lists tablets gets the tablets'
outcomes, with the dose worded for what they chose ("two capsules"). The forms that count: tablets, capsules, and
effervescent, soluble, dispersible, orodispersible and chewable tablets. Modified-release, gastro-resistant,
sublingual, buccal and liquid forms are each their own medicine. So list one form per medicine on a pad; `pnpm check`
warns when two listed are equivalent.

## Refreshing it

1. Sign in to [NHS TRUD](https://isd.digital.nhs.uk/trud/) (free) and download the latest "NHSBSA dm+d" and
   "NHSBSA dm+d supplementary" releases (two zips).
2. Run `pnpm dmd <dm+d zip> <supplementary zip>`, then `pnpm check`. Pad medicines no longer in dm+d are flagged.

## Licence

dm+d is © NHS Business Services Authority, released through NHS TRUD.
Contains public sector information licensed under the
[Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/).
`dmd.tsv` and `scope.yaml`'s BNF codes are not covered by the CC BY licence in `content/LICENSE.md`; the learner formulary
(`medicines/`) is our own content, and is.

## The learner formulary (proof of concept)

`medicines/*.yaml`: a few medicines, each with selected indications, not a monograph: the ones our cases use, and
their neighbours. Each file is keyed by its dm+d VTM code (`dmd:777067000`, as in the prescribing scope builder) and
holds, per indication (regimen), dose rules: the first whose `when:` fits the patient (weight, creatinine clearance,
liver, age) applies, as a dose-range check picks its row. Then its ready-made prescriptions (what Cerner calls order
sentences), each written for one regimen, in standard words ("40 mg oral once a day for 5 days"), modelled on HL7 FHIR's Dosage.

An order pad (a case's `prescriptions/*.yaml` with `order: { medicine, indication }`) offers the products, then the
dose and directions in parts, as on a ward system: dose and unit, route, how often, when required, how long. A
ready-made prescription fills them in, and any part can be changed. What is signed is judged for the case's patient: right, over, other-indication, wrong-route, under, too-short or
too-long. Its outcomes are by verdict, so no dose is typed into a case. `pnpm play` shows authors each verdict and why.

Doses are clinical text: our own words, every regimen sourced to a place (`where:`), `checked:` once someone has
checked the numbers there, and reviewed like a case. Never copied from the BNF or an SmPC. Until a review, every file
here is `status: draft`.
