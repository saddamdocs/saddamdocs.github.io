/**
 * The 10,000-line note of PLAN 8 ("Fixtures": generated, not committed), for the typing budget
 * and the large-note fallback. Deterministic: the same text every run. Each block of 50 lines
 * holds every kind of element live preview draws (headings, emphasis, links, lists, tasks, a
 * quote, a code block, a table, an image link), so the decorations are as dense as a real note's.
 * A variant has 510 callouts in its 10,000 lines (PLAN-ADDENDUM-1 7.1, "Performance").
 */

/** One block of 50 lines; `n` makes each block's text a little different. */
function block(n: number, callouts: boolean): string[] {
  const id = String(n);
  const lines = [
    `## Section ${id}`,
    '',
    `Paragraph ${id} with **bold text**, *italic text*, ~~struck~~, ==marked== and \`code\`.`,
    `A [link to section ${id}](https://example.org/${id}) and a bare URL https://example.org/x${id}.`,
    'Uma linha em português com acentos: ação, coração, pão e maçã, para o texto não ser só ASCII.',
    '',
    '- First item of the list',
    '- Second item, long enough to wrap onto another line when the window is narrow enough',
    '\t- A nested item',
    '\t\t- Nested twice',
    '- [ ] A task to do',
    '- [x] A task done',
    '',
    '1. First',
    '2. Second',
    '3. Third',
    '',
    '> A quote with **bold** inside,',
    '> over two lines.',
    '',
    '```js',
    `const value${id} = ${id};`,
    'function twice(x) {',
    '  return x * 2;',
    '}',
    '```',
    '',
    '| Name | Count |',
    '| :--- | ----: |',
    `| row ${id} | ${id} |`,
    '| other | 2 |',
    '',
    `![picture ${id}](images/picture.png)`,
    '',
    '---',
    '',
    'Plain text for the rest of the block, as most of a note is. It has no markup at all, just',
    'words that wrap at the edge of the column and go on for a while before the line ends here.',
    'More plain text follows, a sentence or two per line, the way notes are usually written.',
    'Another line of plain text.',
    '',
    `### Subsection ${id}`,
    '',
    'Text under the subsection, with one **bold** word.',
    'And one more line.',
    '',
    'Closing paragraph of the block.',
    '',
    '',
  ];
  if (!callouts) return lines;
  // The variant of PLAN-ADDENDUM-1 7.1: the quote becomes a callout, and the four lines of plain
  // text become two callouts in odd blocks and one in even ones: 510 callouts in 10,000 lines,
  // the 500 of the addendum and a few more.
  const replace = (at: number, add: string[]): void => {
    lines.splice(at, add.length, ...add);
  };
  replace(lines.indexOf('> A quote with **bold** inside,'), [
    `> [!NOTE] Callout ${id}`,
    '> With **bold** inside.',
  ]);
  const plain = lines.findIndex((l) => l.startsWith('Plain text for the rest'));
  replace(
    plain,
    n % 2 === 1
      ? ['> [!WARNING]', `> A warning in block ${id}.`, '', '> [!quote] Said by someone.']
      : ['> [!tip] A tip', `> In block ${id}, drawn as a note.`],
  );
  return lines;
}

/**
 * The large note.
 *
 * @param lines - How many lines; 10,000 by default (PLAN 6.1, 8).
 * @param callouts - The variant with 510 callouts in 10,000 lines (PLAN-ADDENDUM-1 7.1).
 * @returns The text, `\n` line endings.
 */
export function largeNote(lines = 10_000, callouts = false): string {
  const out: string[] = [];
  for (let n = 1; out.length < lines; n += 1) out.push(...block(n, callouts));
  return out.slice(0, lines).join('\n');
}
