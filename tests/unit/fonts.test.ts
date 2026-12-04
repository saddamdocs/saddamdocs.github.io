/**
 * The font rules of PLAN 4.9 that a test can read from the source:
 *
 * - No font name appears anywhere but `src/lib/settings/fonts.ts`: not in components, styles,
 *   `index.html`, `vite.config.ts` or `public/`, comments included. Fonts reach the page only
 *   through the `--font-ui`, `--font-text` and `--font-mono` variables.
 * - Every CSS `font-family` outside `fonts.ts` takes one of those variables.
 * - Every font for notes but the system font ships its Latin and Latin Extended files, upright and
 *   italic, and the list in Settings is the list of the plan.
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FONTS, NOTE_FONT_IDS } from '../../src/lib/settings/fonts.ts';

const ROOT = join(import.meta.dirname, '..', '..');
const FONTS_FILE = 'src/lib/settings/fonts.ts';
const TEXT_FILE = /\.(ts|svelte|css|html|json|webmanifest|js|mjs)$/;

/** Every text file of the app's source, as paths relative to the repository. */
function sourceFiles(): string[] {
  const found: string[] = [];
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (TEXT_FILE.test(name)) found.push(relative(ROOT, path));
    }
  };
  walk(join(ROOT, 'src'));
  walk(join(ROOT, 'public'));
  found.push('index.html', 'vite.config.ts');
  return found.filter((file) => file !== FONTS_FILE);
}

/** The names that identify a shipped font: its label and its registered family name. */
function fontNames(): string[] {
  const names = new Set<string>();
  for (const font of Object.values(FONTS)) {
    if (font.family === null) continue;
    names.add(font.label);
    names.add(font.family);
  }
  return [...names];
}

/** Escapes a string for use in a regular expression. */
function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

describe('fonts (PLAN 4.9)', () => {
  const files = sourceFiles();

  it('no font name appears outside fonts.ts', () => {
    const pattern = new RegExp(`\\b(${fontNames().map(escape).join('|')})\\b`);
    const hits: string[] = [];
    for (const file of files) {
      readFileSync(join(ROOT, file), 'utf8')
        .split('\n')
        .forEach((line, i) => {
          const found = pattern.exec(line);
          if (found !== null) hits.push(`${file}:${String(i + 1)} ${found[0]}`);
        });
    }
    expect(files.length).toBeGreaterThan(50);
    expect(hits).toEqual([]);
  });

  it('every font-family outside fonts.ts takes a font variable', () => {
    const hits: string[] = [];
    for (const file of files) {
      readFileSync(join(ROOT, file), 'utf8')
        .split('\n')
        .forEach((line, i) => {
          const found = /(?:font-family\s*:|fontFamily\s*:)\s*([^;}\n]+)/.exec(line);
          if (found === null) return;
          const value = (found[1] ?? '').trim().replace(/^['"]/, '');
          if (!/^(var\(--font-(ui|text|mono)\b|inherit\b)/.test(value))
            hits.push(`${file}:${String(i + 1)} ${value}`);
        });
    }
    expect(hits).toEqual([]);
  });

  it('offers the five fonts of the plan, each shipped in Latin and Latin Extended', () => {
    expect(NOTE_FONT_IDS).toEqual([
      'inter',
      'atkinson-hyperlegible-next',
      'literata',
      'merriweather',
      'system',
    ]);
    for (const id of NOTE_FONT_IDS) {
      const font = FONTS[id];
      if (font.family === null) {
        expect(font.files).toEqual([]);
        continue;
      }
      expect(font.stack.startsWith(`'${font.family}'`)).toBe(true);
      expect(font.files.map((f) => f.style).sort()).toEqual([
        'italic',
        'italic',
        'normal',
        'normal',
      ]);
    }
  });
});
