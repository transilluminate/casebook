/**
 * THE tag registry: the single source of truth for every Ink tag.
 *
 * The validator (`pnpm check`), the player and `pnpm tags` all read this file.
 * To add a tag: add an entry here, then teach the player to render it.
 * An Ink tag is written `# name: argument` or, for tags without an argument, `# name`.
 */

export const TIERS = ['foundation', 'core', 'advanced'] as const;
export type Tier = (typeof TIERS)[number];

/**
 * A case plays out a decision; a primer teaches first; practice is a set of exam-style questions. A primer is a short
 * click-through of the basics before the cases, with check-yourself questions. It has no outcome and no referral
 * route, and it comes first in its pathway. Practice is a page built round a # quiz, offered after the takeaways; it
 * comes last in its pathway, and has no outcome or referral route either.
 */
export const CASE_KINDS = ['case', 'primer', 'practice'] as const;
export type CaseKind = (typeof CASE_KINDS)[number];

export const OUTCOMES = ['good', 'partial', 'harm', 'referred'] as const;

/**
 * Every case's stages, the same words in the same order, so the progress strip teaches the process. The first four
 * follow the WHO six steps of good prescribing: History (define the problem), Decision (the aim, and the treatment
 * that suits this patient), Prescribing (writing it) and Safety-netting (information, warnings and monitoring).
 * A case uses the stages it needs.
 */
export const STAGES = ['History', 'Decision', 'Prescribing', 'Safety-netting', 'Outcome', 'Debrief'] as const;
export type Stage = (typeof STAGES)[number];
export type Outcome = (typeof OUTCOMES)[number];

/** What a tag's argument looks like. */
export type ArgKind =
  | { kind: 'none' }
  /** A kebab-case id, e.g. `nice-ng196`. `resolves` names where it must exist (speakers: case.yaml). */
  | {
      kind: 'id';
      resolves?:
        | 'aside'
        | 'pearl'
        | 'ref'
        | 'speaker'
        | 'report'
        | 'prescription'
        | 'pick'
        | 'quiz'
        | 'list'
        | 'image'
        | 'ecg'
        | 'differential';
    }
  /** One of a fixed list of words. */
  | { kind: 'enum'; values: readonly string[] }
  /** Free text. */
  | { kind: 'text' }
  /** `name value; name value`, e.g. `HR 118 irregular; BP 146/88`. */
  | { kind: 'pairs' }
  /** A visual's id, then optionally one of its step ids, e.g. `coag-cascade warfarin`. */
  | { kind: 'visual' }
  /** A medicine's name, then (after a comma) its dose, e.g. `Apixaban, 2.5 mg twice a day`. */
  | { kind: 'medicine'; dose: 'none' | 'optional' | 'required' }
  /** What a bedside monitor shows, e.g. `ECG ecg-sinus-tachycardia; HR 118; SpO₂ 94; BP 104/62; RR 28; CO₂ 4.8`. */
  | { kind: 'bedside' };

/**
 * Where the tag must be written. Ink attaches a tag on its own line to the *next* line of text,
 * so tags that belong to one particular line must sit at the end of it.
 * - `any`: on its own line (applies to the next line) or at the end of a line.
 * - `line-end`: at the end of the line it belongs to.
 * - `choice`: inside a choice's square brackets, e.g. `* [Refer to the GP # scope: refer]`.
 */
export type Placement = 'any' | 'line-end' | 'choice';

export interface TagSpec {
  arg: ArgKind;
  placement: Placement;
  description: string;
  example: string;
}

export const TAGS = {
  speaker: {
    arg: { kind: 'id', resolves: 'speaker' },
    placement: 'any',
    description: "Attributes the line to a speaker declared under speakers: in the case's case.yaml.",
    example: '# speaker: patient',
  },
  obs: {
    arg: { kind: 'pairs' },
    placement: 'any',
    description: 'Updates the observations in the case notes.',
    example: '# obs: HR 118 irregular; BP 146/88',
  },
  history: {
    arg: { kind: 'text' },
    placement: 'any',
    description:
      'Adds a line to History in the case notes: something found out, as the learner would note it, so a decision later needs no scrolling back. Positive findings only: a pertinent negative ("No bleeding") goes in the story, where it rules a choice in or out. Lines stay, in the order found, under the GP record\'s problems (patient: problems: in case.yaml) once the record is seen.',
    example:
      'He has had high blood pressure for years, but no stroke or heart failure. # history: High blood pressure, for years',
  },
  labs: {
    arg: { kind: 'pairs' },
    placement: 'any',
    description: 'Updates the lab panel; repeated values show as a trend.',
    example: '# labs: creatinine 142; weight 58',
  },
  widget: {
    arg: { kind: 'id' },
    placement: 'any',
    description:
      "Shows a calculator from calculators: in case.yaml (Cockcroft–Gault for now). As in practice, the learner works the answer out their own way (by hand, or an external calculator: cite one with # ref: mdcalc-crcl) and enters it; then the working with the case's values, and which trap their answer matches, if any (the eGFR, the other weight). The scene's choices wait until then. The story reads the answer as VAR <id>, and VAR <id>_expected and <id>_right (1 or 0) if declared (- in the id becomes _), e.g. {crcl < 30: …}.",
    example: '# widget: crcl',
  },
  why: {
    arg: { kind: 'id', resolves: 'aside' },
    placement: 'line-end',
    description: 'Adds a "Why?" button, after this line, that opens an aside from content/asides/.',
    example: 'Her CrCl is 34 mL/min. # why: crcl-not-egfr',
  },
  report: {
    arg: { kind: 'id', resolves: 'report' },
    placement: 'line-end',
    description:
      "Shows a report from the case's reports/ folder (bloods, urine dip, microbiology, ECG…) as a slip the learner unrolls.",
    example: 'Her bloods from last week are back. # report: bloods',
  },
  visual: {
    arg: { kind: 'visual' },
    placement: 'line-end',
    description:
      'Shows a visual building block from content/visuals/ (a pathway, a tank, a curve, a loop, counts, a balance…) at one of its steps. Showing it again at a later step moves the story on.',
    example: 'Warfarin works upstream. # visual: coag-cascade warfarin',
  },
  medicines: {
    arg: { kind: 'none' },
    placement: 'line-end',
    description:
      "Shows the patient's medicines and allergies, as on their GP record (medicines: in case.yaml), as a slip the learner unrolls. The case notes always show the list as it stands.",
    example: 'His GP record lists four medicines. # medicines',
  },
  prescribe: {
    arg: { kind: 'id', resolves: 'prescription' },
    placement: 'line-end',
    description:
      "Shows a prescription pad from the case's prescriptions/ folder. The learner picks the medicine, dose and so on, signs, then issues it; the pad then takes the choice tagged with the matching # rx. What they wrote goes on the drug chart. A medicines chart (chart:) is shown the same way: a decision on each medicine, signed as a whole, and judged against the plan. Its scene offers only # rx choices: put any other way on (e.g. refer) in the scene before. For an infusion dosed by the minute or hour, the story can read what the learner's order gives, in the unit its dose rule uses, as VAR <id>_rate (- in the id becomes _; 0 if it isn't one), e.g. {salbutamol_rate > 5: …}.",
    example: 'Write his prescription. # prescribe: anticoagulant',
  },
  image: {
    arg: { kind: 'id', resolves: 'image' },
    placement: 'line-end',
    description:
      'Shows an image or a clip from content/media/ (an X-ray, a CT slice, a photo, an ultrasound clip), with its credit and licence under it, as a slip the learner unrolls. A clip goes round while it is on screen; the learner can pause it or go through its frames, and with reduced motion it starts paused. Its layers (anatomy, findings, lines…) are drawn over it, each turned on and off by the learner, with a sentence on each mark below. Once shown, it joins the case notes under Reports, to open again. Nothing is scored.',
    example: 'The registrar pulls up the scan beside the report. # image: ct-subdural',
  },
  ecg: {
    arg: { kind: 'id', resolves: 'ecg' },
    placement: 'line-end',
    description:
      'Shows an ECG from content/media/ecg/ (brought in with pnpm media ecg), drawn from its samples on ECG paper, with its credit under it, as a slip the learner unrolls. Up to Core it is the rhythm strip (lead II, ten seconds); at Advanced, the 12-lead with the strip under it. Its layers of marks (a lead, for a stretch of time) are turned on and off by the learner, with a sentence on each. Once shown, it joins the case notes under Reports, to open again, enlarged. Nothing is scored.',
    example: 'The nurse hands you the ECG she has just done. # ecg: ecg-af',
  },
  monitor: {
    arg: { kind: 'id', resolves: 'ecg' },
    placement: 'line-end',
    description:
      'Shows a patient monitor, as in resus: lead II of an ECG from content/media/ecg/ sweeping live across a dark screen, a heart that pulses with each beat, and the rate as a monitor counts it (the average of the last few beats). It loops seamlessly, from one beat to the same point in a later one. The learner can pause it; with reduced motion it starts paused. A later scene can show another ECG (after a drug, say) with another # monitor.',
    example: 'You attach him to the monitor. # monitor: ecg-af',
  },
  bedside: {
    arg: { kind: 'bedside' },
    placement: 'line-end',
    description:
      "The bedside monitor, beside the story (on a phone, above it), as this line leaves it: ECG, HR, SpO₂, BP and RR. A monitor can't tell air from oxygen, so the story says what they are breathing. It stays as it is until the next # bedside:, and going back takes it back. Leave out what isn't measured, and it shows --. `ECG off` draws the dashed line of a disconnected lead. An ECG from content/media/ecg/ is played at the HR you give, so choose one near it. Before the first, the monitor waits, with nobody connected. An arrest rhythm from content/media/rhythm/ plays as it was recorded: give the HR its media.yaml gives, or, for VF, leave HR out, so the learner names it. `SpO₂ none` is a probe that finds no pulse: a flat line. `CO₂ 4.8` adds the carbon dioxide trace, in kPa, at the RR you give (give it whenever the RR is someone squeezing a bag); after the number, how it looks: obstructed (a shark's fin), rebreathing, cleft (breathing against a ventilator), or `CO₂ 0 fading` (a tube in the oesophagus). `CO₂ 0` is flat. `CPR on` is compressions: they swamp the ECG and make the CO₂ swing. `PACING 70` is a pacer firing through the pads, that many times a minute, without capture: a thin spike each time, with an arrowhead over it, and no beat of its own. It alarms at the UK pre-alert guideline's adult limits. Say in the story what the learner should see: a calmer number can be a worse one. Declare VAR clock (minutes since midnight: 600 is 10:00) and the monitor tells the story's time; add to it as things take time: ~ clock += 4.",
    example:
      'The mask is on, and the nebuliser is running. # bedside: ECG ecg-sinus-tachycardia; HR 118; SpO₂ 94; BP 134/82; RR 28',
  },
  scribe: {
    arg: { kind: 'none' },
    placement: 'line-end',
    description:
      'Shows the record so far, as a scribe keeps it in resus: by the time on the story’s clock, each result (# labs:, and reports the learner has opened) and what the learner did, which is every choice that moved the clock and every order signed. The trend is the clue. It needs VAR clock. The case notes show the same sheet, under Results, once there are results from two times.',
    example: 'Beth turns the clipboard round so you can read it. # scribe',
  },
  playback: {
    arg: { kind: 'none' },
    placement: 'line-end',
    description:
      'For the debrief: the monitor’s numbers over the whole story, under one clock, with what the learner did marked on it (as # scribe has it, and also every choice in “speech marks”, even one that took no time), and a slider to go back through it. It needs VAR clock. It says what happened and when, never whether it was right: say that in the story, beside it. It leaves out what comes after a # timeskip: in the same scene.',
    example: 'Here’s the whole night, as the monitor saw it. # playback',
  },
  prealert: {
    arg: { kind: 'none' },
    placement: 'line-end',
    description:
      'Shows the ambulance’s pre-alert call, from prealert: in case.yaml: the headline and arrival time first, in case the call is cut off, then ATMIST, with the time its signs were taken. They were true then: the patient who arrives may be different. Until they are connected, the bedside monitor says when they are due.',
    example: 'The red phone rings. # prealert',
  },
  spot: {
    arg: { kind: 'id', resolves: 'image' },
    placement: 'line-end',
    description:
      'Shows an image from content/media/ and asks its spot: question ("Anything here you would act on now?"). The learner taps what they see (or moves a crosshair with the arrow keys and presses Enter), then Done; the findings layer then shows what they found and missed. The scene\'s choices appear after that. The story can respond: declare VAR <id>_found and <id>_missed (- in the id becomes _).',
    example: 'Before the report comes back, you look at the scan yourself. # spot: ct-subdural',
  },
  list: {
    arg: { kind: 'id', resolves: 'list' },
    placement: 'line-end',
    description:
      "Shows a patient list from the case's sources/ folder (a handover note, a day's visits, a ward's e-bedboard), as a slip the learner unrolls. It says who wrote it and when: any entry can be out of date (stale: in the file), which the case should show later; the ending names it. Ask who to see first with # pick: and the list's name.",
    example: 'The night FY1 hands over before going home. # list: handover',
  },
  pick: {
    arg: { kind: 'id', resolves: 'pick' },
    placement: 'line-end',
    description:
      "Shows a list from picks: in case.yaml (e.g. safety-netting advice, or what to explain), or a patient list's who-to-see-first (its first:, by the list's name). The learner ticks what they would do, then presses Done and sees each option beside an expert's view: essential, useful, unneeded or harmful, and why. The scene's choices appear after that, so put at least one after it. The story can respond after the choice: declare VAR <id>_harmful, <id>_missed (essentials left out), <id>_unneeded or <id>_points (- in the id becomes _), then e.g. {safety_net_missed > 0: …}.",
    example: 'Before she goes, you make sure she knows a few things. # pick: safety-net',
  },
  patients: {
    arg: { kind: 'none' },
    placement: 'line-end',
    description:
      'For a case with random: true, whose versions are different patients behind the same opening line: says that the patient was picked at random, never which (it would give the diagnosis away), with a button to pick again. Put it at the start; it shows above its line. Nothing shows if the link names a patient.',
    example: 'Helen Marsh is 52. She has had chest pain since this morning. # patients',
  },
  gather: {
    arg: { kind: 'id', resolves: 'differential' },
    placement: 'line-end',
    description:
      "The history and examination, from differentials: in case.yaml: the learner chooses what to ask and examine, with time for a limited number (looks:), and sees this patient's answers. What the story has already told them (given: there) isn't offered. Marks on an ECG or image shown with it wait for the story's end. What they found joins the case notes. The scene's choices appear after that, so put at least one after it. The story can respond after the choice: declare VAR <id>_<question>, 1 if they asked it (- becomes _), then e.g. {first_leg_swelling == 0: …}.",
    example: 'There’s time for ten things. # gather: first',
  },
  stand: {
    arg: { kind: 'id', resolves: 'differential' },
    placement: 'line-end',
    description:
      "Where the learner stands: the one diagnosis they think most likely, from the list in case.yaml, or not sure what it is (unsure: there), and a box to tick once they're certain. Use it beside each test. It opens on what they last thought, so going on without a change takes no press; in # gather: they say it as soon as they have an idea, and can change it at any time. Nothing is marked, and marks on an ECG or image shown with it wait for the story's end. The story can respond after the choice: declare VAR <id>_top (a condition) and VAR <id>_certain (1 or 0).",
    example: 'Has that changed your mind? # stand: first',
  },
  commit: {
    arg: { kind: 'id', resolves: 'differential' },
    placement: 'line-end',
    description:
      "As # stand:, and for each diagnosis that can't be missed (dangerous: in case.yaml), whether it is unlikely enough to leave, or possible. Each is possible until they say otherwise. Use it before they decide what to do, and again if they looked again: it opens on what they marked before. They also say what matters most, one to three of the answers, observations and tests they have seen, and can't go on without: a plan has to rest on something. Someone can be certain and still call something else possible: have the story ask about it. The story can respond after the choice: VAR <id>_top, VAR <id>_certain (1 or 0), VAR <id>_open (how many are still possible) and VAR <id>_open_<condition> (1 or 0; - becomes _); and of what they said matters most, VAR <id>_counts (how many are in this patient's model:), VAR <id>_best (the name of the first that is) and VAR <id>_against (one that points away from what they think it is, or an empty string).",
    example: 'She’s on her way over. Where do you stand? # commit: first',
  },
  trail: {
    arg: { kind: 'id', resolves: 'differential' },
    placement: 'line-end',
    description:
      "After # commit: how they got there, step by step, with where they changed their mind and where they were certain. No count and no score: fewer questions isn't better.",
    example: 'Here’s how your thinking went. # trail: first',
  },
  reasoning: {
    arg: { kind: 'id', resolves: 'differential' },
    placement: 'line-end',
    description:
      'After # commit: what there was to find, asked or not. First one good way to spend the questions (model: in case.yaml): what backs up what it was, and what makes the key one unlikely. Then how the answers that count add up, each a step from where the last ended. Then what settled each of the dangerous ones (settled: in case.yaml), with every answer folded under it as a bar as long as its likelihood ratio, and the numbers with their sources.',
    example: 'And here’s what each answer is worth. # reasoning: first',
  },
  quiz: {
    arg: { kind: 'id', resolves: 'quiz' },
    placement: 'line-end',
    description:
      "Shows a quiz from quizzes: in case.yaml: single-best-answer questions, all on one page. Submit opens once every question is answered; then, in place, a score, the learner's answer beside the best, and why for every option, harmful ones marked. For a primer's check-yourself, or an exam-practice page (kind: practice); never in a case, where one decision per moment stays. The scene's choices appear after Submit, so put at least one after it. The story can respond after the choice: declare VAR <id>_score (best answers) or <id>_harmful (- in the id becomes _).",
    example: 'Four quick questions, then on to the cases. # quiz: check',
  },
  rx: {
    arg: { kind: 'id' },
    placement: 'choice',
    description:
      'Marks a choice as one outcome of the prescription pad above it. The pad chooses it; the learner never sees it as a button. Its text is not shown: write it as, e.g., [Issue it # rx: right].',
    example: '* [Issue it # rx: reduced-dose] -> reduced',
  },
  start: {
    arg: { kind: 'medicine', dose: 'optional' },
    placement: 'any',
    description:
      'Starts a medicine: it joins the list in the case notes, marked New. Without a dose, restarts one that was stopped or held.',
    example: 'You start a lower dose. # start: Apixaban, 2.5 mg twice a day',
  },
  found: {
    arg: { kind: 'medicine', dose: 'required' },
    placement: 'any',
    description:
      'Reveals a medicine the patient already takes but that is not on their GP record (e.g. bought from a shop, or from another service). It joins the case notes marked "Not on record", not New: the learner found it, they did not start it.',
    example: 'She mentions she takes an aspirin a day, from the shop. # found: Aspirin, 75 mg once a day',
  },
  stop: {
    arg: { kind: 'medicine', dose: 'none' },
    placement: 'any',
    description: 'Stops a medicine: the case notes strike it through, marked Stopped.',
    example: 'You advise him to stop the ibuprofen. # stop: ibuprofen',
  },
  hold: {
    arg: { kind: 'medicine', dose: 'none' },
    placement: 'any',
    description: 'Pauses a medicine, e.g. while unwell: the case notes mark it Held. Restart it with # start.',
    example: 'Pause the ramipril until he is eating and drinking. # hold: ramipril',
  },
  change: {
    arg: { kind: 'medicine', dose: 'required' },
    placement: 'any',
    description: 'Changes the dose of a medicine: the case notes show the new dose, marked Changed, and the old one.',
    example: 'You halve the dose. # change: apixaban, 2.5 mg twice a day',
  },
  compare: {
    arg: { kind: 'none' },
    placement: 'line-end',
    description:
      'For the debrief: shows what the learner did with each medicine beside what an expert would have done (plan: in case.yaml), and why.',
    example: 'Here is your chart beside an expert’s. # compare',
  },
  pearl: {
    arg: { kind: 'id', resolves: 'pearl' },
    placement: 'any',
    description: 'Awards a pearl card from content/pearls/.',
    example: '# pearl: cg-actual-weight',
  },
  test: {
    arg: { kind: 'id' },
    placement: 'choice',
    description:
      'Marks a choice as asking for a test, by its id under tests: in a differential in case.yaml: # trail: lists it among the steps they took, and at # commit: they can say it mattered most.',
    example: '* [Ask for a chest X-ray # test: film]',
  },
  scope: {
    arg: { kind: 'enum', values: ['refer'] },
    placement: 'choice',
    description: 'Marks a choice as a scope-of-practice decision. Never punish it.',
    example: '* [Refer to the GP # scope: refer]',
  },
  timeskip: {
    arg: { kind: 'text' },
    placement: 'any',
    description: 'Shows an interstitial before the line, written as it should read.',
    example: '# timeskip: Three months later',
  },
  outcome: {
    arg: { kind: 'enum', values: OUTCOMES },
    placement: 'any',
    description:
      'Marks an ending and its type. good: the right thing, done well. partial: it helped, but less than ideal (the right idea, incomplete, or the real problem missed), and no harm done. harm: worse off because of what was done, including ignoring a known risk such as a listed allergy. referred: handed on to the right person, which is never the wrong answer.',
    example: '# outcome: referred',
  },
  ref: {
    arg: { kind: 'id', resolves: 'ref' },
    placement: 'line-end',
    description: 'Adds a citation chip, after this line, from content/refs/.',
    example: 'Age alone is not a reason to withhold anticoagulation. # ref: nice-ng196',
  },
  tier: {
    arg: { kind: 'enum', values: TIERS },
    placement: 'any',
    description: 'Shows this line only at or above the given tier.',
    example: '# tier: advanced',
  },
  stage: {
    arg: { kind: 'enum', values: STAGES },
    placement: 'any',
    description:
      'Starts a stage of the case, shown in the progress strip. Stages follow the WHO six steps, always in this order: History, Decision, Prescribing, Safety-netting, then Outcome and Debrief. Use the ones the case needs.',
    example: '# stage: Prescribing',
  },
  quip: {
    arg: { kind: 'none' },
    placement: 'any',
    description: 'Flavour text; hidden by the "Hide jokes and flavour text" setting.',
    example: '# quip',
  },
} as const satisfies Record<string, TagSpec>;

export type TagName = keyof typeof TAGS;

export interface ParsedTag {
  name: TagName;
  arg: string | null;
}

export type TagParseResult = { ok: true; tag: ParsedTag } | { ok: false; error: string };

const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export function isTagName(name: string): name is TagName {
  return Object.hasOwn(TAGS, name);
}

/** Parses the text of one Ink tag (without the leading `#`). */
export function parseTag(raw: string): TagParseResult {
  const text = raw.trim();
  const colon = text.indexOf(':');
  const name = (colon === -1 ? text : text.slice(0, colon)).trim();
  const arg = colon === -1 ? null : text.slice(colon + 1).trim();

  if (!isTagName(name)) {
    return { ok: false, error: `unknown tag "${name}"` };
  }
  const spec: ArgKind = TAGS[name].arg;
  if (spec.kind === 'none') {
    return arg ? { ok: false, error: `"${name}" takes no argument` } : { ok: true, tag: { name, arg: null } };
  }
  if (!arg) return { ok: false, error: `"${name}" needs an argument` };

  switch (spec.kind) {
    case 'id':
      if (!ID.test(arg)) return { ok: false, error: `"${arg}" is not a kebab-case id` };
      break;
    case 'enum':
      if (!spec.values.includes(arg)) {
        return { ok: false, error: `"${arg}" is not one of: ${spec.values.join(', ')}` };
      }
      break;
    case 'pairs':
      if (parsePairs(arg).some((p) => !p.value)) {
        return { ok: false, error: `write pairs as "name value; name value"` };
      }
      break;
    case 'visual':
      if (!/^[a-z0-9]+(-[a-z0-9]+)*( [a-z0-9]+(-[a-z0-9]+)*)?$/.test(arg)) {
        return { ok: false, error: `write a visual as "<visual id>" or "<visual id> <step id>"` };
      }
      break;
    case 'medicine': {
      const { drug, dose } = parseMedicineArg(arg);
      if (!drug) return { ok: false, error: `"${name}" needs the medicine's name first` };
      if (spec.dose === 'none' && dose !== null) {
        return { ok: false, error: `"${name}" takes the medicine's name only, without a dose` };
      }
      if (spec.dose === 'required' && !dose) {
        return { ok: false, error: `write the medicine, a comma, then the new dose, e.g. "apixaban, 2.5 mg twice a day"` };
      }
      break;
    }
    case 'bedside': {
      const state = parseBedside(arg);
      if (typeof state === 'string') return { ok: false, error: state };
      break;
    }
    case 'text':
      break;
  }
  return { ok: true, tag: { name, arg } };
}

/** `HR 118 irregular; BP 146/88` → [{ name: 'HR', value: '118 irregular' }, …] */
export function parsePairs(arg: string): { name: string; value: string }[] {
  return arg
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const space = s.indexOf(' ');
      return space === -1 ? { name: s, value: '' } : { name: s.slice(0, space), value: s.slice(space + 1).trim() };
    });
}

/** What a bedside monitor shows. Null: not measured. */
export interface Bedside {
  /** The ECG it plays, by id; null if the leads are off. */
  ecg: string | null;
  hr: number | null;
  spo2: number | null;
  bp: [systolic: number, diastolic: number] | null;
  rr: number | null;
  /** The probe is on, and finds no pulse. */
  noPulse?: true;
  /** Carbon dioxide at the end of a breath, in kPa, and how the trace looks; 0 is flat. */
  co2?: { kPa: number; pattern: Co2Pattern };
  /** Chest compressions are going on. */
  cpr?: true;
  /** A pacer is firing, this many times a minute, and nothing follows: no capture. */
  pacing?: number;
}

/** How a carbon dioxide trace can look. `normal` is what a number alone gives. */
export const CO2_PATTERNS = ['normal', 'obstructed', 'rebreathing', 'cleft', 'fading'] as const;
export type Co2Pattern = (typeof CO2_PATTERNS)[number];

/** `ECG ecg-svt; HR 170; SpO₂ 94; BP 104/62; RR 28` → a monitor's state, or what is wrong with it. */
export function parseBedside(arg: string): Bedside | string {
  const out: Bedside = { ecg: null, hr: null, spo2: null, bp: null, rr: null };
  const seen = new Set<string>();
  for (const { name, value } of parsePairs(arg)) {
    if (seen.has(name)) return `gives ${name} twice`;
    seen.add(name);
    const whole = /^\d{1,3}$/.test(value) ? Number(value) : null;
    if (name === 'ECG') {
      if (!ID.test(value)) return `ECG "${value}" is not an ECG's id, or off`;
      out.ecg = value === 'off' ? null : value;
    } else if (name === 'HR' || name === 'RR') {
      if (whole === null) return `${name} "${value}" is not a whole number`;
      out[name === 'HR' ? 'hr' : 'rr'] = whole;
    } else if (/^SpO[₂2]$/.test(name) && value === 'none') out.noPulse = true;
    else if (name === 'CO₂' || name === 'CO2') {
      const [number, pattern = 'normal', ...rest] = value.split(' ');
      if (!/^\d{1,2}(\.\d)?$/.test(number!) || Number(number) > 15)
        return `${name} "${value}" does not start with a number of kPa: 4.8`;
      if (!(CO2_PATTERNS as readonly string[]).includes(pattern) || rest.length)
        return `${name} "${value}": after the number, how it looks is one of ${CO2_PATTERNS.join(', ')}`;
      if ((pattern === 'fading') !== (Number(number) === 0) && pattern !== 'normal')
        return `${name} "${value}": fading is towards 0, and only it is: CO₂ 0 fading`;
      out.co2 = { kPa: Number(number), pattern: pattern as Co2Pattern };
    } else if (name === 'CPR') {
      if (value !== 'on') return `CPR "${value}" is not on: leave it out once compressions stop`;
      out.cpr = true;
    } else if (name === 'PACING') {
      if (whole === null || whole < 30 || whole > 180) return `PACING "${value}" is not a rate a pacer fires at: 30 to 180`;
      out.pacing = whole;
    } else if (name === 'SpO₂' || name === 'SpO2') {
      const m = /^(\d{1,3})%?$/.exec(value);
      if (!m || Number(m[1]) > 100)
        return `${name} "${value}" is not a percentage alone: a monitor can't tell air from oxygen, so say that in the story`;
      out.spo2 = Number(m[1]);
    } else if (name === 'BP') {
      const m = /^(\d{2,3})\/(\d{2,3})$/.exec(value);
      if (!m || Number(m[1]) <= Number(m[2])) return `BP "${value}" is not systolic/diastolic: 104/62`;
      out.bp = [Number(m[1]), Number(m[2])];
    } else return `"${name}" is not one of: ECG, HR, SpO₂, BP, RR, CO₂, CPR, PACING`;
  }
  if (out.pacing && !out.ecg) return 'PACING draws its spikes on the ECG: give one';
  if (out.co2 && !out.rr && (out.co2.kPa || out.co2.pattern === 'fading')) return 'CO₂ comes breath by breath: give the RR too';
  return out;
}

/** `coag-cascade warfarin` → its id and step (null: the first step). */
export function parseVisualArg(arg: string): { id: string; step: string | null } {
  const [id, step] = arg.split(' ');
  return { id: id!, step: step ?? null };
}

/** `Apixaban, 2.5 mg twice a day` → { drug: 'Apixaban', dose: '2.5 mg twice a day' }. */
export function parseMedicineArg(arg: string): { drug: string; dose: string | null } {
  const comma = arg.indexOf(',');
  if (comma === -1) return { drug: arg.trim(), dose: null };
  return { drug: arg.slice(0, comma).trim(), dose: arg.slice(comma + 1).trim() || null };
}

/** Medicines are matched by name, ignoring case and spacing: `# stop: ibuprofen` stops "Ibuprofen". */
export const medicineKey = (drug: string) => drug.toLowerCase().replace(/\s+/g, ' ').trim();
