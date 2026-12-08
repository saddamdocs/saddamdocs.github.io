<!--
  @component
  The app's own right-click menu (PLAN 5.10, "Context menus"), used on the tree, the tabs and the
  Trash, as the tab bar's "All tabs" list (PLAN 4.6), and in notes (PLAN 4.18, 4.19).

  It opens at the pointer and stays inside the window, opening upwards or to the left when there is
  no room. An entry may open a submenu (▸), which opens beside it, again inside the window. Entries
  may carry an icon or a colour swatch, a shortcut label, and a tick: an entry marked `checked`
  shows ✓ (at the left in a menu without icons, such as "All tabs", where it also takes the focus
  when the menu opens; at the right otherwise, as Paragraph ▸ marks the line's type).

  One entry per menu is highlighted: the one under the pointer, or the one the keys moved to; the
  entry whose submenu is open stays highlighted while the pointer is in that submenu. A menu opened
  with the keys (Shift+F10, the Menu key) starts on its first entry; one opened with the mouse
  starts with none, its keys still working (M11 gate).

  Keys: Up and Down move (wrapping), Home and End go to the ends, Right or Enter opens a submenu,
  Left or Escape closes it, Enter runs, Escape closes the menu, Tab closes it. The mouse: moving
  onto an entry highlights and focuses it at once, and opens its submenu after a short pause
  (`MENU_SUBMENU_DELAY_MS`), so a pointer on its way to the submenu can cross other entries. A menu
  that appears under a resting pointer leaves the focus where the keys put it. It closes on a press
  outside, on scrolling anywhere, and when the window loses focus.

  Talks to: `Icon.svelte`, `menu.ts` (the entries' type), `config.ts`; the parent passes the
  entries and closes it.
-->
<script lang="ts" module>
  import type { MenuEntry as Entry } from './menu.ts';

  /** One entry of a menu (`menu.ts`); `null` draws a separator. */
  export type MenuEntry = Entry;

  /** Where the pointer last was, and whether its last move event moved it. */
  const pointer = { x: Number.NaN, y: Number.NaN, moved: false };
  /** Whether the last key or press before a menu opened was a key: it then starts on an entry. */
  const input = { keys: false };
  // Chromium sends pointer events when a menu appears under a resting pointer; only a real move
  // may take the keyboard's focus or open a submenu. Recorded before any element sees the event.
  if (typeof window !== 'undefined') {
    window.addEventListener(
      'pointermove',
      (e) => {
        pointer.moved = e.clientX !== pointer.x || e.clientY !== pointer.y;
        pointer.x = e.clientX;
        pointer.y = e.clientY;
      },
      { capture: true, passive: true },
    );
    window.addEventListener('keydown', () => (input.keys = true), { capture: true, passive: true });
    window.addEventListener('pointerdown', () => (input.keys = false), {
      capture: true,
      passive: true,
    });
  }
</script>

<script lang="ts">
  import { tick } from 'svelte';
  import Icon from './Icon.svelte';
  import { MENU_SUBMENU_DELAY_MS } from '../config.ts';

  interface Props {
    /** The entries, in order. */
    entries: readonly MenuEntry[];
    /** Where the menu opens, in viewport px. */
    x: number;
    y: number;
    /** Closes the menu (after an entry ran, on Escape, or on a click elsewhere). */
    onClose: () => void;
  }
  let { entries, x, y, onClose }: Props = $props();

  /** One open menu: the root, or a submenu and the entry of its parent that opened it. */
  interface Level {
    readonly entries: readonly MenuEntry[];
    /** The index of the entry in the level above that opened it; -1 for the root. */
    readonly owner: number;
    left: number;
    top: number;
  }

  let levels: Level[] = $state([]);
  /** The menus' elements, by level. */
  let elements: (HTMLDivElement | null | undefined)[] = $state([]);
  let hoverTimer: ReturnType<typeof setTimeout> | undefined;
  let hoverLevel = -1;
  let hoverIndex = -1;
  /** The highlighted entry of each level, by index; -1 for none. */
  let active: number[] = $state([]);
  /** Whether the keys, not the pointer, moved the highlight last: it then gets the gold line. */
  let byKeys = $state(false);

  /** The edge kept free between a menu and the window's edge, in px. */
  const MARGIN = 4;

  $effect(() => {
    levels = [{ entries, owner: -1, left: x, top: y }];
    active = [];
    byKeys = input.keys;
    void tick().then(() => {
      const menu = elements[0];
      if (menu === undefined || menu === null) return;
      const rect = menu.getBoundingClientRect();
      const root = levels[0];
      if (root === undefined) return;
      // No room to the right or below: open to the left of the pointer, or above it.
      let left = x + rect.width > window.innerWidth - MARGIN ? x - rect.width : x;
      let top = y + rect.height > window.innerHeight - MARGIN ? y - rect.height : y;
      left = Math.max(MARGIN, Math.min(left, window.innerWidth - rect.width - MARGIN));
      top = Math.max(MARGIN, Math.min(top, window.innerHeight - rect.height - MARGIN));
      root.left = left;
      root.top = top;
      // The current choice ("All tabs"), or with the keys the first entry; otherwise the menu
      // itself takes the focus, so its keys work with nothing highlighted under a still pointer.
      const start =
        menu.querySelector<HTMLButtonElement>('button.left-mark[aria-checked="true"]') ??
        (byKeys ? menu.querySelector<HTMLButtonElement>('button:not(:disabled)') : null);
      (start ?? menu).focus();
    });
    return () => clearTimeout(hoverTimer);
  });

  // PLAN 4.18: scrolling anywhere closes the menu (capture: scroll events do not bubble).
  $effect(() => {
    const onScroll = (): void => onClose();
    window.addEventListener('scroll', onScroll, true);
    return () => window.removeEventListener('scroll', onScroll, true);
  });

  /** The enabled buttons of a level. */
  function buttons(level: number): HTMLButtonElement[] {
    const menu = elements[level];
    return menu === undefined || menu === null
      ? []
      : [...menu.querySelectorAll<HTMLButtonElement>(':scope > button:not(:disabled)')];
  }

  /** The button of an entry, by level and index. */
  function buttonOf(level: number, index: number): HTMLButtonElement | null {
    return (
      elements[level]?.querySelector<HTMLButtonElement>(`[data-index="${String(index)}"]`) ?? null
    );
  }

  /** Closes the submenus below a level. */
  function closeBelow(level: number): void {
    if (levels.length > level + 1) levels = levels.slice(0, level + 1);
    if (active.length > level + 1) active = active.slice(0, level + 1);
  }

  /** An entry took the focus (keys or pointer): it is its level's highlighted entry. */
  function onFocus(level: number, index: number): void {
    active[level] = index;
  }

  /**
   * Opens the submenu of an entry beside it, inside the window; on the left of its menu when there
   * is no room on the right.
   */
  async function openSubmenu(level: number, index: number, focusFirst: boolean): Promise<void> {
    const entry = levels[level]?.entries[index];
    const button = buttonOf(level, index);
    if (entry?.submenu === undefined || button === null) return;
    const open = levels[level + 1];
    if (open?.owner !== index) {
      const rect = button.getBoundingClientRect();
      levels = [
        ...levels.slice(0, level + 1),
        { entries: entry.submenu, owner: index, left: rect.right, top: rect.top - MARGIN - 1 },
      ];
      await tick();
      const menu = elements[level + 1];
      const parent = elements[level];
      const sub = levels[level + 1];
      if (menu && parent && sub !== undefined) {
        const size = menu.getBoundingClientRect();
        const parentRect = parent.getBoundingClientRect();
        let left = parentRect.right - 2;
        if (left + size.width > window.innerWidth - MARGIN) left = parentRect.left - size.width + 2;
        sub.left = Math.max(MARGIN, left);
        sub.top = Math.max(
          MARGIN,
          Math.min(rect.top - MARGIN - 1, window.innerHeight - size.height - MARGIN),
        );
      }
    }
    if (focusFirst) buttons(level + 1)[0]?.focus();
  }

  /** Runs an entry, or opens its submenu. */
  function activate(level: number, index: number, keyboard: boolean): void {
    const entry = levels[level]?.entries[index];
    if (entry === null || entry === undefined || entry.disabled === true) return;
    if (entry.submenu !== undefined) {
      void openSubmenu(level, index, keyboard);
      return;
    }
    onClose();
    entry.run?.();
  }

  /** The pointer moved onto an entry: after a pause, open its submenu or close the others. */
  function onMove(level: number, index: number, event: PointerEvent): void {
    const button = event.currentTarget as HTMLButtonElement;
    // Only a real move, and once per entry: moving within it changes nothing.
    if (!pointer.moved || (hoverLevel === level && hoverIndex === index)) return;
    byKeys = false;
    button.focus({ preventScroll: true });
    // The highlight follows the pointer at once, a disabled entry included (it takes no focus);
    // only the submenu waits for the pause.
    active[level] = index;
    clearTimeout(hoverTimer);
    hoverLevel = level;
    hoverIndex = index;
    hoverTimer = setTimeout(() => {
      const entry = levels[level]?.entries[index];
      if (entry?.submenu !== undefined && entry.disabled !== true)
        void openSubmenu(level, index, false);
      else closeBelow(level);
    }, MENU_SUBMENU_DELAY_MS);
  }

  /** The pointer reached a submenu: keep it open, whatever the level above was about to do. */
  function onEnterLevel(level: number): void {
    if (pointer.moved && hoverLevel < level) clearTimeout(hoverTimer);
  }

  /** A press outside every open menu closes them all. */
  function onPointerDown(event: PointerEvent): void {
    if (!elements.some((menu) => menu?.contains(event.target as Node) === true)) onClose();
  }

  function onKeydown(level: number, event: KeyboardEvent): void {
    // The keys take over: the next move of the pointer counts again, wherever it is.
    hoverLevel = -1;
    hoverIndex = -1;
    clearTimeout(hoverTimer);
    byKeys = true;
    const list = buttons(level);
    const focused = document.activeElement as HTMLElement;
    // -1 when the menu itself has the focus (opened with the mouse, nothing highlighted yet).
    const at = list.indexOf(focused as HTMLButtonElement);
    const index = Number(focused.dataset.index ?? -1);
    const entry = levels[level]?.entries[index];
    const back = (): void => {
      const owner = levels[level]?.owner ?? -1;
      closeBelow(level - 1);
      buttonOf(level - 1, owner)?.focus();
    };
    switch (event.key) {
      case 'ArrowDown':
        list[(at + 1) % list.length]?.focus();
        break;
      case 'ArrowUp':
        list[at < 0 ? list.length - 1 : (at - 1 + list.length) % list.length]?.focus();
        break;
      case 'Home':
        list[0]?.focus();
        break;
      case 'End':
        list[list.length - 1]?.focus();
        break;
      case 'ArrowRight':
        if (entry?.submenu !== undefined) void openSubmenu(level, index, true);
        break;
      case 'ArrowLeft':
        if (level > 0) back();
        break;
      case 'Escape':
        if (level > 0) back();
        else onClose();
        break;
      case 'Tab':
        onClose();
        break;
      default:
        return;
    }
    event.preventDefault();
    event.stopPropagation();
  }
</script>

<svelte:window onpointerdown={onPointerDown} onblur={onClose} />

{#each levels as level, l (l)}
  {@const icons = level.entries.some((e) => e?.icon !== undefined || e?.swatch !== undefined)}
  <div
    class="menu"
    role="menu"
    tabindex="-1"
    bind:this={elements[l]}
    style:left="{level.left}px"
    style:top="{level.top}px"
    onkeydown={(e) => onKeydown(l, e)}
    onpointermove={() => onEnterLevel(l)}
    oncontextmenu={(e) => e.preventDefault()}
    data-testid={l === 0 ? 'context-menu' : 'context-submenu'}
  >
    {#each level.entries as entry, i (i)}
      {#if entry === null}
        <hr />
      {:else}
        <button
          type="button"
          role={entry.checked === undefined ? 'menuitem' : 'menuitemradio'}
          aria-checked={entry.checked}
          aria-haspopup={entry.submenu === undefined ? undefined : 'menu'}
          aria-expanded={entry.submenu === undefined ? undefined : levels[l + 1]?.owner === i}
          aria-keyshortcuts={entry.shortcut}
          class:danger={entry.danger}
          class:open={levels[l + 1]?.owner === i}
          class:active={active[l] === i}
          class:keys={byKeys}
          class:left-mark={!icons && entry.checked !== undefined}
          disabled={entry.disabled}
          data-index={i}
          title={entry.checked === undefined || icons ? undefined : entry.label}
          onpointermove={(e) => onMove(l, i, e)}
          onfocus={() => onFocus(l, i)}
          onclick={(e) => activate(l, i, e.detail === 0)}
        >
          {#if !icons && entry.checked !== undefined}<span class="mark" aria-hidden="true">
              {entry.checked ? '✓' : ''}
            </span>{/if}
          {#if icons}
            <span class="icon" aria-hidden="true">
              {#if entry.icon !== undefined}<Icon
                  name={entry.icon}
                  size={16}
                />{:else if entry.swatch !== undefined}<span
                  class="swatch"
                  style:background={entry.swatch}
                ></span>{/if}
            </span>
          {/if}
          <span class="text">{entry.label}</span>
          {#if entry.shortcut !== undefined}<span class="shortcut" aria-hidden="true">
              {entry.shortcut}
            </span>{/if}
          {#if icons && entry.checked === true}<span class="tick" aria-hidden="true">✓</span>{/if}
          {#if entry.submenu !== undefined}<span class="chevron" aria-hidden="true">
              <Icon name="chevron" size={14} />
            </span>{/if}
        </button>
      {/if}
    {/each}
  </div>
{/each}

<style>
  .menu {
    position: fixed;
    z-index: 40;
    min-width: 180px;
    padding: 4px;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: var(--paper);
    box-shadow: 0 6px 20px color-mix(in srgb, var(--dark) 14%, transparent);
    font-family: var(--font-ui);
    font-size: 14px;
    user-select: none;
  }
  button {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    max-width: 360px;
    padding: 5px 10px;
    border: none;
    border-radius: 4px;
    background: none;
    color: var(--text);
    text-align: left;
  }
  /* One highlighted entry per menu (M11 gate): the pointer's or the keys'. The focus ring is
     replaced by it; when the keys moved it, a thin gold line inside it replaces the app's wider
     focus ring (PLAN 4.9), which crowded the entries. */
  button:focus-visible {
    outline: none;
  }
  button.active:not(:disabled) {
    background: var(--hover);
  }
  button.active.keys:focus-visible {
    box-shadow: inset 0 0 0 1px var(--accent);
  }
  .menu:focus {
    outline: none;
  }
  button:disabled {
    color: var(--text-muted);
    cursor: default;
  }
  .danger {
    color: var(--danger);
  }
  .text {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .mark {
    flex: none;
    width: 1.2em;
    margin-right: -8px;
    color: var(--accent-text);
  }
  .icon {
    display: inline-flex;
    flex: none;
    width: 16px;
    color: var(--text-muted);
  }
  button:disabled .icon {
    opacity: 0.6;
  }
  .swatch {
    width: 14px;
    height: 14px;
    margin: 1px;
    border: 1px solid var(--border);
    border-radius: 50%;
  }
  .shortcut {
    flex: none;
    padding-left: 16px;
    color: var(--text-muted);
    font-size: 12px;
  }
  .tick,
  .chevron {
    display: inline-flex;
    flex: none;
    color: var(--text-muted);
  }
  .tick {
    color: var(--accent-text);
  }
  hr {
    border: none;
    border-top: 1px solid var(--border);
    margin: 4px 2px;
  }
</style>
