/**
 * Front matter (PLAN 4.2): YAML between `---` lines at the very top of a note. Only the first line
 * of the note can open it. It closes at the next line that is `---` or `...`; without one it runs to
 * the end of the note, as an unclosed code fence does, so that YAML being typed is never read as
 * Markdown (a `---` under `title: x` would otherwise make a heading).
 *
 * Nodes: `FrontMatter` (children `FrontMatterMark` for the two delimiter lines and `FrontMatterText`
 * for the YAML).
 *
 * Talks to: `@lezer/markdown` (the extension API).
 */

import { tags } from '@lezer/highlight';
import type { BlockContext, Element, Line, MarkdownConfig } from '@lezer/markdown';

/** The opening line: three dashes, trailing spaces allowed. */
const OPEN = /^---[ \t]*$/;
/** A closing line: three dashes or three dots, trailing spaces allowed. */
const CLOSE = /^(---|\.\.\.)[ \t]*$/;

/** Parses front matter when the current line is the note's first line and opens it. */
function parseFrontMatter(cx: BlockContext, line: Line): boolean {
  if (cx.lineStart !== 0 || !OPEN.test(line.text)) return false;
  const children: Element[] = [cx.elt('FrontMatterMark', 0, 3)];
  const textFrom = line.text.length + 1;
  let to = line.text.length;
  let closed = false;
  while (cx.nextLine()) {
    if (CLOSE.test(line.text)) {
      if (cx.lineStart - 1 > textFrom)
        children.push(cx.elt('FrontMatterText', textFrom, cx.lineStart - 1));
      children.push(cx.elt('FrontMatterMark', cx.lineStart, cx.lineStart + 3));
      to = cx.lineStart + line.text.length;
      closed = true;
      cx.nextLine();
      break;
    }
    to = cx.lineStart + line.text.length;
  }
  if (!closed && to > textFrom) children.push(cx.elt('FrontMatterText', textFrom, to));
  cx.addElement(cx.elt('FrontMatter', 0, to, children));
  return true;
}

/** The front matter extension for the Markdown parser. */
export const FrontMatter: MarkdownConfig = {
  defineNodes: [
    { name: 'FrontMatter', block: true, style: tags.meta },
    { name: 'FrontMatterMark', style: tags.processingInstruction },
    { name: 'FrontMatterText', style: tags.monospace },
  ],
  parseBlock: [{ name: 'FrontMatter', parse: parseFrontMatter, before: 'HorizontalRule' }],
};
