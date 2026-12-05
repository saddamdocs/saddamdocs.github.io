<!--
  @component
  The right-click menu in a note (PLAN-ADDENDUM-1 9.1, 9.2): the app's menu with the entries of
  `editorMenu.ts`, open while the session holds a target for it. Closing it without running an
  entry puts the keyboard focus back in the note; an entry's command takes the focus where it
  needs it (the note, or the colour palette).

  Talks to: `app/session.svelte.ts`, `ContextMenu.svelte`, `editorMenu.ts`.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import type { Session } from '../app/session.svelte.ts';
  import ContextMenu from './ContextMenu.svelte';
  import { editorMenuEntries } from './editorMenu.ts';

  interface Props {
    /** The running session. */
    session: Session;
  }
  let { session }: Props = $props();

  /**
   * The entries, built once when the menu opens: they read the note as it was then, and a change
   * elsewhere (a word count, a sync) does not rebuild them, which would close an open submenu.
   */
  let entries = $derived.by(() => {
    const menu = session.editorMenu;
    if (menu === null) return null;
    return untrack(() =>
      editorMenuEntries({ session, pane: menu.pane, keyboard: menu.keyboard, menu }),
    );
  });
</script>

{#if session.editorMenu !== null && entries !== null}
  <ContextMenu
    {entries}
    x={session.editorMenu.x}
    y={session.editorMenu.y}
    onClose={() => session.closeEditorMenu()}
  />
{/if}
