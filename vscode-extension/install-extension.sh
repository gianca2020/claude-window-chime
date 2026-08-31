#!/usr/bin/env bash
#
# install-extension.sh — sideload the Claude Window Chime VS Code extension by
# copying it into your VS Code extensions folder. Reload VS Code afterwards.
#
# (Kept separate from the repo's main install.sh, which sets up the CLI + hook.)
#
set -euo pipefail

SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEST_ROOT="${VSCODE_EXT_DIR:-$HOME/.vscode/extensions}"
NAME="gianca2020.claude-window-chime-1.0.0"
DEST="$DEST_ROOT/$NAME"

if [ ! -d "$DEST_ROOT" ]; then
  echo "VS Code extensions folder not found at: $DEST_ROOT"
  echo "Is VS Code installed? (For VS Code Insiders / a custom path, set VSCODE_EXT_DIR.)"
  exit 1
fi

rm -rf "$DEST"
mkdir -p "$DEST/lib"
cp "$SRC/package.json" "$SRC/extension.js" "$DEST/"
cp "$SRC/lib/"*.js "$DEST/lib/"
[ -f "$SRC/README.md" ] && cp "$SRC/README.md" "$DEST/" || true

echo "✓ Installed extension → $DEST"
echo ""
echo "Next:"
echo "  1. Reload VS Code:  Cmd+Shift+P → 'Developer: Reload Window'"
echo "  2. Open the picker: Cmd+Shift+P → 'Claude Chime: Pick Sound for This Window'"
echo "     (or press  ⌘K ⌘N)"
