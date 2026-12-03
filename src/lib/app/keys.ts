/**
 * Key combinations (PLAN 4.12): parsing them from text such as `Ctrl+Shift+\`, and matching a key
 * press against them. Letters match on `event.key`, case-insensitively; punctuation, digits and
 * named keys on `event.code`, so `\`, `=`, `-` and `,` work on Portuguese and US layouts alike.
 * The Meta key never matches, and the modifiers must be exactly those named, so a Ctrl+Alt press
 * (AltGr on Windows) never triggers an Alt shortcut.
 *
 * Spike B (M0) proved this matcher in Brave on Fedora and Windows; it moved here from the probe in
 * M6, when the app's own shortcuts started using it.
 *
 * Talks to: nothing. Used by `app/shortcuts.ts` and the probe's table (`probe/shortcuts.ts`).
 */

/** One key combination, parsed from text such as `Ctrl+Shift+\`. */
export interface Combo {
  /** The text it was parsed from, for display. */
  readonly label: string;
  readonly ctrl: boolean;
  readonly alt: boolean;
  readonly shift: boolean;
  /** Lower-case letter to compare with `event.key`, or null when `code` is used. */
  readonly key: string | null;
  /** `KeyboardEvent.code` to compare, or null when `key` is used. */
  readonly code: string | null;
}

/** `KeyboardEvent.code` for every non-letter key the table uses. */
const CODES: Readonly<Record<string, string>> = {
  '\\': 'Backslash',
  '=': 'Equal',
  '-': 'Minus',
  ',': 'Comma',
  '0': 'Digit0',
  '1': 'Digit1',
  '2': 'Digit2',
  PageDown: 'PageDown',
  PageUp: 'PageUp',
  Right: 'ArrowRight',
  Left: 'ArrowLeft',
  F2: 'F2',
  Delete: 'Delete',
};

/**
 * Parses a combination written as in PLAN 4.12.
 *
 * @param label - For example `Alt+Shift+W` or `Ctrl+\`.
 * @returns The parsed combination.
 * @throws Error when the last part is neither a letter nor a key listed in `CODES`.
 */
export function parseCombo(label: string): Combo {
  // Split on "+" but keep a literal trailing "+" or "-" key intact ("Alt+-" has key "-").
  const parts = label.split(/\+(?=.)/);
  const last = parts.pop() ?? '';
  const mods = new Set(parts);
  const isLetter = /^[A-Za-z]$/.test(last);
  const code = isLetter ? null : (CODES[last] ?? null);
  if (!isLetter && code === null) throw new Error(`Unknown key in shortcut "${label}"`);
  return {
    label,
    ctrl: mods.has('Ctrl'),
    alt: mods.has('Alt'),
    shift: mods.has('Shift'),
    key: isLetter ? last.toLowerCase() : null,
    code,
  };
}

/**
 * Tells whether a key press is exactly this combination: the same modifiers, no Meta key, and the
 * same letter or physical key.
 *
 * @param combo - The combination to test.
 * @param event - The key press, or any object with the same fields.
 * @returns True on a match.
 */
export function matches(
  combo: Combo,
  event: Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey'>,
): boolean {
  if (event.ctrlKey !== combo.ctrl || event.altKey !== combo.alt) return false;
  if (event.shiftKey !== combo.shift || event.metaKey) return false;
  if (combo.key !== null) return event.key.toLowerCase() === combo.key;
  return event.code === combo.code;
}
