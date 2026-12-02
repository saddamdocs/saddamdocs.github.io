/**
 * Inline live preview (PLAN 6.1): the view plugin around `buildInline`, plus the extension that
 * turns live preview on in an editor.
 *
 * When it rebuilds: on a change to the document, the viewport or the syntax tree, or when the
 * selection moves, and only for the visible ranges (PLAN 6.1, "Performance"). Two exceptions keep
 * text still under the user:
 * - While a mouse button is held (a click or a drag-selection), the selection that reveals syntax
 *   is frozen as it was when the button went down, and released on mouse-up (PLAN 6.1).
 * - While an input-method composition is open (dead keys, compose sequences: PLAN 4.2, "Accented
 *   input"), decorations are only mapped through the changes, never rebuilt; they are rebuilt once
 *   the composition ends.
 *
 * Talks to: `@codemirror/view`, `@codemirror/language`, `buildInline.ts`, `theme.ts`.
 */

import { syntaxHighlighting, syntaxTree } from '@codemirror/language';
import { Prec, StateEffect, type EditorSelection, type Extension } from '@codemirror/state';
import {
  ViewPlugin,
  type DecorationSet,
  type EditorView,
  type PluginValue,
  type ViewUpdate,
} from '@codemirror/view';
import { buildInline } from './buildInline.ts';
import { livePreviewTheme, previewHighlight } from './theme.ts';

/** Asks the plugin to rebuild (after a mouse-up or the end of a composition). */
const refresh = StateEffect.define<null>();

/** The plugin's state for one editor. */
class InlinePreview implements PluginValue {
  /** The current decorations, read by CodeMirror. */
  decorations: DecorationSet;
  /** The selection frozen while a mouse button is held, or null. */
  private frozen: EditorSelection | null = null;
  private destroyed = false;
  private readonly onMouseUp = (): void => {
    if (this.frozen === null) return;
    this.frozen = null;
    this.requestRefresh();
  };

  constructor(private readonly view: EditorView) {
    this.decorations = this.build();
  }

  /** Builds from the visible ranges and the revealing selection. */
  private build(): DecorationSet {
    return buildInline(this.view.state, this.view.visibleRanges, {
      selection: this.frozen ?? this.view.state.selection,
    });
  }

  /** Rebuilds in a fresh update, outside the event or update in progress. */
  requestRefresh(): void {
    setTimeout(() => {
      if (!this.destroyed) this.view.dispatch({ effects: refresh.of(null) });
    }, 0);
  }

  /** Called on mouse-down in the text: freezes the revealing selection until mouse-up. */
  freeze(): void {
    this.frozen = this.view.state.selection;
    window.addEventListener('mouseup', this.onMouseUp, { once: true });
  }

  update(update: ViewUpdate): void {
    if (update.view.composing) {
      // PLAN 6.1: never change decorations while a composition is open.
      this.decorations = this.decorations.map(update.changes);
      return;
    }
    if (this.frozen !== null && update.docChanged) this.frozen = this.frozen.map(update.changes);
    const refreshed = update.transactions.some((tr) => tr.effects.some((e) => e.is(refresh)));
    if (
      refreshed ||
      update.docChanged ||
      update.viewportChanged ||
      syntaxTree(update.startState) !== syntaxTree(update.state) ||
      (update.selectionSet && this.frozen === null)
    ) {
      this.decorations = this.build();
    }
  }

  destroy(): void {
    this.destroyed = true;
    window.removeEventListener('mouseup', this.onMouseUp);
  }
}

/** The plugin, with its event handlers. */
const inlinePreviewPlugin = ViewPlugin.fromClass(InlinePreview, {
  decorations: (plugin) => plugin.decorations,
  eventHandlers: {
    mousedown(event) {
      if (event.button === 0) this.freeze();
      return false;
    },
    compositionend() {
      this.requestRefresh();
      return false;
    },
  },
});

/**
 * Live preview, inline part: decorations, their theme and the syntax colours that go with them.
 * The plugin has the lowest precedence: in CodeMirror, lower-precedence marks make the outer DOM
 * elements and are never split by higher-precedence ones, so a list piece of a fixed width stays
 * one element and the syntax colours nest inside it.
 *
 * @returns The extension; put it in a compartment to switch to source mode (PLAN 4.2, rule 4).
 */
export function inlinePreview(): Extension {
  return [Prec.lowest(inlinePreviewPlugin), livePreviewTheme, syntaxHighlighting(previewHighlight)];
}
