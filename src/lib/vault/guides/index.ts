/**
 * The two guide notes (PLAN 7, M11): "Tamanduá manual" and "Writing in Markdown". Their texts are
 * the `.md` files beside this module, bundled as text; their ids are fixed, so a vault started on
 * one device and a vault started on another merge them when they join (PLAN 6.3, "Reconcile").
 *
 * Every new vault gets both at the root (`app/boot.ts`); Settings → About → "Add the guide notes"
 * brings them back (`Vault.addGuides`). They are ordinary notes afterwards: a later version of the
 * app never rewrites one.
 *
 * Changing a guide: edit its `.md` file. The manual's shortcut table must list exactly the app's
 * shortcuts (`tests/unit/guides.test.ts`), and "Writing in Markdown" is a parity case and a
 * screenshot (`tests/unit/parity.test.ts`, `tests/ui/guides.spec.ts`).
 *
 * Talks to: `strings.ts` for the names.
 */

import { guideNames } from '../../strings.ts';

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

/**
 * Loads both guides, the manual first. Their texts are a chunk of their own, fetched (or read from
 * the precache) only when a vault is made or "Add the guide notes" runs, so they stay off the
 * first screen (PLAN 8).
 *
 * @returns The two guides.
 */
export async function loadGuides(): Promise<readonly GuideNote[]> {
  const [manual, markdown] = await Promise.all([
    import('./tamandua-manual.md?raw'),
    import('./writing-in-markdown.md?raw'),
  ]);
  return [
    { id: MANUAL_ID, name: guideNames.manual, text: manual.default },
    { id: MARKDOWN_GUIDE_ID, name: guideNames.markdown, text: markdown.default },
  ];
}
