/**
 * Browser storage, used only for reader settings, collected pearls, the endings reached in each case and the dispensing
 * pharmacist's calls in each pathway, on the learner's own device.
 * Storage may be blocked (private browsing, some iframes); then everything still works, it just isn't remembered.
 */
const PREFIX = 'casebook:';

export function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw ? { ...fallback, ...(JSON.parse(raw) as T) } : fallback;
  } catch {
    return fallback;
  }
}

export function loadList(key: string): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(PREFIX + key) ?? '[]');
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

export function save(key: string, value: unknown) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Not remembered; nothing else to do.
  }
}
