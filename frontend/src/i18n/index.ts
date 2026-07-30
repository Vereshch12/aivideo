import { Locale, defaultLocale, locales, localeNames } from './config';
import enMessages from './messages/en.json';
import ruMessages from './messages/ru.json';
import esMessages from './messages/es.json';
import frMessages from './messages/fr.json';
import deMessages from './messages/de.json';

export type Messages = typeof enMessages;

const messages: Record<Locale, Messages> = {
  en: enMessages,
  ru: ruMessages,
  es: esMessages,
  fr: frMessages,
  de: deMessages,
};

export function getMessages(locale: Locale): Messages {
  return messages[locale] || messages[defaultLocale];
}

export { locales, defaultLocale, localeNames };
export type { Locale };

