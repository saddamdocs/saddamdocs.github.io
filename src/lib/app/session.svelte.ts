/**
 * The running app's state and the actions the interface offers, in one place: the vault index, the
 * workspace, the settings, the open editors with each note's save state and word count, the
 * confirmation dialog, and which sidebar view shows.
 *
 * Open editors (PLAN 4.6): with the view split, two notes are open at once, one per pane. Each
 * mounted editor registers here under its note's id (a note is open in at most one tab), so sync
 * reaches an open note in either pane. An editor whose tab is not showing keeps its state here,
 * undo history included, until the tab closes (PLAN 4.2: "undo history is per tab and lasts until
 * the tab closes").
 *
 * Components read the `$state` fields and call the methods; they never write to the vault or the
 * workspace themselves. Each action reports a refusal or a failure to the user through the
 * snackbar (PLAN 10: no swallowed errors).
 *
 * Talks to: `vault/operations.ts`, `settings/store.ts`, `workspace/model.ts` and
 * `workspace/store.ts`, `autosave/controller.ts`, `calendar/today.svelte.ts`, `strings.ts`,
 * `config.ts`.
 */

import { reportLanguageFailures } from '../editor/codeLanguages.ts';
import { reportMathFailures } from '../math/katex.ts';
import { colorChanges } from '../editor/color.ts';
import { vaultImageHost } from '../editor/vaultImages.ts';
import type { NoteSaver, SaveRegistry } from '../autosave/controller.ts';
import type { PersistState } from '../store/persist.ts';
import { readNumber, writeState } from '../store/state.ts';
import { DAY_MS, reminderDue } from '../transfer/reminder.ts';
import { dateStamp, downloadBlob } from '../transfer/download.ts';
import { planExport, readExport } from '../transfer/exportZip.ts';
import { planImport, type ImportReport, type SourceFile } from '../transfer/importFiles.ts';
import { zip, unzip } from '../transfer/zip.ts';
import { exportName, nameKey, normalizeName, validateName } from '../vault/names.ts';
import {
  copyName,
  decodeText,
  earlierCopies,
  encodeText,
  EXTERNAL_PREFIX,
  isExternal,
  isMarkdownName,
  shownName,
  writeAccess,
  type LaunchHandle,
  type TextFormat,
} from './openFiles.ts';
import { EditorSelection, type EditorState, type TransactionSpec } from '@codemirror/state';
import type { MenuTarget } from '../editor/contextMenu.ts';
import { EditorView } from '@codemirror/view';
import { applyRemoteText } from '../editor/setup.ts';
import { openFind, openReplace } from '../editor/find.ts';
import { DEFAULT_MATCH_OPTIONS, type MatchOptions } from '../search/match.ts';
import { CALENDAR_YEARS, FONT_SIZE_STEP } from '../config.ts';
import { Today } from '../calendar/today.svelte.ts';
import type { ChipState, SyncDetails, SyncEngine, SyncNotice } from '../sync/engine.ts';
import { headingsOf, type Heading } from '../editor/outline.ts';
import { countWords } from '../editor/words.ts';
import { countCheckedTasks, deleteCheckedTasks } from '../editor/tasks.ts';
import { isolateHistory, undo } from '@codemirror/commands';
import { runCommand } from '../commands/registry.ts';
import { CLEAN, type SaveState } from '../autosave/machine.ts';
import {
  SEARCH_PREFILL_MAX,
  WORKSPACE_PROMPT_SAVE_MS,
  WORKSPACE_SAVE_DELAY_MS,
} from '../config.ts';
import { tick } from 'svelte';
import { DEFAULT_SETTINGS, RANGES, type Settings } from '../settings/schema.ts';
import type { SettingsStore } from '../settings/store.ts';
import { logEvent } from '../store/log.ts';
import {
  history as historyText,
  images as imagesText,
  notices as noticeText,
  openedFiles as openedText,
  transfer as transferText,
  printText,
  problems,
  settingsText,
  sidebar as sidebarText,
  syncText,
  tabs as tabText,
  textColor as textColorText,
} from '../strings.ts';
import type { ImportItem, OpProblem, OpResult, Vault } from '../vault/operations.ts';
import { ATTACHMENTS, planPaste } from '../vault/pasted.ts';
import { VaultIndex } from '../vault/tree.ts';
import { loadGuides } from '../vault/guides/index.ts';
import {
  activateTab,
  activeTab,
  closeMissing,
  closeSplit,
  CALENDAR_ID,
  closeTab,
  cycleTab,
  emptyWorkspace,
  focusPane,
  moveTab,
  openCalendar,
  openNote,
  rememberPosition,
  setTabMode,
  replaceItem,
  setExpanded,
  splitRight,
  type ScrollSpot,
  type Workspace,
} from '../workspace/model.ts';
import type { WorkspaceSaver } from '../workspace/store.ts';
import type { Notices, Snack } from './notices.svelte.ts';
import type { ShortcutAction } from './shortcuts.ts';

/** How notices write a time. */
const TIME_FORMAT = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' });

/** The sections of the Settings dialog (PLAN 4.13, 4.16). */
export type SettingsSection = 'appearance' | 'editor' | 'files' | 'data' | 'sync' | 'about';

/** A file outside the vault, as the interface shows it (PLAN 4.23, M10f gate). */
export interface ExternalInfo {
  /** The name shown: the file's, without its extension. */
  readonly name: string;
  /** The file's own name. */
  readonly fileName: string;
  /** Whether the app may write it, may ask to, or never can in this browser. */
  readonly access: 'granted' | 'ask' | 'none';
  /** Another program changed it since Tamanduá read or wrote it. */
  readonly changed: boolean;
  /** The banner was dismissed. */
  readonly dismissed: boolean;
}

/** Counts the files outside the vault opened in this page, for their ids. */
let externalCounter = 0;

/** The name of an error, for the log; never its message, which could hold a path. */
function errorName(error: unknown): string {
  return error instanceof Error || error instanceof DOMException ? error.name : 'Error';
}

/** What the status bar shows of an open note (PLAN 4.1). */
export interface NoteStatus {
  /** Its save state on this device. */
  readonly save: SaveState;
  /** Its word count. */
  readonly words: number;
  /** Whether text is selected in its editor (PLAN 4.14: the text-colour button needs some). */
  readonly selected: boolean;
  /** How many checked tasks it has (PLAN 4.20: "Delete checked items"). */
  readonly checked: number;
}

/** A mounted editor and the saver of its note. */
interface OpenEditor {
  readonly tabId: string;
  readonly view: EditorView;
  readonly saver: NoteSaver;
}

/** A question that needs a yes before a destructive action (PLAN 4.3). */
export interface Confirmation {
  readonly text: string;
  readonly confirmLabel: string;
  readonly run: () => void;
}

/** The running app. */
export class Session {
  /** The vault's index; replaced after every change. */
  index: VaultIndex = $state.raw(new VaultIndex([]));
  /** This device's workspace. */
  workspace: Workspace = $state.raw(emptyWorkspace());
  /** The synced settings. */
  settings: Settings = $state.raw({ ...DEFAULT_SETTINGS });
  /** Save state and word count of every open note, by note id (PLAN 4.1, status bar). */
  noteStatus: Record<string, NoteStatus> = $state.raw({});
  /** Whether the browser keeps this site's storage (PLAN 4.16); shown in Settings. */
  persistState: PersistState = $state('not-yet');
  /**
   * After "Move to a new key": the old key's `moved` marker is not written yet, because this
   * device's uploads under the new key had not finished (PLAN 6.3, step 4). Settings → Sync offers
   * to write it.
   */
  pendingMove = $state(false);
  /** The mounted editors, by note id: one per pane at most. */
  // eslint-disable-next-line svelte/prefer-svelte-reactivity -- bookkeeping, never drawn: no reactivity wanted
  private readonly editors = new Map<string, OpenEditor>();
  /**
   * The state of editors whose tab is open but not showing, by tab id, as `EditorState.toJSON`
   * with the undo history (PLAN 4.2). Dropped when the tab closes.
   */
  // eslint-disable-next-line svelte/prefer-svelte-reactivity -- bookkeeping, never drawn: no reactivity wanted
  private readonly tabStates = new Map<string, unknown>();
  /** Saves still running for editors that went away, by note id; true when the note ended clean. */
  // eslint-disable-next-line svelte/prefer-svelte-reactivity -- bookkeeping, never drawn: no reactivity wanted
  private readonly closing = new Map<string, Promise<boolean>>();
  /**
   * Raised for a note whose stored text changed outside its editor (image links rewritten by a
   * move, PLAN 4.3); the shell keys the editor on it, so the editor reloads the text.
   */
  textEpoch: Record<string, number> = $state({});
  /** This device's name, recorded on every change and in conflict copies (PLAN 4.13). */
  deviceName = $state('');
  /**
   * Notes whose merge made a conflict copy, with the copy's id (PLAN 4.5): the note shows a banner
   * offering "Open the other version" until dismissed. Kept for this session only.
   */
  conflicts: Record<string, string> = $state({});
  /** Today's date on this device, for the calendar and the week chip (PLAN 4.8). */
  readonly today = new Today();
  /** The year the Calendar tab shows (PLAN 4.8); opening the calendar sets the current year. */
  calendarYear: number = $state(this.today.current.year);
  /** The tab whose History view is open, or null (PLAN 4.3). */
  historyTab: string | null = $state(null);
  /** The section of the Settings dialog that is open, or null when it is closed. */
  settingsSection: SettingsSection | null = $state(null);
  /** The last export of the whole vault from this device, in ms, or null (PLAN 4.15). */
  lastExport: number | null = $state(null);
  /** The export reminder banner shows (PLAN 4.15). */
  reminder = $state(false);
  /** The summary of the last import, shown in a dialog, or null (PLAN 4.15). */
  importResult: { report: ImportReport; created: string[]; undone: boolean } | null = $state(null);
  /**
   * Files outside the vault open in tabs (PLAN 4.23, M10f gate), by their `ext:` ids: the
   * name shown, the file's name, whether the app may write it, whether another program changed it,
   * and whether the banner was dismissed. Listed in the sidebar while a tab shows them.
   */
  external: Record<string, ExternalInfo> = $state({});
  /** The handles of those files, with their format and last known change time; never drawn. */
  private readonly externalFiles: Record<
    string,
    { handle: LaunchHandle; format: TextFormat; lastModified: number | null }
  > = {};
  /** An export or import is running. */
  transferBusy = $state(false);
  /** Folder a new import lands in, chosen in Settings → Data or by "Import here". */
  importTarget = $state('');
  private snoozedUntil: number | null = null;
  /** The sync engine, when sync is on (PLAN 4.5). */
  // Raw state, so the Shell's focus, online and visibility listeners follow a new engine (a vault
  // started or resumed from Settings, a new key); never proxied, the engine is not drawn.
  sync: SyncEngine | null = $state.raw(null);
  /** The sync key of this device, for Settings → Sync; null when sync is off. */
  syncKey: string | null = $state(null);
  /** The sync chip (PLAN 4.5). */
  chip: ChipState = $state.raw({ kind: 'off' });
  /** The chip's details. */
  syncDetails: SyncDetails | null = $state.raw(null);
  confirmation: Confirmation | null = $state(null);
  /** What the sidebar shows below its buttons: search results replace the tree (PLAN 4.1). */
  sidebarView: 'tree' | 'trash' | 'search' | 'outline' = $state('tree');
  /** The all-notes search's query (PLAN 4.7); kept while the tree shows, for the next search. */
  searchQuery = $state('');
  /** The all-notes search's options. */
  searchOptions: MatchOptions = $state.raw({ ...DEFAULT_MATCH_OPTIONS });
  /** Raised to ask the search view to focus its field (Ctrl+Shift+F). */
  searchFocus = $state(0);
  /** The item whose name is being edited in the tree, or null. */
  renaming: string | null = $state(null);
  /**
   * A new note whose name is typed in its title, above its text, when its editor opens
   * (PLAN 4.21); null otherwise.
   */
  titleFocus: string | null = $state(null);
  /** The tab being dragged, or null; while set, the panes show where it can be dropped. */
  draggingTab: string | null = $state(null);
  /** The quick switcher is open (PLAN 4.6, Ctrl+O). */
  switcherOpen = $state(false);
  /**
   * The pane whose text-colour palette is open (PLAN 4.14), and whether it was opened from the
   * keyboard (then its focused swatch shows a focus ring at once); null when closed.
   */
  colorPalette: { readonly pane: number; readonly keyboard: boolean } | null = $state(null);
  /**
   * The right-click menu open in a note (PLAN 4.18): its pane, and where it opened and
   * what it acts on (`editor/contextMenu.ts`); null when closed.
   */
  editorMenu: (MenuTarget & { readonly pane: number; readonly itemId: string }) | null =
    $state(null);
  /** A match to select once its note's editor is ready (a click on a search result). */
  private pendingReveal: { itemId: string; from: number; to: number } | null = null;

  /**
   * @param vault - The loaded vault.
   * @param settingsStore - The loaded settings.
   * @param wsSaver - Saves the workspace.
   * @param saves - The savers of the open notes.
   * @param workspace - The workspace restored from storage.
   * @param notices - The snackbar.
   */
  constructor(
    readonly vault: Vault,
    readonly settingsStore: SettingsStore,
    private readonly wsSaver: WorkspaceSaver,
    readonly saves: SaveRegistry,
    workspace: Workspace,
    readonly notices: Notices,
    private readonly device: { name: string } = { name: '' },
  ) {
    this.deviceName = device.name;
    this.index = vault.index;
    this.settings = settingsStore.current;
    // PLAN 4.6: a tab whose note no longer exists is skipped silently on start-up.
    this.workspace = closeMissing(
      workspace,
      // A file outside the vault was open in the last session only: its tab goes too.
      (id) => vault.index.isLive(id),
      (id) => exists(vault.index, id),
    ).workspace;
    vault.subscribe((change) => {
      this.index = vault.index;
      this.updateReminder();
      const before = this.workspace;
      const { workspace: next, closed } = closeMissing(
        this.workspace,
        (id) => this.index.isLive(id) || this.external[id] !== undefined,
        (id) => exists(this.index, id),
      );
      if (
        closed.length > 0 ||
        next.expanded.length !== this.workspace.expanded.length ||
        next.selected !== this.workspace.selected
      ) {
        this.setWorkspace(next);
      }
      if (change.origin === 'remote' && closed.length > 0) this.closedElsewhere(closed, before);
    });
    settingsStore.subscribe((s) => (this.settings = s));
    reportLanguageFailures((language, errorName) => {
      void logEvent(vault.db, 'warn', 'code-language-load-failed', `${language} ${errorName}`);
    });
    reportMathFailures((code, errorName) => {
      void logEvent(vault.db, 'warn', code, errorName);
    });
  }

  /**
   * Replaces the workspace and schedules its save.
   *
   * @param ws - The new workspace.
   */
  setWorkspace(ws: Workspace): void {
    this.workspace = ws;
    // A closed tab's kept editor state goes with it (PLAN 4.2: undo lasts until the tab closes).
    if (this.tabStates.size > 0) {
      // eslint-disable-next-line svelte/prefer-svelte-reactivity -- a local lookup, never drawn
      const open = new Set(ws.panes.flatMap((p) => p.tabs.map((t) => t.id)));
      for (const id of this.tabStates.keys()) if (!open.has(id)) this.tabStates.delete(id);
    }
    // A file outside the vault is listed only while a tab shows it (Felipe, M10f gate).
    if (Object.keys(this.external).length > 0) this.forgetClosedFiles(ws);
    // Tabs and folders change rarely and matter on the next start: write them almost at once.
    this.wsSaver.schedule(ws, WORKSPACE_PROMPT_SAVE_MS);
  }

  /**
   * Writes the workspace now, for example when the page is hidden or closed.
   *
   * @returns Resolves when written.
   */
  flushWorkspace(): Promise<void> {
    return this.wsSaver.flush();
  }

  /**
   * Shows a notice in the snackbar.
   *
   * @param text - The notice.
   * @param action - An optional button, such as Undo, offered for the Undo time.
   */
  notify(text: string, action?: Snack['action']): void {
    this.notices.notify(text, action);
  }

  /** Shows why an operation was refused. */
  private refuse(problem: OpProblem): void {
    this.notify(problems[problem]);
  }

  /** Reports an unexpected failure to the user and the log (PLAN 10). */
  private fail(code: string, error: unknown): void {
    const name = error instanceof Error ? error.name : 'Error';
    void logEvent(this.vault.db, 'error', code, name);
    this.notify(
      noticeText.operationFailed + (error instanceof Error ? error.message : String(error)),
    );
  }

  /** Runs an operation, turning a refusal or a failure into a notice. */
  private async attempt<T>(code: string, op: () => Promise<OpResult<T>>): Promise<T | null> {
    try {
      const result = await op();
      if (!result.ok) {
        this.refuse(result.problem);
        return null;
      }
      return result.value;
    } catch (error) {
      this.fail(code, error);
      return null;
    }
  }

  /** The folder new items go into: the selected folder, the selected note's folder, or the root. */
  private targetFolder(): string {
    const selected =
      this.workspace.selected === null ? undefined : this.index.get(this.workspace.selected);
    if (selected === undefined || !this.index.isLive(selected.id)) return '';
    return selected.kind === 'folder' ? selected.id : this.index.parentOf(selected);
  }

  /**
   * Opens a note in the focused pane (PLAN 4.6).
   *
   * @param itemId - The note.
   * @param newTab - Open in a new tab.
   */
  open(itemId: string, newTab = false): void {
    this.setWorkspace(
      openNote(this.workspace, itemId, {
        newTab: newTab !== this.settings.alwaysOpenInNewTab,
        mode: this.settings.newTabMode,
      }),
    );
  }

  /**
   * Selects a tree row.
   *
   * @param itemId - The item, or null to clear.
   */
  select(itemId: string | null): void {
    this.setWorkspace({ ...this.workspace, selected: itemId });
  }

  /**
   * Expands or collapses a folder.
   *
   * @param folderId - The folder.
   * @param open - True to expand; toggles when omitted.
   */
  toggleFolder(folderId: string, open?: boolean): void {
    const isOpen = this.workspace.expanded.includes(folderId);
    this.setWorkspace(setExpanded(this.workspace, folderId, open ?? !isOpen));
  }

  /**
   * Creates a note in the target folder, opens it, and starts editing its name (PLAN 4.3): in its
   * title, with "Untitled" selected, while "Show note title" is on (PLAN 4.21); in the
   * tree otherwise.
   *
   * @param parent - A folder id; the selection decides when omitted.
   * @param newTab - Open it in a new tab of the focused pane (the tab bar's new-note button).
   */
  async newNote(parent?: string, newTab = false): Promise<void> {
    const folder = parent ?? this.targetFolder();
    const note = await this.attempt('create-note-failed', () => this.vault.createNote(folder));
    if (note === null) return;
    let ws = folder === '' ? this.workspace : setExpanded(this.workspace, folder, true);
    ws = openNote(ws, note.id, { mode: this.settings.newTabMode, newTab });
    if (this.settings.showNoteTitle) {
      // The name is typed in the title; a collapsed sidebar stays collapsed (PLAN 4.22).
      this.setWorkspace(ws);
      this.titleFocus = note.id;
      return;
    }
    // The name is typed in the tree (Alt+N works with the sidebar collapsed too).
    ws = { ...ws, sidebarVisible: true };
    this.setWorkspace(ws);
    this.sidebarView = 'tree';
    this.renaming = note.id;
  }

  /**
   * Creates a note with a given name at the top of the vault and opens it (PLAN 4.6: the quick
   * switcher creates a note when nothing matches). The name follows the rules of PLAN 4.3.
   *
   * @param typed - The name as typed; spaces around it are dropped.
   * @param newTab - Open it in a new tab (Ctrl+Enter).
   * @returns The reason the name was refused, or null when the note was created.
   */
  async createNamedNote(typed: string, newTab: boolean): Promise<string | null> {
    const name = normalizeName(typed.trim());
    const problem = validateName(name, 'note', this.index.liveChildren(''));
    if (problem !== null) return problems[problem];
    const note = await this.attempt('create-note-failed', () => this.vault.createNote('', name));
    if (note === null) return null;
    this.setWorkspace(
      openNote(this.workspace, note.id, {
        mode: this.settings.newTabMode,
        newTab: newTab !== this.settings.alwaysOpenInNewTab,
      }),
    );
    return null;
  }

  /**
   * Settings → About → "Add the guide notes" (PLAN 7, M11): restores the guides from the Trash or
   * creates them again as needed (`Vault.addGuides`), then opens both in new tabs of the focused
   * pane, the manual in front, and closes Settings.
   *
   * @returns Resolves when they are open; a failure is reported in the snackbar.
   */
  async addGuideNotes(): Promise<void> {
    let ids: string[];
    try {
      ids = await this.vault.addGuides(await loadGuides());
    } catch (error) {
      this.fail('add-guides-failed', error);
      return;
    }
    let ws = this.workspace;
    for (const id of [...ids].reverse())
      ws = openNote(ws, id, { mode: this.settings.newTabMode, newTab: true });
    this.setWorkspace(ws);
    this.settingsSection = null;
  }

  /** Opens the quick switcher (PLAN 4.6, Ctrl+O). */
  openSwitcher(): void {
    this.switcherOpen = true;
  }

  /**
   * Creates a folder in the target folder and starts editing its name.
   *
   * @param parent - A folder id; the selection decides when omitted.
   */
  async newFolder(parent?: string): Promise<void> {
    const target = parent ?? this.targetFolder();
    const folder = await this.attempt('create-folder-failed', () =>
      this.vault.createFolder(target),
    );
    if (folder === null) return;
    const ws = target === '' ? this.workspace : setExpanded(this.workspace, target, true);
    this.setWorkspace({ ...ws, selected: folder.id });
    this.sidebarView = 'tree';
    this.renaming = folder.id;
  }

  /**
   * Renames an item.
   *
   * @param itemId - The item.
   * @param name - The new name as typed.
   * @returns The reason it was refused, or null when renamed.
   */
  async rename(itemId: string, name: string): Promise<string | null> {
    try {
      const result = await this.vault.rename(itemId, name);
      return result.ok ? null : problems[result.problem];
    } catch (error) {
      this.fail('rename-failed', error);
      return null;
    }
  }

  /**
   * Moves an item to the Trash, closes the tabs it hid, and offers Undo for 5 s (PLAN 4.3).
   *
   * @param itemId - The item.
   */
  async delete(itemId: string): Promise<void> {
    const item = this.index.get(itemId);
    if (item === undefined) return;
    await this.flushOpenNotes();
    const before = this.workspace;
    const token = await this.attempt('delete-failed', () => this.vault.delete(itemId));
    if (token === null) return;
    this.notify(noticeText.movedToTrash(item.name), {
      label: noticeText.undo,
      run: () => {
        this.notices.dismiss();
        void this.vault.undo(token).then(
          // Undo reopens the tabs the deletion closed (PLAN 4.3, "Edge cases").
          () =>
            this.setWorkspace({
              ...this.workspace,
              panes: before.panes,
              focused: before.focused,
            }),
          (error: unknown) => this.fail('undo-failed', error),
        );
      },
    });
  }

  /**
   * Another device deleted notes open here, directly or with a folder (PLAN 4.5): their tabs have
   * closed, and the snackbar says so. While the note is only in the Trash, Undo restores the entry
   * that hid it and reopens the tabs.
   *
   * @param closed - The tabs that closed.
   * @param before - The workspace before they closed.
   */
  private closedElsewhere(closed: readonly { itemId: string }[], before: Workspace): void {
    const first = closed[0];
    const item = first === undefined ? undefined : this.index.get(first.itemId);
    if (first === undefined || item === undefined) return;
    if (item.gone) {
      this.notify(noticeText.deletedElsewhere(item.name));
      return;
    }
    // The Trash entry that hides it: the note itself, or the outermost deleted folder above it.
    const deletedAbove = this.index.ancestors(item.id).filter((a) => a.deleted);
    const entry = deletedAbove.at(-1) ?? item;
    this.notify(noticeText.deletedElsewhere(item.name), {
      label: noticeText.undo,
      run: () => {
        this.notices.dismiss();
        void this.vault.restore(entry.id).then(
          () =>
            this.setWorkspace({ ...this.workspace, panes: before.panes, focused: before.focused }),
          (error: unknown) => this.fail('undo-failed', error),
        );
      },
    });
  }

  /**
   * Moves an item into a folder, with Undo (PLAN 4.3).
   *
   * @param itemId - The item.
   * @param parent - The target folder, or `""` for the root.
   */
  async move(itemId: string, parent: string): Promise<void> {
    const item = this.index.get(itemId);
    if (item === undefined || this.index.parentOf(item) === parent) return;
    await this.flushOpenNotes();
    const token = await this.attempt('move-failed', () => this.vault.move(itemId, parent));
    if (token === null) return;
    this.reloadTexts(token.rewritten);
    if (parent !== '') this.setWorkspace(setExpanded(this.workspace, parent, true));
    this.notify(noticeText.moved(item.name), {
      label: noticeText.undo,
      run: () => {
        this.notices.dismiss();
        void this.flushOpenNotes()
          .then(() => this.vault.undo(token))
          .then((rewritten) => this.reloadTexts(rewritten))
          .catch((error: unknown) => this.fail('undo-failed', error));
      },
    });
  }

  /**
   * Duplicates a note and selects the copy.
   *
   * @param itemId - The note.
   */
  async duplicate(itemId: string): Promise<void> {
    await this.flushOpenNotes();
    const copy = await this.attempt('duplicate-failed', () => this.vault.duplicate(itemId));
    if (copy !== null) this.select(copy.id);
  }

  /**
   * Copies an item's path to the clipboard.
   *
   * @param itemId - The item.
   */
  async copyPath(itemId: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.index.path(itemId));
      this.notify(sidebarText.pathCopied);
    } catch (error) {
      this.fail('copy-path-failed', error);
    }
  }

  /**
   * Restores an item from the Trash.
   *
   * @param itemId - The item.
   */
  async restore(itemId: string): Promise<void> {
    const restored = await this.attempt('restore-failed', () => this.vault.restore(itemId));
    if (restored !== null) this.notify(noticeText.restored(restored.name));
  }

  /**
   * Deletes an item forever, after confirming when the setting asks for it (PLAN 4.3).
   *
   * @param itemId - An item in the Trash.
   */
  deleteForever(itemId: string): void {
    const item = this.index.get(itemId);
    if (item === undefined) return;
    const run = (): void => {
      this.vault.deleteForever([itemId]).then(
        (n) => this.notify(noticeText.deletedForever(n)),
        (error: unknown) => this.fail('delete-forever-failed', error),
      );
    };
    this.confirmFirst(noticeText.confirmDeleteForever(item.name), sidebarText.deleteForever, run);
  }

  /** Empties the Trash, after confirming when the setting asks for it. */
  emptyTrash(): void {
    const run = (): void => {
      this.vault.emptyTrash().then(
        (n) => this.notify(noticeText.deletedForever(n)),
        (error: unknown) => this.fail('empty-trash-failed', error),
      );
    };
    this.confirmFirst(noticeText.confirmEmptyTrash, sidebarText.emptyTrash, run);
  }

  /** Asks first when "Confirm before deleting forever" is on. */
  private confirmFirst(text: string, confirmLabel: string, run: () => void): void {
    if (!this.settings.confirmDeleteForever) {
      run();
      return;
    }
    this.confirmation = {
      text,
      confirmLabel,
      run: () => {
        this.confirmation = null;
        run();
      },
    };
  }

  /**
   * Makes open editors of these notes reload their text from storage.
   *
   * @param ids - Notes whose stored text changed outside their editor.
   */
  reloadTexts(ids: readonly string[]): void {
    if (ids.length === 0) return;
    const next = { ...this.textEpoch };
    for (const id of ids) next[id] = (next[id] ?? 0) + 1;
    this.textEpoch = next;
  }

  /**
   * Opens the History view of a tab (PLAN 4.3).
   *
   * @param tabId - The tab.
   */
  openHistory(tabId: string): void {
    this.historyTab = tabId;
  }

  /** Closes the History view. */
  closeHistory(): void {
    this.historyTab = null;
  }

  /**
   * Restores a snapshot into the open note as one ordinary edit, so Ctrl+Z undoes it and it saves
   * (and, from M3a, syncs) like typing (PLAN 4.3). The current text is snapshotted first.
   *
   * @param itemId - The note.
   * @param text - The snapshot's text.
   * @param time - When the snapshot was taken, in ms, for the notice.
   */
  async restoreSnapshot(itemId: string, text: string, time: number): Promise<void> {
    const editor = this.editors.get(itemId);
    if (editor === undefined) return;
    try {
      await this.vault.snapshot(itemId, editor.view.state.doc.toString(), 'restore', true);
      editor.view.dispatch({
        changes: { from: 0, to: editor.view.state.doc.length, insert: text },
        userEvent: 'input.restore',
      });
      this.notify(historyText.restored(TIME_FORMAT.format(time)));
    } catch (error) {
      this.fail('restore-snapshot-failed', error);
    }
  }

  /**
   * Opens the Calendar tab on the current year (PLAN 4.8: the sidebar button, the week chip, Alt+C),
   * or focuses it when it is open.
   */
  openCalendar(): void {
    this.today.refresh();
    this.calendarYear = this.today.current.year;
    this.setWorkspace(openCalendar(this.workspace));
  }

  /**
   * Shows a year in the Calendar tab, within `CALENDAR_YEARS`.
   *
   * @param year - The year.
   */
  showCalendarYear(year: number): void {
    const [min, max] = CALENDAR_YEARS;
    this.calendarYear = Math.min(max, Math.max(min, Math.round(year)));
  }

  /**
   * Records that the calendar's code could not be loaded (PLAN 10: no swallowed errors); the tab
   * says so itself. The log gets the error's name only.
   *
   * @param error - What the import rejected with.
   */
  reportCalendarFailure(error: unknown): void {
    void logEvent(
      this.vault.db,
      'error',
      'calendar-load-failed',
      error instanceof Error ? error.name : 'Error',
    );
  }

  /**
   * Opens the Settings dialog.
   *
   * @param section - The section to show.
   */
  openSettings(section: SettingsSection = 'appearance'): void {
    this.settingsSection = section;
  }

  /**
   * Changes synced settings (PLAN 4.9, 4.13). They apply at once; the save follows, and a failed
   * save is logged and reported in the snackbar (the change stays for this session).
   *
   * @param patch - The settings to change.
   */
  changeSettings(patch: Partial<Settings>): void {
    this.settingsStore.update(patch).catch((error: unknown) => {
      void logEvent(
        this.vault.db,
        'error',
        'settings-save-failed',
        error instanceof Error ? error.name : 'Error',
      );
      this.notify(settingsText.saveFailed);
    });
  }

  /**
   * Steps the font size (Alt+= and Alt+-, PLAN 4.12) within its range, or resets it (Alt+0).
   *
   * @param direction - 1 larger, -1 smaller, 0 back to the default.
   */
  stepFontSize(direction: 1 | -1 | 0): void {
    const [min, max] = RANGES.fontSize;
    const size =
      direction === 0
        ? DEFAULT_SETTINGS.fontSize
        : Math.min(max, Math.max(min, this.settings.fontSize + direction * FONT_SIZE_STEP));
    if (size !== this.settings.fontSize) this.changeSettings({ fontSize: size });
  }

  /**
   * Reads the export facts from storage and decides whether the reminder shows. Called at start.
   *
   * @returns Resolves when read.
   */
  async loadExportState(): Promise<void> {
    this.lastExport = await readNumber(this.vault.db, 'lastExport');
    this.snoozedUntil = await readNumber(this.vault.db, 'exportSnoozedUntil');
    this.updateReminder();
  }

  /** Recomputes the reminder from the vault and the export facts (PLAN 4.15). */
  private updateReminder(): void {
    let lastChange = 0;
    let noteCount = 0;
    for (const item of this.index.byId.values()) {
      if (item.kind === 'settings') continue;
      lastChange = Math.max(lastChange, item.updated);
      if (item.kind === 'note' && this.index.isLive(item.id)) noteCount += 1;
    }
    this.reminder = reminderDue({
      now: Date.now(),
      lastExport: this.lastExport,
      snoozedUntil: this.snoozedUntil,
      lastChange,
      noteCount,
      days: this.settings.exportReminderDays,
    });
  }

  /** "Later" on the reminder: waits a day (PLAN 4.15). */
  async snoozeReminder(): Promise<void> {
    const until = Date.now() + DAY_MS;
    try {
      // Hide only once stored: a reload right after "Later" must not bring the banner back.
      await writeState(this.vault.db, 'exportSnoozedUntil', until);
      this.snoozedUntil = until;
      this.reminder = false;
    } catch (error) {
      this.fail('snooze-failed', error);
    }
  }

  /**
   * "Download as .md" (PLAN 4.15): one note as a `.md` file, byte for byte its text.
   *
   * @param itemId - The note.
   */
  async downloadNote(itemId: string): Promise<void> {
    const item = this.index.get(itemId);
    if (item?.kind !== 'note') return;
    try {
      await this.flushOpenNotes();
      const text = (await this.vault.readText(itemId)) ?? '';
      downloadBlob(
        exportName(item.name, 'note'),
        new Blob([text], { type: 'text/markdown;charset=utf-8' }),
      );
    } catch (error) {
      this.fail('download-failed', error);
    }
  }

  /**
   * Exports the whole vault, or one folder, as a `.zip` of plain Markdown (PLAN 4.15).
   *
   * @param folderId - A folder to export, or `""` for the whole vault.
   * @param includeTrash - Put the Trash under `.trash/` (whole vault only).
   */
  async exportZip(folderId = '', includeTrash = false): Promise<void> {
    if (this.transferBusy) return;
    this.transferBusy = true;
    try {
      await this.flushOpenNotes();
      const plan = planExport(this.index, folderId, includeTrash && folderId === '');
      const { entries, missing } = await readExport(this.vault, plan);
      const archive = await zip(entries);
      const folder = folderId === '' ? undefined : this.index.get(folderId);
      const name =
        folder === undefined ? `tamandua-${dateStamp()}.zip` : `${folder.name}-${dateStamp()}.zip`;
      downloadBlob(name, new Blob([archive], { type: 'application/zip' }));
      if (folderId === '') {
        this.lastExport = Date.now();
        await writeState(this.vault.db, 'lastExport', this.lastExport);
        this.updateReminder();
      }
      this.notify(
        missing.length === 0
          ? transferText.exported(name)
          : transferText.exportedMissing(name, missing.length),
      );
    } catch (error) {
      this.fail('export-failed', error);
    } finally {
      this.transferBusy = false;
    }
  }

  /**
   * Imports picked files (PLAN 4.15): loose `.md` files and images land in the target folder; a
   * `.zip` is opened and its top level lands there; files from a folder pick keep their paths.
   *
   * @param sources - Files with their paths, from a folder pick, or plain files.
   * @param zips - Picked `.zip` files, to open.
   * @param target - The folder the import lands in, or `""` for the root.
   */
  async importSources(sources: SourceFile[], zips: readonly File[], target: string): Promise<void> {
    if (this.transferBusy) return;
    this.transferBusy = true;
    try {
      const all = [...sources];
      for (const file of zips) {
        const entries = await unzip(new Uint8Array(await file.arrayBuffer()));
        for (const [path, bytes] of Object.entries(entries)) all.push({ path, bytes });
      }
      const folder = this.index.isLive(target) ? target : '';
      const plan = planImport(all, this.index, folder);
      const ids = await this.vault.importItems(folder, plan.items);
      const created = ids.filter((_id, i) => plan.items[i]?.parent === -1);
      if (folder !== '') this.setWorkspace(setExpanded(this.workspace, folder, true));
      this.importResult = { report: plan.report, created, undone: false };
    } catch (error) {
      this.fail('import-failed', error);
    } finally {
      this.transferBusy = false;
    }
  }

  /**
   * Stores images pasted or dropped into a note (PLAN 4.2, 4.13) and returns the links to insert.
   * The files and the `attachments` folder, when it must be made, are created in one transaction,
   * marked for upload like any new item. A file that is not an image, or is over 7 MB, refuses the
   * whole paste with a message; nothing is stored.
   *
   * @param noteId - The note being edited.
   * @param files - The pasted or dropped files.
   * @returns The link paths, in order, or null when nothing was stored.
   */
  async storePastedImages(noteId: string, files: readonly File[]): Promise<string[] | null> {
    const plan = planPaste(this.index, noteId, this.settings.pastedImagesTo, files, Date.now());
    if (!plan.ok) {
      this.notify(
        plan.problem === 'too-large' ? imagesText.tooLarge(plan.name) : imagesText.notAnImage,
      );
      return null;
    }
    try {
      const items: ImportItem[] = [];
      if (plan.folder === null) items.push({ kind: 'folder', name: ATTACHMENTS, parent: -1 });
      const parent = plan.folder === null ? 0 : -1;
      for (const image of plan.images) {
        const file = files[image.index];
        if (file === undefined) continue;
        const bytes = new Uint8Array(await file.arrayBuffer());
        items.push({ kind: 'file', name: image.name, parent, bytes, mime: image.mime });
      }
      await this.vault.importItems(plan.folder ?? plan.parent, items);
      return plan.images.map((image) => image.link);
    } catch (error) {
      const name = error instanceof Error ? error.name : 'Error';
      void logEvent(this.vault.db, 'error', 'paste-image-failed', name);
      this.notify(imagesText.pasteFailed);
      return null;
    }
  }

  /**
   * Opens `.md` files from the computer as themselves, outside the vault (PLAN 4.23, as
   * Felipe changed it at the M10f gate): each opens in a new tab, its changes are saved to the
   * file, and the sidebar lists it under "Outside the vault" while its tab is open. A file already
   * open has its tab brought to the front. Files that are not UTF-8 Markdown are listed in the
   * snackbar. Only counts are logged, never names or text.
   *
   * @param handles - The files, as `launchQueue` delivers them.
   * @returns Resolves when the files are open.
   */
  async openFiles(handles: readonly LaunchHandle[]): Promise<void> {
    const skipped: string[] = [];
    let ws = this.workspace;
    let opened = 0;
    for (const handle of handles) {
      if (handle.kind !== 'file' || handle.getFile === undefined || !isMarkdownName(handle.name)) {
        skipped.push(handle.name);
        continue;
      }
      const known = await this.externalOf(handle);
      if (known !== null) {
        ws = openNote(ws, known, { newTab: true, mode: this.settings.newTabMode });
        opened += 1;
        continue;
      }
      let decoded: ReturnType<typeof decodeText>;
      let lastModified = 0;
      try {
        const file = await handle.getFile();
        lastModified = file.lastModified;
        decoded = decodeText(new Uint8Array(await file.arrayBuffer()));
      } catch {
        decoded = null;
      }
      if (decoded === null) {
        skipped.push(handle.name);
        continue;
      }
      externalCounter += 1;
      const id = `${EXTERNAL_PREFIX}${Date.now().toString(36)}${String(externalCounter)}`;
      this.externalFiles[id] = { handle, format: decoded.format, lastModified };
      this.external = {
        ...this.external,
        [id]: {
          name: shownName(handle.name),
          fileName: handle.name,
          access: await writeAccess(handle),
          changed: false,
          dismissed: false,
        },
      };
      ws = openNote(ws, id, { newTab: true, mode: this.settings.newTabMode });
      opened += 1;
    }
    if (opened > 0) this.setWorkspace(ws);
    void logEvent(
      this.vault.db,
      'info',
      'files-opened',
      `${String(opened)} opened, ${String(skipped.length)} skipped`,
    );
    if (skipped.length > 0) this.notify(openedText.skipped(skipped.length, skipped.join(', ')));
  }

  /** The id of a file outside the vault that is already open, or null. */
  private async externalOf(handle: LaunchHandle): Promise<string | null> {
    for (const [id, entry] of Object.entries(this.externalFiles)) {
      try {
        if (entry.handle === handle || (await entry.handle.isSameEntry?.(handle)) === true) {
          return id;
        }
      } catch {
        // A handle that cannot be compared is another file.
      }
    }
    return null;
  }

  /**
   * The name a tab, the window title and the status bar show for an item: a note's, a file
   * outside the vault's (without its extension), or ''.
   *
   * @param itemId - A tab's item.
   * @returns The name.
   */
  itemName(itemId: string): string {
    return this.external[itemId]?.name ?? this.index.get(itemId)?.name ?? '';
  }

  /**
   * Whether a tab shows text: a note of the vault, or a file outside it.
   *
   * @param itemId - A tab's item.
   * @returns True for text.
   */
  isText(itemId: string): boolean {
    return this.external[itemId] !== undefined || this.index.get(itemId)?.kind === 'note';
  }

  /**
   * The text of a note, or of a file outside the vault, as stored now.
   *
   * @param itemId - The note or file.
   * @returns The text, or null when there is none.
   */
  async readText(itemId: string): Promise<string | null> {
    const entry = this.externalFiles[itemId];
    if (entry === undefined) return this.vault.readText(itemId);
    const file = await entry.handle.getFile?.();
    if (file === undefined) return null;
    const decoded = decodeText(new Uint8Array(await file.arrayBuffer()));
    if (decoded === null) return null;
    entry.format = decoded.format;
    entry.lastModified = file.lastModified;
    return decoded.text;
  }

  /**
   * Where a note's saver writes (PLAN 6.2): the vault, or the file itself for a file outside the
   * vault.
   *
   * @param itemId - The note or file.
   * @returns What the saver needs.
   */
  textStore(itemId: string): Pick<Vault, 'saveText' | 'db'> {
    if (!isExternal(itemId)) return this.vault;
    return { db: this.vault.db, saveText: (id, text) => this.writeExternal(id, text) };
  }

  /**
   * Writes a file outside the vault: refused while the app may not write it, or when another
   * program changed it since it was read or written here; the banner then says what to do.
   */
  private async writeExternal(id: string, text: string): Promise<boolean> {
    const entry = this.externalFiles[id];
    const info = this.external[id];
    if (entry === undefined || info === undefined) throw new DOMException('Gone', 'NotFoundError');
    if (info.access !== 'granted' || entry.handle.createWritable === undefined) {
      throw new DOMException('No permission to write', 'NotAllowedError');
    }
    const before = await entry.handle.getFile?.();
    if (
      before !== undefined &&
      entry.lastModified !== null &&
      before.lastModified !== entry.lastModified
    ) {
      this.external = { ...this.external, [id]: { ...info, changed: true } };
      throw new DOMException('Changed by another program', 'InvalidStateError');
    }
    const writable = await entry.handle.createWritable();
    await writable.write(encodeText(text, entry.format));
    await writable.close();
    entry.lastModified = (await entry.handle.getFile?.())?.lastModified ?? null;
    return true;
  }

  /**
   * "Allow saving": asks for permission to write a file outside the vault, then saves it.
   *
   * @param id - The file.
   * @returns Resolves when answered.
   */
  async allowSaving(id: string): Promise<void> {
    const entry = this.externalFiles[id];
    const info = this.external[id];
    if (entry === undefined || info === undefined) return;
    let state: PermissionState = 'denied';
    try {
      state = (await entry.handle.requestPermission?.({ mode: 'readwrite' })) ?? 'granted';
    } catch (error) {
      void logEvent(this.vault.db, 'warn', 'file-permission-failed', errorName(error));
    }
    const access = state === 'granted' ? 'granted' : 'ask';
    this.external = { ...this.external, [id]: { ...info, access } };
    if (access === 'granted') this.saverOf(id)?.flush();
  }

  /**
   * "Overwrite the file": writes the text here over another program's change.
   *
   * @param id - The file.
   */
  overwriteExternal(id: string): void {
    const entry = this.externalFiles[id];
    const info = this.external[id];
    if (entry === undefined || info === undefined) return;
    entry.lastModified = null;
    this.external = { ...this.external, [id]: { ...info, changed: false } };
    const saver = this.saverOf(id);
    saver?.edit();
    saver?.flush();
  }

  /**
   * Hides the banner of a file outside the vault while nothing needs an answer.
   *
   * @param id - The file.
   */
  dismissExternal(id: string): void {
    const info = this.external[id];
    if (info !== undefined)
      this.external = { ...this.external, [id]: { ...info, dismissed: true } };
  }

  /**
   * "Make a copy in the vault": the text as it is in the editor becomes a note in "Opened files" at
   * the vault's top, made if missing, and the file's tabs show the copy from then on; the file on
   * the computer no longer changes. A copy already there with the same name and text is reused.
   *
   * @param id - The file.
   * @returns Resolves when the tabs show the copy, or the failure was reported.
   */
  async copyExternal(id: string): Promise<void> {
    const info = this.external[id];
    if (info === undefined) return;
    try {
      const text = this.editorText(id) ?? (await this.readText(id)) ?? '';
      const folderKey = nameKey(openedText.folder);
      const folder = this.index
        .liveChildren('')
        .find((c) => c.kind === 'folder' && nameKey(c.name) === folderKey);
      const siblings = folder === undefined ? [] : this.index.liveChildren(folder.id);
      let noteId: string | null = null;
      for (const candidate of earlierCopies(info.name, siblings)) {
        const existing = this.editorText(candidate) ?? (await this.vault.readText(candidate));
        if (existing === text) {
          noteId = candidate;
          break;
        }
      }
      if (noteId === null) {
        const items: ImportItem[] = [];
        if (folder === undefined)
          items.push({ kind: 'folder', name: openedText.folder, parent: -1 });
        const name = copyName(info.name, siblings);
        items.push({ kind: 'note', name, parent: folder === undefined ? 0 : -1, text });
        const ids = await this.vault.importItems(folder?.id ?? '', items);
        noteId = ids[ids.length - 1] ?? null;
      }
      if (noteId === null) return;
      // Whatever the file's editor still holds goes to the file before the tabs move on.
      await this.saverOf(id)?.flushAndWait();
      const folderId = this.index.get(noteId)?.parent ?? '';
      let ws = replaceItem(this.workspace, id, noteId);
      if (folderId !== '') ws = setExpanded(ws, folderId, true);
      this.setWorkspace(ws);
      this.notify(openedText.copied(this.index.get(noteId)?.name ?? info.name));
    } catch (error) {
      void logEvent(this.vault.db, 'error', 'copy-file-failed', errorName(error));
      this.notify(openedText.copyFailed);
    }
  }

  /** Forgets the files outside the vault that no tab shows, once their last save is done. */
  private forgetClosedFiles(ws: Workspace): void {
    // eslint-disable-next-line svelte/prefer-svelte-reactivity -- a local lookup, never drawn
    const shown = new Set(ws.panes.flatMap((p) => p.tabs.map((t) => t.itemId)));
    for (const id of Object.keys(this.external)) {
      if (shown.has(id)) continue;
      void this.settled(id).then(() => {
        if (this.workspace.panes.some((p) => p.tabs.some((t) => t.itemId === id))) return;
        const next = { ...this.external };
        delete next[id];
        this.external = next;
        delete this.externalFiles[id];
      });
    }
  }

  /** "Undo import": moves everything the last import created to the Trash (PLAN 4.15). */
  async undoImport(): Promise<void> {
    const result = this.importResult;
    if (result === null || result.undone) return;
    try {
      await this.vault.deleteMany(result.created);
      this.importResult = { ...result, undone: true };
    } catch (error) {
      this.fail('undo-import-failed', error);
    }
  }

  /**
   * Connects a running sync engine to the interface.
   *
   * @param engine - The engine, started or about to start.
   * @param key - The sync key, for Settings → Sync.
   */
  attachSync(engine: SyncEngine, key: string): void {
    this.sync = engine;
    this.syncKey = key;
    const update = (): void => {
      this.chip = engine.chip;
      this.syncDetails = engine.details;
    };
    engine.subscribe(update);
    update();
  }

  /**
   * Disconnects the interface from sync (Disconnect, Forget the passphrase).
   */
  detachSync(): void {
    this.sync = null;
    this.syncKey = null;
    this.syncDetails = null;
    this.chip = { kind: 'off' };
  }

  /**
   * Renames this device (PLAN 4.13, "Device name"): later changes record the new name.
   *
   * @param name - The new name; blank names are refused.
   * @returns Resolves when stored.
   */
  async setDeviceName(name: string): Promise<void> {
    const trimmed = name.trim();
    if (trimmed === '') return;
    this.device.name = trimmed;
    this.deviceName = trimmed;
    await this.vault.db.put('state', { name: 'deviceName', value: trimmed });
  }

  /**
   * An estimate of what this vault stores in the database (PLAN 4.5, Settings → Sync): every
   * item's size, sealed (base64 adds a third) plus its metadata, against the free plan's 1 GB.
   *
   * @returns Bytes.
   */
  databaseEstimate(): number {
    let bytes = 0;
    for (const item of this.index.byId.values()) bytes += item.gone ? 300 : 400 + item.size * 1.34;
    return Math.round(bytes);
  }

  /**
   * Whether a note is open in an editor now (PLAN 5.8: a change to it is caught up within 250 ms).
   *
   * @param itemId - The note.
   * @returns True when its editor is mounted.
   */
  isOpenInEditor(itemId: string): boolean {
    return this.editors.has(itemId);
  }

  /**
   * Waits until no save of an open note is pending or running (PLAN 6.3, "Applying to an open
   * note": wait for any save of that note to finish).
   *
   * @param itemId - The note.
   * @returns Resolves when its saver is idle; at once when it is not open.
   */
  async flushNote(itemId: string): Promise<void> {
    await this.editors.get(itemId)?.saver.flushAndWait();
  }

  /**
   * The text in a note's editor now, typing not saved yet included.
   *
   * @param itemId - The note.
   * @returns The text, or null when the note is not open in an editor.
   */
  editorText(itemId: string): string | null {
    return this.editors.get(itemId)?.view.state.doc.toString() ?? null;
  }

  /**
   * Puts a text from sync (another device's, or a merge) into an open note, in place (PLAN 4.5,
   * 6.3): one minimal change, so the cursor and scroll position survive, kept out of the undo
   * history so Ctrl+Z never undoes it. Sync stores the same text right after, so the saver has
   * nothing pending; typing that follows is saved after that write.
   *
   * @param itemId - The note.
   * @param text - The new text.
   */
  setEditorText(itemId: string, text: string): void {
    const editor = this.editors.get(itemId);
    if (editor === undefined) return;
    applyRemoteText(editor.view, text);
    editor.saver.remoteApplied();
    this.setNoteStatus(itemId, {
      words: countWords(text),
      checked: countCheckedTasks(editor.view.state),
    });
  }

  /**
   * Shows what sync did that the user must know (PLAN 4.3, 4.5): a conflict copy's banner, or the
   * snackbar when a folder's deletion was cancelled or folders came back from the Trash.
   *
   * @param notice - From the sync engine.
   */
  onSyncNotice(notice: SyncNotice): void {
    const name = (id: string): string => this.index.get(id)?.name ?? '';
    if (notice.kind === 'conflict') {
      this.conflicts = { ...this.conflicts, [notice.noteId]: notice.copyId };
    } else if (notice.kind === 'deletion-cancelled') {
      this.notices.notify(syncText.deletionCancelled(name(notice.folderId), name(notice.itemId)));
    } else {
      this.notices.notify(syncText.foldersRestored(notice.folderIds.map(name)));
    }
  }

  /**
   * "Overwrite with this device's copy" from the sync details (PLAN 4.5).
   *
   * @param itemId - An item whose version in the database cannot be read.
   * @returns Resolves when the upload is queued; a failure is reported.
   */
  async overwriteWithLocal(itemId: string): Promise<void> {
    try {
      await this.sync?.overwriteWithLocal(itemId);
    } catch (error) {
      this.fail('overwrite-failed', error);
    }
  }

  /**
   * Hides a note's conflict banner.
   *
   * @param itemId - The note.
   */
  dismissConflict(itemId: string): void {
    const next = { ...this.conflicts };
    delete next[itemId];
    this.conflicts = next;
  }

  /** Ctrl+S, blur, hiding: save every open note, then upload at once (PLAN 4.4, 5.8). */
  async saveAndSync(): Promise<void> {
    await this.saves.flushAll();
    this.sync?.uploadNow();
  }

  /**
   * Closes a tab after saving its note.
   *
   * @param tabId - The tab.
   */
  async closeTab(tabId: string): Promise<void> {
    await this.flushOpenNotes();
    this.setWorkspace(closeTab(this.workspace, tabId));
  }

  /**
   * Shows a tab in its pane and focuses that pane.
   *
   * @param tabId - The tab.
   */
  activateTab(tabId: string): void {
    this.setWorkspace(activateTab(this.workspace, tabId));
  }

  /**
   * Focuses a pane (PLAN 4.6: Alt+1, Alt+2, or a click inside it). The status bar and the window
   * title follow it.
   *
   * @param index - 0 for the left pane, 1 for the right one.
   */
  focusPane(index: number): void {
    const next = focusPane(this.workspace, index);
    if (next !== this.workspace) this.setWorkspace(next);
  }

  /**
   * Shows the next or previous tab of the focused pane (PLAN 4.6: Alt+PageDown, Alt+PageUp).
   *
   * @param step - 1 for the next tab, -1 for the previous one.
   */
  cycleTab(step: 1 | -1): void {
    const next = cycleTab(this.workspace, step);
    if (next !== this.workspace) this.setWorkspace(next);
  }

  /**
   * "Split right" (PLAN 4.6): a tab moves into a new right pane.
   *
   * @param tabId - The tab; the focused pane's active tab when omitted.
   */
  splitRight(tabId?: string): void {
    this.setWorkspace(splitRight(this.workspace, tabId));
  }

  /** Ctrl+Shift+\ and the split button (PLAN 4.12): split right, or close the split. */
  toggleSplit(): void {
    this.setWorkspace(
      this.workspace.panes.length > 1 ? closeSplit(this.workspace) : splitRight(this.workspace),
    );
  }

  /**
   * Moves a tab to a place in a tab bar (PLAN 4.6: reorder, or to the other pane).
   *
   * @param tabId - The tab.
   * @param pane - The index of the target pane.
   * @param index - Its position among that pane's tabs before the move.
   */
  moveTab(tabId: string, pane: number, index: number): void {
    this.setWorkspace(moveTab(this.workspace, tabId, pane, index));
  }

  /**
   * Sets the divider between the panes (PLAN 4.6).
   *
   * @param share - The left pane's share of the editor area, already kept within the limits.
   */
  setDivider(share: number): void {
    this.setWorkspace({ ...this.workspace, divider: share });
  }

  /**
   * Switches a tab between live preview and source mode (PLAN 4.2, rule 4; Ctrl+E). The mode is
   * kept with the tab in this device's workspace.
   *
   * @param tabId - The tab.
   */
  toggleTabMode(tabId: string): void {
    const tab = this.workspace.panes.flatMap((p) => p.tabs).find((t) => t.id === tabId);
    if (tab === undefined || tab.itemId === CALENDAR_ID) return;
    this.setWorkspace(
      setTabMode(this.workspace, tabId, tab.mode === 'preview' ? 'source' : 'preview'),
    );
  }

  /**
   * Remembers a tab's cursor and scroll.
   *
   * @param tabId - The tab.
   * @param cursor - Character offset.
   * @param spot - Where the note is scrolled to.
   */
  rememberPosition(tabId: string, cursor: number, spot: ScrollSpot): void {
    // Cursor moves come in bursts; they wait for the longer delay.
    this.workspace = rememberPosition(this.workspace, tabId, cursor, spot);
    this.wsSaver.schedule(this.workspace, WORKSPACE_SAVE_DELAY_MS);
  }

  /** The note shown in the focused pane, or null. */
  get focusedItem(): string | null {
    return activeTab(this.workspace)?.itemId ?? null;
  }

  /** The save state of the note in the focused pane (PLAN 4.1, status bar). */
  get saveState(): SaveState {
    const id = this.focusedItem;
    return (id === null ? undefined : this.noteStatus[id]?.save) ?? CLEAN;
  }

  /** The word count of the note in the focused pane (PLAN 4.1, status bar). */
  get wordCount(): number {
    const id = this.focusedItem;
    return (id === null ? undefined : this.noteStatus[id]?.words) ?? 0;
  }

  /**
   * Records an open note's save state or word count, for the status bar and the failure banner.
   *
   * @param itemId - The note.
   * @param patch - What changed.
   */
  setNoteStatus(itemId: string, patch: Partial<NoteStatus>): void {
    const before = this.noteStatus[itemId] ?? {
      save: CLEAN,
      words: 0,
      selected: false,
      checked: 0,
    };
    this.noteStatus = { ...this.noteStatus, [itemId]: { ...before, ...patch } };
  }

  /**
   * The saver of an open note, for Retry on the failure banner.
   *
   * @param itemId - The note.
   * @returns Its saver, or undefined when it is not open in an editor.
   */
  saverOf(itemId: string): NoteSaver | undefined {
    return this.editors.get(itemId)?.saver;
  }

  /**
   * Waits until an editor that went away has finished saving its note, so that an editor opening
   * the same note reads the text it saved. Waits one tick first, because the old editor's teardown
   * may run in the same update as the new one's start (a tab moved to the other pane).
   *
   * @param itemId - The note.
   * @returns True when the note ended clean, false when its last save failed.
   */
  async settled(itemId: string): Promise<boolean> {
    await tick();
    return (await this.closing.get(itemId)) ?? true;
  }

  /**
   * The kept state of a tab's editor (PLAN 4.2), taken once: an editor uses it as it opens.
   *
   * @param tabId - The tab.
   * @returns The state as `EditorState.toJSON` gave it, or undefined.
   */
  takeTabState(tabId: string): unknown {
    const json = this.tabStates.get(tabId);
    this.tabStates.delete(tabId);
    return json;
  }

  /**
   * Registers a mounted editor: sync now reaches it (PLAN 6.3), and History restores into it.
   *
   * @param itemId - Its note.
   * @param tabId - Its tab.
   * @param view - The editor.
   * @param saver - The note's saver.
   */
  editorOpened(itemId: string, tabId: string, view: EditorView, saver: NoteSaver): void {
    this.editors.set(itemId, { tabId, view, saver });
    this.saves.add(saver);
    this.setNoteStatus(itemId, { save: saver.current });
    if (this.pendingReveal?.itemId === itemId) this.reveal(itemId);
  }

  /**
   * An editor goes away: its tab closed, stopped showing, or moved to the other pane. Keeps its
   * state, undo history included, while the tab stays open (PLAN 4.2), and saves its note before
   * letting go; an editor opening the same note waits for that save (`settled`).
   *
   * @param itemId - Its note.
   * @param view - The editor; its last state stays readable after `destroy()`.
   * @param saver - The note's saver.
   * @param keep - Serialises the editor's state with its undo history.
   */
  editorClosed(itemId: string, view: EditorView, saver: NoteSaver, keep: () => unknown): void {
    const entry = this.editors.get(itemId);
    if (entry?.view === view) this.editors.delete(itemId);
    const tabId = entry?.view === view ? entry.tabId : null;
    if (tabId !== null && this.workspace.panes.some((p) => p.tabs.some((t) => t.id === tabId))) {
      this.tabStates.set(tabId, keep());
    }
    const done = saver
      .flushAndWait()
      .then(() => saver.current.status === 'clean')
      .finally(() => {
        saver.dispose();
        this.saves.remove(saver);
        if (this.closing.get(itemId) === done) this.closing.delete(itemId);
        if (!this.editors.has(itemId)) {
          const next = { ...this.noteStatus };
          delete next[itemId];
          this.noteStatus = next;
        }
      });
    this.closing.set(itemId, done);
  }

  /**
   * Runs an app-wide shortcut (PLAN 4.12). The keyboard focus follows the pane the shortcut acts
   * on, so typing goes on where the user is looking.
   *
   * @param action - What the shortcut does.
   */
  runShortcut(action: ShortcutAction): void {
    const tab = activeTab(this.workspace);
    const thenFocus = (): void => void tick().then(() => this.focusEditor());
    switch (action) {
      case 'new-note':
        void this.newNote();
        break;
      case 'quick-switcher':
        this.openSwitcher();
        break;
      case 'close-tab':
        if (tab !== null) void this.closeTab(tab.id).then(thenFocus);
        break;
      case 'next-tab':
      case 'previous-tab':
        this.cycleTab(action === 'next-tab' ? 1 : -1);
        break;
      case 'toggle-split':
        this.runCommand('toggle-split');
        thenFocus();
        break;
      case 'focus-left':
      case 'focus-right':
        this.focusPane(action === 'focus-left' ? 0 : 1);
        this.focusEditor();
        break;
      case 'save':
        void this.saveAndSync();
        break;
      case 'toggle-mode':
        if (tab !== null) this.toggleTabMode(tab.id);
        break;
      case 'search-all':
        this.openSearch();
        break;
      case 'find':
      case 'replace':
        this.openFindBar(action === 'replace');
        break;
      case 'settings':
        this.openSettings();
        break;
      case 'toggle-sidebar':
        this.runCommand('toggle-sidebar');
        break;
      case 'font-larger':
        this.stepFontSize(1);
        break;
      case 'font-smaller':
        this.stepFontSize(-1);
        break;
      case 'font-reset':
        this.stepFontSize(0);
        break;
      case 'calendar':
        this.openCalendar();
        break;
      case 'text-color':
        this.runCommand('text-color');
        break;
      case 'print': {
        const id = this.paneNote(this.workspace.focused);
        if (id !== null) void this.printNote(id);
        break;
      }
    }
  }

  /**
   * Shows the search across all notes in the sidebar and focuses its field (PLAN 4.7,
   * Ctrl+Shift+F). Words selected on one line of the focused note become the query.
   */
  openSearch(): void {
    const id = this.focusedItem;
    const view = id === null ? undefined : this.editors.get(id)?.view;
    const range = view?.state.selection.main;
    if (view !== undefined && range !== undefined && !range.empty) {
      const text = view.state.sliceDoc(range.from, range.to);
      if (!text.includes('\n') && text.length <= SEARCH_PREFILL_MAX) this.searchQuery = text;
    }
    if (!this.workspace.sidebarVisible) {
      this.setWorkspace({ ...this.workspace, sidebarVisible: true });
    }
    this.sidebarView = 'search';
    this.searchFocus += 1;
  }

  /**
   * Records a failed all-notes search in the log (PLAN 10: no swallowed errors); the search view
   * shows the message itself. The log gets the error's name only, never the query.
   *
   * @param error - What the search worker reported.
   */
  reportSearchFailure(error: unknown): void {
    void logEvent(
      this.vault.db,
      'error',
      'search-failed',
      error instanceof Error ? error.name : 'Error',
    );
  }

  /**
   * Opens a note at a match of the all-notes search, the match selected and scrolled into the
   * middle of the pane (PLAN 4.7: "clicking a result opens the note at that match").
   *
   * @param itemId - The note.
   * @param from - Start of the match in the note's text, as the search read it.
   * @param to - End of the match.
   * @param newTab - Open in a new tab (Ctrl+click), as in the tree.
   */
  openAt(itemId: string, from: number, to: number, newTab = false): void {
    this.pendingReveal = { itemId, from, to };
    this.open(itemId, newTab);
    // An editor already showing the note gets the selection now; a new one when it opens.
    void tick().then(() => this.reveal(itemId));
  }

  /** Selects the pending match in its note's editor, if that editor is ready. */
  private reveal(itemId: string): void {
    const pending = this.pendingReveal;
    const view = this.editors.get(itemId)?.view;
    if (pending?.itemId !== itemId || view === undefined) return;
    this.pendingReveal = null;
    // The text may have changed since the search read it: keep the range inside the note.
    const length = view.state.doc.length;
    const from = Math.min(pending.from, length);
    const to = Math.min(Math.max(pending.to, from), length);
    view.dispatch({
      selection: EditorSelection.single(from, to),
      effects: EditorView.scrollIntoView(from, { y: 'center' }),
      userEvent: 'select.search',
    });
    view.focus();
  }

  /**
   * Opens the find bar of the focused pane's note (PLAN 4.7: Ctrl+F, Ctrl+H from outside the
   * editor). Does nothing when the pane shows no note.
   *
   * @param withReplace - Show the replace row too.
   */
  openFindBar(withReplace: boolean): void {
    const id = this.focusedItem;
    const view = id === null ? undefined : this.editors.get(id)?.view;
    if (view === undefined) return;
    (withReplace ? openReplace : openFind)(view);
  }

  /** The note shown in a pane, or null (none, or the Calendar). */
  private paneNote(pane: number): string | null {
    const p = this.workspace.panes[pane];
    const itemId = p?.tabs.find((t) => t.id === p.active)?.itemId ?? null;
    return itemId === null || itemId === CALENDAR_ID ? null : itemId;
  }

  /**
   * Runs a command of the registry (PLAN 4.18) from the keyboard, on the focused pane.
   *
   * @param id - Which command.
   */
  private runCommand(id: Parameters<typeof runCommand>[0]): void {
    runCommand(id, { session: this, pane: this.workspace.focused, keyboard: true });
  }

  /**
   * Collapses the sidebar to its bar, or expands it again at the width it had (PLAN
   * 4.22: Ctrl+\, the sidebar's collapse button, the bar's expand button). The state is kept with
   * the workspace, on this device.
   */
  toggleSidebar(): void {
    this.setWorkspace({ ...this.workspace, sidebarVisible: !this.workspace.sidebarVisible });
  }

  /**
   * How many checked tasks the note a pane shows has (PLAN 4.20), as its editor last
   * counted them.
   *
   * @param pane - The pane's index.
   * @returns The count; 0 when the pane shows no note.
   */
  paneCheckedCount(pane: number): number {
    const id = this.paneNote(pane);
    return id === null ? 0 : (this.noteStatus[id]?.checked ?? 0);
  }

  /**
   * Deletes the checked tasks of the note a pane shows (PLAN 4.20, `editor/tasks.ts`):
   * a snapshot of the note first, whatever the 10-minute rule, then one undoable edit, saved and
   * synced like typing, and a notice with Undo.
   *
   * @param pane - The pane's index.
   */
  async deleteCheckedItems(pane: number): Promise<void> {
    const id = this.paneNote(pane);
    const view = id === null ? undefined : this.editors.get(id)?.view;
    if (id === null || view === undefined) return;
    const result = deleteCheckedTasks(view.state);
    if (result.deleted === 0) {
      if (result.kept > 0) this.notify(tabText.nothingToDelete(result.kept));
      return;
    }
    try {
      // History keeps the text from before; "after editing" is what it is (DECISIONS A1).
      await this.vault.snapshot(id, view.state.doc.toString(), 'idle', true);
    } catch (error) {
      // No snapshot, no deletion: the user can still undo, but History is the promise (PLAN 4.20).
      void logEvent(
        this.vault.db,
        'error',
        'snapshot-failed',
        error instanceof Error ? error.name : 'Error',
      );
      this.notify(tabText.snapshotFailed);
      return;
    }
    // The note may have changed while the snapshot was written: count again on what is there now.
    const now = deleteCheckedTasks(view.state);
    if (now.deleted === 0) return;
    // Its own step in the history, never joined to the typing just before or after it: Ctrl+Z
    // and the snackbar's Undo restore exactly what it took (PLAN 4.20).
    view.dispatch({
      changes: now.changes,
      userEvent: 'delete.checked',
      annotations: isolateHistory.of('full'),
      scrollIntoView: false,
    });
    const after = view.state.doc;
    this.setNoteStatus(id, { checked: countCheckedTasks(view.state) });
    const text =
      tabText.deletedChecked(now.deleted) +
      (now.kept > 0 ? `. ${tabText.keptChecked(now.kept)}` : '');
    this.notify(text, {
      label: noticeText.undo,
      run: () => {
        if (view.state.doc !== after) {
          this.notify(tabText.undoStale);
          return;
        }
        undo(view);
        view.focus();
      },
    });
    view.focus();
  }

  /**
   * Whether the note a pane shows has text selected (PLAN 4.14: otherwise the text-colour button
   * is disabled).
   *
   * @param pane - The pane's index.
   * @returns True when its note's editor holds a non-empty selection.
   */
  paneHasSelection(pane: number): boolean {
    const id = this.paneNote(pane);
    return id !== null && this.noteStatus[id]?.selected === true;
  }

  /**
   * Prints a note to PDF through the browser's print dialog (PLAN 4.11: Ctrl+P, or "Export to
   * PDF" in a tab's menu). The page is built from the note's saved text, after any pending edit
   * is saved; the print code loads on first use.
   *
   * @param itemId - The note.
   */
  async printNote(itemId: string): Promise<void> {
    const item = this.index.get(itemId);
    if (item?.kind !== 'note') return;
    try {
      await this.flushOpenNotes();
      const text = (await this.vault.readText(itemId)) ?? '';
      const images = vaultImageHost(this.vault, itemId);
      const { printNote } = await import('../print/print.ts');
      await printNote({
        name: item.name,
        showTitle: this.settings.showNoteTitle,
        text,
        resolve: (path) => images.resolve(path),
        read: (id) => images.read(id),
      });
    } catch (error) {
      const name = error instanceof Error ? error.name : 'Error';
      void logEvent(this.vault.db, 'error', 'print-failed', name);
      this.notify(printText.failed + (error instanceof Error ? error.message : String(error)));
    } finally {
      this.focusEditor();
    }
  }

  /**
   * Opens the text-colour palette of a pane (PLAN 4.14: the button, or Alt+T for the focused
   * pane). Does nothing while that pane's note has no text selected.
   *
   * @param pane - The pane's index; the focused pane when omitted.
   * @param keyboard - Opened from the keyboard (Alt+T, or Enter on the button).
   */
  openColorPalette(pane = this.workspace.focused, keyboard = true): void {
    if (!this.paneHasSelection(pane)) return;
    if (pane !== this.workspace.focused) this.focusPane(pane);
    this.colorPalette = { pane, keyboard };
  }

  /**
   * Closes the text-colour palette and puts the focus back in the note.
   *
   * @param refocus - Put the keyboard focus back in the pane's editor.
   */
  closeColorPalette(refocus = true): void {
    const pane = this.colorPalette?.pane ?? null;
    this.colorPalette = null;
    if (!refocus || pane === null) return;
    const id = this.paneNote(pane);
    if (id !== null) this.editors.get(id)?.view.focus();
  }

  /**
   * Colours the selected text of the palette's pane, changes its colour, or removes it
   * (PLAN 4.14, `editor/color.ts`). The change is one undoable edit, saved and synced like typing.
   *
   * @param color - The colour as `#rrggbb`, or null for "Remove colour".
   */
  applyTextColor(color: string | null): void {
    const pane = this.colorPalette?.pane ?? this.workspace.focused;
    const id = this.paneNote(pane);
    const view = id === null ? undefined : this.editors.get(id)?.view;
    this.closeColorPalette(false);
    if (view === undefined) return;
    const changes = colorChanges(view.state, color);
    if (changes !== null) {
      view.dispatch({ changes, userEvent: 'input.color', scrollIntoView: true });
    } else if (color !== null) {
      this.notify(textColorText.nothingColoured);
    }
    view.focus();
  }

  /**
   * Opens the right-click menu in a note (PLAN 4.18); its pane becomes the focused one.
   *
   * @param itemId - The note.
   * @param pane - The pane its editor is in.
   * @param target - Where it opens and what it acts on.
   */
  openEditorMenu(itemId: string, pane: number, target: MenuTarget): void {
    this.colorPalette = null;
    if (pane !== this.workspace.focused) this.focusPane(pane);
    this.editorMenu = { ...target, pane, itemId };
  }

  /**
   * Closes the right-click menu in a note.
   *
   * @param refocus - Put the keyboard focus back in the note (Escape, a press elsewhere).
   */
  closeEditorMenu(refocus = true): void {
    const menu = this.editorMenu;
    this.editorMenu = null;
    if (refocus && menu !== null) this.editors.get(menu.itemId)?.view.focus();
  }

  /**
   * The editor of the note a pane shows, for the commands of the right-click menu.
   *
   * @param pane - The pane's index.
   * @returns The editor, or undefined when the pane shows no open note.
   */
  paneEditorView(pane: number): EditorView | undefined {
    const id = this.paneNote(pane);
    return id === null ? undefined : this.editors.get(id)?.view;
  }

  /**
   * The headings of an open note, for the table of contents (Felipe, M10f gate). The sidebar reads
   * them again whenever the note's status changes, which follows typing once it pauses.
   *
   * @param itemId - The note, or a file outside the vault.
   * @returns Its headings, or null when no editor shows it.
   */
  headingsOf(itemId: string): Heading[] | null {
    // Read so that the caller runs again when typing pauses (`WORD_COUNT_DELAY_MS`).
    void this.noteStatus[itemId];
    const view = this.editors.get(itemId)?.view;
    return view === undefined ? null : headingsOf(view.state);
  }

  /**
   * Shows a heading of the table of contents: the cursor goes to the end of its line, which is
   * scrolled to the top of the editor, and the editor takes the focus.
   *
   * @param itemId - The note.
   * @param from - Where the heading starts.
   */
  goToHeading(itemId: string, from: number): void {
    const view = this.editors.get(itemId)?.view;
    if (view === undefined) return;
    const line = view.state.doc.lineAt(Math.min(from, view.state.doc.length));
    view.dispatch({
      selection: EditorSelection.cursor(line.to),
      effects: EditorView.scrollIntoView(line.from, { y: 'start', yMargin: 16 }),
      userEvent: 'select',
    });
    view.focus();
  }

  /**
   * A bulk edit of a pane's note (PLAN 4.3: sorting a table): a History snapshot
   * of the note first, whatever the 10-minute rule, then the edit as one undo step of its own.
   * When the snapshot cannot be written nothing changes, as for "Delete checked items".
   *
   * @param pane - The pane's index.
   * @param make - Makes the edit from the note's state at the time it is applied, or null.
   */
  async bulkEdit(
    pane: number,
    make: (state: EditorState) => TransactionSpec | null,
  ): Promise<void> {
    const id = this.paneNote(pane);
    const view = id === null ? undefined : this.editors.get(id)?.view;
    if (id === null || view === undefined || make(view.state) === null) return;
    try {
      await this.vault.snapshot(id, view.state.doc.toString(), 'idle', true);
    } catch (error) {
      void logEvent(
        this.vault.db,
        'error',
        'snapshot-failed',
        error instanceof Error ? error.name : 'Error',
      );
      this.notify(tabText.snapshotFailedEdit);
      return;
    }
    // The note may have changed while the snapshot was written: make the edit on what is there now.
    const spec = make(view.state);
    if (spec === null) return;
    view.dispatch(spec, { annotations: isolateHistory.of('full') });
    view.focus();
  }

  /** Puts the keyboard focus in the focused pane's editor, if it shows one. */
  focusEditor(): void {
    const id = this.focusedItem;
    if (id !== null) this.editors.get(id)?.view.focus();
  }

  /** Saves every open note before an operation that changes what is open. */
  private async flushOpenNotes(): Promise<void> {
    await this.saves.flushAll();
  }
}

/** True when an item is known and not deleted forever, in the Trash or not. */
function exists(index: VaultIndex, id: string): boolean {
  const item = index.get(id);
  return item !== undefined && !item.gone;
}
