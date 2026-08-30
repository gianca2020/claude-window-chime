# claude-window-chime

**A different notification sound per Claude Code window — so when you're juggling
several sessions, you know *by ear* which one just finished.**

Every other "sound when Claude finishes" tool plays the *same* sound for every
session. This one lets you assign a distinct sound to each project/window, so a
Mario coin means your frontend is done and a Zelda chime means your API server is
waiting — without looking.

```
  ~/api-server    → zelda      ← "zelda" just played? api-server needs you.
  ~/frontend      → mario
  ~/data-pipeline → portal
  (any other dir) → chime       (the default)
```

## How it works

Claude Code fires a **`Stop` hook** every time it finishes responding, handing the
hook a JSON payload that includes the session's working directory (`cwd`). This
tool's hook reads that `cwd`, looks up the sound you bound to it, and plays it with
`afplay`. You manage the bindings with a `/notif` slash command (or the `notif`
CLI). It's a few tiny Node scripts with **zero dependencies**.

- **Playback:** `bin/notif-play.js` — the Stop-hook entrypoint. Resolves `cwd → sound`, plays it, exits immediately. Never blocks Claude.
- **Management:** `bin/notif-cli.js` — the engine behind `/notif`.
- **Config:** `~/.claude/notif-sounds/config.json` — nicknames + per-window bindings.

## Install

```bash
git clone https://github.com/gianca2020/claude-window-chime.git
cd claude-window-chime
./install.sh
```

Then **restart Claude Code** (or run `/hooks`) so the new Stop hook loads. The
installer:

- copies the code into `~/.claude/notif-sounds/`,
- installs the `/notif` skill into `~/.claude/skills/notif/`,
- merges a `Stop` hook + a permission allow-rule into `~/.claude/settings.json`
  (backing it up to `settings.json.bak` first),
- ships four sample sounds (`chime`, `blip`, `knock`, `chirp`) so it works
  immediately, with `chime` as the default.

## Usage

Run these inside a Claude Code chat (or swap `/notif` for `notif` in a terminal):

| Command | What it does |
|---|---|
| `/notif chime` | Bind **this** window to the `chime` sound |
| `/notif list` | Show all sounds, every window binding, and this window |
| `/notif add zelda ~/Downloads/zelda.mp3` | Import a sound file and nickname it `zelda` |
| `/notif rename zelda link` | Rename a sound (bindings + default follow) |
| `/notif default blip` | Set the fallback sound for unbound windows |
| `/notif unset` | Unbind this window (falls back to the default) |
| `/notif off` / `/notif on` | Mute / unmute all chimes |
| `/notif play zelda` | Preview a sound |

Typical setup: open each project in its own window and run `/notif <sound>` once
per window. Done.

### Prefer arrow keys? (`notif pick`)

The `/notif` slash command takes the sound name directly (fast once you know
them). If you'd rather **scroll and preview**, use the interactive picker — but it
must run in a **terminal tab**, *not* inside the Claude chat. (A slash command
runs once and prints text; it can't capture live keystrokes, so arrow-key
selection is only possible at a real shell prompt.)

```bash
notif pick     # ↑/↓ to move (previews as you highlight) · Enter to select · q to quit
```

`install.sh` links a `notif` command into your PATH for this. It binds the chosen
sound to the current directory's window.

## Adding your own sounds

Use **mp3 / wav / aiff / m4a** (not `.mp4` — that's video). Either:

- `/notif add <nickname> <path>` — imports and names it in one step, or
- drop files into `~/.claude/notif-sounds/sounds/` and reference them.

## Uninstall

Remove the `Stop` hook and the `Bash(node .../notif-cli.js:*)` entry from
`~/.claude/settings.json` (or restore `settings.json.bak`), delete
`~/.claude/notif-sounds/` and `~/.claude/skills/notif/`, and remove the `notif`
symlink: `rm "$(command -v notif)"`.

## Notes & limitations

- **macOS first.** Playback uses `afplay`. Linux (`paplay`) and Windows
  (PowerShell) command selection exists but is less tested.
- **Fires every turn.** The `Stop` hook runs each time Claude finishes a response,
  not only at the end of a big task. `/notif off` silences a window's noise when
  you're actively watching it.
- **One sound per directory.** Windows are keyed by `cwd`, so two windows open on
  the *same* folder share a sound (distinguishing them by `session_id` is a
  possible future addition).
- **Permissions.** The `/notif` command runs without prompting because the
  installer adds a scoped `permissions.allow` rule to `~/.claude/settings.json`. If
  a Claude Code version ever ignores it, worst case is a one-time approval prompt —
  the feature still works.

## Development

```bash
node --test              # run the test suite (zero dependencies)
node scripts/make-samples.js   # regenerate the sample WAV chimes
```

## License

MIT © gianca2020
