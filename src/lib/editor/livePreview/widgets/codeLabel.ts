/**
 * The language label at the top right of a code block (PLAN 4.2, "Code block"), shown while the
 * block's fences are hidden. It floats over the block's first (empty) line, so it takes no space
 * and moves nothing. Clicks pass through, so the cursor lands in the block and reveals its fences.
 *
 * Talks to: `@codemirror/view`. Styled by `livePreview/theme.ts` (`.cm-lp-code-label`).
 */

import { WidgetType } from '@codemirror/view';

/** A code block's language label. */
export class CodeLabelWidget extends WidgetType {
  /** Name used by the golden tests. */
  readonly kind = 'code-label';

  /**
   * @param detail - The label's text: the info string's first word, as typed.
   */
  constructor(readonly detail: string) {
    super();
  }

  /** Labels with the same text draw the same. */
  override eq(other: WidgetType): boolean {
    return other instanceof CodeLabelWidget && other.detail === this.detail;
  }

  /** A span with the label as text (never as HTML). */
  toDOM(): HTMLElement {
    const span = document.createElement('span');
    span.className = 'cm-lp-code-label';
    span.textContent = this.detail;
    return span;
  }

  /** Lets clicks through (PLAN 6.1, "Widgets"). */
  override ignoreEvent(): boolean {
    return false;
  }
}
