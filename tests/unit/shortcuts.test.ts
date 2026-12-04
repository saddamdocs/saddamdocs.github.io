/**
 * Unit tests for the key matcher (`src/lib/app/keys.ts`), the spike B shortcut table
 * (`src/lib/probe/shortcuts.ts`) and the app's own shortcuts (`src/lib/app/shortcuts.ts`), with
 * checks that both tables follow the rules of PLAN 4.12.
 */

import { describe, expect, it } from 'vitest';
import { matches, parseCombo, type Combo } from '../../src/lib/app/keys.ts';
import { APP_SHORTCUTS, shortcutFor } from '../../src/lib/app/shortcuts.ts';
import { SHORTCUTS } from '../../src/lib/probe/shortcuts.ts';

/** A key press with the fields the matcher reads. */
function press(
  key: string,
  code: string,
  mods: { ctrl?: boolean; alt?: boolean; shift?: boolean; meta?: boolean } = {},
): Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey'> {
  return {
    key,
    code,
    ctrlKey: mods.ctrl ?? false,
    altKey: mods.alt ?? false,
    shiftKey: mods.shift ?? false,
    metaKey: mods.meta ?? false,
  };
}

describe('parseCombo', () => {
  it('parses letters, punctuation and named keys', () => {
    expect(parseCombo('Ctrl+Shift+\\')).toMatchObject({
      ctrl: true,
      alt: false,
      shift: true,
      key: null,
      code: 'Backslash',
    });
    expect(parseCombo('Alt+-')).toMatchObject({ alt: true, code: 'Minus' });
    expect(parseCombo('Ctrl+,')).toMatchObject({ ctrl: true, code: 'Comma' });
    expect(parseCombo('Alt+N')).toMatchObject({ alt: true, key: 'n', code: null });
    expect(parseCombo('F2')).toMatchObject({ ctrl: false, code: 'F2' });
  });

  it('rejects keys it does not know', () => {
    expect(() => parseCombo('Ctrl+Space')).toThrow(/Unknown key/);
  });
});

describe('matches (PLAN 4.12: letters by key, the rest by code)', () => {
  it('matches letters case-insensitively', () => {
    const combo = parseCombo('Ctrl+Shift+F');
    expect(matches(combo, press('F', 'KeyF', { ctrl: true, shift: true }))).toBe(true);
    expect(matches(combo, press('f', 'KeyF', { ctrl: true, shift: true }))).toBe(true);
  });

  it('matches punctuation by physical key, whatever the layout prints', () => {
    // On a Portuguese layout the key left of Z is "<" (IntlBackslash); "\" is code Backslash.
    const combo = parseCombo('Ctrl+\\');
    expect(matches(combo, press('\\', 'Backslash', { ctrl: true }))).toBe(true);
    expect(matches(combo, press('~', 'Backslash', { ctrl: true }))).toBe(true);
    expect(
      matches(parseCombo('Alt+Shift+1'), press('!', 'Digit1', { alt: true, shift: true })),
    ).toBe(true);
  });

  it('requires exactly the same modifiers', () => {
    const combo = parseCombo('Ctrl+S');
    expect(matches(combo, press('s', 'KeyS', { ctrl: true, shift: true }))).toBe(false);
    expect(matches(combo, press('s', 'KeyS', { ctrl: true, alt: true }))).toBe(false);
    expect(matches(combo, press('s', 'KeyS', { ctrl: true, meta: true }))).toBe(false);
    expect(matches(combo, press('s', 'KeyS'))).toBe(false);
  });
});

describe('the table follows the rules of PLAN 4.12', () => {
  const combos: Combo[] = SHORTCUTS.flatMap((row) =>
    row.fallback === null ? [row.primary] : [row.primary, row.fallback],
  );

  it('never uses Ctrl+Alt (AltGr on Windows)', () => {
    for (const c of combos) expect(c.ctrl && c.alt, c.label).toBe(false);
  });

  it('never binds a combination the plan reserves for the browser', () => {
    const reserved = [
      'Ctrl+N',
      'Ctrl+T',
      'Ctrl+W',
      'Ctrl+L',
      'Ctrl+R',
      'F5',
      'F11',
      'F12',
      'Ctrl+Shift+I',
      'Ctrl+Shift+J',
      'Ctrl+Shift+C',
      'Ctrl+Shift+A',
      'Ctrl+Shift+B',
      'Ctrl+Shift+M',
      'Ctrl+Shift+N',
      'Ctrl+Shift+O',
      'Ctrl+Shift+Q',
      'Ctrl+Shift+T',
      'Ctrl+Shift+W',
      'Alt+D',
      'Alt+E',
      'Alt+F',
      'Alt+Left',
      'Alt+Right',
      ...['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => `Ctrl+${d}`),
    ];
    const labels = new Set(combos.map((c) => c.label));
    for (const r of reserved) expect(labels.has(r), r).toBe(false);
  });

  it('has no duplicate combination', () => {
    const labels = combos.map((c) => c.label);
    expect(new Set(labels).size).toBe(labels.length);
  });
});

describe("the app's shortcuts (PLAN 4.12, M6 to M9)", () => {
  it('binds only primaries that spike B saw reach the page, never a fallback', () => {
    const primaries = new Set(SHORTCUTS.map((row) => row.primary.label));
    for (const s of APP_SHORTCUTS) expect(primaries.has(s.combo.label), s.combo.label).toBe(true);
  });

  it('binds each action once', () => {
    const actions = APP_SHORTCUTS.map((s) => s.action);
    expect(new Set(actions).size).toBe(actions.length);
  });

  it('finds the shortcut of a key press, on Portuguese and US layouts alike', () => {
    expect(shortcutFor(press('n', 'KeyN', { alt: true }))?.action).toBe('new-note');
    expect(shortcutFor(press('O', 'KeyO', { ctrl: true }))?.action).toBe('quick-switcher');
    // Ctrl+Shift+\ reports "|" on a US layout; the physical key decides.
    expect(shortcutFor(press('|', 'Backslash', { ctrl: true, shift: true }))?.action).toBe(
      'toggle-split',
    );
    expect(shortcutFor(press('\\', 'Backslash', { ctrl: true }))?.action).toBe('toggle-sidebar');
    expect(shortcutFor(press('PageDown', 'PageDown', { alt: true }))?.action).toBe('next-tab');
    expect(shortcutFor(press('PageUp', 'PageUp', { alt: true }))?.action).toBe('previous-tab');
    expect(shortcutFor(press('1', 'Digit1', { alt: true }))?.action).toBe('focus-left');
    expect(shortcutFor(press('2', 'Digit2', { alt: true }))?.action).toBe('focus-right');
    expect(shortcutFor(press(',', 'Comma', { ctrl: true }))?.action).toBe('settings');
    expect(shortcutFor(press('w', 'KeyW', { alt: true }))?.action).toBe('close-tab');
    // M7: find, replace, and the search across all notes (Shift makes the letter a capital).
    expect(shortcutFor(press('f', 'KeyF', { ctrl: true }))?.action).toBe('find');
    expect(shortcutFor(press('h', 'KeyH', { ctrl: true }))?.action).toBe('replace');
    expect(shortcutFor(press('F', 'KeyF', { ctrl: true, shift: true }))?.action).toBe('search-all');
    // M8: the font size, by physical key: a Portuguese layout prints « and ' on those keys.
    expect(shortcutFor(press('=', 'Equal', { alt: true }))?.action).toBe('font-larger');
    expect(shortcutFor(press('«', 'Equal', { alt: true }))?.action).toBe('font-larger');
    expect(shortcutFor(press('-', 'Minus', { alt: true }))?.action).toBe('font-smaller');
    expect(shortcutFor(press("'", 'Minus', { alt: true }))?.action).toBe('font-smaller');
    expect(shortcutFor(press('0', 'Digit0', { alt: true }))?.action).toBe('font-reset');
    // M9: the calendar, by letter, whatever the key's position on the layout.
    expect(shortcutFor(press('c', 'KeyC', { alt: true }))?.action).toBe('calendar');
    expect(shortcutFor(press('C', 'KeyC', { alt: true }))?.action).toBe('calendar');
    expect(shortcutFor(press('c', 'KeyJ', { alt: true }))?.action).toBe('calendar');
  });

  it('opens the calendar only on Alt+C itself (M9)', () => {
    // AltGr+C on a Windows layout arrives as Ctrl+Alt+C, and Ctrl+C copies.
    expect(shortcutFor(press('c', 'KeyC', { ctrl: true, alt: true }))).toBeNull();
    expect(shortcutFor(press('c', 'KeyC', { ctrl: true }))).toBeNull();
    expect(shortcutFor(press('C', 'KeyC', { alt: true, shift: true }))).toBeNull();
    expect(shortcutFor(press('c', 'KeyC'))).toBeNull();
  });

  it('ignores AltGr (Ctrl+Alt on Windows) and the browser’s own keys', () => {
    // AltGr+N on a Windows layout arrives as Ctrl+Alt+N; it must type, not make a note.
    expect(shortcutFor(press('n', 'KeyN', { ctrl: true, alt: true }))).toBeNull();
    expect(shortcutFor(press('w', 'KeyW', { ctrl: true }))).toBeNull();
    expect(shortcutFor(press('t', 'KeyT', { ctrl: true }))).toBeNull();
    // AltGr+0 types "}" on a Portuguese layout; Ctrl+= and Ctrl+- stay the browser's zoom.
    expect(shortcutFor(press('}', 'Digit0', { ctrl: true, alt: true }))).toBeNull();
    expect(shortcutFor(press('=', 'Equal', { ctrl: true }))).toBeNull();
    expect(shortcutFor(press('-', 'Minus', { ctrl: true }))).toBeNull();
  });

  it('lets only saving and the font size run while a dialog is open', () => {
    expect(APP_SHORTCUTS.filter((s) => s.inDialogs).map((s) => s.action)).toEqual([
      'save',
      'font-larger',
      'font-smaller',
      'font-reset',
    ]);
  });
});
