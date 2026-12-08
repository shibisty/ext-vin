// The background script opens the welcome tab only on a fresh install.
import { describe, expect, it, vi } from 'vitest';
import { welcomeOnInstall } from '../src/background';

function fakeApi() {
  let listener: ((d: { reason: string }) => void) | null = null;
  const create = vi.fn(async (_: { url: string }) => ({}));
  return {
    api: { runtime: { onInstalled: { addListener: (cb: (d: { reason: string }) => void) => { listener = cb; } }, getURL: (p: string) => `ext://id/${p}` }, tabs: { create } },
    fire: (reason: string) => listener!({ reason }),
    create,
  };
}

describe('welcome on install', () => {
  it('install opens popup.html?welcome in a tab', () => {
    const f = fakeApi();
    welcomeOnInstall(f.api);
    f.fire('install');
    expect(f.create).toHaveBeenCalledWith({ url: 'ext://id/popup.html?welcome' });
  });
  it('updates and browser updates open nothing', () => {
    const f = fakeApi();
    welcomeOnInstall(f.api);
    f.fire('update'); f.fire('browser_update'); f.fire('chrome_update');
    expect(f.create).not.toHaveBeenCalled();
  });
});
