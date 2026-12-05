/**
 * The print flow (PLAN 4.11): Ctrl+P, or "Export to PDF" in a tab's menu, prints one note through
 * the browser's print dialog, where the user picks "Save as PDF".
 *
 * The page is built from the note's text by `renderHtml.ts`, not taken from the editor, which
 * draws only the lines on screen. It goes into a print-only container at the end of `<body>`:
 * hidden on screen, the only thing on paper (`print.css`). The container always carries Tamanduá
 * Light's colours, whatever the app's theme, and the note font. Formulas are drawn by KaTeX (loaded
 * if the note has a `$`), code is coloured by highlight.js, and images come from the vault as
 * object URLs: a missing image, one not on this device yet, or one from the internet (which the
 * app never loads, PLAN 2) prints as a dashed box naming it.
 *
 * The dialog opens once the fonts and images are ready, or after `PRINT_WAIT_MS`. The note's name
 * is the document title while it is open, so the PDF is named after the note. On `afterprint` the
 * container goes, its object URLs are revoked, and the title comes back.
 *
 * Talks to: `renderHtml.ts`, `math/katex.ts`, `settings/themes.ts`, the document and the window.
 * Loaded on demand by `Session.printNote` (PLAN 8: not on the first screen).
 */

import { PRINT_FONT_SIZE_PT, PRINT_WAIT_MS } from '../config.ts';
import type { ImageTarget } from '../editor/livePreview/images.ts';
import { loadKatex, type Katex } from '../math/katex.ts';
import { TAMANDUA_LIGHT, applyTheme } from '../settings/themes.ts';
import { images as imageText, printText as t } from '../strings.ts';
import './print.css';
import { renderNote } from './renderHtml.ts';

/** The class of the print-only container. */
export const PRINT_ROOT_CLASS = 'print-root';

/** The class `<body>` carries while a print is being prepared or shown. */
export const PRINTING_CLASS = 'printing';

/** What the print flow needs to know of a note. */
export interface PrintSource {
  /** The note's name: the document title, so the PDF's name. */
  readonly name: string;
  /** Print the name first, as a level-1 heading ("Show note title", PLAN-ADDENDUM-1 8.6). */
  readonly showTitle: boolean;
  /** The note's text. */
  readonly text: string;
  /** Looks an image path up from the note's folder (as the editor does, PLAN 4.3). */
  readonly resolve: (path: string) => ImageTarget;
  /** Reads a file's bytes; null when this device does not have them yet. */
  readonly read: (id: string) => Promise<Blob | null>;
}

/** KaTeX when the text may hold a formula; null when it holds no `$` or KaTeX cannot load. */
async function katexFor(text: string): Promise<Katex | null> {
  if (!text.includes('$')) return null;
  try {
    return await loadKatex();
  } catch {
    // `loadKatex` has logged it; the formulas print as their source.
    return null;
  }
}

/** A dashed box that stands for an image the page cannot show. */
function imageBox(doc: Document, text: string): HTMLElement {
  const box = doc.createElement('span');
  box.className = 'print-image-box';
  box.textContent = text;
  return box;
}

/** Waits for a promise, or for `ms`, whichever comes first. */
function within(promise: Promise<unknown>, ms: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    void promise
      .catch(() => undefined)
      .then(() => {
        clearTimeout(timer);
        resolve();
      });
  });
}

/**
 * Puts the vault's images in place of the renderer's placeholders.
 *
 * @returns The object URLs made, to revoke after printing, and the images to wait for.
 */
async function fillImages(
  root: HTMLElement,
  source: PrintSource,
): Promise<{ urls: string[]; images: HTMLImageElement[] }> {
  const doc = root.ownerDocument;
  const urls: string[] = [];
  const images: HTMLImageElement[] = [];
  for (const holder of [...root.querySelectorAll<HTMLElement>('.print-image')]) {
    const path = holder.dataset.path ?? '';
    const target = source.resolve(path);
    let replacement: HTMLElement;
    if (target.kind === 'external') {
      replacement = imageBox(doc, imageText.external(target.url));
    } else if (target.kind === 'missing') {
      replacement = imageBox(doc, imageText.missing(path));
    } else {
      const blob = await source.read(target.id);
      if (blob === null) {
        replacement = imageBox(doc, t.imagePending(path));
      } else {
        const url = URL.createObjectURL(blob);
        urls.push(url);
        const img = doc.createElement('img');
        img.alt = holder.dataset.alt ?? '';
        img.src = url;
        images.push(img);
        replacement = img;
      }
    }
    holder.replaceWith(replacement);
  }
  return { urls, images };
}

/**
 * Prints a note: builds its page, opens the print dialog, and cleans up after it closes.
 *
 * @param source - The note and access to its images.
 * @param win - The window to print; the app's.
 * @returns When the dialog has been opened (in Chromium, once it has closed again).
 * @throws When the page cannot be built; nothing is left behind.
 */
export async function printNote(source: PrintSource, win: Window = window): Promise<void> {
  const doc = win.document;
  // A print still being prepared or shown: Ctrl+P twice prints once.
  if (doc.body.classList.contains(PRINTING_CLASS)) return;
  doc.body.classList.add(PRINTING_CLASS);
  const root = doc.createElement('div');
  root.className = PRINT_ROOT_CLASS;
  root.setAttribute('aria-hidden', 'true');
  applyTheme(TAMANDUA_LIGHT, root);
  root.style.setProperty('--print-font-size', `${String(PRINT_FONT_SIZE_PT)}pt`);
  const title = doc.title;
  let urls: string[] = [];
  const cleanUp = (): void => {
    win.removeEventListener('afterprint', cleanUp);
    root.remove();
    for (const url of urls) URL.revokeObjectURL(url);
    urls = [];
    doc.title = title;
    doc.body.classList.remove(PRINTING_CLASS);
  };
  try {
    const katex = await katexFor(source.text);
    // The renderer runs with `html: false`: the note's own HTML is text here (PLAN 4.14).
    root.innerHTML = renderNote(source.text, katex, source.showTitle ? source.name : null);
    doc.body.append(root);
    const filled = await fillImages(root, source);
    urls = filled.urls;
    // Lay the page out now, so the fonts it uses start loading before `fonts.ready` is read.
    root.getBoundingClientRect();
    await within(
      Promise.all([doc.fonts.ready, ...filled.images.map((img) => img.decode())]),
      PRINT_WAIT_MS,
    );
    doc.title = source.name;
    win.addEventListener('afterprint', cleanUp);
    win.print();
  } catch (error) {
    cleanUp();
    throw error;
  }
}
