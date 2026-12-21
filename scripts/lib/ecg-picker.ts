/**
 * The ECG picker's data, for the drafts server only (engine/src/EcgPicker.tsx): PTB-XL's statements, a search over its
 * index, and one record's trace. Everything comes from .sources/ptb-xl/ (scripts/lib/ptbxl.ts); nothing here deploys.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { PickerRecord, PickerSearch, PickerStatement } from '../../engine/src/manifest.ts';
import { QUALITY, downsample, loadPtbxl, ptbxlSignal, search, type Quality } from './ptbxl.ts';

/** At most this many records a page of results. */
export const PAGE = 40;

export function ecgPicker(root: string, base: string) {
  const prefix = `${base}__ecg/`;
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
      // The first request downloads the index (6.6 MB), so it can take a few seconds; after that it is in memory.
      const { records, statements } = await loadPtbxl(root);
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
        const found = search(records, statements, {
          code: q.get('code') ?? '',
          human: q.get('human') === '1',
          certain: q.get('certain') === '1',
          clean,
        });
        const from = Math.max(0, Number(q.get('from') ?? 0) || 0);
        const page: PickerRecord[] = found.slice(from, from + PAGE).map((r) => ({
          id: r.id,
          age: r.age,
          sex: r.sex,
          statements: Object.entries(r.statements).map(([code, likelihood]) => ({ code, likelihood })),
          human: r.human,
          secondOpinion: r.secondOpinion,
          quality: r.quality,
        }));
        const body: PickerSearch = { total: found.length, from, records: page };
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
