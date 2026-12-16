/** `pnpm tags`: every Ink tag the player understands, read from engine/src/tags.ts. */
import { TAGS, type ArgKind, type TagSpec } from '../engine/src/tags.ts';

const describe = (a: ArgKind): string => {
  switch (a.kind) {
    case 'none':
      return '(no argument)';
    case 'id':
      return a.resolves
        ? `id from ${{ aside: 'content/asides/', pearl: 'content/pearls/', ref: 'content/refs.yaml' }[a.resolves]}`
        : 'kebab-case id';
    case 'enum':
      return a.values.join(' | ');
    case 'text':
      return 'free text';
    case 'pairs':
      return 'name value; name value';
  }
};

for (const spec of Object.values(TAGS) as TagSpec[]) {
  console.log(`${spec.example.padEnd(36)} ${spec.description}\n${''.padEnd(36)} argument: ${describe(spec.arg)}\n`);
}
