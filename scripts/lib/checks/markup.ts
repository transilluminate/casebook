import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { strayMarks } from '../../../engine/src/player/markup.ts';
import type { Library } from './context.ts';

/** Inline markup, **bold** and *italic*, in story lines, captions, pearls and takeaways. */
export function checkMarkup(lib: Library) {
  const { root, problems, read } = lib;
  const walk = (dir: string, ext: string): string[] =>
    !existsSync(join(root, dir))
      ? []
      : readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) =>
          e.isDirectory()
            ? e.name === 'reports' || e.name === 'prescriptions'
              ? []
              : walk(`${dir}/${e.name}`, ext)
            : e.name.endsWith(ext)
              ? [`${dir}/${e.name}`]
              : [],
        );
  const files = [
    ...walk('content/cases', '.ink'),
    ...walk('content/pearls', '.yaml'),
    ...walk('content/visuals', '.yaml'),
    ...walk('pathways', '.yaml'),
  ];
  for (const file of files) {
    read(file)
      .split('\n')
      .forEach((text, i) => {
        const line = text.trim();
        if (line.startsWith('//') || line.startsWith('#') || !strayMarks(line)) return;
        problems.warn({
          code: 'stray-markup',
          file,
          line: i + 1,
          message: 'a ** here is not closed, so it will show as typed',
          fix: 'close it with no space inside: api**Xa**ban for bold, *word* or _word_ for italic',
        });
      });
  }
}
