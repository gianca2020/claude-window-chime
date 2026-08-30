'use strict';

/**
 * player.js — plays a sound file, fire-and-forget.
 *
 * Playback must never block Claude Code or throw into the Stop hook, so play()
 * spawns a detached, unref'd child with stdio ignored and swallows every error.
 * The command selection is factored into playCommand() so it can be unit-tested
 * without actually making noise.
 */

const { spawn } = require('node:child_process');

/**
 * Return [command, args] to play `filePath` on the given platform.
 * macOS is the primary target; Linux/Windows are best-effort.
 */
function playCommand(filePath, platform = process.platform) {
  switch (platform) {
    case 'darwin':
      return ['afplay', [filePath]];
    case 'linux':
      // paplay (PulseAudio/PipeWire) is the most common; aplay is a fallback
      // users can swap in. Kept simple for v1 (macOS-focused).
      return ['paplay', [filePath]];
    case 'win32':
      return [
        'powershell',
        ['-NoProfile', '-Command', `(New-Object Media.SoundPlayer '${filePath}').PlaySync();`],
      ];
    default:
      return ['afplay', [filePath]];
  }
}

/**
 * Play a sound file without blocking or throwing.
 * Returns true if the process was spawned, false if spawning failed.
 * `opts.spawn` and `opts.platform` exist for testing.
 */
function play(filePath, opts = {}) {
  const platform = opts.platform || process.platform;
  const spawnFn = opts.spawn || spawn;
  const [cmd, args] = playCommand(filePath, platform);
  try {
    const child = spawnFn(cmd, args, { detached: true, stdio: 'ignore' });
    if (child && typeof child.on === 'function') child.on('error', () => {});
    if (child && typeof child.unref === 'function') child.unref();
    return true;
  } catch {
    return false;
  }
}

module.exports = { playCommand, play };
