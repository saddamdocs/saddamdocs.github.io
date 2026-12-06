/**
 * Header comments on the files ESLint does not read (PLAN 2, R13; PLAN 10): style sheets,
 * workflows, the page, the icons and the dotfiles. ESLint's `tamandua/file-header` covers
 * TypeScript, JavaScript and Svelte. Part of `npm run check`.
 *
 * Every file git tracks (or would track) is checked by its kind:
 * - `.css`: begins with a block comment;
 * - `.yml`, `.editorconfig`, `.gitignore`, `.gitattributes`, `.prettierignore`: begins with `#`;
 * - `.html`: an HTML comment right after the doctype;
 * - `.svg`: an XML comment within its first three lines;
 * - `tsconfig*.json` (JSON with comments): a `//` comment on its second line.
 *
 * Left out: files that cannot hold a comment (other `.json`, images, fonts), documents (`.md`,
 * `docs/`) and test fixtures, which must stay byte for byte. A kind not named here fails, so a new
 * kind of file is noticed and given a rule.
 *
 * Talks to: git (the file list) and the file system.
 */

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { basename, extname } from 'node:path';

/** One rule: does the file's text start with a header? */
type Rule = (text: string) => boolean;

const hash: Rule = (t) => t.startsWith('#');

/** The rules by extension, or by name for files without one. */
const RULES: Record<string, Rule> = {
  '.css': (t) => t.startsWith('/*'),
  '.yml': hash,
  '.yaml': hash,
  '.editorconfig': hash,
  '.gitignore': hash,
  '.gitattributes': hash,
  '.prettierignore': hash,
  '.html': (t) => /^(<!doctype html>\s*)?<!--/i.test(t),
  '.svg': (t) => t.split('\n').slice(0, 3).join('\n').includes('<!--'),
};

/** Kinds checked elsewhere (ESLint) or that cannot or must not carry a comment. */
const SKIPPED = new Set(['.ts', '.js', '.mjs', '.svelte', '.md', '.png', '.jpg', '.woff2', '.txt']);

/**
 * The header rule for one file.
 *
 * @param path - A path relative to the repository.
 * @returns The rule, `skip`, or `unknown` for a kind no rule covers.
 */
export function ruleFor(path: string): Rule | 'skip' | 'unknown' {
  if (path.startsWith('tests/fixtures/') || path.startsWith('docs/')) return 'skip';
  const name = basename(path);
  if (/^tsconfig.*\.json$/.test(name)) return (t) => /^\{\n\s*\/\//.test(t);
  const ext = name.startsWith('.') && extname(name) === '' ? name : extname(name);
  if (ext === '.json') return 'skip';
  if (SKIPPED.has(ext)) return 'skip';
  return RULES[ext] ?? 'unknown';
}

/**
 * Checks every file of the repository.
 *
 * @returns The problems found, one line each.
 */
function check(): string[] {
  const files = execFileSync('git', [
    'ls-files',
    '-z',
    '--cached',
    '--others',
    '--exclude-standard',
  ])
    .toString('utf8')
    .split('\0')
    .filter((f) => f !== '');
  const problems: string[] = [];
  for (const file of files) {
    const rule = ruleFor(file);
    if (rule === 'skip') continue;
    if (rule === 'unknown') {
      problems.push(`${file}: no header rule for this kind of file (scripts/check-headers.ts)`);
      continue;
    }
    let text: string;
    try {
      text = readFileSync(file, 'utf8');
    } catch {
      continue; // Deleted in the working tree but still in the index.
    }
    if (!rule(text)) problems.push(`${file}: no header comment at the top`);
  }
  return problems;
}

if (import.meta.main) {
  const problems = check();
  for (const p of problems) console.error(p);
  if (problems.length > 0) process.exit(1);
  console.log('headers: OK');
}
