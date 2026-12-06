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

  Talks to: `app/session.svelte.ts`, `app/boot.ts` for the sync flows, `app/install.svelte.ts`,
  `app/diagnostics.ts` and `app/resetFiles.ts` for About, `transfer/importFiles.ts` for
  folder picks, `settings/fonts.ts` and `settings/themes.ts` for the choices, `strings.ts`.
-->
<script lang="ts">
  import type { Session, SettingsSection } from '../app/session.svelte.ts';
  import { readFolderPick, type SourceFile } from '../transfer/importFiles.ts';
  import { READABLE_WIDTH_PX } from '../config.ts';
  import { aboutText as at, settingsText as t, syncText as st } from '../strings.ts';
  import { build } from '../build.ts';
  import { channel } from '../channel.ts';
  import { collectDiagnostics, diagnosticsText } from '../app/diagnostics.ts';
  import { install, promptInstall } from '../app/install.svelte.ts';
  import { resetAppFiles } from '../app/resetFiles.ts';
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

  /** A size in bytes as KB, MB or GB. */
  function size(bytes: number): string {
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    if (bytes < 1024 ** 3) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
    return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
  }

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
        connectProgress = st.downloading(size(done));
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
      await session.sync.reconcile((done) => (repairStatus = st.downloading(size(done))));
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

  let storageUsed: number | null = $state(null);
  let installStatus = $state('');
  let resetStatus = $state('');
  let diagnosticsStatus = $state('');
  let online = $state(navigator.onLine);

  // About: the browser's estimate of what this site stores, read when the section opens.
  $effect(() => {
    if (session.settingsSection !== 'about') return;
    navigator.storage
      .estimate()
      .then((e) => (storageUsed = e.usage ?? null))
      .catch(() => (storageUsed = null));
  });

  $effect(() => {
    const update = (): void => {
      online = navigator.onLine;
    };
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  });

  async function installApp(): Promise<void> {
    const outcome = await promptInstall();
    installStatus = outcome === 'dismissed' ? at.installDismissed : '';
  }

  function resetFiles(): void {
    session.confirmation = {
      text: at.resetConfirm,
      confirmLabel: at.resetButton,
      run: () => {
        session.confirmation = null;
        resetAppFiles(() => session.saves.flushAll(), session.vault.db).catch((error: unknown) => {
          resetStatus = at.resetFailed + (error instanceof Error ? error.message : String(error));
        });
      },
    };
  }

  async function copyDiagnostics(): Promise<void> {
    try {
      const facts = await collectDiagnostics(
        session.vault.db,
        session.persistState,
        install.installed,
      );
      await navigator.clipboard.writeText(diagnosticsText(facts));
      diagnosticsStatus = at.diagnosticsCopied;
    } catch (error) {
      diagnosticsStatus =
        at.diagnosticsFailed + (error instanceof Error ? error.message : String(error));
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

<dialog
  bind:this={dialog}
  onclose={() => (session.settingsSection = null)}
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
      <section>
        {#if session.settingsSection === 'sync'}
          {#if newKey !== null}
            <KeyReveal syncKey={newKey} onDone={() => (newKey = null)} />
            {#if moveStatus}
              <p role="status" data-testid="move-status">{moveStatus}</p>
              <p class="muted">{st.moveKeyOldData}</p>
            {/if}
          {:else if session.syncKey === null}
            <p>{st.settingsLocal}</p>
            {#if connecting}
              <SyncForm
                mode="connect"
                onSubmit={connectFromHere}
                onCancel={() => (connecting = false)}
                progress={connectProgress}
              />
              <p class="muted">{st.settingsConnectHint}</p>
            {:else}
              <SyncForm mode="start" onSubmit={startHere} />
              <p>
                <button
                  type="button"
                  class="secondary"
                  onclick={() => (connecting = true)}
                  data-testid="connect-instead"
                >
                  {st.connectInstead}
                </button>
              </p>
            {/if}
          {:else if session.chip.kind === 'moved'}
            <h3>{st.movedTitle}</h3>
            <p>{st.movedHint}</p>
            <SyncForm
              mode="connect"
              onSubmit={connectFromHere}
              progress={connectProgress}
              currentName={session.deviceName}
            />
            <p class="buttons">
              <button type="button" class="secondary" onclick={disconnect}>{st.disconnect}</button>
            </p>
          {:else if session.chip.kind === 'paused'}
            <h3>{st.pausedTitle}</h3>
            <p>{st.resumeHint}</p>
            <form
              class="inline"
              onsubmit={(e) => {
                e.preventDefault();
                void resume();
              }}
            >
              <input
                type="password"
                autocomplete="current-password"
                bind:value={resumeInput}
                aria-label={st.passphrase}
                data-testid="resume-passphrase"
              />
              <button type="submit" class="primary">{st.resume}</button>
            </form>
            {#if resumeResult}<p role="alert">{resumeResult}</p>{/if}
            <p class="buttons">
              <button type="button" class="secondary" onclick={disconnect}>{st.disconnect}</button>
            </p>
          {:else}
            <h3>{st.syncKey}</h3>
            <code class="key" data-testid="settings-key">
              {showKey ? formatSyncKey(session.syncKey) : '•••• •••• •••• •••• •••• •••• •••• ••••'}
            </code>
            <p class="buttons">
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
            </p>
            <p class="muted">
              {st.lastSync(
                session.syncDetails?.lastSync == null
                  ? null
                  : dateFormat.format(session.syncDetails.lastSync),
              )}
            </p>
            <p class="muted" data-testid="estimate">
              {st.estimate(size(session.databaseEstimate()))}
            </p>

            <h3>{st.thisDevice}</h3>
            <form
              class="inline"
              onsubmit={(e) => {
                e.preventDefault();
                void session.setDeviceName(deviceDraft);
              }}
            >
              <input
                bind:value={deviceDraft}
                aria-label={st.deviceName}
                data-testid="device-name-edit"
              />
              <button type="submit" class="secondary" disabled={deviceDraft.trim() === ''}>
                {st.rename}
              </button>
            </form>

            <h3>{st.checkTitle}</h3>
            <form
              class="inline"
              onsubmit={(e) => {
                e.preventDefault();
                void check();
              }}
            >
              <input
                type="password"
                autocomplete="current-password"
                bind:value={checkInput}
                aria-label={st.passphrase}
                data-testid="check-passphrase"
              />
              <button type="submit" class="secondary">{st.check}</button>
            </form>
            {#if checkResult}<p role="status" data-testid="check-result">{checkResult}</p>{/if}

            <h3>{st.repair}</h3>
            <p class="muted">{st.repairHint}</p>
            <p>
              <button
                type="button"
                class="secondary"
                disabled={repairing}
                onclick={() => void repair()}
                data-testid="repair"
              >
                {repairing ? st.working : st.repair}
              </button>
            </p>
            {#if repairStatus}<p role="status" data-testid="repair-status">{repairStatus}</p>{/if}

            <h3>{st.forget}</h3>
            <p class="muted">{st.forgetHint}</p>
            <p>
              <button
                type="button"
                class="secondary"
                onclick={() => void forgetPassphrase(session, session.vault.db)}
                data-testid="forget"
              >
                {st.forget}
              </button>
            </p>

            <h3>{st.moveKey}</h3>
            {#if session.pendingMove}
              <p role="status" data-testid="move-pending">{moveStatus || st.movePending}</p>
              <p>
                <button
                  type="button"
                  class="secondary"
                  onclick={() => void finishMove()}
                  data-testid="move-finish"
                >
                  {st.moveFinish}
                </button>
              </p>
            {:else if moving}
              <p class="muted">{st.moveKeyHint}</p>
              <SyncForm
                mode="move"
                onSubmit={moveKey}
                onCancel={() => (moving = false)}
                progress={moveProgress}
              />
            {:else}
              <p class="muted">{st.moveKeyHint}</p>
              <p class="muted">{st.moveKeyOldData}</p>
              <p>
                <button
                  type="button"
                  class="secondary"
                  onclick={() => (moving = true)}
                  data-testid="move-key"
                >
                  {st.moveKey}
                </button>
              </p>
            {/if}

            <h3>{st.disconnect}</h3>
            <p class="muted">{st.disconnectHint}</p>
            <p class="buttons">
              <button type="button" class="secondary" onclick={disconnect} data-testid="disconnect">
                {st.disconnect}
              </button>
            </p>
          {/if}
        {:else if session.settingsSection === 'about'}
          <h3>{channel.appName}</h3>
          <p data-testid="about-version">
            {at.version(
              build.version,
              channel.name,
              build.commit,
              build.date === '' ? '' : dateFormat.format(new Date(build.date)),
            )}
          </p>

          <h3>{at.storageTitle}</h3>
          <p data-testid="about-persist">{at.persist[session.persistState]}</p>
          {#if storageUsed !== null}
            <p class="muted" data-testid="about-usage">{at.usage(size(storageUsed))}</p>
          {/if}
          {#each at.braveAdvice as advice (advice)}
            <p class="muted">{advice}</p>
          {/each}

          <h3>{at.installTitle}</h3>
          {#if install.installed}
            <p data-testid="about-installed">{at.installed}</p>
          {:else}
            <p class="muted">{at.installHint}</p>
            {#if install.available}
              <p>
                <button
                  type="button"
                  class="primary"
                  onclick={() => void installApp()}
                  data-testid="install-app"
                >
                  {at.installButton}
                </button>
              </p>
            {:else}
              <p class="muted" data-testid="install-menu">{at.installMenu}</p>
            {/if}
            {#if installStatus}<p role="status">{installStatus}</p>{/if}
          {/if}

          <h3>{at.guidesTitle}</h3>
          <p class="muted">{at.guidesHint}</p>
          <p>
            <button
              type="button"
              class="secondary"
              onclick={() => void session.addGuideNotes()}
              data-testid="add-guides"
            >
              {at.guidesButton}
            </button>
          </p>

          <h3>{at.resetTitle}</h3>
          <p class="muted">{at.resetHint}</p>
          <p>
            <button
              type="button"
              class="secondary"
              disabled={!online}
              title={online ? undefined : at.resetOffline}
              onclick={resetFiles}
              data-testid="reset-files"
            >
              {at.resetButton}
            </button>
          </p>
          {#if !online}<p class="muted">{at.resetOffline}</p>{/if}
          {#if resetStatus}<p role="alert">{resetStatus}</p>{/if}

          <h3>{at.diagnosticsTitle}</h3>
          <p class="muted">{at.diagnosticsHint}</p>
          <p>
            <button
              type="button"
              class="secondary"
              onclick={() => void copyDiagnostics()}
              data-testid="copy-diagnostics"
            >
              {at.diagnosticsButton}
            </button>
          </p>
          {#if diagnosticsStatus}
            <p role="status" data-testid="diagnostics-status">{diagnosticsStatus}</p>
          {/if}

          <h3>{at.licencesTitle}</h3>
          <p class="muted">
            {at.licencesHint}
            <a href="/third-party-licenses.txt" target="_blank" rel="noopener">{at.licencesLink}</a>
          </p>
        {:else if session.settingsSection === 'files'}
          <label class="row">
            <input
              type="checkbox"
              checked={session.settings.showAllFiles}
              onchange={(e) => session.changeSettings({ showAllFiles: e.currentTarget.checked })}
              data-testid="show-all-files"
            />
            <span>
              {t.showAllFiles}
              <small>{t.showAllFilesHint}</small>
            </span>
          </label>
          <h3>{t.pastedTitle}</h3>
          {#each [['note-folder', t.pastedNoteFolder], ['attachments', t.pastedAttachments]] as const as [value, label] (value)}
            <label class="row">
              <input
                type="radio"
                name="pasted-images-to"
                checked={session.settings.pastedImagesTo === value}
                onchange={() => session.changeSettings({ pastedImagesTo: value })}
                data-testid={`pasted-${value}`}
              />
              <span>{label}</span>
            </label>
          {/each}
          <h3>{t.trashSection}</h3>
          <label class="row">
            <input
              type="checkbox"
              checked={session.settings.confirmDeleteForever}
              onchange={(e) =>
                session.changeSettings({ confirmDeleteForever: e.currentTarget.checked })}
              data-testid="confirm-delete"
            />
            <span>
              {t.confirmDelete}
              <small>{t.confirmDeleteHint}</small>
            </span>
          </label>
          <div class="row days">
            <span>{t.trashTitle}</span>
            <input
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
          <p class="muted">{t.trashHint(RANGES.trashDays[0], RANGES.trashDays[1])}</p>
        {:else if session.settingsSection === 'appearance'}
          <h3>{t.themeTitle}</h3>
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
                <span>{t.themes[id]}</span>
              </label>
            {/each}
          </div>

          <h3>{t.fontTitle}</h3>
          <p class="muted">{t.fontHint}</p>
          {#if unknownFont}<p class="muted" data-testid="unknown-font">{t.unknownFont}</p>{/if}
          <div class="fonts" role="radiogroup" aria-label={t.fontTitle}>
            {#each NOTE_FONT_IDS as id (id)}
              {@const font = FONTS[id]}
              <label class="row font">
                <input
                  type="radio"
                  name="note-font"
                  checked={session.settings.noteFont === id}
                  onchange={() => session.changeSettings({ noteFont: id })}
                  data-testid={`font-${id}`}
                />
                <span style:font-family={font.stack}>
                  <span class="font-name">{font.label}</span>
                  <span class="sample">{t.fontSample}</span>
                </span>
              </label>
            {/each}
          </div>

          <h3>{t.fontSize}</h3>
          <div class="slider">
            <input
              type="range"
              min={RANGES.fontSize[0]}
              max={RANGES.fontSize[1]}
              step="1"
              value={session.settings.fontSize}
              aria-label={t.fontSize}
              oninput={(e) => session.changeSettings({ fontSize: e.currentTarget.valueAsNumber })}
              data-testid="font-size"
            />
            <output data-testid="font-size-value">{t.px(session.settings.fontSize)}</output>
          </div>
          <p class="muted">{t.fontSizeHint}</p>

          <h3>{t.lineHeight}</h3>
          <div class="slider">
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

          <label class="row spaced">
            <input
              type="checkbox"
              checked={session.settings.readableLineWidth}
              onchange={(e) =>
                session.changeSettings({ readableLineWidth: e.currentTarget.checked })}
              data-testid="readable-width"
            />
            <span>
              {t.readableWidth}
              <small>{t.readableWidthHint(READABLE_WIDTH_PX)}</small>
            </span>
          </label>
          <label class="row spaced">
            <input
              type="checkbox"
              checked={session.settings.weekChip}
              onchange={(e) => session.changeSettings({ weekChip: e.currentTarget.checked })}
              data-testid="week-chip-setting"
            />
            <span>
              {t.weekChip}
              <small>{t.weekChipHint}</small>
            </span>
          </label>
        {:else if session.settingsSection === 'editor'}
          <h3>{t.newTabTitle}</h3>
          {#each [['preview', t.newTabPreview], ['source', t.newTabSource]] as const as [value, label] (value)}
            <label class="row">
              <input
                type="radio"
                name="new-tab-mode"
                checked={session.settings.newTabMode === value}
                onchange={() => session.changeSettings({ newTabMode: value })}
                data-testid={`new-tab-${value}`}
              />
              <span>{label}</span>
            </label>
          {/each}
          <label class="row spaced">
            <input
              type="checkbox"
              checked={session.settings.alwaysOpenInNewTab}
              onchange={(e) =>
                session.changeSettings({ alwaysOpenInNewTab: e.currentTarget.checked })}
              data-testid="always-new-tab"
            />
            <span>
              {t.alwaysNewTab}
              <small>{t.alwaysNewTabHint}</small>
            </span>
          </label>
          <label class="row spaced">
            <input
              type="checkbox"
              checked={session.settings.strikeCheckedItems}
              onchange={(e) =>
                session.changeSettings({ strikeCheckedItems: e.currentTarget.checked })}
              data-testid="strike-checked"
            />
            <span>
              {t.strikeChecked}
              <small>{t.strikeCheckedHint}</small>
            </span>
          </label>
          <label class="row spaced">
            <input
              type="checkbox"
              checked={session.settings.showNoteTitle}
              onchange={(e) => session.changeSettings({ showNoteTitle: e.currentTarget.checked })}
              data-testid="show-note-title"
            />
            <span>
              {t.showNoteTitle}
              <small>{t.showNoteTitleHint}</small>
            </span>
          </label>
        {:else}
          <h3>{t.exportTitle}</h3>
          <p class="warning">{t.exportWarning}</p>
          <label class="row">
            <input type="checkbox" bind:checked={includeTrash} />
            <span>{t.includeTrash}</span>
          </label>
          <p>
            <button
              type="button"
              class="primary"
              disabled={session.transferBusy}
              onclick={() => void session.exportZip('', includeTrash)}
              data-testid="export-vault"
            >
              {session.transferBusy ? t.busy : t.exportVault}
            </button>
          </p>
          <p class="muted" data-testid="last-export">
            {t.lastExport(
              session.lastExport === null ? null : dateFormat.format(session.lastExport),
            )}
          </p>

          <h3>{t.reminderTitle}</h3>
          <div class="row days">
            <input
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
          <p class="muted">{t.reminderHint(1, RANGES.exportReminderDays[1])}</p>

          <h3>{t.importTitle}</h3>
          <p class="muted">{t.importHint}</p>
          <label class="row">
            <span>{t.importTarget}</span>
            <select bind:value={session.importTarget} data-testid="import-target">
              <option value="">{t.topLevel}</option>
              {#each folders as folder (folder.id)}
                <option value={folder.id}>{folder.path}</option>
              {/each}
            </select>
          </label>
          <p class="buttons">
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
          </p>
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
          <h3>{t.removeTitle}</h3>
          <p class="warning">{t.removeWarning}</p>
          <p>
            <button
              type="button"
              class="secondary"
              onclick={removeEverything}
              data-testid="remove-all"
            >
              {t.remove}
            </button>
          </p>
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
  /* Fields in the Sync section look like the sync form's (SyncForm.svelte). */
  .inline {
    display: flex;
    gap: 8px;
    align-items: center;
  }
  .inline input {
    width: 16rem;
    padding: 6px 8px;
    border: 1.5px solid var(--text-muted);
    border-radius: 4px;
    background: var(--paper);
    color: var(--text);
    font: inherit;
  }
  dialog {
    width: min(720px, 92vw);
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
    height: min(72vh, 620px);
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
  .key {
    display: block;
    padding: 8px 10px;
    border-radius: 6px;
    background: var(--panel);
    font-family: var(--font-mono);
    white-space: nowrap;
    overflow-x: auto;
  }
  section {
    flex: 1;
    padding: 16px 20px;
    overflow-y: auto;
  }
  h3 {
    margin: 4px 0 6px;
    font-size: 14px;
    color: var(--heading);
  }
  h3:not(:first-child) {
    margin-top: 20px;
  }
  .row {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    margin: 6px 0;
  }
  .row small {
    display: block;
    color: var(--text-muted);
  }
  .warning {
    padding: 8px 10px;
    border-left: 4px solid var(--accent);
    background: var(--panel);
  }
  .muted {
    color: var(--text-muted);
  }
  .buttons {
    display: flex;
    gap: 8px;
  }
  select {
    padding: 3px 6px;
    border: 1.5px solid var(--text-muted);
    border-radius: 4px;
    background: var(--paper);
    color: var(--text);
    font: inherit;
  }
  .row.spaced {
    margin-top: 16px;
  }
  .days input[type='number'] {
    width: 5rem;
    padding: 3px 6px;
    border: 1.5px solid var(--text-muted);
    border-radius: 4px;
    background: var(--paper);
    color: var(--text);
    font: inherit;
  }
  .days {
    align-items: center;
  }
  .never {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-left: 12px;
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
  }
  .theme.chosen {
    box-shadow: inset 0 0 0 2px var(--accent);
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
  .fonts {
    display: flex;
    flex-direction: column;
  }
  .font span {
    display: block;
  }
  .font-name {
    font-size: 15px;
  }
  .sample {
    color: var(--text-muted);
    font-size: 13px;
  }
  .slider {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .slider input {
    width: 16rem;
  }
  .slider output {
    min-width: 3.5rem;
    font-variant-numeric: tabular-nums;
  }
  footer {
    display: flex;
    justify-content: flex-end;
    padding: 10px 16px;
    border-top: 1px solid var(--border);
  }
</style>
