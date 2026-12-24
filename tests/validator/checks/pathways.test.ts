/** Pathways: the cases they may list, and takeaways short enough to remember. */
import { expect, it } from 'vitest';
import { codes, sandbox } from '../helpers.ts';

it('checks a pathway’s takeaways: known references, one line each, and not too many', () => {
  const s = sandbox();
  const many = Array.from({ length: 8 }, (_, i) => `  - text: Rule ${i + 1}.\n`).join('');
  s.write(
    'pathways/demo/try.yaml',
    `title: Try\nsummary: To try.\nstatus: draft\ncases:\n  - decaf\ntakeaways:\n  - text: ${'Long. '.repeat(30)}\n    refs: [no-such-ref]\n${many}`,
  );
  const p = s.check();
  expect(p.errors.find((e) => e.code === 'missing-ref')).toMatchObject({ file: 'pathways/demo/try.yaml', line: 7 });
  expect(p.warnings.find((w) => w.code === 'takeaway-long')).toMatchObject({ line: 7 });
  expect(p.warnings.find((w) => w.code === 'takeaways-many')).toMatchObject({ line: 6 });
});

it('rejects a review pathway that lists a draft, since a review pathway deploys', () => {
  const s = sandbox();
  s.write('pathways/demo/try.yaml', 'title: Try\nsummary: To try.\nstatus: review\ncases:\n  - decaf\n');
  const p = s.check().errors.find((e) => e.code === 'pathway-draft-case')!;
  expect(p).toMatchObject({ file: 'pathways/demo/try.yaml', line: 5 });
  expect(p.fix).toContain('status: review');
});

it('rejects a published pathway that lists a case which is not published', () => {
  const s = sandbox();
  s.edit('pathways/demo/hello.yaml', '  - coffee-machine', '  - coffee-machine\n  - decaf');
  const [p] = s.check().errors;
  expect(p).toMatchObject({
    code: 'pathway-unpublished-case',
    file: 'pathways/demo/hello.yaml',
    line: s.line('pathways/demo/hello.yaml', '- decaf'),
  });
  expect(p!.fix).toContain('status: published');
});

it('allows a draft pathway to list draft cases', () => {
  const s = sandbox();
  s.edit('pathways/demo/hello.yaml', 'status: published', 'status: draft');
  s.edit('pathways/demo/hello.yaml', '  - coffee-machine', '  - coffee-machine\n  - decaf');
  expect(codes(s.check())).toEqual([]);
});

it('rejects a pathway listing a case that does not exist', () => {
  const s = sandbox();
  s.edit('pathways/demo/hello.yaml', '  - coffee-machine', '  - coffee-machine\n  - tea-urn');
  expect(codes(s.check())).toEqual(['unknown-case']);
});
