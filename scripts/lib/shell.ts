/**
 * Every page is a copy of engine/index.html, which has the loading tree in it: that's the home page's. Any other page
 * has its own outline there instead, greyed, in the place its content will take, so nothing moves when it arrives. It's
 * built from the player's and pages' own classes, so it has their layout (engine/src/styles/loading.css greys it).
 */
import { LOGO } from '../../engine/src/mark.ts';
import type { CaseFile, PathwayManifest } from '../../engine/src/manifest.ts';
import { endsBadlyLine } from '../../engine/src/player/prebrief.ts';

const TREE = /<!-- tree -->[\s\S]*<!-- \/tree -->/;

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const line = (width: number) => `<span class="grey" style="width:${width}%"></span>`;
const lines = (...widths: number[]) => `<p class="greys">${widths.map(line).join('')}</p>`;
const title = (text?: string) => (text === undefined ? '<span class="grey grey--title"></span>' : escape(text));

const logo = (size: number) =>
  `<svg class="logo" width="${size}" height="${size}" viewBox="0 0 32 32"><path d="${LOGO.book}" class="logo__book" />` +
  `<path d="${LOGO.fork}" class="logo__fork" />` +
  LOGO.ends.map(([cx, cy]) => `<circle cx="${cx}" cy="${cy}" r="2" class="logo__end" />`).join('') +
  '</svg>';

const outline = (page: string) =>
  `<div id="loading" class="loading loading--page">
      <p class="visually-hidden" role="status">Loading…</p>
      <div class="loading__busy" aria-hidden="true"></div>
      ${page}
    </div>`;

type Outline = Pick<CaseFile, 'title' | 'status'> & { badly: boolean; briefed: boolean };

const BANNER: Partial<Record<CaseFile['status'], string>> = {
  review: '<strong>UNREVIEWED</strong> Not for teaching use yet.',
  draft: '<strong>DRAFT</strong> Unreviewed. Not for clinical use.',
};

/** The player's outline. Without a case: a pathway's page, whose address says which only in the browser. */
const player = (c?: Outline) =>
  outline(`<div class="player" inert>
        <div class="player__bar">
          <a class="player__brand loading__brand">${logo(20)}Casebook</a>
          <span class="player__brand loading__framed">${title(c?.title)}</span>
          <div class="tools greys">${'<span class="grey grey--tool"></span>'.repeat(c && !c.briefed ? 1 : 3)}</div>
        </div>
        ${c && BANNER[c.status] ? `<p class="draft-banner">${BANNER[c.status]}</p>` : ''}
        <div class="player__body">
          <div class="player__scroll">
            <div class="story">
              <h1 class="story__title">${title(c?.title)}</h1>
              ${c?.badly ? `<p class="story__note">${escape(endsBadlyLine('end'))}</p>` : ''}
              <div class="now">
                ${lines(96, 88, 42)}
                ${lines(92, 97, 60)}
                ${lines(78)}
                <div class="greys">${'<span class="grey grey--choice"></span>'.repeat(3)}</div>
              </div>
            </div>
          </div>
          ${c && !c.briefed ? '' : `<div class="notes"><div class="greys">${[40, 80, 65, 30, 72].map(line).join('')}</div></div>`}
        </div>
      </div>`);

/** A plain page's outline (engine/src/pages/Page.tsx). */
const plain = () =>
  outline(`<div class="page" inert>
        <div class="page__main">
          <p class="wordmark"><a>${logo(24)}Casebook</a></p>
          <h1>${title()}</h1>
          ${lines(94, 98, 55)}
          ${lines(90, 96, 88, 40)}
        </div>
      </div>`);

/** The HTML for a page (its path from the site's base), from engine/index.html's. `files`: what's built beside it. */
export function shellFor(html: string, path: string, files: ReadonlyMap<string, string>): string {
  if (!TREE.test(html)) throw new Error('engine/index.html has lost its <!-- tree --> … <!-- /tree --> marks.');
  if (path === '') return html;
  const put = (loading: string, name?: string) =>
    html
      .replace(TREE, () => loading)
      .replace('<title>Casebook</title>', (was) => (name === undefined ? was : `<title>${escape(name)} · Casebook</title>`));
  const manifest = files.get(`${path}manifest.json`);
  if (manifest === undefined) return put(plain());
  if (path.startsWith('v1/')) return put(player(), (JSON.parse(manifest) as PathwayManifest).title);
  const file = files.get(`cases/${path.replace(/\/$/, '')}.json`);
  if (file === undefined) return put(player()); // withheld for review: the player says so
  const c = JSON.parse(file) as CaseFile;
  return put(player({ title: c.title, status: c.status, badly: !!c.endsBadly && !c.prebrief, briefed: !c.prebrief }), c.title);
}
