<!--
  @component
  The root of the app: takes the one-window lock (PLAN 5.10), starts up (PLAN 4.1, 4.16), and shows
  the screen that fits: the welcome screen, the shell, "open in another window", "saved by a newer
  version", or a storage error. Also owns the update prompt (PLAN 4.16), the spike B and D probe at
  `?probe` on the next channel only, and `.md` files opened with the installed app
  (PLAN-ADDENDUM-1 10): it takes each launch from `window.launchQueue` and opens the files once the
  vault is ready, or hands them to the window that holds the lock and shows "open in another
  window".

  Talks to: `instance/lock.ts`, `app/boot.ts`, `app/notices.svelte.ts`, `app/openFiles.ts`,
  `updates.ts`, `channel.ts`, `strings.ts`, and the screens in `lib/ui/`.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { boot, connectVault, startLocalVault, startSyncedVault } from './lib/app/boot.ts';
  import { RestFailure } from './lib/sync/rest.ts';
  import KeyReveal from './lib/ui/KeyReveal.svelte';
  import { Notices } from './lib/app/notices.svelte.ts';
  import type { Session } from './lib/app/session.svelte.ts';
  import { IS_NEXT_BUILD } from './lib/channel.ts';
  import { InstanceLock, type HandedFile } from './lib/instance/lock.ts';
  import { launchQueueOf, readLaunchFiles } from './lib/app/openFiles.ts';
  import type { VaultDb } from './lib/store/db.ts';
  import { logEvent } from './lib/store/log.ts';
  import { screens as t, screens, syncText, updates as u } from './lib/strings.ts';
  import { reloadForUpdate, startUpdates } from './lib/updates.ts';
  import Screen from './lib/ui/Screen.svelte';
  import Shell from './lib/ui/Shell.svelte';
  import Snackbar from './lib/ui/Snackbar.svelte';
  import Welcome from './lib/ui/Welcome.svelte';

  type Phase =
    | { kind: 'loading' }
    | { kind: 'elsewhere'; heldBefore: boolean }
    | { kind: 'welcome'; db: VaultDb }
    | { kind: 'ready'; session: Session }
    | { kind: 'key'; session: Session; key: string }
    | { kind: 'newer' }
    | { kind: 'unavailable'; error: string };

  const notices = new Notices();
  const lock = new InstanceLock();
  let phase: Phase = $state({ kind: 'loading' });
  // The probe exists only on the next channel; on stable this folds to false at build time.
  let showProbe = $state(IS_NEXT_BUILD && new URLSearchParams(location.search).has('probe'));

  /** Files opened with the app that wait for the vault, or for the lock's holder to be known. */
  let pendingFiles: HandedFile[] = [];

  /** Opens the waiting files here, or hands them to the window that holds the lock. */
  function deliverFiles(): void {
    if (pendingFiles.length === 0) return;
    const files = pendingFiles;
    if (phase.kind === 'ready') {
      pendingFiles = [];
      void phase.session.openFiles(files);
    } else if (phase.kind === 'elsewhere') {
      pendingFiles = [];
      lock.sendFiles(files);
    }
  }

  // The files wait until the vault is open (after the welcome screen, if need be) or until this
  // window knows another holds the lock.
  $effect(() => {
    if (phase.kind === 'ready' || phase.kind === 'elsewhere') deliverFiles();
  });

  const handlers = {
    onYield: async (): Promise<void> => {
      // PLAN 5.10: save everything before stepping aside.
      if (phase.kind === 'ready') await phase.session.saves.flushAll();
    },
    onLost: (): void => {
      phase = { kind: 'elsewhere', heldBefore: true };
    },
    onFiles: (files: readonly HandedFile[]): void => {
      pendingFiles = [...pendingFiles, ...files];
      deliverFiles();
    },
  };

  async function start(): Promise<void> {
    const result = await boot(notices);
    phase = result;
  }

  async function useHere(): Promise<void> {
    const heldBefore = phase.kind === 'elsewhere' && phase.heldBefore;
    await lock.takeOver(handlers);
    // A page that held the lock before has stale state in memory: start afresh from storage.
    if (heldBefore) location.reload();
    else await start();
  }

  /** What the sync forms hand over. */
  type SyncValues = { key: string; passphrase: string; deviceName: string };

  let connectProgress = $state('');

  /** A failure of a sync flow, as a sentence for the form. */
  function flowError(error: unknown): string {
    if (error instanceof RestFailure) return syncText.unreachable + error.message;
    return error instanceof Error ? error.message : String(error);
  }

  /** "Start a new synced vault" from the welcome screen (PLAN 4.5). */
  async function chooseStart(
    db: VaultDb,
    values: { passphrase: string; deviceName: string },
  ): Promise<string | null> {
    try {
      const { session, key } = await startSyncedVault(db, notices, values);
      phase = { kind: 'key', session, key };
      return null;
    } catch (error) {
      return flowError(error);
    }
  }

  /** "Connect to my vault" from the welcome screen (PLAN 4.5). */
  async function chooseConnect(
    db: VaultDb,
    values: { key: string; passphrase: string; deviceName: string },
  ): Promise<string | null> {
    try {
      const result = await connectVault(db, notices, values.key, values, (done) => {
        connectProgress = syncText.downloading(`${(done / 1024).toFixed(0)} KB`);
      });
      if ('problem' in result) return syncText.problems[result.problem];
      phase = { kind: 'ready', session: result };
      return null;
    } catch (error) {
      return flowError(error);
    } finally {
      connectProgress = '';
    }
  }

  async function chooseLocal(db: VaultDb): Promise<void> {
    try {
      phase = { kind: 'ready', session: await startLocalVault(db, notices) };
    } catch (error) {
      await logEvent(db, 'error', 'vault-create-failed', error instanceof Error ? error.name : '');
      phase = {
        kind: 'unavailable',
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  /** "Reload" on a new version: saves, lets it take over, reloads (PLAN 4.16, `updates.ts`). */
  const reloadAction = {
    label: u.reload,
    run: () => {
      notices.dismiss();
      const session = phase.kind === 'ready' ? phase.session : null;
      void reloadForUpdate({
        save: () => session?.saves.flushAll() ?? Promise.resolve(),
        activate: () => reloadToUpdate(),
        db: session?.vault.db ?? null,
        onSaveSlow: () => notices.notify(u.saveSlow, reloadAction, 'sticky'),
      }).catch((error: unknown) => console.error(error));
    },
  };

  const reloadToUpdate = startUpdates({
    onNeedRefresh: () => notices.notifyWhenFree(u.ready, reloadAction, 'sticky'),
    onOfflineReady: () => notices.notifyWhenFree(u.offlineReady),
    onError: (error) => notices.notifyWhenFree(u.registerFailed + String(error)),
  });

  onMount(() => {
    if (showProbe) return;
    // PLAN-ADDENDUM-1 10: Brave queues each launch until a consumer is set; an ordinary start of
    // the app comes through too, with no files.
    launchQueueOf(window)?.setConsumer((params) => {
      if (params.files.length === 0) return;
      void readLaunchFiles(params).then((files) => handlers.onFiles(files));
    });
    void lock.acquire(handlers).then(async (held) => {
      if (held) await start();
      else phase = { kind: 'elsewhere', heldBefore: false };
    });
  });
</script>

{#if IS_NEXT_BUILD && showProbe}
  {#await import('./lib/probe/Probe.svelte') then probe}
    <probe.default
      onBack={() => {
        history.pushState(null, '', location.pathname);
        showProbe = false;
        location.reload();
      }}
    />
  {/await}
{:else if phase.kind === 'loading'}
  <Screen title={t.loading} />
{:else if phase.kind === 'elsewhere'}
  <Screen
    title={t.elsewhereTitle}
    body={t.elsewhereBody}
    action={{ label: t.useHere, run: () => void useHere(), testid: 'use-here' }}
  />
{:else if phase.kind === 'welcome'}
  {@const db = phase.db}
  <Welcome
    onLocal={() => void chooseLocal(db)}
    onStart={(values: SyncValues) => chooseStart(db, values)}
    onConnect={(values: SyncValues) => chooseConnect(db, values)}
    progress={connectProgress}
  />
{:else if phase.kind === 'key'}
  {@const ready = phase.session}
  <Screen title={screens.welcomeTitle}>
    <KeyReveal syncKey={phase.key} onDone={() => (phase = { kind: 'ready', session: ready })} />
  </Screen>
{:else if phase.kind === 'ready'}
  <Shell session={phase.session} />
{:else if phase.kind === 'newer'}
  <Screen
    title={t.newerTitle}
    body={t.newerBody}
    action={{ label: t.reload, run: () => location.reload() }}
  />
{:else}
  <Screen title={t.unavailableTitle} body={t.unavailableBody}>
    <p class="detail">{phase.error}</p>
  </Screen>
{/if}

<Snackbar {notices} />

<style>
  .detail {
    color: var(--text-muted);
    font-family: var(--font-mono);
    font-size: 12px;
  }
</style>
