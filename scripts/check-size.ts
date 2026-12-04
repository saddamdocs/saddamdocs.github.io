/**
 * The size budgets of PLAN 8 that a build can check by itself:
 * - JavaScript needed for the first screen, gzipped: 300 KB or less;
 * - everything precached: 5 MB or less;
 * - the font files, all of them precached: 3 MB or less (PLAN 4.9);
 * - no font inlined into a style sheet, where the content security policy would refuse it.
 *
 * "First screen" means the scripts `dist/index.html` loads directly (module scripts and
 * modulepreload links). Chunks loaded on demand are not counted. "Precached" means every file the
 * service worker lists in its precache manifest. Run after a build: `npm run check:size`.
 *
 * Talks to: the file system only.
 */

import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

/** PLAN 8: JavaScript for the first screen, gzipped, in bytes. */
const FIRST_SCREEN_BUDGET = 300 * 1024;
/** PLAN 8: everything precached, in bytes. */
const PRECACHE_BUDGET = 5 * 1024 * 1024;
/** PLAN 4.9: the font files, in bytes. */
const FONT_BUDGET = 3 * 1024 * 1024;

/**
 * Measures the build and compares it with the budgets.
 *
 * @param dir - The build directory.
 * @returns True when every budget holds.
 */
function check(dir: string): boolean {
  const html = readFileSync(join(dir, 'index.html'), 'utf8');
  const scripts = [
    ...html.matchAll(/<script[^>]+src="\/([^"]+\.js)"/g),
    ...html.matchAll(/<link[^>]+rel="modulepreload"[^>]+href="\/([^"]+\.js)"/g),
  ].map((m) => m[1] ?? '');
  const firstScreen = scripts.reduce(
    (sum, file) => sum + gzipSync(readFileSync(join(dir, file))).length,
    0,
  );

  // The generated service worker lists its precache entries as {url:"...",revision:...}.
  const sw = readFileSync(join(dir, 'sw.js'), 'utf8');
  const urls = [...sw.matchAll(/url:"([^"]+)"/g)].map((m) => m[1] ?? '');
  const precache = urls.reduce((sum, url) => sum + statSync(join(dir, url)).size, 0);
  // Fonts are the precached `.woff2` files, KaTeX's included once M10 adds them.
  const fontUrls = urls.filter((url) => url.endsWith('.woff2'));
  const fonts = fontUrls.reduce((sum, url) => sum + statSync(join(dir, url)).size, 0);

  // A font inlined into a style sheet as a `data:` URL would be refused by the content security
  // policy (`font-src 'self'`, PLAN 5.9 rule 1), and would escape the font budget above.
  const inlined = urls.filter(
    (url) =>
      url.endsWith('.css') &&
      /url\(\s*["']?data:(?:font|application\/(?:x-)?font)/.test(
        readFileSync(join(dir, url), 'utf8'),
      ),
  );
  for (const url of inlined) console.log(`Font inlined as a data: URL in ${url}`);

  const kb = (n: number): string => `${(n / 1024).toFixed(1)} KB`;
  console.log(`First-screen JS (gzip): ${kb(firstScreen)} of ${kb(FIRST_SCREEN_BUDGET)}`);
  console.log(`Precache (${String(urls.length)} files): ${kb(precache)} of ${kb(PRECACHE_BUDGET)}`);
  console.log(`Fonts (${String(fontUrls.length)} files): ${kb(fonts)} of ${kb(FONT_BUDGET)}`);
  const ok =
    firstScreen <= FIRST_SCREEN_BUDGET &&
    precache <= PRECACHE_BUDGET &&
    fonts <= FONT_BUDGET &&
    inlined.length === 0;
  console.log(ok ? 'check-size: within budget' : 'check-size: OVER BUDGET');
  return ok;
}

process.exitCode = check(process.argv[2] ?? 'dist') ? 0 : 1;
