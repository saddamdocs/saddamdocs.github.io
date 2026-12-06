Tamanduá keeps every note as plain Markdown: text with a few marks that say what is a heading, what is bold, what is a list. While you write, it draws each element as it will look and hides the marks, unless the cursor touches them. Put the cursor on any example below to see how it is written, or press Ctrl+E to see the whole note as plain text.

The same marks work in Obsidian and in most other Markdown apps, so your notes stay readable anywhere. Most elements can also be made from the right-click menu.

## Headings

A line that starts with `#` and a space is a heading. More `#` make smaller headings, down to six. The right-click menu's Paragraph ▸ sets levels 1 to 3, and the table of contents lists them all.

```markdown
# A chapter
## A section
### A subsection
```

## Emphasis

```markdown
**bold**, *italic*, ***both***, ~~struck through~~
```

Looks like: **bold**, *italic*, ***both***, ~~struck through~~. `__bold__` and `_italic_` work too. Ctrl+B and Ctrl+I wrap the selection.

## Highlights

```markdown
==gold==, <mark style="background:#d8e1cd">green</mark>, <mark style="background:#f4e6a9">yellow</mark>, <mark style="background:#f2dacf">red</mark>
```

Looks like: ==gold==, <mark style="background:#d8e1cd">green</mark>, <mark style="background:#f4e6a9">yellow</mark>, <mark style="background:#f2dacf">red</mark>. Format ▸ Highlight in the right-click menu writes these for you.

## Text colour

Select some words and press Alt+T, or the text-colour button at the right end of the tab bar, and pick one of eight colours.

```markdown
<span style="color:#dc322f">red text</span> and <span style="color:#268bd2">blue text</span>
```

Looks like: <span style="color:#dc322f">red text</span> and <span style="color:#268bd2">blue text</span>. The colours are meant for a few words, not for long passages.

## Lists

```markdown
- a bullet
- another one
  - indented with Tab
1. a numbered item
2. the next one
```

Looks like:

- a bullet
- another one
  - indented with Tab

1. a numbered item
2. the next one

Enter continues a list; Enter on an empty item ends it. Tab and Shift+Tab indent and outdent.

## Tasks

```markdown
- [ ] something to do
- [x] something done
```

Looks like:

- [ ] something to do
- [x] something done

Click a box to tick it. "Delete checked items", at the right end of the tab bar, removes every ticked task of the note at once, but never one that still has an unticked task under it. Settings → Editor can strike checked items through.

## Quotes

```markdown
> A quote, with a bar on its left.
```

> A quote, with a bar on its left.

## Callouts

A callout is a quote whose first line names a type in `[!…]`, with an optional title after it.

```markdown
> [!NOTE] Remember
> Callouts hold any Markdown: **bold**, lists, code, math.

> [!WARNING]
> Without a title, the type is the title.

> [!QUOTE] A saying
> Quotes and examples have their own colour.
```

> [!NOTE] Remember
> Callouts hold any Markdown: **bold**, lists, code, math.

> [!WARNING]
> Without a title, the type is the title.

> [!QUOTE] A saying
> Quotes and examples have their own colour.

There are three colours. **Warning** is used for `warning`, `caution`, `attention`, `question`, `help` and `faq`; **quote** for `quote`, `cite` and `example`; **note** for `note` and every other type, such as `tip`, `info` or `important`. Insert ▸ Callout in the right-click menu adds one.

## Code

Text between backticks is code: `like this`. A block of code goes between lines of three backticks, with the language after the first:

````markdown
```python
def greet(name):
    return f"Olá, {name}"
```
````

```python
def greet(name):
    return f"Olá, {name}"
```

The language's name shows at the top right, and the code is coloured. Common languages are known, among them JavaScript, TypeScript, Python, HTML, CSS, JSON, SQL, Rust, Go, Java, C, C++, PHP and YAML.

## Tables

```markdown
| Fruit  | Price |
| :----- | ----: |
| Banana |  1.20 |
| Mango  |  2.50 |
```

| Fruit  | Price |
| :----- | ----: |
| Banana |  1.20 |
| Mango  |  2.50 |

Tables are always drawn: click a cell and type in it. Tab and Shift+Tab move between cells, and Enter goes to the cell below. Tab in the last cell adds a row. The thin strips along the table's bottom and right edges add a row or a column. The right-click menu has Row ▸, Column ▸ (add, move, align, duplicate, delete), Sort by column ▸, Remove header and Delete table. Insert ▸ Table makes a new one. A table wider than the page scrolls sideways.

In the second line, `:---` aligns a column left, `:---:` centres it and `---:` aligns it right.

## Links

```markdown
[An example site](https://example.com) and https://example.com
```

Looks like: [An example site](https://example.com) and https://example.com. Ctrl+click opens a link in Brave. Pasting an address over selected text makes a link, and Ctrl+K makes one from the selection. Only `http`, `https` and `mailto` links open.

## Images

```markdown
![A map of the trail](images/trail.png)
```

The image is a file in the vault, found from the note's folder; it is drawn at the width of the text. Paste or drop an image into a note to add it: it is saved beside the note (or in an `attachments` folder, Settings → Files) and the link is written for you. PNG, JPEG, GIF, WebP and SVG are accepted, up to 7 MB.

## Math

Formulas are written in LaTeX between dollar signs, and drawn by KaTeX.

```markdown
Inline: $E = mc^2$ and $\sqrt{a^2 + b^2}$

$$
\int_0^1 x^2 \, dx = \frac{1}{3}
$$
```

Inline: $E = mc^2$ and $\sqrt{a^2 + b^2}$

$$
\int_0^1 x^2 \, dx = \frac{1}{3}
$$

A `$` followed by a space, or a closing `$` followed by a digit, is a plain dollar sign, so "it costs $5 and $10" stays text. `\$` always is. A formula with a mistake shows in red, with the reason when you point at it.

## Chemistry

Inside math, `\ce{…}` writes chemical formulas and equations.

```markdown
$\ce{2H2 + O2 -> 2H2O}$ and $\ce{CO2}$
```

Looks like: $\ce{2H2 + O2 -> 2H2O}$ and $\ce{CO2}$.

## Footnotes

```markdown
A sentence with a footnote.[^1]

[^1]: The footnote's text, usually at the end of the note.
```

Looks like: a sentence with a footnote.[^1] Insert ▸ Footnote adds the next number and its line at the end of the note.

## Horizontal rules

Three dashes alone on a line, with a blank line above, draw a line across the page:

```markdown
---
```

---

## Front matter

A note may start with properties between two lines of three dashes. Tamanduá shows them as they are, in a dim box, and keeps them for Obsidian and other apps; it does not use them itself.

```markdown
---
tags: [travel]
date: 2026-12-06
---
```

## Escaping a mark

A backslash before a mark makes it plain text: `\*not italic\*` shows as \*not italic\*.

## What is not supported, and why

These are written as plain text, with no special behaviour.

- **Links between notes,** `[[Another note]]`, embeds, `![[…]]`, backlinks and the graph. Tamanduá is a notebook of separate notes, not a web of linked ideas. A Markdown link to another note is drawn as a link but does not open it.
- **Tags,** `#tag`. Folders and search do that job here.
- **Comments,** `%%hidden%%`. They stay visible, so nothing in a note is ever hidden from you.
- **HTML.** Tags other than the colour span and the coloured highlight above show as dim text and are never run, so a note can never run code or load anything.
- **Images from the internet.** Only images in the vault are drawn, so notes work offline and opening one sends nothing anywhere.
- **Diagrams (Mermaid), queries (Dataview) and folding callouts.** They need features that Tamanduá leaves out to stay small and fast.
- **`\(…\)` and `\[…\]` for math.** Use `$…$` and `$$…$$`.

[^1]: The footnote's text, usually at the end of the note.
