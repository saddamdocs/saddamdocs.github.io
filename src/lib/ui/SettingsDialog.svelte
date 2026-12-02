<!--
  @component
  The Settings dialog (PLAN 4.5, 4.13, 4.15): Files ("Show all files"); Data (export of the vault,
  with the warning that it is not encrypted and the date of the last export; import of Markdown
  from files, a `.zip` or a folder; "Remove all data from this device"); and Sync (start or connect;
  then the key, this device's name, the last sync, the size estimate, Check passphrase, Repair sync,
  Forget the passphrase, Disconnect; or, while paused, the passphrase to resume). M8 adds Appearance
  and the other settings, M11 "Move to a new key" and About.

  Talks to: `app/session.svelte.ts`, `app/boot.ts` for the sync flows, `transfer/importFiles.ts` for
  folder picks, `strings.ts`.
-->
<script lang="ts">
  import type { Session, SettingsSection } from '../app/session.svelte.ts';
  import { readFolderPick, type SourceFile } from '../transfer/importFiles.ts';
  import { settingsText as t, syncText as st } from '../strings.ts';
  import {
    checkPassphrase,
    connectHere,
    disconnectDevice,
    forgetPassphrase,
    removeAllData,
    resumeSync,
    startSyncedVault,
  } from '../app/boot.ts';
  import { formatSyncKey, readSyncKey } from '../sync/keys.ts';
  import { RestFailure } from '../sync/rest.ts';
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
  const sections: SettingsSection[] = ['files', 'data', 'sync'];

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
          >
            {t.sections[section]}
          </button>
        {/each}
      </nav>
      <section>
        {#if session.settingsSection === 'sync'}
          {#if newKey !== null}
            <KeyReveal syncKey={newKey} onDone={() => (newKey = null)} />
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

            <h3>{st.disconnect}</h3>
            <p class="muted">{st.disconnectHint}</p>
            <p class="buttons">
              <button type="button" class="secondary" onclick={disconnect} data-testid="disconnect">
                {st.disconnect}
              </button>
              <button type="button" class="secondary" disabled title={st.moveKeyLater}>
                {st.moveKey}
              </button>
            </p>
          {/if}
        {:else if session.settingsSection === 'files'}
          <label class="row">
            <input
              type="checkbox"
              checked={session.settings.showAllFiles}
              onchange={(e) =>
                void session.settingsStore.update({ showAllFiles: e.currentTarget.checked })}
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
                onchange={() => void session.settingsStore.update({ pastedImagesTo: value })}
                data-testid={`pasted-${value}`}
              />
              <span>{label}</span>
            </label>
          {/each}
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
    background: rgb(31 58 52 / 0.25);
  }
  .layout {
    display: flex;
    min-height: 360px;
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
  footer {
    display: flex;
    justify-content: flex-end;
    padding: 10px 16px;
    border-top: 1px solid var(--border);
  }
</style>
