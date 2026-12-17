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
This folder is not covered by the CC BY licence in `content/LICENSE.md`.
