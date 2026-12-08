// @vitest-environment happy-dom
// Accessibility settings: parsing, applying, and theme-init.ts doing the same before first paint.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyA11y, defaultA11y, parseA11y, TEXT_SIZES, type A11ySettings } from '../src/a11y';

// theme-init.ts is a classic script, not a module: import it by a computed path so it simply runs
const THEME_INIT = '../src/theme-init';

const noMedia = () => false;
const ATTRS = ['data-hc', 'data-rm', 'data-rf', 'data-sp', 'data-fr', 'data-ul'];
const snapshot = (root: HTMLElement) => ({ fs: root.style.getPropertyValue('--fs'), flags: ATTRS.filter(a => root.hasAttribute(a)) });

describe('settings', () => {
  it('defaults follow the system media queries', () => {
    expect(defaultA11y(noMedia)).toEqual({ textSize: 1, highContrast: false, reduceMotion: false, readableFont: false, spacing: false, focusRing: false, underlineLinks: false });
    const d = defaultA11y(q => q.includes('reduced-motion') || q.includes('forced-colors'));
    expect(d.reduceMotion).toBe(true);
    expect(d.highContrast).toBe(true);
  });
  it('saved values win over the defaults; broken or foreign values fall back', () => {
    expect(parseA11y('{"textSize":1.3,"spacing":true}', noMedia)).toMatchObject({ textSize: 1.3, spacing: true, focusRing: false });
    expect(parseA11y('{"textSize":7,"spacing":"yes"}', noMedia)).toMatchObject({ textSize: 1, spacing: false });
    expect(parseA11y('not json', noMedia)).toEqual(defaultA11y(noMedia));
    expect(parseA11y('null', noMedia)).toEqual(defaultA11y(noMedia));
    expect(parseA11y('{"reduceMotion":false}', () => true).reduceMotion).toBe(false);   // a saved "off" beats the system
  });
  it('apply sets and clears the attributes popup.css reacts to', () => {
    const root = document.createElement('div');
    applyA11y(root, { ...defaultA11y(noMedia), textSize: 1.5, highContrast: true, underlineLinks: true });
    expect(snapshot(root)).toEqual({ fs: '1.5', flags: ['data-hc', 'data-ul'] });
    applyA11y(root, defaultA11y(noMedia));
    expect(snapshot(root)).toEqual({ fs: '1', flags: [] });
  });
});

describe('theme-init.ts agrees with applyA11y', () => {
  afterEach(() => { localStorage.clear(); vi.resetModules(); });
  const cases: Partial<A11ySettings>[] = [{}, { textSize: 1.15, focusRing: true }, { textSize: TEXT_SIZES[3], highContrast: true, reduceMotion: true, readableFont: true, spacing: true, focusRing: true, underlineLinks: true }];
  for (const c of cases) {
    it(`same attributes for ${JSON.stringify(c)}`, async () => {
      localStorage.setItem('a11y', JSON.stringify(c));
      const root = document.documentElement;
      for (const a of ATTRS) root.removeAttribute(a);
      await import(/* @vite-ignore */ THEME_INIT);
      const fromInit = snapshot(root);
      const ref = document.createElement('div');
      applyA11y(ref, parseA11y(JSON.stringify(c)));
      expect(fromInit).toEqual(snapshot(ref));
    });
  }
  it('marks the page view and resolves the language', async () => {
    localStorage.setItem('lang', 'uk');
    await import(/* @vite-ignore */ THEME_INIT);
    expect(document.documentElement.dataset.view).toBe('popup');
    expect(document.documentElement.lang).toBe('uk');
  });
});
