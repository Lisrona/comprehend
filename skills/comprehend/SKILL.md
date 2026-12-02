---
name: comprehend
description: Read any repository and write one page an engineer who has never seen it can understand the whole system from — what it is, what it deliberately is not, one flow end to end, the map to real entry points, and where to make a first change. Markdown and HTML, with every claim anchored to file:line.
argument-hint: [repo <path>] [subsystem <name>] [out <dir>] [html|no-html] [verify] [notion <url|id>]
allowed-tools: Bash(git *), Bash(gh *), Bash(node *), Bash(open *), Read, Glob, Grep, Write, Edit, AskUserQuestion, mcp__claude_ai_Notion__notion-fetch, mcp__claude_ai_Notion__notion-create-pages, mcp__claude_ai_Notion__notion-update-page
---

# /comprehend — the one page that explains a repository

You are writing a single page from which an engineer who has never seen this repository can understand the whole system and then find where to work. That reader is the only reader. When any decision conflicts, resolve it toward **orientation first, then navigation**.

The page is not a documentation set, an API reference, or a quality score. It is roughly four thousand words that a capable stranger can read once and afterwards state what the system does, name its major parts, name something it deliberately does not do, and open the right file for a given change.

> **The failure mode this replaces**: a documentation set organised around process artefacts — a decision ledger, a drift report, a value narrative hung on quarterly objectives — is accurate and does not orient anyone. It describes a project's history rather than its system, and it needs a corpus of captured intent before it can say anything at all. This command works from code and history alone, and gets better when intent exists.

## Voice and authoring contract

Load both before writing anything:

1. **`shared/voice/coherent-architect.md`** — the voice. The key-term block-quotes, the layered visual patterns and the `**Action:** (Person) … (by when)` convention are structural, and the renderer gives each a distinct treatment.
2. **`docs/authoring-contract.md`** — what may appear in a document and how each construct degrades across targets. Its central rule: **GitHub strips inline `<svg>`**, so diagrams belong in ` ```mermaid ` fences and bespoke vector art belongs in a separate `assets/*.svg` file referenced as `![alt](assets/x.svg)`.

Resolve the payload root once. This covers every install shape — marketplace plugin, `--plugin-dir`, standalone `install.sh`, custom `CLAUDE_CONFIG_DIR` — and is safe in `sh`, `bash` and `zsh`:

```sh
COMPREHEND_ROOT=$(
  { printf '%s\n' "$CLAUDE_PLUGIN_ROOT" "${CLAUDE_CONFIG_DIR:-$HOME/.claude}/comprehend"
    find "${CLAUDE_CONFIG_DIR:-$HOME/.claude}/plugins" -maxdepth 4 -type d -name comprehend 2>/dev/null
  } | while IFS= read -r base; do
        [ -n "$base" ] && [ -f "$base/shared/voice/coherent-architect.md" ] && printf '%s' "$base" && break
      done
)
echo "COMPREHEND_ROOT=${COMPREHEND_ROOT:-NOT-FOUND}"
```

> **Why not a glob**: `for base in "$HOME/.claude/plugins"/*/comprehend` looks tidier and fails outright under zsh, where an unmatched glob is an error rather than a literal. `find … 2>/dev/null` in a `while IFS= read -r` loop survives missing directories and paths containing spaces.

If the resolver reports `NOT-FOUND`, write plainly and correctly, say so in the closing summary, and do not improvise a substitute house style.

Write in **British English** throughout.

Arguments given: `$ARGUMENTS`

- `repo <path>` — the repository to read. Default: the working directory. When set, every git command takes `git -C <path>` and every read is under `<path>`. Never assume the shell's working directory is the target; a `cd` may not persist between commands.
- `subsystem <name>` — write a sibling page for one named subsystem instead of the whole system, using the same spine and the same standard.
- `out <dir>` — where the page goes. Default `docs/comprehension/`. An absolute path outside the target repository documents it strictly read-only, which is the right default when the repository is not yours.
- `html` / `no-html` — whether to render the HTML reading artefact. Default: render it.
- `verify` — re-check an existing page's anchors against the current repository and report staleness. Writes nothing.
- `notion <url|id>` — publish to Notion after writing locally. Omitted means local-only.

---

## Phase 1 — Size the research, then gather

Read the repository's shape before deciding how hard to look at it. State the depth you chose and why, so a thin page is never mistaken for a thin repository.

**Size it.** Count tracked files, commits, and contributors; check which of the sources below exist. A small repository with no captured intent earns one fast pass. A large repository with plans, `.lattice/` artefacts and hundreds of pull requests earns a parallel sweep across sources. Report the choice in one line: *"Sized as a deep read: 2,300 files, 412 commits, `.lattice/` present, 180 merged pull requests."*

**Gather from every source that exists.** Absence is a finding, not a gap to pass over in silence — say which sources were absent, because a reader who knows there are no ADRs learns something real.

| Source | What it uniquely carries |
|---|---|
| Commit and merge history | what actually shipped, and in what order |
| Pull request bodies | the stated rationale for a change |
| **Pull request review threads** | the objections and counter-arguments; more rationale than the bodies carry |
| Source code | the system as it is, rather than as commit messages claim |
| Brainstorms and plans (`docs/plans/`, `docs/brainstorms/`) | intent, including what was rejected |
| **`.lattice/`** | requirements, context documents and decision records |
| ADRs (`docs/adr/`, `docs/decisions/`) | decisions with their alternatives |
| Issue references reachable from the repo | known defects and open questions |
| `CLAUDE.md`, `README.md`, contributor guides | stated constraints and conventions |
| CI configuration | what the team refuses to merge |
| Tests | what must stay true, and what broke once |

**Orchestrate the research from here.** Any fan-out across sources is dispatched by this command; the operator dispatches nothing separately and never chooses how many agents run.

**Validate a watermark before trusting it.** If a previous page recorded a commit, confirm it exists (`git -C <repo> cat-file -t <sha>`). A missing watermark usually means the documentation outlived a history discontinuity — a rewrite, a repo split, a squashed re-init. Fall back to full history, find the predecessor if the repository names one, and distrust every issue and pull request number from the old era, since numbering restarts per repository.

**Two checks on the corpus as a set**, which no individual document can report about itself:

- **Referenced but absent.** Extract cited plan numbers, ADR ids and `docs/…` paths and confirm each target exists. A gap in a numeric sequence, or a document cited as authority that is not there, means intent was recorded and then lost. That is one of the most informative findings available.
- **Untracked context.** `git status --short --untracked-files=all` over the intent directories. Never silently include or exclude a working-tree draft; label its provenance.

## Phase 2 — Select, at one altitude

Selection is the product. The page describes the whole system at **one consistent altitude** and never descends into a single subsystem; depth is a sibling page, requested by name.

Hold to roughly **four thousand words**. It is a budget, not a target: when material is dropped to stay inside it, say what was dropped and why. *"Nine of twelve services follow the pattern described; the three exceptions are named but not detailed."* An honest omission is worth more than a padded section.

> **Constant altitude**: every part of the page describes the system at the same level of magnification. A page that explains eleven subsystems in a sentence each and then spends a thousand words inside the parser has lost its altitude, and with it the reader's sense of proportion.

## Phase 3 — Write the page

Write to `<out>/index.md` (or `<out>/<subsystem>.md` for a sibling page). Five sections always earn their place, in this order. Three more appear **only** when the repository gives them substance.

### Always

1. **The one-paragraph answer.** What the system is, who it serves, and why it exists — before any detail. A reader who stops here should still be able to describe the system in a sentence.
2. **The shape.** One diagram of the major parts and the direction of dependency, plus the few commitments everything else follows from. Name those commitments; they are what make the rest of the system predictable.
3. **One flow, end to end.** Follow a single real unit of work — a request, a message, a build — from entry to result. Then **overlay a second use case** onto the same path and say which machinery was shared and which was special-cased. The overlay is what reveals what is general; without it a reader cannot tell a pipeline from a special case. Close the section with a `::: flow` block (see the authoring contract) that sets the two use cases out as lanes of steps: one bold short label, one sentence and one anchor per step, about eight steps a lane, and **the same label wherever the two use cases share a step**. The reader steps through it; the shared labels are what show them what is general.
4. **The map.** Subsystem, responsibility, and entry point as `path/file.ext:line`. This is the section that turns orientation into navigation.
5. **Where to make a first change.** Concrete routes: to do X, start at Y. Name the test that will tell them they got it right.

### Only when there is substance

6. **What it deliberately is not.** Boundaries by negation: the things a newcomer would otherwise assume, and the alternatives the team rejected. Omit when nobody has ever argued about the system's edges.
7. **What it guarantees.** Non-functional posture — what is tested, measured, secured, operated, and what is deliberately not. Omit when the repository makes no guarantees worth naming.
8. **What to watch out for.** Sharp edges and scars: a code path that has never run, a rewrite that followed a subtle defect, a claim in the README that is no longer true. Omit for a young repository with no scars yet.

**Omission is silent.** Never announce a section you chose not to write. A page that says "this repository has no non-functional posture section" has spent words to say nothing.

### How it reads

- **Anchor every substantive claim** to a repo-relative `file:line`, a commit, or a pull request. A claim with no anchor is an opinion.
- **Trade-offs surface inline**, where they arise. Do not collect them into a ledger at the end; the reason for a choice belongs beside the choice.
- **Headings are the reader's question** where the section answers one: *"Where does the work live?"* rather than *"Subsystems"*.
- **Diagrams build**, five to seven of them, each adding something the last did not. Never the same diagram at a different zoom.
- **Never claim a metric that has not been measured.** Where a number is the point, name the harness that would produce it.
- **Where you infer, say so** and give the evidence the inference rests on.
- Definitions as `> **Term**: …` block-quotes; caveats as `> [!NOTE]` or `> [!WARNING]`; `title="path/file.ext"` captions on code fences and `title="what it explains"` on diagrams.
- **Never hard-wrap prose.** One paragraph is one line. The HTML render hides a wrap completely, so verify with `--lint-wrapping` rather than by eye.
- **Nothing on the page is a string you chose.** Titles and descriptions derive from the repository — a package manifest, the README's first descriptive line, the remote's name. When nothing is derivable, omit rather than invent.

## Phase 4 — Render

Markdown is canonical. Render the HTML reading artefact unless `no-html` was given:

```sh
node "$COMPREHEND_ROOT/renderer/comprehend-render.mjs" <out> --out <out>/html --lint-wrapping
```

Relay the diagram mode it reports. `auto` uses `mmdc` for static, print-ready SVG when `@mermaid-js/mermaid-cli` is installed and otherwise renders in the browser — a real quality difference, worth one line rather than a silent downgrade. Treat every warning as a defect in the markdown you just wrote: a missing image, a diagram mermaid refuses to parse, a hard-wrapped paragraph.

Emit an **anchor manifest** beside the page so the claims can be re-checked later, and confirm no `COMPREHEND-MERMAID` placeholder survived and that internal `*.md` links became `*.html`.

## Phase 5 — Verify an existing page

When `verify` was given, write nothing. Resolve every anchor in the manifest against the current repository and report which claims have gone stale — a file that moved, a line that changed, a reference beyond end of file:

```sh
node "$COMPREHEND_ROOT/renderer/comprehend-verify.mjs" <out>/anchors.json <repo>
```

A page that cannot tell you it has drifted is one you stop trusting after six months. Report the stale claims and stop; do not rewrite the page unasked.

## Phase 6 — Appendices, only when earned

When the repository holds genuinely captured intent — brainstorms, plans, `.lattice/` records, pull requests with real argument in them — a deeper appendix is worth writing beside the page:

- `<out>/decisions.md` — each decision with its context, the **alternatives rejected and why**, and any drift from what was planned.
- `<out>/drift.md` — where the code and the recorded intent disagree, what was proposed and never built, and which subsystems have no recorded rationale at all.

When the repository has no such corpus, these are **absent without comment**. Do not write an empty ledger, and do not explain that you could not write one.

## Phase 7 — Publish to Notion (optional)

Only when `notion <url|id>` was given. Publishing to a shared workspace is an outward action: fetch the target first, state exactly what will be written and where, and get explicit confirmation before any create or update. Publish the page as one Notion page, keep mermaid as fenced code so it degrades gracefully, record the created page id for later runs, and treat the repository copy as canonical — never read Notion edits back.

## Quality bar

- **Evidence over inference.** Every claim carries an anchor, or says it is inferred and on what basis.
- **Selection over coverage.** A shorter page that orients is worth more than a complete one that does not.
- **No silent downgrades.** Report the research depth chosen, the sources absent, the diagram mode used, and anything omitted to stay within budget.
- **No invented authority.** No synthesised objectives, no unmeasured metrics, no descriptor the tool chose.
- **The artefact is part of the deliverable.** A page that renders with broken diagrams or an unreadable theme is not finished, however good the prose.

Finish with a one-screen summary: the page path, its word count, the research depth chosen and why, sources found absent, diagram mode, whether appendices were written, and the three things about this repository a reader would most want to know that the page could not establish.
