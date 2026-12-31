/** Reader settings: casebook-core's, and Casebook's own switches with how each starts. */
import { createSettings } from 'casebook-core';
import { storage } from './storage.ts';

export const settings = createSettings(storage, {
  /** Hide flavour text tagged `# quip`. */
  straight: false,
  /** Single-key shortcuts (1–9, R, M). WCAG 2.1.4: they can be switched off. */
  shortcuts: true,
  /** Case notes beside the story on wide screens: how a player starts. It then keeps its own (Player.tsx). */
  notes: true,
});

export type Settings = ReturnType<typeof settings.get>;
