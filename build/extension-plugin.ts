// Vite plugin that builds the extension for one browser:
//  * manifest.json from src/manifest.ts (Chrome or Firefox);
//  * sidebar.html — a copy of popup.html for the sidebar (theme-init.js picks the page view by the file name);
//  * a check that dist/<browser> has everything the manifest refers to;
//  * on a regular build (not --watch) — the store zip in dist/.
import type { Plugin } from 'vite';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { buildManifest, type Target } from '../src/manifest.ts';
import { readTree, zip } from './zip.ts';

export interface ExtensionOptions { target: Target; version: string; outDir: string; zipName: string }

/** Files the manifest refers to */
export function manifestFiles(m: Record<string, unknown>): string[] {
  const files: string[] = [];
  const a = m.action as { default_popup?: string } | undefined;
  if (a?.default_popup) files.push(a.default_popup);
  const sp = m.side_panel as { default_path?: string } | undefined;
  if (sp?.default_path) files.push(sp.default_path);
  const sa = m.sidebar_action as { default_panel?: string } | undefined;
  if (sa?.default_panel) files.push(sa.default_panel);
  return files.map(f => f.split('?')[0]);
}

export function extension(o: ExtensionOptions): Plugin {
  const manifest = buildManifest(o.target, o.version);
  let watch = false;
  return {
    name: 'vin-extension',
    enforce: 'post',
    apply: 'build',
    buildStart() { watch = !!this.meta.watchMode; },
    generateBundle: { order: 'post', handler(_opts, bundle) {
      const popup = bundle['popup.html'];
      if (!popup || popup.type !== 'asset') throw new Error('extension: popup.html is missing from the build');
      this.emitFile({ type: 'asset', fileName: 'sidebar.html', source: popup.source });
      this.emitFile({ type: 'asset', fileName: 'manifest.json', source: JSON.stringify(manifest, null, 2) + '\n' });
    } },
    writeBundle() {
      const need = [...new Set(['manifest.json', 'theme-init.js', 'background.js', 'nhtsa/index.json', '_locales/en/messages.json', ...manifestFiles(manifest)])];
      const missing = need.filter(f => !existsSync(join(o.outDir, f)));
      if (missing.length) throw new Error(`extension: files missing in ${o.outDir}: ${missing.join(', ')}`);
      if (watch) return;
      const file = resolve(o.outDir, '..', o.zipName);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, zip(readTree(o.outDir)));
    },
  };
}
