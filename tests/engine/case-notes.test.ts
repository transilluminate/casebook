/** What the case notes hold: what was found out and shown, and the medicines as the story leaves them. */
import { describe, expect, it } from 'vitest';
import { deriveNotes } from '../../engine/src/player/case-notes.ts';
import type { Passage } from '../../engine/src/player/game.ts';
import { parseTag, type ParsedTag } from '../../engine/src/tags.ts';

describe('what was found and shown', () => {
  it('keeps each ECG and image shown, once, in the order shown, to open again from the notes', () => {
    const shown = (...tags: [string, string][]): Passage => ({
      lines: [{ text: '', tags: tags.map(([name, arg]) => ({ name, arg }) as Passage['lines'][number]['tags'][number]) }],
      choices: [],
      snapshot: '',
    });
    const notes = deriveNotes([shown(['ecg', 'ecg-af'], ['image', 'ct-head']), shown(['ecg', 'ecg-af'], ['monitor', 'ecg-svt'])]);
    expect(notes.seen).toEqual([
      { kind: 'ecg', id: 'ecg-af' },
      { kind: 'image', id: 'ct-head' },
    ]);
  });

  it('notes each thing found out under History, once, in the order found', () => {
    const said = (...history: string[]): Passage => ({
      lines: [{ text: '', tags: history.map((arg) => ({ name: 'history' as const, arg })) }],
      choices: [],
      snapshot: '',
    });
    const notes = deriveNotes([said('High blood pressure, for years'), said('No stroke', 'High blood pressure, for years')]);
    expect(notes.history).toEqual([
      { text: 'High blood pressure, for years', changedIn: 0 },
      { text: 'No stroke', changedIn: 1 },
    ]);
  });
});

describe('the medicines list', () => {
  const record = [
    { drug: 'Apixaban', dose: '5 mg twice a day' },
    { drug: 'Ramipril', dose: '5 mg once a day', for: 'Blood pressure' },
    { drug: 'Ibuprofen', dose: '400 mg when needed' },
  ];
  /** One passage per group of tags, as if each came after a choice. */
  const passages = (...steps: string[][]): Passage[] =>
    steps.map((tags) => ({
      lines: [{ text: '…', tags: tags.map((t) => (parseTag(t) as { tag: ParsedTag }).tag) }],
      choices: [],
      snapshot: '',
    }));
  const show = (notes: ReturnType<typeof deriveNotes>) => notes.medicines.map((m) => [m.drug, m.dose, m.status, m.was]);

  it('starts as the GP record', () => {
    expect(show(deriveNotes(passages([]), record))).toEqual([
      ['Apixaban', '5 mg twice a day', 'record', null],
      ['Ramipril', '5 mg once a day', 'record', null],
      ['Ibuprofen', '400 mg when needed', 'record', null],
    ]);
  });

  it('keeps the record, its allergies and reports out of the notes until the learner opens them', () => {
    const story = passages(['report: bloods', 'stop: ibuprofen'], ['labs: eGFR 40'], ['report: ecg']);
    const results = (id: string) => (id === 'bloods' ? [{ name: 'eGFR', value: '33', was: '68', flag: null }] : []);
    const unopened = deriveNotes(story, record, { record: false, reports: new Set(), results });
    expect(show(unopened)).toEqual([['Ibuprofen', '400 mg when needed', 'stopped', null]]); // only what changed
    expect(unopened.recordSeen).toBe(false);
    expect(unopened.reports).toEqual([]);
    expect(unopened.labs.map((r) => [r.name, r.value, r.history])).toEqual([['eGFR', '40', []]]); // told by the story

    const opened = deriveNotes(story, record, { record: true, reports: new Set(['bloods']), results });
    expect(show(opened)).toHaveLength(3);
    expect(opened.recordSeen).toBe(true);
    expect(opened.reports).toEqual(['bloods']);
    expect(opened.labs.map((r) => [r.name, r.value, r.history])).toEqual([['eGFR', '40', ['68', '33']]]);
  });

  it('applies the story’s changes in order, matching names whatever their case', () => {
    const notes = deriveNotes(
      passages(
        ['hold: ramipril', 'stop: IBUPROFEN'],
        ['change: apixaban, 2.5 mg twice a day', 'start: Paracetamol, 1 g four times a day'],
      ),
      record,
    );
    expect(show(notes)).toEqual([
      ['Apixaban', '2.5 mg twice a day', 'changed', '5 mg twice a day'],
      ['Ramipril', '5 mg once a day', 'held', null],
      ['Ibuprofen', '400 mg when needed', 'stopped', null],
      ['Paracetamol', '1 g four times a day', 'new', null],
    ]);
    expect(notes.medicines.map((m) => m.changedIn)).toEqual([1, 0, 0, 1]);
  });

  it('restarts a held medicine by name, and forgets a change that went back', () => {
    const notes = deriveNotes(
      passages(
        ['hold: ramipril', 'change: apixaban, 2.5 mg twice a day'],
        ['start: ramipril', 'change: apixaban, 5 mg twice a day'],
      ),
      record,
    );
    expect(show(notes).slice(0, 2)).toEqual([
      ['Apixaban', '5 mg twice a day', 'record', null],
      ['Ramipril', '5 mg once a day', 'restarted', null],
    ]);
  });
});
