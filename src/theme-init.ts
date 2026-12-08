// Runs before first paint: applies the saved theme, language and accessibility settings and marks the page view:
// sidebar.html is the sidebar, `?welcome` / `?tab` is a full tab, anything else is the popup (popup.css sizes each).
// Loaded as a classic (non-module) <script> in <head>, so it is built separately and cannot import anything:
// the accessibility part repeats `applyA11y` from a11y.ts (tests/a11y.test.ts checks they agree).
(() => {
  const root = document.documentElement;
  root.dataset.view = /\/sidebar\.html$/.test(location.pathname) ? 'sidebar'
    : /[?&](welcome|tab)\b/.test(location.search) ? 'tab' : 'popup';
  try {
    const th = localStorage.getItem('theme');
    if (th === 'light' || th === 'dark') root.dataset.theme = th;
    const saved = localStorage.getItem('lang');
    // a rough guess for the first paint; popup.ts sets the exact language (src/langs.ts) once its dictionary is loaded
    const tag = (saved && /^[a-z]{2,3}(_[A-Za-z0-9]+)?$/.test(saved) ? saved : navigator.language || 'en').replace('_', '-');
    root.lang = /^be\b/i.test(tag) ? 'ru' : tag;
    root.dir = /^(ar|fa|he|iw)\b/i.test(tag) ? 'rtl' : 'ltr';

    const mq = (q: string) => typeof matchMedia === 'function' && matchMedia(q).matches;
    let o: Record<string, unknown> = {};
    try { const v = JSON.parse(localStorage.getItem('a11y') || 'null'); if (v && typeof v === 'object') o = v; } catch { /* broken JSON: defaults */ }
    const b = (k: string, d: boolean) => (typeof o[k] === 'boolean' ? (o[k] as boolean) : d);
    const size = Number(o.textSize);
    root.style.setProperty('--fs', String([1, 1.15, 1.3, 1.5].includes(size) ? size : 1));
    const flags: [string, boolean][] = [
      ['data-hc', b('highContrast', mq('(prefers-contrast: more)') || mq('(forced-colors: active)'))],
      ['data-rm', b('reduceMotion', mq('(prefers-reduced-motion: reduce)'))],
      ['data-rf', b('readableFont', false)],
      ['data-sp', b('spacing', false)],
      ['data-fr', b('focusRing', false)],
      ['data-ul', b('underlineLinks', false)],
    ];
    for (const [name, on] of flags) { if (on) root.setAttribute(name, ''); else root.removeAttribute(name); }
  } catch { /* storage unavailable: system settings stay */ }
})();
