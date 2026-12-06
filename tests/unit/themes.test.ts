/**
 * The theme tests of PLAN 4.9:
 *
 * - Contrast: in both themes, every text colour on every light background, plus `--on-dark` and
 *   `--accent` on `--dark`, and `--dark` on `--accent`, reaches WCAG AA (4.5:1). (Until the M10f
 *   gate only the cream theme did; the old Solarized Light it was not held to it is gone.)
 * - The translucent backgrounds inside notes (PLAN-ADDENDUM-1 6.1) look like their opaque twins
 *   over the page, within one unit per channel, in both themes; and text keeps its contrast on
 *   them, over the page and over the selection.
 * - Checked tasks' `--text-done` (addendum 6.3) reaches 3:1 on the page and on the translucent
 *   code background, a deliberate exception to 4.5:1; highlights are left out (Felipe, M10a gate).
 * - Callouts (addendum 7.1): in Solarized Light each family's tint over the page is the swatches'
 *   colour; in both themes body, muted and title text keep their contrast on it, over the page and
 *   over the selection.
 * - Stored theme ids from before the M10f gate read as the theme each now means.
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
  renamedThemeId,
  themeIdOf,
  type Theme,
  type ThemeVariable,
} from '../../src/lib/settings/themes.ts';

/** Both themes, by the name the settings show. */
const BOTH = [
  ['Solarized Light', SOLARIZED_LIGHT],
  ['Tamanduá Light', TAMANDUA_LIGHT],
] as const satisfies readonly (readonly [string, Theme])[];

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
  'link',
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
/** A colour as its three channels, 0 to 255. */
function channels(hex: string): number[] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
}

/** A `#RRGGBBAA` colour painted over an opaque `#RRGGBB` one, as `#rrggbb`. */
function over(top: string, under: string): string {
  const alpha = parseInt(top.slice(7, 9), 16) / 255;
  const below = channels(under);
  return (
    '#' +
    channels(top)
      .map((c, i) =>
        Math.round(c * alpha + (below[i] ?? 0) * (1 - alpha))
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
}

/** The translucent backgrounds inside notes and the opaque colour each must look like. */
const NOTE_BACKGROUNDS: [ThemeVariable, ThemeVariable][] = [
  ['panel-note', 'panel'],
  ['highlight-note', 'highlight'],
];

/** Text that must keep 4.5:1 while selected; the rest of `TEXTS` keeps 3:1 (addendum 6.1). */
const STRONG_TEXTS: ThemeVariable[] = [
  'text',
  'heading',
  'code-keyword',
  'code-title',
  'code-type',
  'code-builtin',
];

const PAIRS: [ThemeVariable, ThemeVariable][] = [
  ...TEXTS.flatMap((fg) => BACKGROUNDS.map((bg): [ThemeVariable, ThemeVariable] => [fg, bg])),
  ['on-dark', 'dark'],
  ['accent', 'dark'],
  ['dark', 'accent'],
];

describe.each(BOTH)('%s contrast (PLAN 4.9)', (_, theme) => {
  it.each(PAIRS)('--%s on --%s reaches 4.5:1', (fg, bg) => {
    expect(contrast(theme[fg], theme[bg])).toBeGreaterThanOrEqual(4.5);
  });
});

describe('contrast formula', () => {
  it('matches known values', () => {
    expect(contrast('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    // PLAN 4.9: dark green reaches 11.7:1 on paper (the cream theme, now Solarized Light).
    expect(contrast(SOLARIZED_LIGHT.text, SOLARIZED_LIGHT.paper)).toBeCloseTo(11.7, 1);
  });
});

describe('translucent backgrounds inside notes (PLAN-ADDENDUM-1 6.1)', () => {
  it.each(BOTH)('look like their opaque twins over the page in %s', (_, theme) => {
    for (const [note, opaque] of NOTE_BACKGROUNDS) {
      const seen = channels(over(theme[note], theme.paper));
      const want = channels(theme[opaque]);
      for (const [i, c] of seen.entries())
        expect(Math.abs(c - (want[i] ?? 0)), `${note} channel ${String(i)}`).toBeLessThanOrEqual(1);
    }
  });

  const pairs = BOTH.flatMap(([name, t]) =>
    TEXTS.flatMap((fg) => NOTE_BACKGROUNDS.map(([bg]) => [name, fg, bg, t] as const)),
  );
  it.each(pairs)('%s: --%s on --%s over the page reaches 4.5:1', (_, fg, bg, t) => {
    expect(contrast(t[fg], over(t[bg], t.paper))).toBeGreaterThanOrEqual(4.5);
  });

  it.each(pairs)('%s: --%s on --%s over the selection keeps its limit', (_, fg, bg, t) => {
    const limit = STRONG_TEXTS.includes(fg) ? 4.5 : 3;
    expect(contrast(t[fg], over(t[bg], t.selection))).toBeGreaterThanOrEqual(limit);
  });
});

describe('checked tasks (PLAN-ADDENDUM-1 6.3, a deliberate exception)', () => {
  it.each(BOTH)(
    'reach 3:1 on the page and on code inside notes, lighter than muted text, in %s',
    (_, t) => {
      expect(contrast(t['text-done'], t.paper)).toBeGreaterThanOrEqual(3);
      expect(contrast(t['text-done'], over(t['panel-note'], t.paper))).toBeGreaterThanOrEqual(3);
      expect(contrast(t['text-done'], t.paper)).toBeLessThan(contrast(t['text-muted'], t.paper));
    },
  );
  it('are 3.6:1 in Solarized Light, as approved (addendum 1.3)', () => {
    expect(contrast(SOLARIZED_LIGHT['text-done'], SOLARIZED_LIGHT.paper)).toBeCloseTo(3.6, 1);
  });
});

describe('callouts (PLAN-ADDENDUM-1 7.1, DECISIONS A1 item 5)', () => {
  const families = ['note', 'warning', 'quote'] as const;
  const t = SOLARIZED_LIGHT;
  const bg = (f: (typeof families)[number]): ThemeVariable => `callout-${f}-bg`;
  const title = (f: (typeof families)[number]): ThemeVariable => `callout-${f}-title`;

  it('tint the page as the swatches show', () => {
    const want = { note: '#E7EEF0', warning: '#F8EBD5', quote: '#EEE8DB' };
    for (const f of families) {
      const seen = channels(over(t[bg(f)], t.paper));
      for (const [i, c] of seen.entries())
        expect(Math.abs(c - (channels(want[f])[i] ?? 0)), f).toBeLessThanOrEqual(1);
    }
  });

  const cases = BOTH.flatMap(([name, theme]) => families.map((f) => [name, f, theme] as const));
  it.each(cases)('%s, %s: body, muted and title text keep their contrast', (_, f, t) => {
    const page = over(t[bg(f)], t.paper);
    const selected = over(t[bg(f)], t.selection);
    expect(contrast(t.text, page)).toBeGreaterThanOrEqual(10);
    expect(contrast(t.text, selected)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t['text-muted'], page)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t['text-muted'], selected)).toBeGreaterThanOrEqual(3);
    // The Note title, #1A6699, is Felipe's choice at 5.2:1 (4.1:1 selected); the others 5.3:1.
    expect(contrast(t[title(f)], page)).toBeGreaterThanOrEqual(5.2);
    expect(contrast(t[title(f)], selected)).toBeGreaterThanOrEqual(4);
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
      [SOLARIZED_LIGHT, 1.6],
      [TAMANDUA_LIGHT, 1.6],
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
        // Backgrounds inside notes carry an alpha (PLAN-ADDENDUM-1 6.1, 7.1).
        expect(value, name).toMatch(
          /-(note|bg)$/.test(name) ? /^#[0-9A-Fa-f]{8}$/ : /^#[0-9A-Fa-f]{6}$/,
        );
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

describe('theme ids (M10f gate: the names swapped)', () => {
  it('read an id stored before the gate as the theme it now means', () => {
    // The cream theme kept its colours as Solarized Light; the old Solarized became Tamanduá Light.
    expect(renamedThemeId('tamandua-light')).toBe('solarized');
    expect(renamedThemeId('solarized-light')).toBe('tamandua');
    expect(renamedThemeId('tamandua')).toBe('tamandua');
    expect(renamedThemeId('future-dark')).toBe('future-dark');
    expect(themeIdOf('future-dark')).toBe('solarized');
    expect(themeIdOf('solarized-light')).toBe('tamandua');
  });
});
