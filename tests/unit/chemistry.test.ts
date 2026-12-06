/**
 * Chemistry in formulas (PLAN 4.10): KaTeX as the app loads it (`math/katexChemistry.ts`)
 * has mhchem's `\ce` and `\pu`, on the very `katex` module the app renders with; the cases of the
 * addendum (now `docs/plan/addendum-1.md` 7.2) render on screen (`renderMath`) and in print (`renderNote`); a broken one comes back as
 * an error, shown as red source, without throwing.
 */

import katexPlain from 'katex';
import { describe, expect, it } from 'vitest';
import katex from '../../src/lib/math/katexChemistry.ts';
import { renderMath } from '../../src/lib/math/katex.ts';
import { renderNote } from '../../src/lib/print/renderHtml.ts';

describe('chemistry (mhchem)', () => {
  it('is registered on the katex module the app renders with', () => {
    expect(katex).toBe(katexPlain);
    // So plain `katex`, the module the print and editor code names, knows `\ce` too.
    expect(renderMath(katexPlain, '\\ce{H2O}', false).ok).toBe(true);
  });

  it.each([
    ['\\ce{H2O}', false, 'H'],
    ['\\ce{2H2 + O2 -> 2H2O}', false, '→'],
    ['\\ce{SO4^2-}', false, 'SO'],
    ['\\ce{A <=> B}', true, 'A'],
    ['\\pu{123 kJ/mol}', false, 'kJ'],
  ])('renders %s', (source, display, seen) => {
    const out = renderMath(katex, source, display);
    expect(out.ok).toBe(true);
    if (out.ok) expect(out.html).toContain(seen);
  });

  it('draws subscripts and charges as such', () => {
    const water = renderMath(katex, '\\ce{H2O}', false);
    const sulfate = renderMath(katex, '\\ce{SO4^2-}', false);
    expect(water.ok && water.html.includes('<msub>')).toBe(true);
    expect(sulfate.ok && sulfate.html.includes('<msup>')).toBe(true);
  });

  it('returns a broken formula as an error, without throwing', () => {
    const out = renderMath(katex, '\\ce{H2O', false);
    expect(out.ok).toBe(false);
  });

  it('prints the same, and a broken one as its source in red', () => {
    const html = renderNote(
      'Water: $\\ce{H2O}$, energy $\\pu{123 kJ/mol}$, broken $\\ce{H2O$.\n\n$$\\ce{A <=> B}$$\n',
      katex,
    );
    expect(html.match(/class="math"/g)).toHaveLength(2);
    expect(html).toContain('class="math math-block"');
    expect(html).toContain('<span class="math math-error"');
    expect(html).toContain('$\\ce{H2O$');
  });
});
