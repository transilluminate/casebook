import { BASE } from './route.ts';

/**
 * Every page says it is not clinical guidance, and links to the full statement (About), the accessibility statement, and
 * where Casebook's data comes from and under what licences (Sources): the dm+d attribution the Open Government Licence
 * asks for is there, linked from every page ("including or linking to" it, as the licence puts it).
 */
export function Footer() {
  return (
    <footer class="site-footer">
      {/* The second click of a double click on a choice lands here if the next scene is shorter: it is not for a link. */}
      <p onClick={(e) => e.detail > 1 && e.preventDefault()}>
        <a href={`${BASE}about/`}>Not clinical guidance</a>
        <span aria-hidden="true"> · </span>
        <a href={`${BASE}accessibility/`}>Accessibility</a>
        <span aria-hidden="true"> · </span>
        <a href={`${BASE}sources/`}>Sources and licences</a>
      </p>
    </footer>
  );
}
