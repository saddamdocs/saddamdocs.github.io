/**
 * Third-party licences (PLAN 9, "Details"): `THIRD_PARTY_LICENSES.md` is generated from what the
 * build actually ships, and served with the app as `/third-party-licenses.txt` (Settings → About).
 *
 * The build (vite.config.ts, plugin `tamandua-third-party-licences`) collects the module ids of
 * every chunk of the app and its workers, maps each to its package under `node_modules`, and
 * emits the document with each package's version, licence, source and its own licence text. A
 * dependency used only while building (Svelte's compiler, the command-line tools of KaTeX and
 * markdown-it) never reaches a chunk and is not listed. Code copied into the source, and the
 * Workbox runtime that the service worker generator inlines, are listed by hand below.
 *
 * Usage, after `npm run build:stable` (or `build:next`):
 * - `node scripts/licenses.ts` copies `dist/third-party-licenses.txt` to `THIRD_PARTY_LICENSES.md`;
 * - `node scripts/licenses.ts --check` fails when the committed file differs (CI, before a release).
 *
 * Talks to: `node_modules` (package.json and licence files), `dist/`, the repository's copy.
 */

import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

/** One package that ships, as the document lists it. */
export interface ShippedPackage {
  readonly name: string;
  readonly version: string;
  readonly licence: string;
  readonly source: string;
  /** The package's own licence file, verbatim; empty when it has none. */
  readonly text: string;
}

/** Shipped code that is not a package in a chunk, with where its licence text comes from. */
const BY_HAND: readonly {
  readonly name: string;
  readonly why: string;
  readonly licenceFrom: string;
}[] = [
  {
    name: 'workbox-core',
    why: 'the service worker: vite-plugin-pwa inlines the Workbox runtime',
    licenceFrom: 'workbox-core',
  },
];

/** Code copied into the source rather than imported (PLAN 3, "Commands and icons"). */
const COPIED = `## Copied into the source

| Component | Version | Licence | Source |
| --- | --- | --- | --- |
| Lucide icons: the shapes of the menus' icons, copied into \`src/lib/ui/icons.ts\` (some derive from Feather, MIT) | 1.88.0 | ISC | https://github.com/lucide-icons/lucide |

ISC License. Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2022 as part of Feather (MIT). All other copyright (c) for Lucide are held by Lucide Contributors 2022.

Permission to use, copy, modify, and/or distribute this software for any purpose with or without fee is hereby granted, provided that the above copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
`;

/**
 * The package directory a module id belongs to: the path up to the package name after the last
 * `node_modules`, scoped names included.
 *
 * @param id - A module id from the bundle, possibly with a query (`?url`) or a `\0` prefix.
 * @returns The directory, or null for the app's own modules.
 */
export function packageDirOf(id: string): string | null {
  const path = id.replace(/^\0/, '').replace(/\?.*$/, '');
  const marker = `${sep}node_modules${sep}`;
  const at = path.lastIndexOf(marker);
  if (at < 0) return null;
  const rest = path.slice(at + marker.length).split(sep);
  const name = rest[0]?.startsWith('@') ? `${rest[0]}${sep}${rest[1] ?? ''}` : (rest[0] ?? '');
  return path.slice(0, at + marker.length) + name;
}

/** A repository field as a browsable address. */
function sourceOf(pkg: { repository?: unknown; homepage?: unknown }, name: string): string {
  const repo = pkg.repository;
  const raw =
    typeof repo === 'string'
      ? repo
      : ((repo as { url?: unknown } | undefined)?.url ?? pkg.homepage);
  if (typeof raw !== 'string') return `https://www.npmjs.com/package/${name}`;
  if (/^[\w-]+\/[\w.-]+$/.test(raw)) return `https://github.com/${raw}`;
  return raw
    .replace(/^git\+/, '')
    .replace(/^git:\/\//, 'https://')
    .replace(/^ssh:\/\/git@/, 'https://')
    .replace(/\.git$/, '');
}

/**
 * Reads what the document says about one package.
 *
 * @param dir - The package directory.
 * @returns Its name, version, licence, source and licence text.
 * @throws When the directory has no package.json.
 */
export function readPackage(dir: string): ShippedPackage {
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as {
    name: string;
    version: string;
    license?: unknown;
    repository?: unknown;
    homepage?: unknown;
  };
  const file = readdirSync(dir).find((f) => /^(licen[cs]e|copying)(\.(md|txt))?$/i.test(f));
  return {
    name: pkg.name,
    version: pkg.version,
    licence: typeof pkg.license === 'string' ? pkg.license : 'see its licence text',
    source: sourceOf(pkg, pkg.name),
    text: file === undefined ? '' : readFileSync(join(dir, file), 'utf8').trim(),
  };
}

/**
 * Builds the licences document from the package directories that reached the bundle.
 *
 * @param dirs - Package directories, from `packageDirOf`.
 * @param nodeModules - The `node_modules` directory, for the packages listed by hand.
 * @returns The Markdown text: tables of packages and fonts, the copied code, then every licence
 *   text, sorted by package name so the output is the same on every machine.
 */
export function licenceDocument(dirs: Iterable<string>, nodeModules: string): string {
  const byName = new Map<string, ShippedPackage & { why?: string }>();
  for (const dir of dirs) {
    const p = readPackage(dir);
    byName.set(p.name, p);
  }
  for (const extra of BY_HAND) {
    const dir = join(nodeModules, extra.licenceFrom);
    if (existsSync(dir)) byName.set(extra.name, { ...readPackage(dir), why: extra.why });
  }
  const all = [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
  const fonts = all.filter((p) => p.name.startsWith('@fontsource'));
  const code = all.filter((p) => !p.name.startsWith('@fontsource'));
  const row = (p: ShippedPackage & { why?: string }): string =>
    `| ${p.name}${p.why === undefined ? '' : ` (${p.why})`} | ${p.version} | ${p.licence} | ${p.source} |`;
  const head = '| Component | Version | Licence | Source |\n| --- | --- | --- | --- |';
  const texts = all
    .filter((p) => p.text !== '')
    .map((p) => `### ${p.name} ${p.version}\n\n\`\`\`text\n${p.text}\n\`\`\``);
  return [
    '# Third-party licences',
    '',
    'Code and fonts that ship inside the built app, generated from the build by `scripts/licenses.ts` (PLAN 9). Do not edit by hand.',
    '',
    '## Packages',
    '',
    head,
    ...code.map(row),
    '',
    '## Fonts',
    '',
    head,
    ...fonts.map(row),
    '',
    COPIED,
    '## Licence texts',
    '',
    texts.join('\n\n'),
    '',
  ].join('\n');
}

// The command line: copy or check the generated document.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const built = join(root, 'dist', 'third-party-licenses.txt');
  const committed = join(root, 'THIRD_PARTY_LICENSES.md');
  if (!existsSync(built)) {
    console.error(
      'licenses: build first (npm run build:stable); dist/third-party-licenses.txt is missing',
    );
    process.exit(1);
  }
  const text = readFileSync(built, 'utf8');
  if (process.argv.includes('--check')) {
    if (!existsSync(committed) || readFileSync(committed, 'utf8') !== text) {
      console.error(
        'licenses: THIRD_PARTY_LICENSES.md is out of date; run `node scripts/licenses.ts` after a build and commit it',
      );
      process.exit(1);
    }
    console.log('licenses: THIRD_PARTY_LICENSES.md matches the build');
  } else {
    writeFileSync(committed, text);
    console.log('licenses: THIRD_PARTY_LICENSES.md written');
  }
}
