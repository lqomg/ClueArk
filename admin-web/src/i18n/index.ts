import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import {
  getAdminLocale,
  setAdminLocale,
  type AdminSupportedLocale,
} from '@/i18n/localeStorage';
import { en } from '@/i18n/locales/en';
import { zhCN } from '@/i18n/locales/zh-CN';

const resources = {
  en: { translation: en },
  'zh-CN': { translation: zhCN },
  // OSS: ja/ko fall back to English until dedicated admin catalogs exist
  ja: { translation: en },
  ko: { translation: en },
};

const initialLocale = getAdminLocale();

void i18n.use(initReactI18next).init({
  resources,
  lng: initialLocale,
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});

export function changeAdminLanguage(locale: AdminSupportedLocale): void {
  setAdminLocale(locale);
  if (typeof document !== 'undefined') {
    document.documentElement.lang = locale;
  }
  void i18n.changeLanguage(locale);
}

if (typeof document !== 'undefined') {
  document.documentElement.lang = initialLocale;
}

export type { AdminSupportedLocale };
export default i18n;
