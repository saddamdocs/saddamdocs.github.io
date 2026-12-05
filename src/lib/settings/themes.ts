/**
 * The colour themes: one set of CSS variables, with one value set per theme (PLAN 4.9).
 *
 * Owns every colour of the interface, and the text colour palette of PLAN 4.14. Components use
 * only the CSS variables and the palette declared here; no other file may hold a colour value, except the splash colours that vite.config.ts copies from
 * this file into index.html and the manifest.
 *
 * Talks to: nothing at import time. `applyTheme()` writes the variables onto an element (the
 * document root at start-up). vite.config.ts imports `TAMANDUA_LIGHT` for the manifest colours.
 *
 * Tamanduá Light since M0; Solarized Light's values since M4, for the screenshot tests of live
 * preview in both themes (PLAN 7). M8 adds the setting that picks it.
 */

/** The names of the theme variables, without the leading `--`. */
export type ThemeVariable =
  | 'paper'
  | 'sidebar'
  | 'panel'
  | 'hover'
  | 'border'
  | 'text'
  | 'heading'
  | 'text-muted'
  | 'text-faint'
  | 'text-done'
  | 'dark'
  | 'on-dark'
  | 'accent'
  | 'accent-text'
  | 'selection'
  | 'highlight'
  | 'panel-note'
  | 'highlight-note'
  | 'callout-note-bar'
  | 'callout-note-title'
  | 'callout-note-bg'
  | 'callout-warning-bar'
  | 'callout-warning-title'
  | 'callout-warning-bg'
  | 'callout-quote-bar'
  | 'callout-quote-title'
  | 'callout-quote-bg'
  | 'danger'
  | 'code-keyword'
  | 'code-string'
  | 'code-title'
  | 'code-type'
  | 'code-builtin';

/**
 * A complete theme: one colour per variable, as `#RRGGBB`, and the weight of keywords in code
 * (PLAN 4.9, "Code colours": bold in Tamanduá Light only). The backgrounds drawn inside notes,
 * `panel-note`, `highlight-note` and the callouts' `-bg`, are `#RRGGBBAA`: translucent, so the selection, which
 * CodeMirror draws behind the text, shows through them (PLAN-ADDENDUM-1 6.1). Over `--paper` each
 * looks like its opaque twin (`panel`, `highlight`) within one unit per channel.
 */
export type Theme = Readonly<Record<ThemeVariable, string>> & {
  readonly 'code-keyword-weight': '400' | '700';
};

/** Identifiers of the themes this version knows. */
export type ThemeId = 'tamandua-light' | 'solarized-light';

/**
 * Tamanduá Light, the default theme (PLAN 4.9). Built from the icon's colours (Appendix A), the
 * nib gold and one red. The comment on each value says where it is used.
 */
export const TAMANDUA_LIGHT: Theme = {
  /** Editor, dialogs, the active tab. The icon's cream with 75% white. */
  paper: '#FCF9F3',
  /** Sidebar, tab bars, Trash view. Cream with 45% white. */
  sidebar: '#F8F1E5',
  /** Status bar, code blocks, inline code. The icon's cream; also the manifest theme colour. */
  panel: '#F2E6CF',
  /** Hovered and selected rows in the tree and in menus. The icon's light cream. */
  hover: '#E9DCC3',
  /** Dividers, the pane divider, scrollbar thumbs. The icon's shaded cream. */
  border: '#CFC0A3',
  /** Body text, icons. The icon's dark green. */
  text: '#1F3A34',
  /** Headings, bold text. */
  heading: '#1F3A34',
  /** Paths, counts, week numbers, done tasks, code comments, input outlines. Dark green with 20% paper. */
  'text-muted': '#4B605A',
  /**
   * The calendar's days of neighbouring months, faint so they read as not the month's own, at
   * Felipe's request (M9 gate): muted green with 60% paper, 1.8:1 on paper. The one text colour
   * under 4.5:1 (PLAN 4.9).
   */
  'text-faint': '#B5BCB6',
  /**
   * The text of checked tasks (PLAN-ADDENDUM-1 6.3): the icon's dark green with 40% paper, 3.6:1 on
   * paper. A deliberate exception to 4.5:1, approved by Felipe (addendum 1.3).
   */
  'text-done': '#778680',
  /** Fills: primary buttons, checked task boxes, the snackbar, tooltips, the calendar's header row. */
  dark: '#1F3A34',
  /** Text and ticks on `--dark`. */
  'on-dark': '#F2E6CF',
  /** The nib gold: active tab line, selected row bar, current week, link underlines, focus ring, snackbar action. */
  accent: '#E0A43A',
  /** Gold-coloured text on light backgrounds. Gold with 45% black. */
  'accent-text': '#7B5A20',
  /** Selected text. Gold at 35% over paper. */
  selection: '#F2DBB2',
  /** `==highlighted==` text outside notes (print, the probe). Gold at 40% over paper. */
  highlight: '#F1D7A9',
  /** Code blocks, inline code and table headers inside notes: `panel` as `#D4AD63` at 25%. */
  'panel-note': '#D4AD6340',
  /** `==highlighted==` text and search matches inside notes: the gold `#E0A43A` at 40%. */
  'highlight-note': '#E0A43A66',
  /**
   * Callouts (PLAN-ADDENDUM-1 7.1, DECISIONS A1 item 5): a bar, a bold title and a translucent
   * tint per family. Note takes Solarized's blue, the title darkened to `#1A6699` (Felipe's choice
   * at the M10a gate); its tint is the blue at 10%, `#E7EEF0` over paper.
   */
  'callout-note-bar': '#268BD2',
  'callout-note-title': '#1A6699',
  'callout-note-bg': '#268BD21A',
  /** Warning: the gold bar, `accent-text` title, the gold at 16% (`#F8EBD5` over paper). */
  'callout-warning-bar': '#E0A43A',
  'callout-warning-title': '#7B5A20',
  'callout-warning-bg': '#E0A43A29',
  /** Quote: the `border` cream bar, the muted title, the cream at 30% (`#EEE8DB` over paper). */
  'callout-quote-bar': '#CFC0A3',
  'callout-quote-title': '#4B605A',
  'callout-quote-bg': '#CFC0A34D',
  /** Errors, failed saves, formulas KaTeX cannot parse. */
  danger: '#A23B2A',
  /** Keywords and tags in code: bold `--heading` (PLAN 4.9, "Code colours"). */
  'code-keyword': '#1F3A34',
  'code-keyword-weight': '700',
  /** Strings and numbers in code: `--accent-text`. */
  'code-string': '#7B5A20',
  /** Titles and function names in code: `--text`. */
  'code-title': '#1F3A34',
  /** Types and attributes in code: `--text`. */
  'code-type': '#1F3A34',
  /** Built-ins in code: `--text`. */
  'code-builtin': '#1F3A34',
};

/**
 * Solarized Light (PLAN 4.9): the published Solarized palette for the same variables. Hover and
 * border are its base2 mixed with 10% base01 and 25% base1; the gold, the selection and highlight
 * tints and the red are shared with Tamanduá Light.
 */
export const SOLARIZED_LIGHT: Theme = {
  /** base3. */
  paper: '#fdf6e3',
  /** base2. */
  sidebar: '#eee8d5',
  /** base2. */
  panel: '#eee8d5',
  /** base2 with 10% base01. */
  hover: '#DFDCCB',
  /** base2 with 25% base1. */
  border: '#D7D6C8',
  /** base00. */
  text: '#657b83',
  /** base01. */
  heading: '#586e75',
  /** base1. */
  'text-muted': '#93a1a1',
  /** base1 with 50% base3: the calendar's days of neighbouring months, lighter than muted. */
  'text-faint': '#C8CCC2',
  /** base1: checked tasks (PLAN-ADDENDUM-1 6.3). */
  'text-done': '#93a1a1',
  /** base02. */
  dark: '#073642',
  /** base3. */
  'on-dark': '#fdf6e3',
  /** The nib gold, shared. */
  accent: '#E0A43A',
  /** Gold with 45% black, shared. */
  'accent-text': '#7B5A20',
  /** Selected text. */
  selection: '#F3D9A8',
  /** `==highlighted==` text. */
  highlight: '#F1D59F',
  /** `panel` (base2) inside notes: `#C1BEAB` at 25% over base3. */
  'panel-note': '#C1BEAB40',
  /** `highlight` inside notes: the shared gold at 40% over base3. */
  'highlight-note': '#E0A43A66',
  /** Callouts: blue, yellow and base1 for bar and title, each at 10% for the tint. */
  'callout-note-bar': '#268bd2',
  'callout-note-title': '#268bd2',
  'callout-note-bg': '#268BD21A',
  'callout-warning-bar': '#b58900',
  'callout-warning-title': '#b58900',
  'callout-warning-bg': '#B589001A',
  'callout-quote-bar': '#93a1a1',
  'callout-quote-title': '#93a1a1',
  'callout-quote-bg': '#93A1A11A',
  /** Errors, shared. */
  danger: '#A23B2A',
  /** Code colours (PLAN 4.9): keywords green. */
  'code-keyword': '#859900',
  'code-keyword-weight': '400',
  /** Strings and numbers cyan. */
  'code-string': '#2aa198',
  /** Titles and function names blue. */
  'code-title': '#268bd2',
  /** Types and attributes yellow. */
  'code-type': '#b58900',
  /** Built-ins red. */
  'code-builtin': '#dc322f',
};

/** Every theme by id. */
export const THEMES: Readonly<Record<ThemeId, Theme>> = {
  'tamandua-light': TAMANDUA_LIGHT,
  'solarized-light': SOLARIZED_LIGHT,
};

/** The colours of the text colour palette (PLAN 4.14), by the name the palette shows. */
export type TextColorId =
  'yellow' | 'orange' | 'red' | 'magenta' | 'violet' | 'blue' | 'cyan' | 'green';

/**
 * The text colour palette (PLAN 4.14): the eight Solarized accents, in Solarized's order. They are
 * stored in notes as they are and do not follow the theme. On Tamanduá Light's paper they reach
 * 3.0:1 to 4.4:1, on Solarized Light's 2.9:1 to 4.3:1: enough to mark a few words.
 */
export const TEXT_COLORS: readonly { readonly id: TextColorId; readonly hex: string }[] = [
  { id: 'yellow', hex: '#b58900' },
  { id: 'orange', hex: '#cb4b16' },
  { id: 'red', hex: '#dc322f' },
  { id: 'magenta', hex: '#d33682' },
  { id: 'violet', hex: '#6c71c4' },
  { id: 'blue', hex: '#268bd2' },
  { id: 'cyan', hex: '#2aa198' },
  { id: 'green', hex: '#859900' },
];

/** The colours of Format ▸ Highlight (DECISIONS A1 item 6). */
export type HighlightColorId = 'gold' | 'green' | 'yellow' | 'red';

/**
 * The highlight colours (PLAN-ADDENDUM-1 9.1, DECISIONS A1 item 6). `stored` is the colour as it
 * looks over Tamanduá Light's page, written into the note (gold is `==text==` instead, and its
 * stored value is `--highlight`'s); `drawn` is its translucent form, which the editor draws so a
 * selection shows through it (6.1). Every text colour of the contrast test keeps 4.5:1 on all four.
 * They are stored in notes as they are and do not follow the theme.
 */
export const HIGHLIGHT_COLORS: readonly {
  readonly id: HighlightColorId;
  readonly stored: string;
  readonly drawn: string;
}[] = [
  { id: 'gold', stored: '#f1d7a9', drawn: '#E0A43A66' },
  { id: 'green', stored: '#d8e1cd', drawn: '#6B9A5B40' },
  { id: 'yellow', stored: '#f4e6a9', drawn: '#E8C93A66' },
  { id: 'red', stored: '#f2dacf', drawn: '#D06A5038' },
];

/** The alpha of a coloured highlight whose colour is not one of `HIGHLIGHT_COLORS`: 40%. */
const OTHER_HIGHLIGHT_ALPHA = '66';

/**
 * How the editor draws a coloured highlight's background: the translucent form of a known colour,
 * or any other six-digit colour at 40% (DECISIONS A1 item 6).
 *
 * @param stored - The colour of the `<mark>`, as `#rrggbb`.
 * @returns The colour to draw, as `#RRGGBBAA`.
 */
export function highlightDrawColor(stored: string): string {
  const known = HIGHLIGHT_COLORS.find((c) => c.stored === stored.toLowerCase());
  return known?.drawn ?? `${stored}${OTHER_HIGHLIGHT_ALPHA}`;
}

/**
 * Writes a theme's variables onto an element's inline style, as `--<name>`.
 *
 * @param theme - The theme to apply.
 * @param target - The element to style; the document root in the app.
 * @returns Nothing. It cannot fail.
 */
export function applyTheme(theme: Theme, target: HTMLElement): void {
  for (const [name, value] of Object.entries(theme)) {
    target.style.setProperty(`--${name}`, value);
  }
}
