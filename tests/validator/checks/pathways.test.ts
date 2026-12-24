/** Pathways: the cases they may list, and takeaways short enough to remember. */
import { expect, it } from 'vitest';
import { codes, sandbox } from '../helpers.ts';
import { COFFEE, DECAF } from '../../cases.ts';

it('checks a pathway’s takeaways: known references, one line each, and not too many', () => {
  const s = sandbox();
  const many = Array.from({ length: 8 }, (_, i) => `  - text: Rule ${i + 1}.\n`).join('');
  s.write(
    'pathways/demo/try.yaml',
    `title: Try\nsummary: To try.\nstatus: draft\ncases:\n  - ${DECAF.folder}\ntakeaways:\n  - text: ${'Long. '.repeat(30)}\n    refs: [no-such-ref]\n${many}`,
  );
  const p = s.check();
  expect(p.errors.find((e) => e.code === 'missing-ref')).toMatchObject({ file: 'pathways/demo/try.yaml', line: 7 });
  expect(p.warnings.find((w) => w.code === 'takeaway-long')).toMatchObject({ line: 7 });
  expect(p.warnings.find((w) => w.code === 'takeaways-many')).toMatchObject({ line: 6 });
});

it('rejects a review pathway that lists a draft, since a review pathway deploys', () => {
  const s = sandbox();
  s.write('pathways/demo/try.yaml', `title: Try\nsummary: To try.\nstatus: review\ncases:\n  - ${DECAF.folder}\n`);
  const p = s.check().errors.find((e) => e.code === 'pathway-draft-case')!;
  expect(p).toMatchObject({ file: 'pathways/demo/try.yaml', line: 5 });
  expect(p.fix).toContain('status: review');
});

it('rejects a published pathway that lists a case which is not published', () => {
  const s = sandbox();
  s.edit('pathways/demo/hello.yaml', `  - ${COFFEE.folder}`, `  - ${DECAF.folder}: [T1]\n  - ${COFFEE.folder}`);
  const [p] = s.check().errors;
  expect(p).toMatchObject({
    code: 'pathway-unpublished-case',
    file: 'pathways/demo/hello.yaml',
    line: s.line('pathways/demo/hello.yaml', DECAF.folder),
  });
  expect(p!.fix).toContain('status: published');
});

it('allows a draft pathway to list draft cases', () => {
  const s = sandbox();
  s.edit('pathways/demo/hello.yaml', 'status: published', 'status: draft');
  s.edit('pathways/demo/hello.yaml', `  - ${COFFEE.folder}`, `  - ${DECAF.folder}: [T1]\n  - ${COFFEE.folder}`);
  expect(codes(s.check())).toEqual([]);
});

it('rejects a pathway listing a case that does not exist', () => {
  const s = sandbox();
  s.edit('pathways/demo/hello.yaml', `  - ${COFFEE.folder}`, `  - 1234-tea-urn\n  - ${COFFEE.folder}`);
  expect(codes(s.check())).toEqual(['unknown-case']);
});

it('finds a case by its number, and says when the words beside it have fallen behind its folder', () => {
  const s = sandbox();
  s.edit('pathways/demo/hello.yaml', COFFEE.folder, `${COFFEE.id}-the-old-kettle`);
  expect(s.check().errors).toMatchObject([
    {
      code: 'case-words',
      line: s.line('pathways/demo/hello.yaml', 'the-old-kettle'),
      fix: expect.stringContaining(`list it as ${COFFEE.folder}`),
    },
  ]);
  // The number alone too: a list of numbers says nothing to whoever reads it.
  s.edit('pathways/demo/hello.yaml', `${COFFEE.id}-the-old-kettle`, COFFEE.id);
  expect(codes(s.check())).toEqual(['case-words']);
});
