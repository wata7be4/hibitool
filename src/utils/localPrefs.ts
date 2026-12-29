const PINS_STORAGE_KEY = 'hibitool:pins';
const COLOR_SCHEME_KEY = 'color-scheme';

export type ResolvedColorScheme = 'light' | 'dark';

export function loadPinnedToolIds(): string[] {
  try {
    const raw = localStorage.getItem(PINS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : [];
  } catch {
    return [];
  }
}

export function savePinnedToolIds(ids: readonly string[]): void {
  try {
    localStorage.setItem(PINS_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage errors (e.g., restricted private mode)
  }
}

export function getSystemColorScheme(): ResolvedColorScheme {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'light';
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function getStoredColorScheme(): ResolvedColorScheme | null {
  try {
    const val = localStorage.getItem(COLOR_SCHEME_KEY);
    return val === 'light' || val === 'dark' ? val : null;
  } catch {
    return null;
  }
}

export function getEffectiveColorScheme(): ResolvedColorScheme {
  return getStoredColorScheme() ?? getSystemColorScheme();
}

const THEME_COLOR_LIGHT = '#f6f7f9';
const THEME_COLOR_DARK = '#0b0e11';

export function applyColorSchemeMeta(override: ResolvedColorScheme | null): void {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (meta) {
    meta.content = override ?? 'light dark';
  }
  const themeMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (themeMeta) {
    const resolved = override ?? getSystemColorScheme();
    themeMeta.content = resolved === 'dark' ? THEME_COLOR_DARK : THEME_COLOR_LIGHT;
  }
}

/**
 * Two-state color-scheme toggle per Modern Web Guidance:
 * stores literal override only when diverging from current system preference;
 * removes stored override when reverting to match system preference.
 */
export function toggleColorSchemePreference(): ResolvedColorScheme {
  const current = getEffectiveColorScheme();
  const target: ResolvedColorScheme = current === 'dark' ? 'light' : 'dark';
  const system = getSystemColorScheme();

  const nextOverride: ResolvedColorScheme | null = target === system ? null : target;
  try {
    if (nextOverride) {
      localStorage.setItem(COLOR_SCHEME_KEY, nextOverride);
    } else {
      localStorage.removeItem(COLOR_SCHEME_KEY);
    }
  } catch {
    // Continue applying in-memory even if storage is unavailable
  }

  applyColorSchemeMeta(nextOverride);
  return target;
}
