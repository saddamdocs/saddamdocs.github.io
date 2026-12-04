/**
 * Tests of live preview's block layer (PLAN 4.2, 6.1): the table model a rendered table draws,
 * and when the block field rebuilds. A cursor moving through ordinary text must not rebuild it
 * (PLAN 6.1, "Performance"); moving into or out of a table or an image must; a composition only
 * maps it (PLAN 4.2, "Accented input"); a change in the vault's images rebuilds it on request.
 *
 * Talks to: `src/lib/editor/livePreview/blocks.ts`, `widgets/table.ts`, `images.ts`,
 * `src/lib/editor/language.ts`.
 */

import { ensureSyntaxTree, syntaxTree } from '@codemirror/language';
import { EditorSelection, EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import type { SyntaxNode } from '@lezer/common';
import { describe, expect, it } from 'vitest';
import { markdownSupport } from '../../src/lib/editor/language.ts';
import { blockPreview, refreshBlocks } from '../../src/lib/editor/livePreview/blocks.ts';
import { imageHost, type ImageHost } from '../../src/lib/editor/livePreview/images.ts';
import { tableModel } from '../../src/lib/editor/livePreview/widgets/table.ts';

/** A parsed state with live preview's block layer. */
function stateOf(doc: string, cursor = 0, host?: ImageHost): EditorState {
  const state = EditorState.create({
    doc,
    selection: EditorSelection.cursor(cursor),
    extensions: [markdownSupport(), blockPreview(), host === undefined ? [] : imageHost.of(host)],
  });
  ensureSyntaxTree(state, state.doc.length, 5000);
  return state;
}

/** The block decorations of a state. */
function blocksOf(state: EditorState): unknown {
  return state.facet(EditorView.decorations).map((d) => (typeof d === 'function' ? null : d));
}

/** The first node of a name. */
function find(state: EditorState, name: string): SyntaxNode {
  let found: SyntaxNode | null = null;
  syntaxTree(state).iterate({
    enter: (ref) => {
      if (found === null && ref.name === name) found = ref.node;
    },
  });
  if (found === null) throw new Error(`no ${name}`);
  return found;
}

describe('the table model (PLAN 4.2, "Table")', () => {
  const doc = [
    '| Name | **Bold** | Right |',
    '| :--- | :---: | ---: |',
    '| a \\| b | `code` | [link](https://e.org) |',
    '| short |',
    '| one | two | three | four |',
  ].join('\n');
  const state = stateOf(`${doc}\n`);
  const model = tableModel(state, find(state, 'Table'));
  const texts = (cells: readonly { runs: readonly { text: string }[] }[]): string[] =>
    cells.map((c) => c.runs.map((r) => r.text).join(''));

  it('reads the alignment of each column', () => {
    expect(model.align).toEqual(['left', 'center', 'right']);
  });
  it('shows cell text without markers, escapes resolved', () => {
    expect(texts(model.header)).toEqual(['Name', 'Bold', 'Right']);
    expect(texts(model.rows[0] ?? [])).toEqual(['a | b', 'code', 'link']);
  });
  it('styles bold, code and link runs', () => {
    expect(model.header[1]?.runs[0]?.classes).toEqual(['cm-lp-strong']);
    expect(model.rows[0]?.[1]?.runs[0]?.classes).toEqual(['cm-lp-code']);
    expect(model.rows[0]?.[2]?.runs[0]?.classes).toEqual(['cm-lp-link']);
  });
  it('pads short rows and drops extra cells, as GFM does', () => {
    expect(texts(model.rows[1] ?? [])).toEqual(['short', '', '']);
    expect(texts(model.rows[2] ?? [])).toEqual(['one', 'two', 'three']);
  });
  it('keeps formulas and coloured text in cells (PLAN 6.1, 4.14)', () => {
    const s = stateOf(
      '| A | B |\n| - | - |\n| $x^2$ | <span style="color:#DC322F">red **b**</span> |\n',
    );
    const row = tableModel(s, find(s, 'Table')).rows[0] ?? [];
    expect(row[0]?.runs).toEqual([{ text: '$x^2$', classes: [], math: 'x^2' }]);
    expect(row[1]?.runs).toEqual([
      { text: 'red ', classes: [], color: '#dc322f' },
      { text: 'b', classes: ['cm-lp-strong'], color: '#dc322f' },
    ]);
  });
  it('knows where each cell starts, for clicks', () => {
    const cell = model.rows[0]?.[1];
    expect(cell === undefined ? '' : state.sliceDoc(cell.from, cell.from + 6)).toBe('`code`');
  });
});

describe('when the block field rebuilds (PLAN 6.1, "Performance")', () => {
  const doc =
    'Some text here.\n\n| a | b |\n| - | - |\n| 1 | 2 |\n\n![pic](pic.png)\n\nMore text.\n';
  it('keeps its decorations while the cursor moves through ordinary text', () => {
    const state = stateOf(doc, 1);
    const moved = state.update({ selection: EditorSelection.cursor(5) }).state;
    expect(blocksOf(moved)).toEqual(blocksOf(state));
    const [before] = state.facet(EditorView.decorations);
    const [after] = moved.facet(EditorView.decorations);
    expect(after).toBe(before);
  });
  it('rebuilds when the cursor enters a table, showing its source', () => {
    const state = stateOf(doc, 1);
    const inTable = state.update({ selection: EditorSelection.cursor(doc.indexOf('| 1')) }).state;
    const [before] = state.facet(EditorView.decorations);
    const [after] = inTable.facet(EditorView.decorations);
    expect(after).not.toBe(before);
  });
  it('only maps its decorations during a composition', () => {
    const state = stateOf(doc, 1);
    const cell = doc.indexOf('| 1') + 2;
    const tables = (s: EditorState): number => {
      let n = 0;
      for (const set of s.facet(EditorView.decorations)) {
        if (typeof set === 'function') continue;
        set.between(0, s.doc.length, (_from, _to, deco) => {
          if ((deco.spec as { widget?: { kind?: string } }).widget?.kind === 'table') n += 1;
        });
      }
      return n;
    };
    expect(tables(state)).toBe(1);
    const change = { changes: { from: cell, insert: 'é' }, selection: { anchor: cell + 1 } };
    // A composition that leaves the cursor in the table keeps the table drawn...
    const composing = state.update({ ...change, userEvent: 'input.type.compose' }).state;
    expect(tables(composing)).toBe(1);
    // ...while ordinary typing there reveals its source.
    expect(tables(state.update({ ...change, userEvent: 'input.type' }).state)).toBe(0);
  });
  it('asks the host again on refreshBlocks', () => {
    const asked: string[] = [];
    const host: ImageHost = {
      resolve: (path) => {
        asked.push(path);
        return { kind: 'missing', path };
      },
      read: () => Promise.resolve(null),
      subscribe: () => () => undefined,
    };
    const state = stateOf(doc, 1, host);
    expect(asked).toEqual(['pic.png']);
    state.update({ effects: refreshBlocks.of(null) }).state.facet(EditorView.decorations);
    expect(asked).toEqual(['pic.png', 'pic.png']);
  });
});

/** Each block decoration of a state, as text: range, widget kind and detail. */
function describeBlocks(state: EditorState): string[] {
  const out: string[] = [];
  for (const source of state.facet(EditorView.decorations)) {
    if (typeof source === 'function') continue;
    for (let cursor = source.iter(); cursor.value !== null; cursor.next()) {
      const spec = cursor.value.spec as { widget?: { kind?: string; detail?: string } };
      const widget = spec.widget;
      out.push(
        `${String(cursor.from)}-${String(cursor.to)} ${widget?.kind ?? ''} ${widget?.detail ?? ''}`,
      );
    }
  }
  return out;
}

describe('rebuilding only what an edit reached (PLAN 6.1, "Performance")', () => {
  const start = [
    '# Title',
    '',
    'Text with ![a](a.png) inline.',
    '',
    '| A | B |',
    '| - | - |',
    '| 1 | 2 |',
    '',
    '```js',
    'const x = 1;',
    '```',
    '',
    '![b](b.png)',
    '',
    '> ![c](c.png)',
    '',
    '- item ![d](d.png)',
    '',
    '| C |',
    '| - |',
    '| 3 |',
    '',
    '$$',
    'x^2',
    '$$',
    '',
    '- $$y$$',
    '',
    'End.',
  ].join('\n');
  const host: ImageHost = {
    resolve: (path) => ({ kind: 'missing', path }),
    read: () => Promise.resolve(null),
    subscribe: () => () => undefined,
  };
  const pieces = [
    '`',
    '```',
    '|',
    '\n',
    '\n\n',
    '!',
    '[',
    ']',
    '(',
    ')',
    '- ',
    '> ',
    'a',
    ' ',
    '#',
    '$',
    '$$',
  ];

  it.each([7, 1234, 99991, 31337, 271828])(
    'gives the same decorations as a whole rebuild, over 400 random edits (seed %i)',
    (first) => {
      let seed = first;
      const random = (n: number): number => {
        // Park–Miller: exact in doubles, so the sequence never collapses.
        seed = (seed * 48271) % 2147483647;
        return seed % n;
      };
      let state = stateOf(start, start.length, host);
      for (let step = 0; step < 400; step += 1) {
        const length = state.doc.length;
        const from = random(length + 1);
        const to = random(3) === 0 ? Math.min(length, from + 1 + random(8)) : from;
        const insert = random(4) === 0 && to > from ? '' : (pieces[random(pieces.length)] ?? 'a');
        const after = length - (to - from) + insert.length;
        const cursor = random(2) === 0 ? from + insert.length : random(after + 1);
        state = state.update({
          changes: { from, to, insert },
          selection: EditorSelection.cursor(cursor),
        }).state;
        ensureSyntaxTree(state, state.doc.length, 5000);
        const fresh = stateOf(state.doc.toString(), cursor, host);
        expect(
          describeBlocks(state),
          `step ${String(step)}: ${JSON.stringify(state.doc.toString())}`,
        ).toEqual(describeBlocks(fresh));
      }
    },
  );
});
