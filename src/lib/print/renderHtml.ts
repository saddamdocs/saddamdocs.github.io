/**
 * The print renderer (PLAN 4.11): a note's text to the HTML of the page that is printed to PDF.
 * markdown-it reads exactly what the editor reads (PLAN 4.2): GFM tables and strikethrough from its
 * core, bare addresses as links, and rules of our own, each a copy of the editor's parser
 * extension (`editor/livePreview/parser/`):
 *
 * - `==highlight==`: exactly two `=`, with the flanking rules of `~~` (`parser/highlight.ts`).
 * - Math (PLAN 4.10): `$…$` and `$$…$$` inline, a `$$` block, with the same delimiter rules
 *   (`parser/math.ts`), drawn by KaTeX with the editor's options (`math/katex.ts`).
 * - The colour span (PLAN 4.14): the same exact shape, validated the same way
 *   (`parser/colorSpan.ts`); the colour reaches the page only as a checked `#rrggbb`.
 * - The coloured highlight (PLAN-ADDENDUM-1 9.1): `<mark style="background:#rrggbb">`, by the same
 *   rules (`parser/markSpan.ts`), printed in its stored colour, as the PDF's paper is white.
 * - Footnotes: a reference `[^label]` anywhere, a definition paragraph `[^label]: text`
 *   (`parser/footnote.ts`), printed where they stand, as the editor shows them: `[1]`, raised for
 *   a reference, level with the text for a definition.
 * - Task items `- [ ]` and `- [x]` (GFM, as `@lezer/markdown` reads them).
 * - Front matter at the top, printed as a dim monospace block (`parser/frontMatter.ts`).
 * - Callouts (PLAN-ADDENDUM-1 7.1): a box with its title. Here the header is read by the editor's
 *   own function, `livePreview/callouts.ts`, which is pure; a copy would only be a second reading.
 *
 * No markdown-it plugin is used: each rule here is a line-for-line copy of the editor's algorithm,
 * which keeps the two in step more surely than checking a plugin's own rules (DECISIONS, M10).
 *
 * The parity list (`tests/fixtures/parity/`) holds the editor's parser and this renderer to one
 * reading of each case, so the PDF cannot drift from the screen.
 *
 * Safety (PLAN 4.14, 5.9): `html: false`, so any HTML in a note is printed as text; the only
 * markup that comes from the note is what these rules build. Images are not loaded here: each is a
 * placeholder naming its path, which `print.ts` fills from the vault.
 *
 * Talks to: `markdown-it`, `highlight.js` (code colours), `math/katex.ts`, `livePreview/callouts.ts`.
 * Loaded on demand with
 * `print.ts` (PLAN 8).
 */

import MarkdownIt from 'markdown-it';
import type {
  MarkdownIt as Markdown,
  StateBlock,
  StateCore,
  StateInline,
  Token,
} from 'markdown-it';
import hljs from 'highlight.js/lib/common';
import { parseCalloutHeader } from '../editor/livePreview/callouts.ts';
import { renderMath, type Katex } from '../math/katex.ts';

/** The `$` character. */
const DOLLAR = 0x24;
/** The backslash. */
const BACKSLASH = 0x5c;
/** The backtick. */
const BACKTICK = 0x60;
/** The `=` character. */
const EQUALS = 0x3d;
/** The `<` character. */
const LESS_THAN = 0x3c;
/** The `[` character. */
const OPEN_BRACKET = 0x5b;
/** The `^` character. */
const CARET = 0x5e;

/** The colour span's opening tag (`parser/colorSpan.ts`), anchored at the parse position. */
const COLOR_OPEN = /<span style="\s*color\s*:\s*#([0-9a-fA-F]{6})\s*;?\s*">/y;
/** The colour span's closing tag. */
const COLOR_CLOSE = '</span>';
/** Any opening span tag, to detect nesting. */
const ANY_SPAN_OPEN = /<span[\s>]/i;
/** The coloured highlight's opening tag (`parser/markSpan.ts`), anchored at the parse position. */
const MARK_OPEN = /<mark style="\s*background\s*:\s*#([0-9a-fA-F]{6})\s*;?\s*">/y;
/** The coloured highlight's closing tag. */
const MARK_CLOSE = '</mark>';
/** Any opening mark tag, to detect nesting. */
const ANY_MARK_OPEN = /<mark[\s>]/i;
/** A footnote reference at the start of a string (`parser/footnote.ts`). */
const FOOTNOTE_REFERENCE = /^\[\^([^\s[\]^]+)\]/;
/** A footnote definition at the start of a paragraph. */
const FOOTNOTE_DEFINITION = /^\[\^([^\s[\]^]+)\]:/;
/** A task item's box at the start of its paragraph, as GFM in `@lezer/markdown` reads it. */
const TASK_BOX = /^\[([ xX])\][ \t]/;
/** Front matter's opening line (`parser/frontMatter.ts`). */
const FRONT_MATTER_OPEN = /^---[ \t]*$/;
/** Front matter's closing line. */
const FRONT_MATTER_CLOSE = /^(---|\.\.\.)[ \t]*$/;

/** Whether a character code is white space, or the end of the text (-1). */
function isSpace(code: number): boolean {
  return code === -1 || code === 32 || code === 9 || code === 10 || code === 13;
}

/** Whether a character code is an ASCII digit. */
function isDigit(code: number): boolean {
  return code >= 48 && code <= 57;
}

/** The character at `i` of an inline state's text, or -1 past its end (as `@lezer/markdown`). */
function charAt(state: StateInline, i: number): number {
  return i < state.posMax && i >= 0 ? state.src.charCodeAt(i) : -1;
}

/** Inline math, `$…$` and `$$…$$` in a paragraph, by the rules of `parser/math.ts`. */
function inlineMath(state: StateInline, silent: boolean): boolean {
  const pos = state.pos;
  if (charAt(state, pos) !== DOLLAR) return false;
  const double = charAt(state, pos + 1) === DOLLAR;
  const markLength = double ? 2 : 1;
  const contentFrom = pos + markLength;
  if (!double && isSpace(charAt(state, contentFrom))) return false;
  for (let i = contentFrom; i < state.posMax; i += 1) {
    const code = charAt(state, i);
    // A formula never holds a backtick, so a code span always wins (PLAN 4.10).
    if (code === BACKTICK) return false;
    if (code === BACKSLASH) {
      i += 1;
      continue;
    }
    if (code !== DOLLAR) continue;
    if (double) {
      if (charAt(state, i + 1) !== DOLLAR) continue;
      if (i === contentFrom) return false;
    } else if (
      i === contentFrom ||
      isSpace(charAt(state, i - 1)) ||
      isDigit(charAt(state, i + 1))
    ) {
      continue;
    }
    if (!silent) {
      const token = state.push('math_inline', 'span', 0);
      token.content = state.src.slice(contentFrom, i);
      token.markup = double ? '$$' : '$';
    }
    state.pos = i + markLength;
    return true;
  }
  return false;
}

/** Where a closing `$$` at the end of `text` starts (spaces allowed after it), or -1. */
function closingAtEnd(text: string, from: number): number {
  let end = text.length;
  while (end > from && isSpace(text.charCodeAt(end - 1))) end -= 1;
  if (end - from < 2) return -1;
  if (text.charCodeAt(end - 1) !== DOLLAR || text.charCodeAt(end - 2) !== DOLLAR) return -1;
  if (end - 3 >= from && text.charCodeAt(end - 3) === BACKSLASH) return -1;
  return end - 2;
}

/**
 * Block math, by the rules of `parser/math.ts`: a line that starts with `$$` opens a block that
 * runs to the next line ending in `$$`, or to the end of the note, list item or quote.
 */
function blockMath(
  state: StateBlock,
  startLine: number,
  endLine: number,
  silent: boolean,
): boolean {
  const start = (state.bMarks[startLine] ?? 0) + (state.tShift[startLine] ?? 0);
  const max = state.eMarks[startLine] ?? 0;
  if ((state.sCount[startLine] ?? 0) - state.blkIndent >= 4) return false;
  if (state.src.charCodeAt(start) !== DOLLAR || state.src.charCodeAt(start + 1) !== DOLLAR) {
    return false;
  }
  if (silent) return true;
  const first = state.src.slice(start + 2, max);
  let content: string;
  let next = startLine + 1;
  const sameLine = closingAtEnd(first, 0);
  if (sameLine >= 0) {
    content = first.slice(0, sameLine);
  } else {
    const lines = [first];
    for (; next < endLine; next += 1) {
      const from = (state.bMarks[next] ?? 0) + (state.tShift[next] ?? 0);
      const to = state.eMarks[next] ?? 0;
      // An outdented line ends the list item, and the block with it.
      if (from < to && (state.sCount[next] ?? 0) < state.blkIndent) break;
      const text = state.src.slice(from, to);
      const close = closingAtEnd(text, 0);
      if (close >= 0) {
        lines.push(text.slice(0, close));
        next += 1;
        break;
      }
      lines.push(text);
    }
    content = lines.join('\n');
  }
  state.line = next;
  const token = state.push('math_block', 'div', 0);
  token.content = content;
  token.markup = '$$';
  token.map = [startLine, next];
  token.block = true;
  return true;
}

/** `==highlight==`: exactly two `=`, flanking as `~~` (`parser/highlight.ts`). */
function highlight(state: StateInline, silent: boolean): boolean {
  const start = state.pos;
  if (silent || state.src.charCodeAt(start) !== EQUALS) return false;
  const scanned = state.scanDelims(start, true);
  // A run of one, or of three or more, is text; so is a pair right after another `=`.
  if (scanned.length !== 2 || charAt(state, start - 1) === EQUALS) {
    state.pending += state.src.slice(start, start + scanned.length);
    state.pos += scanned.length;
    return true;
  }
  const token = state.push('text', '', 0);
  token.content = '==';
  state.delimiters.push({
    marker: EQUALS,
    length: 0,
    token: state.tokens.length - 1,
    end: -1,
    open: scanned.can_open,
    close: scanned.can_close,
  });
  state.pos += 2;
  return true;
}

/** Turns matched `==` delimiters into `mark` tokens, as markdown-it does for `~~`. */
function highlightPairs(
  state: StateInline,
  delimiters: readonly StateInline['delimiters'][number][],
): void {
  for (const open of delimiters) {
    if (open.marker !== EQUALS || open.end === -1) continue;
    const close = delimiters[open.end];
    const openToken = state.tokens[open.token];
    const closeToken = close === undefined ? undefined : state.tokens[close.token];
    if (openToken === undefined || closeToken === undefined) continue;
    Object.assign(openToken, { type: 'mark_open', tag: 'mark', nesting: 1, markup: '==' });
    openToken.content = '';
    Object.assign(closeToken, { type: 'mark_close', tag: 'mark', nesting: -1, markup: '==' });
    closeToken.content = '';
  }
}

/** The post-processing step of the highlight rule, over every nesting level. */
function highlightPostProcess(state: StateInline): void {
  highlightPairs(state, state.delimiters);
  for (const meta of state.tokens_meta) {
    if (meta?.delimiters !== undefined) highlightPairs(state, meta.delimiters);
  }
}

/** The colour span, by the rules of `parser/colorSpan.ts`. */
function colorSpan(state: StateInline, silent: boolean): boolean {
  const pos = state.pos;
  if (state.src.charCodeAt(pos) !== LESS_THAN) return false;
  const text = state.src.slice(pos, state.posMax);
  COLOR_OPEN.lastIndex = 0;
  const open = COLOR_OPEN.exec(text);
  if (open === null) return false;
  // Nested inside another span: an unclosed `<span` earlier in this inline text.
  const before = state.src.slice(0, pos);
  if (before.lastIndexOf('<span') > before.lastIndexOf(COLOR_CLOSE)) return false;
  const close = text.indexOf(COLOR_CLOSE, open[0].length);
  if (close < 0) return false;
  // A span inside this one: both are refused.
  if (ANY_SPAN_OPEN.test(text.slice(open[0].length, close))) return false;
  if (!silent) {
    const color = `#${(open[1] ?? '').toLowerCase()}`;
    const token = state.push('color_open', 'span', 1);
    token.attrSet('style', `color:${color}`);
    token.meta = { color };
    const max = state.posMax;
    state.pos = pos + open[0].length;
    state.posMax = pos + close;
    state.md.inline.tokenize(state);
    state.posMax = max;
    state.push('color_close', 'span', -1);
  }
  state.pos = pos + close + COLOR_CLOSE.length;
  return true;
}

/** The coloured highlight, by the rules of `parser/markSpan.ts`. */
function markSpan(state: StateInline, silent: boolean): boolean {
  const pos = state.pos;
  if (state.src.charCodeAt(pos) !== LESS_THAN) return false;
  const text = state.src.slice(pos, state.posMax);
  MARK_OPEN.lastIndex = 0;
  const open = MARK_OPEN.exec(text);
  if (open === null) return false;
  // Nested inside another mark: an unclosed `<mark` earlier in this inline text.
  const before = state.src.slice(0, pos);
  if (before.lastIndexOf('<mark') > before.lastIndexOf(MARK_CLOSE)) return false;
  const close = text.indexOf(MARK_CLOSE, open[0].length);
  if (close < 0) return false;
  // A mark inside this one: both are refused.
  if (ANY_MARK_OPEN.test(text.slice(open[0].length, close))) return false;
  if (!silent) {
    const background = `#${(open[1] ?? '').toLowerCase()}`;
    const token = state.push('mark_span_open', 'mark', 1);
    token.attrSet('style', `background:${background}`);
    token.meta = { background };
    const max = state.posMax;
    state.pos = pos + open[0].length;
    state.posMax = pos + close;
    state.md.inline.tokenize(state);
    state.posMax = max;
    state.push('mark_span_close', 'mark', -1);
  }
  state.pos = pos + close + MARK_CLOSE.length;
  return true;
}

/** A footnote reference, `[^label]`, styled whether or not it is defined (`parser/footnote.ts`). */
function footnoteReference(state: StateInline, silent: boolean): boolean {
  const pos = state.pos;
  if (state.src.charCodeAt(pos) !== OPEN_BRACKET || state.src.charCodeAt(pos + 1) !== CARET) {
    return false;
  }
  const match = FOOTNOTE_REFERENCE.exec(state.src.slice(pos, state.posMax));
  if (match === null) return false;
  if (!silent) {
    const token = state.push('footnote_ref', 'sup', 0);
    token.content = match[1] ?? '';
  }
  state.pos += match[0].length;
  return true;
}

/**
 * Footnote definitions and task items, before the inline text is read: a paragraph that starts
 * with `[^label]:` is a definition, and one in a list item that starts with `[ ]` or `[x]` and a
 * space is a task. The marker is taken off the text and kept on the paragraph's token.
 */
function paragraphMarkers(state: StateCore): void {
  const open: Token[] = [];
  state.tokens.forEach((token, i) => {
    if (token.nesting === 1) open.push(token);
    if (token.nesting === -1) open.pop();
    if (token.type !== 'inline') return;
    const paragraph = state.tokens[i - 1];
    if (paragraph?.type !== 'paragraph_open') return;
    const definition = FOOTNOTE_DEFINITION.exec(token.content);
    if (definition !== null) {
      paragraph.meta = { ...paragraph.meta, footnote: definition[1] ?? '' };
      token.content = token.content.slice(definition[0].length);
      return;
    }
    // The paragraph is open[last]; the list item holds it.
    const item = open[open.length - 2];
    const task = TASK_BOX.exec(token.content);
    if (item?.type === 'list_item_open' && task !== null) {
      const done = task[1] !== ' ';
      paragraph.meta = { ...paragraph.meta, task: done };
      // The close closes the span that holds the item's own text (PLAN-ADDENDUM-1 6.3).
      const close = state.tokens[i + 1];
      if (close?.type === 'paragraph_close') close.meta = { ...close.meta, task: done };
      // On the item, not the paragraph, whose tags a tight list hides.
      item.attrJoin('class', done ? 'task-item task-done' : 'task-item');
      token.content = token.content.slice(3);
    }
  });
}

/** Whether inline tokens hold no text: none at all, or only white space. */
function isBlank(tokens: readonly Token[]): boolean {
  return tokens.every((t) => t.type === 'text' && t.content.trim() === '');
}

/**
 * Callouts (PLAN-ADDENDUM-1 7.1): a quote whose first paragraph starts on its first line with
 * `[!type]`, read by the editor's own `parseCalloutHeader`, becomes
 * `<div class="callout callout-note">`, its first line the title (`<div class="callout-title">`,
 * the type's name when none is written) and the rest of the quote the body. It runs after the
 * inline rules and before `text_join`, so an escaped `\[!NOTE]` (a `text_special` token) stays
 * text, as in the editor. Nested quotes are read the same way.
 */
function callouts(state: StateCore): void {
  const tokens = state.tokens;
  for (let i = 0; i < tokens.length; i += 1) {
    const open = tokens[i];
    const paragraph = tokens[i + 1];
    const inline = tokens[i + 2];
    if (open?.type !== 'blockquote_open' || paragraph?.type !== 'paragraph_open') continue;
    if (inline?.type !== 'inline' || paragraph.map?.[0] !== open.map?.[0]) continue;
    const children = inline.children ?? [];
    const first = children[0];
    const header = first?.type === 'text' ? parseCalloutHeader(first.content) : null;
    if (first === undefined || header === null) continue;
    // The quote's close, at the same depth.
    let depth = 0;
    let closeAt = -1;
    for (let j = i; j < tokens.length && closeAt < 0; j += 1) {
      const type = tokens[j]?.type;
      if (type === 'blockquote_open') depth += 1;
      if (type === 'blockquote_close' && (depth -= 1) === 0) closeAt = j;
    }
    const close = tokens[closeAt];
    if (close === undefined) continue;
    // The title: the first line's tokens after `[!type]`; the body: the paragraph's other lines.
    const lineEnd = children.findIndex((t) => t.type === 'softbreak' || t.type === 'hardbreak');
    const titleTokens = children.slice(1, lineEnd < 0 ? children.length : lineEnd);
    const rest = first.content.slice(header.markerEnd).trimStart();
    if (rest !== '') {
      const text = new state.Token('text', '', 0);
      text.content = rest;
      titleTokens.unshift(text);
    }
    const lastTitle = titleTokens.at(-1);
    if (lastTitle?.type === 'text') lastTitle.content = lastTitle.content.trimEnd();
    if (isBlank(titleTokens)) {
      const text = new state.Token('text', '', 0);
      text.content = header.shownTitle;
      titleTokens.splice(0, titleTokens.length, text);
    }
    const body = lineEnd < 0 ? [] : children.slice(lineEnd + 1);

    open.type = 'callout_open';
    open.tag = 'div';
    open.attrSet('class', `callout callout-${header.family}`);
    open.meta = { family: header.family };
    close.type = 'callout_close';
    close.tag = 'div';
    const titleOpen = new state.Token('callout_title_open', 'div', 1);
    titleOpen.attrSet('class', 'callout-title');
    titleOpen.block = true;
    const titleInline = new state.Token('inline', '', 0);
    titleInline.children = titleTokens;
    const titleClose = new state.Token('callout_title_close', 'div', -1);
    titleClose.block = true;
    const title = [titleOpen, titleInline, titleClose];
    if (isBlank(body)) {
      // A title alone: the first paragraph goes (its open, inline and close).
      tokens.splice(i + 1, 3, ...title);
    } else {
      inline.children = body;
      tokens.splice(i + 1, 0, ...title);
    }
  }
}

/** Escapes text for HTML. */
function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** A formula as HTML: KaTeX's, or its source in red with the error as a tooltip (PLAN 4.10). */
function mathHtml(katex: Katex | null, token: Token, display: boolean): string {
  const tag = display ? 'div' : 'span';
  const cls = display ? 'math math-block' : 'math';
  const source = `${token.markup}${token.content}${token.markup}`;
  if (katex === null) return `<${tag} class="${cls}">${escapeHtml(source)}</${tag}>`;
  const out = renderMath(katex, token.content, display);
  if (out.ok) return `<${tag} class="${cls}">${out.html}</${tag}>\n`;
  return `<${tag} class="${cls} math-error" title="${escapeHtml(out.error)}">${escapeHtml(source)}</${tag}>`;
}

/** Code colours by highlight.js for a fenced block's language, or '' for plain text. */
function highlightCode(code: string, info: string): string {
  const name = /\S*/.exec(info)?.[0] ?? '';
  if (name === '' || hljs.getLanguage(name) === undefined) return '';
  return hljs.highlight(code, { language: name, ignoreIllegals: true }).value;
}

/** A note split into its front matter and the rest. */
export interface SplitNote {
  /** The YAML between the delimiter lines, or null when the note has no front matter. */
  readonly frontMatter: string | null;
  /** The Markdown after it. */
  readonly body: string;
}

/**
 * Takes a note's front matter off its top, as `parser/frontMatter.ts` reads it: only the first
 * line can open it; it closes at `---` or `...`; unclosed, it runs to the end of the note.
 *
 * @param text - The note's text.
 * @returns The front matter and the rest.
 */
export function splitFrontMatter(text: string): SplitNote {
  const lines = text.split('\n');
  if (!FRONT_MATTER_OPEN.test(lines[0] ?? '')) return { frontMatter: null, body: text };
  const close = lines.findIndex((line, i) => i > 0 && FRONT_MATTER_CLOSE.test(line));
  if (close < 0) return { frontMatter: lines.slice(1).join('\n'), body: '' };
  return {
    frontMatter: lines.slice(1, close).join('\n'),
    body: lines.slice(close + 1).join('\n'),
  };
}

/**
 * Builds markdown-it with Tamanduá's rules.
 *
 * @param katex - KaTeX for the formulas, or null to print their source (the parity tests read the
 *   tokens and need no formulas drawn).
 * @returns The configured parser and renderer.
 */
export function createMarkdown(katex: Katex | null): Markdown {
  const md = new MarkdownIt('default', {
    html: false,
    linkify: true,
    typographer: false,
    highlight: highlightCode,
  });
  // GFM's bare links, as the editor reads them: a scheme, `www.`, or an e-mail address; never a
  // bare word with a dot (`example.org`), which linkify-it's fuzzy links would take.
  const linkify = md.linkify.set({ fuzzyLink: true, fuzzyEmail: true, fuzzyIP: false });
  const match = linkify.match.bind(linkify);
  linkify.match = (text: string) =>
    (match(text) ?? []).filter((m) => m.schema !== '' || /^www\./i.test(m.raw));
  // Paths are kept as written, so an image's path is the one the editor looks up (PLAN 4.3).
  md.normalizeLink = (url: string): string => url;
  md.normalizeLinkText = (url: string): string => url;

  md.inline.ruler.before('escape', 'math_inline', inlineMath);
  md.inline.ruler.after('strikethrough', 'highlight', highlight);
  md.inline.ruler2.after('strikethrough', 'highlight', highlightPostProcess);
  md.inline.ruler.before('autolink', 'color_span', colorSpan);
  md.inline.ruler.before('autolink', 'mark_span', markSpan);
  md.inline.ruler.before('link', 'footnote_ref', footnoteReference);
  md.block.ruler.before('fence', 'math_block', blockMath, {
    alt: ['paragraph', 'reference', 'blockquote', 'list'],
  });
  // A footnote definition is a paragraph, not a link reference (`[^1]: https://…`).
  const reference = md.block.ruler.__rules__.find((rule) => rule.name === 'reference');
  if (reference !== undefined) {
    const original = reference.fn;
    md.block.ruler.at(
      'reference',
      (state, startLine, endLine, silent) => {
        const at = (state.bMarks[startLine] ?? 0) + (state.tShift[startLine] ?? 0);
        if (state.src.startsWith('[^', at)) return false;
        return original(state, startLine, endLine, silent);
      },
      { alt: reference.alt },
    );
  }
  md.core.ruler.before('inline', 'paragraph_markers', paragraphMarkers);
  md.core.ruler.before('text_join', 'callouts', callouts);

  const rules = md.renderer.rules;
  rules.math_inline = (tokens, i) => mathHtml(katex, tokens[i] as Token, false);
  rules.math_block = (tokens, i) => mathHtml(katex, tokens[i] as Token, true);
  rules.footnote_ref = (tokens, i) =>
    `<sup class="footnote-ref">[${escapeHtml((tokens[i] as Token).content)}]</sup>`;
  const paragraphOpen = rules.paragraph_open;
  rules.paragraph_open = (tokens, i, options, env, self) => {
    const token = tokens[i] as Token;
    const meta = token.meta as { footnote?: string; task?: boolean } | null;
    let prefix = '';
    if (meta?.task !== undefined) {
      // The item's own text in a span, so a checked item's colour and strike stop at nested items.
      prefix = `<span class="task-box${meta.task ? ' checked' : ''}"></span><span class="task-text${meta.task ? ' done' : ''}">`;
    } else if (meta?.footnote !== undefined) {
      token.attrJoin('class', 'footnote-def');
      prefix = `<span class="footnote-label">[${escapeHtml(meta.footnote)}]</span> `;
    }
    const open =
      paragraphOpen?.(tokens, i, options, env, self) ?? self.renderToken(tokens, i, options);
    // In a tight list the paragraph's tags are hidden; the box still shows.
    return token.hidden ? prefix : `${open}${prefix}`;
  };
  const paragraphClose = rules.paragraph_close;
  rules.paragraph_close = (tokens, i, options, env, self) => {
    const token = tokens[i] as Token;
    const task = (token.meta as { task?: boolean } | null)?.task;
    const close =
      paragraphClose?.(tokens, i, options, env, self) ?? self.renderToken(tokens, i, options);
    const suffix = task === undefined ? '' : '</span>';
    return token.hidden ? suffix : `${suffix}${close}`;
  };
  // Images are placeholders that name their path; `print.ts` fills them from the vault.
  rules.image = (tokens, i, options, env, self) => {
    const token = tokens[i] as Token;
    const path = String(token.attrGet('src') ?? '');
    const alt = self.renderInlineAsText(token.children ?? [], options, env);
    return `<span class="print-image" data-path="${escapeHtml(path)}" data-alt="${escapeHtml(alt)}"></span>`;
  };
  return md;
}

/**
 * Renders a note to the HTML of its print page (PLAN 4.11).
 *
 * @param text - The note's text.
 * @param katex - KaTeX, loaded; null prints formulas as their source.
 * @param title - The note's name, printed first as a level-1 heading while "Show note title" is
 *   on (PLAN-ADDENDUM-1 8.6); null prints none.
 * @returns The page's HTML: the title, front matter, then the note. Never throws on any text.
 */
export function renderNote(text: string, katex: Katex | null, title: string | null = null): string {
  const { frontMatter, body } = splitFrontMatter(text);
  const heading = title === null ? '' : `<h1 class="note-title">${escapeHtml(title)}</h1>\n`;
  const head =
    frontMatter === null ? '' : `<pre class="front-matter">${escapeHtml(frontMatter)}</pre>\n`;
  return heading + head + createMarkdown(katex).render(body);
}
