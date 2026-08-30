#!/usr/bin/env node
'use strict';

/**
 * notif-play.js — the Claude Code `Stop` hook entrypoint.
 *
 * Claude Code pipes a JSON payload on stdin when it finishes a response, e.g.
 *   { "cwd": "/path/to/project", "session_id": "...", "hook_event_name": "Stop" }
 *
 * We read `cwd`, resolve the sound bound to that window, and play it. The script
 * must be fast, must never block Claude, and must ALWAYS exit 0 — so every step
 * is wrapped defensively.
 *
 * Debug/dry-run seam: if NOTIF_CHIME_LOG is set, we append the resolution result
 * ({cwd, file}) to that file and DO NOT play — useful for tests and for users
 * debugging "which sound would fire here?".
 */

const fs = require('node:fs');
const config = require('../lib/config.js');
const player = require('../lib/player.js');

function readStdin() {
  return new Promise((resolve) => {
    let data = '';
    if (process.stdin.isTTY) return resolve('');
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => (data += chunk));
    process.stdin.on('end', () => resolve(data));
    process.stdin.on('error', () => resolve(data));
  });
}

async function main() {
  let payload = {};
  try {
    payload = JSON.parse(await readStdin());
  } catch {
    payload = {};
  }

  const cwd = (payload && payload.cwd) || process.cwd();
  const baseDir = config.defaultBaseDir();

  let file = null;
  try {
    file = config.resolveSound(config.load(baseDir), cwd, baseDir);
  } catch {
    file = null;
  }

  const logPath = process.env.NOTIF_CHIME_LOG;
  if (logPath) {
    try {
      fs.appendFileSync(logPath, JSON.stringify({ cwd, file }) + '\n');
    } catch {
      /* ignore */
    }
  } else if (file && fs.existsSync(file)) {
    player.play(file);
  }
}

main()
  .catch(() => {})
  .finally(() => process.exit(0));
