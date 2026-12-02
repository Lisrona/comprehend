---
title: Renderer showcase
description: Every construct the renderer supports, on one page, for visual checking.
group: Reference
---

# Renderer showcase

Every construct the renderer supports, gathered on one page so a change can be checked by *looking* rather than by inference. Render it and read it in both themes:

```sh
node renderer/comprehend-render.mjs docs/renderer-showcase.md --out /tmp/comprehend-showcase
open /tmp/comprehend-showcase/index.html
```

> **Why a showcase page exists**: the test suite verifies structure — that tags
> nest, that links resolve, that contrast ratios clear WCAG AA. It cannot verify
> *typography*: whether the measure reads comfortably, whether a table overflows
> its column, whether small-caps labels sit correctly on their baseline. Those
> failures are invisible to assertions and obvious to eyes, so the pipeline keeps
> a page for eyes.

## Prose and inline marks

This paragraph carries the full inline vocabulary: **bold for a key term on first use**, *italics for emphasis*, `inline code`, ~~struck-through text~~, ==highlighted text==, a [link to the authoring contract](./authoring-contract.md), an autolink <https://example.com>, and a footnote reference.[^showcase]

Emphasis nests properly, which is harder than it looks: **a bold clause containing *an italic aside* and closing normally**, plus ***both at once***. Identifiers survive intact — `snake_case_names`, `__dunder__`, and `file.ext:42` references.

#### A fourth-level heading

Used for a concept transition inside a section, per the voice's visual-hierarchy rule. The table of contents tracks depth 2 to 4.

## Call-outs

Six kinds, each with a distinct treatment. The first is the voice's signature device; the rest are the GitHub alert set, so they render on a forge too.

> **Coherence**: the meta-archetype of holding a system's scales in one view —
> zooming from a single `file:line` to the objective it serves without losing the
> thread. A definition call-out is a block-quote whose first line is a bold term
> followed by a colon.

> [!NOTE]
> Supporting information a reader can absorb in passing.

> [!TIP]
> A shortcut or better approach.

> [!IMPORTANT]
> Something that changes what the reader should do.

> [!WARNING]
> A consequence worth avoiding.

> [!CAUTION]
> A risk of damage or data loss.

> An ordinary block-quote, with no bold lead term, stays an ordinary
> block-quote — so quoting a source and defining a term remain visually
> distinct acts.

## Lists

- A tight list item.
- Another, with nesting beneath it:
  - a nested item,
  - and a sibling.
- A third item.

1. Ordered lists carry their own numbering.
2. Second step.
   1. Nested ordered item.
3. Third step.

- [x] A completed task.
- [ ] An outstanding task.

## Tables

| Objective | Mechanism | Status | Source |
|---|---|:--:|---:|
| Preserve rejected alternatives | ADR-lite ledger with a mandatory alternatives section | shipped | `decisions.md` |
| Read anywhere without a toolchain | markdown + mermaid, versioned beside the code | shipped | `README.md` |
| Present well enough to circulate | zero-dependency HTML renderer | shipped | `renderer/` |
| Prove the value narrative | OKR-anchored overview | planned | — |

Alignment is honoured (left, left, centre, right). A table wider than its column scrolls inside its own region rather than pushing the page sideways:

| Component | Responsibility | Entry point | Depends on | Notes | Status |
|---|---|---|---|---|---|
| `markdown.mjs` | markdown to HTML fragment, headings, front matter | `renderMarkdown()` | `highlight.mjs` | delimiter-stack emphasis, placeholder-protected inline pass | shipped |
| `sanitize.mjs` | scrub raw HTML and SVG | `sanitizeHtml()` | none | case-preserving, SVG-aware `<style>` handling | shipped |
| `mermaid.mjs` | resolve and render diagrams | `renderMermaidBlocks()` | `mmdc` (optional) | three modes, always reported | shipped |

## Code

```js title="renderer/lib/page.mjs"
export function renderPage({ title, content, headings = [] }) {
  const toc = renderToc(headings);          // omitted when under two entries
  return `<!doctype html>\n<html lang="en-GB">…`;
}
```

```python title="A second language"
def reconcile(shipped: set[str], intended: set[str]) -> dict[str, set[str]]:
    """Classify every design thread. The gaps are the point."""
    return {
        "decided_and_shipped": shipped & intended,
        "proposed_not_built": intended - shipped,   # keep the rejection reason
        "built_without_record": shipped - intended,
    }
```

```diff title="A diff"
- diagrams rendered from a CDN at read time
+ diagrams baked into the page as static SVG
```

```
A fence with no language: no highlighting, just a monospaced block with a very long line that should scroll horizontally inside the block rather than widen the page layout.
```

## Diagrams

A mermaid flowchart, captioned with what it explains:

```mermaid title="How a document becomes two artefacts"
graph LR
  MD["markdown source"] --> P["parser"]
  P --> F["HTML fragment"]
  P --> D["diagram collector"]
  D --> M{"mmdc available?"}
  M -->|yes| S["static SVG, per theme"]
  M -->|no| C["client-side render"]
  F --> PG["page shell"]
  S --> PG
  C --> PG
  PG --> OUT["HTML site"]
  MD --> GH["forge view"]
```

A sequence diagram, for a runtime path:

```mermaid title="A render run, end to end"
sequenceDiagram
  participant U as User
  participant R as comprehend-render
  participant M as mermaid pipeline
  U->>R: render docs/design
  R->>R: parse each document
  R->>M: collected diagram sources
  M-->>R: SVG or client-side stubs
  R->>R: assemble pages, resolve links
  R-->>U: summary with diagram mode
```

Inline SVG, which renders here but is **stripped by GitHub** — the reason bespoke art belongs in a separate `.svg` file:

<svg viewBox="0 0 320 48" role="img" aria-label="A bar using currentColor so it tracks the reader's theme">
  <rect x="1" y="1" width="318" height="46" rx="10" fill="none" stroke="currentColor" opacity="0.35"/>
  <rect x="13" y="17" width="150" height="14" rx="7" fill="currentColor" opacity="0.75"/>
  <text x="176" y="28" fill="currentColor" font-size="12" font-family="system-ui">inherits currentColor</text>
</svg>

## Containers

::: columns
### Markdown
Diffs, survives, renders on any forge. The canonical copy.

### HTML
Navigates, themes, prints. The reading copy, regenerated on demand.
:::

::: figure Containers are HTML-only, and show their delimiters in a forge view
Use them where the HTML site is the primary destination.
:::

## Actions

**Action:** ( ) Read this page in both light and dark themes after any renderer change (before merging)

**Action:** ( ) Install `mmdc` if diagrams will be printed or shared offline (before the first external circulation)

[^showcase]: Footnotes render with a back-link to their reference, and are
collected under a *Notes* heading at the end of the document.
