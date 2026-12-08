// UI languages. Codes follow the Chrome Web Store / _locales names (en_GB, pt_BR, zh_TW…), so one list serves
// the language menu, the saved setting and the store listing. Russian is the source language of the strings.

export interface LangInfo {
  /** code as saved in localStorage and used for src/data/i18n/<code>.json */
  code: string;
  /** name in the language itself, shown in the menu */
  name: string;
  /** right-to-left script */
  rtl?: boolean;
}

export const LANG_LIST: readonly LangInfo[] = [
  { code: 'am', name: 'አማርኛ' },
  { code: 'ar', name: 'العربية', rtl: true },
  { code: 'bg', name: 'Български' },
  { code: 'bn', name: 'বাংলা' },
  { code: 'ca', name: 'Català' },
  { code: 'cs', name: 'Čeština' },
  { code: 'da', name: 'Dansk' },
  { code: 'de', name: 'Deutsch' },
  { code: 'el', name: 'Ελληνικά' },
  { code: 'en', name: 'English' },
  { code: 'en_GB', name: 'English (UK)' },
  { code: 'es', name: 'Español (España)' },
  { code: 'es_419', name: 'Español (Latinoamérica)' },
  { code: 'et', name: 'Eesti' },
  { code: 'fa', name: 'فارسی', rtl: true },
  { code: 'fi', name: 'Suomi' },
  { code: 'fil', name: 'Filipino' },
  { code: 'fr', name: 'Français' },
  { code: 'gu', name: 'ગુજરાતી' },
  { code: 'he', name: 'עברית', rtl: true },
  { code: 'hi', name: 'हिन्दी' },
  { code: 'hr', name: 'Hrvatski' },
  { code: 'hu', name: 'Magyar' },
  { code: 'id', name: 'Bahasa Indonesia' },
  { code: 'it', name: 'Italiano' },
  { code: 'ja', name: '日本語' },
  { code: 'kn', name: 'ಕನ್ನಡ' },
  { code: 'ko', name: '한국어' },
  { code: 'lt', name: 'Lietuvių' },
  { code: 'lv', name: 'Latviešu' },
  { code: 'ml', name: 'മലയാളം' },
  { code: 'mr', name: 'मराठी' },
  { code: 'ms', name: 'Bahasa Melayu' },
  { code: 'nl', name: 'Nederlands' },
  { code: 'no', name: 'Norsk bokmål' },
  { code: 'pl', name: 'Polski' },
  { code: 'pt_BR', name: 'Português (Brasil)' },
  { code: 'pt_PT', name: 'Português (Portugal)' },
  { code: 'ro', name: 'Română' },
  { code: 'ru', name: 'Русский' },
  { code: 'sk', name: 'Slovenčina' },
  { code: 'sl', name: 'Slovenščina' },
  { code: 'sr', name: 'Српски' },
  { code: 'sv', name: 'Svenska' },
  { code: 'sw', name: 'Kiswahili' },
  { code: 'ta', name: 'தமிழ்' },
  { code: 'te', name: 'తెలుగు' },
  { code: 'th', name: 'ไทย' },
  { code: 'tr', name: 'Türkçe' },
  { code: 'uk', name: 'Українська' },
  { code: 'vi', name: 'Tiếng Việt' },
  { code: 'zh_CN', name: '简体中文' },
  { code: 'zh_TW', name: '繁體中文' },
];

const BY_CODE = new Map(LANG_LIST.map(l => [l.code, l]));
export const isLang = (c: string | null | undefined): c is string => !!c && BY_CODE.has(c);
export const isRtl = (c: string): boolean => !!BY_CODE.get(c)?.rtl;
/** BCP 47 tag for <html lang>: en_GB → en-GB, es_419 → es-419, no → nb */
export const htmlLang = (c: string): string => (c === 'no' ? 'nb' : c.replace('_', '-'));

/** Browser language (navigator.language) → the closest UI language */
export function fromBrowser(tag: string | null | undefined): string {
  const t = (tag || '').toLowerCase().replace('_', '-');
  const [base, region = ''] = t.split('-');
  if (!base) return 'en';
  if (base === 'zh') return /^(tw|hk|mo|hant)$/.test(region) || t.includes('hant') ? 'zh_TW' : 'zh_CN';
  if (base === 'pt') return region === 'pt' || region === 'ao' || region === 'mz' ? 'pt_PT' : 'pt_BR';
  if (base === 'es') return !region || region === 'es' ? 'es' : 'es_419';
  if (base === 'en') return /^(gb|uk|ie|au|nz|za|in)$/.test(region) ? 'en_GB' : 'en';
  if (base === 'nb' || base === 'nn' || base === 'no') return 'no';
  if (base === 'tl' || base === 'fil') return 'fil';
  if (base === 'iw') return 'he';
  if (base === 'in') return 'id';
  if (base === 'be') return 'ru';
  return isLang(base) ? base : 'en';
}
