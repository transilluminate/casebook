/**
 * Arrest rhythms for the bedside monitor, from PhysioNet's two open sets of them: real recordings, one lead. A 12-lead of
 * a cardiac arrest is not something anyone stops to take, so PTB-XL has none. Only pnpm media rhythm reads these; what is
 * downloaded goes in .sources/ (gitignored), and the site never contacts PhysioNet.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { download } from './ptbxl.ts';

export const RHYTHM_SITES = {
  vfdb: {
    name: 'MIT-BIH Malignant Ventricular Ectopy Database',
    page: 'https://physionet.org/content/vfdb/1.0.0/',
    files: 'https://physionet.org/files/vfdb/1.0.0/',
    by: 'Greenwald SD',
  },
  cudb: {
    name: 'CU Ventricular Tachyarrhythmia Database',
    page: 'https://physionet.org/content/cudb/1.0.0/',
    files: 'https://physionet.org/files/cudb/1.0.0/',
    by: 'Nolle FM, Badura FK, Catlett JM, Bowser RW, Sketch MH',
  },
} as const;
export type RhythmSite = keyof typeof RHYTHM_SITES;

async function rhythmFile(root: string, site: RhythmSite, name: string): Promise<Buffer> {
  const local = join(root, '.sources', site, name);
  if (existsSync(local)) return readFileSync(local);
  const buf = await download(RHYTHM_SITES[site].files + name);
  mkdirSync(dirname(local), { recursive: true });
  writeFileSync(local, buf);
  return buf;
}

/** A WFDB record in format 212 (two 12-bit samples in three bytes): its first signal, in microvolts. */
export function parse212(header: string, data: Buffer): { rate: number; samples: number[] } {
  const lines = header.split(/\r?\n/).filter((l) => l.trim() && !l.startsWith('#'));
  const [, signals, rate] = lines[0]!.trim().split(/\s+/).map(Number) as [number, number, number];
  const f = lines[1]!.trim().split(/\s+/);
  if (f[1] !== '212') throw new Error(`only WFDB format 212 is read, not ${f[1]}`);
  const gain = parseFloat(f[2]!) || 200;
  const zero = Number(f[4] ?? 0);
  const signed = (n: number) => (n > 2047 ? n - 4096 : n);
  const at = (i: number) => {
    const b = Math.floor(i / 2) * 3;
    return signed(i % 2 ? data[b + 2]! | ((data[b + 1]! & 0xf0) << 4) : data[b]! | ((data[b + 1]! & 0x0f) << 8));
  };
  const n = Math.floor((Math.floor(data.length / 3) * 2) / signals);
  return { rate, samples: Array.from({ length: n }, (_, i) => Math.round(((at(i * signals) - zero) / gain) * 1000)) };
}

/** The rhythm notes in a WFDB .atr file: when each begins, in samples, and what it says, e.g. VF, VT, ASYS. */
export function parseRhythmNotes(atr: Buffer): { at: number; says: string }[] {
  const out: { at: number; says: string }[] = [];
  let at = 0;
  for (let i = 0; i + 1 < atr.length; i += 2) {
    const word = atr.readUInt16LE(i);
    const kind = word >> 10;
    const n = word & 1023;
    if (word === 0) break;
    if (kind === 59) {
      // SKIP: a gap too long for ten bits, in the next four bytes, high half first.
      at += (atr.readUInt16LE(i + 2) << 16) | atr.readUInt16LE(i + 4);
      i += 4;
    } else if (kind === 63) {
      const says = atr
        .subarray(i + 2, i + 2 + n)
        .toString('latin1')
        .replace(/\0/g, '');
      if (says.startsWith('(')) out.push({ at, says: says.slice(1).trim() });
      i += n + (n % 2);
    } else if (kind < 59) {
      at += n;
      // 32 and 33: VF starts, VF ends.
      if (kind === 32) out.push({ at, says: 'VF' });
      if (kind === 33) out.push({ at, says: 'VF ends' });
    }
  }
  return out;
}

/** A monitor steadies a wandering baseline; so does this: slower than about a third of a cycle a second, forwards then back. */
export function steady(samples: number[], rate: number): number[] {
  const a = Math.exp((-2 * Math.PI * 0.35) / rate);
  const pass = (v: number[]) => {
    let slow = v[0] ?? 0;
    return v.map((s) => s - (slow = a * slow + (1 - a) * s));
  };
  return pass(pass(samples).reverse()).reverse();
}

/** How long the end of a strip takes to become the run-up to where it starts again, in seconds. */
const JOIN = 0.5;

/**
 * Where a strip can go round without a seam: from about `from` seconds, the pair of moments whose run-ups are most alike.
 * It ends at the second, blended over half a second into the first's run-up, so what follows the end is what follows
 * the first. Fibrillation has no beats to join at, so this is by shape alone.
 */
export function looped(samples: number[], rate: number, from: number): { samples: number[]; loopFrom: number } {
  const join = Math.round(JOIN * rate);
  const first = Math.max(join, Math.round(from * rate));
  const shortest = 3 * rate;
  if (samples.length < first + shortest + join) throw new Error('too short to loop: take at least 4 seconds after --loop');
  let best = { miss: Infinity, start: first, end: samples.length };
  for (let start = first; start <= Math.min(samples.length - shortest - 1, first + 3 * rate); start += 2)
    for (let end = Math.max(start + shortest, Math.floor(samples.length * 0.75)); end <= samples.length; end++) {
      let miss = 0;
      for (let i = 1; i <= join && miss < best.miss; i++) miss += (samples[start - i]! - samples[end - i]!) ** 2;
      if (miss < best.miss) best = { miss, start, end };
    }
  const out = samples.slice(0, best.end);
  for (let i = 1; i <= join; i++) {
    const w = (join - i) / join;
    out[best.end - i] = out[best.end - i]! * (1 - w) + samples[best.start - i]! * w;
  }
  return { samples: out.map(Math.round), loopFrom: best.start / rate };
}

/** Seconds either side of a clip, so steadying it has settled by its edges. */
const RUN_UP = 5;

/** A clip of a record, steadied and made to go round; and what the database calls it, at its start and from where it loops. */
export async function rhythmClip(root: string, site: RhythmSite, record: string, from: number, seconds: number, loop: number) {
  const [hea, dat, atr] = await Promise.all(['hea', 'dat', 'atr'].map((e) => rhythmFile(root, site, `${record}.${e}`)));
  const { rate, samples } = parse212(hea!.toString('utf8'), dat!);
  const before = Math.min(RUN_UP, from);
  const cut = samples.slice(Math.round((from - before) * rate), Math.round((from + seconds + RUN_UP) * rate));
  if (cut.length < (before + seconds) * rate) throw new Error(`${site}/${record} ends before ${from + seconds} s`);
  const clip = steady(cut, rate).slice(Math.round(before * rate), Math.round((before + seconds) * rate));
  const notes = parseRhythmNotes(atr!);
  const called = (s: number) => notes.findLast((n) => n.at <= s * rate)?.says ?? '(no label)';
  const ring = looped(clip, rate, loop);
  return { rate, ...ring, called: [called(from), called(from + ring.loopFrom)] as const };
}
