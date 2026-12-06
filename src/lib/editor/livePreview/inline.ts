/**
 * Inline live preview (PLAN 6.1): the view plugin around `buildInline`, plus the extension that
 * turns live preview on in an editor (inline and block decorations, the drag freeze, the theme).
 *
 * When it rebuilds: on a change to the document, the viewport or the syntax tree, or when the
 * selection moves, and only for the visible ranges (PLAN 6.1, "Performance"). Two exceptions keep
 * text still under the user:
 * - While a mouse button is held (a click or a drag-selection), the selection that reveals syntax
 *   is frozen as it was when the button went down, and released on mouse-up (`freeze.ts`).
 * - While an input-method composition is open (dead keys, compose sequences: PLAN 4.2, "Accented
 *   input"), decorations are only mapped through the changes, never rebuilt; they are rebuilt once
 *   the composition ends.
 *
 * Talks to: `@codemirror/view`, `@codemirror/language`, `buildInline.ts`, `blocks.ts`,
 * `freeze.ts`, `theme.ts`, `widgets/math.ts` (formulas drawn again once KaTeX has loaded).
 */

import { syntaxHighlighting, syntaxTree } from '@codemirror/language';
import { Prec, StateEffect, type Extension } from '@codemirror/state';
import {
  ViewPlugin,
  type DecorationSet,
  type EditorView,
  type PluginValue,
  type ViewUpdate,
} from '@codemirror/view';
import { blockPreview } from './blocks.ts';
import { buildInline } from './buildInline.ts';
import { calloutBoxes } from './calloutBoxes.ts';
import { dragFreeze, freezeChanged, revealingSelection } from './freeze.ts';
import { livePreviewTheme, previewHighlight } from './theme.ts';
import { katexReady, katexReadyNotifier } from './widgets/math.ts';

/** Asks the plugin to rebuild (after the end of a composition). */
const refresh = StateEffect.define<null>();

/** The plugin's state for one editor. */
class InlinePreview implements PluginValue {
  /** The current decorations, read by CodeMirror. */
  decorations: DecorationSet;
  private destroyed = false;

  constructor(private readonly view: EditorView) {
    this.decorations = this.build();
  }

  /** Builds from the visible ranges and the revealing selection. */
  private build(): DecorationSet {
    return buildInline(this.view.state, this.view.visibleRanges, {
      selection: revealingSelection(this.view.state),
    });
  }

  /** Rebuilds in a fresh update, outside the event or update in progress. */
  requestRefresh(): void {
    setTimeout(() => {
      if (!this.destroyed) this.view.dispatch({ effects: refresh.of(null) });
    }, 0);
  }

  update(update: ViewUpdate): void {
    if (update.view.composing) {
      // PLAN 6.1: never change decorations while a composition is open.
      this.decorations = this.decorations.map(update.changes);
      return;
    }
    const effects = update.transactions.flatMap((tr) => tr.effects);
    const frozen = revealingSelection(update.state) !== update.state.selection;
    if (
      effects.some((e) => e.is(refresh) || e.is(katexReady)) ||
      freezeChanged(effects) ||
      update.docChanged ||
      update.viewportChanged ||
      syntaxTree(update.startState) !== syntaxTree(update.state) ||
      (update.selectionSet && !frozen)
    ) {
      this.decorations = this.build();
    }
  }

  destroy(): void {
    this.destroyed = true;
  }
}

/** The plugin, with its event handlers. */
const inlinePreviewPlugin = ViewPlugin.fromClass(InlinePreview, {
  decorations: (plugin) => plugin.decorations,
  eventHandlers: {
    compositionend() {
      this.requestRefresh();
      return false;
    },
  },
});

/**
 * Live preview inside a table cell's editor (`tableEditing.ts`): the inline decorations and their
 * colours; the theme comes from the note's editor around it.
 *
 * @returns The extension.
 */
export function cellPreview(): Extension {
  return [
    Prec.lowest(inlinePreviewPlugin),
    katexReadyNotifier,
    syntaxHighlighting(previewHighlight),
  ];
}

/**
 * Live preview: inline and block decorations, callout boxes, the drag freeze, their theme and the syntax colours
 * that go with them.
 * The plugin has the lowest precedence: in CodeMirror, lower-precedence marks make the outer DOM
 * elements and are never split by higher-precedence ones, so a list piece of a fixed width stays
 * one element and the syntax colours nest inside it.
 *
 * @returns The extension; put it in a compartment to switch to source mode (PLAN 4.2, rule 4).
 */
export function inlinePreview(): Extension {
  return [
    dragFreeze(),
    blockPreview(),
    // PLAN-ADDENDUM-1 7.1: each callout's lines in one box.
    calloutBoxes(),
    Prec.lowest(inlinePreviewPlugin),
    katexReadyNotifier,
    livePreviewTheme,
    syntaxHighlighting(previewHighlight),
  ];
}
