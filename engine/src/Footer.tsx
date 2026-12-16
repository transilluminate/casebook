import { BASE } from './route.ts';

/** Every page states that this is a simulation, not guidance. */
export function Footer() {
  return (
    <footer class="site-footer">
      <p>
        <strong>An educational simulation, not clinical guidance.</strong> Patients are fictional. Check the current BNF, SmPC and
        local policy before you prescribe.
      </p>
      <p class="site-footer__links">
        <a href={`${BASE}accessibility/`}>Accessibility</a>
        <span aria-hidden="true"> · </span>
        <span>
          Content{' '}
          <a href="https://creativecommons.org/licenses/by/4.0/" rel="license noreferrer">
            CC BY 4.0
          </a>
          , code MIT
        </span>
      </p>
    </footer>
  );
}
