/**
 * KaTeX with its mhchem extension (PLAN-ADDENDUM-1 7.2, request C12): `\ce{…}` for chemical
 * formulas and equations, `\pu{…}` for physical units, in inline and block math, on screen and in
 * print. The extension registers its macros on the `katex` module it imports, which is the same
 * file (`katex/dist/katex.mjs`) this module exports, so every render through `math/katex.ts` has
 * them. `katex.ts` loads this module on demand: KaTeX and mhchem come as one lazily loaded chunk,
 * precached for offline use, and the first screen does not grow (PLAN 8).
 *
 * Talks to: `katex`, `katex/contrib/mhchem`.
 */

import katex from 'katex';
import 'katex/contrib/mhchem';

/** KaTeX, with `\ce` and `\pu` defined. */
export default katex;
