/**
 * Link opening (PLAN 4.6): Ctrl+click on an `http`, `https` or `mailto` link opens it in a new
 * browser tab, with `noopener` and `noreferrer`; from the installed app it opens in Brave. No other
 * link is followed: a link to another note or to a local file is styled as a link and a Ctrl+click
 * on it does nothing (not even CodeMirror's "add a cursor"). Elsewhere Ctrl+click keeps its
 * editor meaning.
 *
 * Links are read from the syntax tree, never from the drawn page: inline links `[text](url)`,
 * reference links `[text][ref]` and `[ref]` whose definition `[ref]: url` is in the note,
 * autolinks `<https://…>`, and GFM's bare URLs (bare e-mail addresses get `mailto:`; `www.`
 * addresses take the page's own scheme, `https` on the published channels, where GFM would say
 * `http`: no address is built from a scheme written in the code, so the origin check of PLAN 5.9
 * rule 4 keeps finding only the database). The same reading serves live preview's reference links
 * (`livePreview/buildInline.ts`) and drawn tables (`livePreview/widgets/table.ts`), whose link
 * runs carry the address they open.
 *
 * Talks to: `@codemirror/language` (the syntax tree), `@codemirror/view`, `@codemirror/state`.
 */

import { syntaxTree } from '@codemirror/language';
import { Prec, type EditorState, type Extension } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import type { SyntaxNode, Tree } from '@lezer/common';

/** The schemes a Ctrl+click may open (PLAN 4.6). */
const OPENABLE = new Set(['http:', 'https:', 'mailto:']);

/** Nodes whose URL child is part of their own syntax, not a bare URL. */
const URL_OWNERS = new Set(['Link', 'Image', 'Autolink', 'LinkReference']);

/** Nodes whose children can hold a link reference definition. */
const CONTAINERS = new Set(['Document', 'Blockquote', 'BulletList', 'OrderedList', 'ListItem']);

/** Link reference definitions of a tree, label to destination, cached per tree. */
const definitionCache = new WeakMap<Tree, Map<string, string>>();

/**
 * A link label as CommonMark compares it: case-folded, inner white space collapsed.
 *
 * @param label - The label without its brackets.
 * @returns The key to compare.
 */
export function normalizeLabel(label: string): string {
  return label.trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * The link reference definitions of a note (`[label]: url`), by normalised label. The first
 * definition of a label wins, as in CommonMark.
 *
 * @param state - The editor state.
 * @param tree - Its syntax tree.
 * @returns Each label's destination as written.
 */
export function linkDefinitions(state: EditorState, tree: Tree): Map<string, string> {
  const cached = definitionCache.get(tree);
  if (cached !== undefined) return cached;
  const found = new Map<string, string>();
  tree.iterate({
    enter(node) {
      if (node.name === 'LinkReference') {
        const label = node.node.getChild('LinkLabel');
        const url = node.node.getChild('URL');
        if (label !== null) {
          const key = normalizeLabel(state.sliceDoc(label.from + 1, label.to - 1));
          if (!found.has(key)) found.set(key, url === null ? '' : state.sliceDoc(url.from, url.to));
        }
        return false;
      }
      return CONTAINERS.has(node.name);
    },
  });
  definitionCache.set(tree, found);
  return found;
}

/**
 * Where a link node points, as written in the note.
 *
 * @param state - The editor state.
 * @param tree - Its syntax tree, for reference definitions.
 * @param node - A `Link`, `Autolink` or bare `URL` node.
 * @returns The destination; null for a reference link whose label is not defined, which is not a
 *   link at all (PLAN 2: `[[wikilinks]]` stay text).
 */
export function linkDestination(state: EditorState, tree: Tree, node: SyntaxNode): string | null {
  if (node.name === 'URL') return state.sliceDoc(node.from, node.to);
  const url = node.getChild('URL');
  if (url !== null) return state.sliceDoc(url.from, url.to);
  if (node.name !== 'Link') return null;
  const [open, close] = node.getChildren('LinkMark');
  if (open === undefined || close === undefined) return null;
  const label = node.getChild('LinkLabel');
  // `[text][ref]` names its label; `[text][]` and `[text]` use the text as the label.
  const name =
    (label === null ? '' : state.sliceDoc(label.from + 1, label.to - 1)) ||
    state.sliceDoc(open.to, close.from);
  return linkDefinitions(state, tree).get(normalizeLabel(name)) ?? null;
}

/**
 * The link around a position, if any.
 *
 * @param state - The editor state.
 * @param pos - A document position.
 * @param side - Which side of `pos` the pointer was on: -1 before it, 1 after it.
 * @returns The link's destination as written, or null when there is no link there.
 */
export function linkAt(state: EditorState, pos: number, side: -1 | 1): string | null {
  const tree = syntaxTree(state);
  for (let node: SyntaxNode | null = tree.resolveInner(pos, side); node; node = node.parent) {
    if (node.name === 'Image') return null;
    if (node.name === 'Link' || node.name === 'Autolink') {
      return linkDestination(state, tree, node);
    }
    if (node.name === 'URL' && !URL_OWNERS.has(node.parent?.name ?? '')) {
      return linkDestination(state, tree, node);
    }
  }
  return null;
}

/** The page's address, for `www.` links; none outside a browser. */
function pageAddress(): string | undefined {
  return typeof location === 'undefined' ? undefined : location.href;
}

/**
 * The address a destination opens in the browser, if it may be opened (PLAN 4.6).
 *
 * @param destination - As written: `https://…`, `<https://…>`, `www.example.org`, an e-mail
 *   address, `mailto:…`, or a path to a note or a file.
 * @param page - The page's address, whose scheme a `www.` link takes; the current page by default.
 * @returns The absolute address for `http`, `https` and `mailto`; null for anything else.
 */
export function externalHref(destination: string, page = pageAddress()): string | null {
  let text = destination.trim();
  if (text.startsWith('<') && text.endsWith('>')) text = text.slice(1, -1).trim();
  if (/^[^\s@/:<>]+@[^\s@/:<>]+\.[^\s@/:<>]+$/.test(text)) text = `mailto:${text}`;
  try {
    // A `www.` address is read as scheme-relative (`//www…`), so it takes the page's scheme.
    const url = /^www\./i.test(text) ? new URL(`//${text}`, page ?? 'invalid:') : new URL(text);
    return OPENABLE.has(url.protocol) ? url.href : null;
  } catch {
    // Not an absolute address: a path to another note or to a file, which is never followed.
    return null;
  }
}

/**
 * Opens an address in a new browser tab, cut off from this page (PLAN 4.6, 5.10: the page itself
 * never navigates away).
 *
 * @param href - An address from `externalHref`.
 * @returns Nothing.
 */
export function openExternal(href: string): void {
  window.open(href, '_blank', 'noopener,noreferrer');
}

/** Only a plain Ctrl+click with the main button opens links. */
function isLinkClick(event: MouseEvent): boolean {
  return event.button === 0 && event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey;
}

/**
 * Ctrl+click on links in the editor and in drawn tables. Runs before every other mouse-down
 * handler, so a Ctrl+click on a link neither moves the cursor nor freezes the decorations.
 *
 * @param open - Opens an address; `openExternal` in the app, a recorder in tests.
 * @returns The extension.
 */
export function linkOpening(open: (href: string) => void = openExternal): Extension {
  return Prec.highest(
    EditorView.domEventHandlers({
      mousedown(event, view) {
        if (!isLinkClick(event)) return false;
        // A link drawn inside a table carries its address (`widgets/table.ts`).
        const target = event.target instanceof Element ? event.target : null;
        const cellLink = target?.closest<HTMLElement>('.cm-lp-table-wrap [data-link]');
        if (cellLink !== null && cellLink !== undefined) {
          const href = cellLink.dataset.href;
          if (href !== undefined && href !== '') open(href);
          return true;
        }
        const at = view.posAndSideAtCoords({ x: event.clientX, y: event.clientY });
        if (at === null) return false;
        const destination = linkAt(view.state, at.pos, at.assoc);
        if (destination === null) return false;
        const href = externalHref(destination);
        if (href !== null) open(href);
        return true;
      },
    }),
  );
}
