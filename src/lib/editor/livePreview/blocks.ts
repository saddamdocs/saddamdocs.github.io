/**
 * The block decorations of live preview (PLAN 4.2, 6.1 "Two decoration providers"): images,
 * rendered tables and block formulas, the elements that may change vertical layout. CodeMirror takes decorations
 * that change line heights or replace line breaks only from the state, so they come from a state
 * field around the pure `buildBlocks`, which the golden tests call directly.
 *
 * - **Images.** A line holding only images (and spaces), outside lists and quotes, is replaced by
 *   the images while untouched. In any other line, each untouched image's source is hidden and the
 *   line's images are drawn below it. A touched image shows its source with the image still below
 *   (PLAN 4.2: "Source line shown above the image").
 * - **Tables.** An untouched table is replaced by its rendered widget; while the cursor is inside,
 *   its source shows (in monospace, from `buildInline`). A click on a cell puts the cursor there.
 * - **Block math** (PLAN 4.2, 4.10). An untouched `$$` block that starts its line is replaced by
 *   the formula, centred. While touched, its source shows and the formula stays drawn below it, so
 *   the text does not jump when the cursor arrives. A block that starts after a list marker, or
 *   in a plain quote, always shows its source with the formula below, so the marker or the bar
 *   stays visible; in a callout it is replaced, as at the start of a line (the box goes on).
 *
 * When the field rebuilds (PLAN 6.1, "Performance"): on a change to the document, only the
 * top-level blocks the edit reached (`updateAfterEdit`); on a change to the syntax tree alone (the
 * background parse), on `refreshBlocks` (the vault's images changed), on `katexReady` (formulas
 * can be drawn), or when the selection moves into or out of an image, a table or a block formula,
 * everything. A cursor moving through ordinary text costs one
 * pass over the field's list of touchable ranges. During an input-method composition decorations
 * are only mapped (PLAN 4.2).
 *
 * Talks to: `@codemirror/state`, `@codemirror/view`, `@codemirror/language`, `reveal.ts`,
 * `callouts.ts`, `freeze.ts`, `images.ts`, `widgets/image.ts`, `widgets/table.ts`, `widgets/math.ts`.
 */

import { syntaxTree } from '@codemirror/language';
import {
  EditorSelection,
  StateEffect,
  StateField,
  type EditorState,
  type Extension,
  type Range,
  type Transaction,
} from '@codemirror/state';
import { Decoration, EditorView, type DecorationSet } from '@codemirror/view';
import type { SyntaxNode, SyntaxNodeRef, Tree } from '@lezer/common';
import { freezeChanged, revealingSelection } from './freeze.ts';
import { imageHost, type ImageTarget } from './images.ts';
import { isTouched } from './reveal.ts';
import { ImageWidget, type ImageEntry } from './widgets/image.ts';
import { detectCallout } from './callouts.ts';
import { blockMathTex } from './parser/math.ts';
import { katexReady, MathWidget, mathReady } from './widgets/math.ts';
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
 * Nodes that may hold an image, a table or a block formula, so the walk enters them. Everything
 * else (code, front matter, HTML blocks, link definitions) is skipped with its children.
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
  'MarkSpan',
]);

/** Blocks of text that hold inline syntax; the walk enters one only when it contains `![`. */
const TEXT_BLOCKS = new Set([
  'Paragraph',
  'SetextHeading1',
  'SetextHeading2',
  'ATXHeading1',
  'ATXHeading2',
  'ATXHeading3',
  'ATXHeading4',
  'ATXHeading5',
  'ATXHeading6',
]);

/** Largest number of table widgets kept for reuse. */
const TABLE_CACHE_SIZE = 500;

/**
 * Table widgets by the table's source text. A table's drawing depends only on its text (and on
 * whether KaTeX has loaded, for formulas in cells), so a table that did not change reuses its
 * widget instead of being read again on every key press.
 */
const tableCache = new Map<string, TableWidget>();

/** The widget of a table node, from the cache when its text is unchanged. */
function tableWidget(state: EditorState, node: SyntaxNode): TableWidget {
  const ready = mathReady();
  const source = `${ready ? '1' : '0'}${state.sliceDoc(node.from, node.to)}`;
  const cached = tableCache.get(source);
  if (cached !== undefined) return cached;
  const widget = new TableWidget(tableModel(state, node), ready);
  if (tableCache.size >= TABLE_CACHE_SIZE) tableCache.clear();
  tableCache.set(source, widget);
  return widget;
}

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

/** The innermost quote around a node, or null. */
function innermostQuote(node: SyntaxNode): SyntaxNode | null {
  for (let p = node.parent; p !== null; p = p.parent) if (p.name === 'Blockquote') return p;
  return null;
}

/**
 * Whether an untouched block formula is drawn in place of its source: when it starts its line, or
 * when only `>` markers come before it in a callout (PLAN-ADDENDUM-1 7.1), whose box goes on
 * around a block widget, as it does around a table. One that starts after a list marker, or in a
 * plain quote, keeps its source, with the formula drawn below, so the marker or the quote's bar
 * stays visible.
 *
 * @param state - The editor state.
 * @param node - A `BlockMath` node.
 * @returns True when the formula replaces the block's lines while untouched.
 */
export function blockMathReplaced(state: EditorState, node: SyntaxNode): boolean {
  const line = state.doc.lineAt(node.from);
  const before = state.sliceDoc(line.from, node.from);
  if (before.trim() === '') return true;
  if (!/^[\s>]*$/.test(before)) return false;
  const quote = innermostQuote(node);
  return quote !== null && detectCallout(quote, state.doc) !== null;
}

/** Whether a node lies inside a quote. */
function inQuote(node: SyntaxNode): boolean {
  for (let p = node.parent; p !== null; p = p.parent) if (p.name === 'Blockquote') return true;
  return false;
}

/** A block formula: in place of its lines while untouched, below them while touched. */
function blockMath(
  state: EditorState,
  selection: EditorSelection,
  node: SyntaxNode,
  out: Range<Decoration>[],
  touchables: Touchable[],
): void {
  const text = node.getChild('MathText');
  const source =
    text === null ? '' : blockMathTex(state.sliceDoc(text.from, text.to), inQuote(node));
  const widget = new MathWidget(source, true, state.sliceDoc(node.from, node.to), mathReady());
  const from = state.doc.lineAt(node.from).from;
  const to = state.doc.lineAt(node.to).to;
  touchables.push({ from: node.from, to: node.to });
  if (
    blockMathReplaced(state, node) &&
    !isTouched(state.doc, selection, node.from, node.to, 'block')
  ) {
    out.push(Decoration.replace({ widget, block: true }).range(from, to));
    return;
  }
  out.push(Decoration.widget({ widget, block: true, side: 1 }).range(to));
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
 * Builds the block decorations of the whole note, or of a part of it.
 *
 * @param state - The editor state; its syntax tree is used as far as it is parsed.
 * @param options - The revealing selection and the image lookup.
 * @param range - Only the top-level blocks inside this range, whole lines; the whole note when
 *   omitted.
 * @returns The decorations and the touchable ranges. It never throws on any text.
 */
export function buildBlocks(
  state: EditorState,
  options: BlockOptions,
  range?: Touchable,
): BlockBuild {
  const { selection, resolve } = options;
  const out: Range<Decoration>[] = [];
  const touchables: Touchable[] = [];
  const images: FoundImage[] = [];
  syntaxTree(state).iterate({
    from: range?.from ?? 0,
    to: range?.to ?? state.doc.length,
    enter: (ref: SyntaxNodeRef) => {
      // A neighbour that only touches the range belongs to another part.
      if (range !== undefined && (ref.from > range.to || ref.to < range.from)) return false;
      if (ref.name === 'Table') {
        const node = ref.node;
        const from = state.doc.lineAt(node.from).from;
        const to = state.doc.lineAt(node.to).to;
        touchables.push({ from: node.from, to: node.to });
        if (!isTouched(state.doc, selection, node.from, node.to, 'block')) {
          out.push(
            Decoration.replace({ widget: tableWidget(state, node), block: true }).range(from, to),
          );
        }
        return false;
      }
      if (ref.name === 'BlockMath') {
        blockMath(state, selection, ref.node, out, touchables);
        return false;
      }
      // Text blocks are entered only when they may hold an image: walking every inline node of
      // a long note on each key press would cost the typing budget (PLAN 8).
      if (TEXT_BLOCKS.has(ref.name) && !state.sliceDoc(ref.from, ref.to).includes('![')) {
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
  /**
   * Image lookups by path, kept until the vault's images change (`refreshBlocks`) or the host
   * does: looking every link up again on each key press would cost the typing budget.
   */
  readonly resolved: Map<string, ImageTarget>;
}

/** The touched state of every touchable, as a string of 0 and 1. */
function touchMask(state: EditorState, selection: EditorSelection, list: readonly Touchable[]) {
  let mask = '';
  for (const t of list) mask += isTouched(state.doc, selection, t.from, t.to, 'inline') ? '1' : '0';
  return mask;
}

/**
 * The top-level block (a child of the document) at a position, or null between blocks. With
 * `side` -1 it is the block ending there, with 1 the block starting there.
 */
function topBlockAt(tree: Tree, pos: number, side: -1 | 1): SyntaxNode | null {
  let node: SyntaxNode | null = tree.resolve(pos, side);
  if (node.name === 'Document') return null;
  while (node !== null && node.parent !== null && node.parent.name !== 'Document') {
    node = node.parent;
  }
  return node;
}

/**
 * Where the two trees agree again after an edit. An edit can change blocks it does not touch: a
 * fence turned into text makes the next fence open a block that runs to the end of the note.
 * From `end` on, the top-level blocks of the new tree are compared with those of the old one
 * (mapped through the edit); the range grows over each block until one is the same in both.
 *
 * @returns The new end of the range, in the new document.
 */
function syncedEnd(
  oldTree: Tree,
  newTree: Tree,
  tr: Transaction,
  oldEnd: number,
  end: number,
): number {
  let next: SyntaxNode | null = newTree.topNode.childAfter(end);
  let old: SyntaxNode | null = oldTree.topNode.childAfter(oldEnd);
  while (next !== null) {
    if (next.from < end) {
      end = Math.max(end, next.to);
      next = next.nextSibling;
      continue;
    }
    while (old !== null && tr.changes.mapPos(old.from, 1) < next.from) old = old.nextSibling;
    if (
      old !== null &&
      old.name === next.name &&
      tr.changes.mapPos(old.from, 1) === next.from &&
      tr.changes.mapPos(old.to, 1) === next.to
    ) {
      return end;
    }
    end = next.to;
    next = next.nextSibling;
  }
  // The new tree ends here (still being parsed): the rest goes with the next rebuild.
  return end;
}

/** The whole top-level blocks around `from..to` in a tree, as a range. */
function blocksAround(tree: Tree, from: number, to: number): Touchable {
  const first = topBlockAt(tree, from, -1) ?? topBlockAt(tree, from, 1);
  const last = topBlockAt(tree, to, 1) ?? topBlockAt(tree, to, -1);
  return {
    from: Math.min(from, first?.from ?? from),
    to: Math.max(to, last?.to ?? to),
  };
}

/**
 * Updates the field after an edit by rebuilding only the top-level blocks the edit reached, in
 * the old tree and in the new one: a fence opened or closed reaches every block it swallows or
 * releases, in one tree or the other. Everything else keeps its decorations, mapped. Returns null
 * when a whole rebuild is needed: several edits, or an element outside the edit whose touched
 * state changed.
 */
function updateAfterEdit(value: BlockState, tr: Transaction): BlockState | null {
  let changed: { fromA: number; toA: number; fromB: number; toB: number } | null = null;
  let count = 0;
  tr.changes.iterChangedRanges((fromA, toA, fromB, toB) => {
    count += 1;
    changed = { fromA, toA, fromB, toB };
  });
  if (count !== 1 || changed === null) return null;
  const { fromA, toA, fromB, toB } = changed;
  const state = tr.state;
  const oldTree = syntaxTree(tr.startState);
  const newTree = syntaxTree(state);
  // Only a tree that covers the edit can say what it reached.
  if (oldTree.length < toA || newTree.length < toB) return null;
  const before = blocksAround(oldTree, fromA, toA);
  const after = blocksAround(newTree, fromB, toB);
  const doc = state.doc;
  const region = {
    from: doc.lineAt(Math.min(after.from, tr.changes.mapPos(before.from, -1))).from,
    to: doc.lineAt(
      syncedEnd(
        oldTree,
        newTree,
        tr,
        before.to,
        Math.max(after.to, tr.changes.mapPos(before.to, 1)),
      ),
    ).to,
  };
  const inRegion = (from: number, to: number): boolean => from <= region.to && to >= region.from;

  // Elements outside the region keep their decorations only if their touched state is the same.
  const selection = revealingSelection(state);
  const kept: Touchable[] = [];
  for (const [i, t] of value.touchables.entries()) {
    const mapped = { from: tr.changes.mapPos(t.from), to: tr.changes.mapPos(t.to, 1) };
    if (inRegion(mapped.from, mapped.to)) continue;
    const touched = isTouched(doc, selection, mapped.from, mapped.to, 'inline');
    if (touched !== (value.mask[i] === '1')) return null;
    kept.push(mapped);
  }
  const part = buildBlocks(state, { selection, resolve: resolver(state, value.resolved) }, region);
  const decorations = value.decorations.map(tr.changes).update({
    filter: (from, to) => !inRegion(from, to),
    filterFrom: region.from,
    filterTo: region.to,
    add: rangesOf(part.decorations),
    sort: true,
  });
  const touchables = [...kept, ...part.touchables].sort((a, b) => a.from - b.from);
  return {
    decorations,
    touchables,
    mask: touchMask(state, selection, touchables),
    resolved: value.resolved,
  };
}

/** Every decoration of a set, as ranges. */
function rangesOf(set: DecorationSet): Range<Decoration>[] {
  const out: Range<Decoration>[] = [];
  for (let cursor = set.iter(); cursor.value !== null; cursor.next()) {
    out.push(cursor.value.range(cursor.from, cursor.to));
  }
  return out;
}

/** Looks paths up through the host, remembering each answer in `resolved`. */
function resolver(
  state: EditorState,
  resolved: Map<string, ImageTarget>,
): (path: string) => ImageTarget {
  const host = state.facet(imageHost);
  return (path) => {
    let target = resolved.get(path);
    if (target === undefined) {
      target = host.resolve(path);
      resolved.set(path, target);
    }
    return target;
  };
}

/** Builds the field's value from a state. */
function build(state: EditorState, resolved = new Map<string, ImageTarget>()): BlockState {
  const selection = revealingSelection(state);
  const result = buildBlocks(state, { selection, resolve: resolver(state, resolved) });
  return { ...result, mask: touchMask(state, selection, result.touchables), resolved };
}

/** The block decorations, as a state field. */
const blockField = StateField.define<BlockState>({
  create: (state) => build(state),
  update(value, tr) {
    if (tr.isUserEvent('input.type.compose')) {
      // PLAN 4.2, "Accented input": decorations never change while a composition is open.
      const touchables = value.touchables.map((t) => ({
        from: tr.changes.mapPos(t.from),
        to: tr.changes.mapPos(t.to, 1),
      }));
      return { ...value, decorations: value.decorations.map(tr.changes), touchables };
    }
    if (
      tr.effects.some((e) => e.is(refreshBlocks) || e.is(katexReady)) ||
      tr.startState.facet(imageHost) !== tr.state.facet(imageHost)
    ) {
      return build(tr.state);
    }
    if (tr.docChanged) return updateAfterEdit(value, tr) ?? build(tr.state, value.resolved);
    if (syntaxTree(tr.startState) !== syntaxTree(tr.state)) {
      // The background parse went further (or the language changed): rebuild everything.
      return build(tr.state, value.resolved);
    }
    if (tr.selection !== undefined || freezeChanged(tr.effects)) {
      const mask = touchMask(tr.state, revealingSelection(tr.state), value.touchables);
      if (mask !== value.mask) return build(tr.state, value.resolved);
    }
    return value;
  },
  provide: (field) => EditorView.decorations.from(field, (value) => value.decorations),
});

/** A cell of a rendered table found from the page: its table, its place, and its text's start. */
export interface RenderedCell {
  /** The start of the table's `Table` node. */
  readonly tablePos: number;
  /** The row, the header being 0, and the column. */
  readonly row: number;
  readonly col: number;
  /** Where the cell's text starts in the document. */
  readonly from: number;
}

/**
 * The cell of a rendered table that holds an element of the page (a click's or a right-click's
 * target), read from the table the widget draws.
 *
 * @param view - The editor.
 * @param target - The element.
 * @returns The cell, or null when the element is not in a rendered table's cell.
 */
export function renderedCellAt(view: EditorView, target: EventTarget | null): RenderedCell | null {
  if (!(target instanceof Element)) return null;
  const cell = target.closest('td, th');
  const wrap = cell?.closest('.cm-lp-table-wrap');
  if (cell === null || cell === undefined || wrap === null || wrap === undefined) return null;
  const row = cell.parentElement;
  if (!(row instanceof HTMLTableRowElement)) return null;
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
  if (table === null) return null;
  const node: SyntaxNode = table;
  const model = tableModel(view.state, node);
  const found = (inHead ? model.header : model.rows[bodyRow])?.[column];
  if (found === undefined) return null;
  return { tablePos: node.from, row: bodyRow + 1, col: column, from: found.from };
}

/** A click on a rendered table's cell: put the cursor at the start of that cell's text. */
const tableClicks = EditorView.domEventHandlers({
  mousedown(event, view) {
    if (event.button !== 0) return false;
    const cell = renderedCellAt(view, event.target);
    if (cell === null) return false;
    view.dispatch({ selection: EditorSelection.cursor(cell.from), scrollIntoView: false });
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
