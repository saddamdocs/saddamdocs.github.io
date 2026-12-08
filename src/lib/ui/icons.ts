/**
 * The shapes of the app's icons, drawn by `Icon.svelte`: simple stroke shapes drawn for Tamanduá
 * on a 24 × 24 grid, and the menus' icons, copied from Lucide (PLAN 4.18, DECISIONS A1
 * item 4). No icon library is loaded.
 *
 * Talks to: nothing.
 */

/** Every icon by name: one or more SVG path strings. */
export const ICON_PATHS = {
  'note-plus': [
    'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z',
    'M14 3v5h5',
    'M12 11v6M9 14h6',
  ],
  'folder-plus': [
    'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
    'M12 10v6M9 13h6',
  ],
  search: ['M11 4a7 7 0 1 0 0 14a7 7 0 1 0 0-14z', 'M20 20l-4-4'],
  calendar: ['M4 6h16v14H4z', 'M4 10h16', 'M8 3v4M16 3v4'],
  trash: ['M4 7h16', 'M6 7l1 13h10l1-13', 'M9 7V4h6v3', 'M10 11v6M14 11v6'],
  // A cogwheel: eight teeth and a hole in the middle.
  settings: [
    'M19.08 9.23 L21.84 10.24 L21.84 13.76 L19.08 14.77 L18.96 15.05 L20.20 17.72 L17.72 20.20 L15.05 18.96 L14.77 19.08 L13.76 21.84 L10.24 21.84 L9.23 19.08 L8.95 18.96 L6.28 20.20 L3.80 17.72 L5.04 15.05 L4.92 14.77 L2.16 13.76 L2.16 10.24 L4.92 9.23 L5.04 8.95 L3.80 6.28 L6.28 3.80 L8.95 5.04 L9.23 4.92 L10.24 2.16 L13.76 2.16 L14.77 4.92 L15.05 5.04 L17.72 3.80 L20.20 6.28 L18.96 8.95 Z',
    'M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6z',
  ],
  chevron: ['M9 6l6 6-6 6'],
  'arrow-up': ['M12 19V5', 'M6 11l6-6 6 6'],
  'arrow-down': ['M12 5v14', 'M6 13l6 6 6-6'],
  image: ['M4 5h16v14H4z', 'M4 16l5-5 4 4 3-3 4 4', 'M15 8.5v.01'],
  close: ['M6 6l12 12M18 6L6 18'],
  restore: ['M9 14L4 9l5-5', 'M4 9h10a6 6 0 0 1 0 12h-3'],
  back: ['M15 18l-6-6 6-6'],
  plus: ['M12 5v14M5 12h14'],
  /** Two columns side by side: the split button (PLAN 4.6). */
  split: ['M4 5h16v14H4z', 'M12 5v14'],
  /** A letter A over a bar: the text-colour button (PLAN 4.14). */
  'text-color': ['M7 16l5-12 5 12', 'M9 11h6', 'M5 20h14'],
  /** A checked box with a cross beside it: "Delete checked items" (PLAN 4.20). */
  'tasks-delete': ['M4 5h11v11H4z', 'M7 10.5l2 2 3.5-4', 'M16 15l5 5M21 15l-5 5'],
  /** A panel with its left column: collapse and expand the sidebar (PLAN 4.22). */
  sidebar: ['M4 5h16v14H4z', 'M9 5v14'],
  /** Pointing down: the "All tabs" button (PLAN 4.6). */
  'chevron-down': ['M6 9l6 6 6-6'],
  // Lucide icons (ISC licence, lucide-static 1.88.0; THIRD_PARTY_LICENSES.md), copied for the
  // menus of PLAN 4.18, 4.19 (DECISIONS A1 item 4). Rectangles and lines are
  // written as paths; the shapes are Lucide's.
  brush: [
    'm11 10 3 3',
    'M6.5 21A3.5 3.5 0 1 0 3 17.5a2.62 2.62 0 0 1-.708 1.792A1 1 0 0 0 3 21z',
    'M9.969 17.031 21.378 5.624a1 1 0 0 0-3.002-3.002L6.967 14.031',
  ],
  pilcrow: ['M13 4v16', 'M17 4v16', 'M19 4H9.5a4.5 4.5 0 0 0 0 9H13'],
  'list-plus': ['M16 5H3', 'M11 12H3', 'M16 19H3', 'M18 9v6', 'M21 12h-6'],
  bold: ['M6 12h9a4 4 0 0 1 0 8H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h7a4 4 0 0 1 0 8'],
  italic: ['M19 4H10', 'M14 20H5', 'M15 4L9 20'],
  strikethrough: ['M16 4H9a3 3 0 0 0-2.83 4', 'M14 12a4 4 0 0 1 0 8H6', 'M4 12h16'],
  highlighter: [
    'm9 11-6 6v3h9l3-3',
    'm22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4',
  ],
  'code-xml': ['m18 16 4-4-4-4', 'm6 8-4 4 4 4', 'm14.5 4-5 16'],
  code: ['m16 18 6-6-6-6', 'm8 6-6 6 6 6'],
  sigma: [
    'M18 7V5a1 1 0 0 0-1-1H6.5a.5.5 0 0 0-.4.8l4.5 6a2 2 0 0 1 0 2.4l-4.5 6a.5.5 0 0 0 .4.8H17a1 1 0 0 0 1-1v-2',
  ],
  eraser: [
    'M21 21H8a2 2 0 0 1-1.42-.587l-3.994-3.999a2 2 0 0 1 0-2.828l10-10a2 2 0 0 1 2.829 0l5.999 6a2 2 0 0 1 0 2.828L12.834 21',
    'm5.082 11.09 8.828 8.828',
  ],
  list: ['M3 5h.01', 'M3 12h.01', 'M3 19h.01', 'M8 5h13', 'M8 12h13', 'M8 19h13'],
  // Lucide "list-tree": the table of contents (M10f gate).
  'list-tree': [
    'M8 5h13',
    'M13 12h8',
    'M13 19h8',
    'M3 10a2 2 0 0 0 2 2h3',
    'M3 5v12a2 2 0 0 0 2 2h3',
  ],
  'list-ordered': [
    'M11 5h10',
    'M11 12h10',
    'M11 19h10',
    'M4 4h1v5',
    'M4 9h2',
    'M6.5 20H3.4c0-1 2.6-1.925 2.6-3.5a1.5 1.5 0 0 0-2.6-1.02',
  ],
  'square-check': [
    'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z',
    'm16 9-5.5 5.5L8 12',
  ],
  'heading-1': ['M4 12h8', 'M4 18V6', 'M12 18V6', 'm17 12 3-2v8'],
  'heading-2': ['M4 12h8', 'M4 18V6', 'M12 18V6', 'M21 18h-4c0-4 4-3 4-6 0-1.5-2-2.5-4-1'],
  'heading-3': [
    'M4 12h8',
    'M4 18V6',
    'M12 18V6',
    'M17.5 10.5c1.7-1 3.5 0 3.5 1.5a2 2 0 0 1-2 2',
    'M17 17.5c2 1.5 4 .3 4-1.5a2 2 0 0 0-2-2',
  ],
  'align-left': ['M21 5H3', 'M15 12H3', 'M17 19H3'],
  'align-center': ['M21 5H3', 'M17 12H7', 'M19 19H5'],
  'align-right': ['M21 5H3', 'M21 12H9', 'M21 19H7'],
  quote: [
    'M16 3a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2 1 1 0 0 1 1 1v1a2 2 0 0 1-2 2 1 1 0 0 0-1 1v2a1 1 0 0 0 1 1 6 6 0 0 0 6-6V5a2 2 0 0 0-2-2z',
    'M5 3a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2 1 1 0 0 1 1 1v1a2 2 0 0 1-2 2 1 1 0 0 0-1 1v2a1 1 0 0 0 1 1 6 6 0 0 0 6-6V5a2 2 0 0 0-2-2z',
  ],
  'file-pen-line': [
    'M14.364 13.634a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506l4.013-4.009a1 1 0 0 0-3.004-3.004z',
    'M14.487 7.858A1 1 0 0 1 14 7V2',
    'M20 19.645V20a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l2.516 2.516',
    'M8 18h1',
  ],
  table: [
    'M12 3v18',
    'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z',
    'M3 9h18',
    'M3 15h18',
  ],
  minus: ['M5 12h14'],
  'square-sigma': [
    'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z',
    'M15 9a1 1 0 0 0-.999-1H9.499a.5.5 0 0 0-.416.777l1.774 2.67a1 1 0 0 1 0 1.107l-1.774 2.67a.5.5 0 0 0 .416.776h4.602a.9.9 0 0 0 .9-.9',
  ],
  link: [
    'm11 6 1.5-1.5a5 5 0 0 1 8.415 3.51A5 5 0 0 1 19.5 11.5L18 13',
    'm13 18-1.5 1.5a5 5 0 0 1-8.415-3.51A5 5 0 0 1 4.5 12.5L6 11',
    'm9 15 6-6',
  ],
  'arrow-down-a-z': [
    'm3 16 4 4 4-4',
    'M7 20V4',
    'M20 8h-5',
    'M15 10V6.5a2.5 2.5 0 0 1 5 0V10',
    'M15 14h5l-5 6h5',
  ],
  'arrow-up-z-a': [
    'm3 8 4-4 4 4',
    'M7 4v16',
    'M15 4h5l-5 6h5',
    'M15 20v-3.5a2.5 2.5 0 0 1 5 0V20',
    'M20 18h-5',
  ],
  'panel-top': [
    'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z',
    'M3 9h18',
  ],
  'panel-top-close': [
    'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z',
    'M3 9h18',
    'm9 16 3-3 3 3',
  ],
  'panel-bottom-close': [
    'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z',
    'M3 15h18',
    'm15 8-3 3-3-3',
  ],
  'panel-left-close': [
    'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z',
    'M9 3v18',
    'm16 15-3-3 3-3',
  ],
  'panel-right-close': [
    'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z',
    'M15 3v18',
    'm8 9 3 3-3 3',
  ],
  // Settings → About (M11 gate): a state that is fine, one to look at, and a tip.
  'circle-check': ['M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z', 'M8 12.5l2.7 2.7L16 9.8'],
  'circle-alert': ['M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z', 'M12 7.5v5.5', 'M12 16.5h.01'],
  lightbulb: [
    'M9 18h6',
    'M10 21h4',
    'M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3z',
  ],
  'arrow-left': ['m12 19-7-7 7-7', 'M19 12H5'],
  'arrow-right': ['M5 12h14', 'm12 5 7 7-7 7'],
  copy: [
    'M10 8h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2z',
    'M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2',
  ],
  'trash-2': [
    'M10 11v6',
    'M14 11v6',
    'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6',
    'M3 6h18',
    'M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2',
  ],
} as const;

/** The names of the icons. */
export type IconName = keyof typeof ICON_PATHS;
