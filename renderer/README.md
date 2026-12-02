# comprehend-render

Turn a markdown documentation set into a polished HTML site. No dependencies, no build step, no configuration file — plain Node ≥18.

```sh
node renderer/comprehend-render.mjs <file.md|dir> [options]
```

## Options

| Option | Effect |
|---|---|
| `--out <dir>` | output directory (default `<input>/html`) |
| `--title <text>` | site title shown in the sidebar |
| `--subtitle <text>` | small text under the title |
| `--single-file` | one self-contained `index.html` containing every document |
| `--external-assets` | write `styles.css` / `app.js` instead of inlining them |
| `--mermaid <mode>` | `auto` (default), `mmdc`, `js`, `code` |
| `--no-network` | never reference a CDN |
| `--trust-html` | skip HTML/SVG sanitising (docs you author only) |
| `--no-inline-svg` | keep `![](x.svg)` as an `<img>` instead of inlining it |
| `--order <a,b,c>` | explicit document order, paths relative to the input dir |
| `--font <sans\|serif>` | default body typeface (readers can toggle) |
| `--wide` | drop the reading-measure cap on body text |
| `--footer <text>` | footer line |
| `--lint-wrapping` | report paragraphs that look hard-wrapped to a column width |
| `--quiet` | errors only |

### `--lint-wrapping`

Markdown reflows a single newline inside a paragraph into a space, so prose hard-wrapped at 80 columns renders perfectly while its source reads as text broken at arbitrary points — noisy to diff, hostile to edit, and preserved as ragged lines by converters that are not full markdown renderers. Because the defect is invisible in the rendered artefact, it needs a mechanical check. The lint is conservative: it flags a paragraph only when an interior line is long enough to look like a deliberate wrap and does not end in sentence-ending punctuation or an explicit hard break, so lists, tables, code, quotes and intentional short lines are left alone.

## What it produces

One HTML page per markdown document, plus an `index.html` entry point. Each page is self-contained by default — CSS and JavaScript inlined — so it works from `file://`, as an email attachment, or behind a strict content-security policy.

- **Two-column reading layout**: one numbered outline on the left (the document set, and the current document's sections under it, with the section in view marked), and the document beside it. Prose is held to roughly ninety-five characters and starts at the left edge beside the outline; diagrams and tables take a wider measure from the same edge.
- **Book pages on a wide screen**: the text flows through two columns that fill the window, and the reader turns pages sideways (Previous and Next, arrow keys, wheel, or an outline link). A toggle switches to a plain scrolling page; narrow screens and print always get the scrolling page.
- **Step-through flows**: a `::: flow` block draws use cases as lanes of numbered steps. The page shows a compact figure; a click blows it up into lanes the reader walks with Previous and Next or the arrow keys. Steps that share a label across use cases are marked as shared. Without scripts, and in print, it is plain numbered lists.
- **Light and dark themes** from one token set, with an Auto / Light / Dark toggle that persists, plus a serif/sans body toggle.
- **Diagrams**: mermaid rendered to static per-theme SVG when `mmdc` is available, otherwise in the browser, otherwise shown as captioned source.
- **Inline SVG and raw HTML** pass through (sanitised), with referenced `.svg` files inlined so `currentColor` tracks the reader's theme.
- **Syntax highlighting** for ~20 languages, with copy buttons and file captions.
- **Accessibility**: skip link, landmarks, `aria-current` navigation, sticky table headers, focus-visible styling, `prefers-reduced-motion` respected.
- **Print stylesheet**: chrome removed, link targets expanded, diagrams and code kept off page breaks.

Progressive enhancement throughout: with JavaScript disabled you lose the theme toggle, copy buttons, TOC highlighting and the diagram lightbox. The document still reads.

## Markdown support

CommonMark's core plus the extensions design docs actually use: tables, task lists, footnotes, strikethrough, `==mark==`, reference links, GitHub alerts (`> [!NOTE]`), definition call-outs (`> **Term**: …`), fence captions (` ```js title="file.mjs" `), front matter, `::: columns` / `::: figure` containers, and `::: flow` for use cases a reader can step through. See [`../docs/authoring-contract.md`](../docs/authoring-contract.md) for how each construct degrades in a forge view or in Notion.

## Static diagrams

The optional upgrade worth taking for anything you share:

```sh
npm i -g @mermaid-js/mermaid-cli   # provides mmdc
```

The renderer then bakes each diagram into the page twice — once with mermaid's light theme, once dark — and CSS shows the right one. The result needs no JavaScript, prints correctly, and works offline. Without `mmdc`, diagrams render client-side from a CDN (or from a vendored build — see [`vendor/README.md`](vendor/README.md)), and the chosen mode is always reported in the render summary.

## Layout

| File | Responsibility |
|---|---|
| `comprehend-render.mjs` | CLI, file discovery, ordering, link rewriting, assets, site assembly |
| `lib/markdown.mjs` | markdown → HTML fragment, headings, front matter |
| `lib/highlight.mjs` | syntax highlighting |
| `lib/sanitize.mjs` | HTML/SVG scrubbing |
| `lib/mermaid.mjs` | diagram mode resolution and rendering |
| `lib/theme.mjs` | the visual system (CSS) and client behaviour (JS) |
| `lib/page.mjs` | document shell: nav, TOC, topbar, footer |
| `test/run.mjs` | test suite — plain assertions, no framework |

```sh
node renderer/test/run.mjs
```
