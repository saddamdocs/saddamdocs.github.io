/**
 * A formula drawn by KaTeX (PLAN 4.2 "Inline math", "Block math"; PLAN 4.10), inline in place of
 * `$…$`, or as a centred block in place of, or below, a `$$…$$` block.
 *
 * KaTeX loads on demand (`math/katex.ts`). Until it has, a formula shows its source in the math
 * colour and asks for the load; `katexReady` then makes both decoration providers build again, and
 * the new widgets, made with `ready` set, draw the formulas. A formula KaTeX cannot parse shows its
 * source in red, with KaTeX's message as a tooltip; it never throws.
 *
 * Clicks pass through (PLAN 6.1, "Widgets"), so a click puts the cursor in the source, which
 * reveals it.
 *
 * Talks to: `@codemirror/view`, `@codemirror/state`, `math/katex.ts`. Styled by
 * `livePreview/theme.ts` (`.cm-lp-math`).
 */

import { StateEffect } from '@codemirror/state';
import { ViewPlugin, WidgetType, type EditorView } from '@codemirror/view';
import { katexIfLoaded, loadKatex, onKatexLoaded, renderMath } from '../../../math/katex.ts';
import { releaseSideScroll, sideScroll } from './sideScroll.ts';

/** Tells the decoration providers that KaTeX has loaded, so formulas can be drawn. */
export const katexReady = StateEffect.define<null>();

/**
 * Whether formulas can be drawn now; widgets record it, so the widgets built after the load
 * differ from those built before it and CodeMirror draws them anew.
 *
 * @returns True once KaTeX has loaded.
 */
export function mathReady(): boolean {
  return katexIfLoaded() !== null;
}

/** A formula. */
export class MathWidget extends WidgetType {
  /** Name used by the golden tests. */
  readonly kind = 'math';
  /** For the golden tests: inline or block. */
  readonly detail: string;

  /**
   * @param source - The TeX between the delimiters.
   * @param display - True for block math, drawn centred on its own line.
   * @param delimited - The formula with its delimiters, shown while KaTeX loads or when it fails.
   * @param ready - Whether KaTeX had loaded when the widget was made (`mathReady`).
   */
  constructor(
    readonly source: string,
    readonly display: boolean,
    readonly delimited: string,
    readonly ready: boolean,
  ) {
    super();
    this.detail = display ? 'block' : 'inline';
  }

  /** The same formula in the same mode draws the same; it is reused wherever it moved. */
  override eq(other: WidgetType): boolean {
    return (
      other instanceof MathWidget &&
      other.source === this.source &&
      other.display === this.display &&
      other.ready === this.ready
    );
  }

  /** The formula, or its source while KaTeX loads or when KaTeX cannot read it. */
  toDOM(): HTMLElement {
    const el = this.draw();
    // PLAN-ADDENDUM-1 7.3: a block formula wider than the column scrolls in its own box.
    return this.display ? sideScroll(el, `${this.ready ? '1' : '0'}${this.source}`) : el;
  }

  /** Stops watching a block formula's box. */
  override destroy(dom: HTMLElement): void {
    if (this.display) releaseSideScroll(dom);
  }

  /** The formula's own element. */
  private draw(): HTMLElement {
    const el = document.createElement(this.display ? 'div' : 'span');
    el.className = this.display ? 'cm-lp-math cm-lp-math-block' : 'cm-lp-math';
    const katex = katexIfLoaded();
    if (katex === null) {
      el.classList.add('cm-lp-math-pending');
      el.textContent = this.delimited;
      // A failed load is reported by the loader; the source stays until a later load succeeds.
      loadKatex().catch(() => undefined);
      return el;
    }
    const out = renderMath(katex, this.source, this.display);
    if (out.ok) {
      // KaTeX's own markup, built with `trust: false`; the note's text in it is escaped.
      el.innerHTML = out.html;
    } else {
      el.classList.add('cm-lp-math-error');
      el.textContent = this.delimited;
      el.title = out.error;
    }
    return el;
  }

  /** Lets clicks through (PLAN 6.1, "Widgets"). */
  override ignoreEvent(): boolean {
    return false;
  }
}

/**
 * Sends `katexReady` to the editor when KaTeX finishes loading, so formulas drawn as source
 * meanwhile are drawn by KaTeX.
 */
export const katexReadyNotifier = ViewPlugin.fromClass(
  class {
    private readonly stop: () => void;

    constructor(view: EditorView) {
      this.stop = onKatexLoaded(() => {
        view.dispatch({ effects: katexReady.of(null) });
      });
    }

    destroy(): void {
      this.stop();
    }
  },
);
