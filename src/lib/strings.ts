/**
 * Every text shown to the user (PLAN 7, "One strings file"), so wording can change in one place.
 *
 * Talks to: nothing. Components and modules import the entries they display.
 */

/** Texts about updates and offline readiness (PLAN 4.16). */
export const updates = {
  ready: 'A new version is ready',
  reload: 'Reload',
  saveSlow: 'Still saving your notes. Reload again in a moment',
  offlineReady: 'Tamanduá is ready to work offline',
  registerFailed: 'Offline support could not start: ',
} as const;

/** Texts of the spike B and D probe page (PLAN 7, M0). */
export const probe = {
  title: 'Shortcut and database probe',
  intro:
    'Press each shortcut below once, in a Brave tab and again in the installed window. A cell turns gold when the key press reaches the page. If Brave also did something of its own (opened a menu, a dialog, a new tab), tick the last box.',
  mode: 'Display mode',
  shortcut: 'Shortcut',
  action: 'Action',
  reached: 'Reached the page',
  fallback: 'Fallback',
  browserActed: 'Brave also acted',
  copy: 'Copy results',
  copied: 'Copied',
  reset: 'Clear',
  lastKey: 'Last key press',
  dbTitle: 'Database probe (spike D)',
  dbIntro:
    'Sends one read-only GET to the test database, which is still locked. Expected answer: 401 (permission denied), which proves that Brave and the content security policy let the request through.',
  dbButton: 'Send the probe request',
  dbRunning: 'Waiting for an answer…',
  dbPass: 'PASS: the database answered 401, as expected for a locked database.',
  dbOther: 'UNEXPECTED: the database answered with status ',
  dbNetwork: 'FAIL: the request did not reach the database (network error or blocked). ',
  dbCsp: 'FAIL: the content security policy blocked the request. ',
  back: 'Back',
} as const;

/** Texts of `.md` files opened from the computer, outside the vault (PLAN 4.23). */
export const openedFiles = {
  /** The sidebar's heading over them, drawn in capitals like the vault's. */
  sidebarTitle: 'Outside the vault',
  /** The folder at the vault's top that holds copies; an ordinary folder, synced. */
  folder: 'Opened files',
  banner: 'This file is outside the vault. Changes are saved to the file on your computer.',
  bannerAsk:
    'This file is outside the vault. Allow saving to change the file on your computer, or make a copy in the vault.',
  bannerNone:
    'This file is outside the vault, and this browser cannot save to it. Make a copy in the vault to keep your changes.',
  bannerChanged:
    'Another program changed this file after Tamanduá opened it. Overwrite it with the text here, or make a copy in the vault.',
  makeCopy: 'Make a copy in the vault',
  allowSaving: 'Allow saving',
  overwrite: 'Overwrite the file',
  dismiss: 'Dismiss',
  copied: (name: string) =>
    `“${name}” is now a note in “Opened files”. The file on your computer stays as it is.`,
  /** The status bar's path for such a file. */
  status: (fileName: string) => `${fileName} (outside the vault)`,
  keepsName: 'A file outside the vault keeps its own name. Make a copy in the vault to rename it.',
  noImages:
    'Images cannot be pasted into a file outside the vault. Make a copy in the vault first.',
  /** Snackbar for files that could not be opened. */
  skipped: (count: number, names: string) =>
    `${count === 1 ? 'A file was' : `${String(count)} files were`} not opened: ${names}. Only UTF-8 Markdown files (.md, .markdown) can be opened.`,
  copyFailed: 'The copy could not be made. The file and your notes are unchanged.',
} as const;

/** Texts of the start-up screens (PLAN 4.1, 4.16, 5.10). */
export const screens = {
  welcomeTitle: 'Tamanduá',
  welcomeIntro: 'Markdown notes that live on this device and work offline.',
  startSynced: 'Start a new synced vault',
  connect: 'Connect to my vault',
  localOnly: 'Use only on this device for now',
  syncLater: 'Sync arrives in a later version. You can connect this vault then.',
  elsewhereTitle: 'Tamanduá is open in another window',
  elsewhereBody: 'Only one window can edit at a time, so nothing is ever saved twice.',
  useHere: 'Use it here',
  newerTitle: "This device's notes were saved by a newer version of Tamanduá",
  newerBody: 'Nothing was changed. Reload to fetch the current version.',
  reload: 'Reload',
  unavailableTitle: 'Tamanduá cannot open its storage',
  unavailableBody:
    "The browser refused access to this site's storage. Check that site data is allowed for this site in Brave's settings, then reload.",
  loading: 'Opening your notes…',
} as const;

/** Texts of the sidebar, the tree and the Trash (PLAN 4.1, 4.3). */
export const sidebar = {
  newNote: 'New note',
  newFolder: 'New folder',
  newSubfolder: 'New folder inside',
  search: 'Search all notes (Ctrl+Shift+F)',
  calendar: 'Calendar (Alt+C)',
  trash: 'Trash',
  settings: 'Settings',
  vaultName: 'Notes',
  /** Felipe, M10f gate: the table of contents of the note in front, in place of the tree. */
  outline: 'Table of contents',
  outlineTitle: 'Contents',
  outlineNoNote: 'Open a note to see its headings here.',
  outlineEmpty: 'This note has no headings.',
  emptyVault: 'No notes yet. Create one with the first button above.',
  resize: 'Resize the sidebar',
  /** PLAN 4.22: the sidebar collapses to a bar. */
  collapse: 'Collapse sidebar (Ctrl+\\)',
  expand: 'Show sidebar (Ctrl+\\)',
  expandLabel: 'Expand sidebar',
  collapseLabel: 'Collapse sidebar',
  tree: 'Notes and folders',
  openInNewTab: 'Open in new tab',
  rename: 'Rename',
  duplicate: 'Duplicate',
  copyPath: 'Copy path',
  delete: 'Delete',
  pathCopied: 'Path copied',
  sameName: 'Another item here has the same name, apart from letter case',
  trashTitle: 'Trash',
  searchTitle: 'Search',
  trashEmpty: 'The Trash is empty.',
  backToNotes: 'Back to notes',
  restore: 'Restore',
  deleteForever: 'Delete forever',
  emptyTrash: 'Empty Trash',
  deletedOn: (date: string, device: string) => `Deleted ${date} on ${device}`,
  items: (n: number) => (n === 1 ? '1 item inside' : `${String(n)} items inside`),
  trashKeeps: (days: number) => `Items are deleted forever after ${String(days)} days.`,
} as const;

/** Texts of notices, confirmations and errors (PLAN 4.1, 4.3). */
export const notices = {
  undo: 'Undo',
  movedToTrash: (name: string) => `“${name}” moved to the Trash`,
  deletedElsewhere: (name: string) => `“${name}” was deleted on another device`,
  moved: (name: string) => `“${name}” moved`,
  restored: (name: string) => `“${name}” restored`,
  deletedForever: (n: number) =>
    n === 1 ? 'Deleted forever' : `${String(n)} items deleted forever`,
  confirmDeleteForever: (name: string) => `Delete “${name}” forever? This cannot be undone.`,
  confirmEmptyTrash: 'Delete everything in the Trash forever? This cannot be undone.',
  cancel: 'Cancel',
  operationFailed: 'That did not work: ',
  saveFailed: 'This note could not be saved. Tamanduá keeps your text and tries again.',
  retry: 'Retry',
  exportNow: 'Export now',
} as const;

/** Why a name or an operation was refused (PLAN 4.3). */
export const problems = {
  empty: 'A name cannot be empty.',
  'too-long': 'Names can have at most 200 characters.',
  'forbidden-character': 'Names cannot contain < > : " / \\ | ? *',
  'control-character': 'Names cannot contain control characters.',
  'trailing-dot-or-space': 'Names cannot end with a dot or a space.',
  reserved: 'Windows reserves this name (CON, PRN, AUX, NUL, COM1–9, LPT1–9).',
  'dot-name': 'Names cannot start with a dot.',
  'sibling-clash': 'Another item here already has this name.',
  'not-found': 'That item no longer exists.',
  'not-a-folder': 'Items can only go into a folder.',
  'into-itself': 'A folder cannot go inside itself.',
  'not-a-note': 'Only notes can be duplicated.',
} as const;

/** Texts of the status bar and the tab bar (PLAN 4.1). */
export const status = {
  saving: 'Saving',
  saved: 'Saved',
  notSaved: 'Not saved',
  words: (n: number) => (n === 1 ? '1 word' : `${String(n)} words`),
  closeTab: 'Close',
  noNote: 'No note open',
  emptyPane: 'Open a note from the sidebar or with Ctrl+O, or create one with New note.',
  openFailed: 'Could not open the note: ',
  largeNote:
    'This note is very long, so it is shown as plain text: no live preview or colours while it is open.',
} as const;

/** Texts of tabs, panes and the split view (PLAN 4.6). */
export const tabs = {
  newTab: 'New note in a new tab',
  splitRight: 'Split right',
  closeSplit: 'Close the split',
  moveToLeft: 'Move to the left pane',
  moveToRight: 'Move to the right pane',
  textColor: 'Text colour (Alt+T)',
  textColorNoSelection: 'Text colour (Alt+T): select some text first',
  /** PLAN 4.20: the button's name, and its tooltip with the count. */
  deleteChecked: 'Delete checked items',
  deleteCheckedCount: (n: number): string => `Delete checked items (${String(n)})`,
  deleteCheckedNone: 'Delete checked items: this note has none',
  deletedChecked: (n: number): string =>
    `Deleted ${String(n)} checked ${n === 1 ? 'item' : 'items'}`,
  keptChecked: (n: number): string =>
    `${String(n)} kept because ${n === 1 ? 'it has' : 'they have'} unchecked items under ${n === 1 ? 'it' : 'them'}`,
  nothingToDelete: (n: number): string =>
    `Nothing deleted: ${String(n)} checked ${n === 1 ? 'item has' : 'items have'} unchecked items under ${n === 1 ? 'it' : 'them'}`,
  undoStale: 'The note has changed since; Ctrl+Z or History can bring the items back.',
  snapshotFailed: 'Nothing deleted: the note could not be kept in History first.',
  /** A table could not be sorted (PLAN 4.19): History comes first. */
  snapshotFailedEdit: 'Nothing changed: the note could not be kept in History first.',
  /** PLAN 4.6: the list of a pane's tabs when not all fit. */
  allTabs: 'All tabs',
  exportPdf: 'Export to PDF',
  leftPane: 'Left pane',
  rightPane: 'Right pane',
  divider: 'Resize the panes',
} as const;

/** Texts of the note's title above its text (PLAN 4.21). */
export const noteTitleText = {
  label: 'Note title',
} as const;

/** Texts of the text colour palette (PLAN 4.14). */
export const textColor = {
  label: 'Text colour',
  names: {
    yellow: 'Yellow',
    orange: 'Orange',
    red: 'Red',
    magenta: 'Magenta',
    violet: 'Violet',
    blue: 'Blue',
    cyan: 'Cyan',
    green: 'Green',
  },
  custom: 'Custom colour',
  customPlaceholder: '#rrggbb',
  customHint: 'Six hex digits, with or without #',
  apply: 'Apply',
  remove: 'Remove colour',
  nothingColoured: 'The selection has no text that can be coloured.',
} as const;

/** Callouts (PLAN 4.17). */
export const calloutText = {
  /** The title a new callout starts with, selected so typing replaces it. */
  placeholderTitle: 'Title',
} as const;

/** The right-click menu in notes (PLAN 4.18, 4.19; DECISIONS A1 item 4). */
export const menuText = {
  format: 'Format',
  paragraph: 'Paragraph',
  insert: 'Insert',
  bold: 'Bold',
  italic: 'Italic',
  strikethrough: 'Strikethrough',
  highlight: 'Highlight',
  highlightColors: { gold: 'Gold', green: 'Green', yellow: 'Yellow', red: 'Red' },
  removeHighlight: 'Remove highlight',
  inlineCode: 'Inline code',
  inlineMath: 'Inline math',
  textColor: 'Text colour…',
  clearFormatting: 'Clear formatting',
  bulletList: 'Bullet list',
  numberedList: 'Numbered list',
  taskList: 'Task list',
  heading: (level: number): string => `Heading ${String(level)}`,
  body: 'Body',
  quote: 'Quote',
  link: 'Link',
  footnote: 'Footnote',
  table: 'Table',
  callout: 'Callout',
  calloutFamilies: { note: 'Note', warning: 'Warning', quote: 'Quote' },
  rule: 'Horizontal rule',
  codeBlock: 'Code block',
  mathBlock: 'Math block',
  row: 'Row',
  column: 'Column',
  addRowBefore: 'Add row before',
  addRowAfter: 'Add row after',
  moveRowUp: 'Move row up',
  moveRowDown: 'Move row down',
  duplicateRow: 'Duplicate row',
  deleteRow: 'Delete row',
  addColumnBefore: 'Add column before',
  addColumnAfter: 'Add column after',
  moveColumnLeft: 'Move column left',
  moveColumnRight: 'Move column right',
  alignLeft: 'Align left',
  alignCentre: 'Align centre',
  alignRight: 'Align right',
  duplicateColumn: 'Duplicate column',
  deleteColumn: 'Delete column',
  sortAscending: 'Sort by column (A to Z)',
  sortDescending: 'Sort by column (Z to A)',
  deleteTable: 'Delete table',
  removeHeader: 'Remove header',
  restoreHeader: 'Use first row as header',
  /** The menu's accessible name. */
  label: 'Note menu',
} as const;

/** Tables (PLAN 4.19). */
export const tableText = {
  /** The header cells of a table made by Insert ▸ Table. */
  column: (n: number): string => `Column ${String(n)}`,
  /** The strips along a drawn table's edges (M10e gate, Felipe's `Table.png`). */
  addRowBelow: 'Add row below',
  addColumnRight: 'Add column to the right',
} as const;

/** Texts of printing and Export to PDF (PLAN 4.11). */
export const printText = {
  failed: 'The note could not be prepared for printing: ',
  /**
   * The box of an image whose contents have not reached this device; a missing image and one from
   * the internet print with live preview's texts (`images`).
   */
  imagePending: (path: string) => `Image not on this device yet: ${path}`,
} as const;

/** Texts of the calendar and the week chip (PLAN 4.8). English month and weekday names in version 1. */
export const calendar = {
  tab: 'Calendar',
  label: 'Calendar with ISO week numbers',
  /** The summary line, around the current week and year, which show in gold. */
  summaryBefore: 'Today is in week ',
  summaryMiddle: ' of ',
  summaryAfter: '.',
  years: 'Years',
  previousYear: (year: number) => `Show ${String(year)}`,
  nextYear: (year: number) => `Show ${String(year)}`,
  today: 'Today',
  todayTitle: 'Back to the current year',
  months: [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ],
  /** Column headers: the week number, then Monday to Sunday. */
  weekNumber: 'WN',
  weekNumberTitle: 'ISO week number',
  weekdaysShort: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
  weekdays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
  /** The footer: "2026 is not a leap year and has 53 weeks. It starts on a Thursday and ends on a Thursday." */
  facts: (year: number, leap: boolean, weeks: number, first: string, last: string) =>
    `${String(year)} is ${leap ? 'a' : 'not a'} leap year and has ${String(weeks)} weeks. It starts on a ${first} and ends on a ${last}.`,
  currentWeek: 'This week',
  chip: (week: number) => `WN ${String(week).padStart(2, '0')}`,
  chipTitle: (week: number, year: number) =>
    `Week ${String(week)} of ${String(year)}. Open the calendar (Alt+C)`,
  loadFailed: 'The calendar could not be loaded. Reload the app to try again.',
} as const;

/** Texts of the quick switcher (PLAN 4.6). */
export const switcher = {
  label: 'Quick switcher',
  placeholder: 'Find or create a note…',
  noMatch: 'No note matches.',
  create: (name: string) => `Create “${name}”`,
  hintNavigate: '↑↓ to move',
  hintOpen: 'Enter to open',
  hintNewTab: 'Ctrl+Enter in a new tab',
  hintCreate: 'Enter to create',
  hintClose: 'Esc to close',
} as const;

/** Texts of the search across all notes, in the sidebar (PLAN 4.7, Ctrl+Shift+F). */
export const searchView = {
  placeholder: 'Search all notes',
  label: 'Search all notes',
  clear: 'Clear',
  results: 'Search results',
  searching: 'Searching…',
  noResults: 'No results',
  invalid: 'Not a valid regular expression',
  failed: 'Search failed: ',
  summary: (matches: number, notes: number) =>
    `${matches === 1 ? '1 match' : `${String(matches)} matches`} in ${
      notes === 1 ? '1 note' : `${String(notes)} notes`
    }`,
  capped: (n: number) =>
    `Showing the first ${n.toLocaleString('en')} matches. Add words to the search to narrow it.`,
  matchesInNote: (n: number) => (n === 1 ? '1 match' : `${String(n)} matches`),
  collapse: 'Collapse',
  expand: 'Expand',
  backToNotes: 'Back to notes',
} as const;

/** Texts of find and replace in the note (PLAN 4.7, Ctrl+F and Ctrl+H). */
export const find = {
  label: 'Find and replace',
  find: 'Find',
  replace: 'Replace',
  previous: 'Previous match (Shift+Enter)',
  next: 'Next match (Enter)',
  matchCase: 'Match case',
  wholeWord: 'Whole word',
  regexp: 'Regular expression',
  showReplace: 'Show replace (Ctrl+H)',
  hideReplace: 'Hide replace',
  replaceOne: 'Replace',
  replaceAll: 'Replace all',
  close: 'Close (Esc)',
  noResults: 'No results',
  invalid: 'Not a valid regular expression',
  position: (current: number, total: number) => `${String(current)} of ${String(total)}`,
  total: (n: number) => (n === 1 ? '1 match' : `${String(n)} matches`),
  capped: (n: number) => `${String(n)}+ matches`,
} as const;

/** Texts of files in the vault (PLAN 4.3). */
export const files = {
  notOnDevice: "This device does not have this file's contents.",
  size: (bytes: number) =>
    bytes < 1024
      ? `${String(bytes)} bytes`
      : bytes < 1024 * 1024
        ? `${(bytes / 1024).toFixed(1)} KB`
        : `${(bytes / 1024 / 1024).toFixed(1)} MB`,
} as const;

/** Texts of live preview's images and pasted images (PLAN 4.2, 4.3 "Image links"). */
export const images = {
  /** The box in place of an image the vault does not have; names the path. */
  missing: (path: string) => `Missing image: ${path}`,
  /** The box in place of an image from the internet, which the app never loads (PLAN 2). */
  external: (url: string) => `Images from the internet are not shown: ${url}`,
  /** The placeholder of an image whose contents have not arrived on this device yet. */
  pending: 'Waiting for this image to arrive from another device…',
  /** A pasted or dropped image over the sync limit. */
  tooLarge: (name: string) => `${name} is larger than 7 MB, the most an image can be.`,
  /** A pasted or dropped file that is not one of the image types. */
  notAnImage: 'Only PNG, JPEG, GIF, WebP and SVG images can be pasted or dropped into a note.',
  /** Storing a pasted image failed. */
  pasteFailed: 'The image could not be stored. Nothing was changed.',
} as const;

/** Texts of the History view (PLAN 4.3, "Local snapshots"). */
export const history = {
  menu: 'History',
  title: 'History on this device',
  close: 'Close',
  empty:
    'No snapshots yet. One is kept when a note was edited and then left alone for 5 minutes, and when its tab closes.',
  restore: 'Restore this version',
  restored: (when: string) => `Restored the version of ${when}. Ctrl+Z undoes it.`,
  reasons: {
    idle: 'after editing',
    close: 'tab closed',
    remote: 'before a change from another device',
    merge: 'before a merge',
    restore: 'before a restore',
  },
} as const;

/** Texts of export, import and the reminder (PLAN 4.15). */
export const transfer = {
  exported: (name: string) => `Exported ${name}`,
  exportedMissing: (name: string, n: number) =>
    `Exported ${name}. ${String(n)} image(s) were left out: this device does not have their contents.`,
  downloadMd: 'Download as .md',
  exportFolder: 'Export folder',
  importHere: 'Import here',
  reminder: (days: number | null) =>
    days === null
      ? 'Your notes have never been exported. An export is a plain copy that needs neither Tamanduá nor a passphrase.'
      : `Your notes were last exported ${String(days)} days ago, and they have changed since.`,
  later: 'Later',
  summaryTitle: 'Import finished',
  summaryCounts: (notes: number, files: number, folders: number) =>
    `${String(notes)} notes, ${String(files)} images and ${String(folders)} folders imported.`,
  renamedTitle: 'Renamed',
  skippedTitle: 'Skipped',
  reasons: {
    hidden: 'starts with a dot',
    'not-utf8': 'not UTF-8 text',
    'too-large': 'larger than 7 MB',
    unsupported: 'not a Markdown note or a supported image',
  },
  undoImport: 'Undo import',
  undone: 'Everything this import created is in the Trash.',
  close: 'Close',
} as const;

/** Texts of the Settings dialog (PLAN 4.13, 4.15, 4.16). */
export const settingsText = {
  title: 'Settings',
  close: 'Close',
  sections: {
    appearance: 'Appearance',
    editor: 'Editor',
    files: 'Files',
    data: 'Data',
    sync: 'Sync',
    about: 'About',
  },
  /** One line under each section's heading (M11 gate: the sections look like About). */
  intros: {
    appearance: 'How your notes look. Like every setting, these follow you to your other devices.',
    editor: 'How notes open and behave while you write.',
    files: 'What the tree shows, where pasted images go, and how long the Trash keeps things.',
    data: 'Your notes as plain Markdown files: export them, import more, or remove them from this device.',
    sync: 'Your notes on every device, encrypted here before they leave.',
    about: '',
  },
  saveFailed: 'The settings could not be saved on this device. They apply until you reload.',
  themeTitle: 'Theme',
  themes: { tamandua: 'Tamanduá Light', solarized: 'Solarized Light' },
  fontTitle: 'Font for notes',
  fontHint: 'Used in every note and when printing. The interface and code keep their own fonts.',
  fontSample: 'Ação, coração e pão: the quick brown fox jumps over the lazy dog.',
  unknownFont:
    'A newer version of Tamanduá chose a font this version lacks; notes show in the first font.',
  fontSize: 'Font size',
  fontSizeHint: 'Alt+= and Alt+- change it, Alt+0 resets it.',
  px: (n: number) => `${String(n)} px`,
  lineHeight: 'Line height',
  lineHeightHint: 'The space between the lines of a paragraph.',
  textTitle: 'Text',
  statusBarTitle: 'Status bar',
  readableWidth: 'Readable line width',
  readableWidthHint: (px: number) =>
    `Keeps the text column at most ${String(px)} px wide, centred.`,
  weekChip: 'Week chip in the status bar',
  weekChipHint: 'Shows the ISO week number, for example WN 47; a click opens the calendar.',
  newTabTitle: 'New tabs start in',
  newTabPreview: 'Live preview',
  newTabSource: 'Source mode',
  newTabPreviewHint: 'Formatting is drawn; the Markdown shows on the line you are editing.',
  newTabSourceHint: 'The Markdown as it is written, every character visible. Ctrl+E switches.',
  notesTitle: 'Notes',
  alwaysNewTab: 'Always open notes in a new tab',
  alwaysNewTabHint:
    'A click on a note opens a new tab; Ctrl+click then opens it in the current tab.',
  strikeChecked: 'Strike through checked items',
  strikeCheckedHint: 'Checked tasks are already lighter; this also draws a line through them.',
  showNoteTitle: 'Show note title',
  showNoteTitleHint:
    'The note’s name above its text, where it can be renamed, and at the top of the PDF.',
  confirmDelete: 'Confirm before deleting forever',
  confirmDeleteHint: 'Asks before "Delete forever" and "Empty Trash".',
  trashSection: 'Trash',
  trashTitle: 'Keep items in the Trash for',
  trashHint: (min: number, max: number) =>
    `Then they are deleted forever, on every device. ${String(min)} to ${String(max)} days.`,
  days: 'days',
  reminderTitle: 'Remind me to export after',
  reminderHint: (min: number, max: number) => `${String(min)} to ${String(max)} days.`,
  reminderNever: 'Never remind me',
  showAllFiles: 'Show all files in the tree',
  showAllFilesHint: 'Images in the vault appear in the tree and open in a viewer.',
  pastedTitle: 'Pasted images go to',
  pastedNoteFolder: "The note's own folder",
  pastedAttachments: 'A subfolder named "attachments" in the note\'s folder',
  pastedNoteFolderHint: 'The image sits beside the note.',
  pastedAttachmentsHint:
    'Created the first time an image is pasted, so images stay out of the way.',
  treeTitle: 'Tree',
  exportTitle: 'Export',
  exportWarning:
    'An export is not encrypted: anyone who gets the archive can read your notes. It is also the one backup that needs neither the passphrase nor the database.',
  includeTrash: 'Include the Trash (under .trash/)',
  includeTrashHint: 'Items in the Trash go into a .trash folder of the archive.',
  exportVault: 'Export vault',
  removeTitle: 'Remove all data from this device',
  removeWarning:
    'Export first: this deletes every note, file and snapshot from this browser. With sync on, the database keeps its copy and other devices are not affected.',
  removeButton: 'Remove all data…',
  dangerTitle: 'Remove from this device',
  removeConfirm:
    'Remove every note, file and snapshot from this browser? This cannot be undone here. Export first if this device holds notes no other device has.',
  removeConfirmLabel: 'Remove',
  lastExport: (when: string | null) =>
    when === null ? 'Never exported from this device.' : `Last exported from this device: ${when}.`,
  importTitle: 'Import Markdown',
  importHint:
    'Folders keep their structure. .md and .markdown files become notes; PNG, JPEG, GIF, WebP and SVG images up to 7 MB become files. Nothing that exists is changed.',
  importTarget: 'Import into',
  importTargetHint: 'The folder the imported notes and folders go into.',
  importWhat: 'What to import',
  importWhatHint: 'Loose .md files, a .zip, or a whole folder with its subfolders.',
  topLevel: '(top level)',
  chooseFiles: 'Choose files or a .zip…',
  chooseFolder: 'Choose a folder…',
  busy: 'Working…',
} as const;

/** The names of the guide notes (PLAN 7, M11). Their texts are in `vault/guides/`. */
export const guideNames = {
  manual: 'Tamanduá manual',
  markdown: 'Writing in Markdown',
} as const;

/** Texts of Settings → About (PLAN 4.16, 5.9 rule 7). */
export const aboutText = {
  tagline: 'Markdown notes that work offline and stay in step, encrypted, between your computers.',
  channels: { stable: 'Stable', next: 'Test version (next)' },
  versionLabel: 'Version',
  channelLabel: 'Channel',
  commitLabel: 'Commit',
  builtLabel: 'Built',
  usageLabel: 'Space used',
  storageTitle: 'Storage on this device',
  persistTitle: {
    persistent: 'Storage is persistent',
    'not-yet': 'Storage is not persistent yet',
    unsupported: 'Storage state unknown',
  },
  persist: {
    persistent: 'The browser will not remove your notes to free space.',
    'not-yet':
      'Brave decides by itself, from how much you use Tamanduá and whether it is installed; Tamanduá asks again at every start. Installing the app usually helps.',
    unsupported: 'This browser cannot say whether its storage is persistent.',
  },
  usage: (used: string) => `about ${used}`,
  tipTitle: 'Tip: keep your notes safe in Brave',
  braveAdvice: [
    'Your notes live in Brave\'s storage for this site. In the Shields panel for this site, keep "Forget me when I close this site" off, and keep the site off any "clear data on exit" list.',
    '"Clear browsing data" with "Cookies and other site data" ticked erases the notes on this device, whatever else is set. Export first (Settings → Data), or leave that box unticked.',
  ],
  installTitle: 'Install as an app',
  installHint:
    'Installed, Tamanduá opens in its own window from the desktop or the Start menu, and works offline like any other app.',
  installButton: 'Install as an app',
  installed: 'Tamanduá is installed as an app on this device.',
  installMenu: 'To install it, use Brave\'s menu: "Install Tamanduá".',
  notInstalled: 'Running in a browser tab',
  installDismissed: "Not installed. You can install it later from here or from Brave's menu.",
  resetTitle: 'Reset app files',
  resetHint:
    'If Tamanduá misbehaves after an update, this removes its files from the browser and loads them again from the internet. Your notes and settings stay on this device.',
  resetButton: 'Reset app files',
  resetOffline: 'Needs a connection: the files are loaded again from the internet.',
  resetConfirm:
    'Reset the app files? Everything is saved first, then Tamanduá reloads from the internet. Your notes and settings stay on this device.',
  resetFailed: 'The app files could not be reset: ',
  diagnosticsTitle: 'Diagnostics',
  diagnosticsHint:
    'Copies the version, the browser, the storage state and the recent log, for a bug report. Never any note text, name, key or passphrase.',
  diagnosticsButton: 'Copy diagnostics',
  diagnosticsCopied: 'Copied.',
  diagnosticsFailed: 'The clipboard refused the text: ',
  guidesTitle: 'Guide notes',
  guidesHint:
    'Opens "Tamanduá manual" and "Writing in Markdown": from the Trash if they are there, as new notes if they were deleted forever. Notes you changed are left as they are.',
  guidesButton: 'Add the guide notes',
  toolsTitle: 'Tools',
  licencesHint: 'Tamanduá is built with open-source software and fonts.',
  licencesLink: 'Third-party licences',
} as const;

/** Texts of sync: setting up, the key, the chip and its details (PLAN 4.5). */
export const syncText = {
  startTitle: 'Start a new synced vault',
  connectTitle: 'Connect to my vault',
  deviceName: 'Name of this device',
  passphrase: 'Passphrase',
  passphraseAgain: 'Passphrase again',
  passphraseAdvice:
    'At least 12 characters; four or more random words are best. Anyone who obtains your sync key can try guesses offline, so a long passphrase matters. A forgotten passphrase cannot be recovered: keep it in your password manager.',
  syncKey: 'Sync key',
  syncKeyHint: '32 letters and digits. Spaces and dashes are ignored.',
  start: 'Create the vault',
  connect: 'Connect',
  cancel: 'Back',
  working: 'Working…',
  downloading: (done: string) => `Downloading your notes… ${done}`,
  mismatch: 'The two passphrases differ.',
  tooShort: 'The passphrase needs at least 12 characters.',
  badKey: 'A sync key is 32 letters and digits.',
  problems: {
    'no-vault': 'There is no vault under this key. Check the key.',
    'newer-format': 'This vault was made by a newer version of Tamanduá. Reload to update.',
    'wrong-passphrase': 'The passphrase does not open this vault.',
    damaged: "This vault's info record is damaged.",
  },
  unreachable: 'The database could not be reached: ',
  keyTitle: 'Your sync key',
  keyAdvice:
    'Store this key and your passphrase in your password manager now. On your other devices, choose "Connect to my vault" and enter both. A device whose storage was cleared needs both again.',
  copy: 'Copy key',
  copied: 'Copied',
  done: 'I stored them',
  show: 'Show',
  hide: 'Hide',
  settingsLocal:
    'Your notes are only on this device. Starting a synced vault creates a sync key, encrypts every note with your passphrase on this device, and uploads it.',
  connectInstead: 'Connect to my vault instead',
  connectButton: 'Connect…',
  startInstead: 'Start a new synced vault instead',
  settingsConnectHint:
    'Connecting merges the vault with the notes already on this device. Nothing is deleted on either side.',
  rename: 'Rename',
  stateTitle: 'State',
  offTitle: 'Sync is off',
  otherDeviceTitle: 'Already syncing on another device?',
  connectInsteadHint:
    'Use the sync key and passphrase from that device; the notes here are merged in.',
  lastSyncLabel: 'Last sync',
  notSyncedYet: 'Not synced yet',
  estimateLabel: 'Space in the database',
  deviceNameHint: 'Other devices show it, for example in the names of conflict copies.',
  checkHint: 'Type it to make sure the one you stored is right.',
  forgetButton: 'Forget',
  toolsTitle: 'Tools',
  disconnectTitle: 'Stop syncing here',
  disconnectButton: 'Disconnect…',
  estimate: (size: string) => `About ${size} of the free plan's 1 GB is used by this vault.`,
  checkTitle: 'Check passphrase',
  check: 'Check',
  passphraseRight: 'The passphrase is right.',
  forget: 'Forget the passphrase on this device',
  forgetHint:
    'Sync pauses until the passphrase is typed again. The notes stay readable on this device.',
  pausedTitle: 'Sync is paused on this device',
  resumeHint: 'Type the passphrase to resume syncing.',
  resume: 'Resume',
  repair: 'Repair sync',
  repairHint:
    'Downloads the whole vault again and merges it with this device. Nothing is deleted on either side.',
  repaired: 'Repair finished.',
  disconnect: 'Disconnect this device',
  disconnectHint:
    'Stops sync and forgets the key and the passphrase on this device. The notes stay here.',
  disconnectConfirm:
    'Disconnect this device? Sync stops and the key is forgotten here; the notes stay on this device and in the database.',
  moveKey: 'Move to a new key',
  moveKeyHint:
    'Makes a new sync key and passphrase, and uploads everything on this device under them. Your other devices then show "Moved · new key needed" until you give them the new key and passphrase. This is also how to change the passphrase.',
  moveKeyOldData:
    "The old key's data stays in the database until you delete /tamandua/<old key> in the Firebase console.",
  moveSubmit: 'Move to the new key',
  moveUploading: (done: number, total: number) =>
    `Uploading under the new key… ${String(done)} of ${String(total)}`,
  movedDone: 'The vault is under the new key, and your other devices will be told.',
  movedAlready:
    'The vault is under the new key. The old key was already marked as moved, so your other devices will not be told by themselves: give them the new key and passphrase.',
  movePending:
    'The vault is under the new key, but some changes have not uploaded yet, so your other devices have not been told. Try again once this device is online.',
  moveFinish: 'Tell the other devices now',
  movedTitle: 'Your vault moved to a new key',
  movedHint:
    'Another device moved this vault to a new key. Enter the new key and passphrase from that device: the notes here merge with the vault under the new key, and nothing is deleted on either side.',
  thisDevice: 'This device',
  lastSync: (when: string | null) => (when === null ? 'Not synced yet' : `Last sync: ${when}`),
  chip: {
    synced: 'Synced',
    syncing: 'Syncing…',
    offline: (n: number) => (n === 0 ? 'Offline' : `Offline · ${String(n)} waiting`),
    paused: 'Paused · passphrase needed',
    moved: 'Moved · new key needed',
    problem: 'Sync problem',
  },
  detailsTitle: 'Sync',
  unreadable: 'Could not be read from the database (this device keeps its copy):',
  tooLarge: 'Too large to sync (over 4 MB of text), kept on this device:',
  lastError: 'Last error:',
  retry: 'Retry',
  overwrite: "Overwrite with this device's copy",
  movedDetails:
    'Your vault moved to a new key on another device. Sync has stopped here; get the new key and passphrase from that device and connect with them in Settings → Sync.',
  movedInvalid:
    "This vault's 'moved' marker is not valid, so it is not believed and sync carries on.",
  streamCheck: 'Change stream:',
  pending: (n: number) => (n === 1 ? '1 change to upload' : `${String(n)} changes to upload`),
  conflictBanner: (copy: string) =>
    `Another device changed the same lines of this note. This device's text stays here; the other version is in “${copy}”.`,
  openOther: 'Open the other version',
  dismiss: 'Dismiss',
  deletionCancelled: (folder: string, item: string) =>
    `“${folder}” was not deleted: “${item}” inside it was changed on another device.`,
  foldersRestored: (names: readonly string[]) =>
    names.length === 1
      ? `“${names[0] ?? ''}” came back from the Trash: something inside it was changed on a device that had not seen the deletion.`
      : `${String(names.length)} folders came back from the Trash: things inside them were changed on a device that had not seen the deletion.`,
} as const;
