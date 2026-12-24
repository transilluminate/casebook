/** Aliases for renamed pathways: an old link leads somewhere, and never takes a live page's place. */
import { expect, it } from 'vitest';
import { sandbox } from '../helpers.ts';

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
