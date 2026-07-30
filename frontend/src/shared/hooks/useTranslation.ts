'use client';

import { useMemo } from 'react';
import { Locale, getMessages, defaultLocale } from '@/i18n';
import { useLanguageStore } from '@/features/settings/model/useLanguageStore';

type NestedKeyOf<ObjectType extends object> = {
  [Key in keyof ObjectType & (string | number)]: ObjectType[Key] extends object
    ? `${Key}` | `${Key}.${NestedKeyOf<ObjectType[Key]>}`
    : `${Key}`;
}[keyof ObjectType & (string | number)];

export type TranslationKey = NestedKeyOf<import('@/i18n').Messages>;

export function useTranslation() {
  const { locale } = useLanguageStore();
  const messages = useMemo(() => getMessages(locale), [locale]);

  const t = (key: TranslationKey, params?: Record<string, string | number>): string => {
    const keys = key.split('.');
    let value: any = messages;

    for (const k of keys) {
      if (value && typeof value === 'object' && k in value) {
        value = value[k as keyof typeof value];
      } else {
        // Fallback to English if key not found
        const enMessages = getMessages('en');
        let enValue: any = enMessages;
        for (const enK of keys) {
          if (enValue && typeof enValue === 'object' && enK in enValue) {
            enValue = enValue[enK as keyof typeof enValue];
          } else {
            return key; // Return key if not found even in English
          }
        }
        value = enValue;
        break;
      }
    }

    if (typeof value !== 'string') {
      return key;
    }

    // Replace parameters
    if (params) {
      return value.replace(/\{(\w+)\}/g, (match, paramKey) => {
        return params[paramKey]?.toString() || match;
      });
    }

    return value;
  };

  return { t, locale };
}


