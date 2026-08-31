# Claude Window Chime — VS Code extension

A native VS Code **quick-pick** for choosing this window's Claude notification
sound. Shows **all** your sounds (no cap), arrow-key navigable, type-to-filter,
with **live audio preview** as you move — and binds the chosen sound to the
current workspace on Enter.

It's a UI layer over the [claude-window-chime](https://github.com/gianca2020/claude-window-chime)
CLI: it reads and writes the same `~/.claude/notif-sounds/config.json`, reusing
the CLI's own config library so the per-window key always matches what the
`Stop` hook plays back.

## Requires

The CLI tool must be installed first (it provides the config, the sounds, and
the Stop hook):

```bash
# from the repo root
./install.sh
```

## Install the extension

```bash
cd vscode-extension
./install-extension.sh          # copies it into ~/.vscode/extensions
```

Then **reload VS Code**: `Cmd+Shift+P → Developer: Reload Window`.

## Use it

- `Cmd+Shift+P → "Claude Chime: Pick Sound for This Window"`, or
- press **⌘K ⌘N**

Arrow through the list (each sound previews), press **Enter** to bind it to this
window, **Esc** to cancel.

## Notes

- Live preview uses `afplay` (macOS).
- "This window" = the workspace folder. Two windows on the same folder share a
  sound (same as the CLI).
- No arrow-key selection is possible from a Claude Code `/slash` command (those
  run once and print text); this extension is how you get an in-editor arrow-key
  picker. The terminal `notif pick` is the equivalent for a terminal tab.
