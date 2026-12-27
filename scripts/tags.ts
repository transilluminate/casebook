/** `pnpm tags`: every Ink tag the player understands, read from engine/src/tags.ts. */
import { CO2_PATTERNS, TAGS, type ArgKind, type Placement, type TagSpec } from '../engine/src/tags.ts';

const WHERE: Record<Placement, string> = {
  any: 'on its own line (applies to the next line) or at the end of a line',
  'line-end': 'at the end of the line it belongs to',
  choice: "inside a choice's [square brackets]",
};

const describe = (a: ArgKind): string => {
  switch (a.kind) {
    case 'none':
      return '(no argument)';
    case 'id':
      return a.resolves
        ? `id from ${{ aside: 'content/asides/', pearl: 'content/pearls/', ref: 'content/refs/', speaker: 'speakers: in case.yaml', report: "the case's reports/ folder", prescription: "the case's prescriptions/ folder", pick: 'picks: in case.yaml, or a patient list in sources/', quiz: 'quizzes: in case.yaml', list: "the case's sources/ folder", image: 'content/media/', ecg: 'content/media/ecg/', differential: 'differentials: in case.yaml' }[a.resolves]}`
        : 'kebab-case id';
    case 'enum':
      return a.values.join(' | ');
    case 'visual':
      return 'visual id from content/visuals/<subject>/ (pnpm visuals lists them), then optionally a step id';
    case 'text':
      return 'free text';
    case 'pairs':
      return 'name value; name value';
    case 'bedside':
      return `ECG <ecg or rhythm id>; HR n; SpO₂ n or none; BP n/n; RR n; CO₂ kPa [${CO2_PATTERNS.slice(1).join(' | ')}]; CPR on (any may be left out)`;
    case 'medicine':
      return {
        none: "a medicine's name (on the list in case.yaml, or started earlier)",
        optional: "a medicine's name, then optionally a comma and its dose",
        required: "a medicine's name, a comma, then its new dose",
      }[a.dose];
  }
};

for (const [name, spec] of Object.entries(TAGS) as [string, TagSpec][]) {
  console.log(`# ${name}: ${spec.description}`);
  console.log(`    example:  ${spec.example}`);
  console.log(`    argument: ${describe(spec.arg)}`);
  console.log(`    where:    ${WHERE[spec.placement]}\n`);
}
console.log(
  'Text: **bold** (also inside a word: api**xa**ban), *italic* or _italic_ (start a line with _), and lists as "\\- item"\n' +
    'lines in Ink. How to mark up text and build a diagram: docs/new-topic/writing.md',
);
