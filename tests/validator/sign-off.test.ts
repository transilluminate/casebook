/** Signing off a dose: pnpm sign-off, what pnpm check makes of it, and what a published case needs. */
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import type { FormularyIndex, FormularyMedicine } from '../../engine/src/manifest.ts';
import { buildContent } from '../../scripts/lib/build-content.ts';
import { checkContent } from '../../scripts/lib/content.ts';
import { regimenVersion } from '../../scripts/lib/medicines.ts';
import { signOff } from '../../scripts/lib/sign-off.ts';
import { theCase } from '../cases.ts';
import { codes, sandbox, repo } from './helpers.ts';

const file = (id: string) => `content/formulary/medicines/${id}.yaml`;
const ON = '2026-12-31';
type Box = ReturnType<typeof sandbox>;
const versionOf = (s: Box, id: string, regimen: string) => {
  const { medicine } = checkContent(s.root).content.medicines.get(id)!;
  return regimenVersion(
    medicine,
    medicine.regimens.find((r) => r.id === regimen)!,
  );
};
const sign = (s: Box, id: string, regimen: string) => signOff(s.root, `${id}/${regimen}`, versionOf(s, id, regimen), 'AB', ON);
const page = (s: Box, id: string) => {
  const { files } = buildContent(checkContent(s.root, { today: '2027-01-01' }).content, { drafts: true });
  return {
    medicine: JSON.parse(files.get(`formulary/${id}.json`)!) as FormularyMedicine,
    listed: (JSON.parse(files.get('formulary.json')!) as FormularyIndex).medicines.find((m) => m.id === id)!,
  };
};

describe('pnpm sign-off', () => {
  it('adds one line under the indication, and leaves the rest of the file as it was', () => {
    const s = sandbox({ formulary: true });
    const was = s.read(file('aspirin')).split('\n');
    const { regimens } = checkContent(s.root).content.medicines.get('aspirin')!.medicine;
    const { id } = regimens.at(-1)!;
    const version = versionOf(s, 'aspirin', id);
    expect(sign(s, 'aspirin', id)).toContain('Aspirin');
    const now = s.read(file('aspirin')).split('\n');
    const at = now.indexOf(`  - id: ${id}`) + 1;
    expect(now[at]).toBe(`    signed_off: { by: AB, on: ${ON}, version: '${version}' }`);
    expect(now.toSpliced(at, 1)).toEqual(was);
    // Again, by someone else: theirs takes its place.
    signOff(s.root, `aspirin/${id}`, version, 'octocat', ON);
    expect(s.read(file('aspirin')).match(/signed_off:/g)).toHaveLength(1);
    expect(codes(s.check())).toEqual([]);
    expect(codes(s.check(), 'warning')).not.toContain('sign-off');
  });

  it('can find every indication there is', () => {
    const s = sandbox({ formulary: true });
    const regimens = () =>
      [...checkContent(s.root).content.medicines].flatMap(([id, { medicine: m }]) => m.regimens.map((r) => ({ id, m, r })));
    for (const { id, m, r } of regimens()) signOff(s.root, `${id}/${r.id}`, regimenVersion(m, r), 'AB', ON);
    expect(regimens().filter(({ r }) => !r.signed_off)).toEqual([]);
  });

  it.each([
    ['a dose that has changed since', ['apixaban/af', '00000000', 'AB'], /has changed since they read it/],
    ['a medicine there isn’t', ['moonshine/af', '00000000', 'AB'], /no medicine called "moonshine"/],
    ['a path', ['../../refs/x/af', '00000000', 'AB'], /no medicine called/],
    ['an indication there isn’t', ['apixaban/gout', '00000000', 'AB'], /use one of af/],
    ['a name', ['apixaban/af', '00000000', 'A Clinician'], /initials or a GitHub username/],
  ])('refuses %s, and writes nothing', (_, [what, version, by], message) => {
    const s = sandbox({ formulary: true });
    const was = s.read(file('apixaban'));
    expect(() => signOff(s.root, what!, version!, by!, ON)).toThrow(message);
    expect(s.read(file('apixaban'))).toBe(was);
  });

  it('says how it is used', () => {
    expect(() => execFileSync('pnpm', ['-s', 'sign-off'], { cwd: repo, stdio: 'pipe' })).toThrow(/usage: pnpm sign-off/);
  });
});

describe('a signed-off dose', () => {
  it('is shown as signed off, by whom and when, until it changes', () => {
    const s = sandbox({ formulary: true });
    expect(page(s, 'apixaban').medicine.regimens[0]!.signed_off).toBeNull();
    sign(s, 'apixaban', 'af');
    expect(page(s, 'apixaban').medicine.regimens[0]!.signed_off).toEqual({ by: 'AB', on: ON, current: true });
    expect(page(s, 'apixaban').listed.indications[0]!.signed_off).toBe(true);

    s.edit(file('apixaban'), 'under: 30', 'under: 25');
    expect(page(s, 'apixaban').medicine.regimens[0]!.signed_off).toMatchObject({ current: false });
    expect(page(s, 'apixaban').listed.indications[0]!.signed_off).toBe(false);
    expect(s.check().list.filter((p) => p.code === 'sign-off')).toMatchObject([
      { level: 'warning', file: file('apixaban'), message: '"af" has changed since AB signed it off' },
    ]);
  });

  it('is needed for every indication of a published medicine', () => {
    const s = sandbox({ formulary: true });
    const publish = s
      .read(file('apixaban'))
      .replace(/^# UNREVIEWED.*\n/, '')
      .replace('status: review\nreviewer: null\nreviewed_on: null', `status: published\nreviewer: someone\nreviewed_on: ${ON}`);
    s.write(file('apixaban'), publish);
    expect(s.check().errors).toMatchObject([
      { code: 'sign-off', message: expect.stringContaining('nobody has signed off "af"') },
    ]);
    sign(s, 'apixaban', 'af');
    expect(codes(s.check())).toEqual([]);
    s.edit(file('apixaban'), 'under: 30', 'under: 25');
    expect(codes(s.check())).toEqual(['sign-off']);
  });

  it('can’t have been signed off in the future', () => {
    const s = sandbox({ formulary: true });
    signOff(s.root, 'apixaban/af', versionOf(s, 'apixaban', 'af'), 'AB', '2062-01-01');
    expect(codes(s.check())).toEqual(['reviewed-in-future']);
  });
});

it('a published case needs the doses it judges by signed off, not its medicines’ other indications', () => {
  const s = sandbox({ formulary: true });
  s.edit(`${theCase('analgesia-order').dir}/case.yaml`, 'status: draft', 'status: published');
  s.edit(`${theCase('analgesia-order').dir}/case.yaml`, 'reviewer: null', 'reviewer: someone');
  s.edit(`${theCase('analgesia-order').dir}/case.yaml`, 'reviewed_on: null', `reviewed_on: ${ON}`);
  const found = () => checkContent(s.root, { today: '2027-01-01' }).problems.list.filter((p) => p.code === 'medicine-status');
  const drafts = ['paracetamol', 'ibuprofen', 'naproxen'];
  expect(found().map((p) => p.message)).toEqual([
    ...['Paracetamol', 'Ibuprofen', 'Naproxen'].map((m) => `this published case uses ${m}, whose doses are still draft`),
    'this published case judges Co-codamol by "pain", which nobody has signed off as it is now',
  ]);
  for (const id of drafts) s.edit(file(id), 'status: draft', 'status: review');
  expect(found()[0]!.message).toBe('this published case judges Paracetamol by "pain", which nobody has signed off as it is now');
  // Paracetamol gets a second indication that nobody signs off.
  s.edit(file('paracetamol'), /^ready_made:/m, `${another(s.read(file('paracetamol')))}ready_made:`);
  for (const id of [...drafts, 'co-codamol']) sign(s, id, 'pain');
  expect(found()).toEqual([]);
  s.edit(file('paracetamol'), /max: \d+, unit: mg/, 'max: 1, unit: mg');
  expect(found().map((p) => p.message)).toEqual([expect.stringContaining('judges Paracetamol by "pain"')]);
});

/** A medicine's first regimen again, under another id. */
const another = (yaml: string) => {
  const [regimen] = /^ {2}- id: pain\n(?: {4,}.*\n)*/m.exec(yaml)!;
  return regimen.replace('id: pain', 'id: fever');
};
