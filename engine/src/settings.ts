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

/** What each setting can be. */
const VALUES: { [K in keyof Settings]: readonly Settings[K][] } = {
  textSize: ['standard', 'large', 'larger'],
  spacing: ['standard', 'wide'],
  theme: ['device', 'light', 'dark'],
  motion: ['device', 'reduce'],
  straight: [true, false],
  shortcuts: [true, false],
  notes: [true, false],
};

/** The saved settings; a value this version doesn't know is left as `fallback` has it. */
function loadSettings(fallback: Settings): Settings {
  const saved = load('settings', fallback);
  const known = Object.entries(VALUES).filter(([key, values]) =>
    (values as readonly unknown[]).includes(saved[key as keyof Settings]),
  );
  return { ...fallback, ...Object.fromEntries(known.map(([key]) => [key, saved[key as keyof Settings]])) };
}

let current: Settings = loadSettings(DEFAULTS);
const listeners = new Set<(s: Settings) => void>();

export function applySettings(s: Settings = current) {
  const root = document.documentElement;
  root.style.setProperty('--text-scale', SCALE[s.textSize]);
  root.dataset['spacing'] = s.spacing;
  root.dataset['motion'] = s.motion;
  if (s.theme === 'device') delete root.dataset['theme'];
  else root.dataset['theme'] = s.theme;
}

export function updateSettings(patch: Partial<Settings>) {
  // On top of what is saved now, not when this page loaded: another player on the page may have changed it since.
  current = { ...loadSettings(current), ...patch };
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
