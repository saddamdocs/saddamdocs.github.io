/**
 * The header check for files ESLint does not read (`scripts/check-headers.ts`, PLAN 2 R13): which
 * rule each kind of file gets, and that a kind with no rule is reported rather than passed.
 */

import { describe, expect, it } from 'vitest';
import { ruleFor } from '../../scripts/check-headers.ts';

/** Applies the rule for a path to a text. */
function passes(path: string, text: string): boolean {
  const rule = ruleFor(path);
  if (typeof rule === 'string') throw new Error(`${path}: ${rule}`);
  return rule(text);
}

describe('check-headers (PLAN 2, R13)', () => {
  it('wants a block comment in CSS and a # comment in workflows and dotfiles', () => {
    expect(passes('src/app.css', '/*\n * Styles.\n */\nbody {}')).toBe(true);
    expect(passes('src/app.css', 'body {}')).toBe(false);
    expect(passes('.github/workflows/ci.yml', '# CI.\non: push')).toBe(true);
    expect(passes('.github/workflows/ci.yml', 'on: push')).toBe(false);
    expect(passes('.gitignore', 'dist/')).toBe(false);
  });

  it('wants a comment after the doctype, in an SVG, and in a tsconfig', () => {
    expect(passes('index.html', '<!doctype html>\n<!--\n  The page.\n-->')).toBe(true);
    expect(passes('index.html', '<!doctype html>\n<html>')).toBe(false);
    expect(passes('public/icons/a.svg', '<svg>\n  <!-- An icon -->\n')).toBe(true);
    expect(passes('tsconfig.x.json', '{\n  // Types.\n}')).toBe(true);
    expect(passes('tsconfig.x.json', '{\n  "a": 1\n}')).toBe(false);
  });

  it('skips code, documents, plain JSON, images and fixtures, and reports unknown kinds', () => {
    for (const path of [
      'src/main.ts',
      'src/App.svelte',
      'README.md',
      'package.json',
      'public/icons/icon-192.png',
      'tests/fixtures/import/a.css',
      'docs/reference/icon.svg',
    ])
      expect(ruleFor(path)).toBe('skip');
    expect(ruleFor('scripts/build.sh')).toBe('unknown');
  });
});
