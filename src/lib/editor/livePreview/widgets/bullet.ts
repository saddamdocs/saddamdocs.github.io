/**
 * The bullet that stands for a `-`, `*` or `+` list marker when the cursor is elsewhere (PLAN 4.2).
 * One character of the code font wide, like the marker it replaces, so revealing the marker moves
 * nothing (PLAN 6.1, "Layout stability"). Clicks pass through to the editor, which puts the cursor
 * beside the marker and so reveals it.
 *
 * Talks to: `@codemirror/view`. Styled by `livePreview/theme.ts` (`.cm-lp-bullet`).
 */

import { WidgetType } from '@codemirror/view';

/** A list bullet. All bullets are equal, so the DOM is reused across rebuilds. */
export class BulletWidget extends WidgetType {
  /** Name used by the golden tests. */
  readonly kind = 'bullet';

  /** Every bullet draws the same. */
  override eq(other: WidgetType): boolean {
    return other instanceof BulletWidget;
  }

  /** A span drawn as a dot by the theme. */
  toDOM(): HTMLElement {
    const span = document.createElement('span');
    span.className = 'cm-lp-bullet';
    span.setAttribute('aria-hidden', 'true');
    return span;
  }

  /** Lets clicks through, so the cursor lands beside the marker (PLAN 6.1, "Widgets"). */
  override ignoreEvent(): boolean {
    return false;
  }
}

/** The one bullet instance; widgets carry no state. */
export const BULLET = new BulletWidget();
