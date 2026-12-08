// Checks of every dictionary in src/data/i18n/*.json (languages keyed by the English text, see src/i18n.ts)
// and of the store listing in public/_locales.
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { dictionary, loadLang, setLang, tr, trTo, hasDictionary } from '../src/i18n';
import { LANG_LIST, isLang } from '../src/langs';
import { decodeLocal, isIso } from '../src/decode';
import { explainPositions } from '../src/explain';

const root = resolve(__dirname, '..');
const SAMPLES = ['1HGCM82633A004352', 'WVWZZZ1J93W386752', 'JT2AE86C*A0******', 'XTA21099041234567', 'SALLDHMF7AA123456'];
const dir = resolve(root, 'src/data/i18n');
const files = readdirSync(dir).filter(f => f.endsWith('.json'));
const english = new Set(Object.values(dictionary('en')));
const digits = (s: string) => (s.match(/\d+/g) || []).sort().join(',');
const count = (s: string, ch: string) => s.split(ch).length - 1;
// letters that Russian uses and the language does not: their presence means an untranslated Russian fragment
// (Bulgarian writes ъ itself, so only ы and э give Russian away there)
const RU_ONLY = /[ыэъЫЭЪ]/;
const RU_ONLY_BG = /[ыэЫЭ]/;
// Cyrillic-script languages
const CYRILLIC = new Set(['ru', 'uk', 'bg', 'sr']);

describe('UI dictionaries', () => {
  it('every UI language except ru, en and uk has a dictionary file', () => {
    for (const l of LANG_LIST) if (!['ru', 'en', 'uk'].includes(l.code)) expect(files, l.code).toContain(`${l.code}.json`);
    for (const f of files) expect(isLang(f.replace('.json', '')), f).toBe(true);
  });
  for (const f of files) {
    const code = f.replace('.json', '');
    const t: Record<string, string> = JSON.parse(readFileSync(resolve(dir, f), 'utf8'));
    it(`${code}: keys are English UI strings, numbers, quotes and edge spaces are kept`, () => {
      const bad: string[] = [];
      for (const [en, v] of Object.entries(t)) {
        if (!english.has(en)) { bad.push(`unknown key ${JSON.stringify(en)}`); continue; }
        if (digits(en) !== digits(v)) bad.push(`digits ${JSON.stringify(en)} → ${JSON.stringify(v)}`);
        for (const ch of '«»{}') if (count(en, ch) !== count(v, ch)) bad.push(`${ch} ${JSON.stringify(en)} → ${JSON.stringify(v)}`);
        // edge spaces follow English; a language may add a single space where English has none ("5-seat" → "5 places")
        const edge = (a: string, b: string) => a === b || (a === '' && b === ' ');
        if (!edge(en.match(/^\s*/)![0], v.match(/^\s*/)![0]) || !edge(en.match(/\s*$/)![0], v.match(/\s*$/)![0])) bad.push(`spaces ${JSON.stringify(en)}`);
      }
      expect(bad).toEqual([]);
    });
    it(`${code}: a decoding comes out without Russian fragments`, async () => {
      await loadLang(code);
      expect(hasDictionary(code)).toBe(true);
      const texts: string[] = [];
      const walk = (x: unknown): void => {
        if (typeof x === 'string') { if (/[А-Яа-я]/.test(x)) texts.push(x); }
        else if (Array.isArray(x)) x.forEach(walk);
        else if (x && typeof x === 'object') Object.values(x).forEach(walk);
      };
      for (const vin of SAMPLES) {
        const d = decodeLocal(vin);
        walk(d);
        if (isIso(d)) walk(explainPositions(vin, d, null));
      }
      const out = texts.map(s => trTo(code, s)).join('\n');
      if (CYRILLIC.has(code)) expect(out).not.toMatch(code === 'bg' ? RU_ONLY_BG : RU_ONLY);
      else expect(out).not.toMatch(/[А-Яа-яЁё]/);
    });
  }
  it('an unloaded language shows English, not Russian', () => {
    setLang('xx');
    expect(tr('Расшифровать')).toBe('Расшифровать');
    setLang('ru');
  });
});

describe('store listing (_locales)', () => {
  const locales = readdirSync(resolve(root, 'public/_locales'));
  it('has every Chrome Web Store language', () => {
    const want = 'ar am bg bn ca cs da de el en en_GB en_US es es_419 et fa fi fil fr gu he hi hr hu id it ja kn ko lt lv ml mr ms nl no pl pt_BR pt_PT ro ru sk sl sr sv sw ta te th tr uk vi zh_CN zh_TW'.split(' ');
    expect(locales.sort()).toEqual(want.sort());
  });
  for (const l of locales) {
    it(`${l}: name and description fit the store limits`, () => {
      const p = resolve(root, 'public/_locales', l, 'messages.json');
      expect(existsSync(p)).toBe(true);
      const m = JSON.parse(readFileSync(p, 'utf8'));
      expect(m.appName.message.length).toBeLessThanOrEqual(45);
      expect(m.appDesc.message.length).toBeLessThanOrEqual(132);
      expect(m.appShortName.message.length).toBeGreaterThan(0);
    });
  }
});
