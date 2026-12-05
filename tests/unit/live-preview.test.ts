/**
 * Golden tests of live preview's decorations (PLAN 6.1, "How to check it"): every fixture in
 * `tests/fixtures/live-preview/` against the decoration list stored beside it (inline, then block
 * decorations when there are any, then callout boxes when there are any), plus the reveal rule on
 * its own.
 *
 * Talks to: `src/lib/editor/livePreview/`, `src/lib/editor/language.ts`, the fixtures.
 */

import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { ensureSyntaxTree } from '@codemirror/language';
import { EditorSelection, EditorState, type SelectionRange } from '@codemirror/state';
import type { Decoration, DecorationSet } from '@codemirror/view';
import { describe, expect, it } from 'vitest';
import { markdownSupport } from '../../src/lib/editor/language.ts';
import { buildBlocks } from '../../src/lib/editor/livePreview/blocks.ts';
import { buildInline } from '../../src/lib/editor/livePreview/buildInline.ts';
import { findCalloutBoxes } from '../../src/lib/editor/livePreview/calloutBoxes.ts';
import type { ImageTarget } from '../../src/lib/editor/livePreview/images.ts';
import { isTouched } from '../../src/lib/editor/livePreview/reveal.ts';

const DIR = join(import.meta.dirname, '..', 'fixtures', 'live-preview');

/** Reads cursor and selection marks out of a fixture: `‸` cursor, `«…»` selection. */
function parseFixture(source: string): { text: string; ranges: SelectionRange[] } {
  let text = '';
  const ranges: SelectionRange[] = [];
  let anchor = -1;
  for (const ch of source) {
    if (ch === '‸') ranges.push(EditorSelection.cursor(text.length));
    else if (ch === '«') anchor = text.length;
    else if (ch === '»') ranges.push(EditorSelection.range(anchor, text.length));
    else text += ch;
  }
  if (ranges.length === 0) throw new Error('fixture without a cursor');
  return { text, ranges };
}

/** A state with Tamanduá's language, fully parsed. */
function stateOf(text: string, ranges: SelectionRange[]): EditorState {
  const state = EditorState.create({
    doc: text,
    selection: EditorSelection.create(ranges),
    extensions: [EditorState.allowMultipleSelections.of(true), markdownSupport()],
  });
  ensureSyntaxTree(state, state.doc.length, 5000);
  return state;
}

/** `L:C` of a position. */
function at(state: EditorState, pos: number): string {
  const line = state.doc.lineAt(pos);
  return `${String(line.number)}:${String(pos - line.from)}`;
}

/**
 * The image lookup of the golden tests: a path that starts with `missing` names nothing, a path
 * with a scheme is from the internet, and any other path is a file whose id is the path.
 */
function fakeResolve(path: string): ImageTarget {
  if (/^[a-z]+:/i.test(path)) return { kind: 'external', url: path };
  if (path.startsWith('missing')) return { kind: 'missing', path };
  return { kind: 'file', id: path };
}

/** One decoration as a golden line. */
function describeOne(state: EditorState, from: number, to: number, deco: Decoration): string {
  const spec = deco.spec as {
    class?: string;
    attributes?: { style?: string };
    widget?: { kind?: string; checked?: boolean; detail?: string };
    lp?: string;
    block?: boolean;
  };
  const style = spec.attributes?.style === undefined ? '' : ` [${spec.attributes.style}]`;
  const text = JSON.stringify(state.sliceDoc(from, to));
  if (deco.point && from === to && spec.widget === undefined && spec.lp === undefined) {
    return `line ${String(state.doc.lineAt(from).number)} .${spec.class ?? ''}${style}`;
  }
  const span = `${at(state, from)}-${at(state, to)}`;
  if (spec.widget !== undefined) {
    const checked = spec.widget.checked === undefined ? '' : `:${String(spec.widget.checked)}`;
    const detail = spec.widget.detail === undefined ? '' : `:${spec.widget.detail}`;
    const kind = spec.block === true ? 'block-widget' : 'widget';
    return `${kind}(${spec.widget.kind ?? '?'}${checked}${detail}) ${span} ${text}`;
  }
  if (spec.lp === 'hide') return `hide ${span} ${text}`;
  return `mark ${span} .${spec.class ?? ''} ${text}${style}`;
}

/** Every decoration of a set as golden lines, by position: start, then the longer range first. */
function describeSet(state: EditorState, set: DecorationSet): string {
  const entries: { from: number; to: number; line: string }[] = [];
  set.between(0, state.doc.length, (from, to, deco) => {
    entries.push({ from, to, line: describeOne(state, from, to, deco) });
  });
  entries.sort((a, b) => a.from - b.from || b.to - a.to || a.line.localeCompare(b.line));
  return `${entries.map((e) => e.line).join('\n')}\n`;
}

describe('live preview golden files (PLAN 6.1)', () => {
  const fixtures = readdirSync(DIR).filter((f) => f.endsWith('.md') && f !== 'README.md');
  it('has fixtures', () => {
    expect(fixtures.length).toBeGreaterThan(30);
  });
  for (const file of fixtures) {
    it(file, () => {
      const { text, ranges } = parseFixture(readFileSync(join(DIR, file), 'utf8'));
      const state = stateOf(text, ranges);
      const inline = describeSet(
        state,
        buildInline(state, [{ from: 0, to: state.doc.length }], { selection: state.selection }),
      );
      const blocks = describeSet(
        state,
        buildBlocks(state, { selection: state.selection, resolve: fakeResolve }).decorations,
      );
      const head = inline === '\n' ? '' : inline;
      const withBlocks = blocks === '\n' ? inline : `${head}-- blocks --\n${blocks}`;
      // Callout boxes (PLAN-ADDENDUM-1 7.1), only for fixtures that have any.
      const boxes = findCalloutBoxes(state).map(
        (b) =>
          `box ${at(state, b.from)}-${at(state, b.to)} .${b.className} depth ${String(b.depth)}`,
      );
      const actual =
        boxes.length === 0 ? withBlocks : `${withBlocks}-- boxes --\n${boxes.join('\n')}\n`;
      const goldenPath = join(DIR, file.replace(/\.md$/, '.golden'));
      if (process.env.UPDATE_GOLDEN === '1' || !existsSync(goldenPath)) {
        writeFileSync(goldenPath, actual);
      }
      expect(actual).toBe(readFileSync(goldenPath, 'utf8'));
    });
  }
});

describe('the reveal rule (PLAN 4.2, rules 1 and 2)', () => {
  const doc = EditorState.create({ doc: 'abc def\nghi' }).doc;
  const cursor = (pos: number): EditorSelection => EditorSelection.single(pos);
  it('counts the ends of an inline element as touching', () => {
    expect(isTouched(doc, cursor(4), 4, 7, 'inline')).toBe(true);
    expect(isTouched(doc, cursor(7), 4, 7, 'inline')).toBe(true);
    expect(isTouched(doc, cursor(3), 4, 7, 'inline')).toBe(false);
  });
  it('reveals a line marker from anywhere on its line', () => {
    expect(isTouched(doc, cursor(6), 0, 1, 'line')).toBe(true);
    expect(isTouched(doc, cursor(8), 0, 1, 'line')).toBe(false);
  });
  it('counts a selection that overlaps', () => {
    expect(isTouched(doc, EditorSelection.single(2, 9), 4, 5, 'inline')).toBe(true);
    expect(isTouched(doc, EditorSelection.single(8, 10), 0, 3, 'line')).toBe(false);
  });
  it('checks every range of a multiple selection', () => {
    const sel = EditorSelection.create([EditorSelection.cursor(0), EditorSelection.cursor(10)]);
    expect(isTouched(doc, sel, 9, 11, 'block')).toBe(true);
  });
});
