/**
 * Callouts (PLAN-ADDENDUM-1 7.1, request C3), as Obsidian writes them:
 *
 * ```markdown
 * > [!NOTE] The title
 * > The body, with **formatting**, lists, code, math and tables.
 * ```
 *
 * A quote is a callout when its first line, after `>` and spaces, starts with `[!type]`: letters,
 * digits and hyphens, in any case, then an optional `+` or `-` (folding, which Tamanduá does not
 * do, so it is ignored). The rest of the line, trimmed, is the title. Without one, the title is the
 * type's name. Felipe's changes at the M10a gate (DECISIONS A1 item 5): three families, Note,
 * Warning and Quote, and no icons; every type that is not Warning's or Quote's is drawn as a Note.
 *
 * Pure: the header is read from a string (`parseCalloutHeader`), shared by the editor
 * (`detectCallout`, over the syntax tree) and the print renderer (`print/renderHtml.ts`, over
 * markdown-it's tokens), so the two cannot read a header differently (the parity list).
 *
 * Talks to: nothing at run time; `@lezer/common` and `@codemirror/state` for types only.
 */

import type { Text } from '@codemirror/state';
import type { SyntaxNode } from '@lezer/common';

/** The three families of callouts, each with its colours (`settings/themes.ts`). */
export type CalloutFamily = 'note' | 'warning' | 'quote';

/** The types drawn as Warning. */
const WARNING_TYPES = new Set(['warning', 'caution', 'attention', 'question', 'help', 'faq']);

/** The types drawn as Quote. */
const QUOTE_TYPES = new Set(['quote', 'cite', 'example']);

/**
 * Obsidian's own types. Their default title is the name with a capital ("Note", "Faq"); any other
 * type keeps its spelling, with the first letter capitalised.
 */
const KNOWN_TYPES = new Set([
  'note',
  'info',
  'todo',
  'abstract',
  'summary',
  'tldr',
  'tip',
  'hint',
  'important',
  'success',
  'check',
  'done',
  'danger',
  'error',
  'failure',
  'fail',
  'missing',
  'bug',
  ...WARNING_TYPES,
  ...QUOTE_TYPES,
]);

/** `[!type]` and an optional fold sign, at the start of the text. */
const HEADER = /^\[!([A-Za-z0-9-]+)\]([+-]?)/;

/** A callout's first line, read. Offsets count from the start of the text that was read. */
export interface CalloutHeader {
  /** The type as written (`NOTE`, `warning`, `my-type`). */
  readonly type: string;
  /** Its family. */
  readonly family: CalloutFamily;
  /** Where `[!type]` and its fold sign end. */
  readonly markerEnd: number;
  /** Where the trimmed title starts; equal to `titleEnd` when there is none. */
  readonly titleStart: number;
  /** Where the trimmed title ends. */
  readonly titleEnd: number;
  /** The title as written, trimmed; '' when there is none. */
  readonly title: string;
  /** The title to show: the written one, or the type's name. */
  readonly shownTitle: string;
}

/**
 * The family a type is drawn in.
 *
 * @param type - The type as written, any case.
 * @returns Warning or Quote for their types, Note for every other one.
 */
export function calloutFamily(type: string): CalloutFamily {
  const lower = type.toLowerCase();
  if (WARNING_TYPES.has(lower)) return 'warning';
  if (QUOTE_TYPES.has(lower)) return 'quote';
  return 'note';
}

/**
 * The title of a callout written without one.
 *
 * @param type - The type as written.
 * @returns Obsidian's types as a capitalised word ("Note"); others as written, first letter up.
 */
export function defaultCalloutTitle(type: string): string {
  const base = KNOWN_TYPES.has(type.toLowerCase()) ? type.toLowerCase() : type;
  return base.charAt(0).toUpperCase() + base.slice(1);
}

/**
 * Reads a callout's header from the text of a quote's first line, after `>` and its spaces.
 *
 * @param text - That text, up to the end of the line (a line break ends it too).
 * @returns The header, or null when the text does not start with `[!type]`.
 */
export function parseCalloutHeader(text: string): CalloutHeader | null {
  const line = text.split('\n', 1)[0] ?? '';
  const match = HEADER.exec(line);
  if (match === null) return null;
  const type = match[1] ?? '';
  const markerEnd = match[0].length;
  const rest = line.slice(markerEnd);
  const title = rest.trim();
  const titleStart = title === '' ? line.length : markerEnd + rest.indexOf(title);
  return {
    type,
    family: calloutFamily(type),
    markerEnd,
    titleStart,
    titleEnd: titleStart + title.length,
    title,
    shownTitle: title === '' ? defaultCalloutTitle(type) : title,
  };
}

/** A callout found in the document; positions are absolute. */
export interface Callout {
  /** The header. */
  readonly header: CalloutHeader;
  /** The quote's start (its first `>`). */
  readonly from: number;
  /** The quote's end. */
  readonly to: number;
  /** Where `[!type]` starts. */
  readonly markerFrom: number;
  /** Where `[!type]` and its fold sign end. */
  readonly markerTo: number;
  /** Where the title starts; `titleFrom === titleTo` when there is none. */
  readonly titleFrom: number;
  /** Where the title ends. */
  readonly titleTo: number;
}

/**
 * Whether a quote is a callout, and its parts (PLAN-ADDENDUM-1 7.1). The quote's first block
 * must be a paragraph that starts with `[!type]`: an escaped `\[!NOTE]`, or `[!NOTE]` indented
 * into a code block, stays what it is.
 *
 * @param node - A `Blockquote` node; any other node gives null.
 * @param doc - The document.
 * @returns The callout, or null.
 */
export function detectCallout(node: SyntaxNode, doc: Text): Callout | null {
  if (node.name !== 'Blockquote') return null;
  let first = node.firstChild;
  while (first !== null && first.name === 'QuoteMark') first = first.nextSibling;
  if (first?.name !== 'Paragraph') return null;
  const line = doc.lineAt(first.from);
  // The paragraph must start on the quote's first line, right after its marker and spaces.
  if (line.number !== doc.lineAt(node.from).number) return null;
  const header = parseCalloutHeader(doc.sliceString(first.from, line.to));
  if (header === null) return null;
  return {
    header,
    from: node.from,
    to: node.to,
    markerFrom: first.from,
    markerTo: first.from + header.markerEnd,
    titleFrom: first.from + header.titleStart,
    titleTo: first.from + header.titleEnd,
  };
}
