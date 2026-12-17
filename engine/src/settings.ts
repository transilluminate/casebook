/** Reader settings: applied to <html> so they reach every page, and remembered where storage works. */
import { useEffect, useState } from 'preact/hooks';
import { load, save } from './storage.ts';

export interface Settings {
  textSize: 'standard' | 'large' | 'larger';
  spacing: 'standard' | 'wide';
  theme: 'device' | 'light' | 'dark';
  motion: 'device' | 'reduce';
  /** Hide flavour text tagged `# quip`. */
  straight: boolean;
  /** Single-key shortcuts (1–9, R, M). WCAG 2.1.4: they can be switched off. */
  shortcuts: boolean;
  /** Case notes beside the story on wide screens. Toggled from the player, not the settings panel. */
  notes: boolean;
}

export const DEFAULTS: Settings = {
  textSize: 'standard',
  spacing: 'standard',
  theme: 'device',
  motion: 'device',
  straight: false,
  shortcuts: true,
  notes: true,
};

const SCALE: Record<Settings['textSize'], string> = { standard: '1', large: '1.15', larger: '1.3' };

let current: Settings = load('settings', DEFAULTS);
const listeners = new Set<(s: Settings) => void>();

export function applySettings(s: Settings = current) {
  const root = document.documentElement;
  root.style.setProperty('--text-scale', SCALE[s.textSize]);
  root.dataset['spacing'] = s.spacing;
  root.dataset['motion'] = s.motion;
  if (s.theme === 'device') delete root.dataset['theme'];
  else root.dataset['theme'] = s.theme;
}

export function getSettings(): Settings {
  return current;
}

export function updateSettings(patch: Partial<Settings>) {
  current = { ...current, ...patch };
  save('settings', current);
  applySettings(current);
  listeners.forEach((l) => l(current));
}

export function useSettings(): Settings {
  const [s, set] = useState(current);
  useEffect(() => {
    listeners.add(set);
    set(current);
    return () => void listeners.delete(set);
  }, []);
  return s;
}

/** Should movement be skipped? The reader's setting, or else their device's. */
export const motionReduced = () =>
  document.documentElement.dataset['motion'] === 'reduce' || matchMedia('(prefers-reduced-motion: reduce)').matches;
