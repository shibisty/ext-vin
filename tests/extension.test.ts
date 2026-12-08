// Extension build: manifest for Chrome and Firefox, the ZIP writer, opening the sidebar.
import { inflateRawSync } from 'node:zlib';
import { describe, expect, it, vi } from 'vitest';
import { buildManifest, GECKO_ID } from '../src/manifest';
import { extApi, isSidebarView, sidebarOpener } from '../src/sidebar';
import { manifestFiles } from '../build/extension-plugin';
import { crc32, zip } from '../build/zip';

describe('manifest', () => {
  it('Chrome: popup and side panel via side_panel', () => {
    const m = buildManifest('chrome', '1.2.3') as Record<string, any>;
    expect(m.manifest_version).toBe(3);
    expect(m.version).toBe('1.2.3');
    expect(m.side_panel).toEqual({ default_path: 'sidebar.html' });
    expect(m.permissions).toContain('sidePanel');
    expect(m.minimum_chrome_version).toBe('116');
    expect(m.sidebar_action).toBeUndefined();
    expect(m.browser_specific_settings).toBeUndefined();
    expect(manifestFiles(m)).toEqual(['popup.html', 'sidebar.html']);
    expect(m.background).toEqual({ service_worker: 'background.js', type: 'module' });
  });
  it('Firefox: sidebar_action, gecko id and the data collection disclosure', () => {
    const m = buildManifest('firefox', '1.2.3') as Record<string, any>;
    expect(m.side_panel).toBeUndefined();
    expect(m.permissions).not.toContain('sidePanel');
    expect(m.sidebar_action.default_panel).toBe('sidebar.html');
    expect(m.browser_specific_settings.gecko.id).toBe(GECKO_ID);
    expect(m.browser_specific_settings.gecko.data_collection_permissions).toEqual({ required: ['none'] });
    expect(m.background).toEqual({ scripts: ['background.js'], type: 'module' });
    expect(manifestFiles(m)).toEqual(['popup.html', 'sidebar.html']);
  });
  it('name and description come from _locales in en, ru and uk', async () => {
    const { readFileSync } = await import('node:fs');
    for (const t of ['chrome', 'firefox'] as const) {
      const m = buildManifest(t, '1') as Record<string, any>;
      expect([m.name, m.description, m.default_locale]).toEqual(['__MSG_appName__', '__MSG_appDesc__', 'en']);
    }
    for (const l of ['en', 'ru', 'uk']) {
      const msg = JSON.parse(readFileSync(`public/_locales/${l}/messages.json`, 'utf8'));
      expect(Object.keys(msg).sort()).toEqual(['appDesc', 'appName', 'appShortName']);
      expect(msg.appDesc.message.length).toBeLessThanOrEqual(132);   // Chrome Web Store limit
    }
  });
  it('network permissions are the same in both browsers', () => {
    expect(buildManifest('chrome', '1').host_permissions).toEqual(buildManifest('firefox', '1').host_permissions);
  });
});

describe('ZIP', () => {
  const read = (buf: Buffer) => {
    const files: Record<string, string> = {};
    let p = 0;
    while (buf.readUInt32LE(p) === 0x04034b50) {
      const method = buf.readUInt16LE(p + 8), crc = buf.readUInt32LE(p + 14), size = buf.readUInt32LE(p + 18);
      const nlen = buf.readUInt16LE(p + 26), xlen = buf.readUInt16LE(p + 28);
      const name = buf.subarray(p + 30, p + 30 + nlen).toString('utf8');
      const body = buf.subarray(p + 30 + nlen + xlen, p + 30 + nlen + xlen + size);
      const data = method === 8 ? inflateRawSync(body) : body;
      expect(crc32(data), name).toBe(crc);
      files[name] = data.toString('utf8');
      p += 30 + nlen + xlen + size;
    }
    expect(buf.readUInt32LE(buf.length - 22)).toBe(0x06054b50);
    return files;
  };
  it('files read back, paths use "/", the archive is reproducible', () => {
    const entries = [{ name: 'b/c.txt', data: Buffer.from('б'.repeat(500)) }, { name: 'a.json', data: Buffer.from('{}') }];
    const z1 = zip(entries), z2 = zip([...entries].reverse());
    expect(z1.equals(z2)).toBe(true);
    expect(read(z1)).toEqual({ 'a.json': '{}', 'b/c.txt': 'б'.repeat(500) });
  });
  it('a backslash in a path is an error', () => {
    expect(() => zip([{ name: 'a\\b.txt', data: Buffer.from('x') }])).toThrow(/invalid path/);
  });
  it('CRC-32 of a known value', () => expect(crc32(Buffer.from('123456789'))).toBe(0xcbf43926));
});

describe('sidebar', () => {
  it('the view is chosen by the page name', () => {
    expect(isSidebarView('/sidebar.html')).toBe(true);
    expect(isSidebarView('/popup.html')).toBe(false);
  });
  it('no button without the extension API', () => {
    expect(extApi({})).toBeNull();
    expect(sidebarOpener(null).available).toBe(false);
  });
  it('Firefox: sidebarAction.open() is called synchronously', () => {
    const open = vi.fn(() => Promise.resolve());
    const o = sidebarOpener(extApi({ browser: { sidebarAction: { open } }, chrome: {} }));
    expect(o.available).toBe(true);
    expect(o.open()).toBe(true);
    expect(open).toHaveBeenCalledTimes(1);
  });
  it('Chrome: the window is found beforehand, open() without await', async () => {
    const open = vi.fn((_: { windowId: number }) => Promise.resolve());
    const o = sidebarOpener(extApi({ chrome: { sidePanel: { open }, windows: { getCurrent: async () => ({ id: 7 }) } } }));
    expect(o.open()).toBe(false);                 // the window is not known yet
    await o.prepare();
    expect(o.open()).toBe(true);
    expect(open).toHaveBeenCalledWith({ windowId: 7 });
  });
  it('Chrome without sidePanel (old browser): no button', () => {
    expect(sidebarOpener(extApi({ chrome: { windows: { getCurrent: async () => ({ id: 1 }) } } })).available).toBe(false);
  });
});
