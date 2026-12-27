/**
 * Reading a source page as text, to check a citation: the rules `pnpm source` follows. It says who it is, asks each
 * site's robots.txt first, and waits between requests to a host. Where a site turns scripts away (the BNF and CKS
 * do), it says so and gives the link for a person to open: it never gets round a site's controls.
 */

/** Who we are, in every request: a site can see this, and block it if it wants to. */
export const AGENT_TOKEN = 'casebook-source-check';
export const USER_AGENT = `Casebook-source-check/1.0 (+https://github.com/transilluminate/casebook; reads a few pages to check citations)`;
/** At least this long between requests to one host, whatever robots.txt says. */
export const MIN_GAP_SECONDS = 5;

/**
 * Sites we don't ask by script whatever their robots.txt says, and why: NICE's reuse licence (clause 8) rules out
 * "automated data gathering or downloading programs" on its website.
 */
export function declined(hostname: string): string | null {
  return /(^|\.)nice\.org\.uk$/i.test(hostname)
    ? "NICE's reuse licence rules out automated downloading, so a person downloads the page or PDF"
    : null;
}

interface Group {
  agents: string[];
  rules: { allow: boolean; path: string }[];
  delay: number | null;
}

function groupsOf(robots: string): Group[] {
  const groups: Group[] = [];
  let current: Group | null = null;
  let lastWasAgent = false;
  for (const raw of robots.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, '').trim();
    const m = /^([A-Za-z-]+)\s*:\s*(.*)$/.exec(line);
    if (!m) continue;
    const key = m[1]!.toLowerCase();
    const value = m[2]!.trim();
    if (key === 'user-agent') {
      if (!current || !lastWasAgent) groups.push((current = { agents: [], rules: [], delay: null }));
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!current) continue;
    if (key === 'allow' || key === 'disallow') {
      if (value) current.rules.push({ allow: key === 'allow', path: value });
      else if (key === 'disallow') current.rules.push({ allow: true, path: '/' }); // "Disallow:" allows everything
    } else if (key === 'crawl-delay') {
      const n = Number(value);
      if (Number.isFinite(n) && n >= 0) current.delay = n;
    }
  }
  return groups;
}

const matches = (rule: string, path: string) => {
  const pattern = rule
    .replace(/[.+?^${}()|[\]\\]/g, (c) => (c === '$' ? c : `\\${c}`))
    .replace(/\*/g, '.*')
    .replace(/\\\$$|\$$/, '$');
  return new RegExp(`^${pattern}`).test(path);
};

/**
 * What robots.txt says for this path, to us: our own group if it names us, else the one for every robot. The longest
 * matching rule wins, and Allow wins a tie, as Google and RFC 9309 read it.
 */
export function robotsVerdict(robots: string, path: string): { allowed: boolean; delay: number } {
  const groups = groupsOf(robots);
  const group =
    groups.find((g) => g.agents.some((a) => a !== '*' && AGENT_TOKEN.startsWith(a))) ??
    groups.find((g) => g.agents.includes('*'));
  if (!group) return { allowed: true, delay: 0 };
  let best: { allow: boolean; path: string } | null = null;
  for (const r of group.rules) {
    if (!matches(r.path, path)) continue;
    if (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow)) best = r;
  }
  return { allowed: best ? best.allow : true, delay: group.delay ?? 0 };
}

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  micro: 'µ',
  ge: '≥',
  le: '≤',
  times: '×',
  deg: '°',
  plusmn: '±',
};
const decode = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, e: string) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1));
      return Number.isFinite(code) ? String.fromCodePoint(code) : whole;
    }
    return ENTITIES[e.toLowerCase()] ?? whole;
  });

export function titleOf(html: string): string {
  const m = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  return m ? decode(m[1]!).replace(/\s+/g, ' ').trim() : '';
}

/**
 * A page as plain text, to quote from: the page's <main> if it has one, headings marked with #, list items with -,
 * table cells split by |. Scripts, styles, navigation, headers and footers go.
 */
export function htmlToText(html: string): string {
  let s = /<main[\s>][\s\S]*<\/main>/i.exec(html)?.[0] ?? /<body[\s>][\s\S]*<\/body>/i.exec(html)?.[0] ?? html;
  s = s.replace(/<!--[\s\S]*?-->/g, '');
  for (const tag of ['script', 'style', 'noscript', 'svg', 'nav', 'header', 'footer', 'template'])
    s = s.replace(new RegExp(`<${tag}[\\s>][\\s\\S]*?</${tag}>`, 'gi'), '');
  s = s
    .replace(/<h([1-6])[^>]*>/gi, (_, n: string) => `\n\n${'#'.repeat(Number(n))} `)
    .replace(/<\/h[1-6]>/gi, '\n')
    .replace(/<li[^>]*>/gi, '\n- ')
    .replace(/<(td|th)[^>]*>/gi, ' | ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/?(p|div|section|article|tr|table|ul|ol|dl|dt|dd|blockquote|figure|figcaption)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '');
  return decode(s)
    .split('\n')
    .map((l) => l.replace(/[ \t ]+/g, ' ').trim())
    .join('\n')
    .replace(/^(-|#{1,6})\n+(?=\S)/gm, '$1 ') // a list item or heading whose text sat in a paragraph of its own
    .replace(/\n{3,}/g, '\n\n')
    .replace(/^(- .*)\n\n(?=- )/gm, '$1\n') // a list's items together
    .trim();
}

/** Why a response is no use: refused, or a "not available" page in place of the one asked for. */
export function blockedReason(status: number, html: string): string | null {
  if (status === 401 || status === 403 || status === 429) return `the site refused (HTTP ${status})`;
  if (status !== 200) return `HTTP ${status}`;
  if (/only available in the UK/i.test(titleOf(html))) return 'the site served its "only available in the UK" page';
  return null;
}

/** Where a page's text is saved: .sources/<host>/<path, flattened>.txt (gitignored: the text is the publisher's). */
export function savePath(url: URL, ext = 'txt'): string {
  const slug =
    (url.pathname + url.search)
      .replace(/^\/+|\/+$/g, '')
      .replace(/[^a-z0-9]+/gi, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 120) || 'index';
  return `.sources/${url.hostname}/${slug}.${ext}`;
}
