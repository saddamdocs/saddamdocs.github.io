/**
 * KaTeX on demand (PLAN 4.10, PLAN 8 "Budgets"): the library, its style sheet and its fonts load
 * the first time something asks for a formula, as a chunk of their own that the service worker
 * precaches, so math renders offline. Live preview (`editor/livePreview/widgets/math.ts`) and the
 * print view (`print/renderHtml.ts`) both render through `renderMath`, with the same options, so a
 * formula looks the same on screen and on paper.
 *
 * Rendering never throws (PLAN 4.10): a formula KaTeX cannot parse comes back as its source with
 * the error's message, which the callers show in red with the message as a tooltip. Any other
 * failure inside KaTeX is reported once to the diagnostic log (its error name only, never the
 * formula) and treated the same way.
 *
 * A failed load (offline before the precache finished) is reported once; the next formula tries
 * again.
 *
 * Chemistry (PLAN-ADDENDUM-1 7.2): what loads is `katexChemistry.ts`, KaTeX with its mhchem
 * extension, so `\ce{…}` and `\pu{…}` work wherever formulas do. KaTeX's options are unchanged.
 *
 * Talks to: `katexChemistry.ts` (KaTeX and mhchem, loaded on demand), `config.ts`.
 */

import type { KatexOptions } from 'katex';
import { MATH_MAX_EXPAND, MATH_MAX_SIZE_EM } from '../config.ts';

/** The KaTeX module's default export. */
export type Katex = typeof import('katex').default;

/** What `renderMath` produced. */
export type MathOutput =
  { readonly ok: true; readonly html: string } | { readonly ok: false; readonly error: string };

/** KaTeX, once loaded. */
let loaded: Katex | null = null;
/** The load in progress, if any. */
let loading: Promise<Katex> | null = null;
/** Called once each time KaTeX finishes loading. */
const listeners = new Set<() => void>();
/** Failure kinds already reported this session. */
const reported = new Set<string>();

/** Where failures are reported: the console until the app connects the diagnostic log. */
let report: (code: string, errorName: string) => void = (code, errorName) => {
  console.warn('Tamanduá', code, errorName);
};

/**
 * Sends KaTeX's failures to the diagnostic log (PLAN 5.9 rule 7). The session calls it once the
 * database is open.
 *
 * @param sink - Receives a code (`math-load-failed`, `math-render-failed`) and the error's name;
 *   never a formula.
 * @returns Nothing.
 */
export function reportMathFailures(sink: (code: string, errorName: string) => void): void {
  report = sink;
}

/** Reports a failure once per code and error name. */
function reportOnce(code: string, error: unknown): void {
  const name = error instanceof Error ? error.name : typeof error;
  if (reported.has(`${code}:${name}`)) return;
  reported.add(`${code}:${name}`);
  report(code, name);
}

/**
 * KaTeX if it has already loaded; never starts a load.
 *
 * @returns The library, or null.
 */
export function katexIfLoaded(): Katex | null {
  return loaded;
}

/**
 * Loads KaTeX and its style sheet (which brings its fonts), once.
 *
 * @returns Resolves to the library. Rejects when the chunk cannot be fetched; the failure is
 *   reported, and the next call tries again.
 */
export function loadKatex(): Promise<Katex> {
  if (loaded !== null) return Promise.resolve(loaded);
  if (loading !== null) return loading;
  // KaTeX with mhchem's `\ce` and `\pu` (PLAN-ADDENDUM-1 7.2), in one chunk.
  loading = Promise.all([import('./katexChemistry.ts'), import('katex/dist/katex.min.css')])
    .then(([module]) => {
      loaded = module.default;
      for (const listener of [...listeners]) listener();
      return module.default;
    })
    .catch((error: unknown) => {
      loading = null;
      reportOnce('math-load-failed', error);
      throw error;
    });
  return loading;
}

/**
 * Calls `listener` each time KaTeX finishes loading (in practice once a session): editors use it
 * to draw the formulas they showed as source meanwhile.
 *
 * @param listener - Called with no arguments.
 * @returns A function that removes the listener.
 */
export function onKatexLoaded(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The options of every render: the same on screen and in print. */
function options(display: boolean): KatexOptions {
  return {
    displayMode: display,
    // A formula that cannot be parsed must reach us as an error, to be shown as source (4.10).
    throwOnError: true,
    // Notes are not trusted: no \href, \url, \includegraphics, \htmlClass and the like.
    trust: false,
    // Accented letters in math mode are fine for Portuguese notes; no console warnings.
    strict: 'ignore',
    maxSize: MATH_MAX_SIZE_EM,
    maxExpand: MATH_MAX_EXPAND,
    output: 'htmlAndMathml',
  };
}

/**
 * Renders one formula to HTML. Never throws.
 *
 * @param katex - The loaded library (`loadKatex`, `katexIfLoaded`).
 * @param source - The TeX between the delimiters.
 * @param display - True for block math (`$$…$$` on its own lines), false for inline.
 * @returns The HTML KaTeX built, which holds no text of the note other than as escaped text; or
 *   the error's message when KaTeX could not render it.
 */
export function renderMath(katex: Katex, source: string, display: boolean): MathOutput {
  try {
    return { ok: true, html: katex.renderToString(source, options(display)) };
  } catch (error) {
    if (error instanceof katex.ParseError) return { ok: false, error: error.message };
    reportOnce('math-render-failed', error);
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
