/**
 * The theme tests of PLAN 4.9:
 *
 * - Contrast: in Tamanduá Light, every text colour on every light background, plus `--on-dark` and
 *   `--accent` on `--dark`, and `--dark` on `--accent`, reaches WCAG AA (4.5:1).
 * - Both themes set every variable.
 * - No colour value appears in the app's code outside `themes.ts` (CLAUDE.md: colours only in
 *   themes.ts), so a theme change reaches every part of the interface; overlays and shadows are
 *   mixed from `--dark`.
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  SOLARIZED_LIGHT,
  TAMANDUA_LIGHT,
  type ThemeVariable,
} from '../../src/lib/settings/themes.ts';

/** WCAG 2 relative luminance of a `#RRGGBB` colour. */
function luminance(hex: string): number {
  const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = channels.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
}

/** WCAG 2 contrast ratio between two colours. */
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
}

const TEXTS: ThemeVariable[] = [
  'text',
  'heading',
  'text-muted',
  'accent-text',
  'danger',
  'code-keyword',
  'code-string',
  'code-title',
  'code-type',
  'code-builtin',
];
const BACKGROUNDS: ThemeVariable[] = [
  'paper',
  'sidebar',
  'panel',
  'hover',
  'selection',
  'highlight',
];
const PAIRS: [ThemeVariable, ThemeVariable][] = [
  ...TEXTS.flatMap((fg) => BACKGROUNDS.map((bg): [ThemeVariable, ThemeVariable] => [fg, bg])),
  ['on-dark', 'dark'],
  ['accent', 'dark'],
  ['dark', 'accent'],
];

describe('Tamanduá Light contrast (PLAN 4.9)', () => {
  it.each(PAIRS)('--%s on --%s reaches 4.5:1', (fg, bg) => {
    expect(contrast(TAMANDUA_LIGHT[fg], TAMANDUA_LIGHT[bg])).toBeGreaterThanOrEqual(4.5);
  });

  it('the formula matches known values', () => {
    expect(contrast('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    // PLAN 4.9: dark green reaches 11.7:1 on paper.
    expect(contrast(TAMANDUA_LIGHT.text, TAMANDUA_LIGHT.paper)).toBeCloseTo(11.7, 1);
  });
});

describe('the faint text of the calendar (M9 gate, a PLAN 4.9 deviation)', () => {
  it('is lighter than muted text, and still visible on paper and on the striped rows', () => {
    // The stripes are half panel, half paper (`Calendar.svelte`).
    const half = (a: string, b: string): string =>
      '#' +
      [1, 3, 5]
        .map((i) =>
          Math.round((parseInt(a.slice(i, i + 2), 16) + parseInt(b.slice(i, i + 2), 16)) / 2)
            .toString(16)
            .padStart(2, '0'),
        )
        .join('');
    for (const [theme, floor] of [
      [TAMANDUA_LIGHT, 1.6],
      [SOLARIZED_LIGHT, 1.3],
    ] as const) {
      expect(contrast(theme['text-faint'], theme.paper)).toBeLessThan(
        contrast(theme['text-muted'], theme.paper),
      );
      expect(contrast(theme['text-faint'], theme.paper)).toBeGreaterThanOrEqual(floor);
      expect(contrast(theme['text-faint'], half(theme.panel, theme.paper))).toBeGreaterThanOrEqual(
        floor,
      );
    }
  });
});

describe('the two themes (PLAN 4.9)', () => {
  it('set the same variables, each a #RRGGBB colour', () => {
    expect(Object.keys(SOLARIZED_LIGHT).sort()).toEqual(Object.keys(TAMANDUA_LIGHT).sort());
    for (const theme of [TAMANDUA_LIGHT, SOLARIZED_LIGHT]) {
      for (const [name, value] of Object.entries(theme)) {
        if (name.endsWith('-weight')) continue;
        expect(value, name).toMatch(/^#[0-9A-Fa-f]{6}$/);
      }
    }
  });

  it('no colour value appears in the code outside themes.ts', () => {
    const root = join(import.meta.dirname, '..', '..');
    const colour = /#[0-9A-Fa-f]{6}\b|#[0-9A-Fa-f]{3}\b|\b(rgba?|hsla?)\(/;
    const hits: string[] = [];
    const walk = (dir: string): void => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) {
          walk(path);
          continue;
        }
        if (!/\.(ts|svelte|css)$/.test(name) || name === 'themes.ts') continue;
        readFileSync(path, 'utf8')
          .split('\n')
          .forEach((line, i) => {
            // Comments may name a colour; code may not.
            const code = line.replace(/^\s*(\*|\/\/|\/\*).*$/, '').replace(/\/\/.*$/, '');
            if (colour.test(code)) hits.push(`${relative(root, path)}:${String(i + 1)}`);
          });
      }
    };
    walk(join(root, 'src'));
    expect(hits).toEqual([]);
  });
});
