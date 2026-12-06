/**
 * The text transforms of the right-click menu (PLAN 4.18) that no key had before:
 * Format ▸ Strikethrough, Inline code, Inline math and Clear formatting; Paragraph ▸ (lists,
 * headings 1 to 3, body text, quote) with the type of the cursor's line for the menu's tick; and
 * Insert ▸ Footnote, Table, Horizontal rule, Code block and Math block. Bold and italic are
 * `toggleEmphasis` (`editor/typing.ts`, Ctrl+B and Ctrl+I), Link is `insertLink` (Ctrl+K),
 * Highlight is `highlightChanges` (`editor/color.ts`) and Callout is `insertCallout`.
 *
 * Pure: each function reads the editor state and its syntax tree and returns a transaction spec,
 * or null when there is nothing to do; the menu's commands dispatch it, one undo step each.
 *
 * Talks to: `@codemirror/state`, `@codemirror/language` (the syntax tree), `@lezer/common`,
 * `editor/color.ts` (the part of a line that holds inline text), `strings.ts`.
 */

import { syntaxTree } from '@codemirror/language';
import {
  ChangeSet,
  EditorSelection,
  type ChangeSpec,
  type EditorState,
  type SelectionRange,
  type TransactionSpec,
} from '@codemirror/state';
import type { SyntaxNode, Tree } from '@lezer/common';
import { linePart, type Part } from './color.ts';
import { tableText } from '../strings.ts';

/** The inline formats Format ▸ toggles here. */
export type InlineFormat = 'strikethrough' | 'code' | 'math';

/** Each inline format: its node, the node of its two markers, and the marker it writes. */
const INLINE: Readonly<Record<InlineFormat, { node: string; mark: string; marker: string }>> = {
  strikethrough: { node: 'Strikethrough', mark: 'StrikethroughMark', marker: '~~' },
  code: { node: 'InlineCode', mark: 'CodeMark', marker: '`' },
  math: { node: 'InlineMath', mark: 'InlineMathMark', marker: '$' },
};

/** The innermost node of a name that holds `from..to`, or null. */
function enclosing(tree: Tree, from: number, to: number, name: string): SyntaxNode | null {
  for (let node: SyntaxNode | null = tree.resolveInner(from, 1); node; node = node.parent) {
    if (node.name === name && node.from <= from && node.to >= to) return node;
  }
  for (let node: SyntaxNode | null = tree.resolveInner(from, -1); node; node = node.parent) {
    if (node.name === name && node.from <= from && node.to >= to) return node;
  }
  return null;
}

/** The ranges of a node's marker children. */
function markRanges(node: SyntaxNode, mark: string): Part[] {
  return node.getChildren(mark).map((m) => ({ from: m.from, to: m.to }));
}

/** A part shrunk past the white space at its ends. */
function trimPart(state: EditorState, part: Part): Part {
  const text = state.sliceDoc(part.from, part.to);
  return {
    from: part.from + (text.length - text.trimStart().length),
    to: part.to - (text.length - text.trimEnd().length),
  };
}

/** The selection range mapped through a range's own changes, kept on the text inside markers. */
function mapRange(range: SelectionRange, changes: ChangeSet): SelectionRange {
  if (range.empty) return EditorSelection.cursor(changes.mapPos(range.head, 1));
  const forward = range.head >= range.anchor;
  const from = changes.mapPos(range.from, 1);
  const to = changes.mapPos(range.to, -1);
  return forward ? EditorSelection.range(from, to) : EditorSelection.range(to, from);
}

/**
 * Format ▸ Strikethrough, Inline code and Inline math (PLAN 4.18): toggles the marker around every
 * selection range. A range inside such an element, or holding exactly one, removes its markers;
 * otherwise each line's part of the range, trimmed of white space, is wrapped. An empty range
 * inside such an element unwraps it, and elsewhere gets the two markers with the cursor between.
 *
 * @param state - The editor state.
 * @param format - Which format.
 * @returns The transaction spec.
 */
export function toggleInline(state: EditorState, format: InlineFormat): TransactionSpec {
  const { node, mark, marker } = INLINE[format];
  const tree = syntaxTree(state);
  const spec = state.changeByRange((range) => {
    const specs: ChangeSpec[] = [];
    if (range.empty) {
      const element = enclosing(tree, range.head, range.head, node);
      if (element === null) {
        const insert = marker + marker;
        return {
          changes: { from: range.head, insert },
          range: EditorSelection.cursor(range.head + marker.length),
        };
      }
      specs.push(...markRanges(element, mark));
    } else {
      const parts: Part[] = [];
      for (
        let n = state.doc.lineAt(range.from).number;
        n <= state.doc.lineAt(range.to).number;
        n += 1
      ) {
        const part = linePart(state, tree, state.doc.line(n), range.from, range.to);
        if (part !== null) parts.push(trimPart(state, part));
      }
      // A part inside an element, or one that is the element with its markers.
      const elements = parts.map((p) => enclosing(tree, p.from, p.to, node));
      if (parts.length > 0 && elements.every((e) => e !== null)) {
        const seen = new Set<number>();
        for (const element of elements) {
          if (element === null || seen.has(element.from)) continue;
          seen.add(element.from);
          specs.push(...markRanges(element, mark));
        }
      } else {
        for (const part of parts) {
          specs.push({ from: part.from, insert: marker }, { from: part.to, insert: marker });
        }
      }
    }
    const changes = ChangeSet.of(specs, state.doc.length);
    return { changes, range: mapRange(range, changes) };
  });
  return { ...spec, scrollIntoView: true, userEvent: 'input.format' };
}

/** The formatting Clear formatting removes, by node and its markers (PLAN 4.18). */
const CLEARED: Readonly<Record<string, string>> = {
  Emphasis: 'EmphasisMark',
  StrongEmphasis: 'EmphasisMark',
  Strikethrough: 'StrikethroughMark',
  Highlight: 'HighlightMark',
  InlineCode: 'CodeMark',
  InlineMath: 'InlineMathMark',
  ColorSpan: 'ColorTag',
  MarkSpan: 'MarkTag',
};

/**
 * Format ▸ Clear formatting (PLAN 4.18): removes `**`, `*`, `_`, `~~`, `==`, backticks, `$`, colour
 * spans and coloured highlights from the selection. An element the selection only touches loses
 * both its markers, so none is left unpaired.
 *
 * @param state - The editor state.
 * @returns The transaction spec, or null when the selection holds no formatting.
 */
export function clearFormatting(state: EditorState): TransactionSpec | null {
  const tree = syntaxTree(state);
  const marks = new Map<number, number>();
  for (const range of state.selection.ranges) {
    if (range.empty) continue;
    tree.iterate({
      from: range.from,
      to: range.to,
      enter: (ref) => {
        const mark = CLEARED[ref.name];
        if (mark === undefined || ref.to <= range.from || ref.from >= range.to) return undefined;
        for (const m of markRanges(ref.node, mark)) marks.set(m.from, m.to);
        return undefined;
      },
    });
  }
  if (marks.size === 0) return null;
  const changes = [...marks].map(([from, to]) => ({ from, to }));
  return { changes, scrollIntoView: true, userEvent: 'delete.format' };
}

/** What a line is, for Paragraph ▸ and its tick (PLAN 4.18). */
export type LineType =
  'bullet' | 'numbered' | 'task' | 'heading1' | 'heading2' | 'heading3' | 'body' | 'quote';

/**
 * A line's shape: container quotes, indentation, a list marker with an optional task box, heading
 * hashes, then its text.
 */
const LINE_SHAPE =
  /^((?:[ \t]*>[ \t]?)*)([ \t]*)((?:[-*+]|\d{1,9}[.)])(?:[ \t]+|$)(?:\[[ xX]\](?:[ \t]+|$))?)?(#{1,6}(?:[ \t]+|$))?/;

/** A line split by `LINE_SHAPE`. */
interface LineParts {
  readonly quotes: string;
  readonly indent: string;
  readonly list: string;
  readonly heading: string;
  /** Offset of the text after all of them. */
  readonly textStart: number;
}

/** Splits a line's text into its parts. */
function lineParts(text: string): LineParts {
  const m = LINE_SHAPE.exec(text);
  const quotes = m?.[1] ?? '';
  const indent = m?.[2] ?? '';
  const list = m?.[3] ?? '';
  const heading = m?.[4] ?? '';
  return {
    quotes,
    indent,
    list,
    heading,
    textStart: quotes.length + indent.length + list.length + heading.length,
  };
}

/** The type of a list marker, or null. */
function listType(list: string): 'bullet' | 'numbered' | 'task' | null {
  if (list === '') return null;
  if (/\[[ xX]\]/.test(list)) return 'task';
  return /^\d/.test(list) ? 'numbered' : 'bullet';
}

/** Block nodes whose lines Paragraph ▸ leaves alone. */
const NOT_PARAGRAPH = new Set([
  'FencedCode',
  'CodeBlock',
  'BlockMath',
  'FrontMatter',
  'HTMLBlock',
  'CommentBlock',
  'HorizontalRule',
  'Table',
  'LinkReference',
]);

/** Whether a line lies in a block that Paragraph ▸ leaves alone. */
function inNonParagraph(tree: Tree, line: { from: number; to: number }): boolean {
  const text = (n: SyntaxNode | null): boolean => {
    for (let node = n; node !== null; node = node.parent) {
      if (NOT_PARAGRAPH.has(node.name)) return true;
    }
    return false;
  };
  return text(tree.resolveInner(line.from, 1)) || text(tree.resolveInner(line.to, -1));
}

/**
 * The type of the line that holds a position, for the tick of Paragraph ▸ (PLAN 4.18): its innermost
 * structure, so `> - item` is a bullet and `> text` a quote.
 *
 * @param state - The editor state.
 * @param pos - A position on the line.
 * @returns The type, or null for a line no item of the menu describes (a heading of level 4 to 6,
 *   a line of code, math, a table or a rule).
 */
export function lineTypeAt(state: EditorState, pos: number): LineType | null {
  const line = state.doc.lineAt(pos);
  if (inNonParagraph(syntaxTree(state), line)) return null;
  const parts = lineParts(line.text);
  const list = listType(parts.list);
  if (list !== null) return list;
  const level = parts.heading.trimEnd().length;
  if (level >= 1) return level <= 3 ? (`heading${String(level)}` as LineType) : null;
  return parts.quotes.includes('>') ? 'quote' : 'body';
}

/** The whole lines a selection touches; a range that ends at a line's start leaves it out. */
function selectedLineNumbers(state: EditorState): number[] {
  const numbers = new Set<number>();
  for (const range of state.selection.ranges) {
    const first = state.doc.lineAt(range.from).number;
    let last = state.doc.lineAt(range.to).number;
    if (!range.empty && last > first && state.doc.line(last).from === range.to) last -= 1;
    for (let n = first; n <= last; n += 1) numbers.add(n);
  }
  return [...numbers].sort((a, b) => a - b);
}

/**
 * Whether Paragraph ▸ can act on the selection: at least one selected line lies outside code,
 * math, tables and front matter.
 *
 * @param state - The editor state.
 * @returns True when its items are enabled.
 */
export function paragraphApplies(state: EditorState): boolean {
  const tree = syntaxTree(state);
  return selectedLineNumbers(state).some((n) => !inNonParagraph(tree, state.doc.line(n)));
}

/** The number a numbered item at `lineNumber` continues from: the item above's, or 0. */
function numberAbove(state: EditorState, lineNumber: number, prefix: string): number {
  if (lineNumber <= 1) return 0;
  const above = state.doc.line(lineNumber - 1).text;
  const parts = lineParts(above);
  if (parts.quotes + parts.indent !== prefix || listType(parts.list) !== 'numbered') return 0;
  return Number.parseInt(parts.list, 10);
}

/**
 * Paragraph ▸ (PLAN 4.18): turns the selected lines into body text, a heading, a list of a kind or a
 * quote, keeping their indentation. Lines in code, math, tables and front matter are left alone,
 * and so are blank lines, except that a quote takes them in (`>`). When every line already is of
 * that type, the type is taken off instead (a quote loses one level), as a toggle.
 *
 * @param state - The editor state.
 * @param type - The type to set.
 * @returns The transaction spec, or null when no line can change.
 */
export function setLineType(state: EditorState, type: LineType): TransactionSpec | null {
  const tree = syntaxTree(state);
  const lines = selectedLineNumbers(state)
    .map((n) => state.doc.line(n))
    .filter((line) => !inNonParagraph(tree, line));
  const filled = lines.filter((line) => line.text.trim() !== '');
  if (filled.length === 0 && type !== 'quote') return null;
  const changes: ChangeSpec[] = [];
  if (type === 'quote') {
    const quoted = filled.length > 0 && filled.every((l) => /^[ \t]*>/.test(l.text));
    for (const line of lines) {
      if (quoted) {
        const m = /^[ \t]*>[ \t]?/.exec(line.text);
        if (m !== null) changes.push({ from: line.from, to: line.from + m[0].length });
      } else {
        changes.push({ from: line.from, insert: line.text.trim() === '' ? '>' : '> ' });
      }
    }
    return { changes, scrollIntoView: true, userEvent: 'input.format' };
  }
  const toggleOff = type !== 'body' && filled.every((l) => lineTypeAt(state, l.from) === type);
  const target: LineType = toggleOff ? 'body' : type;
  let number = 0;
  let numberPrefix: string | null = null;
  for (const line of filled) {
    const parts = lineParts(line.text);
    const containers = parts.quotes + parts.indent;
    const current = lineTypeAt(state, line.from);
    let quotes = parts.quotes;
    let marker = '';
    switch (target) {
      case 'body':
        // Body takes off the innermost type: a pure quote line leaves the quote.
        if (current === 'quote') quotes = '';
        break;
      case 'heading1':
      case 'heading2':
      case 'heading3':
        marker = `${'#'.repeat(Number(target.slice(-1)))} `;
        break;
      case 'bullet':
      case 'task': {
        const bullet = /^[-*+]/.exec(parts.list)?.[0] ?? '-';
        marker = target === 'task' ? `${bullet} ${taskBox(parts.list)} ` : `${bullet} `;
        break;
      }
      case 'numbered':
        if (numberPrefix !== containers) {
          numberPrefix = containers;
          number = numberAbove(state, line.number, containers);
        }
        number += 1;
        marker = `${String(number)}. `;
        break;
      default:
        break;
    }
    const from = line.from;
    const to = line.from + parts.textStart;
    const insert = quotes + parts.indent + marker;
    if (state.sliceDoc(from, to) !== insert) changes.push({ from, to, insert });
  }
  if (changes.length === 0) return null;
  return { changes, scrollIntoView: true, userEvent: 'input.format' };
}

/** A task's box from its list marker, or an empty one. */
function taskBox(list: string): string {
  return /\[[ xX]\]/.exec(list)?.[0] ?? '[ ]';
}

/**
 * Where a block goes (PLAN 4.19, "Insert table", and the other blocks of Insert ▸): in place of the
 * cursor's line when it is blank, or on new lines after it; with a blank line before it when the
 * line above holds text, and one after it when the line below does, so the block stands apart
 * and a paragraph cannot run into it (a `---` under text would make a heading).
 *
 * @returns The change's range, the text to put before and after the block, and the block's start.
 */
function blockPlace(state: EditorState): {
  from: number;
  to: number;
  before: string;
  after: string;
} {
  const doc = state.doc;
  const line = doc.lineAt(state.selection.main.to);
  const blank = (n: number): boolean => n < 1 || n > doc.lines || doc.line(n).text.trim() === '';
  if (line.text.trim() === '') {
    return {
      from: line.from,
      to: line.to,
      before: blank(line.number - 1) ? '' : '\n',
      after: blank(line.number + 1) ? '' : '\n',
    };
  }
  return {
    from: line.to,
    to: line.to,
    before: '\n\n',
    after: blank(line.number + 1) ? '' : '\n',
  };
}

/**
 * Inserts a block of lines at `blockPlace`.
 *
 * @param state - The editor state.
 * @param block - The block's text.
 * @param select - The selection inside the block, as offsets from its start.
 * @param select.anchor - Where it starts.
 * @param select.head - Where it ends.
 * @param userEvent - The transaction's user event.
 * @returns The transaction spec.
 */
function insertBlock(
  state: EditorState,
  block: string,
  select: { anchor: number; head: number },
  userEvent: string,
): TransactionSpec {
  const place = blockPlace(state);
  const start = place.from + place.before.length;
  return {
    changes: { from: place.from, to: place.to, insert: place.before + block + place.after },
    selection: EditorSelection.single(start + select.anchor, start + select.head),
    scrollIntoView: true,
    userEvent,
  };
}

/**
 * Insert ▸ Table (PLAN 4.19): a header row of three columns and one empty row, with the first header
 * cell selected for typing over.
 *
 * @param state - The editor state.
 * @returns The transaction spec.
 */
export function insertTable(state: EditorState): TransactionSpec {
  const names = [1, 2, 3].map(tableText.column);
  const block = [
    `| ${names.join(' | ')} |`,
    `| ${names.map(() => '---').join(' | ')} |`,
    `| ${names.map(() => '').join(' | ')} |`,
  ].join('\n');
  const first = names[0] ?? '';
  return insertBlock(state, block, { anchor: 2, head: 2 + first.length }, 'input.table');
}

/**
 * Insert ▸ Horizontal rule (PLAN 4.18): `---` on its own line, the cursor on the line after it.
 *
 * @param state - The editor state.
 * @returns The transaction spec.
 */
export function insertRule(state: EditorState): TransactionSpec {
  const place = blockPlace(state);
  // A line to go on typing after the rule, and a blank one before any text that follows.
  const after = place.after === '' ? '\n' : '\n\n';
  const start = place.from + place.before.length;
  return {
    changes: { from: place.from, to: place.to, insert: `${place.before}---${after}` },
    selection: EditorSelection.cursor(start + 4),
    scrollIntoView: true,
    userEvent: 'input.rule',
  };
}

/**
 * Insert ▸ Code block or Math block (PLAN 4.18): the fences around the selected lines, the cursor after
 * the opening fence (for a code block's language); or an empty block with the cursor inside. The
 * fences take the first line's quote markers and indentation, so a block made in a quote or a list
 * stays there.
 *
 * @param state - The editor state.
 * @param fence - "```" or "$$".
 * @returns The transaction spec.
 */
export function insertFenced(state: EditorState, fence: '```' | '$$'): TransactionSpec {
  const main = state.selection.main;
  const userEvent = fence === '$$' ? 'input.math' : 'input.code';
  if (main.empty) {
    const inside = fence.length + 1;
    return insertBlock(state, `${fence}\n\n${fence}`, { anchor: inside, head: inside }, userEvent);
  }
  const first = state.doc.lineAt(main.from);
  let last = state.doc.lineAt(main.to);
  if (last.number > first.number && last.from === main.to) last = state.doc.line(last.number - 1);
  const prefix = /^(?:[ \t]*>[ \t]?)*[ \t]*/.exec(first.text)?.[0] ?? '';
  return {
    changes: [
      { from: first.from, insert: `${prefix}${fence}\n` },
      { from: last.to, insert: `\n${prefix}${fence}` },
    ],
    selection: EditorSelection.cursor(first.from + prefix.length + fence.length),
    scrollIntoView: true,
    userEvent,
  };
}

/** A footnote label that is a number, anywhere in the note. */
const NUMBERED_FOOTNOTE = /\[\^(\d{1,9})\]/g;

/**
 * Insert ▸ Footnote (PLAN 4.18): `[^n]` at the cursor (after a selection) and `[^n]: ` on a line of its
 * own at the end of the note, with the next free number; the cursor goes to the definition, to
 * write the note.
 *
 * @param state - The editor state.
 * @returns The transaction spec.
 */
export function insertFootnote(state: EditorState): TransactionSpec {
  const doc = state.doc;
  let highest = 0;
  for (const match of doc.toString().matchAll(NUMBERED_FOOTNOTE)) {
    highest = Math.max(highest, Number(match[1]));
  }
  const label = `[^${String(highest + 1)}]`;
  const at = state.selection.main.to;
  const lastLine = doc.line(doc.lines);
  const isDefinition = (text: string): boolean => /^\[\^[^\]]+\]:/.test(text);
  let gap: string;
  if (doc.length === 0) gap = '';
  else if (lastLine.text.trim() !== '') gap = isDefinition(lastLine.text) ? '\n' : '\n\n';
  else {
    const above = doc.lines > 1 ? doc.line(doc.lines - 1).text : '';
    gap = above.trim() === '' || isDefinition(above) ? '' : '\n';
  }
  const definition = `${gap}${label}: `;
  return {
    changes: [
      { from: at, insert: label },
      { from: doc.length, insert: definition },
    ],
    selection: EditorSelection.cursor(doc.length + label.length + definition.length),
    scrollIntoView: true,
    userEvent: 'input.footnote',
  };
}
