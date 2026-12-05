/**
 * Tests of the typing behaviour of PLAN 4.2 that runs on the editor state alone: Ctrl+B, Ctrl+I,
 * Ctrl+K, Tab and Shift+Tab on lists, Enter continuing lists, tasks and quotes, and the tab mode in
 * the workspace. Auto-pairing, wrapping on a typed marker, the checkbox and the composition guard
 * need a browser and are in `tests/ui/live-preview.spec.ts`.
 *
 * Talks to: `src/lib/editor/typing.ts`, `src/lib/editor/language.ts`, `src/lib/workspace/model.ts`.
 */

import { ensureSyntaxTree } from '@codemirror/language';
import {
  EditorSelection,
  EditorState,
  type SelectionRange,
  type StateCommand,
  type Transaction,
} from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import { markdownSupport } from '../../src/lib/editor/language.ts';
import {
  continueMarkup,
  indentList,
  insertLink,
  toggleEmphasis,
} from '../../src/lib/editor/typing.ts';
import { emptyWorkspace, openNote, setTabMode } from '../../src/lib/workspace/model.ts';

/**
 * Runs a command on a text with `‸` cursors and `«…»` selections; returns the text with the
 * resulting selection marked the same way.
 */
function run(command: StateCommand, source: string): string {
  let text = '';
  const ranges: SelectionRange[] = [];
  let anchor = -1;
  for (const ch of source) {
    if (ch === '‸') ranges.push(EditorSelection.cursor(text.length));
    else if (ch === '«') anchor = text.length;
    else if (ch === '»') ranges.push(EditorSelection.range(anchor, text.length));
    else text += ch;
  }
  let state = EditorState.create({
    doc: text,
    selection: EditorSelection.create(ranges),
    extensions: [EditorState.allowMultipleSelections.of(true), markdownSupport()],
  });
  ensureSyntaxTree(state, state.doc.length, 5000);
  command({
    state,
    dispatch: (tr: Transaction) => {
      state = tr.state;
    },
  });
  const doc = state.doc.toString();
  const marks: { pos: number; mark: string }[] = [];
  for (const r of state.selection.ranges) {
    if (r.empty) marks.push({ pos: r.head, mark: '‸' });
    else marks.push({ pos: r.from, mark: '«' }, { pos: r.to, mark: '»' });
  }
  marks.sort((a, b) => b.pos - a.pos);
  let out = doc;
  for (const m of marks) out = out.slice(0, m.pos) + m.mark + out.slice(m.pos);
  return out;
}

describe('Ctrl+B and Ctrl+I (PLAN 4.2)', () => {
  it('wraps a selection in bold and keeps it selected', () => {
    expect(run(toggleEmphasis(2), 'a «word» b')).toBe('a **«word»** b');
  });
  it('unwraps bold around a selection', () => {
    expect(run(toggleEmphasis(2), 'a **«word»** b')).toBe('a «word» b');
  });
  it('puts the cursor between new markers when nothing is selected', () => {
    expect(run(toggleEmphasis(2), 'a ‸ b')).toBe('a **‸** b');
    expect(run(toggleEmphasis(1), 'a ‸ b')).toBe('a *‸* b');
  });
  it('tells italic from bold', () => {
    expect(run(toggleEmphasis(1), '*«word»*')).toBe('«word»');
    expect(run(toggleEmphasis(1), '**«word»**')).toBe('***«word»***');
    expect(run(toggleEmphasis(1), '***«word»***')).toBe('**«word»**');
    expect(run(toggleEmphasis(2), '***«word»***')).toBe('*«word»*');
  });
  it('acts on every range', () => {
    expect(run(toggleEmphasis(2), '«a» «b»')).toBe('**«a»** **«b»**');
  });
});

describe('Ctrl+K (PLAN 4.2)', () => {
  it('makes selected text a link and puts the cursor in the parentheses', () => {
    expect(run(insertLink, 'see «the site» now')).toBe('see [the site](‸) now');
  });
  it('makes a selected URL the target', () => {
    expect(run(insertLink, '«https://example.org»')).toBe('[‸](https://example.org)');
  });
  it('inserts an empty link at the cursor', () => {
    expect(run(insertLink, 'a ‸')).toBe('a [‸]()');
  });
});

describe('Tab and Shift+Tab (PLAN 4.2)', () => {
  it('indents a list item by one tab', () => {
    expect(run(indentList(1), '- a\n- b‸')).toBe('- a\n\t- b‸');
  });
  it('indents every selected item', () => {
    expect(run(indentList(1), '- a\n- «b\n- c»')).toBe('- a\n\t- «b\n\t- c»');
  });
  it('outdents by a tab or by up to four spaces', () => {
    expect(run(indentList(-1), '- a\n\t- b‸')).toBe('- a\n- b‸');
    expect(run(indentList(-1), '- a\n  - b‸')).toBe('- a\n- b‸');
  });
  it('inserts a tab outside a list', () => {
    expect(run(indentList(1), 'text‸')).toBe('text\t‸');
  });
});

describe('Enter (PLAN 4.2)', () => {
  it('continues a bullet list', () => {
    expect(run(continueMarkup, '- one‸')).toBe('- one\n- ‸');
  });
  it('continues a numbered list with the next number', () => {
    expect(run(continueMarkup, '1. one‸')).toBe('1. one\n2. ‸');
  });
  it('continues a task list with an open task', () => {
    expect(run(continueMarkup, '- [x] done‸')).toBe('- [x] done\n- [ ] ‸');
  });
  it('continues a quote', () => {
    expect(run(continueMarkup, '> said‸')).toBe('> said\n> ‸');
  });
  it('ends the list on an empty item', () => {
    expect(run(continueMarkup, '- one\n- ‸')).toBe('- one\n‸');
    expect(run(continueMarkup, '1. one\n2. ‸')).toBe('1. one\n‸');
    expect(run(continueMarkup, '- [x] one\n- [ ] ‸')).toBe('- [x] one\n‸');
  });
  it('moves an empty nested item out one level', () => {
    expect(run(continueMarkup, '- one\n\t- ‸')).toBe('- one\n- ‸');
  });
  it('continues a callout from its title line and from its body (PLAN-ADDENDUM-1 7.1)', () => {
    expect(run(continueMarkup, '> [!NOTE] Title‸')).toBe('> [!NOTE] Title\n> ‸');
    expect(run(continueMarkup, '> [!NOTE] Title\n> Body‸')).toBe('> [!NOTE] Title\n> Body\n> ‸');
  });
  it('leaves a quote on an empty quote line', () => {
    expect(run(continueMarkup, '> said\n> ‸')).toBe('> said\n‸');
  });
  it('ends a list inside a quote, keeping the quote', () => {
    expect(run(continueMarkup, '> - one\n> - ‸')).toBe('> - one\n> ‸');
  });
  it('splits an item when the cursor is inside it', () => {
    expect(run(continueMarkup, '- on‸e')).toBe('- on\n- ‸e');
  });
});

describe('the tab mode (PLAN 4.2, rule 4)', () => {
  it('is kept per tab in the workspace', () => {
    const ws = openNote(emptyWorkspace(), 'note1', { mode: 'preview' });
    const tab = ws.panes[0]?.tabs[0];
    expect(tab?.mode).toBe('preview');
    const next = setTabMode(ws, tab?.id ?? '', 'source');
    expect(next.panes[0]?.tabs[0]?.mode).toBe('source');
    expect(setTabMode(ws, 'nope', 'source')).toEqual(ws);
  });
});
