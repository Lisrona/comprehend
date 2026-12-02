# Vendoring mermaid (optional)

The renderer looks for `renderer/vendor/mermaid.min.js` and, if it finds one, inlines it instead of referencing a CDN. That gives client-side diagram rendering with **no network access at all** — useful for air-gapped environments, or when a strict content-security policy blocks external scripts.

```sh
curl -fsSL https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.min.js \
  -o renderer/vendor/mermaid.min.js
```

The file is deliberately **not** committed: it is roughly 3 MB of third-party build output, which does not belong in a repository whose point is that documentation stays diffable. `.gitignore` excludes it.

## Which mode should you actually use?

Vendoring is the *second*-best option. In descending order of quality:

| Preference | Mode | Why |
|---|---|---|
| 1 | `mmdc` (`npm i -g @mermaid-js/mermaid-cli`) | diagrams become static SVG in the page: prints, needs no JavaScript, works offline, one variant per theme |
| 2 | vendored `mermaid.min.js` | offline, but rendering still happens in the reader's browser |
| 3 | CDN (the default fallback) | zero setup, needs network at read time |
| 4 | `--mermaid code` | diagrams shown as source — always legible, never wrong |

If you are reaching for vendoring to solve an offline requirement, `mmdc` solves it better: the diagram ends up *in the file*, so there is nothing left to load.
