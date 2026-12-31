/**
 * Vite plugin: serves content on the fly in dev, and writes it into dist/ at build time.
 * Both paths go through the same check and the same gate (scripts/lib/build-content.ts).
 */
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import type { Plugin, ResolvedConfig } from 'vite';
import { buildContent } from './lib/build-content.ts';
import { checkContent } from './lib/content.ts';
import { ecgPicker, ecgUsage } from './lib/ecg-picker.ts';
import { leaksIn } from './lib/draft-leaks.ts';
import { ecgPath } from './lib/media.ts';
import { formatProblem } from './lib/problems.ts';
import { pretendToday } from './lib/dates.ts';
import { shellFor } from './lib/shell.ts';

export interface CasebookPluginOptions {
  root: string;
  drafts: boolean;
}

const MEDIA_TYPES: Record<string, string> = { '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json' };

/** Extra HTML entry points that are copies of the app shell. */
const STATIC_PAGES = ['accessibility/', 'about/', 'sources/', 'in-review/', 'formulary/'];

export function casebook({ root, drafts }: CasebookPluginOptions): Plugin {
  let config: ResolvedConfig;

  const load = () => {
    const { content, problems } = checkContent(root, { today: pretendToday() });
    return { built: buildContent(content, { drafts }), problems };
  };

  return {
    name: 'casebook',
    configResolved(c) {
      config = c;
    },

    configureServer(server) {
      const base = config.base;
      server.watcher.add([join(root, 'content'), join(root, 'pathways')]);
      // Which PTB-XL records are already in Casebook, for the picker: worked out once, again when content changes.
      let usage: ReturnType<typeof ecgUsage> | null = null;
      const reload = (file: string) => {
        if (!/[/\\](content|pathways)[/\\]/.test(file)) return;
        usage = null;
        const { problems } = load();
        problems.list.forEach((p) => config.logger.warn(formatProblem(p, true)));
        server.ws.send({ type: 'full-reload' });
      };
      server.watcher.on('change', reload);
      server.watcher.on('add', reload);
      server.watcher.on('unlink', reload);

      // The ECG picker's search and traces, from PTB-XL on this machine: drafts only, never built.
      if (drafts) {
        const picker = ecgPicker(
          root,
          base,
          () => (usage ??= ecgUsage(checkContent(root).content)),
          () => new Map([...checkContent(root).content.ecgs].map(([id, e]) => [id, { ...e.ecg, src: ecgPath(id, e) }])),
        );
        server.middlewares.use((req, res, next) => void picker(req, res, next).catch(next));
      }
      server.middlewares.use((req, res, next) => {
        const url = (req.url ?? '').split('?')[0]!;
        if (url.startsWith(`${base}media/`)) {
          const from = load().built.media.get(url.slice(base.length));
          if (from === undefined) return next();
          res.setHeader('Content-Type', MEDIA_TYPES[extname(from).toLowerCase()] ?? 'image/jpeg');
          res.end(readFileSync(join(root, from)));
          return;
        }
        if (!url.startsWith(base) || !url.endsWith('.json')) return next();
        const file = load().built.files.get(url.slice(base.length));
        if (file === undefined) return next();
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        res.end(file);
      });
    },

    // As built (closeBundle, below): each page with its own outline while it loads.
    transformIndexHtml(html, ctx) {
      if (!ctx.server) return html;
      const path = new URL(ctx.originalUrl ?? '/', 'http://x').pathname;
      return shellFor(html, path.startsWith(config.base) ? path.slice(config.base.length) : path.slice(1), load().built.files);
    },

    closeBundle() {
      if (config.command !== 'build') return;
      if (drafts) throw new Error('Refusing to build with drafts: --drafts is for local preview only.');
      const out = resolve(config.root, config.build.outDir);
      const { built, problems } = load();
      if (problems.errors.length) {
        problems.errors.forEach((p) => config.logger.error(formatProblem(p, true)));
        throw new Error(`pnpm check found ${problems.errors.length} error(s); nothing was built.`);
      }
      problems.warnings.forEach((p) => config.logger.warn(formatProblem(p, true)));

      const write = (path: string, data: string) => {
        const target = join(out, path);
        mkdirSync(dirname(target), { recursive: true });
        writeFileSync(target, data);
      };

      const shell = readFileSync(join(out, 'index.html'), 'utf8');
      for (const [path, data] of built.files) write(path, data);
      for (const [path, from] of built.media) {
        mkdirSync(dirname(join(out, path)), { recursive: true });
        copyFileSync(join(root, from), join(out, path));
      }
      // What no clinician has signed off is for whoever is sent its link, not for a search engine to find. Nor are the doses:
      // they are what our cases need, and somebody searching for a dose needs the BNF.
      const unlisted = (html: string) =>
        html.replace('<meta charset="utf-8" />', '$&\n    <meta name="robots" content="noindex" />');
      const page = (path: string) => shellFor(shell, path, built.files);
      const unlist = (page: string) =>
        page === 'in-review/' ||
        page.startsWith('formulary/') ||
        JSON.parse(built.files.get(`${page}manifest.json`) ?? built.files.get(page.replace(/\/$/, '.json')) ?? '{}').status ===
          'review';
      for (const path of [...built.pages, ...built.casePages, ...built.medicinePages, ...STATIC_PAGES])
        write(`${path}index.html`, unlist(path) ? unlisted(page(path)) : page(path));
      // Each pathway's printable summary.
      for (const path of built.pages) write(`${path}summary/index.html`, page(`${path}summary/`));
      write('404.html', page('404'));
      for (const { from, to } of built.redirects) {
        write(
          `${from}index.html`,
          `<!doctype html><meta charset="utf-8"><title>Moved</title>` +
            `<script>location.replace(${JSON.stringify(config.base + to)} + location.search + location.hash)</script>` +
            `<a href="${config.base}${to}">This has moved.</a>`,
        );
      }

      const leaks = leaksIn(out, built.withheld);
      if (leaks.length) throw new Error(`Withheld content leaked into the build:\n  ${leaks.join('\n  ')}`);
      config.logger.info(
        `casebook: ${built.pages.length} pathway(s), ${[...built.files.keys()].filter((k) => k.startsWith('cases/')).length} case(s) deployed; ${built.withheld.length} withheld.`,
      );
    },
  };
}
