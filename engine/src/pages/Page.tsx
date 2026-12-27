import type { ComponentChildren } from 'preact';
import { useEffect } from 'preact/hooks';
import { Logo } from '../Logo.tsx';
import { BASE } from '../route.ts';
import { Footer } from '../Footer.tsx';

/**
 * The frame every plain page shares: the wordmark, the title and the footer.
 * `tool`: a working page (the ECG picker), wide, its title beside the wordmark, so the work starts near the top.
 */
export function Page({ title, children, tool = false }: { title: string; children: ComponentChildren; tool?: boolean }) {
  useEffect(() => {
    document.title = title === 'Casebook' ? title : `${title} · Casebook`;
  }, [title]);
  // The page is drawn after the browser looks for the address's #part, so go to it now.
  useEffect(() => {
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }, []);
  return (
    <div class="page">
      <main id="main" class={tool ? 'page__main page__main--tool' : 'page__main'}>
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
