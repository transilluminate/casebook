import type { ComponentChildren } from 'preact';
import { BASE } from './route.ts';

/**
 * Every page says it is not clinical guidance, and links to the full statement (About), the accessibility statement, and
 * where Casebook's data comes from and under what licences (Sources).
 * A page that uses someone else's data credits it here: out of the way, but there.
 */
export function Footer({ credit }: { credit?: ComponentChildren }) {
  return (
    <footer class="site-footer">
      <p>
        <a href={`${BASE}about/`}>Not clinical guidance</a>
        <span aria-hidden="true"> · </span>
        <a href={`${BASE}accessibility/`}>Accessibility</a>
        <span aria-hidden="true"> · </span>
        <a href={`${BASE}sources/`}>Sources and licences</a>
      </p>
      {credit && <p>{credit}</p>}
    </footer>
  );
}

/** For a case whose pad searches dm+d (Open Government Licence v3.0, which asks for this attribution). */
export const DMD_CREDIT = (
  <>
    Medicine names from the NHS Dictionary of Medicines and Devices (dm+d). Contains public sector information licensed under the{' '}
    <a
      href="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/"
      target="_blank"
      rel="noopener noreferrer"
    >
      Open Government Licence v3.0
      <span class="visually-hidden"> (opens in a new tab)</span>
    </a>
    .
  </>
);
