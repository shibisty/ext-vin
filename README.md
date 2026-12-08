# VIN Decoder

A browser extension for Chrome and Firefox (Manifest V3) with a popup and a sidebar: VIN decoding from local tables, an offline copy of the NHTSA vPIC database, recall campaigns, a VIN generator and the "Guess the VIN" game. The UI is available in English, Russian and Ukrainian, with accessibility settings and a short guided tour.
Written in TypeScript, built with Vite, tested with Vitest.

## Screenshots

| Decoding | Rules by character | Generator |
|---|---|---|
| ![Decoding a VIN](docs/screenshots/decode.png) | ![Per-character rules](docs/screenshots/rules.png) | ![VIN generator](docs/screenshots/generator.png) |

| "Guess the VIN" game | Dark theme | Ukrainian UI |
|---|---|---|
| ![Game](docs/screenshots/game.png) | ![Dark theme](docs/screenshots/dark.png) | ![Ukrainian UI](docs/screenshots/ukrainian.png) |

| Welcome and accessibility settings | Window tour |
|---|---|
| ![Accessibility settings on first install](docs/screenshots/welcome.png) | ![Tour step](docs/screenshots/tour.png) |

| High contrast, 130 % text | Sidebar |
|---|---|
| ![High contrast with large text](docs/screenshots/high-contrast.png) | ![Sidebar](docs/screenshots/sidebar.png) |

The screenshots are taken by `npm run screenshots` (see [Screenshots script](#screenshots-script)).

## Commands

```sh
npm install             # once
npm run build           # type check + build for Chrome and Firefox (without the Mitchell 1 reference)
npm run build:chrome    # Chrome only → dist/chrome
npm run build:firefox   # Firefox only → dist/firefox
npm run build:mitchell  # both builds with the Mitchell 1 reference
npm run dev             # rebuild dist/chrome on every change (with source maps, no zip)
npm run dev:firefox     # the same for dist/firefox
npm test                # all tests
npm run typecheck       # type check only
npm run screenshots     # retake docs/screenshots from dist/chrome (needs Playwright and Chrome)
```

The build puts the unpacked extension into `dist/chrome` and `dist/firefox`, and next to them the store archives
`dist/vin-decoder-<version>-chrome.zip` and `dist/vin-decoder-<version>-firefox.zip` (with the reference, suffixed `-mitchell`).
The version comes from `package.json`. The `vite build --mode …` mode is made of parts joined with "-": `chrome` or `firefox`,
`mitchell`, `development` (for example, `--mode firefox-mitchell`).

Installing for testing:
- **Chrome**: `chrome://extensions` → "Developer mode" → "Load unpacked" → the `dist/chrome` folder. After `npm run dev`, just click "Reload" on the extension.
- **Firefox**: `about:debugging#/runtime/this-firefox` → "Load Temporary Add-on…" → the `dist/firefox/manifest.json` file (until the browser restarts) or the zip archive. Requires Firefox 142+.

## Popup and sidebar

There is a single UI (`popup.html`); the build copies it to `sidebar.html` for the sidebar. `theme-init.js` sets the page view
from the file name and query (`<html data-view="popup|sidebar|tab">`): the popup is 400 px wide (scaled with the text size),
the sidebar follows the panel width, and the welcome tab (`popup.html?welcome`) is centred at up to 720 px.

- **Chrome** (116+): the popup has an "◨ Open in sidebar" button (`chrome.sidePanel.open`); the panel is also available from Chrome's side panel menu.
- **Firefox**: the same button (`browser.sidebarAction.open`); the panel is also listed under "View → Sidebar".
- Both APIs open the panel only on a user action, so `open()` is called directly in the click handler, with no `await` before it (`src/sidebar.ts`).
- The popup and the sidebar are pages of the same extension and share `localStorage`: a language or theme change in the popup is applied to an open sidebar right away.

## Accessibility, welcome and tour

- **First install**: `background.js` opens `popup.html?welcome` in a tab (only on `install`, not on updates). The page shows the
  accessibility dialog in welcome mode: language, theme, text size (100–150 %), high contrast, reduced motion, readable font,
  wider spacing, strong focus ring, underlined links. Closing the dialog sets `onboarded`, so it is not shown again.
- **Later**: the **Aa** button in the header opens the same dialog, the **?** button starts the tour.
- Defaults follow the system: `prefers-contrast: more` / `forced-colors` turn on high contrast, `prefers-reduced-motion` turns off animation.
- Settings are stored in `localStorage` (`a11y`, JSON) and applied before the first paint by `theme-init.js` as attributes on `<html>`
  (`--fs`, `data-hc`, `data-rm`, `data-rf`, `data-sp`, `data-fr`, `data-ul`); all font sizes in `popup.css` scale with `--fs`.
- **Tour** (`src/tour.ts`): eight steps that highlight the input, the decoding result, the tabs and the header buttons. → / Enter go forward,
  ← back, Esc leaves; focus stays inside the tour card. Parts that are hidden (for example the sidebar button in Firefox without the API) are skipped.
- Keyboard: tabs follow the WAI-ARIA pattern (← → Home End), every control is reachable with Tab, status changes are announced through a live region.

## Languages

The UI, every decoding explanation and the store listing are available in 54 languages — the full list of Chrome Web Store locales:
ar, am, bg, bn, ca, cs, da, de, el, en, en_GB, en_US, es, es_419, et, fa, fi, fil, fr, gu, he, hi, hr, hu, id, it, ja, kn, ko, lt, lv, ml,
mr, ms, nl, no, pl, pt_BR, pt_PT, ro, ru, sk, sl, sr, sv, sw, ta, te, th, tr, uk, vi, zh_CN, zh_TW.

- The UI strings are written in Russian in the source (`popup.html`, `popup.ts`, data tables). `src/i18n.ts` replaces them, longest fragments first,
  with English (`src/data/i18n-en*.ts`) or Ukrainian (`src/data/i18n-uk.ts`), which are bundled.
- Every other language is a JSON file `src/data/i18n/<code>.json` keyed by the **English** text (`{"Plant": "Werk"}`): a Russian fragment is
  mapped to English and then to the language, and anything missing falls back to English, never to Russian. These files are loaded on demand
  (`import.meta.glob`), so a language costs nothing until it is chosen. `en_US` uses the English dictionary itself.
- The list of languages, their names in the menu and the right-to-left flag live in `src/langs.ts`. Arabic, Persian and Hebrew switch the window
  to `dir="rtl"` (the stylesheet uses logical properties); the VIN itself and its character boxes stay left-to-right.
- Settings → Language: **Same as browser** (default) or any of 53 languages (`en_US` is the same as English, so it has no separate menu entry). "Same as browser" takes the closest match for the browser's language
  (`pt-PT` → Português (Portugal), `es-MX` → Español (Latinoamérica), `zh-HK` → 繁體中文, `be` → Русский), English otherwise.
- The store name and description come from `public/_locales/<code>/messages.json` (`__MSG_appName__` etc. in the manifest, default `en`).
- All translations except Russian and English were made by Claude (machine translation) and have not been reviewed by native speakers
  (see NOTICE.txt). Brand and model names, codes and units stay as they are.
- Adding a language: add it to `LANG_LIST` in `src/langs.ts`, add `src/data/i18n/<code>.json` and `public/_locales/<code>/messages.json`.
  `tests/i18n-all.test.ts` checks every dictionary: known English keys, the same numbers, «» and {} as the key, edge spaces, and no Russian left in a decoding.

## Per-browser builds

The manifest is not stored in the repository: `src/manifest.ts` builds it (common part plus browser-specific differences), and
`build/extension-plugin.ts` writes it into the build. The same plugin creates `sidebar.html`, checks that the build contains every file the manifest refers to,
and on a regular build (not `--watch`) writes the zip with its own writer `build/zip.ts` (forward-slash paths, fixed timestamps — the archive is reproducible).

| | Chrome | Firefox |
|---|---|---|
| Sidebar | `side_panel` + `sidePanel` permission | `sidebar_action` |
| Minimum version | 116 | 142 |
| Code | minified | not minified (AMO review without separate sources) |
| Other | — | `browser_specific_settings.gecko`: id `vin-decoder@shibisty`, `data_collection_permissions: none` |

About Firefox:
- **Gecko id** `vin-decoder@shibisty` is a placeholder (the `GECKO_ID` constant in `src/manifest.ts`). It can be changed before the first AMO release, not after.
- **Data collection** is declared as `none`: there are no own servers and no analytics. The entered VIN is sent only to the NHTSA API (recalls and decoding),
  and only the model name is sent to Wikipedia for the photo (can be turned off in settings). If AMO review treats sending the VIN as data collection, add the
  category to `data_collection_permissions` in `src/manifest.ts`.
- Site permissions (`host_permissions`) are granted at install time in Firefox 127+; if the user revokes them, recalls and photos stop loading.
- Checking the archive with the AMO linter: `npx addons-linter dist/vin-decoder-<version>-firefox.zip` (currently 0 errors, 0 warnings).

## Mitchell 1 reference — a separate package

All data from the commercial Mitchell 1 "2009 VIN Decoding" reference, and the decoders built only on it, live in `src/mitchell.ts`
(tables: `src/data/legacy-us.ts`, `legacy-trucks.ts`, `euro-tables.ts`, `mitchell-engines.ts`). The core (`decode.ts`) works without them, on open sources only.

- Extension: `npm run build` builds without the reference (the module is not included), `npm run build:mitchell` (or `VIN_MITCHELL=1`) builds with it, for both browsers.
- Library and website: the package is enabled explicitly — `import { useMitchell } from './decode'; import { MITCHELL } from './mitchell'; useMitchell(MITCHELL);`
- Tests enable the package in `tests/setup.ts` (the golden snapshot was taken with it); `tests/mitchell.test.ts` checks how things work without it.

Without the package, formats known only from the reference are not recognized: AMC 1974–1980, US trucks and Jeep 1974–1980, Colt/Champ,
VW chassis number tails, Volvo and Jaguar numbers, Porsche and VW engine numbers, Mazda chassis numbers 1979–1980; for the rest, the "per the Mitchell 1 reference" rows disappear.

## Structure

```
popup.html            UI entry point (Vite); copied to sidebar.html at build time
build/
  extension-plugin.ts manifest.json, sidebar.html, build check, zip
  zip.ts              ZIP writer for store archives
src/
  manifest.ts         manifest for Chrome and Firefox
  background.ts       background script: opens the welcome tab on first install
  sidebar.ts          opening the sidebar (sidePanel / sidebarAction)
  a11y.ts             accessibility settings: defaults, storage, attributes on <html>
  tour.ts             guided tour of the window
  popup.ts            UI: tabs, decoding, recalls, generator, game, settings
  decode.ts           local decoder: ISO 3779, partial VINs, pre-1981 formats, JDM
  mitchell.ts         separate Mitchell 1 reference package (enabled via useMitchell)
  nhtsa.ts            offline vPIC decoder (spVinDecode algorithm) and VIN generator
  explain.ts          per-position rules and data sources
  game.ts             "Guess the VIN" game
  carimage.ts         model photo from Wikipedia / Wikimedia Commons
  i18n.ts             Russian source UI translated into the chosen language (dictionaries loaded on demand)
  langs.ts            the 53 UI languages: codes, names, right-to-left, browser language matching
  theme-init.ts       view, theme, language and accessibility before first paint (built as a separate classic script)
  types.ts            decoding result types
  data/               reference tables (vininfo, Wikibooks, Mitchell 1 and others, see NOTICE.txt)
  data/i18n/          UI dictionaries keyed by the English text, one JSON per language
public/               copied to dist/<browser> as is
  _locales/           store name and description in 54 languages
  nhtsa/              vPIC database: index, lookup, shards, specs (generated by tools/build_nhtsa.py)
docs/screenshots/     README screenshots (tools/screenshots.mjs)
tests/                Vitest; popup.test.ts, a11y.test.ts, tour.test.ts and carimage.test.ts run in happy-dom
tools/screenshots.mjs takes docs/screenshots from dist/chrome in headless Chrome
tools/build_nhtsa.py  builds public/nhtsa from a vPIC dump
tools/build_wmi_wiki.py   WMI dictionary (src/data/wmi-wiki.ts) from the Wikipedia article saved in tools/sources
tools/build_plants_us.py  GM/Ford/Chrysler plants (src/data/plants-us-wb.ts) from Wikibooks pages in tools/sources
tools/build_jdm_wiki.py   Japanese model chassis codes (src/data/jdm-wiki.ts) from Japanese Wikipedia infoboxes in tools/sources
tools/build_ussr.py       former USSR plant WMIs and model indices (src/data/ussr.ts) from the Russian Wikipedia export in tools/sources
tools/build_tpocr.py      Ford/Mercury/Lincoln, GM, AMC and Chrysler 1965–1975: series, body, engine (src/data/legacy-tp.ts) from the tpocr.com export in tools/sources
tools/build_bmw02.py      BMW 02 US number ranges (src/data/bmw02.ts) from the table in tools/sources
tools/build_p356.py       Porsche 356 chassis numbers (src/data/p356.ts) from the text of Porsche Classic catalogues KAT071/KAT072 (paths as arguments)
tools/build_mitchell_engines.py  Porsche/VW/Mercedes engine numbers and Mazda 1979–1980 (src/data/mitchell-engines.ts) from the Mitchell 1 PDF (path as argument)
```

## Tests

- `golden.test.ts` — comparison with a golden snapshot taken from the original JS version: 124 numbers of all kinds plus 60 generated ones and 4 game rounds. Catches any change in behavior. If behavior changes on purpose, update the snapshot: `UPDATE_GOLDEN=1 npm test` (in PowerShell: `$env:UPDATE_GOLDEN=1; npm test`) and review the diff of `tests/fixtures/golden.json`.
- `decode`, `nhtsa`, `explain-i18n-game`, `carimage` — per-module rules; the network is stubbed, the NHTSA database is read from disk.
- `nhtsa-api.test.ts` — compares the offline decoder with the live vPIC API on 16 numbers (cars, trucks, trailers, buses, a motorcycle); API responses are in `tests/fixtures/vpic-api.json`.
- `popup.test.ts` — popup scenarios in the DOM: input, tabs (including keyboard), recalls, generator, game, language and theme switching, the accessibility dialog, the whole window in Ukrainian.
- `a11y.test.ts`, `tour.test.ts`, `background.test.ts` — accessibility settings and `theme-init`, the tour (keys, skipped steps, focus), the welcome tab on install.
- `i18n-uk.test.ts` — the Ukrainian dictionary covers every English key, keeps numbers and spacing, and leaves no Russian-only letters in the output.
- `i18n-all.test.ts` — every JSON dictionary and every `_locales` folder: keys, numbers, quotes, spacing, no Russian left in a decoding, store name and description lengths.
- `extension.test.ts` — manifest for both browsers (background script, `_locales`), the ZIP writer (read-back, CRC, reproducibility), opening the sidebar with fake APIs.

Model-year rules depend on the current date, so the golden tests fix the date.

## Updating the NHTSA database

1. Download the latest "vPIC List Lite (plain SQL)" dump from https://vpic.nhtsa.dot.gov/downloads and unpack the `.sql` (about 340 MB).
2. `cd tools && python3 build_nhtsa.py path/to/vPICList_lite_YYYY_MM.sql ../public/nhtsa` — takes about two minutes. Repeated builds are faster with a cache:
   `VPIC_CACHE=tables.pickle python3 build_nhtsa.py dump.sql x` (saves the parsed tables), then `VPIC_CACHE=tables.pickle python3 build_nhtsa.py - ../public/nhtsa`.
3. `npm test`: the golden snapshot and the API comparison show what changed. If NHTSA adds elements, put their new labels in `src/data/nhtsa-elements.ts`.

## Screenshots script

`npm run screenshots` loads `dist/chrome` into headless Chrome with Playwright and saves the images used above to `docs/screenshots`
(2× pixel density, English UI, photos off; recalls are not captured because they need the NHTSA API).
Playwright is not a project dependency: install it (`npm i -D playwright` and `npx playwright install chromium`) or point `PLAYWRIGHT`
at an existing `playwright/index.mjs`. Branded Google Chrome no longer loads unpacked extensions from the command line, so use
Chromium or Chrome for Testing: `CHROME=path/to/chrome npm run screenshots`.
