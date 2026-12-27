/**
 * The ECG picker's data, for the drafts server only (engine/src/pages/EcgPicker.tsx): PTB-XL's statements, a search over its
 * index, and one record's trace. Everything comes from .sources/ptb-xl/ (scripts/lib/ptbxl.ts); nothing here deploys.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { CaseEcg, PickerRecord, PickerSearch, PickerStatement, PickerUse } from '../../engine/src/manifest.ts';
import type { Content } from './loaded-content.ts';
import {
  MEASURES,
  QUALITY,
  downsample,
  loadMeasures,
  loadPtbxl,
  ptbxlSignal,
  search,
  type Measure,
  type Measures,
  type Quality,
} from './ptbxl.ts';

/** At most this many records a page of results. */
export const PAGE = 40;

/** `40-60`, `-50` or `480-` → [low, high], either end open. */
export function parseRange(text: string | null): [number | null, number | null] | null {
  const m = /^(\d*)-(\d*)$/.exec(text ?? '');
  if (!m || (!m[1] && !m[2])) return null;
  return [m[1] ? Number(m[1]) : null, m[2] ? Number(m[2]) : null];
}

/** PTB-XL record → the ECG Casebook has made of it, and the cases that show it (`# ecg: <id>`). */
export function ecgUsage(content: Pick<Content, 'ecgs' | 'cases'>): Map<number, PickerUse> {
  const out = new Map<number, PickerUse>();
  for (const [id, e] of content.ecgs) {
    if (e.record === null) continue;
    const cases = content.cases
      // Not in a comment: one commented out is not shown.
      .filter(
        (c) =>
          !c.isExample &&
          new RegExp(`#\\s*ecg:\\s*${id}(?![\\w-])`).test(c.inkSource.replace(/\/\*[\s\S]*?\*\/|(?<!:)\/\/.*$/gm, '')),
      )
      .map((c) => ({ id: c.id, title: c.meta?.title ?? c.id }));
    out.set(e.record, { id, cases });
  }
  return out;
}

/** `usage` says which records are already in Casebook; asked afresh for each search, as content changes. */
/** usage: which records Casebook has; ecgs: the ECGs brought in, as a case gets them (for the drafts' ECG view). */
export function ecgPicker(
  root: string,
  base: string,
  usage: () => Map<number, PickerUse> = () => new Map(),
  ecgs: () => Map<string, CaseEcg> = () => new Map(),
) {
  const prefix = `${base}__ecg/`;
  // Measurements come from an 89 MB file, read once: started on the first request, waited for only by a search that
  // filters on them.
  let measures: Map<number, Measures> | null = null;
  let measuring: Promise<Map<number, Measures>> | null = null;
  const measure = () =>
    (measuring ??= loadMeasures(root).then(
      (m) => (measures = m),
      (e: Error) => {
        measuring = null;
        throw e;
      },
    ));
  return async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const url = new URL(req.url ?? '', 'http://localhost');
    if (!url.pathname.startsWith(prefix)) return next();
    const send = (status: number, body: unknown) => {
      res.statusCode = status;
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Cache-Control', 'no-store');
      res.end(JSON.stringify(body));
    };
    try {
      const media = /^media\/([a-z0-9-]+)\.json$/.exec(url.pathname.slice(prefix.length));
      if (media) {
        const ecg = ecgs().get(media[1]!);
        return ecg ? send(200, ecg) : send(404, { error: `No ECG "${media[1]}" in content/media/: pnpm visuals lists them` });
      }
      // The first request downloads the index (6.6 MB), so it can take a few seconds; after that it is in memory.
      const { records, statements } = await loadPtbxl(root);
      void measure().catch(() => undefined);
      const path = url.pathname.slice(prefix.length);
      if (path === 'statements.json') {
        const count = new Map<string, number>();
        for (const r of records) for (const code of Object.keys(r.statements)) count.set(code, (count.get(code) ?? 0) + 1);
        const list: PickerStatement[] = statements.map((s) => ({ ...s, count: count.get(s.code) ?? 0 }));
        return send(200, list);
      }
      if (path === 'search.json') {
        const q = url.searchParams;
        const clean = (q.get('clean') ?? '').split(',').filter((x): x is Quality => (QUALITY as readonly string[]).includes(x));
        const ranges = Object.fromEntries(
          (Object.keys(MEASURES) as Measure[]).flatMap((k) => {
            const r = parseRange(q.get(k));
            return r ? [[k, r]] : [];
          }),
        );
        if (Object.keys(ranges).length) await measure();
        const found = search(
          records,
          statements,
          { code: q.get('code') ?? '', human: q.get('human') === '1', certain: q.get('certain') === '1', clean, ranges },
          measures ?? undefined,
        );
        const from = Math.max(0, Number(q.get('from') ?? 0) || 0);
        const used = usage();
        const page: PickerRecord[] = found.slice(from, from + PAGE).map((r) => ({
          id: r.id,
          age: r.age,
          sex: r.sex,
          statements: Object.entries(r.statements).map(([code, likelihood]) => ({ code, likelihood })),
          human: r.human,
          secondOpinion: r.secondOpinion,
          quality: r.quality,
          measures: measures?.get(r.id) ?? null,
          report: r.report,
          casebook: used.get(r.id) ?? null,
        }));
        const body: PickerSearch = { total: found.length, from, records: page, measured: measures !== null };
        return send(200, body);
      }
      const m = /^record\/(\d+)\.json$/.exec(path);
      if (m) {
        const record = records.find((r) => r.id === Number(m[1]));
        if (!record) return send(404, { error: `PTB-XL has no record ${m[1]}` });
        return send(200, downsample(await ptbxlSignal(root, record), 250));
      }
      return send(404, { error: 'not found' });
    } catch (e) {
      return send(502, { error: (e as Error).message });
    }
  };
}
