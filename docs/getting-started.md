---
title: Getting started
description: Install comprehend, run it on a repository, and check a page for staleness.
group: Guide
---

# Getting started

comprehend is a [Claude Code](https://claude.com/claude-code) plugin with one command, `/comprehend`. This page takes you from nothing installed to a rendered page, and then to checking that page against the code a month later.

## Install

In a Claude Code session:

```
/plugin marketplace add Lisronagh/comprehend
/plugin install comprehend@comprehend
```

If you would rather not use the plugin system, clone the repository and run the installer. It copies the skill and its support files into your Claude Code configuration folder and smoke-tests the renderer.

```sh
git clone https://github.com/Lisronagh/comprehend.git
cd comprehend && ./install.sh
```

> [!NOTE]
> The renderer needs **Node 18 or newer** and nothing else. It has no packages to install and no build step. Without Node, `/comprehend` still works and writes markdown only.

### The one optional extra

For diagrams that are static, print-ready and need no JavaScript, install the mermaid command-line tool:

```sh
npm i -g @mermaid-js/mermaid-cli
```

Without it, diagrams are drawn in the reader's browser. Every run reports which mode it used, so a page never ships with lesser diagrams silently.

## Write your first page

Open a Claude Code session in the repository you want explained and run:

```
/comprehend
```

The run does four things, in order.

1. **Sizes the research.** It counts files, commits and contributors, checks which sources exist (plans, decision records, pull requests, tests) and states the depth it chose and why.
2. **Gathers from every source that exists**, and names the ones that are absent. A reader who knows there are no decision records has learned something real.
3. **Writes the page** to `docs/comprehension/index.md`, to the fixed spine described in [the overview](index.md).
4. **Renders** `docs/comprehension/html/index.html` and writes `anchors.json` beside the page.

It finishes with a one-screen summary: the page path, its word count, the research depth, the sources found absent, and the three things a reader would most want to know that the page could not establish.

## Arguments

| Argument | Effect |
|---|---|
| `repo <path>` | Read a repository other than the working directory. |
| `subsystem <name>` | Write a sibling page for one named subsystem, with the same spine and the same standard. |
| `out <dir>` | Where the page goes. Default `docs/comprehension/`. An absolute path outside the repository documents it strictly read-only, which is the right choice when the repository is not yours. |
| `html` / `no-html` | Whether to render the HTML page. Default: render it. |
| `verify` | Re-check an existing page's anchors against the current repository. Writes nothing. |
| `notion <url or id>` | Publish to Notion after writing locally. It states what it will write and asks before it does. |

## Give it your intent

comprehend works from code and history alone, and gets better when intent exists. If you have a meeting transcript, a design note or a brainstorm that explains *why* something is the way it is, put it in the repository's `context/` folder before a run. The run labels where each statement came from, and never mixes an unreviewed draft in silently.

## Check a page a month later

A page that cannot tell you it has drifted is one you stop trusting.

```
/comprehend verify
```

This resolves every anchor in the manifest against the current code and reports the stale ones: a file that moved, a line that changed, a reference past the end of a file. It exits with a failure when anything is stale, so you can run the same check in continuous integration:

```sh
node renderer/comprehend-verify.mjs docs/comprehension/anchors.json .
```

## Use the renderer on its own

The renderer turns any folder of markdown into the same reading experience, with or without the skill.

```sh
node renderer/comprehend-render.mjs docs --out site
```

| Option | Effect |
|---|---|
| `--out <dir>` | output folder (default `<input>/html`) |
| `--title <text>` | the name shown above the outline |
| `--order <a,b,c>` | explicit document order |
| `--single-file` | one `index.html` holding every document |
| `--mermaid <mode>` | `auto`, `mmdc`, `js` or `code` |
| `--no-network` | never reference a content delivery network |
| `--lint-wrapping` | report paragraphs that are hard-wrapped in the source |

This documentation site is built exactly that way.
