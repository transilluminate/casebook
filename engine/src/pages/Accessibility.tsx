/** The accessibility statement, linked from every page. */
import { Page } from './Page.tsx';

export function Accessibility() {
  return (
    <Page title="Accessibility">
      <p>
        Casebook aims to meet the Web Content Accessibility Guidelines (WCAG) 2.2 at level AA. Every case can be played with a
        keyboard alone and with a screen reader. There are no time limits.
      </p>
      <h2>Keyboard</h2>
      <ul>
        <li>Number keys 1 to 9 pick a choice.</li>
        <li>R undoes your last choice, when rewind is open.</li>
        <li>M opens the map of the case. Escape closes it.</li>
      </ul>
      <p>These single-key shortcuts can be switched off in Settings.</p>
      <h2>Reader settings</h2>
      <p>
        Settings, in every case, change the text size, line spacing, colours (light or dark) and motion, and can hide flavour text
        and jokes. They are remembered on your device where your browser allows it. Nothing is sent anywhere.
      </p>
      <h2>Known issues</h2>
      <ul>
        <li>We have not yet tested with NVDA or VoiceOver. Automated checks (axe) pass on every page.</li>
        <li>On a narrow screen the map of the case scrolls sideways. The same map is available as a list.</li>
      </ul>
      <h2>Tell us about a problem</h2>
      <p>If something does not work for you, tell your module team, who will pass it on.</p>
    </Page>
  );
}
