/** YAML that can't be read is a problem with a line and a fix, never a crash. */
import { expect, it } from 'vitest';
import { z } from 'zod';
import { Problems } from '../../scripts/lib/problems.ts';
import { parseYaml } from '../../scripts/lib/yaml.ts';

const read = (text: string) => {
  const problems = new Problems();
  const data = parseYaml('', 'pearl.yaml', z.looseObject({}), problems, undefined, text);
  return { data, errors: problems.errors };
};

it('says which line has the syntax error', () => {
  const { data, errors } = read('title: Clots\nfact: "never closed\n');
  expect(data).toBeNull();
  expect(errors[0]).toMatchObject({ code: 'yaml', line: expect.any(Number) });
  expect(read('title: Clots\nfact: one: two\n').errors[0]).toMatchObject({ code: 'yaml', line: 2 });
});

it.each(['*Stop* the warfarin', '*Stop*'])('reports %s without quotes, which YAML reads as something else', (fact) => {
  const { data, errors } = read(`title: Clots\nfact: ${fact}\n`);
  expect(data).toBeNull();
  expect(errors).toMatchObject([{ code: 'yaml', line: 2, fix: expect.stringContaining('quotes') }]);
});
