// Ukrainian: complete dictionary, no Russian left in the decoder's output, language choice.
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { EN } from '../src/data/i18n-en';
import { EN_EXTRA } from '../src/data/i18n-en-extra';
import { NH_EXTRA_EN } from '../src/data/nhtsa-elements';
import { UK_MAIN } from '../src/data/i18n-uk';
import { USSR_EN } from '../src/data/ussr';
import { dictionary, resolveLang, setLang, tr, trTo } from '../src/i18n';

const RU_ONLY = /[ыэъёЫЭЪЁ]/;
const WORD = /[А-Яа-яЁёІіЇїЄєҐґ'’]+/g;

describe('Ukrainian dictionary', () => {
  afterEach(() => setLang('ru'));
  it('has every key of the English dictionaries (except the former-USSR plant list)', () => {
    const missing = Object.keys({ ...EN, ...EN_EXTRA, ...NH_EXTRA_EN }).filter(k => !(k in UK_MAIN));
    expect(missing).toEqual([]);
  });
  it('values keep the edge spaces and the numbers of their keys and use no Russian-only letters', () => {
    const edge = (s: string) => [/^\s*/.exec(s)![0], /\s*$/.exec(s)![0]];
    const nums = (s: string) => (s.match(/\d+/g) || []).sort();
    const bad = Object.entries(UK_MAIN).filter(([k, v]) => RU_ONLY.test(v) || edge(k).join('|') !== edge(v).join('|') || nums(k).join() !== nums(v).join());
    expect(bad).toEqual([]);
  });
  it('the decoder output of the golden numbers is fully Ukrainian (company names in quotes aside)', () => {
    const g = JSON.parse(readFileSync(new URL('./fixtures/golden.json', import.meta.url), 'utf8'));
    const strs = new Set<string>();
    const walk = (x: unknown): void => {
      if (typeof x === 'string') { if (/[А-Яа-яЁё]/.test(x)) strs.add(x); }
      else if (Array.isArray(x)) x.forEach(walk);
      else if (x && typeof x === 'object') Object.values(x).forEach(walk);
    };
    walk(g.records);
    // a word is "left in Russian" when no Ukrainian value uses it and it is not part of a former-USSR proper name
    const ukWords = new Set(Object.values(dictionary('uk')).flatMap(v => v.toLowerCase().match(WORD) || []));
    const names = new Set(Object.keys(USSR_EN).flatMap(k => k.toLowerCase().match(WORD) || []));
    const left = [...strs].flatMap(s => (trTo('uk', s).replace(/«[^»]*»|„[^“]*“/g, '').match(WORD) || [])
      .filter(w => /[А-Яа-яЁё]/.test(w) && !ukWords.has(w.toLowerCase()) && !names.has(w.toLowerCase())).map(w => `${w} ← ${s.slice(0, 60)}`));
    expect(left).toEqual([]);
  });
  it('tr follows the chosen language', () => {
    setLang('uk');
    expect(tr('Модельный год')).toBe('Модельний рік');
    expect(tr('Второй символ WMI: производитель; вместе с первым определяет страну')).toBe('Другий символ WMI: виробник; разом із першим визначає країну');
    setLang('en');
    expect(tr('Модельный год')).toBe('Model year');
  });
});

describe('language choice', () => {
  it('a saved choice wins, otherwise the browser language decides', () => {
    expect(resolveLang('uk', 'en-US')).toBe('uk');
    expect(resolveLang(null, 'uk-UA')).toBe('uk');
    expect(resolveLang(null, 'ru-RU')).toBe('ru');
    expect(resolveLang(null, 'be')).toBe('ru');
    expect(resolveLang(null, 'de-DE')).toBe('de');
    expect(resolveLang('auto', 'pl')).toBe('pl');
    expect(resolveLang(null, 'xx-YY')).toBe('en');
    expect(resolveLang(null, 'pt-PT')).toBe('pt_PT');
    expect(resolveLang(null, 'pt')).toBe('pt_BR');
    expect(resolveLang(null, 'es-MX')).toBe('es_419');
    expect(resolveLang(null, 'es')).toBe('es');
    expect(resolveLang(null, 'zh-HK')).toBe('zh_TW');
    expect(resolveLang(null, 'zh-Hant-TW')).toBe('zh_TW');
    expect(resolveLang(null, 'zh-CN')).toBe('zh_CN');
    expect(resolveLang(null, 'en-GB')).toBe('en_GB');
    expect(resolveLang(null, 'nb-NO')).toBe('no');
    expect(resolveLang(null, 'iw')).toBe('he');
    expect(resolveLang(null, 'tl')).toBe('fil');
    expect(resolveLang('fr', 'de')).toBe('fr');
  });
});
