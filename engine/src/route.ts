/** Which page an address is (App.tsx shows it). Everything is relative to the site base (/casebook/ in production). */
import { casePagePath, pathwayPath } from './manifest.ts';

export const BASE = import.meta.env.BASE_URL;

export type Route =
  | { page: 'home' }
  | { page: 'accessibility' }
  | { page: 'about' }
  | { page: 'sources' }
  /** What is out for review, for colleagues: nothing links to it. */
  | { page: 'in-review' }
  /** The medicines Casebook judges orders by, for faculty: only the in-review page links to it. */
  | { page: 'formulary' }
  | { page: 'medicine'; id: string }
  /** A pathway (v1/<course>/<topic>/), or one case at its own address (its number). `path` is its page, for its files. */
  | { page: 'pathway' | 'case' | 'summary'; path: string }
  /** Drafts only: choosing an ECG from PTB-XL (pages/EcgPicker.tsx). */
  | { page: 'ecg-picker' }
  /** Drafts only: one ECG drawn with all its marks on, for pnpm ecg --png (pages/EcgView.tsx). */
  | { page: 'ecg-view' }
  | { page: 'not-found' };

export function route(pathname = location.pathname): Route {
  const path = pathname.startsWith(BASE) ? pathname.slice(BASE.length) : pathname.replace(/^\//, '');
  if (path === '' || path === 'index.html') return { page: 'home' };
  if (/^accessibility\/?$/.test(path)) return { page: 'accessibility' };
  if (/^about\/?$/.test(path)) return { page: 'about' };
  if (/^sources\/?$/.test(path)) return { page: 'sources' };
  if (/^in-review\/?$/.test(path)) return { page: 'in-review' };
  if (/^formulary\/?$/.test(path)) return { page: 'formulary' };
  const medicine = /^formulary\/([a-z0-9-]+)\/?$/.exec(path);
  if (medicine) return { page: 'medicine', id: medicine[1]! };
  // Only on the dev server: its data comes from there, and the built site never has it.
  if (import.meta.env.DEV && /^v1\/drafts\/ecg\/?$/.test(path)) return { page: 'ecg-picker' };
  if (import.meta.env.DEV && /^v1\/drafts\/ecg\/view\/?$/.test(path)) return { page: 'ecg-view' };
  const n = /^(\d{4,5})\/?(index\.html)?$/.exec(path);
  if (n) return { page: 'case', path: casePagePath(n[1]!) };
  const m = /^v1\/([a-z0-9-]+)\/([a-z0-9-]+)\/?(summary\/?)?(index\.html)?$/.exec(path);
  if (m) return { page: m[3] ? 'summary' : 'pathway', path: pathwayPath(m[1]!, m[2]!) };
  return { page: 'not-found' };
}

/** Is the page inside an iframe, e.g. a Canvas page? */
export const framed = (() => {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
})();

export async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(BASE + path);
  if (!res.ok) throw new Error(`${res.status} ${path}`);
  return (await res.json()) as T;
}
