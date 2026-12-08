import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { extension } from './build/extension-plugin.ts';

// Builds the extension for one browser: the mode (--mode) is made of parts joined with "-":
//   chrome | firefox — browser (chrome by default), output in dist/<browser>, zip in dist/;
//   mitchell — with the Mitchell 1 reference (or the environment variable VIN_MITCHELL=1);
//   development — with source maps and no minification (npm run dev).
// Entry points: popup.html, src/theme-init.ts and src/background.ts; build/extension-plugin.ts makes sidebar.html and manifest.json;
// public/ (the nhtsa/ database, _locales) is copied as is. Tests enable the reference themselves (tests/setup.ts).

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

export default defineConfig(({ mode }) => {
  const parts = mode.split('-');
  const target = parts.includes('firefox') ? 'firefox' : 'chrome';
  const mitchell = parts.includes('mitchell') || process.env.VIN_MITCHELL === '1';
  const dev = parts.includes('development');
  const outDir = `dist/${target}`;
  return {
  base: './',                       // relative paths: the page opens as chrome-extension://…/popup.html
  define: { __MITCHELL__: JSON.stringify(mitchell) },
  plugins: [extension({ target, version: pkg.version, outDir, zipName: `vin-decoder-${pkg.version}-${target}${mitchell ? '-mitchell' : ''}.zip` })],
  build: {
    outDir,
    emptyOutDir: true,
    target: 'es2022',
    modulePreload: false,           // extension CSP does not like the inline preload polyfill
    sourcemap: dev,
    minify: !dev && target === 'chrome',   // Firefox code is not minified for AMO: the reviewer needs no separate sources
    chunkSizeWarningLimit: 1024,     // most of the weight is reference tables; the extension loads them locally
    rollupOptions: {
      input: { popup: 'popup.html', 'theme-init': 'src/theme-init.ts', background: 'src/background.ts' },
      output: {
        // theme-init.js and background.js are loaded by name (classic <script> in popup.html, the manifest), so they sit in the root under fixed names
        entryFileNames: chunk => (chunk.name === 'theme-init' || chunk.name === 'background' ? `${chunk.name}.js` : 'assets/[name].js'),
        chunkFileNames: 'assets/[name].js',
        assetFileNames: 'assets/[name][extname]',
      },
    },
  },
  test: {
    include: ['tests/**/*.test.ts'],
    setupFiles: ['tests/setup.ts'],
    environment: 'node',
    testTimeout: 60_000,
  },
  };
});
