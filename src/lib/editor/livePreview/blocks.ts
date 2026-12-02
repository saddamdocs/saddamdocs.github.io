/**
 * The block decorations of live preview (PLAN 4.2, 6.1 "Two decoration providers"): images and
 * rendered tables, the elements that may change vertical layout. CodeMirror takes decorations
 * that change line heights or replace line breaks only from the state, so they come from a state
 * field around the pure `buildBlocks`, which the golden tests call directly.
 *
 * - **Images.** A line holding only images (and spaces), outside lists and quotes, is replaced by
 *   the images while untouched. In any other line, each untouched image's source is hidden and the
 *   line's images are drawn below it. A touched image shows its source with the image still below
 *   (PLAN 4.2: "Source line shown above the image").
 * - **Tables.** An untouched table is replaced by its rendered widget; while the cursor is inside,
 *   its source shows (in monospace, from `buildInline`). A click on a cell puts the cursor there.
 * - Block math is drawn in M10.
 *
 * When the field rebuilds (PLAN 6.1, "Performance"): on a change to the document or the syntax
 * tree, on `refreshBlocks` (the vault's images changed), or when the selection moves into or out of
 * an image or a table. A cursor moving through ordinary text costs one pass over the field's list of
 * touchable ranges. During an input-method composition decorations are only mapped (PLAN 4.2).
 *
 * Talks to: `@codemirror/state`, `@codemirror/view`, `@codemirror/language`, `reveal.ts`,
 * `freeze.ts`, `images.ts`, `widgets/image.ts`, `widgets/table.ts`.
 */

import { syntaxTree } from '@codemirror/language';
import {
  EditorSelection,
  StateEffect,
  StateField,
  type EditorState,
  type Extension,
  type Range,
} from '@codemirror/state';
import { Decoration, EditorView, type DecorationSet } from '@codemirror/view';
import type { SyntaxNode, SyntaxNodeRef } from '@lezer/common';
import { freezeChanged, revealingSelection } from './freeze.ts';
import { imageHost, type ImageTarget } from './images.ts';
import { isTouched } from './reveal.ts';
import { ImageWidget, type ImageEntry } from './widgets/image.ts';
import { TableWidget, tableModel } from './widgets/table.ts';

/** What the builder needs besides the state. */
export interface BlockOptions {
  /** The ranges that reveal syntax: the selection, or the one frozen during a mouse drag. */
  readonly selection: EditorSelection;
  /** Looks an image path up (`ImageHost.resolve`). */
  readonly resolve: (path: string) => ImageTarget;
}

/** A range whose touched state decides what the field draws. */
interface Touchable {
  readonly from: number;
  readonly to: number;
}

/** The result of one build. */
export interface BlockBuild {
  readonly decorations: DecorationSet;
  /** The images and tables, so a selection change can tell whether a rebuild is needed. */
  readonly touchables: readonly Touchable[];
}

/** Hides an image's source; a replace decoration with no widget, never atomic. */
const HIDE = Decoration.replace({ lp: 'hide' });

/**
 * Nodes that may hold an image or a table, so the walk enters them. Everything else (code,
 * front matter, HTML blocks, math, link definitions) is skipped with its children.
 */
const CONTAINERS = new Set([
  'Document',
  'Paragraph',
  'Blockquote',
  'BulletList',
  'OrderedList',
  'ListItem',
  'Task',
  'FootnoteDefinition',
  'SetextHeading1',
  'SetextHeading2',
  'Link',
  'Emphasis',
  'StrongEmphasis',
  'Strikethrough',
  'Highlight',
  'ColorSpan',
]);

/** One image link found in the walk. */
interface FoundImage {
  readonly node: SyntaxNode;
  readonly entry: ImageEntry;
}

/** The path of an `Image` node, without angle brackets; null when it has none. */
function imagePath(state: EditorState, node: SyntaxNode): string | null {
  const url = node.getChild('URL');
  if (url === null) return null;
  const raw = state.sliceDoc(url.from, url.to);
  return raw.startsWith('<') && raw.endsWith('>') ? raw.slice(1, -1) : raw;
}

/** The alt text of an `Image` node: between `![` and `]`. */
function imageAlt(state: EditorState, node: SyntaxNode): string {
  const marks = node.getChildren('LinkMark');
  const open = marks[0];
  const close = marks[1];
  if (open === undefined || close === undefined) return '';
  return state.sliceDoc(open.to, close.from);
}

/** Whether a node lies inside a list or a quote (its line has a marker before it). */
function inContainer(node: SyntaxNode): boolean {
  for (let p = node.parent; p !== null; p = p.parent) {
    if (p.name === 'ListItem' || p.name === 'Blockquote' || p.name === 'FootnoteDefinition')
      return true;
  }
  return false;
}

/** Draws the images of one line. */
function imageLine(
  state: EditorState,
  selection: EditorSelection,
  found: readonly FoundImage[],
  out: Range<Decoration>[],
  touchables: Touchable[],
): void {
  const first = found[0];
  if (first === undefined) return;
  const line = state.doc.lineAt(first.node.from);
  const widget = new ImageWidget(found.map((f) => f.entry));
  // What is left of the line without its images: nothing but spaces makes an image-only line.
  let rest = state.sliceDoc(line.from, line.to);
  for (const f of [...found].reverse()) {
    rest = rest.slice(0, f.node.from - line.from) + rest.slice(f.node.to - line.from);
  }
  const imageOnly = rest.trim() === '' && !inContainer(first.node);
  if (imageOnly) {
    // The cursor reaches the line only at its ends, so the line counts as one element.
    touchables.push({ from: line.from, to: line.to });
    if (!isTouched(state.doc, selection, line.from, line.to, 'inline')) {
      out.push(Decoration.replace({ widget, block: true }).range(line.from, line.to));
      return;
    }
  } else {
    for (const f of found) {
      touchables.push({ from: f.node.from, to: f.node.to });
      if (!isTouched(state.doc, selection, f.node.from, f.node.to, 'inline')) {
        out.push(HIDE.range(f.node.from, f.node.to));
      }
    }
  }
  out.push(Decoration.widget({ widget, block: true, side: 1 }).range(line.to));
}

/**
 * Builds the block decorations of the whole note.
 *
 * @param state - The editor state; its syntax tree is used as far as it is parsed.
 * @param options - The revealing selection and the image lookup.
 * @returns The decorations and the touchable ranges. It never throws on any text.
 */
export function buildBlocks(state: EditorState, options: BlockOptions): BlockBuild {
  const { selection, resolve } = options;
  const out: Range<Decoration>[] = [];
  const touchables: Touchable[] = [];
  const images: FoundImage[] = [];
  syntaxTree(state).iterate({
    enter: (ref: SyntaxNodeRef) => {
      if (ref.name === 'Table') {
        const node = ref.node;
        const from = state.doc.lineAt(node.from).from;
        const to = state.doc.lineAt(node.to).to;
        touchables.push({ from: node.from, to: node.to });
        if (!isTouched(state.doc, selection, node.from, node.to, 'block')) {
          const widget = new TableWidget(tableModel(state, node));
          out.push(Decoration.replace({ widget, block: true }).range(from, to));
        }
        return false;
      }
      if (ref.name === 'Image') {
        const path = imagePath(state, ref.node);
        if (path !== null) {
          images.push({
            node: ref.node,
            entry: { target: resolve(path), alt: imageAlt(state, ref.node), path },
          });
        }
        return false;
      }
      return CONTAINERS.has(ref.name) || /^ATXHeading[1-6]$/.test(ref.name);
    },
  });
  // Images grouped by line, in document order.
  let group: FoundImage[] = [];
  let groupLine = -1;
  for (const image of images) {
    const number = state.doc.lineAt(image.node.from).number;
    if (number !== groupLine && group.length > 0) {
      imageLine(state, selection, group, out, touchables);
      group = [];
    }
    groupLine = number;
    group.push(image);
  }
  imageLine(state, selection, group, out, touchables);
  touchables.sort((a, b) => a.from - b.from);
  return { decorations: Decoration.set(out, true), touchables };
}

/** Asks the field to rebuild: the vault's images changed (a file added, moved, renamed, deleted). */
export const refreshBlocks = StateEffect.define<null>();

/** What the field keeps between transactions. */
interface BlockState extends BlockBuild {
  /** Which touchables were touched at the last build, one character each. */
  readonly mask: string;
}

/** The touched state of every touchable, as a string of 0 and 1. */
function touchMask(state: EditorState, selection: EditorSelection, list: readonly Touchable[]) {
  let mask = '';
  for (const t of list) mask += isTouched(state.doc, selection, t.from, t.to, 'inline') ? '1' : '0';
  return mask;
}

/** Builds the field's value from a state. */
function build(state: EditorState): BlockState {
  const selection = revealingSelection(state);
  const host = state.facet(imageHost);
  const result = buildBlocks(state, { selection, resolve: (path) => host.resolve(path) });
  return { ...result, mask: touchMask(state, selection, result.touchables) };
}

/** The block decorations, as a state field. */
const blockField = StateField.define<BlockState>({
  create: build,
  update(value, tr) {
    if (tr.isUserEvent('input.type.compose')) {
      // PLAN 4.2, "Accented input": decorations never change while a composition is open.
      const touchables = value.touchables.map((t) => ({
        from: tr.changes.mapPos(t.from),
        to: tr.changes.mapPos(t.to, 1),
      }));
      return { decorations: value.decorations.map(tr.changes), touchables, mask: value.mask };
    }
    if (
      tr.docChanged ||
      syntaxTree(tr.startState) !== syntaxTree(tr.state) ||
      tr.effects.some((e) => e.is(refreshBlocks)) ||
      tr.startState.facet(imageHost) !== tr.state.facet(imageHost)
    ) {
      return build(tr.state);
    }
    if (tr.selection !== undefined || freezeChanged(tr.effects)) {
      const mask = touchMask(tr.state, revealingSelection(tr.state), value.touchables);
      if (mask !== value.mask) return build(tr.state);
    }
    return value;
  },
  provide: (field) => EditorView.decorations.from(field, (value) => value.decorations),
});

/** A click on a rendered table's cell: put the cursor at the start of that cell's text. */
const tableClicks = EditorView.domEventHandlers({
  mousedown(event, view) {
    if (event.button !== 0 || !(event.target instanceof Element)) return false;
    const cell = event.target.closest('td, th');
    const wrap = cell?.closest('.cm-lp-table-wrap');
    if (cell === null || cell === undefined || wrap === null || wrap === undefined) return false;
    const row = cell.parentElement;
    if (!(row instanceof HTMLTableRowElement)) return false;
    const column = Array.from(row.cells).indexOf(cell as HTMLTableCellElement);
    const inHead = row.parentElement?.tagName === 'THEAD';
    const bodyRow = inHead ? -1 : row.sectionRowIndex;
    // The widget starts at the table's first line; the table may start after an indent.
    const line = view.state.doc.lineAt(view.posAtDOM(wrap));
    let table: SyntaxNode | null = null;
    syntaxTree(view.state).iterate({
      from: line.from,
      to: line.to,
      enter: (ref) => {
        if (table !== null) return false;
        if (ref.name === 'Table') {
          table = ref.node;
          return false;
        }
        return undefined;
      },
    });
    if (table === null) return false;
    const model = tableModel(view.state, table);
    const target = (inHead ? model.header : model.rows[bodyRow])?.[column];
    if (target === undefined) return false;
    view.dispatch({ selection: EditorSelection.cursor(target.from), scrollIntoView: false });
    view.focus();
    event.preventDefault();
    return true;
  },
});

/**
 * Block decorations for live preview.
 *
 * @returns The extension: the field and the table's click handler.
 */
export function blockPreview(): Extension {
  return [blockField, tableClicks];
}
