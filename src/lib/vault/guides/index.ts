/**
 * The two guide notes (PLAN 7, M11): "Tamanduá manual" and "Writing in Markdown". Their texts are
 * the `.md` files beside this module, bundled as text; their ids are fixed, so a vault started on
 * one device and a vault started on another merge them when they join (PLAN 6.3, "Reconcile").
 *
 * The manual's pictures of the window (Felipe, M11 gate) are the PNG files in `attachments/`,
 * made by `scripts/guide-images.ts`. They go into an `attachments` folder at the root, as pasted
 * images do (PLAN 4.3), with fixed ids too, and the manual links them as `attachments/….png`.
 *
 * Every new vault gets both at the root (`app/boot.ts`); Settings → About → "Add the guide notes"
 * brings them back (`Vault.addGuides`). They are ordinary notes afterwards: a later version of the
 * app never rewrites one.
 *
 * Changing a guide: edit its `.md` file. The manual's shortcut table must list exactly the app's
 * shortcuts (`tests/unit/guides.test.ts`), and "Writing in Markdown" is a parity case and a
 * screenshot (`tests/unit/parity.test.ts`, `tests/ui/guides.spec.ts`).
 *
 * Talks to: `strings.ts` for the names, `pasted.ts` for the folder's name.
 */

import { guideNames } from '../../strings.ts';
import { ATTACHMENTS } from '../pasted.ts';

/** One guide note. */
export interface GuideNote {
  /** Fixed id (PLAN 7, M11): 20 characters of lowercase base 36. */
  readonly id: string;
  /** The note's name at the root. */
  readonly name: string;
  /** The Markdown text. */
  readonly text: string;
}

/** Id of "Tamanduá manual". */
export const MANUAL_ID = 'guidetamandua0000001';

/** Id of "Writing in Markdown". */
export const MARKDOWN_GUIDE_ID = 'guidemarkdown0000001';

/** Id of the `attachments` folder the guide pictures go in, when the vault has none. */
export const GUIDE_FOLDER_ID = 'guideattachments0001';

/** One picture of the manual. */
export interface GuideFile {
  /** Fixed id, as the notes'. */
  readonly id: string;
  /** The file's name in the `attachments` folder, as the manual links it. */
  readonly name: string;
  readonly mime: 'image/png';
  readonly bytes: Uint8Array<ArrayBuffer>;
}

/** The guides: the notes, and the pictures with the folder they go in. */
export interface Guides {
  /** The notes, the manual first. */
  readonly notes: readonly GuideNote[];
  /** The folder for the pictures: its fixed id and its name. */
  readonly folder: { readonly id: string; readonly name: string };
  readonly files: readonly GuideFile[];
}

/** A `data:` URL's bytes (the pictures are bundled inline, so tests read them too). */
function dataUrlBytes(url: string): Uint8Array<ArrayBuffer> {
  const binary = atob(url.slice(url.indexOf(',') + 1));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/**
 * Loads the guides, the manual first, with its pictures. They are a chunk of their own, fetched
 * (or read from the precache) only when a vault is made or "Add the guide notes" runs, so they stay
 * off the first screen (PLAN 8).
 *
 * @returns The notes, the pictures and their folder.
 */
export async function loadGuides(): Promise<Guides> {
  const [manual, markdown, window, sidebar, tabBar, statusBar] = await Promise.all([
    import('./tamandua-manual.md?raw'),
    import('./writing-in-markdown.md?raw'),
    import('./attachments/tamandua-window.png?inline'),
    import('./attachments/tamandua-sidebar.png?inline'),
    import('./attachments/tamandua-tab-bar.png?inline'),
    import('./attachments/tamandua-status-bar.png?inline'),
  ]);
  const picture = (id: string, name: string, url: string): GuideFile => ({
    id,
    name,
    mime: 'image/png',
    bytes: dataUrlBytes(url),
  });
  return {
    notes: [
      { id: MANUAL_ID, name: guideNames.manual, text: manual.default },
      { id: MARKDOWN_GUIDE_ID, name: guideNames.markdown, text: markdown.default },
    ],
    folder: { id: GUIDE_FOLDER_ID, name: ATTACHMENTS },
    files: [
      picture('guideimagewindow0001', 'tamandua-window.png', window.default),
      picture('guideimagesidebar001', 'tamandua-sidebar.png', sidebar.default),
      picture('guideimagetabbar0001', 'tamandua-tab-bar.png', tabBar.default),
      picture('guideimagestatus0001', 'tamandua-status-bar.png', statusBar.default),
    ],
  };
}
