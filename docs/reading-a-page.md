---
title: Reading a page
description: How a rendered comprehension page is laid out and how to move through it: book pages, the outline, flows, diagrams and print.
group: Guide
---

# Reading a page

This is the reader's guide to the HTML page comprehend renders. You are reading one now: this documentation is rendered by the same renderer, so everything described here can be tried on this page.

## Why is the page laid out like a book?

A wide screen is a landscape page, and one tall column of text on a landscape page is a ribbon: most of the width sits idle while you scroll. So on a wide screen the text is set like an open book. It flows through **two columns that exactly fill the window** and continues to the right, one screen at a time.

| To do this | Use |
|---|---|
| Turn the page | **Next** and **Previous** at the bottom, the left and right arrow keys, Page Up and Page Down, or the scroll wheel |
| Jump to a section | click it in the outline on the left |
| Go to the start or the end | Home and End |
| See where you are | the page number at the bottom, and the section marked in the outline |

> **Pages and Scroll**: the button at the top right, labelled with the current layout, switches between the book and a plain scrolling page. Your choice is remembered. Narrow screens and print always get the scrolling page.

Resize the window and the page reflows around what you were reading: the same words stay in front of you, on whichever page they now fall.

## How do I find my way around?

The left column holds **one numbered outline**: the documents in the set and, under the one you are reading, its sections. Top-level sections are numbered so you can say "section four" to a colleague. The section on the current page is marked.

Press `/` to filter the outline by typing.

## What is a flow, and how do I step through it?

Some pages contain a **flow figure**: a compact panel listing one or more use cases, each as a row of numbered steps. Here is a small one.

::: flow Two ways into the same renderer
**From the skill**: a repository in, a rendered page out.

1. **/comprehend**: The command sizes the research, gathers from every source that exists, and writes the page as markdown.
2. **markdown**: The page is canonical markdown, one paragraph to a line, with every claim anchored.
3. **renderer**: The renderer turns markdown into one self-contained HTML file.
4. **page**: The result reads as book pages, with an outline and flows you can step through.

**From the command line**: any folder of markdown in, a site out.

1. **your docs**: Any folder of markdown files, with or without front matter.
2. **renderer**: The same renderer, called directly with `comprehend-render`.
3. **page**: The same reading experience, with one page per document.
:::

Click the figure, or its **Step through** button, to blow it up. Each use case becomes a lane, and a step that both use cases share is filled, so you can see at a glance what is general and what is particular to one path.

| To do this | Use |
|---|---|
| Move along a lane | **Next** and **Previous**, the left and right arrow keys, or click any step |
| Switch use case | click its name, or the up and down arrow keys |
| Close | **Close**, the Escape key, or click outside |

Under the lanes you see the selected step's sentence and, where the author gave one, the file it refers to.

## How do I read a diagram?

Diagrams are drawn in the page's own typeface and colours. In the book layout a diagram is one column wide, so a large one is small on the page: **click it** to open it at full size.

## What are the green monospace references?

A reference such as `renderer/lib/page.mjs:121` is an **anchor**: the exact file and line a claim rests on. On a page rendered inside a repository it is a link to that file. Anchors are what let `/comprehend verify` tell you later which claims have gone stale.

## Can I change how it looks?

Three buttons at the top right:

- **Pages / Scroll** switches the layout.
- **Sans / Serif** switches the body typeface.
- **Auto / Light / Dark** switches the colour theme.

## Does it print, and does it work without scripts?

Yes to both. Print removes the outline and controls, expands link targets, shows every flow as numbered lists, and keeps diagrams and code off page breaks. With scripts off you lose the page turning, the theme switch and the blow-ups; the document still reads from top to bottom, and nothing is hidden.
