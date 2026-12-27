/** What Casebook is, that it is not clinical guidance, privacy, and its own licence. */
import { BASE } from '../route.ts';
import { Page } from './Page.tsx';

export function About() {
  return (
    <Page title="About Casebook">
      <h2>Not clinical guidance</h2>
      <p>
        Casebook is an educational simulation. Its patients, records and results are fictional, and its cases are simplified for
        teaching. Nothing here is clinical guidance: check the current BNF, the SmPC and your local policy before you prescribe. (
        <a href={`${BASE}sources/#bnf`}>Why there’s no link to the BNF</a>.)
      </p>
      <p>
        Every published case has been reviewed by a clinician, with the date of that review recorded. Reviews lapse after a set
        interval, and a lapsed case is withdrawn until it is reviewed again.
      </p>
      <h2>Privacy</h2>
      <p>
        There are no accounts, cookies, analytics or tracking. Your settings, collected pearls and the cases you have finished are
        kept only on your own device, where your browser allows it.
      </p>
      <h2>Licence</h2>
      <p>
        Cases, asides and pearls are licensed under{' '}
        <a href="https://creativecommons.org/licenses/by/4.0/" rel="license noreferrer">
          Creative Commons Attribution 4.0 (CC BY 4.0)
        </a>
        . The code is MIT licensed.{' '}
        <a href="https://github.com/transilluminate/casebook" rel="noreferrer">
          Source on GitHub
        </a>
        . What Casebook draws on from others, and under what licences, is in <a href={`${BASE}sources/`}>Sources and licences</a>.
      </p>
    </Page>
  );
}
