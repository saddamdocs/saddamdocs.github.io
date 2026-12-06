/**
 * `docs/ARCHITECTURE.md` matches the code (PLAN 7, M11; PLAN 2: "ARCHITECTURE.md matches the
 * code"): every folder under `src/lib/` is in its "Structure" section, and every path its module
 * map names exists. Also, every section of `PLAN.md` that a comment cites ("PLAN 4.10") exists, so
 * a renumbered plan or a mistyped number is caught (PLAN 7, M11: comments that cite the plan).
 */

import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(import.meta.dirname, '..', '..');
const DOC = readFileSync(join(ROOT, 'docs', 'ARCHITECTURE.md'), 'utf8');

/** A section of the document, from its `## ` heading to the next. */
function section(title: string): string {
  return DOC.split(`\n## ${title}\n`)[1]?.split('\n## ')[0] ?? '';
}

/** Every folder under `dir`, relative to `src/lib/`, with a trailing slash. */
function folders(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (!statSync(path).isDirectory()) return [];
    return [`${relative(join(ROOT, 'src', 'lib'), path)}/`, ...folders(path)];
  });
}

describe('ARCHITECTURE.md matches the code', () => {
  it('lists every folder under src/lib in "Structure", indented under its parent', () => {
    const structure = section('Structure');
    expect(structure).not.toBe('');
    const all = folders(join(ROOT, 'src', 'lib'));
    expect(all.length).toBeGreaterThan(15);
    const missing = all.filter((folder) => {
      const depth = folder.split('/').length - 1;
      const name = `${folder.split('/').at(-2) ?? ''}/`;
      // `src/lib/` sits at two spaces; each level below it two more.
      return !structure.includes(`\n${'  '.repeat(depth)}${name} `);
    });
    expect(missing).toEqual([]);
  });

  it('names only paths that exist in its module map', () => {
    const map = section('Module map');
    const rows = map.split('\n').filter((l) => l.startsWith('| `'));
    expect(rows.length).toBeGreaterThan(100);
    const missing: string[] = [];
    for (const row of rows) {
      const first = row.split(' | ')[0] ?? '';
      const paths = [...first.matchAll(/`([^`]+)`/g)].map((m) => m[1] ?? '');
      // A row may name siblings after the first path: `src/lib/ui/icons.ts`, `menu.ts`.
      const base = paths[0]?.includes('/') ? paths[0].replace(/[^/]*$/, '') : '';
      for (const p of paths) {
        const full = p.includes('/') || base === '' ? p : base + p;
        if (!existsSync(join(ROOT, full))) missing.push(full);
      }
    }
    expect(missing).toEqual([]);
  });

  it('has a module map row for every file directly in src/lib and in its folders but ui/', () => {
    const map = section('Module map');
    const lib = join(ROOT, 'src', 'lib');
    const files = [lib, ...folders(lib).map((f) => join(lib, f))].flatMap((dir) =>
      readdirSync(dir)
        .filter((name) => /\.(ts|svelte|css)$/.test(name) && statSync(join(dir, name)).isFile())
        .map((name) => relative(ROOT, join(dir, name))),
    );
    // A row for its folder covers a file in these folders.
    const byFolder = [
      'src/lib/ui/',
      'src/lib/probe/',
      'src/lib/editor/livePreview/parser/',
      'src/lib/editor/livePreview/widgets/',
    ];
    const missing = files.filter((file) => {
      if (byFolder.some((f) => file.startsWith(f))) return false;
      const name = file.split('/').at(-1) ?? '';
      return !map.includes(`\`${file}\``) && !map.includes(`\`${name}\``);
    });
    expect(missing).toEqual([]);
  });

  it('cites only sections of PLAN.md that exist', () => {
    const plan = readFileSync(join(ROOT, 'PLAN.md'), 'utf8');
    const sections = new Set(
      [...plan.matchAll(/^#{2,4} (\d+(?:\.\d+)*)\.? /gm)].map((m) => m[1] ?? ''),
    );
    expect(sections.size).toBeGreaterThan(40);
    const files = execFileSync(
      'git',
      ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
      {
        cwd: ROOT,
      },
    )
      .toString('utf8')
      .split('\0')
      .filter(
        (f) => /\.(ts|svelte|js|mjs|css|yml|html)$/.test(f) && !f.startsWith('tests/fixtures/'),
      )
      .filter((f) => existsSync(join(ROOT, f)));
    const wrong: string[] = [];
    for (const file of files) {
      const text = readFileSync(join(ROOT, file), 'utf8');
      for (const m of text.matchAll(/PLAN (\d+(?:\.\d+)*)/g))
        if (!sections.has(m[1] ?? '')) wrong.push(`${file}: PLAN ${m[1] ?? ''}`);
    }
    expect(wrong).toEqual([]);
  });
});
