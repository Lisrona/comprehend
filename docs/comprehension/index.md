---
title: comprehend, explained by itself
description: The comprehension page for the comprehend repository, written to its own contract. An example of the output and a real map of this codebase.
group: Example
---

# comprehend, explained by itself

> **How to read this page**: this is comprehend's own output format applied to comprehend's own repository, at version 1.2.0. It describes the whole system at one altitude. Every substantive claim is anchored to a `file:line`; where a statement is inferred, it says so. Sized as a fast read: about forty tracked files, no decision records, no plans directory, and a history that starts at this public release, so the "why" here comes from code comments and the skill's own text.

## What is this, in one paragraph?

comprehend is a **Claude Code plugin with one command** that reads any repository and writes a single page a newcomer can understand the whole system from ([`skills/comprehend/SKILL.md:8`](../../skills/comprehend/SKILL.md)). It has two halves that are deliberately different in kind. The first is a **skill**: a written contract telling a language model how to research a repository, what to select, and what the page must contain. The second is a **renderer**: ordinary, dependency-free JavaScript that turns the resulting markdown into one self-contained HTML file and records every anchor so the page can later be checked against the code. The skill supplies judgement; the renderer supplies guarantees.

## The shape: what are the parts, and what holds them together?

```mermaid title="The parts and the direction of dependency"
flowchart TB
  SKILL["skills/comprehend/SKILL.md<br/>the command's contract"]
  VOICE["shared/voice<br/>the writing voice"]
  CONTRACT["docs/authoring-contract.md<br/>what a page may contain"]
  CLI["comprehend-render.mjs<br/>discovery, ordering, assembly"]
  MD["lib/markdown.mjs<br/>markdown to HTML"]
  MER["lib/mermaid.mjs<br/>diagram pipeline"]
  SAN["lib/sanitize.mjs<br/>HTML and SVG scrubbing"]
  PAGE["lib/page.mjs<br/>the document shell"]
  THEME["lib/theme.mjs<br/>styles and behaviour"]
  ANCH["lib/anchors.mjs<br/>anchor manifest"]
  VERIFY["comprehend-verify.mjs<br/>staleness check"]
  SKILL --> VOICE
  SKILL --> CONTRACT
  SKILL --> CLI
  SKILL --> VERIFY
  CLI --> MD
  CLI --> MER
  CLI --> SAN
  CLI --> PAGE
  CLI --> ANCH
  PAGE --> THEME
  MER --> THEME
  VERIFY --> ANCH
```

Four commitments make the rest predictable.

> **No dependencies.** The renderer imports only Node built-ins and its own files. The test suite reads every source file and fails if an external import appears ([`renderer/test/run.mjs:876`](../../renderer/test/run.mjs)), and continuous integration fails if a package manifest exists at all ([`.github/workflows/ci.yml:32`](../../.github/workflows/ci.yml)).

> **Markdown is canonical; HTML is generated.** The page a reviewer diffs is markdown. The HTML is a build product that is ignored by git ([`.gitignore:8`](../../.gitignore)).

> **Every claim is checkable.** The renderer extracts each `file:line` reference into a manifest as it renders ([`renderer/comprehend-render.mjs:398`](../../renderer/comprehend-render.mjs)), fingerprinting the line it points at ([`renderer/lib/anchors.mjs:41`](../../renderer/lib/anchors.mjs)).

> **The page works with everything switched off.** Styles and behaviour are inlined into each file, and the behaviour is an enhancement: the script's own header states that nothing in it is required to read the page ([`renderer/lib/theme.mjs:1050`](../../renderer/lib/theme.mjs)).

## One flow, end to end: writing a page

Follow one unit of work: a person types `/comprehend` in a repository, and a rendered page comes out.

The skill first **sizes the research** and gathers from every source that exists, naming the ones that are absent ([`skills/comprehend/SKILL.md:53`](../../skills/comprehend/SKILL.md)). It then **selects at one altitude**, holding the page to roughly four thousand words ([`skills/comprehend/SKILL.md:84`](../../skills/comprehend/SKILL.md)), and **writes** five sections that always appear and three that appear only when earned ([`skills/comprehend/SKILL.md:92`](../../skills/comprehend/SKILL.md)). Nothing so far is code in this repository: it is a model following a contract.

Then the skill calls the renderer ([`skills/comprehend/SKILL.md:124`](../../skills/comprehend/SKILL.md)), and from here everything is deterministic. The entry point discovers the markdown files and puts them in reading order ([`renderer/comprehend-render.mjs:133`](../../renderer/comprehend-render.mjs)). Each document passes through the markdown engine ([`renderer/lib/markdown.mjs:820`](../../renderer/lib/markdown.mjs)), which hands diagrams to a collector to be drawn afterwards and passes raw HTML through the sanitiser ([`renderer/lib/sanitize.mjs:97`](../../renderer/lib/sanitize.mjs)). Diagrams are then rendered in the best mode available: static SVG through the mermaid command-line tool, or in the browser, or as captioned source ([`renderer/lib/mermaid.mjs:144`](../../renderer/lib/mermaid.mjs)). Finally the page shell wraps each fragment with the outline and the pager ([`renderer/lib/page.mjs:121`](../../renderer/lib/page.mjs)) and the anchor manifest is written beside the page.

### Overlay a second use case: checking an old page

Now put a different unit of work on the same machinery: a month later, someone asks whether the page is still true. This path writes nothing ([`skills/comprehend/SKILL.md:136`](../../skills/comprehend/SKILL.md)). The verify tool reads the manifest ([`renderer/comprehend-verify.mjs:28`](../../renderer/comprehend-verify.mjs)) and resolves each anchor against the current code ([`renderer/lib/anchors.mjs:123`](../../renderer/lib/anchors.mjs)), reporting a file that moved, a line that changed, or a reference past the end of a file.

What is shared is the **anchor module**: the same code that recorded each claim when the page was rendered is the code that checks it. What is special to verification is that it skips the model entirely. That asymmetry is the design: judgement is spent once, when the page is written, and checking it afterwards is cheap and mechanical.

::: flow One anchor module, used at both ends
**Write a page**: a repository in, a rendered page and its anchor manifest out.

1. **/comprehend**: The skill sizes the research and gathers from every source that exists ([`skills/comprehend/SKILL.md:53`](../../skills/comprehend/SKILL.md)).
2. **select and write**: One altitude, about four thousand words, five sections always and three when earned ([`skills/comprehend/SKILL.md:92`](../../skills/comprehend/SKILL.md)).
3. **comprehend-render**: Discovers the markdown and puts it in reading order ([`renderer/comprehend-render.mjs:133`](../../renderer/comprehend-render.mjs)).
4. **markdown engine**: Turns each document into an HTML fragment and collects its diagrams ([`renderer/lib/markdown.mjs:820`](../../renderer/lib/markdown.mjs)).
5. **diagrams**: Drawn as static SVG, in the browser, or shown as source, whichever is the best available ([`renderer/lib/mermaid.mjs:144`](../../renderer/lib/mermaid.mjs)).
6. **page shell**: Wraps the fragment with the outline, the book and the pager ([`renderer/lib/page.mjs:121`](../../renderer/lib/page.mjs)).
7. **anchor module**: Extracts every `file:line` reference and fingerprints the line it points at ([`renderer/lib/anchors.mjs:81`](../../renderer/lib/anchors.mjs)).

**Check an old page**: a manifest and the current code in, a list of stale claims out.

1. **/comprehend verify**: The skill writes nothing on this path ([`skills/comprehend/SKILL.md:136`](../../skills/comprehend/SKILL.md)).
2. **comprehend-verify**: Reads the manifest the render wrote ([`renderer/comprehend-verify.mjs:28`](../../renderer/comprehend-verify.mjs)).
3. **anchor module**: Resolves each anchor against the current code ([`renderer/lib/anchors.mjs:123`](../../renderer/lib/anchors.mjs)).
4. **report**: Names each stale claim and exits with a failure if there is one, so a build can gate on drift.
:::

## The map: where does the work live?

| Part | Responsibility | Entry point |
|---|---|---|
| The skill | Research, selection, the page contract, when to render and verify | [`skills/comprehend/SKILL.md:8`](../../skills/comprehend/SKILL.md) |
| Render command | Arguments, file discovery, ordering, link rewriting, site assembly | [`renderer/comprehend-render.mjs:173`](../../renderer/comprehend-render.mjs) |
| Markdown engine | Blocks, inline text, call-outs, containers, headings | [`renderer/lib/markdown.mjs:820`](../../renderer/lib/markdown.mjs) |
| Flow figures | The `::: flow` block: use cases as lanes of steps | [`renderer/lib/markdown.mjs:895`](../../renderer/lib/markdown.mjs) |
| Diagram pipeline | Mode selection, theming, static SVG, minimum label size | [`renderer/lib/mermaid.mjs:243`](../../renderer/lib/mermaid.mjs) |
| Sanitiser | Scrubbing raw HTML and inline SVG | [`renderer/lib/sanitize.mjs:97`](../../renderer/lib/sanitize.mjs) |
| Page shell | The outline, the top bar, the book and its pager | [`renderer/lib/page.mjs:121`](../../renderer/lib/page.mjs) |
| Styles | Colour tokens, type scale, measure, the book layout | [`renderer/lib/theme.mjs:120`](../../renderer/lib/theme.mjs) |
| Behaviour | Theme, page turning, flows, the diagram blow-up | [`renderer/lib/theme.mjs:1053`](../../renderer/lib/theme.mjs) |
| Anchors | Extracting, fingerprinting and resolving `file:line` claims | [`renderer/lib/anchors.mjs:51`](../../renderer/lib/anchors.mjs) |
| Verify command | Reporting stale claims, with an exit code a build can use | [`renderer/comprehend-verify.mjs:28`](../../renderer/comprehend-verify.mjs) |
| Tests | Parsing, sanitising, contrast, assembly, self-containment | [`renderer/test/run.mjs:848`](../../renderer/test/run.mjs) |

## Where to make a first change

- **Change how something looks.** Edit the stylesheet in [`renderer/lib/theme.mjs:120`](../../renderer/lib/theme.mjs). Colours are tokens, and the suite checks every text and background pair for contrast in both themes ([`renderer/test/run.mjs:534`](../../renderer/test/run.mjs)), so a colour that fails will tell you. Then render the docs and look: the suite cannot see typography.
- **Add a markdown construct.** Add a block to the engine and decide first whether its content is protected or escapable; the engine swaps protected content for a placeholder built on a NUL sentinel before escaping ([`renderer/lib/markdown.mjs:21`](../../renderer/lib/markdown.mjs)). The flow container is the most recent worked example ([`renderer/lib/markdown.mjs:895`](../../renderer/lib/markdown.mjs)), with its tests at [`renderer/test/run.mjs:257`](../../renderer/test/run.mjs).
- **Change what a page must contain.** Edit the skill, [`skills/comprehend/SKILL.md:92`](../../skills/comprehend/SKILL.md), and keep [`docs/authoring-contract.md`](../authoring-contract.md) in step with it. There is no automated test for the quality of a written page; run the command on a repository you know and read the result.
- **Change the book layout.** The layout is CSS ([`renderer/lib/theme.mjs:958`](../../renderer/lib/theme.mjs)) and the page turning is script ([`renderer/lib/theme.mjs:1241`](../../renderer/lib/theme.mjs)). Check it in a browser at more than one window size.

## What it deliberately is not

- **Not a documentation generator in the usual sense.** It does not walk symbols or emit a reference. The skill's own text calls the page "not a documentation set, an API reference, or a quality score" ([`skills/comprehend/SKILL.md:12`](../../skills/comprehend/SKILL.md)).
- **Not a build with a toolchain.** There is no package manifest, and continuous integration fails if one appears ([`.github/workflows/ci.yml:32`](../../.github/workflows/ci.yml)). The mermaid command-line tool is the one optional external program, and every path degrades without it.
- **Not self-rewriting.** Verification reports and stops. The verify tool's header says deciding what a stale claim should now say "needs judgement about the code, which is the author's job" ([`renderer/comprehend-verify.mjs:9`](../../renderer/comprehend-verify.mjs)).

## What to watch out for

- **The quality of a page is not tested.** The renderer has several hundred checks; the skill, which decides what the page says, has none beyond its manifest and front matter. Inferred from the test file's groups, none of which exercises a model.
- **Diagrams are small in the book layout.** Each is one column wide. A minimum label size applies in the scrolling layout ([`renderer/lib/mermaid.mjs:196`](../../renderer/lib/mermaid.mjs)) and is relaxed in the book, where a click opens the diagram at full size.
- **Static diagrams depend on the machine that rendered them.** They are drawn with that machine's fonts. A page rendered on one computer and read on another may show slightly different label widths. Inferred from the diagram font being a system font stack ([`renderer/lib/mermaid.mjs:65`](../../renderer/lib/mermaid.mjs)).

## Closing summary

comprehend is a contract and a tool. The contract tells a model how to select what a newcomer needs; the tool makes that selection readable and keeps it honest. The anchor module is the hinge between them: it is used when a page is written and again when it is checked, which is why a page can report its own drift.

*Written to the comprehend page contract. Every claim above is anchored; where the source is an inference, the text says so.*
