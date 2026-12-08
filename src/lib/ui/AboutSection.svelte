<!--
  @component
  Settings → About (PLAN 4.16, 5.9; laid out at Felipe's M11 gate). From the top: the logo with the
  app's name, a line on what it is and the channel; the version, commit and build date, one per
  row; the storage state as a status card (fine, or something to look at) with the space used and
  the Brave advice in a tip box; whether the app is installed, with "Install as an app" when the
  browser offers it; then the tools, each a row with its button: "Add the guide notes", "Reset app
  files", "Copy diagnostics"; and the link to the third-party licences.

  Talks to: `app/session.svelte.ts`, `app/install.svelte.ts`, `app/diagnostics.ts`,
  `app/resetFiles.ts`, `build.ts`, `channel.ts`, `strings.ts`.
-->
<script lang="ts">
  import type { Session } from '../app/session.svelte.ts';
  import { aboutText as at } from '../strings.ts';
  import { build } from '../build.ts';
  import { channel } from '../channel.ts';
  import { collectDiagnostics, diagnosticsText } from '../app/diagnostics.ts';
  import { install, promptInstall } from '../app/install.svelte.ts';
  import { resetAppFiles } from '../app/resetFiles.ts';
  import { byteSize } from './format.ts';
  import Icon from './Icon.svelte';

  interface Props {
    /** The running session. */
    session: Session;
  }
  let { session }: Props = $props();

  const dateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
  const built = build.date === '' ? '' : dateFormat.format(new Date(build.date));

  let storageUsed: number | null = $state(null);
  let installStatus = $state('');
  let resetStatus = $state('');
  let diagnosticsStatus = $state('');
  let online = $state(navigator.onLine);

  // The browser's estimate of what this site stores, read when the section opens.
  $effect(() => {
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
</script>

<header class="hero">
  <img src="/icons/favicon.svg" width="72" height="72" alt="" data-testid="about-logo" />
  <div>
    <h3>Tamanduá</h3>
    <p class="tagline">{at.tagline}</p>
    <span class="badge" class:next={channel.name === 'next'}>{at.channels[channel.name]}</span>
  </div>
</header>

<dl class="facts" data-testid="about-version">
  <div>
    <dt>{at.versionLabel}</dt>
    <dd>{build.version}</dd>
  </div>
  <div>
    <dt>{at.channelLabel}</dt>
    <dd>{at.channels[channel.name]}</dd>
  </div>
  <div>
    <dt>{at.commitLabel}</dt>
    <dd><code>{build.commit}</code></dd>
  </div>
  {#if built !== ''}
    <div>
      <dt>{at.builtLabel}</dt>
      <dd>{built}</dd>
    </div>
  {/if}
</dl>

<h4>{at.storageTitle}</h4>
<div
  class="status"
  class:ok={session.persistState === 'persistent'}
  class:warn={session.persistState === 'not-yet'}
  data-testid="about-persist"
>
  <span class="status-icon">
    <Icon
      name={session.persistState === 'persistent' ? 'circle-check' : 'circle-alert'}
      size={22}
    />
  </span>
  <div>
    <strong>{at.persistTitle[session.persistState]}</strong>
    <span>{at.persist[session.persistState]}</span>
  </div>
</div>
{#if storageUsed !== null}
  <dl class="facts">
    <div>
      <dt>{at.usageLabel}</dt>
      <dd data-testid="about-usage">{at.usage(byteSize(storageUsed))}</dd>
    </div>
  </dl>
{/if}
<aside class="tip">
  <p class="tip-title"><Icon name="lightbulb" size={16} />{at.tipTitle}</p>
  <ul>
    {#each at.braveAdvice as advice (advice)}<li>{advice}</li>{/each}
  </ul>
</aside>

<h4>{at.installTitle}</h4>
{#if install.installed}
  <div class="status ok" data-testid="about-installed">
    <span class="status-icon"><Icon name="circle-check" size={22} /></span>
    <div><strong>{at.installed}</strong></div>
  </div>
{:else}
  <div class="action single">
    <div class="action-text">
      <strong>{at.notInstalled}</strong>
      <span>{at.installHint}</span>
    </div>
    {#if install.available}
      <button
        type="button"
        class="primary"
        onclick={() => void installApp()}
        data-testid="install-app"
      >
        {at.installButton}
      </button>
    {/if}
  </div>
  {#if !install.available}
    <aside class="tip" data-testid="install-menu">
      <p class="tip-title"><Icon name="lightbulb" size={16} />{at.installMenu}</p>
    </aside>
  {/if}
  {#if installStatus}<p class="note" role="status">{installStatus}</p>{/if}
{/if}

<h4>{at.toolsTitle}</h4>
<div class="tools">
  <div class="action">
    <div class="action-text">
      <strong>{at.guidesTitle}</strong>
      <span>{at.guidesHint}</span>
    </div>
    <button
      type="button"
      class="secondary"
      onclick={() => void session.addGuideNotes()}
      data-testid="add-guides"
    >
      {at.guidesButton}
    </button>
  </div>
  <div class="action">
    <div class="action-text">
      <strong>{at.resetTitle}</strong>
      <span>{at.resetHint}</span>
      {#if !online}<span class="offline">{at.resetOffline}</span>{/if}
      {#if resetStatus}<span class="problem" role="alert">{resetStatus}</span>{/if}
    </div>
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
  </div>
  <div class="action">
    <div class="action-text">
      <strong>{at.diagnosticsTitle}</strong>
      <span>{at.diagnosticsHint}</span>
      {#if diagnosticsStatus}
        <span class="done" role="status" data-testid="diagnostics-status">{diagnosticsStatus}</span>
      {/if}
    </div>
    <button
      type="button"
      class="secondary"
      onclick={() => void copyDiagnostics()}
      data-testid="copy-diagnostics"
    >
      {at.diagnosticsButton}
    </button>
  </div>
</div>

<p class="licences">
  {at.licencesHint}
  <a href="/third-party-licenses.txt" target="_blank" rel="noopener">{at.licencesLink}</a>
</p>

<style>
  /* The logo and name: the page's one large element. */
  .hero {
    display: flex;
    align-items: center;
    gap: 16px;
    padding-bottom: 16px;
    border-bottom: 1px solid var(--border);
  }
  .hero img {
    flex: none;
    border-radius: 16px;
  }
  .hero h3 {
    margin: 0;
    color: var(--heading);
    font-size: 22px;
    line-height: 1.2;
  }
  .tagline {
    margin: 4px 0 8px;
    color: var(--text-muted);
  }
  .badge {
    display: inline-block;
    padding: 1px 8px;
    border: 1px solid var(--border);
    border-radius: 999px;
    background: var(--panel);
    color: var(--text);
    font-size: 12px;
    font-weight: 600;
  }
  .badge.next {
    border-color: var(--callout-warning-bar);
    background: var(--callout-warning-bg);
    color: var(--callout-warning-title);
  }
  /* Facts: a label column and a value column, one fact per row. */
  .facts {
    display: grid;
    gap: 6px;
    margin: 14px 0 0;
  }
  .facts div {
    display: grid;
    grid-template-columns: 11rem 1fr;
    gap: 12px;
  }
  dt {
    color: var(--text-muted);
  }
  dd {
    margin: 0;
    color: var(--text);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
  code {
    padding: 1px 5px;
    border-radius: 4px;
    background: var(--panel);
    font-family: var(--font-mono);
    font-size: 13px;
    font-weight: 400;
  }
  /* Section titles: small capitals over the groups, as the sidebar's NOTES. */
  h4 {
    margin: 26px 0 10px;
    color: var(--text-muted);
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }
  /* A state: its icon, a bold line saying it, and what it means. */
  .status {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    padding: 10px 12px;
    border: 1px solid var(--border);
    border-left-width: 4px;
    border-radius: 6px;
    background: var(--sidebar);
  }
  .status.ok {
    border-color: var(--border);
    border-left-color: var(--check);
  }
  .status.warn {
    border-color: var(--callout-warning-bar);
    background: var(--callout-warning-bg);
  }
  .status-icon {
    display: inline-flex;
    flex: none;
    color: var(--text-muted);
  }
  .ok .status-icon {
    color: var(--check);
  }
  .warn .status-icon {
    color: var(--callout-warning-title);
  }
  .status strong,
  .action-text strong {
    display: block;
    color: var(--heading);
    font-size: 14px;
  }
  .status span,
  .action-text span {
    display: block;
    margin-top: 2px;
    color: var(--text-muted);
  }
  /* Tips: the callouts' note colours (PLAN 4.17). */
  .tip {
    margin-top: 12px;
    padding: 10px 12px;
    border-left: 4px solid var(--callout-note-bar);
    border-radius: 6px;
    background: var(--callout-note-bg);
  }
  .tip-title {
    display: flex;
    align-items: flex-start;
    gap: 6px;
    margin: 0;
    color: var(--callout-note-title);
    font-weight: 600;
  }
  .tip-title :global(svg) {
    flex: none;
    margin-top: 1px;
  }
  .tip ul {
    margin: 6px 0 0;
    padding-left: 22px;
  }
  .tip li + li {
    margin-top: 4px;
  }
  /* Actions: what it does at the left, its button at the right. */
  .tools {
    border: 1px solid var(--border);
    border-radius: 6px;
  }
  .action {
    display: flex;
    align-items: center;
    gap: 16px;
    padding: 10px 12px;
  }
  .tools .action + .action {
    border-top: 1px solid var(--border);
  }
  .action.single {
    border: 1px solid var(--border);
    border-radius: 6px;
  }
  .action-text {
    flex: 1;
    min-width: 0;
  }
  .action button {
    flex: none;
  }
  /* The tools' buttons share one width, so they line up. */
  .tools .action button {
    min-width: 11.5rem;
  }
  .action-text .offline {
    color: var(--accent-text);
  }
  .action-text .problem {
    color: var(--danger);
  }
  .action-text .done {
    color: var(--text);
    font-weight: 600;
  }
  .note {
    margin: 8px 0 0;
    color: var(--text-muted);
  }
  .licences {
    margin: 26px 0 4px;
    color: var(--text-muted);
    font-size: 13px;
    text-align: center;
  }
</style>
