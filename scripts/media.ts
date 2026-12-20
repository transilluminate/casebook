/**
 * `pnpm media`: bring an image into content/media/, with where it came from.
 *
 *   pnpm media add <file> --from <url> --id <id> --subject <subject> [--author <name>] [--rid <n>]
 *       Copies a file you saved from your browser (a PNG or JPEG) into content/media/<subject>/<id>/, and writes its
 *       media.yaml: the source (worked out from the URL: radiopaedia or wikimedia-commons), its licence, its checksum
 *       and today's date. Fill in the title, alt text, author and marks after; pnpm check says what is missing.
 *   pnpm media add <file> --own --id <id> --subject <subject> --author <name>
 *       The same, for an image drawn for Casebook.
 *   pnpm media hash <id>
 *       Prints the image's sha256, for media.yaml after the image has changed (check its marks first).
 *
 * Images are saved by hand, never fetched: some sources (Radiopaedia) turn scripts away, and a person choosing the
 * image is the point. Only allowlisted sources and licences pass pnpm check (scripts/lib/media.ts).
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stringify } from 'yaml';
import { MEDIA, SOURCES, imageSize, sha256 } from './lib/media.ts';
import { todayIso } from './lib/content.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const [command, ...rest] = process.argv.slice(2);
const usage = () => {
  console.log(
    readFileSync(fileURLToPath(import.meta.url), 'utf8')
      .split('*/')[0]!
      .replace(/^\/\*\*|^ \* ?/gm, ''),
  );
  process.exit(1);
};
const flag = (name: string) => {
  const i = rest.indexOf(`--${name}`);
  return i < 0 ? undefined : rest[i + 1];
};
const fail = (message: string): never => {
  console.error(message);
  process.exit(1);
};
const kebab = /^[a-z0-9]+(-[a-z0-9]+)*$/;

if (command === 'hash') {
  const id = rest[0] ?? usage();
  const hit = (() => {
    for (const subject of existsSync(join(root, MEDIA)) ? readdirSafe(join(root, MEDIA)) : []) {
      const dir = join(root, MEDIA, subject, id!);
      if (existsSync(join(dir, 'media.yaml'))) return dir;
    }
    return null;
  })();
  if (!hit) fail(`No image "${id}" in ${MEDIA}/.`);
  const file = /^file:\s*(\S+)/m.exec(readFileSync(join(hit!, 'media.yaml'), 'utf8'))?.[1];
  if (!file) fail('Its media.yaml has no file:.');
  console.log(sha256(readFileSync(join(hit!, file!))));
} else if (command === 'add') {
  const from = rest[0];
  if (!from || from.startsWith('--')) usage();
  const path = from!.replace(/^~(?=\/)/, process.env.HOME ?? '~');
  if (!existsSync(path)) fail(`No file at ${path}.`);
  const buf = readFileSync(path);
  if (!imageSize(buf)) fail(`${basename(path)} is not a PNG or JPEG.`);
  const id = flag('id') ?? fail('Give it an id: --id ct-subdural (kebab-case, unique across content/media/).');
  const subject = flag('subject') ?? fail('Give it a subject folder: --subject head');
  if (!kebab.test(id!) || !kebab.test(subject!)) fail('The id and subject are kebab-case, e.g. ct-subdural, head.');
  const own = rest.includes('--own');
  const url = flag('from');
  if (!own && !url) fail('Say where it came from: --from <the page you saved it from>, or --own if drawn for Casebook.');
  const host = url ? new URL(url).hostname.replace(/^www\./, '') : null;
  const site = own
    ? 'own'
    : ((Object.entries(SOURCES).find(([, s]) => s.host === host)?.[0] as keyof typeof SOURCES | undefined) ??
      fail(
        `${host} is not an allowlisted source: ${Object.values(SOURCES)
          .flatMap((s) => (s.host ? [s.host] : []))
          .join(', ')}.`,
      ));
  const dir = join(root, MEDIA, subject!, id!);
  if (existsSync(dir)) fail(`${MEDIA}/${subject}/${id}/ already exists.`);
  mkdirSync(dir, { recursive: true });
  const name = `image${extname(path).toLowerCase().replace('.jpeg', '.jpg')}`;
  copyFileSync(path, join(dir, name));
  const licences = SOURCES[site].licences;
  const rid = flag('rid');
  const yaml = {
    title: 'What it is, e.g. CT head without contrast, axial slice',
    alt: 'What it shows, for anyone who can’t see it',
    file: name,
    sha256: sha256(buf),
    source: {
      site,
      ...(url ? { url } : {}),
      author: flag('author') ?? 'As the source credits them',
      ...(rid ? { rid: Number(rid) } : {}),
      saved: todayIso(),
    },
    licence: licences.length === 1 ? licences[0] : `one of: ${licences.join(', ')}`,
    layers: [{ id: 'findings', label: 'Findings', marks: [] }],
  };
  writeFileSync(join(dir, 'media.yaml'), stringify(yaml));
  console.log(
    `Saved ${MEDIA}/${subject}/${id}/. Fill in its media.yaml (title, alt, author${site === 'radiopaedia' && !rid ? ', rid' : ''}, marks), then pnpm check.`,
  );
} else usage();

function readdirSafe(dir: string): string[] {
  try {
    return readdirSync(dir);
  } catch {
    return [];
  }
}
