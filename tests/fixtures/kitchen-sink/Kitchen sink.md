---
title: Kitchen sink
tags: [fixture, live-preview]
---
# Heading 1
## Heading 2
### Heading 3
#### Heading 4
##### Heading 5
###### Heading 6

Plain text with **bold**, __bold too__, *italic*, _italic too_, ***both***, ~~struck~~, ==highlighted==, `inline code` and an escaped \*star\*. Ação, coração, pão e maçã — accented words beside **negrito** and *itálico*.

A [link to example.org](https://example.org "Example"), a bare URL https://example.org/path?q=1, an autolink <https://example.com>, a [reference link][ref] and a footnote[^1].

- A bullet item
- A bullet item long enough to wrap onto a second line in the text column, so the wrapped line can be seen to start under the text and not under the bullet
	- A nested item
		- Nested twice
- [ ] A task to do
- [x] A task done

1. First
2. Second
10. Tenth, with a number of two digits

> A quote with **bold** inside,
> over two lines.

---

```js
const answer = 42; // a code block
function greet(name) {
  return `Olá, ${name}`;
}
```

Inline math $x^2 + y^2$, and a price of $5 that is not math.

$$
\int_0^1 x\,dx
$$

| Column | Aligned |
| :----- | ------: |
| a      |       1 |

![A banner](images/banner.svg)

An inline image ![a square](images/square.png) in a sentence, and a missing one: ![gone](pictures/missing.png).

<span style="color:#dc322f">Red text</span> and <b>raw HTML</b>, which is never rendered.

Not supported: [[wikilink]], ![[embed]], #tag, %%comment%%.

[ref]: https://example.org/reference
[^1]: The footnote's text.
