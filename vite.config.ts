/**
 * Build configuration (PLAN 3, 9): Svelte, the offline shell (vite-plugin-pwa with Workbox
 * `generateSW`, update by prompt), and everything that differs between channels.
 *
 * Modes, chosen with `--mode`:
 * - `next`, `stable`: the published builds (`npm run build:next`, `npm run build:stable`).
 * - `emulator`: the next channel pointed at the local database emulator, for Playwright tests
 *   (output in `dist-emulator/`). Never deployed.
 * - `development`: `npm run dev`, also pointed at the emulator.
 *
 * Talks to: `src/lib/channel.ts` (names, prefixes, database addresses), `src/lib/csp.ts` (the
 * content security policy), `src/lib/settings/themes.ts` (manifest and splash colours) and
 * `scripts/licenses.ts` (the third-party licences served with the app).
 */

import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { channelDefinition, isChannelName, type ChannelName } from './src/lib/channel.ts';
import { contentSecurityPolicy } from './src/lib/csp.ts';
import { DEFAULT_THEME } from './src/lib/settings/themes.ts';
import { licenceDocument, packageDirOf } from './scripts/licenses.ts';

/** The local Realtime Database emulator (firebase.json) and its default namespace (PLAN 5.8). */
const EMULATOR = {
  url: 'http://127.0.0.1:9000',
  namespace: 'demo-tamandua-default-rtdb',
} as const;

/** Reads the version from package.json, the only place it is written (PLAN 9). */
function packageVersion(): string {
  const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
    version: string;
  };
  return pkg.version;
}

/** The short commit hash: from GitHub Actions when present, otherwise from git, else `unknown`. */
function commitHash(): string {
  const fromCi = process.env.GITHUB_SHA;
  if (fromCi !== undefined && fromCi !== '') return fromCi.slice(0, 7);
  try {
    return execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim();
  } catch {
    // Building from an unpacked archive without git is legitimate; the About screen says so.
    return 'unknown';
  }
}

/** Escapes a value for use inside a double-quoted HTML attribute or a style block. */
function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

/**
 * The packages that reach the bundle, from the app and from its workers, whose builds run first
 * (PLAN 9: `THIRD_PARTY_LICENSES.md` is generated from what ships).
 */
const shippedPackages = new Set<string>();

/**
 * Collects the packages of every chunk; in the app's build it also emits
 * `third-party-licenses.txt` (Settings → About links to it, and it is precached).
 *
 * @param emit - True for the app's build, false for a worker's, which only collects.
 * @returns A Vite plugin.
 */
function thirdPartyLicences(emit: boolean): Plugin {
  return {
    name: 'tamandua-third-party-licences',
    apply: 'build',
    generateBundle(_options, bundle) {
      for (const output of Object.values(bundle)) {
        if (output.type !== 'chunk') continue;
        for (const id of output.moduleIds) {
          const dir = packageDirOf(id);
          if (dir !== null) shippedPackages.add(dir);
        }
      }
      if (!emit) return;
      this.emitFile({
        type: 'asset',
        fileName: 'third-party-licenses.txt',
        source: licenceDocument(
          shippedPackages,
          fileURLToPath(new URL('./node_modules', import.meta.url)),
        ),
      });
    },
  };
}

/**
 * Fills the `%TAMANDUA_<NAME>%` placeholders of index.html.
 *
 * @param values - Placeholder names without the prefix and percent signs, mapped to their values.
 * @returns A Vite plugin. The build fails if index.html names a placeholder that has no value.
 */
function htmlPlaceholders(values: Readonly<Record<string, string>>): Plugin {
  return {
    name: 'tamandua-html-placeholders',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        return html.replace(/%TAMANDUA_([A-Z_]+)%/g, (_match, name: string) => {
          const value = values[name];
          if (value === undefined) throw new Error(`index.html: no value for %TAMANDUA_${name}%`);
          return escapeHtml(value);
        });
      },
    },
  };
}

/**
 * The manifest's file handler for Markdown (PLAN 4.23), with the icon the system shows
 * for `.md` files (`docs/reference/tamandua-file-note-small.svg`, rendered by `npm run icons`).
 * vite-plugin-pwa's type has no `icons` on a file handler, which the File Handling specification
 * has; the manifest is written as JSON, so a variable (no excess-property check) carries it.
 */
const MARKDOWN_FILES = {
  action: '/',
  accept: { 'text/markdown': ['.md', '.markdown'] },
  icons: [
    { src: '/icons/file-note-32.png', sizes: '32x32', type: 'image/png' },
    { src: '/icons/file-note-256.png', sizes: '256x256', type: 'image/png' },
  ],
};

/** Virtual module that stands in for the probe pages in stable builds. */
const PROBE_STUB = '\0tamandua-probe-stub';

/**
 * Leaves the spike B and D probe page out of
 * stable builds (PLAN 7, M0: "on the next channel only"). App.svelte already skips them there at
 * run time, but the bundler still emits the dynamically imported chunks, and Workbox would
 * precache them. This plugin resolves the imports to an empty module instead.
 *
 * @param enabled - True for stable builds.
 * @returns A Vite plugin.
 */
function stubProbe(enabled: boolean): Plugin {
  return {
    name: 'tamandua-stub-probe',
    enforce: 'pre',
    resolveId(source) {
      return enabled && /\/probe\/Probe\.svelte$/.test(source) ? PROBE_STUB : null;
    },
    load(id) {
      return id === PROBE_STUB ? 'export default null;' : null;
    },
  };
}

/** Virtual module that stands in for `@codemirror/lang-html` inside lang-markdown. */
const NO_HTML = '\0tamandua-no-html';

/**
 * Keeps `@codemirror/lang-html` and its HTML, CSS and JavaScript grammars off the first screen
 * (M1 decision 20, M4 decision 1, M5). Two imports would put them there, now that code blocks load
 * languages on demand through `@codemirror/language-data`:
 *
 * - language-data's `import('@codemirror/lang-markdown')`, for Markdown code blocks, made the
 *   bundler keep all of lang-markdown, `markdown()` included. It is resolved to
 *   `src/lib/editor/nestedMarkdown.ts`, Tamanduá's own Markdown language.
 * - lang-markdown's static `import { html, htmlCompletionSource } from '@codemirror/lang-html'`,
 *   used only by `markdown()`, which Tamanduá never calls, pulled lang-html into the main chunk once
 *   language-data imports it on demand too (for HTML code blocks). Inside lang-markdown it is
 *   resolved to a stub whose functions throw if called; an HTML code block still loads the real one.
 *
 * @returns A Vite plugin.
 */
function markdownWithoutHtml(): Plugin {
  const nested = fileURLToPath(new URL('./src/lib/editor/nestedMarkdown.ts', import.meta.url));
  return {
    name: 'tamandua-markdown-without-html',
    enforce: 'pre',
    resolveId(source, importer) {
      const from = (pkg: string): boolean => importer?.includes(`/${pkg}/`) === true;
      if (source === '@codemirror/lang-markdown' && from('@codemirror/language-data'))
        return nested;
      if (source === '@codemirror/lang-html' && from('@codemirror/lang-markdown')) return NO_HTML;
      return null;
    },
    load(id) {
      if (id !== NO_HTML) return null;
      return [
        "const unused = () => { throw new Error('lang-html is not part of the editor (vite.config.ts)'); };",
        'export const html = unused;',
        'export const htmlCompletionSource = unused;',
      ].join('\n');
    },
  };
}

/**
 * Keeps only the WOFF2 files of KaTeX's fonts (PLAN 4.10, M10). KaTeX's style sheet offers each
 * font as WOFF2, WOFF and TrueType; Chromium always takes WOFF2, so the other two would be built
 * into `dist/` for nothing (about 1 MB that is never precached or fetched). The plugin removes
 * them from the `src` lists before Vite resolves the URLs.
 *
 * @returns A Vite plugin. The build fails if KaTeX's style sheet changes shape and a WOFF or
 *   TrueType source is left behind, so the removal cannot silently stop working.
 */
function katexWoff2Only(): Plugin {
  return {
    name: 'tamandua-katex-woff2-only',
    enforce: 'pre',
    transform(code, id) {
      if (!id.includes('/katex/dist/') || !id.split('?')[0]?.endsWith('.css')) return null;
      const out = code.replace(
        /,\s*url\([^)]*\.(?:woff|ttf)\)\s*format\("(?:woff|truetype)"\)/g,
        '',
      );
      if (/\.(?:woff|ttf)\)/.test(out)) throw new Error(`${id}: a WOFF or TTF source is left`);
      return { code: out, map: null };
    },
  };
}

export default defineConfig(({ mode }) => {
  const useEmulator = mode === 'emulator' || mode === 'development';
  const channelName: ChannelName = useEmulator ? 'next' : (mode as ChannelName);
  if (!isChannelName(channelName)) {
    throw new Error(`Unknown mode "${mode}". Use next, stable, emulator or development.`);
  }
  const def = channelDefinition(channelName);
  const csp = contentSecurityPolicy(useEmulator ? [EMULATOR.url] : []);

  return {
    base: '/',
    define: {
      __TAMANDUA_CHANNEL__: JSON.stringify(channelName),
      __TAMANDUA_EMULATOR__: useEmulator ? JSON.stringify(EMULATOR) : 'null',
      __TAMANDUA_BUILD__: JSON.stringify({
        version: packageVersion(),
        commit: commitHash(),
        date: new Date().toISOString(),
      }),
    },
    build: {
      outDir: mode === 'emulator' ? 'dist-emulator' : 'dist',
      emptyOutDir: true,
      target: 'es2022',
      sourcemap: false,
      // Fonts are never inlined as `data:` URLs: the content security policy allows fonts from
      // 'self' only (PLAN 5.9 rule 1), so an inlined font would be refused. KaTeX's smallest
      // font is 3.6 KB, under Vite's 4 KB default. Other assets keep the default.
      assetsInlineLimit: (file) => (/\.(?:woff2?|ttf|otf)$/.test(file) ? false : undefined),
    },
    preview: {
      host: '127.0.0.1',
    },
    server: {
      host: '127.0.0.1',
    },
    worker: {
      plugins: () => [thirdPartyLicences(false)],
    },
    plugins: [
      thirdPartyLicences(true),
      stubProbe(channelName === 'stable'),
      markdownWithoutHtml(),
      katexWoff2Only(),
      htmlPlaceholders({
        CSP: csp,
        APP_NAME: def.appName,
        THEME_COLOR: DEFAULT_THEME.panel,
        PAPER: DEFAULT_THEME.paper,
      }),
      svelte(),
      VitePWA({
        strategies: 'generateSW',
        // PLAN 3, 4.16: a new version never replaces a running one without the user's click.
        registerType: 'prompt',
        // The app registers the worker itself through `virtual:pwa-register` (src/lib/updates.ts).
        injectRegister: false,
        includeAssets: ['icons/favicon.svg', 'icons/icon-32.png'],
        manifest: {
          id: '/',
          name: def.appName,
          short_name: def.appName,
          description: 'Offline-first Markdown notes with live preview and encrypted sync.',
          start_url: '/',
          scope: '/',
          display: 'standalone',
          // PLAN 4.16: the tab bar's cream, so an installed window's title bar blends in.
          theme_color: DEFAULT_THEME.panel,
          background_color: DEFAULT_THEME.paper,
          // PLAN 4.23: the installed app offers to open Markdown files (App.svelte takes
          // them from `launchQueue`), and Brave hands a file to the open window rather than
          // opening a second one. Chromium resets the user's permission whenever `file_handlers`
          // changes, so it is not changed casually.
          file_handlers: [MARKDOWN_FILES],
          launch_handler: { client_mode: ['focus-existing', 'auto'] },
          icons: [
            { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
            {
              src: '/icons/icon-maskable-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          // PLAN 4.16: every file of the app is precached; nothing else is cached at run time,
          // so database requests always go to the network.
          globPatterns: ['**/*.{js,css,html,svg,png,woff2,webmanifest,txt}'],
          // PLAN 5.9 rule 6: cache names start with the channel prefix.
          cacheId: def.prefix,
          navigateFallback: 'index.html',
          cleanupOutdatedCaches: true,
          sourcemap: false,
        },
        devOptions: {
          enabled: false,
        },
      }),
    ],
  };
});
