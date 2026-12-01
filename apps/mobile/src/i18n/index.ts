/** i18n (spec §9.16): English + Kiswahili, all strings via keys. */

import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { Platform } from 'react-native';

import en from './en.json';
import sw from './sw.json';

export type Language = 'en' | 'sw';

/** Persisted language override set by Settings. */
let storedLanguage: Language | null = null;

export function setStoredLanguage(language: Language | null): void {
  storedLanguage = language;
  void i18n.changeLanguage(language ?? deviceLanguage());
}

export function deviceLanguage(): Language {
  const tag = Platform.OS === 'ios' ? (Platform as { NativeModules?: { SettingsManager?: { settings?: { AppleLocale?: string } } } }).NativeModules?.SettingsManager?.settings?.AppleLocale : undefined;
  const locale = tag ?? (typeof navigator !== 'undefined' ? navigator.language : 'en');
  return locale?.toLowerCase().startsWith('sw') ? 'sw' : 'en';
}

export function currentLanguage(): Language {
  const lang = i18n.language;
  return lang === 'sw' ? 'sw' : 'en';
}

void i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    sw: { translation: sw },
  },
  lng: storedLanguage ?? deviceLanguage(),
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});

export default i18n;
