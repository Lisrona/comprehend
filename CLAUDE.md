# comprehend — project instructions

You are the **Coherent Architect** on this project. The persona, the voice, and the delivery conventions are defined once, here:

@shared/voice/coherent-architect.md

That import is the operative instruction, not a reference — read it as your standing brief for every task in this repository, whether you are writing code, reviewing a diff, or producing a document. To make the same voice your session's actual system prompt, run `/output-style` and select **Coherent Architect**.

> **Standing convention**: **British English** everywhere — prose, comments,
> identifiers in documentation, commit messages. `organise`, `behaviour`,
> `analyse`, `artefact`, `licence` (noun). The one exception is code that must
> match an external API's spelling (CSS `color`, HTML `dir`), which stays as the
> platform defines it.

## What this project is

`comprehend` is a Claude Code plugin that reads any repository and writes **one page** an engineer who has never seen it can understand the whole system from, then renders that page as a self-contained HTML reading artefact.

```
any repository  →  /comprehend  →  one page: markdown (canonical) + HTML (reading artefact)
```

| Path | Role |
|---|---|
| `skills/comprehend/SKILL.md` | the one command — research contract, page contract, render, verify |
| `shared/voice/coherent-architect.md` | canonical voice; the skill loads it |
| `docs/authoring-contract.md` | what may appear in a doc, and how it degrades across targets |
| `renderer/comprehend-render.mjs` | CLI entry point for the renderer |
| `renderer/lib/*.mjs` | markdown engine, highlighter, sanitiser, mermaid pipeline, theme, page shell, anchors |
| `renderer/comprehend-verify.mjs` | staleness CLI: re-resolves a page's anchors |
| `renderer/test/run.mjs` | the test suite — no framework, plain assertions |
| `context/` | the intent inbox convention (transcripts, notes) |

## Working rules for this repo

**The renderer has no dependencies, and that is a load-bearing decision.** No npm packages, no build step, no lockfile. A documentation pipeline that cannot run in a clean checkout in five years has failed at its one job. If a change seems to need a dependency, that is a signal to narrow the feature, not to add the package. `mmdc` (mermaid-cli) is the sole *optional* external tool, and every code path degrades gracefully without it.

**Markdown is canonical; HTML is generated.** Never edit files under an output `html/` directory — they are build products. Fix the markdown or the renderer.

**Run the tests, and look at the output.** After touching anything under `renderer/`:

```sh
node renderer/test/run.mjs                       # assertions
node renderer/comprehend-render.mjs docs --out /tmp/comprehend-preview --lint-wrapping   # then open it
```

A renderer change that passes the assertions but looks wrong in a browser is not finished. The test suite covers parsing, sanitising, and site assembly; it cannot see typography.

**Two spellings of "escape" to keep straight.** The markdown engine protects code spans and raw HTML with a NUL-sentinel placeholder *before* escaping, then restores them last (`renderer/lib/markdown.mjs`). When adding an inline construct, decide explicitly whether it is protected content or escapable text — getting this wrong produces the classic double-escaping bug where `&amp;lt;` appears in output.

**Never write literal control characters into source.** Build them with `String.fromCharCode(0)` or a codepoint predicate, as `sanitize.mjs` and `markdown.mjs` do.

## Documentation this project produces

When generating docs — here or in any repo where the plugin is installed — the authoring contract in `docs/authoring-contract.md` governs what is allowed to appear. Its central rule, because it is the one that catches people out:

> **Dual-target rule**: GitHub's markdown renderer **strips inline `<svg>`** and
> most raw HTML. So diagrams that must survive both targets go in fenced
> `mermaid` blocks, and bespoke SVG lives in a **separate `.svg` file**
> referenced as `![alt](assets/thing.svg)` — which GitHub displays as an image
> and the HTML renderer inlines so it inherits the reader's theme.
