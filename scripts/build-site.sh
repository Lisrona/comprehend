#!/usr/bin/env sh
# Build the documentation site into ./site with this repository's own renderer.
#
#   scripts/build-site.sh            # build
#   scripts/build-site.sh --publish  # build, then push ./site to the gh-pages branch
#
# The site is built locally, not in CI, so its diagrams are drawn by the mermaid
# command-line tool into static SVG. Install it once: npm i -g @mermaid-js/mermaid-cli
set -eu

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
REPO_URL="https://github.com/Lisronagh/comprehend"

rm -rf site
node renderer/comprehend-render.mjs docs --out site --title comprehend \
  --subtitle "The one page that explains a repository" \
  --order index.md,getting-started.md,reading-a-page.md,authoring-contract.md,renderer-showcase.md,comprehension/index.md \
  --footer "comprehend is open source under the MIT licence. Source: github.com/Lisronagh/comprehend" \
  --lint-wrapping

# A page inside a repository links its anchors to files beside it. On the
# public site those files are not there, so point each anchor at the same file
# and line on GitHub instead.
node - "$REPO_URL" <<'NODE'
const { readFileSync, writeFileSync, readdirSync, statSync } = require('node:fs');
const { join } = require('node:path');
const repo = process.argv[2];
const walk = (dir) => readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
let rewritten = 0;
for (const file of walk('site').filter((f) => f.endsWith('.html'))) {
  const html = readFileSync(file, 'utf8');
  const out = html.replace(/<a href="(?:\.\.\/)+([^"#]+)"><code>([^<]*?)(?::(\d+))?<\/code><\/a>/g, (match, path, label, line) => {
    rewritten += 1;
    return `<a href="${repo}/blob/main/${path}${line ? `#L${line}` : ''}"><code>${label}${line ? `:${line}` : ''}</code></a>`;
  });
  if (out !== html) writeFileSync(file, out);
}
console.log(`  anchors: ${rewritten} linked to ${repo}`);
NODE
touch site/.nojekyll

if [ "${1:-}" = "--publish" ]; then
  SHA="$(git rev-parse --short HEAD)"
  TMP="$(mktemp -d)"
  cp -R site/. "$TMP/"
  cd "$TMP"
  git init -q -b gh-pages
  git add -A
  git -c user.name="$(git -C "$ROOT" config user.name)" -c user.email="$(git -C "$ROOT" config user.email)" \
    commit -q -m "Publish the documentation site from $SHA"
  git push -q -f "$(git -C "$ROOT" remote get-url origin)" gh-pages
  cd "$ROOT" && rm -rf "$TMP"
  echo "Published to the gh-pages branch."
fi
