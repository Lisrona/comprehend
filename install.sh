#!/usr/bin/env sh
# Idempotent fallback installer for comprehend.
# The preferred install is the plugin marketplace; see README.md.
#
# Layout it creates (CLAUDE_CONFIG_DIR defaults to ~/.claude):
#
#   <config>/skills/comprehend/SKILL.md             the one command
#   <config>/comprehend/shared/voice/               the Coherent Architect voice
#   <config>/comprehend/docs/authoring-contract.md  what may appear in a page
#   <config>/comprehend/renderer/                   the zero-dependency renderer
#   <config>/output-styles/coherent-architect.md    selectable with /output-style
#
# Usage:
#   ./install.sh          # install or refresh
#   ./install.sh --check  # report what would be installed; change nothing
set -eu

SRC="$(cd "$(dirname "$0")" && pwd)"
CONFIG="${CLAUDE_CONFIG_DIR:-$HOME/.claude}"
SUPPORT="$CONFIG/comprehend"

if [ "${1:-}" = "--check" ]; then
  echo "would install /comprehend -> $CONFIG/skills/comprehend/SKILL.md"
  echo "would install support files -> $SUPPORT"
  echo "would install output style -> $CONFIG/output-styles/coherent-architect.md"
  echo "(--check: no changes made)"
  exit 0
fi

mkdir -p "$CONFIG/skills/comprehend" "$SUPPORT/shared/voice" "$SUPPORT/docs" "$SUPPORT/renderer" "$CONFIG/output-styles"
cp "$SRC/skills/comprehend/SKILL.md" "$CONFIG/skills/comprehend/SKILL.md"
cp "$SRC/shared/voice/coherent-architect.md" "$SUPPORT/shared/voice/"
cp "$SRC/docs/authoring-contract.md" "$SUPPORT/docs/"
cp -R "$SRC/renderer/." "$SUPPORT/renderer/"
cp "$SRC/.claude/output-styles/coherent-architect.md" "$CONFIG/output-styles/"
echo "Installed /comprehend -> $CONFIG/skills/comprehend/SKILL.md"
echo "Installed support files -> $SUPPORT"

if command -v node >/dev/null 2>&1; then
  # The question an installer should answer is "does the renderer work on this
  # machine", so render one throwaway page and look for the output.
  SMOKE="$(mktemp -d)"
  printf '# Smoke test\n\nA paragraph with `code`.\n\n> **Term**: a definition.\n' > "$SMOKE/smoke.md"
  if node "$SUPPORT/renderer/comprehend-render.mjs" "$SMOKE/smoke.md" --out "$SMOKE/out" --mermaid code --quiet >/dev/null 2>&1 &&
     [ -s "$SMOKE/out/smoke.html" ]; then
    echo "Renderer works ($(node -v))."
  else
    echo "Renderer smoke test failed. Try: node $SUPPORT/renderer/comprehend-render.mjs --help"
  fi
  rm -rf "$SMOKE"
else
  echo "Note: node was not found. The renderer needs Node 18 or newer;"
  echo "      /comprehend still works and writes markdown only."
fi

if command -v mmdc >/dev/null 2>&1; then
  echo "mmdc found: diagrams render to static, print-ready SVG."
else
  echo "Optional: npm i -g @mermaid-js/mermaid-cli  (static, offline, print-ready diagrams)"
fi

cat <<'EOF'

Start a new Claude Code session, then:
  /comprehend      read a repository and write the one page that explains it
  /output-style    select "Coherent Architect" to adopt the voice session-wide
EOF
