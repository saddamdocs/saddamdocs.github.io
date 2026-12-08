<!--
  @component
  The Settings dialog (PLAN 4.5, 4.9, 4.13, 4.15). Every choice applies at once and syncs.
  Appearance (theme, font for notes with a sample in each font, font size, line height, readable
  line width, the week chip in the status bar); Editor (the mode of new tabs, "Always open notes
  in a new tab", "Strike through checked items"); Files ("Show all files", where pasted images go,
  "Confirm before deleting forever", the days in the Trash); Data (export of the vault, with the
  warning that it is not encrypted, the date of the last export and the export reminder; import of
  Markdown from files, a `.zip` or a folder; "Remove all data from this device"); and Sync (start
  or connect; then the key, this device's name, the last sync, the size estimate, Check
  passphrase, Repair sync, Forget the passphrase, Disconnect, Move to a new key; while paused, the
  passphrase to resume; after the vault moved on another device, the form for the new key).

  Talks to: `app/session.svelte.ts`, `app/boot.ts` for the sync flows, `AboutSection.svelte` for
  About, `transfer/importFiles.ts` for folder picks, `settings/fonts.ts` and `settings/themes.ts` for the choices, `strings.ts`.
-->
<script lang="ts">
  import type { Session, SettingsSection } from '../app/session.svelte.ts';
  import { readFolderPick, type SourceFile } from '../transfer/importFiles.ts';
  import { READABLE_WIDTH_PX } from '../config.ts';
  import { settingsText as t, syncText as st } from '../strings.ts';
  import {
    checkPassphrase,
    connectHere,
    disconnectDevice,
    finishKeyMove,
    forgetPassphrase,
    moveVaultToNewKey,
    removeAllData,
    resumeSync,
    startSyncedVault,
  } from '../app/boot.ts';
  import { formatSyncKey, readSyncKey } from '../sync/keys.ts';
  import { RestFailure } from '../sync/rest.ts';
  import type { OldKeyState } from '../sync/moveKey.ts';
  import { FONTS, NOTE_FONT_IDS, registerFont } from '../settings/fonts.ts';
  import { DEFAULT_SETTINGS, RANGES } from '../settings/schema.ts';
  import { THEMES, themeIdOf, type ThemeId } from '../settings/themes.ts';
  import AboutSection from './AboutSection.svelte';
  import Icon from './Icon.svelte';
  import './settings.css';
  import { byteSize } from './format.ts';
  import KeyReveal from './KeyReveal.svelte';
  import SyncForm from './SyncForm.svelte';

  interface Props {
    /** The running session. */
    session: Session;
  }
  let { session }: Props = $props();
  let dialog: HTMLDialogElement | undefined = $state();
  let includeTrash = $state(false);
  let filesInput: HTMLInputElement | undefined = $state();
  let folderInput: HTMLInputElement | undefined = $state();

  const dateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
  const sections: SettingsSection[] = ['appearance', 'editor', 'files', 'data', 'sync', 'about'];
  const themeIds = Object.keys(THEMES) as ThemeId[];
  /** The reminder's days when "Never" is turned off again. */
  const DEFAULT_REMINDER_DAYS = DEFAULT_SETTINGS.exportReminderDays;

  // The font list shows each name in its own font: register them all while it shows. Their files
  // are precached, so this reads from the cache, offline too.
  $effect(() => {
    if (session.settingsSection === 'appearance')
      for (const id of NOTE_FONT_IDS) registerFont(FONTS[id]);
  });

  /** The saved font is one this version does not know (PLAN 4.9: it shows as the default). */
  let unknownFont = $derived(
    !(NOTE_FONT_IDS as readonly string[]).includes(session.settings.noteFont),
  );

  /**
   * Reads a number of days typed in a field: whole days within the range are saved; anything else
   * puts the current value back in the field.
   */
  function commitDays(
    input: HTMLInputElement,
    key: 'trashDays' | 'exportReminderDays',
    [min, max]: readonly [number, number],
  ): void {
    const days = input.valueAsNumber;
    if (Number.isInteger(days) && days >= min && days <= max) {
      session.changeSettings({ [key]: days });
    } else {
      input.value = String(session.settings[key]);
    }
  }

  $effect(() => {
    if (dialog === undefined) return;
    if (session.settingsSection !== null && !dialog.open) dialog.showModal();
    if (session.settingsSection === null && dialog.open) dialog.close();
  });

  /** Whether the last press began outside the dialog's box, on the backdrop. */
  let pressOutside = false;

  /** Whether a pointer event is outside the dialog's box (on the backdrop). */
  function outside(event: PointerEvent): boolean {
    if (dialog === undefined || event.target !== dialog) return false;
    const box = dialog.getBoundingClientRect();
    return (
      event.clientX < box.left ||
      event.clientX > box.right ||
      event.clientY < box.top ||
      event.clientY > box.bottom
    );
  }

  /**
   * A click on the backdrop closes Settings (M11 gate), when both the press and the release were
   * there: a drag that starts on a slider and ends outside does not. Not while a new sync key is
   * shown once, which a stray click would lose; Escape and Close still work.
   */
  function onBackdropUp(event: PointerEvent): void {
    if (pressOutside && outside(event) && newKey === null) session.settingsSection = null;
    pressOutside = false;
  }

  /** Every live folder, by path, for the import target. */
  let folders = $derived(
    [...session.index.byId.values()]
      .filter((i) => i.kind === 'folder' && session.index.isLive(i.id))
      .map((i) => ({ id: i.id, path: session.index.path(i.id) }))
      .sort((a, b) => a.path.localeCompare(b.path)),
  );

  let showKey = $state(false);
  let newKey: string | null = $state(null);
  let connecting = $state(false);
  let connectProgress = $state('');
  let deviceDraft = $derived(session.deviceName);
  let checkInput = $state('');
  let checkResult = $state('');
  let resumeInput = $state('');
  let resumeResult = $state('');
  let repairing = $state(false);
  let repairStatus = $state('');
  let moving = $state(false);
  let moveProgress = $state('');
  let moveStatus = $state('');

  /** Words for a failure: an unreachable database or anything else. */
  function errorText(error: unknown): string {
    if (error instanceof RestFailure) return st.unreachable + error.message;
    return error instanceof Error ? error.message : String(error);
  }

  /** "Connect to my vault" from Settings on a device with notes (PLAN 4.5, 6.3). */
  async function connectFromHere(values: {
    key: string;
    passphrase: string;
    deviceName: string;
  }): Promise<string | null> {
    const key = readSyncKey(values.key);
    if (key === null) return st.badKey;
    try {
      const result = await connectHere(session, session.vault.db, key, values, (done) => {
        connectProgress = st.downloading(byteSize(done));
      });
      connectProgress = '';
      if (result !== null) return st.problems[result.problem];
      connecting = false;
      return null;
    } catch (error) {
      connectProgress = '';
      return errorText(error);
    }
  }

  async function check(): Promise<void> {
    if (session.syncKey === null) return;
    try {
      const problem = await checkPassphrase(session.syncKey, checkInput);
      checkResult = problem === null ? st.passphraseRight : st.problems[problem];
    } catch (error) {
      checkResult = errorText(error);
    }
  }

  async function resume(): Promise<void> {
    try {
      const problem = await resumeSync(session, session.vault.db, resumeInput);
      resumeResult = problem === null ? '' : st.problems[problem];
      if (problem === null) resumeInput = '';
    } catch (error) {
      resumeResult = errorText(error);
    }
  }

  async function repair(): Promise<void> {
    if (session.sync === null) return;
    repairing = true;
    repairStatus = '';
    try {
      await session.sync.reconcile((done) => (repairStatus = st.downloading(byteSize(done))));
      repairStatus = st.repaired;
    } catch (error) {
      repairStatus = errorText(error);
    } finally {
      repairing = false;
    }
  }

  /** The words for what became of the old key's marker (PLAN 6.3, "Move to a new key" step 4). */
  function oldKeyText(state: OldKeyState): string {
    return { marked: st.movedDone, already: st.movedAlready, pending: st.movePending }[state];
  }

  /** "Move to a new key" (PLAN 4.5, 6.3): the new key is shown with Copy once everything is up. */
  async function moveKey(values: { passphrase: string }): Promise<string | null> {
    try {
      const result = await moveVaultToNewKey(
        session,
        session.vault.db,
        values.passphrase,
        (done, total) => (moveProgress = st.moveUploading(done, total)),
      );
      moveProgress = '';
      moving = false;
      moveStatus = oldKeyText(result.old);
      newKey = result.key;
      return null;
    } catch (error) {
      moveProgress = '';
      return errorText(error);
    }
  }

  async function finishMove(): Promise<void> {
    try {
      moveStatus = oldKeyText(await finishKeyMove(session, session.vault.db));
    } catch (error) {
      moveStatus = errorText(error);
    }
  }

  function disconnect(): void {
    session.confirmation = {
      text: st.disconnectConfirm,
      confirmLabel: st.disconnect,
      run: () => {
        session.confirmation = null;
        void disconnectDevice(session, session.vault.db);
      },
    };
  }

  function removeEverything(): void {
    session.confirmation = {
      text: t.removeConfirm,
      confirmLabel: t.removeConfirmLabel,
      run: () => {
        session.confirmation = null;
        void removeAllData(session);
      },
    };
  }

  /** "Start a new synced vault" from Settings: the notes already here upload (PLAN 4.5). */
  async function startHere(values: {
    passphrase: string;
    deviceName: string;
  }): Promise<string | null> {
    try {
      const { key } = await startSyncedVault(session.vault.db, session.notices, values, session);
      newKey = key;
      return null;
    } catch (error) {
      if (error instanceof RestFailure) return st.unreachable + error.message;
      return error instanceof Error ? error.message : String(error);
    }
  }

  async function pickedFiles(list: FileList | null): Promise<void> {
    if (list === null || list.length === 0) return;
    const files = [...list];
    const zips = files.filter((f) => f.name.toLowerCase().endsWith('.zip'));
    const loose: SourceFile[] = [];
    for (const f of files) {
      if (!zips.includes(f))
        loose.push({ path: f.name, bytes: new Uint8Array(await f.arrayBuffer()) });
    }
    await session.importSources(loose, zips, session.importTarget);
    if (filesInput !== undefined) filesInput.value = '';
  }

  async function pickedFolder(list: FileList | null): Promise<void> {
    if (list === null || list.length === 0) return;
    await session.importSources(await readFolderPick(list), [], session.importTarget);
    if (folderInput !== undefined) folderInput.value = '';
  }
</script>

{#snippet disconnectCard()}
  <h4>{st.disconnectTitle}</h4>
  <div class="card danger">
    <div class="row">
      <div class="row-text">
        <strong>{st.disconnect}</strong>
        <span>{st.disconnectHint}</span>
      </div>
      <button type="button" class="secondary danger" onclick={disconnect} data-testid="disconnect">
        {st.disconnectButton}
      </button>
    </div>
  </div>
{/snippet}

<dialog
  bind:this={dialog}
  onclose={() => (session.settingsSection = null)}
  onpointerdown={(e) => (pressOutside = outside(e))}
  onpointerup={onBackdropUp}
  aria-label={t.title}
  data-testid="settings-dialog"
>
  {#if session.settingsSection}
    <div class="layout">
      <nav>
        <h2>{t.title}</h2>
        {#each sections as section (section)}
          <button
            type="button"
            class="tab"
            class:active={session.settingsSection === section}
            onclick={() => (session.settingsSection = section)}
            data-testid={`settings-section-${section}`}
          >
            {t.sections[section]}
          </button>
        {/each}
      </nav>
      <section class="settings-page">
        {#if session.settingsSection !== 'about'}
          <header class="page-head">
            <h3>{t.sections[session.settingsSection]}</h3>
            <p>{t.intros[session.settingsSection]}</p>
          </header>
        {/if}
        {#if session.settingsSection === 'sync'}
          {#if newKey !== null}
            <h4>{st.keyTitle}</h4>
            <KeyReveal syncKey={newKey} onDone={() => (newKey = null)} />
            {#if moveStatus}
              <div class="status ok">
                <span class="status-icon"><Icon name="circle-check" size={22} /></span>
                <div>
                  <strong role="status" data-testid="move-status">{moveStatus}</strong>
                  <span>{st.moveKeyOldData}</span>
                </div>
              </div>
            {/if}
          {:else if session.syncKey === null}
            <h4>{st.stateTitle}</h4>
            <div class="status">
              <span class="status-icon"><Icon name="circle-alert" size={22} /></span>
              <div>
                <strong>{st.offTitle}</strong>
                <span>{st.settingsLocal}</span>
              </div>
            </div>
            {#if connecting}
              <div class="card spaced">
                <div class="row stack">
                  <SyncForm
                    mode="connect"
                    onSubmit={connectFromHere}
                    onCancel={() => (connecting = false)}
                    progress={connectProgress}
                  />
                </div>
              </div>
              <div class="tip">
                <p class="tip-title">
                  <Icon name="lightbulb" size={16} />{st.settingsConnectHint}
                </p>
              </div>
            {:else}
              <div class="card spaced">
                <div class="row stack">
                  <SyncForm mode="start" onSubmit={startHere} />
                </div>
              </div>
              <h4>{st.otherDeviceTitle}</h4>
              <div class="card">
                <div class="row">
                  <div class="row-text">
                    <strong>{st.connectTitle}</strong>
                    <span>{st.connectInsteadHint}</span>
                  </div>
                  <button
                    type="button"
                    class="secondary"
                    onclick={() => (connecting = true)}
                    data-testid="connect-instead"
                  >
                    {st.connectButton}
                  </button>
                </div>
              </div>
            {/if}
          {:else if session.chip.kind === 'moved'}
            <h4>{st.stateTitle}</h4>
            <div class="status warn">
              <span class="status-icon"><Icon name="circle-alert" size={22} /></span>
              <div>
                <strong>{st.movedTitle}</strong>
                <span>{st.movedHint}</span>
              </div>
            </div>
            <div class="card spaced">
              <div class="row stack">
                <SyncForm
                  mode="connect"
                  onSubmit={connectFromHere}
                  progress={connectProgress}
                  currentName={session.deviceName}
                />
              </div>
            </div>
            {@render disconnectCard()}
          {:else if session.chip.kind === 'paused'}
            <h4>{st.stateTitle}</h4>
            <div class="status warn">
              <span class="status-icon"><Icon name="circle-alert" size={22} /></span>
              <div>
                <strong>{st.pausedTitle}</strong>
                <span>{st.resumeHint}</span>
              </div>
            </div>
            <div class="card">
              <form
                class="row"
                onsubmit={(e) => {
                  e.preventDefault();
                  void resume();
                }}
              >
                <div class="row-text">
                  <strong>{st.passphrase}</strong>
                  {#if resumeResult}<span class="problem" role="alert">{resumeResult}</span>{/if}
                </div>
                <div class="controls">
                  <input
                    class="field"
                    type="password"
                    autocomplete="current-password"
                    bind:value={resumeInput}
                    aria-label={st.passphrase}
                    data-testid="resume-passphrase"
                  />
                  <button type="submit" class="primary">{st.resume}</button>
                </div>
              </form>
            </div>
            {@render disconnectCard()}
          {:else}
            <h4>{st.syncKey}</h4>
            <div class="card">
              <div class="row stack">
                <code class="key" data-testid="settings-key">
                  {showKey
                    ? formatSyncKey(session.syncKey)
                    : '•••• •••• •••• •••• •••• •••• •••• ••••'}
                </code>
                <div class="controls">
                  <button type="button" class="secondary" onclick={() => (showKey = !showKey)}>
                    {showKey ? st.hide : st.show}
                  </button>
                  <button
                    type="button"
                    class="secondary"
                    onclick={() => void navigator.clipboard.writeText(session.syncKey ?? '')}
                  >
                    {st.copy}
                  </button>
                </div>
              </div>
            </div>
            <dl class="facts">
              <div>
                <dt>{st.lastSyncLabel}</dt>
                <dd>
                  {session.syncDetails?.lastSync == null
                    ? st.notSyncedYet
                    : dateFormat.format(session.syncDetails.lastSync)}
                </dd>
              </div>
              <div>
                <dt>{st.estimateLabel}</dt>
                <dd data-testid="estimate">
                  {st.estimate(byteSize(session.databaseEstimate()))}
                </dd>
              </div>
            </dl>

            <h4>{st.thisDevice}</h4>
            <div class="card">
              <form
                class="row"
                onsubmit={(e) => {
                  e.preventDefault();
                  void session.setDeviceName(deviceDraft);
                }}
              >
                <div class="row-text">
                  <strong>{st.deviceName}</strong>
                  <span>{st.deviceNameHint}</span>
                </div>
                <div class="controls">
                  <input
                    class="field"
                    bind:value={deviceDraft}
                    aria-label={st.deviceName}
                    data-testid="device-name-edit"
                  />
                  <button type="submit" class="secondary" disabled={deviceDraft.trim() === ''}>
                    {st.rename}
                  </button>
                </div>
              </form>
            </div>

            <h4>{st.passphrase}</h4>
            <div class="card">
              <form
                class="row"
                onsubmit={(e) => {
                  e.preventDefault();
                  void check();
                }}
              >
                <div class="row-text">
                  <strong>{st.checkTitle}</strong>
                  <span>{st.checkHint}</span>
                  {#if checkResult}
                    <span class="result" role="status" data-testid="check-result">
                      {checkResult}
                    </span>
                  {/if}
                </div>
                <div class="controls">
                  <input
                    class="field"
                    type="password"
                    autocomplete="current-password"
                    bind:value={checkInput}
                    aria-label={st.passphrase}
                    data-testid="check-passphrase"
                  />
                  <button type="submit" class="secondary">{st.check}</button>
                </div>
              </form>
              <div class="row">
                <div class="row-text">
                  <strong>{st.forget}</strong>
                  <span>{st.forgetHint}</span>
                </div>
                <button
                  type="button"
                  class="secondary"
                  onclick={() => void forgetPassphrase(session, session.vault.db)}
                  data-testid="forget"
                >
                  {st.forgetButton}
                </button>
              </div>
            </div>

            <h4>{st.toolsTitle}</h4>
            <div class="card">
              <div class="row">
                <div class="row-text">
                  <strong>{st.repair}</strong>
                  <span>{st.repairHint}</span>
                  {#if repairStatus}
                    <span class="result" role="status" data-testid="repair-status">
                      {repairStatus}
                    </span>
                  {/if}
                </div>
                <button
                  type="button"
                  class="secondary"
                  disabled={repairing}
                  onclick={() => void repair()}
                  data-testid="repair"
                >
                  {repairing ? st.working : st.repair}
                </button>
              </div>
              <div class="row" class:stack={moving && !session.pendingMove}>
                <div class="row-text">
                  <strong>{st.moveKey}</strong>
                  {#if session.pendingMove}
                    <span class="result" role="status" data-testid="move-pending">
                      {moveStatus || st.movePending}
                    </span>
                  {:else}
                    <span>{st.moveKeyHint}</span>
                    {#if !moving}<span>{st.moveKeyOldData}</span>{/if}
                  {/if}
                </div>
                {#if session.pendingMove}
                  <button
                    type="button"
                    class="secondary"
                    onclick={() => void finishMove()}
                    data-testid="move-finish"
                  >
                    {st.moveFinish}
                  </button>
                {:else if moving}
                  <SyncForm
                    mode="move"
                    onSubmit={moveKey}
                    onCancel={() => (moving = false)}
                    progress={moveProgress}
                  />
                {:else}
                  <button
                    type="button"
                    class="secondary"
                    onclick={() => (moving = true)}
                    data-testid="move-key"
                  >
                    {st.moveKey}
                  </button>
                {/if}
              </div>
            </div>
            {@render disconnectCard()}
          {/if}
        {:else if session.settingsSection === 'about'}
          <AboutSection {session} />
        {:else if session.settingsSection === 'files'}
          <h4>{t.treeTitle}</h4>
          <div class="card">
            <label class="row">
              <input
                type="checkbox"
                checked={session.settings.showAllFiles}
                onchange={(e) => session.changeSettings({ showAllFiles: e.currentTarget.checked })}
                data-testid="show-all-files"
              />
              <span class="row-text">
                <strong>{t.showAllFiles}</strong>
                <span>{t.showAllFilesHint}</span>
              </span>
            </label>
          </div>

          <h4>{t.pastedTitle}</h4>
          <div class="card" role="radiogroup" aria-label={t.pastedTitle}>
            {#each [['note-folder', t.pastedNoteFolder, t.pastedNoteFolderHint], ['attachments', t.pastedAttachments, t.pastedAttachmentsHint]] as const as [value, label, hint] (value)}
              <label class="row">
                <input
                  type="radio"
                  name="pasted-images-to"
                  checked={session.settings.pastedImagesTo === value}
                  onchange={() => session.changeSettings({ pastedImagesTo: value })}
                  data-testid={`pasted-${value}`}
                />
                <span class="row-text">
                  <strong>{label}</strong>
                  <span>{hint}</span>
                </span>
              </label>
            {/each}
          </div>

          <h4>{t.trashSection}</h4>
          <div class="card">
            <div class="row">
              <div class="row-text">
                <strong>{t.trashTitle}</strong>
                <span>{t.trashHint(RANGES.trashDays[0], RANGES.trashDays[1])}</span>
              </div>
              <div class="controls">
                <input
                  class="field days"
                  type="number"
                  min={RANGES.trashDays[0]}
                  max={RANGES.trashDays[1]}
                  step="1"
                  value={session.settings.trashDays}
                  aria-label={t.trashTitle}
                  onchange={(e) => commitDays(e.currentTarget, 'trashDays', RANGES.trashDays)}
                  data-testid="trash-days"
                />
                <span>{t.days}</span>
              </div>
            </div>
            <label class="row">
              <input
                type="checkbox"
                checked={session.settings.confirmDeleteForever}
                onchange={(e) =>
                  session.changeSettings({ confirmDeleteForever: e.currentTarget.checked })}
                data-testid="confirm-delete"
              />
              <span class="row-text">
                <strong>{t.confirmDelete}</strong>
                <span>{t.confirmDeleteHint}</span>
              </span>
            </label>
          </div>
        {:else if session.settingsSection === 'appearance'}
          <h4>{t.themeTitle}</h4>
          <div class="themes" role="radiogroup" aria-label={t.themeTitle}>
            {#each themeIds as id (id)}
              {@const theme = THEMES[id]}
              <label
                class="theme"
                class:chosen={themeIdOf(session.settings.theme) === id}
                data-testid={`theme-${id}`}
              >
                <input
                  type="radio"
                  name="theme"
                  checked={themeIdOf(session.settings.theme) === id}
                  onchange={() => session.changeSettings({ theme: id })}
                />
                <span
                  class="swatch"
                  aria-hidden="true"
                  style:background={theme.paper}
                  style:border-color={theme.border}
                >
                  <span class="strip" style:background={theme.panel}>
                    <span class="line" style:background={theme.accent}></span>
                  </span>
                  <span class="aa" style:color={theme.heading}>Aa</span>
                  <span class="mark" style:background={theme.highlight} style:color={theme.text}>
                    abc
                  </span>
                </span>
                <span class="theme-name">{t.themes[id]}</span>
              </label>
            {/each}
          </div>

          <h4>{t.fontTitle}</h4>
          <p class="group-hint">{t.fontHint}</p>
          {#if unknownFont}
            <div class="status warn" data-testid="unknown-font">
              <span class="status-icon"><Icon name="circle-alert" size={22} /></span>
              <div><span>{t.unknownFont}</span></div>
            </div>
          {/if}
          <div class="card fonts" role="radiogroup" aria-label={t.fontTitle}>
            {#each NOTE_FONT_IDS as id (id)}
              {@const font = FONTS[id]}
              <label class="row" class:chosen={session.settings.noteFont === id}>
                <input
                  type="radio"
                  name="note-font"
                  checked={session.settings.noteFont === id}
                  onchange={() => session.changeSettings({ noteFont: id })}
                  data-testid={`font-${id}`}
                />
                <span class="row-text" style:font-family={font.stack}>
                  <strong class="font-name">{font.label}</strong>
                  <span>{t.fontSample}</span>
                </span>
              </label>
            {/each}
          </div>

          <h4>{t.textTitle}</h4>
          <div class="card">
            <div class="row">
              <div class="row-text">
                <strong>{t.fontSize}</strong>
                <span>{t.fontSizeHint}</span>
              </div>
              <div class="controls slider">
                <input
                  type="range"
                  min={RANGES.fontSize[0]}
                  max={RANGES.fontSize[1]}
                  step="1"
                  value={session.settings.fontSize}
                  aria-label={t.fontSize}
                  oninput={(e) =>
                    session.changeSettings({ fontSize: e.currentTarget.valueAsNumber })}
                  data-testid="font-size"
                />
                <output data-testid="font-size-value">{t.px(session.settings.fontSize)}</output>
              </div>
            </div>
            <div class="row">
              <div class="row-text">
                <strong>{t.lineHeight}</strong>
                <span>{t.lineHeightHint}</span>
              </div>
              <div class="controls slider">
                <input
                  type="range"
                  min={RANGES.lineHeight[0]}
                  max={RANGES.lineHeight[1]}
                  step="0.1"
                  value={session.settings.lineHeight}
                  aria-label={t.lineHeight}
                  oninput={(e) =>
                    session.changeSettings({
                      lineHeight: Math.round(e.currentTarget.valueAsNumber * 10) / 10,
                    })}
                  data-testid="line-height"
                />
                <output data-testid="line-height-value">
                  {session.settings.lineHeight.toFixed(1)}
                </output>
              </div>
            </div>
            <label class="row">
              <input
                type="checkbox"
                checked={session.settings.readableLineWidth}
                onchange={(e) =>
                  session.changeSettings({ readableLineWidth: e.currentTarget.checked })}
                data-testid="readable-width"
              />
              <span class="row-text">
                <strong>{t.readableWidth}</strong>
                <span>{t.readableWidthHint(READABLE_WIDTH_PX)}</span>
              </span>
            </label>
          </div>

          <h4>{t.statusBarTitle}</h4>
          <div class="card">
            <label class="row">
              <input
                type="checkbox"
                checked={session.settings.weekChip}
                onchange={(e) => session.changeSettings({ weekChip: e.currentTarget.checked })}
                data-testid="week-chip-setting"
              />
              <span class="row-text">
                <strong>{t.weekChip}</strong>
                <span>{t.weekChipHint}</span>
              </span>
            </label>
          </div>
        {:else if session.settingsSection === 'editor'}
          <h4>{t.newTabTitle}</h4>
          <div class="card" role="radiogroup" aria-label={t.newTabTitle}>
            {#each [['preview', t.newTabPreview, t.newTabPreviewHint], ['source', t.newTabSource, t.newTabSourceHint]] as const as [value, label, hint] (value)}
              <label class="row">
                <input
                  type="radio"
                  name="new-tab-mode"
                  checked={session.settings.newTabMode === value}
                  onchange={() => session.changeSettings({ newTabMode: value })}
                  data-testid={`new-tab-${value}`}
                />
                <span class="row-text">
                  <strong>{label}</strong>
                  <span>{hint}</span>
                </span>
              </label>
            {/each}
          </div>

          <h4>{t.notesTitle}</h4>
          <div class="card">
            {#each [['alwaysOpenInNewTab', t.alwaysNewTab, t.alwaysNewTabHint, 'always-new-tab'], ['strikeCheckedItems', t.strikeChecked, t.strikeCheckedHint, 'strike-checked'], ['showNoteTitle', t.showNoteTitle, t.showNoteTitleHint, 'show-note-title']] as const as [key, label, hint, testid] (key)}
              <label class="row">
                <input
                  type="checkbox"
                  checked={session.settings[key]}
                  onchange={(e) => session.changeSettings({ [key]: e.currentTarget.checked })}
                  data-testid={testid}
                />
                <span class="row-text">
                  <strong>{label}</strong>
                  <span>{hint}</span>
                </span>
              </label>
            {/each}
          </div>
        {:else}
          <h4>{t.exportTitle}</h4>
          <p class="warn-box">
            <Icon name="circle-alert" size={18} /><span>{t.exportWarning}</span>
          </p>
          <div class="card">
            <div class="row">
              <div class="row-text">
                <strong>{t.exportVault}</strong>
                <span data-testid="last-export">
                  {t.lastExport(
                    session.lastExport === null ? null : dateFormat.format(session.lastExport),
                  )}
                </span>
              </div>
              <button
                type="button"
                class="primary"
                disabled={session.transferBusy}
                onclick={() => void session.exportZip('', includeTrash)}
                data-testid="export-vault"
              >
                {session.transferBusy ? t.busy : t.exportVault}
              </button>
            </div>
            <label class="row">
              <input type="checkbox" bind:checked={includeTrash} />
              <span class="row-text">
                <strong>{t.includeTrash}</strong>
                <span>{t.includeTrashHint}</span>
              </span>
            </label>
            <div class="row">
              <div class="row-text">
                <strong>{t.reminderTitle}</strong>
                <span>{t.reminderHint(1, RANGES.exportReminderDays[1])}</span>
              </div>
              <div class="controls">
                <input
                  class="field days"
                  type="number"
                  min="1"
                  max={RANGES.exportReminderDays[1]}
                  step="1"
                  value={session.settings.exportReminderDays === 0
                    ? DEFAULT_REMINDER_DAYS
                    : session.settings.exportReminderDays}
                  disabled={session.settings.exportReminderDays === 0}
                  aria-label={t.reminderTitle}
                  onchange={(e) =>
                    commitDays(e.currentTarget, 'exportReminderDays', [
                      1,
                      RANGES.exportReminderDays[1],
                    ])}
                  data-testid="reminder-days"
                />
                <span>{t.days}</span>
                <label class="never">
                  <input
                    type="checkbox"
                    checked={session.settings.exportReminderDays === 0}
                    onchange={(e) =>
                      session.changeSettings({
                        exportReminderDays: e.currentTarget.checked ? 0 : DEFAULT_REMINDER_DAYS,
                      })}
                    data-testid="reminder-never"
                  />
                  {t.reminderNever}
                </label>
              </div>
            </div>
          </div>

          <h4>{t.importTitle}</h4>
          <p class="group-hint">{t.importHint}</p>
          <div class="card">
            <div class="row">
              <div class="row-text">
                <strong>{t.importTarget}</strong>
                <span>{t.importTargetHint}</span>
              </div>
              <select bind:value={session.importTarget} data-testid="import-target">
                <option value="">{t.topLevel}</option>
                {#each folders as folder (folder.id)}
                  <option value={folder.id}>{folder.path}</option>
                {/each}
              </select>
            </div>
            <div class="row">
              <div class="row-text">
                <strong>{t.importWhat}</strong>
                <span>{t.importWhatHint}</span>
              </div>
              <div class="controls column">
                <button
                  type="button"
                  class="secondary"
                  disabled={session.transferBusy}
                  onclick={() => filesInput?.click()}
                >
                  {t.chooseFiles}
                </button>
                <button
                  type="button"
                  class="secondary"
                  disabled={session.transferBusy}
                  onclick={() => folderInput?.click()}
                >
                  {t.chooseFolder}
                </button>
              </div>
            </div>
          </div>
          <input
            bind:this={filesInput}
            type="file"
            multiple
            accept=".md,.markdown,.zip,.png,.jpg,.jpeg,.gif,.webp,.svg"
            hidden
            onchange={(e) => void pickedFiles(e.currentTarget.files)}
            data-testid="import-files"
          />
          <input
            bind:this={folderInput}
            type="file"
            webkitdirectory
            hidden
            onchange={(e) => void pickedFolder(e.currentTarget.files)}
            data-testid="import-folder"
          />

          <h4>{t.dangerTitle}</h4>
          <div class="card danger">
            <div class="row">
              <div class="row-text">
                <strong>{t.removeTitle}</strong>
                <span>{t.removeWarning}</span>
              </div>
              <button
                type="button"
                class="secondary danger"
                onclick={removeEverything}
                data-testid="remove-all"
              >
                {t.removeButton}
              </button>
            </div>
          </div>
        {/if}
      </section>
    </div>
    <footer>
      <button type="button" class="secondary" onclick={() => (session.settingsSection = null)}>
        {t.close}
      </button>
    </footer>
  {/if}
</dialog>

<style>
  /* The parts every section shares (cards, rows, status cards, tips) are in settings.css. */
  dialog {
    width: min(760px, 92vw);
    padding: 0;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--paper);
    color: var(--text);
    font-family: var(--font-ui);
    font-size: 14px;
  }
  dialog::backdrop {
    background: color-mix(in srgb, var(--dark) 25%, transparent);
  }
  /* One height for every section, so the dialog does not jump when the section changes. */
  .layout {
    display: flex;
    height: min(76vh, 660px);
  }
  nav {
    display: flex;
    flex-direction: column;
    gap: 2px;
    width: 160px;
    padding: 16px 10px;
    background: var(--sidebar);
    border-right: 1px solid var(--border);
    user-select: none;
  }
  h2 {
    margin: 0 6px 10px;
    font-size: 15px;
    color: var(--heading);
  }
  .tab {
    padding: 6px 10px;
    border: none;
    border-radius: 4px;
    background: none;
    color: var(--text);
    text-align: left;
  }
  .tab:hover {
    background: var(--hover);
  }
  /* The open section: the same gold bar as the selected row of the tree (PLAN 4.9). */
  .tab.active {
    background: var(--hover);
    box-shadow: inset 3px 0 0 var(--accent);
    font-weight: 600;
  }
  section {
    flex: 1;
    padding: 20px 24px 24px;
    overflow-y: auto;
  }
  /* Text fields, number fields and lists: the sync form's look (SyncForm.svelte). */
  .field,
  select {
    padding: 5px 8px;
    border: 1.5px solid var(--text-muted);
    border-radius: 4px;
    background: var(--paper);
    color: var(--text);
    font: inherit;
  }
  .field {
    width: 11rem;
  }
  .field.days {
    width: 5rem;
  }
  select {
    max-width: 16rem;
  }
  .key {
    display: block;
    padding: 8px 10px;
    border-radius: 6px;
    background: var(--panel);
    font-family: var(--font-mono);
    font-size: 15px;
    letter-spacing: 0.02em;
    white-space: nowrap;
    overflow-x: auto;
  }
  .never {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-left: 8px;
  }
  .slider input {
    width: 10rem;
  }
  .slider output {
    min-width: 3.5rem;
    font-variant-numeric: tabular-nums;
    font-weight: 600;
  }
  dd[data-testid='estimate'] {
    font-weight: 400;
  }
  /* Theme choices: a small picture of each theme in its own colours, from themes.ts. */
  .themes {
    display: flex;
    gap: 12px;
  }
  .theme {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px;
    border: 1px solid var(--border);
    border-radius: 8px;
    cursor: pointer;
  }
  .theme.chosen {
    box-shadow: inset 0 0 0 2px var(--accent);
  }
  .theme-name {
    font-weight: 600;
  }
  .theme input {
    position: absolute;
    opacity: 0;
  }
  .theme:has(input:focus-visible) {
    outline: 2px solid var(--dark);
    outline-offset: 2px;
  }
  .swatch {
    position: relative;
    display: block;
    width: 150px;
    height: 72px;
    overflow: hidden;
    border: 1px solid;
    border-radius: 6px;
  }
  .strip {
    position: absolute;
    inset: 0 0 auto;
    height: 16px;
  }
  .line {
    position: absolute;
    left: 10px;
    top: 0;
    width: 40px;
    height: 3px;
  }
  .aa {
    position: absolute;
    left: 10px;
    top: 24px;
    font-size: 22px;
    font-weight: 700;
  }
  .mark {
    position: absolute;
    left: 56px;
    top: 34px;
    padding: 0 4px;
    font-size: 13px;
  }
  /* The chosen font's row, marked as the chosen theme is. */
  .fonts .chosen {
    background: var(--sidebar);
    box-shadow: inset 3px 0 0 var(--accent);
  }
  .font-name {
    font-size: 15px;
  }
  footer {
    display: flex;
    justify-content: flex-end;
    padding: 10px 16px;
    border-top: 1px solid var(--border);
  }
</style>
