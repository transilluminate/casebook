/** The files cases share: references by topic, visuals by subject, each id used once. */
import { expect, it } from 'vitest';
import { DEMO, codes, sandbox } from '../helpers.ts';

it('rejects a reference that is not in content/refs/', () => {
  const s = sandbox();
  s.edit(`${DEMO}/case.yaml`, 'refs: []', 'refs: [bnf-everything]');
  expect(codes(s.check())).toEqual(['missing-ref']);
});

it('takes only a web page as a link, never a script or a file', () => {
  const REFS = 'content/refs/general.yaml';
  for (const url of ['javascript:alert(1)', 'file:///etc/hosts', 'data:text/html,hello', 'www.example.org']) {
    const s = sandbox();
    s.edit(REFS, /url: .*/, `url: "${url}"`);
    expect(s.check().errors.find((p) => p.file === REFS)?.message, url).toContain('use a web address, starting https://');
  }
});

it('keeps reference ids unique across content/refs/, and turns away the old single file', () => {
  const s = sandbox();
  s.write('content/refs/kitchen.yaml', s.read('content/refs/general.yaml'));
  const dup = s.check().errors.filter((p) => p.code === 'duplicate-ref');
  expect(dup[0]).toMatchObject({ file: 'content/refs/kitchen.yaml', message: expect.stringContaining('general.yaml') });

  const t = sandbox();
  t.write('content/refs.yaml', 'old-ref:\n  title: Old\n  url: https://example.org\n  last_checked: null\n');
  expect(codes(t.check())).toEqual(['refs-moved']);
});

it('warns about an unchecked reference only once a published case cites it', () => {
  // A ref of its own, so a real one being checked doesn't break this.
  const s = sandbox();
  s.write(
    'content/refs/sandbox.yaml',
    'never-checked:\n  title: Never checked\n  url: https://example.org\n  last_checked: null\n',
  );
  const unchecked = () => s.check().warnings.filter((w) => w.code === 'ref-unchecked');
  expect(unchecked()).toEqual([]);
  s.edit(`${DEMO}/case.yaml`, 'refs: []', 'refs: [never-checked]');
  expect(unchecked()).toMatchObject([{ file: 'content/refs/sandbox.yaml' }]);
});

it('keeps visuals in subject folders, with ids unique across them', () => {
  const s = sandbox();
  s.write('content/visuals/brew.yaml', s.read('content/visuals/demo/brew.yaml'));
  s.write('content/visuals/principles/brew.yaml', s.read('content/visuals/demo/brew.yaml'));
  expect(s.check().errors.map((p) => [p.code, p.file])).toEqual([
    ['visual-folder', 'content/visuals/brew.yaml'],
    ['visual-id', 'content/visuals/principles/brew.yaml'],
  ]);
});

it('rejects a visual whose arrows name a node that is not there, at its line', () => {
  const s = sandbox();
  s.edit('content/visuals/demo/brew.yaml', '  - pump -> coffee', '  - pump -> cofee');
  expect(s.check().errors).toMatchObject([
    { code: 'visual', file: 'content/visuals/demo/brew.yaml', line: s.line('content/visuals/demo/brew.yaml', 'cofee') },
  ]);
});
