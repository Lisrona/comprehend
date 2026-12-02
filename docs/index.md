---
title: comprehend
description: The one page that explains a repository. What comprehend is, what it produces, and why it is built the way it is.
group: Guide
---

# comprehend: the one page that explains a repository

Point comprehend at any repository and it writes a single page from which an engineer who has never seen the code can understand the whole system, and then find where to work. That reader is the only reader. When any decision conflicts, it resolves toward **orientation first, then navigation**.

> **Comprehension page**: one page, roughly four thousand words, that a capable stranger can read once and afterwards state what the system does, name its major parts, name something it deliberately does not do, and open the right file for a given change.

## Why one page?

Most generated documentation fails in the same way: it is accurate and it does not orient anyone. A decision ledger, an API listing and a changelog each describe a slice of a project's history, and a newcomer who reads all three still cannot say what the system *is*. The missing artefact is the one a good colleague gives you on your first morning, at a whiteboard, in twenty minutes.

comprehend writes that artefact. Its governing constraint is **selection**: the page describes the whole system at one consistent altitude and never descends into a single subsystem. Depth is a sibling page, requested by name. When material is dropped to stay within budget, the page says what was dropped and why.

## What is on the page?

Five sections always earn their place, in this order.

| Section | The question it answers |
|---|---|
| **The one-paragraph answer** | What is this, who is it for, why does it exist? |
| **The shape** | What are the major parts, and which few commitments make the rest predictable? |
| **One flow, end to end** | What happens to one real unit of work, and what does a second use case share with it? |
| **The map** | Which file do I open for which responsibility? |
| **Where to make a first change** | To do X, where do I start, and which test tells me I got it right? |

Three more appear only when the repository gives them substance: **what it deliberately is not**, **what it guarantees**, and **what to watch out for**. A section with nothing to say is omitted without comment.

## What makes it trustworthy?

A page about code ages the moment the code changes. comprehend's answer is to make every claim checkable and to keep the receipts.

- **Every substantive claim is anchored** to a repository-relative `file:line`, a commit, or a pull request. A claim with no anchor is an opinion, and the page says which statements are inferred.
- **Each run writes an anchor manifest** beside the page. `/comprehend verify` resolves every anchor against the current code and names the claims that no longer hold. It rewrites nothing; deciding what a stale claim should now say is the author's job.
- **Nothing on the page is a string the tool chose.** Titles and descriptions derive from the repository. When nothing is derivable, the page omits instead of inventing.

## What does the reading experience look like?

The canonical output is markdown, which diffs and reviews like any other source file. Beside it comprehend renders one self-contained HTML file with no external requests.

- **Book pages on a wide screen.** The text flows through two columns that fill the window, and you turn pages sideways. A toggle gives you a plain scrolling page instead.
- **One numbered outline** on the left lists the sections and marks the one you are reading.
- **Flows you can step through.** A flow figure opens into lanes, one per use case, with the steps they share drawn once across both.
- **Diagrams in the page's own typeface and colours**, drawn to static SVG so they print.

[Reading a page](reading-a-page.md) walks through all of it. To see the real thing, read [the page comprehend wrote about itself](comprehension/index.md).

## Where next?

- **[Getting started](getting-started.md)**: install it and run it on a repository.
- **[Reading a page](reading-a-page.md)**: the layout, the outline, flows and verification, from the reader's side.
- **[The authoring contract](authoring-contract.md)**: exactly what may appear in a page, and how each construct behaves on GitHub, in Notion and in the HTML rendering.
- **[Renderer showcase](renderer-showcase.md)**: every construct on one page, for checking a change by eye.
