---
title: The authoring contract
description: What may appear in a comprehend page, and how each construct behaves on GitHub, in Notion and in the HTML rendering.
group: Reference
---

# The authoring contract

What may appear in a `comprehend` document, and how each construct behaves in every place the document will be read. This is the contract the `/comprehend` skill writes against.

> **Dual-target authoring**: writing one source document that renders correctly
> in *two* environments with different capabilities — a sanitising markdown host
> (GitHub, most code forges, Notion) and a full HTML renderer. The discipline is
> to choose constructs whose *failure mode* in the weaker target is still
> legible, rather than constructs that simply vanish.

## Why there are two targets at all

Markdown is canonical here for an unglamorous reason: it diffs. A design decision that changes in April should show up as three changed lines in a pull request, not as an opaque binary blob or an edit trail inside a SaaS product. It also survives — a markdown file opens in any editor, on any machine, in any decade.

But markdown makes a poor *reading* artefact. There is no navigation between documents, no table of contents, no theme, no print stylesheet, and — the point that matters most for design docs — **no rendered diagram unless the host happens to support mermaid**.

So the pipeline keeps both, and the relationship between them is strictly one-way:

```mermaid
graph LR
  subgraph Canonical
    MD["markdown + mermaid<br/>versioned in the repo"]
    SVG["assets/*.svg<br/>bespoke diagrams"]
  end
  MD --> R["comprehend-render"]
  SVG --> R
  R --> HTML["HTML site<br/>navigation, theme, print"]
  MD --> GH["GitHub / forge view"]
  MD --> N["Notion (optional publish)"]
  HTML -.->|never| MD
```

**Never hand-edit the generated HTML.** It is a build product; the next render overwrites it. Fix the markdown, or fix the renderer.

## The capability matrix

The single table worth memorising. "Degrades to" describes what a reader sees in the weaker target when the construct is not natively supported.

| Construct | Markdown source | GitHub / forge | HTML renderer | Notion publish |
|---|---|---|---|---|
| Headings, lists, tables, code fences | native | renders | renders | renders |
| ` ```mermaid ` fence | native | **renders** | renders (SVG or client-side) | degrades to code block |
| `> [!NOTE]` alert | native | renders as alert | coloured call-out | degrades to quote |
| `> **Term**: …` | plain quote | renders as quote | **definition call-out** | renders as quote |
| Inline `<svg>` | raw HTML | **stripped** | renders | stripped |
| `![alt](assets/x.svg)` | image link | **renders** | inlined, theme-aware | renders as image |
| Raw `<div>`/`<table>` HTML | raw HTML | mostly stripped | renders (sanitised) | stripped |
| ` ```html render ` fence | code fence | renders as **code** | renders as **markup** | renders as code |
| `::: columns` container | plain text | shows the `:::` lines | two-column grid | shows the `:::` lines |
| `::: flow` container | named, numbered lists | shows the `:::` lines, then the lists | compact lanes, with a step-through blow-up | shows the `:::` lines, then the lists |
| Footnotes `[^id]` | native | renders | renders with back-links | flattened |
| `title="…"` on a fence | info string | ignored | caption above the block | ignored |

Two rows in that table are where documents actually go wrong:

**Inline `<svg>` is stripped by GitHub.** This is the trap. The SVG looks perfect locally, renders beautifully in the HTML site, and shows up as *nothing at all* in the pull request where reviewers will read it. Hence the rule:

> **Diagram placement rule**: if a diagram can be expressed in mermaid, it goes
> in a ` ```mermaid ` fence. If it genuinely needs bespoke vector art, it goes in
> a **separate `.svg` file** under `assets/` and is referenced as
> `![alt](assets/name.svg)`. Inline `<svg>` is reserved for HTML-only artefacts.

The payoff for the separate file is not merely compatibility: the renderer *inlines* referenced SVG into the page, so any stroke or fill using `currentColor` inherits the reader's theme. A diagram authored this way is readable in dark mode without a second export.

**The `::: container` syntax is HTML-only.** Multi-column layouts and figure groupings have no markdown equivalent, so they leak their delimiters into the forge view. Use them in documents whose primary destination is the HTML site, and never for content a reviewer must read in a diff.

## Line breaks: paragraphs, not columns

> **One paragraph is one line.** Generated prose is **never hard-wrapped**. A
> paragraph is a single unbroken line of text, however long; paragraphs are
> separated by one blank line; a line break appears only where a break is
> *intended*. No newline is ever inserted to satisfy a column width.

This is a hard rule, not a preference, because hard-wrapping degrades every target the contract cares about:

| Consequence | Why it happens |
|---|---|
| The markdown reads as text with breaks at arbitrary points | a reader of the `.md` sees the wrap; only a renderer reflows it |
| Notion and other converters preserve the breaks | the wrap arrives as ragged short lines in the published page |
| Diffs become noisy and reviews get harder | inserting one word reflows the whole paragraph, so a one-word change shows as a multi-line diff |
| Editing is hostile | any edit requires re-wrapping the paragraph by hand to keep it tidy |

The HTML render is *not* the tell: markdown treats a single newline inside a paragraph as a space, so a hard-wrapped document renders correctly and looks fine in the browser while the source it came from is unpleasant to read and to edit. That asymmetry is exactly why the rule has to be stated — the defect is invisible in the artefact most people check.

Where breaks *are* meaningful, use them deliberately:

- **Blank line** between paragraphs, list items that need separating, and before and after every fenced block, table, and call-out.
- **Two trailing spaces** or a backslash for a hard break inside a paragraph (address lines, verse) — rare in design documentation.
- **One line per row** in tables, one per list item, one per fence line in code and mermaid: these are structural newlines, not wrapping.

The rule governs **paragraphs**, which is where hard-wrapping does its damage. Inside a list item, an indented continuation line is ordinary markdown and reads perfectly well in a diff, so it is tolerated — prefer one line per item, but do not contort a long item to avoid a continuation.

The renderer can check this for you: `--lint-wrapping` reports any paragraph that looks hard-wrapped, and the skills run it over generated output before declaring the work done. It deliberately says nothing about lists, tables, quotes or code, all of which have structural newlines.

## Constructs the renderer adds

Everything here is optional sugar over standard markdown — a document that uses none of it still renders well.

#### Definition call-outs

The Coherent Architect voice defines vocabulary in block-quotes with a bold header. The renderer promotes exactly that pattern:

```markdown
> **Idempotency**: the property that applying an operation twice leaves the
> system in the same state as applying it once.
```

Renders as a call-out with a small-caps label. A quote *without* a leading bold term stays an ordinary block-quote, so the two uses remain distinguishable — one defines, the other quotes.

#### Alerts

`> [!NOTE]`, `> [!TIP]`, `> [!IMPORTANT]`, `> [!WARNING]`, `> [!CAUTION]` — the GitHub set, so they render as alerts there and as coloured call-outs here.

#### Captioned code and diagrams

```markdown
​```js title="renderer/lib/page.mjs"
​```mermaid title="Ingestion pipeline"
```

The `title` becomes a caption. For code it names the file the reader should open; for a diagram it says what the diagram is *for*, which is where most diagram captions fail.

#### Front matter

```yaml
---
title: Overview          # nav label and <title>; falls back to the first H1
description: One line.   # meta description
group: Reference         # groups this document in the sidebar
site: Project docs       # site-wide brand (first document only)
---
```

#### Containers

`::: columns` for side-by-side comparison, `::: figure Caption text` for a captioned group, `::: note` / `::: warning` for a call-out around several blocks.

### Flow: use cases a reader can step through

`::: flow Caption text` draws one or more use cases as lanes of numbered steps. On the page it is a compact figure; blown up, the lanes line up step for step and the reader walks the path with each step's sentence and file reference beneath.

```markdown
::: flow One engine, approached from two ends
**Predict a return**: structured facts in, assessment lines out.

1. **facts.json**: A customer's structured facts go in.
2. **engine-b**: Computes the assessment ([`packages/engine-b/src/compute.ts:142`](../../packages/engine-b/src/compute.ts)).

**Verify a scanned assessment**: does the engine reproduce the printed answers?

1. **scanned assessment**: Carries the inputs and the printed answers.
2. **engine-b**: The same engine recomputes the derived lines.
:::
```

- A **bold paragraph** names a use case; the text after its colon is the one-line summary.
- The **ordered list** after it is that use case's steps. Each step opens with a **bold short label** (the name of the thing, two or three words), then one sentence, then its anchor.
- **The same label in two use cases is a shared step.** That is how the figure knows what is general: there are no identifiers to keep in step. A shared step at the same position in every use case is drawn once across all the lanes.
- Keep it to about eight steps a lane. Steps show order, not wiring; branching and side inputs belong in a mermaid diagram.

In a forge view the `:::` lines show, and beneath them the block reads as what it is: named, numbered lists with their anchors. Nothing is lost.

## Diagram discipline

Mermaid renders three different ways depending on the toolchain available, and the renderer always reports which one it used:

| Mode | Result | Requires |
|---|---|---|
| `mmdc` | static inline SVG, one per theme — prints, needs no JavaScript | `npm i -g @mermaid-js/mermaid-cli` |
| `js` | rendered in the reader's browser | vendored mermaid, or a CDN |
| `code` | captioned source block | nothing |

`mmdc` is the quality ceiling and worth installing for anything you will share. The other modes exist so that a doc set never *fails* to build — but a silent downgrade would be worse than a loud one, so the mode appears in the render summary every time.

Four rules that matter more than the syntax:

1. **Under ~20 nodes per diagram.** A component diagram that needs more nodes is really two diagrams: one system-level, one zoomed into the dense subsystem. This is the *zooming across scales* instruction made concrete.
2. **Quote labels containing punctuation** — `A["Parser (recursive)"]`. Unquoted parentheses and colons are the most common cause of a diagram that silently fails to parse.
3. **Caption every diagram** with what it explains, not what it is. "Ingestion pipeline" beats "Architecture diagram".
4. **The source lives in the markdown.** The rendered page shows the diagram and its caption only. A reader who wants the mermaid copies it from the canonical markdown beside the page, where every diagram's source is.

## Accessibility and honesty

Both are contract terms, not aspirations — and they fail in the same way, by omission.

- **Every image and inline SVG carries a text alternative.** `![alt](…)` supplies it; a bare `![](…)` produces a diagram no screen reader can convey. Decorative art gets `aria-hidden`, which the renderer applies when alt text is empty.
- **Headings nest without skipping.** The table of contents is built from heading depth; an `####` under an `##` produces a TOC that misrepresents the document.
- **Tables get header rows.** The renderer makes `<th>` sticky and screen-reader-addressable; a table faked with bold text in the first row gets neither.
- **Status labels are load-bearing.** `shipped`, `built, in review`, `planned`, `inferred`, `UNRESOLVED` mean what they say. A mechanism labelled *shipped* must be reachable in the default branch.
- **Never claim a metric that has not been measured.** Where a number is the point, name the harness that will produce it instead of inventing a result.

> **Evidence over inference**: the standing rule of the whole pipeline. Every
> decision entry cites its source — a PR, a commit, or a context file. Where
> something was deduced rather than recorded, it says "inferred from…". A gap is
> reported as a gap, never backfilled with plausible-sounding rationale.
