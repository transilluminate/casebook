import { Footer as Foot, type FooterLink } from 'casebook-core';
import { BASE } from './route.ts';

/**
 * Every page says it is not clinical guidance, and links to the full statement (About), the accessibility statement, and
 * where Casebook's data comes from and under what licences (Sources): the dm+d attribution the Open Government Licence
 * asks for is there, linked from every page ("including or linking to" it, as the licence puts it).
 */
const LINKS: FooterLink[] = [
  ['Not clinical guidance', `${BASE}about/`],
  ['Accessibility', `${BASE}accessibility/`],
  ['Sources and licences', `${BASE}sources/`],
];

export const Footer = () => <Foot links={LINKS} />;
