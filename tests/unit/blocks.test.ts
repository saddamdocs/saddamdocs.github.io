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
