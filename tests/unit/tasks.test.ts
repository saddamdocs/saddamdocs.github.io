/**
 * Deleting checked tasks (PLAN-ADDENDUM-1 8.2): every case the addendum lists, the tidying of
 * blank lines and numbers, and the count the button shows.
 */

import { EditorState } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import { markdownSupport } from '../../src/lib/editor/language.ts';
import { countCheckedTasks, deleteCheckedTasks } from '../../src/lib/editor/tasks.ts';

/** A state with the app's Markdown. */
function state(text: string): EditorState {
  return EditorState.create({ doc: text, extensions: [markdownSupport()] });
}

/** The text after deleting, and the counts. */
function run(text: string): { text: string; deleted: number; kept: number } {
  const s = state(text);
  const result = deleteCheckedTasks(s);
  return {
    text: result.changes.apply(s.doc).toString(),
    deleted: result.deleted,
    kept: result.kept,
  };
}

/** Lines joined. */
const lines = (...l: string[]): string => l.join('\n');

describe('deleteCheckedTasks', () => {
  it('deletes the checked items of a flat list', () => {
    expect(run(lines('- [ ] a', '- [x] b', '- [ ] c', '- [X] d', '- [ ] e'))).toEqual({
      text: lines('- [ ] a', '- [ ] c', '- [ ] e'),
      deleted: 2,
      kept: 0,
    });
  });

  it('accepts *, + and numbers as markers', () => {
    expect(run(lines('* [x] a', '+ [x] b', '* [ ] c')).text).toBe('* [ ] c');
  });

  it('deletes checked items under an unchecked parent', () => {
    expect(run(lines('- [ ] parent', '  - [x] done', '  - [ ] open', 'After'))).toEqual({
      text: lines('- [ ] parent', '  - [ ] open', 'After'),
      deleted: 1,
      kept: 0,
    });
  });

  it('keeps a checked item with an unchecked task under it, and looks at the ones below', () => {
    const text = lines(
      '- [x] parent',
      '  - [x] done below',
      '  - [ ] still open',
      '    - [x] done deeper',
      '- [x] alone',
    );
    expect(run(text)).toEqual({
      text: lines('- [x] parent', '  - [ ] still open'),
      deleted: 3,
      kept: 1,
    });
  });

  it('deletes everything nested under a deleted item, plain items included', () => {
    expect(run(lines('- [x] parent', '  - plain child', '  - [x] done', '- [ ] next'))).toEqual({
      text: '- [ ] next',
      deleted: 2,
      kept: 0,
    });
  });

  it('deletes tasks in a quote and in a callout', () => {
    const text = lines(
      '> - [x] quoted',
      '> - [ ] open',
      '',
      '> [!NOTE] Tasks',
      '> - [x] in a callout',
      '> - [ ] open too',
    );
    expect(run(text).text).toBe(lines('> - [ ] open', '', '> [!NOTE] Tasks', '> - [ ] open too'));
  });

  it('leaves `- [x]` in a code block, front matter and math alone', () => {
    const text = lines(
      '---',
      'tags: [x]',
      '---',
      '```',
      '- [x] code',
      '```',
      '',
      '$$',
      '- [x] math',
      '$$',
      '',
      '    - [x] indented code',
      '',
      '- [x] real',
    );
    const out = run(text);
    expect(out.deleted).toBe(1);
    expect(out.text).toBe(text.slice(0, text.lastIndexOf('\n\n- [x] real')));
  });

  it('renumbers a numbered task list from its first number', () => {
    expect(run(lines('3. [ ] a', '4. [x] b', '5. [ ] c', '6. [x] d', '7. [ ] e')).text).toBe(
      lines('3. [ ] a', '4. [ ] c', '5. [ ] e'),
    );
    expect(run(lines('1) [x] a', '2) [ ] b')).text).toBe('1) [ ] b');
  });

  it('leaves other numbering as typed', () => {
    expect(run(lines('1. [ ] a', '1. [x] b', '1. [ ] c')).text).toBe(lines('1. [ ] a', '1. [ ] c'));
    expect(run(lines('2. [ ] a', '7. [x] b', '9. [ ] c')).text).toBe(lines('2. [ ] a', '9. [ ] c'));
  });

  it('deletes a checked item with its continuation lines and paragraphs', () => {
    const text = lines('- [x] done', '  more of it', '', '  a second paragraph', '- [ ] open');
    expect(run(text).text).toBe('- [ ] open');
  });

  it('handles a last line with no line break', () => {
    expect(run(lines('Text', '- [ ] a', '- [x] b'))).toMatchObject({
      text: lines('Text', '- [ ] a'),
    });
    expect(run(lines('- [ ] a', '- [x] b', '')).text).toBe(lines('- [ ] a', ''));
  });

  it('brings no blank lines together, and leaves none at the start or the end', () => {
    expect(run(lines('Before', '', '- [x] a', '', 'After')).text).toBe(
      lines('Before', '', 'After'),
    );
    expect(run(lines('- [x] a', '', '- [x] b', '', 'After')).text).toBe('After');
    expect(run(lines('Before', '', '- [x] a', '', '- [x] b')).text).toBe('Before');
    // A blank line that was already there stays.
    expect(run(lines('Before', '', '', '- [ ] a', '- [x] b')).text).toBe(
      lines('Before', '', '', '- [ ] a'),
    );
  });

  it('empties a note where everything is checked', () => {
    expect(run(lines('- [x] a', '- [x] b'))).toEqual({ text: '', deleted: 2, kept: 0 });
  });

  it('changes nothing where nothing is checked', () => {
    const s = state(lines('# Title', '- [ ] a', '- plain', '1. [ ] b'));
    const result = deleteCheckedTasks(s);
    expect(result.changes.empty).toBe(true);
    expect(result.deleted).toBe(0);
    expect(result.kept).toBe(0);
  });
});

describe('countCheckedTasks', () => {
  it('counts checked items at any depth, in quotes, never in code', () => {
    const text = lines('- [x] a', '  - [X] b', '- [ ] c', '> - [x] d', '```', '- [x] code', '```');
    expect(countCheckedTasks(state(text))).toBe(3);
    expect(countCheckedTasks(state('- [ ] a'))).toBe(0);
  });
});
