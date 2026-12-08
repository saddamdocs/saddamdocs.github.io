<!--
  @component
  One open note: a CodeMirror editor in live preview or source mode (PLAN 4.2) and its saver
  (PLAN 6.2). Restores the tab's cursor and scroll position, reports edits, blur and Ctrl+S to the
  saver, follows the tab's mode (Ctrl+E), updates the word count, and, when it closes, saves before
  letting go. A note too long for the Markdown parser opens as plain text with a notice above it
  (PLAN 8, `isLargeNote`).

  An editor exists only while its tab shows. When the tab stops showing (another tab activated, or
  the tab moved to the other pane), the session keeps the editor's state with its undo history, and
  the next editor of that tab starts from it (PLAN 4.2). It first waits for the previous editor of
  the note to finish saving, so it never reads a text older than what that editor held.

  A file outside the vault (PLAN 4.23, M10f gate) is read from and saved to the file
  itself (`session.readText`, `session.textStore`); it keeps no snapshots, shows no vault images,
  takes no pasted images and keeps its name.

  The parent mounts one per showing tab and keys it by tab and note, so props never change under it.

  Talks to: `editor/setup.ts`, `editor/vaultImages.ts` (images in live preview),
  `editor/pasteImages.ts` (pasted and dropped images),
  `autosave/controller.ts`, `app/session.svelte.ts`, `editor/words.ts`.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import type { EditorView } from '@codemirror/view';
  import type { Session } from '../app/session.svelte.ts';
  import { NoteSaver } from '../autosave/controller.ts';
  import {
    createEditor,
    isLargeNote,
    keepEditorState,
    restoreScroll,
    setEditorMode,
  } from '../editor/setup.ts';
  import { imageHost } from '../editor/livePreview/images.ts';
  import { imagePasting } from '../editor/pasteImages.ts';
  import { redrawImagesOnChange, vaultImageHost } from '../editor/vaultImages.ts';
  import { countWords } from '../editor/words.ts';
  import { countCheckedTasks } from '../editor/tasks.ts';
  import { focusNoteTitle, noteTitle, noteTitleName, setNoteTitle } from '../editor/noteTitle.ts';
  import { editorContextMenu } from '../editor/contextMenu.ts';
  import { SNAPSHOT_IDLE_MS, WORD_COUNT_DELAY_MS } from '../config.ts';
  import { logEvent } from '../store/log.ts';
  import { openedFiles as openedText, status as t } from '../strings.ts';
  import { isExternal } from '../app/openFiles.ts';
  import type { Tab } from '../workspace/model.ts';

  interface Props {
    /** The running session. */
    session: Session;
    /** The tab this editor shows. */
    tab: Tab;
    /** The index of the pane it is in; the editor takes the keyboard focus only in the focused one. */
    pane: number;
  }
  let { session, tab, pane }: Props = $props();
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

  /** The name the title shows: the note's, or null while "Show note title" is off (PLAN 4.21). */
  let titleName = $derived(
    session.settings.showNoteTitle ? session.itemName(tab.itemId) || null : null,
  );

  // PLAN 4.21: a rename (here, in the tree or on another device) or the setting reaches
  // the title at once; the title keeps what is typed in it while it has the focus.
  $effect(() => {
    const name = titleName;
    const view = editorView;
    if (view !== null && noteTitleName(view.state) !== name) {
      view.dispatch({ effects: setNoteTitle.of(name) });
    }
  });

  $effect(() => {
    const element = host;
    if (element === undefined) return;
    const { id: tabId, itemId, cursor, scroll, top, gap, mode } = untrack(() => tab);
    const paneIndex = untrack(() => pane);
    /** A file outside the vault, read from and saved to the file itself. */
    const external = isExternal(itemId);
    let view: EditorView | null = null;
    let saver: NoteSaver | null = null;
    let closed = false;
    let editedSinceSnapshot = false;
    let idleTimer: ReturnType<typeof setTimeout> | undefined;
    let stopImages: (() => void) | null = null;
    let countTimer: ReturnType<typeof setTimeout> | undefined;

    /** Keeps a snapshot of the current text; the vault applies the 10-minute rule. */
    const snapshot = (reason: 'idle' | 'close'): void => {
      if (!editedSinceSnapshot || view === null || external) return;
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

    const open = async (): Promise<void> => {
      // The note's previous editor (this tab's, or the same tab in the other pane) saves first.
      const clean = await session.settled(itemId);
      const stored = (await session.readText(itemId)) ?? '';
      if (closed) return;
      const kept = session.takeTabState(tabId);
      // A kept editor whose last save failed holds edits the stored text lacks: keep them and save
      // again (PLAN 4.4). Otherwise the stored text is the truth, and is put into the kept editor.
      const keepLocal = !clean && kept !== undefined;
      const current = (): string => view?.state.doc.toString() ?? stored;
      const newSaver = new NoteSaver(itemId, session.textStore(itemId), current, (state) =>
        session.setNoteStatus(itemId, { save: state }),
      );
      saver = newSaver;
      plain = isLargeNote(stored);
      view = createEditor(
        element,
        keepLocal ? null : stored,
        cursor,
        plain ? 'plain' : mode,
        {
          onEdit: () => {
            newSaver.edit();
            // Counting a long note's words on every key would cost a frame (PLAN 8, typing
            // budget): the count follows once typing pauses.
            clearTimeout(countTimer);
            countTimer = setTimeout(() => {
              if (closed) return;
              session.setNoteStatus(itemId, {
                words: countWords(current()),
                // PLAN 4.20: the "Delete checked items" button follows.
                checked: view === null ? 0 : countCheckedTasks(view.state),
              });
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
          // PLAN 4.14: the text-colour button follows whether text is selected.
          onSelection: (selected) => session.setNoteStatus(itemId, { selected }),
        },
        [
          // A file outside the vault has no folder in the vault for its images.
          ...(external ? [] : [imageHost.of(vaultImageHost(session.vault, itemId))]),
          imagePasting((files) => {
            if (!external) return session.storePastedImages(itemId, files);
            session.notify(openedText.noImages);
            return Promise.resolve(null);
          }),
          // PLAN 4.18: Tamanduá's right-click menu; Shift+right-click keeps the browser's.
          editorContextMenu((target) => session.openEditorMenu(itemId, paneIndex, target)),
          noteTitle(
            {
              rename: (name) =>
                external ? Promise.resolve(openedText.keepsName) : session.rename(itemId, name),
              notify: (text) => session.notify(text),
            },
            untrack(() => titleName),
          ),
        ],
        kept,
      );
      session.editorOpened(itemId, tabId, view, newSaver);
      if (keepLocal) newSaver.edit();
      if (!external) stopImages = redrawImagesOnChange(view, session.vault, itemId);
      editorView = view;
      restoreScroll(view, { scroll, top, gap });
      session.setNoteStatus(itemId, {
        words: countWords(view.state.doc.toString()),
        selected: view.state.selection.ranges.some((r) => !r.empty),
      });
      // The checked tasks once the note is shown, off the path that draws it.
      clearTimeout(countTimer);
      countTimer = setTimeout(() => {
        if (!closed && view !== null)
          session.setNoteStatus(itemId, { checked: countCheckedTasks(view.state) });
      }, WORD_COUNT_DELAY_MS);
      // Only the focused pane's editor takes the focus; a note just created has its name field
      // focused in the tree, so the focus stays there, or in its title (PLAN 4.21).
      if (session.titleFocus === itemId) {
        session.titleFocus = null;
        if (!focusNoteTitle(view)) view.focus();
      } else if (session.renaming === null && session.workspace.focused === paneIndex) {
        view.focus();
      }

      // Sync writes a remote change straight to storage while no editor of the note is
      // registered (PLAN 6.3). One that landed between the read above and the registration would
      // leave this editor showing the older text, and the next keystroke would save over it. Now
      // that sync sees the editor, read once more and take such a change in, as sync would have.
      if (keepLocal || external) return;
      const loaded = view.state.doc.toString();
      const again = (await session.vault.readText(itemId)) ?? '';
      if (!closed && again !== stored && view.state.doc.toString() === loaded) {
        session.setEditorText(itemId, again);
      }
    };
    open().catch((error: unknown) =>
      session.notify(t.openFailed + (error instanceof Error ? error.message : String(error))),
    );

    return () => {
      closed = true;
      clearTimeout(idleTimer);
      clearTimeout(countTimer);
      stopImages?.();
      // PLAN 4.3: a snapshot when the tab closes.
      snapshot('close');
      editorView = null;
      const v = view;
      if (v !== null && saver !== null) {
        // Save before letting go; the view's last state stays readable after destroy().
        session.editorClosed(itemId, v, saver, () => keepEditorState(v));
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
