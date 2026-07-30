'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { Locale, defaultLocale, locales } from '@/i18n';

interface LanguageState {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  initialize: () => void;
  initialized: boolean;
}

/**
 * Определяет язык браузера и возвращает поддерживаемую локаль
 */
function getBrowserLocale(): Locale {
  if (typeof window === 'undefined' || !navigator.language) {
    return defaultLocale;
  }

  // Получаем язык браузера (например, 'ru-RU', 'en-US', 'de-DE')
  const browserLang = navigator.language.toLowerCase();
  
  // Проверяем точное совпадение (например, 'ru-ru' -> 'ru')
  const langCode = browserLang.split('-')[0] as Locale;
  if (locales.includes(langCode)) {
    return langCode;
  }

  // Проверяем все языки браузера (navigator.languages)
  if (navigator.languages) {
    for (const lang of navigator.languages) {
      const code = lang.toLowerCase().split('-')[0] as Locale;
      if (locales.includes(code)) {
        return code;
      }
    }
  }

  return defaultLocale;
}

export const useLanguageStore = create<LanguageState>()(
  persist(
    (set, get) => ({
      locale: defaultLocale,
      initialized: false,
      setLocale: (locale: Locale) => {
        set({ locale });
        // Update HTML lang attribute
        if (typeof document !== 'undefined') {
          document.documentElement.lang = locale;
        }
      },
      initialize: () => {
        if (get().initialized) {
          return;
        }

        // Check if locale is already set (from persist)
        const currentLocale = get().locale;
        if (currentLocale && currentLocale !== defaultLocale) {
          set({ initialized: true });
          if (typeof document !== 'undefined') {
            document.documentElement.lang = currentLocale;
          }
          return;
        }

        // Detect from browser language
        const browserLocale = getBrowserLocale();
        set({ locale: browserLocale, initialized: true });
        if (typeof document !== 'undefined') {
          document.documentElement.lang = browserLocale;
        }
      },
    }),
    {
      name: 'language-store',
    }
  )
);

