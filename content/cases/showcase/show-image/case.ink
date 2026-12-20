// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
// Showcase: non-clinical. An image to mark what you would act on now, then the same image with its layers to turn on and off. Every tag: pnpm tags.

VAR tier = "core"
VAR tier_level = 2

-> start

=== start ===
# stage: History
You walk into the staff room. # spot: coffee-machine-drawing
* [Switch it off at the wall, and call Estates # scope: refer] -> safe

=== safe ===
# stage: Outcome
# speaker: estates
“Good call. We'll replace the cable, and descale it while we're here.” # image: coffee-machine-drawing
# outcome: referred
-> debrief

=== debrief ===
# stage: Debrief
Made with: an image in content/media/, copied in with its source and licence (pnpm media add), never linked. The spot tag asks what you would act on and marks what you found and missed; the image tag shows its layers. Marks are fractions of the width and height, so they fit any size.
-> END
