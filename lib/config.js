'use strict';

/**
 * config.js — the single source of truth for claude-window-chime.
 *
 * The config shape:
 *   {
 *     enabled: true,
 *     default: "portal" | null,          // nickname played when a window has no binding
 *     sounds:  { <nickname>: <path> },    // nickname -> file (relative to baseDir, or absolute)
 *     windows: { <cwd>: <nickname> }      // normalized cwd -> nickname (the per-window feature)
 *   }
 *
 * Most functions are pure and operate on a plain config object so they are
 * trivial to unit-test. Only load/save/addSound touch the disk, and they take
 * an explicit baseDir for the same reason.
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

function defaultConfig() {
  return { enabled: true, default: null, sounds: {}, windows: {} };
}

/** Default install location: ~/.claude/notif-sounds (override with NOTIF_CHIME_HOME for tests). */
function defaultBaseDir() {
  return process.env.NOTIF_CHIME_HOME || path.join(os.homedir(), '.claude', 'notif-sounds');
}

function configPath(baseDir) {
  return path.join(baseDir, 'config.json');
}

/**
 * Normalize a working directory into a stable key. Uses the physical path
 * (resolving symlinks) when the directory exists, and falls back to a lexical
 * resolve otherwise, so the SAME key is produced at bind time and play time.
 */
function normalizeCwd(cwd) {
  let p;
  try {
    p = fs.realpathSync(cwd);
  } catch {
    p = path.resolve(cwd);
  }
  if (p.length > 1 && p.endsWith(path.sep)) p = p.slice(0, -1);
  return p;
}

/**
 * Resolve the sound file to play for a given cwd.
 * Returns an absolute path, or null when nothing should play.
 */
function resolveSound(config, cwd, baseDir) {
  if (!config || config.enabled === false) return null;
  const key = normalizeCwd(cwd);
  const windows = config.windows || {};
  let nickname = windows[key];
  if (!nickname) nickname = config.default || null;
  if (!nickname) return null;
  const sounds = config.sounds || {};
  const file = sounds[nickname];
  if (!file) return null;
  return path.isAbsolute(file) ? file : path.join(baseDir, file);
}

function setWindow(config, cwd, nickname) {
  config.windows = config.windows || {};
  config.windows[normalizeCwd(cwd)] = nickname;
  return config;
}

function unsetWindow(config, cwd) {
  if (config.windows) delete config.windows[normalizeCwd(cwd)];
  return config;
}

function setDefault(config, nickname) {
  config.default = nickname;
  return config;
}

function setEnabled(config, enabled) {
  config.enabled = !!enabled;
  return config;
}

/** Rename a sound nickname, keeping window bindings and the default in sync. */
function renameSound(config, oldNick, newNick) {
  config.sounds = config.sounds || {};
  if (!(oldNick in config.sounds)) return config;
  config.sounds[newNick] = config.sounds[oldNick];
  delete config.sounds[oldNick];
  const windows = config.windows || {};
  for (const key of Object.keys(windows)) {
    if (windows[key] === oldNick) windows[key] = newNick;
  }
  if (config.default === oldNick) config.default = newNick;
  return config;
}

/** Remove a sound nickname and clear any bindings/default that referenced it. */
function removeSound(config, nickname) {
  if (config.sounds) delete config.sounds[nickname];
  const windows = config.windows || {};
  for (const key of Object.keys(windows)) {
    if (windows[key] === nickname) delete windows[key];
  }
  if (config.default === nickname) config.default = null;
  return config;
}

/**
 * Import a sound file into <baseDir>/sounds and map it to a nickname.
 * The stored path is relative to baseDir so the config stays portable.
 */
function addSound(baseDir, config, nickname, srcPath) {
  const soundsDir = path.join(baseDir, 'sounds');
  fs.mkdirSync(soundsDir, { recursive: true });
  const ext = path.extname(srcPath) || '.mp3';
  const destName = nickname + ext;
  const dest = path.join(soundsDir, destName);
  fs.copyFileSync(srcPath, dest);
  config.sounds = config.sounds || {};
  config.sounds[nickname] = path.join('sounds', destName);
  return config;
}

function load(baseDir) {
  try {
    const raw = fs.readFileSync(configPath(baseDir), 'utf8');
    return { ...defaultConfig(), ...JSON.parse(raw) };
  } catch {
    return defaultConfig();
  }
}

function save(baseDir, config) {
  fs.mkdirSync(baseDir, { recursive: true });
  fs.writeFileSync(configPath(baseDir), JSON.stringify(config, null, 2) + '\n');
}

module.exports = {
  defaultConfig,
  defaultBaseDir,
  configPath,
  normalizeCwd,
  resolveSound,
  setWindow,
  unsetWindow,
  setDefault,
  setEnabled,
  renameSound,
  removeSound,
  addSound,
  load,
  save,
};
