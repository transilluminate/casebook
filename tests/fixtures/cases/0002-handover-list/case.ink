// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
// Proof of concept for patient lists: a night handover, who to see first, and an entry that is out of date.

VAR tier = "core"
VAR tier_level = 2

-> handover

=== handover ===
# stage: History
It is 08:00 on Ward 7. The night FY1 has gone home, leaving the handover list they typed. # list: handover
# stage: Decision
Three patients need you before the ward round. # pick: handover
* [Go and see Dorothy Hale] -> dorothy

=== dorothy ===
# stage: History
Dorothy, 81, fell at 05:00. She knows her name, but not where she is, and her daughter says she was sharp yesterday. There is a bruise over her right eyebrow.
The handover says she is on no anticoagulants.
* [Check her drug chart before deciding] -> chart
* [Neuro obs every hour, and review after the ward round] -> obs_only

=== chart ===
# stage: History
The drug chart shows apixaban 5 mg twice a day, started on yesterday's ward round for new atrial fibrillation. Her first dose went in at 18:00, and her second at 06:00, an hour after the fall.
* [Ask for an urgent CT head, and tell the registrar] -> scan
* [Neuro obs every hour, and review after the ward round] -> obs_only

=== scan ===
# stage: Decision
The CT is done within the hour, and the images are up before the report.
You look at the scan yourself while you wait. You are not reporting it, but some things you act on the moment you see them. # spot: ct-subdural # tier: advanced
* [Read the report] -> report

=== report ===
# stage: Decision
The report: an acute subdural haematoma over the right convexity, with midline shift. The registrar pulls the scan up beside it. # image: ct-subdural
* [Hold her apixaban, and ask the registrar about reversing it] -> right

=== right ===
# stage: Outcome
The registrar agrees, and calls the neurosurgeons. Found early, it is managed in time.
# outcome: good
-> debrief

=== obs_only ===
# stage: Outcome
At 11:00 she is drowsier, and the nurse calls you back. Only then does anyone see the apixaban on her chart. The CT shows a subdural bleed that has grown.
# outcome: harm
-> debrief

=== debrief ===
# stage: Debrief
A handover list is only as up to date as when, and from what, it was written. Before acting on what it says about medicines, check the drug chart: a fall with new confusion is a different emergency in someone on an anticoagulant.
-> END
