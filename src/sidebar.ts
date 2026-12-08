// Opening the sidebar from the popup: Chrome — chrome.sidePanel.open({ windowId }), Firefox — browser.sidebarAction.open().
// Both calls work only inside a user action handler, so the window id is fetched beforehand (prepare)
// and open() itself is called synchronously, with no await before it.

interface ExtLike {
  sidePanel?: { open(o: { windowId: number }): Promise<void> };
  sidebarAction?: { open(): Promise<void> };
  windows?: { getCurrent(): Promise<{ id?: number }> };
}

/** Extension API: browser (Firefox) or chrome (Chrome); null outside an extension */
export function extApi(g: unknown = globalThis): ExtLike | null {
  const o = g as { browser?: ExtLike; chrome?: ExtLike };
  return o.browser ?? o.chrome ?? null;
}

export interface SidebarOpener {
  /** Whether the browser has a sidebar for extensions */
  readonly available: boolean;
  /** Find the window beforehand (Chrome); call when the popup opens */
  prepare(): Promise<void>;
  /** Open the panel; true — the call was made. Call it right in the click handler */
  open(): boolean;
}

export function sidebarOpener(api: ExtLike | null): SidebarOpener {
  if (api && api.sidebarAction) {
    const sa = api.sidebarAction;
    return { available: true, prepare: async () => {}, open: () => { sa.open().catch(() => {}); return true; } };
  }
  if (api && api.sidePanel && api.windows) {
    const sp = api.sidePanel, win = api.windows;
    let windowId: number | undefined;
    return {
      available: true,
      prepare: async () => { try { windowId = (await win.getCurrent()).id; } catch { windowId = undefined; } },
      open: () => {
        if (windowId === undefined) return false;
        sp.open({ windowId }).catch(() => {});
        return true;
      },
    };
  }
  return { available: false, prepare: async () => {}, open: () => false };
}

/** The page is open in the sidebar (sidebar.html), not in the popup */
export const isSidebarView = (path: string): boolean => /\/sidebar\.html$/.test(path);
