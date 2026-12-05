/**
 * The title of a callout written without one (PLAN-ADDENDUM-1 7.1): the type's name ("Note",
 * "Warning") in place of the hidden `[!type]`, in the title's bold and colour. While the cursor is
 * on the line the raw `> [!type]` shows instead (`buildInline.ts`). Clicks pass through, so the
 * cursor lands on the line and reveals it.
 *
 * Talks to: `@codemirror/view`. Styled by `livePreview/theme.ts` (`.cm-lp-callout-title`).
 */

import { WidgetType } from '@codemirror/view';

/** A callout's default title. */
export class CalloutTitleWidget extends WidgetType {
  /** Name used by the golden tests. */
  readonly kind = 'callout-title';

  /**
   * @param detail - The title's text.
   * @param className - The title's classes, with its family's colour.
   */
  constructor(
    readonly detail: string,
    readonly className: string,
  ) {
    super();
  }

  /** Titles with the same text and family draw the same. */
  override eq(other: WidgetType): boolean {
    return (
      other instanceof CalloutTitleWidget &&
      other.detail === this.detail &&
      other.className === this.className
    );
  }

  /** A span with the title as text (never as HTML). */
  toDOM(): HTMLElement {
    const span = document.createElement('span');
    span.className = this.className;
    span.textContent = this.detail;
    return span;
  }

  /** Lets clicks through (PLAN 6.1, "Widgets"). */
  override ignoreEvent(): boolean {
    return false;
  }
}
