# comprehend

**The one page that explains a repository.**

Point comprehend at any repository and it writes a single page from which an engineer who has never seen the code can understand the whole system, and then find where to work. Every claim on that page is anchored to a real `file:line`, so the page can later tell you which of its claims have gone stale.

<img width="1570" height="1072" alt="Screenshot 2026-12-02 at 16 26 17" src="https://github.com/user-attachments/assets/b37a62fe-e120-451f-ab7d-4dc574d26c1e" />




```
any repository ──▶ /comprehend ──▶ one page, markdown   (canonical, diffable)
                               └──▶ one page, HTML      (self-contained, navigable, printable)
```

**[Read the documentation](https://lisronagh.github.io/comprehend/)** · **[See a page it wrote about itself](https://lisronagh.github.io/comprehend/comprehension/)**

## What you get

A page of roughly four thousand words with a fixed spine. Five sections always appear:

| Section | The question it answers |
|---|---|
| The one-paragraph answer | What is this, who is it for, why does it exist? |
| The shape | What are the major parts, and what holds the rest together? |
| One flow, end to end | What happens to one real unit of work, and what does a second use case share with it? |
| The map | Which file do I open for which responsibility? |
| Where to make a first change | To do X, where do I start, and which test tells me I got it right? |

Three more appear only when the repository gives them substance: what the system deliberately is *not*, what it guarantees, and what to watch out for.

The HTML rendering is one self-contained file. On a wide screen it reads like an open book, two columns to a page, turned sideways; flows open into lanes you can step through; and it prints cleanly.

## What it is not

- **Not an API reference.** Symbol-level documentation is a different job with good existing tools.
- **Not a wiki.** One page, plus a sibling page per subsystem on request. Selection is the product.
- **Not a quality score.** It describes a system and where it has drifted; it never grades it.
- **Not continuously regenerated.** Verification runs when you ask, and reports staleness instead of silently rewriting.

## Install

comprehend is a [Claude Code](https://claude.com/claude-code) plugin.

```
/plugin marketplace add Lisronagh/comprehend
/plugin install comprehend@comprehend
```

Or, without the plugin system:

```sh
git clone https://github.com/Lisronagh/comprehend.git
cd comprehend && ./install.sh
```

The renderer needs Node 18 or newer and has **no dependencies**: no packages, no build step, no lockfile. For static, print-ready diagrams, also install the mermaid CLI (optional):

```sh
npm i -g @mermaid-js/mermaid-cli
```

## Use

In a Claude Code session, inside the repository you want explained:

```
/comprehend
```

| Argument | Effect |
|---|---|
| `repo <path>` | read a repository other than the working directory |
| `subsystem <name>` | write a sibling page for one subsystem, to the same standard |
| `out <dir>` | where the page goes (default `docs/comprehension/`) |
| `no-html` | write the markdown only |
| `verify` | re-check an existing page's anchors and report what has gone stale; writes nothing |

The renderer also works on its own, on any folder of markdown:

```sh
node renderer/comprehend-render.mjs docs --out site
node renderer/comprehend-verify.mjs docs/comprehension/anchors.json .
```

## How it holds itself to account

- **Evidence over inference.** A claim carries an anchor, or says it is inferred and on what basis.
- **Selection over coverage.** A shorter page that orients beats a complete one that does not.
- **No silent downgrades.** The run reports the research depth it chose, the sources it found absent, and anything it left out to stay within budget.
- **The page can check itself.** Each run writes an anchor manifest; `verify` resolves every anchor against the current code.

## Repository layout

| Path | Role |
|---|---|
| `skills/comprehend/SKILL.md` | the command: research, selection, the page contract, render, verify |
| `renderer/` | the zero-dependency markdown to HTML renderer and its tests |
| `shared/voice/` | the writing voice the skill and the documentation share |
| `docs/` | this project's documentation, rendered by its own renderer |
| `context/` | where to drop transcripts and notes you want a run to consider |

## Development

```sh
node renderer/test/run.mjs                                   # the test suite
node renderer/comprehend-render.mjs docs --out site          # render the docs, then open site/index.html
```

A renderer change that passes the tests but looks wrong in a browser is not finished; the suite covers parsing, sanitising and site assembly, and cannot see typography.

## Licence

MIT. See [LICENSE](LICENSE).
