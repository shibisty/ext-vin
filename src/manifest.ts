// Extension manifest for both browsers. Generated at build time (build/extension-plugin.ts); there is none in public/.
// Name and description come from public/_locales (en is the default, ru and uk follow the browser language).
// Chrome: popup + side panel (side_panel, sidePanel API, Chrome 116+), background service worker.
// Firefox: popup + sidebar (sidebar_action), background script, gecko id and the data collection disclosure for AMO.

export type Target = 'chrome' | 'firefox';

/** Gecko id for AMO. A placeholder: it can be changed before the first release, never after. */
export const GECKO_ID = 'vin-decoder@shibisty';

export function buildManifest(target: Target, version: string): Record<string, unknown> {
  const base = {
    manifest_version: 3,
    name: '__MSG_appName__',
    short_name: '__MSG_appShortName__',
    version,
    description: '__MSG_appDesc__',
    default_locale: 'en',
    action: { default_popup: 'popup.html', default_title: '__MSG_appName__' },
    host_permissions: ['https://api.nhtsa.gov/*', 'https://en.wikipedia.org/*', 'https://commons.wikimedia.org/*'],
    permissions: ['clipboardWrite'] as string[],
  };
  if (target === 'chrome') {
    return {
      ...base,
      background: { service_worker: 'background.js', type: 'module' },
      permissions: [...base.permissions, 'sidePanel'],
      side_panel: { default_path: 'sidebar.html' },
      minimum_chrome_version: '116',          // chrome.sidePanel.open()
    };
  }
  return {
    ...base,
    background: { scripts: ['background.js'], type: 'module' },
    sidebar_action: { default_panel: 'sidebar.html', default_title: '__MSG_appName__', open_at_install: false },
    browser_specific_settings: {
      gecko: {
        id: GECKO_ID,
        strict_min_version: '142.0',          // since 140 (Android 142) Firefox shows the data collection disclosure itself
        // The extension collects nothing for itself: the entered VIN goes only to the NHTSA API (recalls, decoding),
        // the model name goes to Wikipedia for the photo; no analytics, no own servers. See README, the Firefox section.
        data_collection_permissions: { required: ['none'] },
      },
    },
  };
}
