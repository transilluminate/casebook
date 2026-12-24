/** Aliases for renamed pathways: an old link leads somewhere, and never takes a live page's place. */
import { cpSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { codes, sandbox } from '../helpers.ts';
import { COFFEE, DECAF } from '../../cases.ts';

const alias = (from: string, to: string) => {
  const s = sandbox();
  s.edit('content/ids.yaml', 'pathways: {}', `pathways: { ${from}: ${to} }`);
  return s;
};

it('leads an old pathway to one that is there to see', () => {
  expect(alias('demo/old', 'demo/hello').check().errors).toEqual([]);
  const s = alias('demo/old', 'demo/hello');
  s.edit('pathways/demo/hello.yaml', 'status: published', 'status: draft');
  expect(s.check().errors).toContainEqual(
    expect.objectContaining({ code: 'alias', message: expect.stringContaining('"demo/hello" is a draft') }),
  );
});

it('can’t replace a live pathway, or be written as anything but course/topic', () => {
  expect(alias('demo/hello', 'demo/hello').check().errors).toMatchObject([
    { code: 'alias', message: expect.stringContaining('still a pathway') },
  ]);
  expect(alias('../../index', 'demo/hello').check().errors).toMatchObject([{ code: 'schema' }]);
});

it('rejects a published id missing from ids.yaml, and a published id that disappears', () => {
  const s = sandbox();
  s.edit('content/ids.yaml', new RegExp(`  - ${COFFEE.id} .*\\n`), '');
  expect(codes(s.check())).toEqual(['id-not-locked']);

  const t = sandbox();
  t.edit('content/ids.yaml', 'cases:\n', 'cases:\n  - 1234\n');
  expect(codes(t.check())).toEqual(['id-removed']);
  t.edit('content/ids.yaml', '  cases: #', `  cases:\n    1234: ${COFFEE.id} #`);
  expect(codes(t.check())).toEqual([]);
});

it('keeps the number of a case in review too, since colleagues have its link', () => {
  const s = sandbox();
  s.edit(`${DECAF.dir}/case.yaml`, 'status: draft ', 'status: review');
  expect(s.check().errors).toContainEqual(
    expect.objectContaining({ code: 'id-not-locked', message: expect.stringContaining(`${DECAF.folder} is in review`) }),
  );
});

it('lets two cases have the same words, never the same number', () => {
  const s = sandbox();
  const copy = (folder: string) =>
    cpSync(join(s.root, DECAF.dir), join(s.root, `content/cases/demo/${folder}`), { recursive: true });
  copy('1234-decaf');
  expect(codes(s.check())).toEqual([]);
  copy('1234-tea');
  expect(s.check().errors).toMatchObject([{ code: 'duplicate-id', message: expect.stringContaining('1234-decaf') }]);
});
