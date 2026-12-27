/**
 * Fetching as `pnpm source` and `pnpm ema` do (scripts/lib/source.ts has the rules): saying who we are, asking the
 * site's robots.txt first, and keeping at least MIN_GAP_SECONDS (or its Crawl-delay) between requests to one host,
 * across runs too. A site that refuses is a Blocked error with the reason: never got round.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { declined, MIN_GAP_SECONDS, USER_AGENT, robotsVerdict } from './source.ts';

/** The site said no, or wouldn't say: the message is why. */
export class Blocked extends Error {}

const headers = { 'User-Agent': USER_AGENT, 'Accept-Language': 'en-GB' };

export async function politeFetch(root: string, url: URL): Promise<Response> {
  const no = declined(url.hostname);
  if (no) throw new Blocked(no);
  // When each host was last asked, so separate runs keep their distance too.
  const hostsFile = join(root, '.sources/.hosts.json');
  const last: Record<string, number> = (() => {
    try {
      return JSON.parse(readFileSync(hostsFile, 'utf8')) as Record<string, number>;
    } catch {
      return {};
    }
  })();
  const wait = async (seconds: number) => {
    const due = (last[url.hostname] ?? 0) + seconds * 1000 - Date.now();
    if (due > 0) await new Promise((r) => setTimeout(r, due));
    last[url.hostname] = Date.now();
    mkdirSync(dirname(hostsFile), { recursive: true });
    writeFileSync(hostsFile, JSON.stringify(last));
  };

  // robots.txt first. None (404) means no rules; one that refuses us, or a site that won't serve it, means no.
  await wait(MIN_GAP_SECONDS);
  const robots = await fetch(new URL('/robots.txt', url), { headers }).catch(() => null);
  let delay = 0;
  const rules = robots?.ok ? await robots.text() : null;
  if (rules !== null && !/^\s*</.test(rules)) {
    const verdict = robotsVerdict(rules, url.pathname + url.search);
    if (!verdict.allowed) throw new Blocked(`${url.hostname}/robots.txt asks robots not to read this page`);
    delay = verdict.delay;
  } else if (robots && robots.status !== 404) {
    // A page in its place (a "not available" page, say) is no answer either.
    throw new Blocked(
      `${url.hostname} would not serve its robots.txt to a script (HTTP ${robots.status}${rules !== null ? ', a web page in its place' : ''})`,
    );
  }

  await wait(Math.max(MIN_GAP_SECONDS, delay));
  return fetch(url, { headers }).catch((e: Error) => {
    throw new Blocked(`the request failed: ${e.message}`);
  });
}
