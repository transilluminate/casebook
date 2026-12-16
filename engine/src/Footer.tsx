import { BASE } from './route.ts';

/** Every page says it is not clinical guidance, and links to the full statement (About) and the accessibility statement. */
export function Footer() {
  return (
    <footer class="site-footer">
      <p>
        <a href={`${BASE}about/`}>Not clinical guidance</a>
        <span aria-hidden="true"> · </span>
        <a href={`${BASE}accessibility/`}>Accessibility</a>
      </p>
    </footer>
  );
}
