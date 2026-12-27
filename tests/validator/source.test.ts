/** `pnpm source`: how it reads robots.txt, turns a page into text, and knows when it has been turned away. */
import { describe, expect, it } from 'vitest';
import { blockedReason, declined, htmlToText, robotsVerdict, savePath, titleOf } from '../../scripts/lib/source.ts';

describe('pnpm source', () => {
  it('follows robots.txt: our own group first, else every robot’s; the longest rule wins, Allow on a tie', () => {
    const robots = `User-agent: *\nCrawl-delay: 1\nDisallow: /cks-is-only-available-in-the-uk\nAllow: /\n\nUser-agent: BadBot\nDisallow: /\n`;
    expect(robotsVerdict(robots, '/guidance/ng196')).toEqual({ allowed: true, delay: 1 });
    expect(robotsVerdict(robots, '/cks-is-only-available-in-the-uk')).toEqual({ allowed: false, delay: 1 });
    expect(robotsVerdict('User-agent: *\nDisallow: /\n', '/anything').allowed).toBe(false);
    expect(robotsVerdict('User-agent: *\nDisallow:\n', '/anything').allowed).toBe(true);
    expect(robotsVerdict('User-agent: casebook-source-check\nDisallow: /private\nUser-agent: *\nDisallow: /', '/a').allowed).toBe(
      true,
    );
    expect(robotsVerdict('User-agent: *\nDisallow: /*.pdf$\n', '/x/guide.pdf').allowed).toBe(false);
    expect(robotsVerdict('User-agent: *\nDisallow: /*.pdf$\n', '/x/guide.pdf.html').allowed).toBe(true);
    expect(robotsVerdict('', '/').allowed).toBe(true);
  });

  it('turns a page into text to quote from: its main part, with headings, lists and entities kept', () => {
    const html = `<html><head><title>Atrial fibrillation &amp; you | NICE</title><script>x()</script></head><body>
      <header>Site menu</header><nav>Skip</nav>
      <main><h2>1.2 Assessment</h2><p>Use CHA<sub>2</sub>DS<sub>2</sub>-VASc&nbsp;&ge;&#160;2.</p>
      <ul><li><p>first</p></li><li>second</li></ul></main><footer>© NICE</footer></body></html>`;
    expect(titleOf(html)).toBe('Atrial fibrillation & you | NICE');
    expect(htmlToText(html)).toBe('## 1.2 Assessment\n\nUse CHA2DS2-VASc ≥ 2.\n\n- first\n- second');
  });

  it('knows when it has been turned away, rather than saving the refusal as if it were the page', () => {
    expect(blockedReason(403, '')).toBe('the site refused (HTTP 403)');
    expect(blockedReason(200, '<title>BNF is only available in the UK | NICE</title>')).toContain('only available in the UK');
    expect(blockedReason(200, '<title>Warfarin | Interactions | BNF</title>')).toBeNull();
  });

  it('leaves every NICE site for a person to download, as its reuse licence asks', () => {
    for (const host of ['www.nice.org.uk', 'cks.nice.org.uk', 'nice.org.uk']) expect(declined(host)).toContain('NICE');
    for (const host of ['www.gov.uk', 'notnice.org.uk', 'www.ema.europa.eu']) expect(declined(host)).toBeNull();
  });

  it('saves under .sources/, which git ignores', () => {
    expect(savePath(new URL('https://www.gov.uk/guidance/ng196/chapter/Recommendations'))).toBe(
      '.sources/www.gov.uk/guidance-ng196-chapter-Recommendations.txt',
    );
  });
});
