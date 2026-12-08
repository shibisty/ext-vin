// Takes the README screenshots (docs/screenshots/*.png) from a built extension in headless Chrome.
//
// Run after `npm run build:chrome`:
//   node tools/screenshots.mjs
// Needs Playwright (any install: `npm i -D playwright`, or point PLAYWRIGHT at its index.mjs)
// and Chrome or Chromium that can load unpacked extensions (CHROME=path/to/chrome; Chrome for Testing works).
// Photos (Wikipedia) and recalls (NHTSA API) need the network, so they are switched off / not captured.
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(import.meta.dirname, '..');
const ext = join(root, 'dist/chrome');
const out = join(root, 'docs/screenshots');
const pw = process.env.PLAYWRIGHT ? await import(pathToFileURL(process.env.PLAYWRIGHT).href) : await import('playwright');
const { chromium } = pw.default ?? pw;
const VIN = '1HGCM82633A004352';
const W = 400;

mkdirSync(out, { recursive: true });
const profile = mkdtempSync(join(tmpdir(), 'vin-shots-'));
const ctx = await chromium.launchPersistentContext(profile, {
  executablePath: process.env.CHROME || undefined,
  headless: true,
  locale: 'en-US',
  colorScheme: 'light',
  viewport: { width: W, height: 640 },
  deviceScaleFactor: 2,
  args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`, '--headless=new'],
});

try {
  const sw = ctx.serviceWorkers()[0] ?? await ctx.waitForEvent('serviceworker', { timeout: 15000 });
  const base = `chrome-extension://${sw.url().split('/')[2]}`;
  // the install welcome tab (opened by background.js): keep it for the welcome shot
  let welcome;
  for (let i = 0; i < 50 && !welcome; i++) {
    welcome = ctx.pages().find(p => p.url().startsWith('chrome-extension://'));  // ?welcome is stripped after load
    if (!welcome) await new Promise(r => setTimeout(r, 200));
  }
  if (!welcome) throw new Error('the welcome tab did not open');
  for (const p of ctx.pages()) if (p !== welcome) await p.close();

  /** Opens a fresh page with the given storage. */
  const open = async (storage = {}, file = 'popup.html', size = { width: W, height: 640 }) => {
    const page = await ctx.newPage();
    await page.setViewportSize(size);
    await page.goto(`${base}/${file}`);
    await page.evaluate(s => {
      localStorage.clear();
      localStorage.setItem('onboarded', '1');
      localStorage.setItem('photos', 'off');
      localStorage.setItem('lang', 'en');
      for (const [k, v] of Object.entries(s)) v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v);
    }, storage);
    await page.reload();
    await page.waitForSelector('#vin');
    return page;
  };
  const decode = async (page, vin = VIN) => {
    await page.fill('#vin', vin);
    await page.press('#vin', 'Enter');
    await page.waitForSelector('#out .vin');
    await page.waitForTimeout(400);
  };
  const tab = async (page, name) => {
    await page.click(`.tab[data-tab="${name}"]`);
    await page.waitForTimeout(500);
  };
  /** Screenshot of the popup-sized top part of the page. */
  const shot = async (page, name, height = 640) => {
    await page.evaluate(() => { document.activeElement?.blur(); window.scrollTo(0, 0); });
    await page.waitForTimeout(100);
    const h = Math.min(height, await page.evaluate(() => document.documentElement.scrollHeight));
    await page.screenshot({ path: join(out, `${name}.png`), clip: { x: 0, y: 0, width: page.viewportSize().width, height: h } });
    console.log('saved', name);
  };

  // 1. welcome: accessibility settings on first install
  await welcome.setViewportSize({ width: 720, height: 760 });
  await welcome.waitForSelector('#dlgA11y[open]');
  await welcome.waitForTimeout(300);
  await welcome.screenshot({ path: join(out, 'welcome.png') });
  console.log('saved welcome');
  await welcome.close();

  let p = await open();
  await decode(p);
  await shot(p, 'decode');
  await tab(p, 'rules');
  await shot(p, 'rules');
  await tab(p, 'gen');
  await shot(p, 'generator');
  await tab(p, 'game');
  await shot(p, 'game');
  await p.close();

  // 2. the tour (third step points at the decoding result)
  p = await open();
  await p.click('#tourBtn');
  await p.waitForSelector('.tour-card');
  for (let i = 0; i < 2; i++) { await p.keyboard.press('ArrowRight'); await p.waitForTimeout(500); }
  await shot(p, 'tour');
  await p.keyboard.press('Escape');
  await p.close();

  // 3. dark theme, high contrast with large text, Ukrainian UI
  p = await open({ theme: 'dark' });
  await decode(p);
  await shot(p, 'dark');
  await p.close();

  p = await open({ a11y: JSON.stringify({ textSize: 1.3, highContrast: true, focusRing: true, underlineLinks: true }) }, 'popup.html', { width: 520, height: 700 });
  await decode(p);
  await shot(p, 'high-contrast', 700);
  await p.close();

  p = await open({ lang: 'uk' });
  await decode(p);
  await shot(p, 'ukrainian');
  await p.close();

  // 4. sidebar view: a wider panel
  const sb = await open({}, 'sidebar.html', { width: 480, height: 760 });
  await decode(sb, 'WVWZZZ1J93W386752');
  await shot(sb, 'sidebar', 760);
  await sb.close();
} finally {
  await ctx.close();
  rmSync(profile, { recursive: true, force: true });
}
