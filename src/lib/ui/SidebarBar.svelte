<!--
  @component
  The collapsed sidebar (PLAN-ADDENDUM-1 8.3): a bar 36 px wide (`--sidebar-bar-width`) on
  `--sidebar` with a `--border` edge, holding one button, "Expand sidebar", whose tooltip is "Show
  sidebar (Ctrl+\)". It runs the registry's `toggle-sidebar` command (8.1), which brings the
  sidebar back at the width it had. The sidebar cannot be hidden entirely any more.

  Talks to: `app/session.svelte.ts`, `commands/registry.ts`, `Icon.svelte`.
-->
<script lang="ts">
  import { tick } from 'svelte';
  import type { Session } from '../app/session.svelte.ts';
  import { COMMANDS, runCommand } from '../commands/registry.ts';
  import Icon from './Icon.svelte';

  interface Props {
    /** The running session. */
    session: Session;
  }
  let { session }: Props = $props();
  let context = $derived({ session, pane: session.workspace.focused, keyboard: false });
</script>

<div class="bar" data-testid="sidebar-bar">
  <button
    type="button"
    class="tool"
    title={COMMANDS['toggle-sidebar'].tooltip(context)}
    aria-label={COMMANDS['toggle-sidebar'].label(context)}
    aria-expanded="false"
    data-testid="sidebar-expand"
    onclick={(e) => {
      const fromKeyboard = e.detail === 0;
      runCommand('toggle-sidebar', context);
      // A keyboard user goes on from the button that collapses it again.
      if (fromKeyboard)
        void tick().then(() =>
          document.querySelector<HTMLElement>('[data-testid="sidebar-collapse"]')?.focus(),
        );
    }}
  >
    <Icon name="sidebar" />
  </button>
</div>

<style>
  .bar {
    display: flex;
    flex-direction: column;
    align-items: center;
    flex: none;
    box-sizing: border-box;
    width: var(--sidebar-bar-width);
    min-height: 0;
    /* The button is centred in a row as tall as the tab bar, as in the expanded sidebar. */
    padding-top: 5px;
    background: var(--sidebar);
    border-right: 1px solid var(--border);
  }
  .tool {
    display: inline-flex;
    padding: 6px;
    border: none;
    border-radius: 4px;
    background: none;
    color: var(--text);
  }
  .tool:hover {
    background: var(--hover);
  }
</style>
