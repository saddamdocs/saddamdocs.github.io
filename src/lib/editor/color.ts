/**
 * The text colour tool (PLAN 4.14): the changes that colour the selected text, change its colour,
 * or remove it. Pure: it reads the editor state and its syntax tree and returns changes; the
 * palette (`ui/ColorPalette.svelte`) and the session dispatch them.
 *
 * The rules:
 * - The stored form is exactly `<span style="color:#rrggbb">text</span>`, lower case.
 * - A selection is coloured line by line: an inline span cannot cross a block boundary. On each
 *   line the part after its block markers (`>`, a list marker, a task box, `#`) is wrapped. Lines
 *   that cannot hold coloured text are left alone: code blocks, block math, front matter, HTML
 *   blocks, horizontal rules, link definitions, setext underlines, and the cell borders of a table
 *   (text inside one cell is coloured).
 * - Never nested: a part that touches a colour span grows to cover the whole span, every colour
 *   span inside it is unwrapped, and the whole part is wrapped once in the new colour. So a
 *   selection inside coloured text changes that text's colour, and "Remove colour" unwraps it.
 * - Never cut through syntax: a part that would cut through inline code, a formula, a link's
 *   address, an image, raw HTML or an escape grows to cover it whole, and a part that cuts across
 *   bold, italic, struck, highlighted or linked text without lying inside its text grows to cover
 *   that element whole too.
 *
 * The selection is not set: CodeMirror maps it through the changes, and a non-empty range shrinks
 * inward, so it ends on the coloured text without the tags.
 *
 * Talks to: `@codemirror/state`, `@codemirror/language` (the syntax tree), `@lezer/common`.
 */

import { syntaxTree } from '@codemirror/language';
import type { ChangeSpec, EditorState } from '@codemirror/state';
import type { SyntaxNode, Tree } from '@lezer/common';

/** A range of the document. */
interface Part {
  from: number;
  to: number;
}

/** Block nodes whose lines hold no inline text that may be coloured. */
const NO_INLINE = new Set([
  'FencedCode',
  'CodeBlock',
  'BlockMath',
  'FrontMatter',
  'HTMLBlock',
  'CommentBlock',
  'ProcessingInstructionBlock',
  'HorizontalRule',
  'LinkReference',
]);

/** Inline nodes a part never cuts through: it grows to cover them whole. */
const ATOMIC = new Set([
  'InlineCode',
  'InlineMath',
  'Autolink',
  'URL',
  'HTMLTag',
  'Comment',
  'Escape',
  'Entity',
  'Image',
  'FootnoteReference',
  'ColorSpan',
]);

/**
 * Inline elements with text inside, by the marker node around that text: a part may lie inside
 * the text; one that cuts across the element grows to cover it.
 */
const WRAPPERS: Readonly<Record<string, string>> = {
  Emphasis: 'EmphasisMark',
  StrongEmphasis: 'EmphasisMark',
  Strikethrough: 'StrikethroughMark',
  Highlight: 'HighlightMark',
  Link: 'LinkMark',
};

/**
 * Block markers at the start of a line: quote markers, a list marker with an optional task box,
 * and heading hashes, in any nesting. Coloured text starts after them.
 */
const LINE_PREFIX =
  /^(?:[ \t]*>[ \t]?)*[ \t]*(?:(?:[-+*]|\d{1,9}[.)])(?:[ \t]+|$)(?:\[[ xX]\](?:[ \t]+|$))?)?(?:[ \t]*>[ \t]?)*(?:#{1,6}(?:[ \t]+|$))?/;

/**
 * The opening tag of a colour span.
 *
 * @param color - A colour as `#rrggbb`, in any case.
 * @returns The tag, with the colour in lower case.
 */
export function openTag(color: string): string {
  return `<span style="color:${color.toLowerCase()}">`;
}

/** The closing tag of a colour span. */
export const CLOSE_TAG = '</span>';

/**
 * Reads a colour typed by the user: six hex digits, with or without `#` (PLAN 4.14).
 *
 * @param input - What was typed.
 * @returns The colour as `#rrggbb` in lower case, or null when it is not one.
 */
export function parseHexColor(input: string): string | null {
  const match = /^\s*#?([0-9a-fA-F]{6})\s*$/.exec(input);
  return match === null ? null : `#${(match[1] ?? '').toLowerCase()}`;
}

/** Whether a node or one of its ancestors is a block whose lines hold no colourable text. */
function inNoInlineBlock(node: SyntaxNode | null): boolean {
  for (let n = node; n !== null; n = n.parent) {
    if (NO_INLINE.has(n.name)) return true;
    // The `===` or `---` under a setext heading.
    if (n.name === 'HeaderMark' && n.parent?.name.startsWith('SetextHeading') === true) return true;
  }
  return false;
}

/** The innermost `Table` that holds a position, or null. */
function tableAt(tree: Tree, pos: number): SyntaxNode | null {
  for (let n: SyntaxNode | null = tree.resolveInner(pos, 1); n !== null; n = n.parent) {
    if (n.name === 'Table') return n;
  }
  return null;
}

/** The part of one line of a selection range that may be coloured, or null. */
function linePart(
  state: EditorState,
  tree: Tree,
  line: { from: number; to: number; text: string },
  from: number,
  to: number,
): Part | null {
  const prefix = LINE_PREFIX.exec(line.text)?.[0].length ?? 0;
  const part = { from: Math.max(from, line.from + prefix), to: Math.min(to, line.to) };
  if (part.to <= part.from) return null;
  if (state.sliceDoc(part.from, part.to).trim() === '') return null;
  if (inNoInlineBlock(tree.resolveInner(part.from, 1))) return null;
  // In a table, only text inside one cell: a part over a `|` would break the row.
  if (tableAt(tree, part.from) !== null && state.sliceDoc(part.from, part.to).includes('|')) {
    return null;
  }
  return part;
}

/** The text range of a wrapper element (between its first two markers), or null. */
function wrapperText(node: SyntaxNode, markName: string): Part | null {
  const marks = node.getChildren(markName);
  const open = marks[0];
  const close = marks[1];
  if (open === undefined || close === undefined) return null;
  return { from: open.to, to: close.from };
}

/**
 * Grows a part until it cuts through no inline element it should not (see the module comment).
 *
 * @returns The grown part.
 */
function grow(tree: Tree, start: Part): Part {
  const part = { ...start };
  for (let changed = true; changed;) {
    changed = false;
    tree.iterate({
      from: part.from,
      to: part.to,
      enter: (ref) => {
        const { from, to, name } = ref;
        // Only an element that a boundary cuts, or that holds the whole part.
        const cut = (from < part.from && to > part.from) || (from < part.to && to > part.to);
        if (!cut) return undefined;
        let cover = ATOMIC.has(name);
        const markName = WRAPPERS[name];
        if (!cover && markName !== undefined) {
          const text = wrapperText(ref.node, markName);
          cover = text === null || part.from < text.from || part.to > text.to;
        }
        if (!cover) return undefined;
        if (from < part.from || to > part.to) {
          part.from = Math.min(part.from, from);
          part.to = Math.max(part.to, to);
          changed = true;
        }
        return false;
      },
    });
  }
  return part;
}

/** The colour spans whose range lies within a part, as their tag ranges. */
function spanTags(tree: Tree, part: Part): Part[] {
  const tags: Part[] = [];
  tree.iterate({
    from: part.from,
    to: part.to,
    enter: (ref) => {
      if (ref.name !== 'ColorSpan') return undefined;
      if (ref.from >= part.from && ref.to <= part.to) {
        for (const tag of ref.node.getChildren('ColorTag'))
          tags.push({ from: tag.from, to: tag.to });
      }
      return false;
    },
  });
  return tags;
}

/**
 * The changes that colour the selection, change its colour, or remove it (PLAN 4.14).
 *
 * @param state - The editor state; its syntax tree must cover the selection (the editor parses
 *   the visible text, and a selection is visible, or nearly).
 * @param color - The colour as `#rrggbb`, or null to remove the colour.
 * @returns The changes, or null when there is nothing to change (an empty selection, only lines
 *   that cannot be coloured, or "Remove colour" on text that has none).
 */
export function colorChanges(state: EditorState, color: string | null): ChangeSpec[] | null {
  const tree = syntaxTree(state);
  const parts: Part[] = [];
  for (const range of state.selection.ranges) {
    if (range.empty) continue;
    const first = state.doc.lineAt(range.from).number;
    const last = state.doc.lineAt(range.to).number;
    for (let n = first; n <= last; n += 1) {
      const part = linePart(state, tree, state.doc.line(n), range.from, range.to);
      if (part !== null) parts.push(grow(tree, part));
    }
  }
  // Several cursors, or a span over a soft line break, can give parts that meet: join them, so no
  // two changes overlap and nothing is wrapped twice.
  parts.sort((a, b) => a.from - b.from);
  const merged: Part[] = [];
  for (const part of parts) {
    const previous = merged[merged.length - 1];
    if (previous !== undefined && part.from <= previous.to) {
      previous.to = Math.max(previous.to, part.to);
    } else {
      merged.push({ ...part });
    }
  }
  const changes: ChangeSpec[] = [];
  for (const part of merged) {
    const tags = spanTags(tree, part);
    if (color === null && tags.length === 0) continue;
    if (color !== null) changes.push({ from: part.from, insert: openTag(color) });
    for (const tag of tags) changes.push({ from: tag.from, to: tag.to });
    if (color !== null) changes.push({ from: part.to, insert: CLOSE_TAG });
  }
  return changes.length === 0 ? null : changes;
}
