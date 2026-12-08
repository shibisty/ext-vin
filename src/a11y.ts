// Accessibility settings: text size, contrast, motion, readable font, text spacing, focus ring, link underlines.
// Stored in localStorage (`a11y`) so the popup, the sidebar and the welcome tab share them; applied as attributes
// on <html> (see popup.css). theme-init.ts repeats `applyA11y` before first paint (it cannot import modules);
// tests/a11y.test.ts keeps the two in step.

export interface A11ySettings {
  /** Text scale: 1, 1.15, 1.3 or 1.5 (also widens the popup) */
  textSize: number;
  highContrast: boolean;
  reduceMotion: boolean;
  /** Wider, plainer font for body text (VIN characters stay monospace) */
  readableFont: boolean;
  /** WCAG 1.4.12 text spacing: line height 1.7, letter and word spacing */
  spacing: boolean;
  /** Thick focus outline on every focusable element */
  focusRing: boolean;
  underlineLinks: boolean;
}

export const TEXT_SIZES = [1, 1.15, 1.3, 1.5] as const;
export const A11Y_KEY = 'a11y';
export const ONBOARDED_KEY = 'onboarded';

type Media = (q: string) => boolean;
const media: Media = q => typeof matchMedia === 'function' && matchMedia(q).matches;

/** Defaults follow the system: reduced motion and higher contrast are picked up from media queries */
export function defaultA11y(mq: Media = media): A11ySettings {
  return {
    textSize: 1,
    highContrast: mq('(prefers-contrast: more)') || mq('(forced-colors: active)'),
    reduceMotion: mq('(prefers-reduced-motion: reduce)'),
    readableFont: false,
    spacing: false,
    focusRing: false,
    underlineLinks: false,
  };
}

/** Saved settings merged over the defaults; anything malformed falls back to the default value */
export function parseA11y(raw: string | null, mq: Media = media): A11ySettings {
  const d = defaultA11y(mq);
  let o: Record<string, unknown> = {};
  try { const v = raw ? JSON.parse(raw) : null; if (v && typeof v === 'object') o = v as Record<string, unknown>; } catch { /* broken JSON: defaults */ }
  const bool = (k: keyof A11ySettings): boolean => (typeof o[k] === 'boolean' ? (o[k] as boolean) : (d[k] as boolean));
  const size = Number(o.textSize);
  return {
    textSize: (TEXT_SIZES as readonly number[]).includes(size) ? size : d.textSize,
    highContrast: bool('highContrast'),
    reduceMotion: bool('reduceMotion'),
    readableFont: bool('readableFont'),
    spacing: bool('spacing'),
    focusRing: bool('focusRing'),
    underlineLinks: bool('underlineLinks'),
  };
}

export function loadA11y(mq: Media = media): A11ySettings {
  let raw: string | null = null;
  try { raw = localStorage.getItem(A11Y_KEY); } catch { /* no storage */ }
  return parseA11y(raw, mq);
}

export function saveA11y(s: A11ySettings): void {
  try { localStorage.setItem(A11Y_KEY, JSON.stringify(s)); } catch { /* no storage */ }
}

/** Set the attributes popup.css reacts to. Keep in step with theme-init.ts */
export function applyA11y(root: HTMLElement, s: A11ySettings): void {
  root.style.setProperty('--fs', String(s.textSize));
  const flag = (name: string, on: boolean) => { if (on) root.setAttribute(name, ''); else root.removeAttribute(name); };
  flag('data-hc', s.highContrast);
  flag('data-rm', s.reduceMotion);
  flag('data-rf', s.readableFont);
  flag('data-sp', s.spacing);
  flag('data-fr', s.focusRing);
  flag('data-ul', s.underlineLinks);
}

export function isOnboarded(): boolean {
  try { return localStorage.getItem(ONBOARDED_KEY) === '1'; } catch { return true; }
}
export function setOnboarded(): void {
  try { localStorage.setItem(ONBOARDED_KEY, '1'); } catch { /* no storage */ }
}
