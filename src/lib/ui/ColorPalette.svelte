<!--
  @component
  The text-colour palette (PLAN 4.14): a small panel under the tab bar's text-colour button with
  the eight Solarized accents, a custom colour field with a preview swatch, and "Remove colour".
  It opens from the button or Alt+T while text is selected, and acts on that selection
  (`Session.applyTextColor`). The custom field is the app's own hex input, so it behaves the same
  in every browser: six hex digits, with or without `#`.

  Keys: the arrow keys move between the swatches, Enter or Space applies the one focused, Enter in
  the custom field applies its colour, Escape closes and puts the cursor back in the note. A press
  outside the panel, or leaving the window, closes it.

  Talks to: `settings/themes.ts` (the palette), `editor/color.ts` (reading the custom field),
  `strings.ts`. The parent places it and passes what to do.
-->
<script lang="ts">
  import { tick } from 'svelte';
  import { parseHexColor } from '../editor/color.ts';
  import { TEXT_COLORS } from '../settings/themes.ts';
  import { textColor as t } from '../strings.ts';

  interface Props {
    /** The button it opens under; the panel lines up with its right edge. */
    anchor: HTMLElement | undefined;
    /**
     * Opened from the keyboard: the focused swatch shows its ring at once. Chromium does not
     * count Alt+T as keyboard use for `:focus-visible`, so the first swatch would show none.
     */
    keyboard: boolean;
    /** Applies a colour (`#rrggbb`), or removes the colour (null). */
    onApply: (color: string | null) => void;
    /** Closes the panel without a change; `refocus` puts the cursor back in the note. */
    onClose: (refocus: boolean) => void;
  }
  let { anchor, keyboard, onApply, onClose }: Props = $props();
  let panel: HTMLDivElement | undefined = $state();
  let custom = $state('');
  let top = $state(0);
  let right = $state(0);
  let parsed = $derived(parseHexColor(custom));

  $effect(() => {
    const box = anchor?.getBoundingClientRect();
    if (box !== undefined) {
      top = box.bottom + 4;
      right = Math.max(4, window.innerWidth - box.right);
    }
    void tick().then(() => panel?.querySelector<HTMLButtonElement>('.swatch')?.focus());
  });

  function swatches(): HTMLButtonElement[] {
    return panel === undefined ? [] : [...panel.querySelectorAll<HTMLButtonElement>('.swatch')];
  }

  function onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      onClose(true);
    } else if (
      (event.key === 'ArrowRight' || event.key === 'ArrowLeft') &&
      event.target instanceof HTMLElement &&
      event.target.classList.contains('swatch')
    ) {
      const list = swatches();
      const at = list.indexOf(event.target as HTMLButtonElement);
      const step = event.key === 'ArrowRight' ? 1 : -1;
      list[(at + step + list.length) % list.length]?.focus();
    } else {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
  }

  function applyCustom(): void {
    if (parsed !== null) onApply(parsed);
  }

  /** A press outside the panel (and not on its button, which toggles it) closes it. */
  function onPointerDown(event: PointerEvent): void {
    const target = event.target as Node;
    if (panel?.contains(target) === true || anchor?.contains(target) === true) return;
    onClose(false);
  }
</script>

<svelte:window onpointerdown={onPointerDown} onblur={() => onClose(false)} />

<div
  class="palette"
  class:keyboard
  role="dialog"
  aria-label={t.label}
  tabindex="-1"
  bind:this={panel}
  style:top="{top}px"
  style:right="{right}px"
  onkeydown={onKeydown}
  data-testid="color-palette"
>
  <div class="heading">{t.label}</div>
  <div class="swatches" role="group" aria-label={t.label}>
    {#each TEXT_COLORS as color (color.id)}
      <button
        type="button"
        class="swatch"
        style:background={color.hex}
        title="{t.names[color.id]} {color.hex}"
        aria-label={t.names[color.id]}
        data-color={color.id}
        onclick={() => onApply(color.hex)}
      ></button>
    {/each}
  </div>
  <label class="heading" for="color-custom">{t.custom}</label>
  <div class="custom">
    <span
      class="preview"
      class:empty={parsed === null}
      style:background={parsed ?? 'transparent'}
      aria-hidden="true"
    ></span>
    <input
      id="color-custom"
      type="text"
      bind:value={custom}
      placeholder={t.customPlaceholder}
      title={t.customHint}
      maxlength="7"
      spellcheck="false"
      autocomplete="off"
      aria-invalid={custom.trim() !== '' && parsed === null}
      data-testid="color-custom"
      onkeydown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          applyCustom();
        }
      }}
    />
    <button type="button" class="apply" disabled={parsed === null} onclick={applyCustom}>
      {t.apply}
    </button>
  </div>
  <hr />
  <button type="button" class="remove" onclick={() => onApply(null)} data-testid="color-remove">
    {t.remove}
  </button>
</div>

<style>
  .palette {
    position: fixed;
    z-index: 40;
    width: 252px;
    padding: 10px;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: var(--paper);
    box-shadow: 0 6px 20px color-mix(in srgb, var(--dark) 14%, transparent);
    font-family: var(--font-ui);
    font-size: 13px;
    color: var(--text);
  }
  .heading {
    display: block;
    margin-bottom: 6px;
    color: var(--text-muted);
    font-size: 12px;
  }
  .swatches {
    display: grid;
    grid-template-columns: repeat(8, 24px);
    justify-content: space-between;
    margin-bottom: 12px;
  }
  .swatch {
    width: 24px;
    height: 24px;
    padding: 0;
    border: 1px solid color-mix(in srgb, var(--dark) 20%, transparent);
    border-radius: 50%;
    cursor: pointer;
  }
  .swatch:hover,
  .swatch:focus-visible,
  .keyboard .swatch:focus {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
  .custom {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .preview {
    flex: none;
    width: 24px;
    height: 24px;
    border: 1px solid var(--border);
    border-radius: 4px;
  }
  .preview.empty {
    background-image: linear-gradient(
      to top right,
      transparent calc(50% - 1px),
      var(--border) 50%,
      transparent calc(50% + 1px)
    );
  }
  input {
    flex: 1;
    min-width: 0;
    padding: 4px 6px;
    border: 1px solid var(--text-muted);
    border-radius: 4px;
    background: var(--paper);
    color: var(--text);
    font-family: var(--font-mono);
    font-size: 13px;
  }
  input[aria-invalid='true'] {
    border-color: var(--danger);
  }
  .apply {
    padding: 4px 10px;
    border: none;
    border-radius: 4px;
    background: var(--dark);
    color: var(--on-dark);
  }
  .apply:disabled {
    opacity: 0.45;
  }
  hr {
    border: none;
    border-top: 1px solid var(--border);
    margin: 10px 0 6px;
  }
  .remove {
    display: block;
    width: 100%;
    padding: 5px 6px;
    border: none;
    border-radius: 4px;
    background: none;
    color: var(--text);
    text-align: left;
  }
  .remove:hover,
  .remove:focus-visible {
    background: var(--hover);
  }
</style>
