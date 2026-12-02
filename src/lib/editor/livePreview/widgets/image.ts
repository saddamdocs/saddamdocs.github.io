/**
 * The images of one line, drawn below it (or in its place when the line holds nothing else):
 * PLAN 4.2 "Image", 6.1 "Widgets".
 *
 * - A vault file shows through an object URL made from its Blob, revoked when the widget goes.
 * - A file whose bytes have not arrived from another device shows a placeholder of the height it
 *   was last drawn at, and fills in when they arrive (the host tells the widget).
 * - A path that names nothing shows a "missing image" box that names the path; an image from the
 *   internet shows a box that says it is not loaded (PLAN 2: no request leaves for other sites).
 *
 * Each image's drawn height is remembered (`images.ts`) and reported as the widget's estimated
 * height, and CodeMirror is asked to measure again once an image has loaded, so scrolling never
 * jumps. Clicks pass through, so the cursor lands on the line and reveals the image's source.
 *
 * SVG files are shown through `<img>`, where their scripts never run.
 *
 * Talks to: `@codemirror/view`, `livePreview/images.ts`, `strings.ts`. Styled by
 * `livePreview/theme.ts` (`.cm-lp-images`).
 */

import { WidgetType, type EditorView } from '@codemirror/view';
import { images as t } from '../../../strings.ts';
import { imageHeight, imageHost, rememberImageHeight, type ImageTarget } from '../images.ts';

/** One image link of the line. */
export interface ImageEntry {
  readonly target: ImageTarget;
  /** The link's alt text. */
  readonly alt: string;
  /** The path as written, for the "missing" box. */
  readonly path: string;
}

/** Height of a "missing" or "from the internet" box, in px, for the estimate. */
const BOX_ESTIMATE_PX = 44;

/** Clean-up of each drawn widget: revoke URLs, stop listening. */
const cleanups = new WeakMap<HTMLElement, () => void>();

/** A key that two equal entries share. */
function entryKey(e: ImageEntry): string {
  const target =
    e.target.kind === 'file'
      ? `f:${e.target.id}`
      : e.target.kind === 'missing'
        ? `m:${e.target.path}`
        : `x:${e.target.url}`;
  return `${target}\u0000${e.alt}`;
}

/** A box with a message in place of an image. */
function box(text: string): HTMLElement {
  const div = document.createElement('div');
  div.className = 'cm-lp-image-missing';
  div.textContent = text;
  return div;
}

/** The images of one line. */
export class ImageWidget extends WidgetType {
  /** Name used by the golden tests. */
  readonly kind = 'image';
  /** For the golden tests: each image's target. */
  readonly detail: string;
  private readonly key: string;

  /**
   * @param entries - The line's images, in order.
   */
  constructor(readonly entries: readonly ImageEntry[]) {
    super();
    this.key = entries.map(entryKey).join('\u0001');
    this.detail = entries
      .map((e) =>
        e.target.kind === 'file'
          ? `file ${e.target.id}`
          : e.target.kind === 'missing'
            ? `missing ${e.target.path}`
            : `external ${e.target.url}`,
      )
      .join(', ');
  }

  /** The same images reuse their DOM, so typing elsewhere never reloads them (PLAN 6.1). */
  override eq(other: WidgetType): boolean {
    return other instanceof ImageWidget && other.key === this.key;
  }

  /** The remembered heights, before the images are drawn. */
  override get estimatedHeight(): number {
    let sum = 0;
    for (const e of this.entries) {
      sum += e.target.kind === 'file' ? imageHeight(e.target.id) : BOX_ESTIMATE_PX;
    }
    return sum;
  }

  /** Draws every image; files load asynchronously. */
  toDOM(view: EditorView): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = 'cm-lp-images';
    const stops: (() => void)[] = [];
    for (const entry of this.entries) {
      const target = entry.target;
      if (target.kind === 'missing') wrap.append(box(t.missing(target.path)));
      else if (target.kind === 'external') wrap.append(box(t.external(target.url)));
      else wrap.append(this.fileImage(view, target.id, entry, stops));
    }
    cleanups.set(wrap, () => {
      for (const stop of stops) stop();
    });
    return wrap;
  }

  /** A vault file: a placeholder at once, the image when its bytes are read. */
  private fileImage(
    view: EditorView,
    id: string,
    entry: ImageEntry,
    stops: (() => void)[],
  ): HTMLElement {
    const host = view.state.facet(imageHost);
    const holder = document.createElement('div');
    holder.className = 'cm-lp-image';
    holder.style.minHeight = `${String(imageHeight(id))}px`;
    let url: string | null = null;
    let stopListening: (() => void) | null = null;
    let gone = false;

    const show = (blob: Blob): void => {
      url = URL.createObjectURL(blob);
      const img = document.createElement('img');
      img.alt = entry.alt;
      img.draggable = false;
      img.addEventListener('load', () => {
        holder.style.minHeight = '';
        view.requestMeasure({
          read: () => img.getBoundingClientRect().height,
          write: (height) => {
            if (height > 0) rememberImageHeight(id, height);
          },
        });
      });
      img.addEventListener('error', () => {
        holder.replaceChildren(box(t.missing(entry.path)));
        holder.style.minHeight = '';
        view.requestMeasure();
      });
      img.src = url;
      holder.replaceChildren(img);
    };

    const load = (): void => {
      host.read(id).then(
        (blob) => {
          if (gone) return;
          if (blob !== null) {
            stopListening?.();
            stopListening = null;
            show(blob);
            return;
          }
          // Not on this device yet: wait for the bytes from another device (PLAN 6.1).
          if (holder.childElementCount === 0) {
            const pending = document.createElement('div');
            pending.className = 'cm-lp-image-pending';
            pending.textContent = t.pending;
            holder.append(pending);
          }
          stopListening ??= host.subscribe((ids) => {
            if (ids.includes(id)) load();
          });
        },
        () => {
          if (!gone) holder.replaceChildren(box(t.missing(entry.path)));
        },
      );
    };
    load();

    stops.push(() => {
      gone = true;
      stopListening?.();
      // PLAN 6.1: the object URL is revoked when the widget is destroyed.
      if (url !== null) URL.revokeObjectURL(url);
    });
    return holder;
  }

  /** Revokes the object URLs and stops waiting for bytes. */
  override destroy(dom: HTMLElement): void {
    cleanups.get(dom)?.();
    cleanups.delete(dom);
  }

  /** Lets clicks through, so the cursor lands on the line (PLAN 6.1, "Widgets"). */
  override ignoreEvent(): boolean {
    return false;
  }
}
