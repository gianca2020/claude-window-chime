#!/usr/bin/env node
'use strict';

/**
 * notif-cli.js — the management CLI behind the /notif command (and usable
 * directly from a terminal). It reads/writes the config that notif-play.js
 * consumes. The current working directory IS the window key, so running this
 * inside a project binds THAT window.
 *
 * Commands:
 *   notif <nickname>            bind THIS window to a sound (alias for `set`)
 *   notif set <nickname>        same as above
 *   notif list                  show the dashboard (sounds, bindings, this window)
 *   notif add <nick> <file>     import a sound file and name it
 *   notif rename <old> <new>    rename a sound (bindings + default follow)
 *   notif unset                 unbind THIS window (falls back to default)
 *   notif default <nickname>    set the fallback sound
 *   notif on | off              enable / disable all chimes
 *   notif play [nickname]       preview a sound (defaults to this window's)
 *   notif help                  usage
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const config = require('../lib/config.js');
const player = require('../lib/player.js');
const picker = require('../lib/picker.js');

const AUDIO_EXTS = new Set(['.mp3', '.wav', '.aiff', '.aif', '.m4a', '.caf', '.aac', '.flac']);
const KNOWN = new Set([
  'set', 'list', 'ls', 'add', 'rename', 'mv', 'unset', 'default',
  'on', 'off', 'play', 'pick', 'help', '--help', '-h',
]);

function expandHome(p) {
  if (p === '~') return os.homedir();
  if (p.startsWith('~/')) return path.join(os.homedir(), p.slice(2));
  return p;
}

function printHelp() {
  console.log(`claude-window-chime — per-window notification sounds

  notif <nickname>          bind THIS window to a sound
  notif pick                interactive picker (arrow keys; terminal only)
  notif list                show sounds, window bindings, and this window
  notif add <nick> <file>   import a sound file and name it
  notif rename <old> <new>  rename a sound
  notif unset               unbind this window (use the default)
  notif default <nickname>  set the fallback sound
  notif on | off            enable / disable all chimes
  notif play [nickname]     preview a sound
  notif help                this help`);
}

function printList(cfg) {
  const here = config.normalizeCwd(process.cwd());
  const state = cfg.enabled === false ? 'DISABLED' : 'enabled';
  console.log(`claude-window-chime  [${state}]\n`);

  console.log('Sounds:');
  const nicks = Object.keys(cfg.sounds || {});
  if (!nicks.length) {
    console.log('  (none — add one:  notif add <name> <file>)');
  } else {
    for (const n of nicks) {
      const mark = n === cfg.default ? '*' : ' ';
      console.log(`  ${mark} ${n.padEnd(14)} ${cfg.sounds[n]}`);
    }
    console.log('  (* = default)');
  }

  console.log('\nWindow bindings:');
  const keys = Object.keys(cfg.windows || {});
  if (!keys.length) {
    console.log('  (none yet)');
  } else {
    for (const k of keys) {
      const mark = k === here ? '>' : ' ';
      console.log(`  ${mark} ${k}  ->  ${cfg.windows[k]}`);
    }
  }

  const current = (cfg.windows && cfg.windows[here]) || cfg.default || '(none)';
  console.log(`\nThis window: ${process.cwd()}`);
  console.log(`  will play:  ${current}`);
}

function main() {
  const base = config.defaultBaseDir();
  const cfg = config.load(base);

  let [action, ...params] = process.argv.slice(2);
  if (action && !KNOWN.has(action)) {
    params = [action, ...params]; // bare nickname => set <nickname>
    action = 'set';
  }

  switch (action) {
    case undefined:
    case 'help':
    case '--help':
    case '-h':
      printHelp();
      return 0;

    case 'list':
    case 'ls':
      printList(cfg);
      return 0;

    case 'set': {
      const nick = params[0];
      if (!nick) {
        console.error('Usage: notif set <nickname>');
        return 1;
      }
      if (!cfg.sounds[nick]) {
        const known = Object.keys(cfg.sounds).join(', ') || '(none)';
        console.error(`Unknown sound "${nick}". Import it first:  notif add ${nick} <file>\nKnown sounds: ${known}`);
        return 1;
      }
      config.setWindow(cfg, process.cwd(), nick);
      config.save(base, cfg);
      console.log(`✓ This window (${path.basename(process.cwd())}) → ${nick}`);
      return 0;
    }

    case 'add': {
      const [nick, srcRaw] = params;
      if (!nick || !srcRaw) {
        console.error('Usage: notif add <nickname> <path-to-sound>');
        return 1;
      }
      const src = path.resolve(expandHome(srcRaw));
      if (!fs.existsSync(src)) {
        console.error(`File not found: ${src}`);
        return 1;
      }
      const ext = path.extname(src).toLowerCase();
      if (!AUDIO_EXTS.has(ext)) {
        console.error(`⚠ "${ext || 'no extension'}" is not a typical audio format (mp3/wav/aiff/m4a). Importing anyway; afplay may not play it.`);
      }
      config.addSound(base, cfg, nick, src);
      config.save(base, cfg);
      console.log(`✓ Added sound "${nick}" (${path.basename(src)})`);
      return 0;
    }

    case 'rename':
    case 'mv': {
      const [oldN, newN] = params;
      if (!oldN || !newN) {
        console.error('Usage: notif rename <old> <new>');
        return 1;
      }
      if (!cfg.sounds[oldN]) {
        console.error(`Unknown sound "${oldN}".`);
        return 1;
      }
      config.renameSound(cfg, oldN, newN);
      config.save(base, cfg);
      console.log(`✓ Renamed "${oldN}" → "${newN}"`);
      return 0;
    }

    case 'unset': {
      config.unsetWindow(cfg, process.cwd());
      config.save(base, cfg);
      console.log(`✓ This window (${path.basename(process.cwd())}) unbound → uses default`);
      return 0;
    }

    case 'default': {
      const nick = params[0];
      if (!nick) {
        console.error('Usage: notif default <nickname>');
        return 1;
      }
      if (!cfg.sounds[nick]) {
        console.error(`Unknown sound "${nick}".`);
        return 1;
      }
      config.setDefault(cfg, nick);
      config.save(base, cfg);
      console.log(`✓ Default sound → ${nick}`);
      return 0;
    }

    case 'on':
    case 'off': {
      config.setEnabled(cfg, action === 'on');
      config.save(base, cfg);
      console.log(`✓ Chimes ${action === 'on' ? 'ENABLED' : 'DISABLED'}`);
      return 0;
    }

    case 'pick': {
      const entries = Object.entries(cfg.sounds || {});
      if (!entries.length) {
        console.error('No sounds yet. Import one first:  notif add <name> <file>');
        return 1;
      }
      const here = config.normalizeCwd(process.cwd());
      const currentNick = (cfg.windows && cfg.windows[here]) || cfg.default;
      const items = entries.map(([label, rel]) => ({
        label,
        file: path.isAbsolute(rel) ? rel : path.join(base, rel),
      }));
      const startIndex = Math.max(0, items.findIndex((it) => it.label === currentNick));
      console.log(`Pick a sound for this window (${path.basename(process.cwd())})  ↑/↓ move · Enter select · q quit`);
      picker
        .runPicker(items, { startIndex })
        .then((res) => {
          if (res.status === 'selected' && res.selection) {
            config.setWindow(cfg, process.cwd(), res.selection.label);
            config.save(base, cfg);
            console.log(`✓ This window (${path.basename(process.cwd())}) → ${res.selection.label}`);
            process.exit(0);
          }
          console.log('Cancelled — no change.');
          process.exit(res.code || 0);
        })
        .catch((err) => {
          console.error(err.message);
          process.exit(1);
        });
      return undefined; // async: this branch exits on its own
    }

    case 'play': {
      const here = config.normalizeCwd(process.cwd());
      const nick = params[0] || (cfg.windows && cfg.windows[here]) || cfg.default;
      if (!nick || !cfg.sounds[nick]) {
        console.error(`Nothing to play (unknown or unset: ${nick || 'none'}).`);
        return 1;
      }
      const rel = cfg.sounds[nick];
      const file = path.isAbsolute(rel) ? rel : path.join(base, rel);
      if (!fs.existsSync(file)) {
        console.error(`Missing file for "${nick}": ${file}`);
        return 1;
      }
      player.play(file);
      console.log(`▶ Playing "${nick}"`);
      return 0;
    }

    default:
      printHelp();
      return 1;
  }
}

const code = main();
if (code !== undefined) process.exit(code);
