/** The visuals catalogue behind `pnpm visuals` and the drafts gallery (scripts/lib/catalogue.ts). */
import { describe, expect, it } from 'vitest';
import { catalogue } from '../../scripts/lib/catalogue.ts';
import { checkContent } from '../../scripts/lib/content.ts';
import { COFFEE } from '../cases.ts';
import { sandbox } from './helpers.ts';

describe('the visuals catalogue', () => {
  it('lists every visual by subject, with its steps and the cases that show it', () => {
    const entries = catalogue(checkContent(sandbox().root).content);
    expect(entries.map((e) => e.subject)).toEqual([...entries.map((e) => e.subject)].sort());
    expect(entries.find((e) => e.id === 'thermostat')).toMatchObject({
      subject: 'demo',
      file: 'content/visuals/demo/thermostat.yaml',
      kind: 'loop',
      steps: ['working', 'scaled'],
      usedBy: [COFFEE.folder],
    });
  });

  it('narrows to entries matching every word, in id, subject, kind or title', () => {
    const content = checkContent(sandbox().root).content;
    expect(catalogue(content, 'demo loop').map((e) => e.id)).toEqual(['thermostat']);
    expect(catalogue(content, 'nothing-like-this')).toEqual([]);
  });
});
