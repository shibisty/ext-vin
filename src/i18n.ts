// UI language. Russian is the source language (strings in the code); every other language is produced by
// substitution: every known Russian fragment is replaced with its translation, longest fragment first,
// with word boundaries checked for fragments that start or end with a letter. Unknown fragments stay as they are.
import { EN as EN_MAIN } from './data/i18n-en';
import { EN_EXTRA } from './data/i18n-en-extra';
import { NH_EXTRA_EN } from './data/nhtsa-elements';
import { USSR_EN } from './data/ussr';
import { UK } from './data/i18n-uk';
import { LANG_LIST, isLang, fromBrowser } from './langs';

// the main dictionary wins: additions never change phrases that are already translated
const EN: Record<string, string> = { ...USSR_EN, ...NH_EXTRA_EN, ...EN_EXTRA, ...EN_MAIN };

/** UI language code (see src/langs.ts); 'ru' is the source language */
export type Lang = string;
export const LANGS: readonly Lang[] = LANG_LIST.map(l => l.code);
/** Adds "Capitalised" twins of lower-case keys: the UI capitalises some Russian phrases before translating them */
function withCapitals(d: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = { ...d };
  for (const [k, v] of Object.entries(d)) {
    if (!/^[а-яё]/.test(k)) continue;
    const K = k[0].toUpperCase() + k.slice(1);
    if (!(K in out)) out[K] = v ? v[0].toUpperCase() + v.slice(1) : v;
  }
  return out;
}
// English stays as it was (its golden snapshot is fixed); Ukrainian also matches capitalised phrases.
// Other languages are loaded on demand (loadLang) from src/data/i18n/<code>.json.
const DICTS: Record<string, Record<string, string>> = { en: EN, en_US: EN, uk: withCapitals(UK) };

/**
 * The other dictionaries are keyed by the English text, not the Russian source: translators work from English,
 * and the English dictionary links every Russian fragment to it. A missing entry falls back to English.
 */
const LOADERS = import.meta.glob<Record<string, string>>('./data/i18n/*.json', { import: 'default' });
const loaderFor = (l: Lang) => LOADERS[`./data/i18n/${l}.json`];

/** Builds a Russian-keyed dictionary from an English-keyed translation table */
export function fromEnglish(t: Readonly<Record<string, string>>): Record<string, string> {
  const d: Record<string, string> = {};
  for (const [ru, en] of Object.entries(EN)) d[ru] = Object.prototype.hasOwnProperty.call(t, en) ? t[en] : en;
  return withCapitals(d);
}

/** Loads the dictionary of a language (no-op for ru, en, uk and languages already loaded) */
export async function loadLang(l: Lang): Promise<void> {
  if (l === 'ru' || DICTS[l]) return;
  const load = loaderFor(l);
  if (!load) return;
  DICTS[l] = fromEnglish(await load());
}
/** Languages that have a dictionary file (besides ru, en, uk) */
export const hasDictionary = (l: Lang): boolean => l === 'ru' || l === 'en' || l === 'uk' || !!loaderFor(l);

const CYR = /[А-Яа-яЁёІіЇїЄєҐґ]/;
const LETTER = 'А-Яа-яЁёІіЇїЄєҐґ';
let lang: Lang = 'ru';
const RE: Partial<Record<Lang, RegExp>> = {};
export const getLang = (): Lang => lang;
/** Switches the language; call loadLang first, otherwise an unloaded language shows English */
export function setLang(l: string | null | undefined): void { lang = l && (l === 'ru' || isLang(l)) ? l : 'ru'; }

/** Saved choice, or the browser language when there is none ('auto'); see fromBrowser in langs.ts */
export function resolveLang(saved: string | null | undefined, browser: string | null | undefined): Lang {
  if (isLang(saved)) return saved;
  return fromBrowser(browser);
}

/** The dictionary for a language (Russian fragment → translation); used by tests */
export const dictionary = (l: Lang): Readonly<Record<string, string>> => DICTS[l] || EN;

function build(dict: Record<string, string>): RegExp {
  const keys = Object.keys(dict).filter(k => k.length).sort((a, b) => b.length - a.length);
  const startsLetter = new RegExp(`^[${LETTER}]`), endsLetter = new RegExp(`[${LETTER}]$`);
  const part = (k: string) => (startsLetter.test(k) ? `(?<![${LETTER}])` : '') + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + (endsLetter.test(k) ? `(?![${LETTER}])` : '');
  return new RegExp(keys.map(part).join('|'), 'g');
}

/** Russian string → the current language. Unknown fragments stay as they are. */
export function tr(s: string): string;
export function tr(s: string | null | undefined): string | null | undefined;
export function tr(s: string | null | undefined): string | null | undefined {
  if (lang === 'ru' || s == null) return s;
  return trTo(lang, String(s));
}

/** Translate into a given language regardless of the current one */
export function trTo(l: Lang, s: string): string {
  if (l === 'ru' || !CYR.test(s)) return s;
  const key = DICTS[l] ? l : 'en';
  const dict = DICTS[key];
  const re = RE[key] || (RE[key] = build(dict));
  return s.replace(re, m => dict[m]);
}
