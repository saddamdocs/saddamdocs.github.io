/**
 * The colour themes: one set of CSS variables, with one value set per theme (PLAN 4.9).
 *
 * Owns every colour of the interface, and the text colour palette of PLAN 4.14. Components use
 * only the CSS variables and the palette declared here; no other file may hold a colour value, except the splash colours that vite.config.ts copies from
 * this file into index.html and the manifest.
 *
 * Talks to: nothing at import time. `applyTheme()` writes the variables onto an element (the
 * document root at start-up). vite.config.ts imports `DEFAULT_THEME` for the manifest colours.
 *
 * Two themes. At the M10f gate (6 December 2026) Felipe swapped their names: the cream theme built
 * from the icon, the default since M0, is now "Solarized Light", unchanged; the old Solarized
 * Light's colours are gone, and "Tamanduá Light" is a new, brighter theme, near-white paper with a
 * light grey sidebar and blue accents (`docs/reference/Theme_idea.png`). The ids stored in the
 * settings changed with them, so a device keeps the look it had (`themeIdOf`).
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
  | 'link'
  | 'check'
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
 * (PLAN 4.9, "Code colours": bold in Solarized Light only). The backgrounds drawn inside notes,
 * `panel-note`, `highlight-note` and the callouts' `-bg`, are `#RRGGBBAA`: translucent, so the selection, which
 * CodeMirror draws behind the text, shows through them (PLAN-ADDENDUM-1 6.1). Over `--paper` each
 * looks like its opaque twin (`panel`, `highlight`) within one unit per channel.
 */
export type Theme = Readonly<Record<ThemeVariable, string>> & {
  readonly 'code-keyword-weight': '400' | '700';
};

/** Identifiers of the themes this version knows, as stored in the settings. */
export type ThemeId = 'solarized' | 'tamandua';

/**
 * Solarized Light, the default theme (PLAN 4.9; named Tamanduá Light until the M10f gate). Built
 * from the icon's colours (Appendix A), the nib gold and one red. The comment on each value says
 * where it is used.
 */
export const SOLARIZED_LIGHT: Theme = {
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
  /** Link text, with the gold underline: the body text. */
  link: '#1F3A34',
  /** Checked task boxes and the settings' tick boxes: `--dark`. */
  check: '#1F3A34',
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
 * Tamanduá Light (Felipe, M10f gate): brighter than Solarized Light, after
 * `docs/reference/Theme_idea.png`. Paper close to white, a sober light grey sidebar, near-black
 * text, a vivid blue for links, tick boxes, the active tab and the current week, and a deep navy
 * for buttons, the snackbar and the calendar's header row. Every text colour reaches 4.5:1 on every
 * light background, as in Solarized Light (`tests/unit/themes.test.ts`).
 */
export const TAMANDUA_LIGHT: Theme = {
  /** Editor, dialogs, the active tab: close to white. */
  paper: '#FCFCFD',
  /** Sidebar, tab bars, Trash view: a light grey. */
  sidebar: '#F3F4F6',
  /** Status bar, code blocks, inline code. */
  panel: '#E9EBEE',
  /** Hovered and selected rows. */
  hover: '#E1E4E9',
  /** Dividers, scrollbar thumbs. */
  border: '#D0D5DC',
  /** Body text, icons: near-black, 15.4:1 on paper. */
  text: '#1F2328',
  /** Headings, bold text. */
  heading: '#111827',
  /** Paths, counts, week numbers, code comments: 6.0:1 on paper. */
  'text-muted': '#596270',
  /** The calendar's days of neighbouring months: 1.8:1 on paper, as in Solarized Light. */
  'text-faint': '#B9BFC7',
  /** Checked tasks: 3.8:1 on paper (PLAN-ADDENDUM-1 6.3). */
  'text-done': '#7A828E',
  /** Fills: primary buttons, the snackbar, tooltips, the calendar's header row. A deep navy. */
  dark: '#14213D',
  /** Text on `--dark`. */
  'on-dark': '#FFFFFF',
  /** The vivid blue: active tab line, selected row bar, current week, link underlines, focus ring. */
  accent: '#3B8EF0',
  /** Blue text on light backgrounds: footnotes, the calendar's month, figures. */
  'accent-text': '#1658C2',
  /** Link text: the blue text. */
  link: '#1658C2',
  /** Checked task boxes and the settings' tick boxes: a blue with a white tick (3.9:1). */
  check: '#2F7FE8',
  /** Selected text: the blue at about 25% over paper. */
  selection: '#D2E4FC',
  /** `==highlighted==` text outside notes: `highlight-note` over paper. */
  highlight: '#FEE89C',
  /** Code blocks, inline code and table headers inside notes: a grey at 15%, `panel` over paper. */
  'panel-note': '#7D889826',
  /** `==highlighted==` text and search matches inside notes: a bright yellow at 50%. */
  'highlight-note': '#FFD43B80',
  /** Callouts: Note blue, Warning orange, Quote grey, each with a bar, a title and a tint. */
  'callout-note-bar': '#3B8EF0',
  'callout-note-title': '#1658C2',
  'callout-note-bg': '#3B8EF01F',
  'callout-warning-bar': '#F59E0B',
  'callout-warning-title': '#9A4A05',
  'callout-warning-bg': '#F59E0B24',
  'callout-quote-bar': '#A3ABB7',
  'callout-quote-title': '#596270',
  'callout-quote-bg': '#A3ABB724',
  /** Errors, failed saves. */
  danger: '#C02626',
  /** Code colours: keywords red, strings navy, titles violet, types brown, built-ins blue. */
  'code-keyword': '#AE1C29',
  'code-keyword-weight': '400',
  'code-string': '#0A3069',
  'code-title': '#6E3CC9',
  'code-type': '#8A3A00',
  'code-builtin': '#0550AE',
};

/** Every theme by id, in the order the settings list them. */
export const THEMES: Readonly<Record<ThemeId, Theme>> = {
  tamandua: TAMANDUA_LIGHT,
  solarized: SOLARIZED_LIGHT,
};

/** The theme of a new vault, of the manifest and splash screen, and of printing. */
export const DEFAULT_THEME_ID: ThemeId = 'solarized';

/** The default theme's colours. */
export const DEFAULT_THEME: Theme = SOLARIZED_LIGHT;

/**
 * The ids stored before the M10f gate, and the theme each now means: the cream theme kept its
 * colours under its new name; the old Solarized Light was replaced by the new Tamanduá Light.
 */
const OLD_THEME_IDS: Readonly<Record<string, ThemeId>> = {
  'tamandua-light': 'solarized',
  'solarized-light': 'tamandua',
};

/**
 * A stored theme id under its name since the M10f gate: an id stored before it becomes the theme
 * it now means; any other value stays as it is, so a newer version's theme survives (PLAN 5.5).
 *
 * @param stored - The setting's value.
 * @returns The value to keep.
 */
export function renamedThemeId(stored: string): string {
  return OLD_THEME_IDS[stored] ?? stored;
}

/**
 * The theme a stored setting names: one of `THEMES`, an id stored before the M10f gate, or the
 * default for anything else (a newer version's theme, say).
 *
 * @param stored - The setting's value.
 * @returns A theme id this version knows.
 */
export function themeIdOf(stored: string): ThemeId {
  if (stored in THEMES) return stored as ThemeId;
  return OLD_THEME_IDS[stored] ?? DEFAULT_THEME_ID;
}

/** The colours of the text colour palette (PLAN 4.14), by the name the palette shows. */
export type TextColorId =
  'yellow' | 'orange' | 'red' | 'magenta' | 'violet' | 'blue' | 'cyan' | 'green';

/**
 * The text colour palette (PLAN 4.14): the eight Solarized accents, in Solarized's order. They are
 * stored in notes as they are and do not follow the theme. On Solarized Light's paper they reach
 * 3.0:1 to 4.4:1: enough to mark a few words.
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
 * looks over Solarized Light's page (Tamanduá Light's until the M10f gate), written into the note (gold is `==text==` instead, and its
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
