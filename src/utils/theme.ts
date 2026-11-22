export type ThemeId = 'default' | 'catppuccin-mocha' | 'rose-pine';

export interface ThemeOption {
  id: ThemeId;
  name: string;
  subtitle: string;
  metaThemeColor: string;
  swatches: [string, string, string, string];
}

export const THEME_STORAGE_KEY = 'cedt_theme';

export const THEME_OPTIONS: readonly ThemeOption[] = [
  {
    id: 'default',
    name: 'Default Graphite',
    subtitle: 'Matte neutral dark with emerald verdicts',
    metaThemeColor: '#141415',
    swatches: ['#141415', '#232325', '#ededed', '#4cc38a'],
  },
  {
    id: 'catppuccin-mocha',
    name: 'Catppuccin Mocha',
    subtitle: 'Soothing pastel dark with mauve and sage',
    metaThemeColor: '#181825',
    swatches: ['#1e1e2e', '#313244', '#cba6f7', '#a6e3a1'],
  },
  {
    id: 'rose-pine',
    name: 'Rosé Pine',
    subtitle: 'Soho dark with pine, foam, rose, and gold',
    metaThemeColor: '#191724',
    swatches: ['#191724', '#26233a', '#ebbcba', '#9ccfd8'],
  },
] as const;

const VALID_THEME_IDS = new Set<string>(THEME_OPTIONS.map((t) => t.id));

export function parseThemeId(raw: string | null | undefined): ThemeId {
  if (raw && VALID_THEME_IDS.has(raw)) {
    return raw as ThemeId;
  }
  return 'default';
}

export function getThemeOption(id: ThemeId): ThemeOption {
  return THEME_OPTIONS.find((t) => t.id === id) ?? THEME_OPTIONS[0];
}

export function readStoredTheme(): ThemeId {
  if (typeof window === 'undefined') return 'default';
  try {
    return parseThemeId(window.localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return 'default';
  }
}

export function writeStoredTheme(theme: ThemeId): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // ignore storage errors in restricted environments
  }
}

export function applyThemeToDocument(theme: ThemeId): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = theme;

  const option = getThemeOption(theme);
  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'theme-color';
    document.head.appendChild(meta);
  }
  meta.content = option.metaThemeColor;
}
