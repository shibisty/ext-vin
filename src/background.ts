// Background script: on first install opens the welcome tab (popup.html?welcome), where the accessibility
// settings come first and the tour follows. Updates and browser restarts open nothing.
// Chrome runs it as the service worker, Firefox as a background script (see src/manifest.ts).

interface InstallDetails { reason: string }
interface BgApi {
  runtime: { onInstalled: { addListener(cb: (d: InstallDetails) => void): void }; getURL(path: string): string };
  tabs: { create(o: { url: string }): Promise<unknown> | void };
}

export function welcomeOnInstall(api: BgApi): void {
  api.runtime.onInstalled.addListener(d => {
    if (d.reason !== 'install') return;
    const r = api.tabs.create({ url: api.runtime.getURL('popup.html?welcome') });
    if (r && typeof (r as Promise<unknown>).catch === 'function') (r as Promise<unknown>).catch(() => {});
  });
}

const g = globalThis as { browser?: BgApi; chrome?: BgApi };
const api = g.browser ?? g.chrome;
if (api && api.runtime && api.tabs) welcomeOnInstall(api);
