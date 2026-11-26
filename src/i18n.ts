import { computed, ref } from 'vue';
import type { ComputedRef } from 'vue';

const supportedLocales = ['zh-CN', 'en-US', 'ja-JP', 'ko-KR', 'de-DE', 'ru-RU', 'es-ES', 'ar-SA'] as const;
export type LiveLocale = (typeof supportedLocales)[number];

const messages = import.meta.glob<Record<string, string>>('../i18n/*.json', {
  eager: true,
  import: 'default',
});

function normalizeLocale(value: string): LiveLocale {
  const language = value.trim().replace(/_/g, '-').split('-')[0].toLowerCase();
  return supportedLocales.find((locale) => locale.toLowerCase().startsWith(`${language}-`)) ?? 'zh-CN';
}

function initialLocale(): LiveLocale {
  const documentLocale = typeof document === 'undefined' ? '' : document.documentElement.lang;
  if (documentLocale) return normalizeLocale(documentLocale);
  try {
    const stored = window.localStorage.getItem('otools:locale');
    if (stored) return normalizeLocale(stored);
  } catch {
    // 存储不可用时忽略。
  }
  return normalizeLocale(typeof navigator === 'undefined' ? '' : navigator.language);
}

const locale = ref<LiveLocale>(initialLocale());
const direction = computed<'ltr' | 'rtl'>(() => (locale.value === 'ar-SA' ? 'rtl' : 'ltr'));

function messageFor(target: LiveLocale, key: string): string | undefined {
  const value = messages[`../i18n/${target}.json`]?.[key];
  return typeof value === 'string' ? value : undefined;
}

/** 缺键回退顺序：当前语言 → 英文 → 中文 → key 本身。 */
function t(key: string, values?: Record<string, string | number>): string {
  const message = messageFor(locale.value, key) ?? messageFor('en-US', key) ?? messageFor('zh-CN', key) ?? key;
  return message.replace(/\{(\w+)\}/g, (placeholder, name: string) => {
    const value = values?.[name];
    return typeof value === 'string' || typeof value === 'number' ? String(value) : placeholder;
  });
}

let installed = false;
function install(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  window.addEventListener('otools-locale-changed', (event: Event) => {
    const value = (event as CustomEvent<{ locale?: unknown }>).detail?.locale;
    if (typeof value === 'string' && value.trim()) locale.value = normalizeLocale(value);
  });
  if (typeof MutationObserver !== 'undefined') {
    new MutationObserver(() => {
      locale.value = initialLocale();
      document.documentElement.dir = direction.value;
    }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  }
  document.documentElement.dir = direction.value;
}

install();

export function useI18n(): {
  locale: ComputedRef<LiveLocale>;
  direction: ComputedRef<'ltr' | 'rtl'>;
  t: (key: string, values?: Record<string, string | number>) => string;
} {
  return { locale: computed(() => locale.value), direction, t };
}
