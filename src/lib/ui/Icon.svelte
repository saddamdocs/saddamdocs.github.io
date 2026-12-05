<!--
  @component
  A small stroke icon, drawn in the current text colour (PLAN 4.9: icons in `--text`), from the
  shapes of `icons.ts`.

  Talks to: `icons.ts`.
-->
<script lang="ts" module>
  import type { IconName as Name } from './icons.ts';

  /** The names of the icons (`icons.ts`). */
  export type IconName = Name;
</script>

<script lang="ts">
  import { ICON_PATHS } from './icons.ts';

  interface Props {
    /** Which icon. */
    name: IconName;
    /** Edge length in px. */
    size?: number;
  }
  let { name, size = 18 }: Props = $props();
</script>

<svg
  width={size}
  height={size}
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="1.8"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
>
  {#each ICON_PATHS[name] as d (d)}<path {d} />{/each}
</svg>
