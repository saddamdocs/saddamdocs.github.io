/**
 * Every tunable value of the app, each with its unit, its sensible range and what changes when it
 * moves (PLAN 10, "Comments and maintainability"). No other module may hold an unexplained number.
 *
 * Talks to: nothing. Imported by any module that needs a delay, a limit or a version number, and by
 * `scripts/release-notes.ts`, which prints the schema version into the release notes (PLAN 9).
 * Keep this file free of imports so Node.js can load it directly.
 */

/**
 * Version of the IndexedDB schema (PLAN 5.3). Raise it only together with a tested migration.
 * An app that meets a higher number refuses to touch the data (PLAN 4.16), and an older release is
 * safe to put back only while this number is unchanged (PLAN 9). M0 has no database yet; the first
 * schema lands in M1 as version 1.
 */
export const SCHEMA_VERSION = 1;

/**
 * How often a running app asks the server for a new version of itself, in milliseconds
 * (PLAN 4.16: "when the app starts and every hour"). Lower values find updates sooner but cost a
 * request each time; anything under a few minutes is wasteful. Range: 15 minutes to 24 hours.
 */
export const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000;

/**
 * After "Reload" (PLAN 4.16), how long to wait for the new version to take over the page before
 * reloading it anyway, in ms. The service worker normally reloads it within a second; a page that
 * is not controlled by the worker (opened with Ctrl+F5) never hears from it. Range: 1 to 10 s.
 */
export const UPDATE_RELOAD_FALLBACK_MS = 3000;

/**
 * After "Reload", how long to wait for every open note to be saved, in ms, before saying that
 * saving is slow and leaving the page as it is. Range: 3 to 30 s.
 */
export const UPDATE_SAVE_WAIT_MS = 10_000;

/**
 * How long the snackbar stays on screen when it has no action, in milliseconds. Notices with an
 * action (such as "Reload") stay until the user acts. Range: 3 to 10 seconds.
 */
export const SNACKBAR_TIMEOUT_MS = 5000;

/**
 * Timeout for a small request to the database, in milliseconds (PLAN 5.8: "small requests are
 * aborted after 20 s"). Lower values give up sooner on slow networks.
 */
export const SMALL_REQUEST_TIMEOUT_MS = 20_000;

/**
 * Length of a sync key in characters (PLAN 4.5). The database rules require at least 32
 * (Appendix B), so never lower it.
 */
export const SYNC_KEY_LENGTH = 32;

/**
 * Delay before a burst of workspace changes (cursor moves, folder toggles) is written, in ms. The
 * workspace is a convenience; a longer delay means fewer writes and, after a crash, a cursor
 * position slightly out of date. Range: 200 ms to 5 s.
 */
export const WORKSPACE_SAVE_DELAY_MS = 1000;

/**
 * Delay before a structural workspace change (a tab opened or closed, a folder expanded) is
 * written, in ms. Short, because a write started while the page unloads may never commit, and an
 * open tab should survive an immediate reload (PLAN 4.6). Range: 0 to 200 ms.
 */
export const WORKSPACE_PROMPT_SAVE_MS = 50;

/**
 * Save delay after the last keystroke, in ms (PLAN 4.4: 300 ms). Lower values write more often;
 * higher values widen the window an abrupt close could lose. Must stay well under 1 s (PLAN R4).
 */
export const SAVE_DEBOUNCE_MS = 300;

/**
 * Longest time an edit may wait during continuous typing, in ms (PLAN 4.4: 2 s after the first
 * unsaved keystroke).
 */
export const SAVE_MAX_DELAY_MS = 2000;

/**
 * How long the snackbar offers Undo after a deletion or a move, in ms (PLAN 4.3: 5 s).
 */
export const UNDO_TIMEOUT_MS = 5000;

/**
 * How long a page that asked the holder of the one-window lock to step aside waits before taking
 * the lock anyway, in ms (PLAN 5.10: 2 s). Shorter risks taking over before the other window has
 * saved; longer makes "Use it here" feel slow.
 */
export const LOCK_YIELD_TIMEOUT_MS = 2000;

/**
 * How often an open app checks for Trash items past their time, in ms (PLAN 6.3: once a day while
 * the app stays open, besides at start).
 */
export const PURGE_INTERVAL_MS = 24 * 60 * 60 * 1000;

/**
 * Snapshots kept per note on this device (PLAN 4.3: 20). More gives a longer history and uses more
 * of the browser's storage.
 */
export const SNAPSHOT_LIMIT = 20;

/**
 * A note edited and then left alone this long gets a snapshot, in ms (PLAN 4.3: 5 minutes).
 */
export const SNAPSHOT_IDLE_MS = 5 * 60 * 1000;

/**
 * Least time between two snapshots of one note, in ms (PLAN 4.3: 10 minutes). Only a merge
 * (PLAN 6.3) may snapshot sooner.
 */
export const SNAPSHOT_MIN_INTERVAL_MS = 10 * 60 * 1000;

/**
 * Largest file the vault takes, in bytes (PLAN 4.2, 4.15, 5.5: 7,000,000, the sync limit).
 */
export const MAX_FILE_BYTES = 7_000_000;

/**
 * Height of an image not yet drawn on this device, in px: the placeholder's height and the
 * estimate CodeMirror uses until the image is drawn and its height remembered (PLAN 6.1).
 */
export const IMAGE_ESTIMATE_PX = 160;

/**
 * Pause after the last keystroke before the status bar's word count is updated, in ms. Counting on
 * every key would cost a long note part of its frame (PLAN 8, typing budget).
 */
export const WORD_COUNT_DELAY_MS = 300;

/**
 * A note longer than this, in characters, opens as plain text: no live preview, no syntax colours
 * (PLAN 6.1, 8, 11). Measured in M5 (docs/DECISIONS.md): typing at the end of a note costs the
 * Markdown parser about 15 ms at 700,000 characters and 25–30 ms at 1.4 million, in either mode;
 * this leaves a margin under the 16 ms budget. The 10,000-line fixture is about 234,000.
 */
export const LARGE_NOTE_CHARS = 500_000;

/**
 * The narrowest an editor pane may be when the view is split, in px (PLAN 4.6: "a minimum of
 * 320 px per pane"). Lower values allow a pane too narrow to edit in; higher ones make the split
 * unusable on small windows. An editor area narrower than twice this is shared equally.
 */
export const MIN_PANE_WIDTH_PX = 320;

/**
 * How far the pane divider moves for one arrow key press, as a share of the editor area (PLAN 4.6,
 * keyboard resizing of the divider). Range: 0.01 to 0.1.
 */
export const DIVIDER_KEY_STEP = 0.02;

/**
 * The width of the zone at the right edge of the editor area where a dropped tab splits the view,
 * as a share of the area (PLAN 4.6: "dragging a tab to the right edge"). Range: 0.15 to 0.4; wider
 * zones are easier to hit but cover more of the pane.
 */
export const SPLIT_DROP_ZONE = 0.25;

/**
 * The most notes the quick switcher lists (PLAN 4.6, Ctrl+O). The best matches come first, so a
 * longer list only adds poor ones; a shorter one may hide what the user wants. Range: 20 to 200.
 */
export const SWITCHER_MAX_RESULTS = 50;

/**
 * The most matches find in the note counts (PLAN 4.7: "a match count is shown"). Past it the bar
 * says "1000+ matches", so counting a very common query in a very long note stays quick. Range:
 * 100 to 10,000; higher counts cost a full scan of the note after every change.
 */
export const FIND_COUNT_LIMIT = 1000;

/**
 * How long find in the note waits after a change to the text before it counts the matches again,
 * in ms. Typing with the find bar open then costs no count per key press. Range: 50 to 300; longer
 * delays leave a stale count on screen for longer.
 */
export const FIND_COUNT_DELAY_MS = 100;

/**
 * How long the all-notes search waits after the last key press before it searches, in ms (PLAN
 * 4.7: "after a 150 ms pause"). Each pause is one search and one read of every note.
 */
export const SEARCH_DEBOUNCE_MS = 150;

/**
 * The most matches the all-notes search reports (PLAN 4.7: "capped at 1,000 matches, with a
 * notice"). Past it the search stops and the view says so.
 */
export const SEARCH_MAX_MATCHES = 1000;

/**
 * How long the search worker scans before it sends what it found and checks for a newer search,
 * in ms (PLAN 4.7: streaming results; a newer search cancels the one before it). Range: 10 to 50;
 * shorter slices show the first results sooner and cancel faster, at the cost of more messages.
 */
export const SEARCH_SLICE_MS = 25;

/**
 * The longest snippet of a line in the search results, in characters (PLAN 4.7: "the matching
 * line"). A longer line is cut around its first match. Range: 80 to 400.
 */
export const SEARCH_SNIPPET_LENGTH = 160;

/**
 * How many characters a cut snippet keeps before its first match, so the match has some context.
 * Range: 10 to 80; must stay well under `SEARCH_SNIPPET_LENGTH`.
 */
export const SEARCH_SNIPPET_BEFORE = 40;

/**
 * The longest selection Ctrl+Shift+F puts into the all-notes search as its query, in characters,
 * as CodeMirror does for find in the note (PLAN 4.7). A longer selection is rarely a query.
 */
export const SEARCH_PREFILL_MAX = 100;

/**
 * How long the search view waits after a change to the vault before it runs its query again, in
 * ms (PLAN 4.7: results show the current notes). Changes come in bursts (typing saves about once
 * a second, an import many at once); one search after the burst is enough. Range: 300 to 3,000.
 */
export const SEARCH_REFRESH_MS = 1000;

/**
 * How much Alt+= and Alt+- change the font size, in px (PLAN 4.9, 4.12). Range: 1 to 4; the size
 * itself stays within the 10 to 32 px of the setting.
 */
export const FONT_SIZE_STEP = 1;

/**
 * How long after local midnight the calendar and the week chip move to the new day, in ms
 * (PLAN 4.8). The timer fires a little late on purpose, so the clock has passed midnight when it
 * reads the date. Range: 100 to 5,000.
 */
export const MIDNIGHT_MARGIN_MS = 500;

/** The years the calendar can show (PLAN 4.8): its year switcher stops at both ends. */
export const CALENDAR_YEARS = [1, 9999] as const;

/**
 * The largest size a formula may give to a rule or a space (`\rule`, `\kern`), in em (PLAN 4.10,
 * KaTeX's `maxSize`). Without a limit, one mistyped `\rule{9999em}{1em}` makes a line kilometres
 * wide. Range: 10 to 100; real formulas stay under a few em.
 */
export const MATH_MAX_SIZE_EM = 50;

/**
 * How many macro expansions one formula may take (PLAN 4.10, KaTeX's `maxExpand`, whose default
 * this is). It stops a recursive `\def` from freezing the editor. Range: 100 to 10,000.
 */
export const MATH_MAX_EXPAND = 1000;

/**
 * The size of the note's text on the printed page, in pt (PLAN 4.11). The screen's font size
 * setting is for reading on a screen; paper reads well a little smaller. Range: 9 to 14.
 */
export const PRINT_FONT_SIZE_PT = 11;

/**
 * How long the print flow waits for the page's images and fonts before it opens the print dialog
 * anyway, in ms (PLAN 4.11). An image that has not loaded by then prints as an empty box.
 * Range: 1,000 to 30,000.
 */
export const PRINT_WAIT_MS = 10_000;

/**
 * How long the full parse may take before "Delete checked items" acts, in ms (PLAN
 * 4.20). A note is parsed in far less; past it, only the parsed part is considered. Range: 500 ms
 * to 5 s.
 */
export const DELETE_CHECKED_PARSE_BUDGET_MS = 2000;

/**
 * How long the parse may take when the checked tasks are counted for the button's tooltip, in ms
 * (PLAN 4.20); past it, the parsed part is counted. Runs after typing pauses, so it must
 * stay well under a frame's budget times a few. Range: 20 to 200 ms.
 */
export const CHECKED_COUNT_PARSE_BUDGET_MS = 100;

/**
 * How long the pointer rests on a menu entry before its submenu opens, or before another entry's
 * submenu closes, in ms (PLAN 4.18). The pause lets a pointer on its way to a submenu
 * cross the entries between. Shorter feels quicker but closes submenus on the way; longer feels
 * slow. Range: 100 to 400 ms.
 */
export const MENU_SUBMENU_DELAY_MS = 200;

/**
 * The width of the strips along a drawn table's right and bottom edges that add a column or a
 * row (M10e gate), in px. The room is kept whether or not the strip shows, so hovering never moves
 * the text. Range: 10 to 24 px.
 */
export const TABLE_ADD_STRIP_PX = 14;

/**
 * How long the table of contents may parse a long note to its end before it draws the headings
 * parsed so far, in ms (Felipe at the M10f gate, `editor/outline.ts`).
 */
export const OUTLINE_PARSE_MS = 100;

/**
 * The space above a heading of the table of contents, in px, by how many headings it sits under:
 * top-level headings stand apart, the second level a little, deeper levels sit close (Felipe, M10f
 * gate round 2; halved in round 3, "still too much space"). The last value is for every deeper
 * level.
 */
export const OUTLINE_GAPS_PX: readonly number[] = [6, 2, 0];

/** The height of a row of the table of contents, in px: more compact than the tree's (round 3). */
export const OUTLINE_ROW_PX = 22;

/**
 * The widest the text column gets with "Readable line width" on, in px (PLAN 4.9: 700; 750 at
 * Felipe's request, M10f gate round 3). Settings states it.
 */
export const READABLE_WIDTH_PX = 750;

/**
 * How many times a tab coming back corrects its scroll to bring its top line back (PLAN 4.6, M11
 * gate; `editor/setup.ts`, `restoreScroll`). Each pass draws the lines around the target and
 * measures them; two or three settle a long note with tables and images. More only cost frames
 * when the line cannot reach the top (near the end of the note). Range: 2 to 6.
 */
export const SCROLL_RESTORE_TRIES = 4;
