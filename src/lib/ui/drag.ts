/**
 * The drag data types of the app's own drags (PLAN 5.10: HTML5 drag and drop serves tabs, the tree
 * and image drops). A drop target accepts only its own type, so a tab dropped on the tree, or a
 * tree row dropped on a tab bar, does nothing.
 *
 * Talks to: nothing. Used by `TabBar.svelte` and `EditorPane.svelte`.
 */

/** A tab being dragged (PLAN 4.6); the data is the tab's id. */
export const TAB_DRAG_TYPE = 'application/x-tamandua-tab';
