<!--
  @component
  One open note: a CodeMirror editor in live preview or source mode (PLAN 4.2) and its saver
  (PLAN 6.2). Restores the tab's cursor and scroll position, reports edits, blur and Ctrl+S to the
  saver, follows the tab's mode (Ctrl+E), updates the word count, and, when it closes, saves before
  letting go. A note too long for the Markdown parser opens as plain text with a notice above it
  (PLAN 8, `isLargeNote`).

  The parent mounts one per tab and keys it by tab and note, so props never change under it.

  Talks to: `editor/setup.ts`, `editor/vaultImages.ts` (images in live preview),
  `editor/pasteImages.ts` (pasted and dropped images),
  `autosave/controller.ts`, `app/session.svelte.ts`, `editor/words.ts`.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import type { EditorView } from '@codemirror/view';
  import type { Session } from '../app/session.svelte.ts';
  import { NoteSaver } from '../autosave/controller.ts';
  import { createEditor, isLargeNote, setEditorMode } from '../editor/setup.ts';
  import { imageHost } from '../editor/livePreview/images.ts';
  import { imagePasting } from '../editor/pasteImages.ts';
  import { redrawImagesOnChange, vaultImageHost } from '../editor/vaultImages.ts';
  import { countWords } from '../editor/words.ts';
  import { SNAPSHOT_IDLE_MS, WORD_COUNT_DELAY_MS } from '../config.ts';
  import { logEvent } from '../store/log.ts';
  import { status as t } from '../strings.ts';
  import type { Tab } from '../workspace/model.ts';

  interface Props {
    /** The running session. */
    session: Session;
    /** The tab this editor shows. */
    tab: Tab;
  }
  let { session, tab }: Props = $props();
  let host: HTMLDivElement | undefined = $state();
  /** The editor, once the note's text has been read. */
  let editorView: EditorView | null = $state.raw(null);
  /** The note is too long for the parser: plain text while it is open (PLAN 8, `isLargeNote`). */
  let plain = $state(false);

  // PLAN 4.2, rule 4: the tab's mode changes (Ctrl+E) without rebuilding the editor.
  $effect(() => {
    const mode = tab.mode;
    if (editorView !== null) setEditorMode(editorView, mode);
  });

  $effect(() => {
    const element = host;
    if (element === undefined) return;
    const { id: tabId, itemId, cursor, scroll, mode } = untrack(() => tab);
    let view: EditorView | null = null;
    let saver: NoteSaver | null = null;
    let closed = false;
    let editedSinceSnapshot = false;
    let idleTimer: ReturnType<typeof setTimeout> | undefined;
    let stopImages: (() => void) | null = null;
    let countTimer: ReturnType<typeof setTimeout> | undefined;

    /** Keeps a snapshot of the current text; the vault applies the 10-minute rule. */
    const snapshot = (reason: 'idle' | 'close'): void => {
      if (!editedSinceSnapshot || view === null) return;
      editedSinceSnapshot = false;
      session.vault
        .snapshot(itemId, view.state.doc.toString(), reason)
        .catch((error: unknown) =>
          logEvent(
            session.vault.db,
            'warn',
            'snapshot-failed',
            error instanceof Error ? error.name : '',
          ),
        );
    };

    void session.vault.readText(itemId).then(
      (text) => {
        if (closed) return;
        const current = (): string => view?.state.doc.toString() ?? text ?? '';
        const newSaver = new NoteSaver(itemId, session.vault, current, (state) => {
          session.saveState = state;
        });
        saver = newSaver;
        session.saves.add(newSaver);
        session.focusedSaver = newSaver;
        session.saveState = newSaver.current;
        plain = isLargeNote(text ?? '');
        view = createEditor(
          element,
          text ?? '',
          cursor,
          plain ? 'plain' : mode,
          {
            onEdit: () => {
              newSaver.edit();
              // Counting a long note's words on every key would cost a frame (PLAN 8, typing
              // budget): the count follows once typing pauses.
              clearTimeout(countTimer);
              countTimer = setTimeout(() => {
                if (!closed) session.wordCount = countWords(current());
              }, WORD_COUNT_DELAY_MS);
              // PLAN 4.3: a note edited and then left alone for 5 minutes gets a snapshot.
              editedSinceSnapshot = true;
              clearTimeout(idleTimer);
              idleTimer = setTimeout(() => snapshot('idle'), SNAPSHOT_IDLE_MS);
            },
            onBlur: () => newSaver.flush(),
            // PLAN 4.4: Ctrl+S saves now and asks sync to upload now.
            onSaveNow: () => void session.saveAndSync(),
            onPosition: (c, s) => session.rememberPosition(tabId, c, s),
            // Ctrl+E in a large note says why the mode does not change.
            onToggleMode: () => {
              if (plain) session.notify(t.largeNote);
              else session.toggleTabMode(tabId);
            },
          },
          [
            imageHost.of(vaultImageHost(session.vault, itemId)),
            imagePasting((files) => session.storePastedImages(itemId, files)),
          ],
        );
        stopImages = redrawImagesOnChange(view, session.vault, itemId);
        editorView = view;
        session.focusedEditor = { itemId, view };
        view.scrollDOM.scrollTop = scroll;
        session.wordCount = countWords(text ?? '');
        // A note just created has its name field focused in the tree; leave the focus there.
        if (session.renaming === null) view.focus();
      },
      (error: unknown) =>
        session.notify(t.openFailed + (error instanceof Error ? error.message : String(error))),
    );

    return () => {
      closed = true;
      clearTimeout(idleTimer);
      clearTimeout(countTimer);
      stopImages?.();
      // PLAN 4.3: a snapshot when the tab closes.
      snapshot('close');
      if (session.focusedEditor?.view === view) session.focusedEditor = null;
      editorView = null;
      const s = saver;
      const v = view;
      if (s !== null) {
        // Save before letting go; the view's last state stays readable after destroy().
        if (session.focusedSaver === s) session.focusedSaver = null;
        void s.flushAndWait().finally(() => {
          s.dispose();
          session.saves.remove(s);
        });
      }
      v?.destroy();
    };
  });
</script>

<div class="note" class:plain>
  {#if plain}
    <div class="large-note" data-testid="large-note" role="note">{t.largeNote}</div>
  {/if}
  <div
    class="editor"
    bind:this={host}
    data-testid="editor"
    data-item={tab.itemId}
    data-mode={plain ? 'plain' : tab.mode}
  ></div>
</div>

<style>
  .note {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
  }
  .large-note {
    flex: none;
    padding: 4px 12px;
    background: var(--panel);
    border-bottom: 1px solid var(--border);
    color: var(--text-muted);
    font-family: var(--font-ui);
    font-size: 12px;
  }
  .editor {
    flex: 1;
    min-height: 0;
  }
  .editor :global(.cm-editor) {
    height: 100%;
  }
</style>
