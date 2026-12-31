import type { ComponentChildren } from 'preact';
import { useEffect } from 'preact/hooks';
import { Logo } from '../Logo.tsx';
import type { CaseStatus } from '../manifest.ts';
import { BASE } from '../route.ts';
import { Footer } from '../Footer.tsx';

/**
 * The frame every plain page shares: the wordmark, the title and the footer.
 * `tool`: a working page (the ECG picker), wide, its title beside the wordmark, so the work starts near the top.
 * `wide`: a plain page with room for two columns. `status`: says across the top that nobody has signed it off.
 * `section`: the part of the site it's in, named beside the wordmark as the way back to that part's first page.
 */
export function Page({
  title,
  children,
  tool = false,
  wide = false,
  status = 'published',
  section,
}: {
  title: string;
  children: ComponentChildren;
  tool?: boolean;
  wide?: boolean;
  status?: CaseStatus;
  section?: { name: string; path: string };
}) {
  useEffect(() => {
    document.title = title === 'Casebook' ? title : `${title} · Casebook`;
  }, [title]);
  // The page is drawn after the browser looks for the address's #part, so go to it now.
  useEffect(() => {
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }, []);
  return (
    <div class="page">
      {status !== 'published' && (
        <p class="draft-banner" role="note">
          <strong>{status === 'draft' ? 'DRAFT' : 'UNREVIEWED'}</strong> Not for teaching or clinical use.
        </p>
      )}
      <main id="main" class={`page__main${tool ? ' page__main--tool' : wide ? ' page__main--wide' : ''}`}>
        {tool ? (
          <header class="page__bar">
            <p class="wordmark">
              <a href={BASE}>
                <Logo />
                Casebook
              </a>
            </p>
            <h1 class="page__bar-title">{title}</h1>
          </header>
        ) : (
          title !== 'Casebook' && (
            <p class="wordmark">
              <a href={BASE}>
                <Logo />
                Casebook
              </a>
              {section && (
                <a class="wordmark__section" href={BASE + section.path}>
                  {section.name}
                </a>
              )}
            </p>
          )
        )}
        {!tool && (
          <h1 class={title === 'Casebook' ? 'page__brand' : undefined}>
            {title === 'Casebook' && <Logo size={40} />}
            {title}
          </h1>
        )}
        {children}
      </main>
      <Footer />
    </div>
  );
}
