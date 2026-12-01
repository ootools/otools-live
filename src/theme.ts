/**
 * 插件自持主题引导：独立仓库不加载宿主样式表。
 * 决定亮/暗（宿主注入 → 本地缓存 → 系统），在 html 上挂 light/dark，
 * 并写入 --v2-accent 兜底；品牌淡绿由 styles.css 的 --brand 固定。
 */
type ThemeMode = 'light' | 'dark' | 'system';
type ThemeAccent = 'classic' | 'violet' | 'emerald' | 'amber' | 'pink';

type InjectedTheme = { themeMode?: string; themeAccent?: string; resolvedTheme?: string };

let localMode: ThemeMode | undefined;
export function setLocalTheme(mode: ThemeMode): void { localMode = mode; apply(); }
const MODE_KEY = 'otools:theme-mode';
const ACCENT_KEY = 'otools:theme-accent';
const ACCENTS: Record<ThemeAccent, { light: string; dark: string }> = {
  classic: { light: '#2370c6', dark: '#4f94e8' },
  violet: { light: '#8b5cf6', dark: '#a78bfa' },
  emerald: { light: '#10b981', dark: '#28b57a' },
  amber: { light: '#f59e0b', dark: '#d7941a' },
  pink: { light: '#e0528d', dark: '#f772a8' },
};

const injected = (): InjectedTheme | null => {
  if (typeof window === 'undefined') return null;
  const value = (window as unknown as { __OTOOLS_THEME__?: InjectedTheme }).__OTOOLS_THEME__;
  return value && typeof value === 'object' ? value : null;
};
const cached = (key: string): string | null => {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
};
const isMode = (value: unknown): value is ThemeMode => value === 'light' || value === 'dark' || value === 'system';
const isAccent = (value: unknown): value is ThemeAccent => typeof value === 'string' && value in ACCENTS;
const prefersDark = (): boolean => {
  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  } catch {
    return false;
  }
};

function apply(): void {
  if (typeof document === 'undefined') return;
  const source = injected();
  const cachedMode = cached(MODE_KEY);
  const mode = localMode ?? (isMode(source?.themeMode) ? source.themeMode : isMode(cachedMode) ? cachedMode : 'system');
  const accent = isAccent(source?.themeAccent)
    ? source.themeAccent
    : isAccent(cached(ACCENT_KEY))
      ? (cached(ACCENT_KEY) as ThemeAccent)
      : 'classic';
  const resolved =
    !localMode && (source?.resolvedTheme === 'dark' || source?.resolvedTheme === 'light')
      ? source.resolvedTheme
      : mode === 'system'
        ? prefersDark()
          ? 'dark'
          : 'light'
        : mode;
  const root = document.documentElement;
  root.classList.toggle('dark', resolved === 'dark');
  root.classList.toggle('light', resolved !== 'dark');
  root.dataset.theme = resolved;
  root.style.setProperty('--v2-accent', ACCENTS[accent][resolved === 'dark' ? 'dark' : 'light']);
}

let installed = false;
export function installPluginTheme(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  apply();
  window.addEventListener('message', (event: MessageEvent) => {
    if (event.source !== window.parent) return;
    const data = event.data as (InjectedTheme & { type?: string }) | null;
    if (!data || data.type !== 'otools:theme-sync') return;
    (window as unknown as { __OTOOLS_THEME__?: InjectedTheme }).__OTOOLS_THEME__ = data;
    apply();
  });
  try {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => apply());
  } catch {
    // 老 webview 忽略。
  }
}
