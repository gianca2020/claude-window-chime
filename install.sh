#!/usr/bin/env bash
#
# install.sh — set up claude-window-chime for the current user.
#
# It copies the code into ~/.claude/notif-sounds, installs the /notif skill with
# an absolute path baked in, and merges the Stop hook + a permission allow-rule
# into ~/.claude/settings.json (backing it up first). Safe to re-run.
#
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CLAUDE_DIR="${CLAUDE_CONFIG_DIR:-$HOME/.claude}"
TARGET="$CLAUDE_DIR/notif-sounds"
SKILL_DIR="$CLAUDE_DIR/skills/notif"
SETTINGS="$CLAUDE_DIR/settings.json"

NOTIF_CLI="$TARGET/bin/notif-cli.js"
NOTIF_PLAY="$TARGET/bin/notif-play.js"

echo "Installing claude-window-chime → $TARGET"

mkdir -p "$TARGET/bin" "$TARGET/lib" "$TARGET/sounds" "$SKILL_DIR"

# 1. Copy code (always refresh to latest)
cp "$SCRIPT_DIR/bin/"*.js "$TARGET/bin/"
cp "$SCRIPT_DIR/lib/"*.js "$TARGET/lib/"
chmod +x "$TARGET/bin/notif-play.js" "$TARGET/bin/notif-cli.js"

# 2. Copy sample sounds without clobbering the user's own files
if compgen -G "$SCRIPT_DIR/sounds/*" > /dev/null; then
  cp -n "$SCRIPT_DIR/sounds/"* "$TARGET/sounds/" 2>/dev/null || true
fi

# 3. Render the /notif skill with the absolute CLI path (no ~ ambiguity)
sed "s#__NOTIF_CLI__#$NOTIF_CLI#g" "$SCRIPT_DIR/skills/notif/SKILL.md" > "$SKILL_DIR/SKILL.md"

# 3b. Link a `notif` terminal command (needed for the interactive `notif pick`)
NOTIF_BIN=""
for d in ${NOTIF_LINK_DIR:-/opt/homebrew/bin /usr/local/bin}; do
  if [ -d "$d" ] && [ -w "$d" ]; then NOTIF_BIN="$d"; break; fi
done
if [ -n "$NOTIF_BIN" ]; then
  ln -sf "$NOTIF_CLI" "$NOTIF_BIN/notif"
  echo "Linked 'notif' command → $NOTIF_BIN/notif"
else
  echo "No writable bin dir on PATH. To use 'notif' in your terminal, add this alias to ~/.zshrc:"
  echo "  alias notif='node $NOTIF_CLI'"
fi

# 4. Create a starter config.json (from any sample sounds) if none exists
node - "$TARGET" <<'NODE'
const fs = require('fs'), path = require('path');
const base = process.argv[2];
const cfgPath = path.join(base, 'config.json');
if (fs.existsSync(cfgPath)) { console.log('Keeping existing config.json'); process.exit(0); }
const soundsDir = path.join(base, 'sounds');
const sounds = {};
let def = null;
if (fs.existsSync(soundsDir)) {
  for (const f of fs.readdirSync(soundsDir).sort()) {
    if (/\.(mp3|wav|aiff|aif|m4a|caf|aac|flac)$/i.test(f)) {
      const nick = path.basename(f, path.extname(f));
      sounds[nick] = path.join('sounds', f);
    }
  }
  def = 'chime' in sounds ? 'chime' : Object.keys(sounds)[0] || null;
}
fs.writeFileSync(cfgPath, JSON.stringify({ enabled: true, default: def, sounds, windows: {} }, null, 2) + '\n');
console.log(`Created config.json with ${Object.keys(sounds).length} sample sound(s), default=${def}`);
NODE

# 5. Merge Stop hook + permission allow-rule into settings.json (backup, idempotent)
node - "$SETTINGS" "$NOTIF_PLAY" "$NOTIF_CLI" <<'NODE'
const fs = require('fs');
const [settingsPath, notifPlay, notifCli] = process.argv.slice(2);
let s = {};
if (fs.existsSync(settingsPath)) {
  fs.copyFileSync(settingsPath, settingsPath + '.bak');
  try { s = JSON.parse(fs.readFileSync(settingsPath, 'utf8')); } catch { s = {}; }
}
const hookCmd = `node ${notifPlay}`;
const allowRule = `Bash(node ${notifCli}:*)`;

s.hooks = s.hooks || {};
s.hooks.Stop = Array.isArray(s.hooks.Stop) ? s.hooks.Stop : [];
const alreadyHooked = s.hooks.Stop.some(
  (g) => g && Array.isArray(g.hooks) && g.hooks.some((h) => h && h.command === hookCmd)
);
if (!alreadyHooked) {
  s.hooks.Stop.push({ matcher: '', hooks: [{ type: 'command', command: hookCmd }] });
}

s.permissions = s.permissions || {};
s.permissions.allow = Array.isArray(s.permissions.allow) ? s.permissions.allow : [];
if (!s.permissions.allow.includes(allowRule)) s.permissions.allow.push(allowRule);

fs.writeFileSync(settingsPath, JSON.stringify(s, null, 2) + '\n');
console.log(fs.existsSync(settingsPath + '.bak')
  ? 'Updated settings.json (backup at settings.json.bak)'
  : 'Created settings.json');
NODE

cat <<EOF

✓ claude-window-chime installed.

Next steps:
  1. Restart Claude Code (or run /hooks) so the new Stop hook is loaded.
  2. Add your own sound:     /notif add zelda ~/Downloads/zelda.mp3
  3. In each window/project:  /notif <nickname>     (e.g. /notif chime)
  4. See everything:          /notif list
  5. Prefer arrow keys?       run 'notif pick' in a terminal tab (not inside Claude)

Sample sounds already available: chime, blip, knock, chirp
EOF
