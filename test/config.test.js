'use strict';

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const config = require('../lib/config.js');

// --- resolveSound (pure) ---------------------------------------------------

test('resolveSound: a window binding wins over the default', () => {
  const cfg = {
    enabled: true,
    default: 'portal',
    sounds: { portal: 'sounds/portal.mp3', mario: 'sounds/mario.mp3' },
    windows: { '/dev/frontend': 'mario' },
  };
  assert.strictEqual(
    config.resolveSound(cfg, '/dev/frontend', '/base'),
    path.join('/base', 'sounds/mario.mp3')
  );
});

test('resolveSound: falls back to the default when a cwd has no binding', () => {
  const cfg = {
    enabled: true,
    default: 'portal',
    sounds: { portal: 'sounds/portal.mp3' },
    windows: {},
  };
  assert.strictEqual(
    config.resolveSound(cfg, '/dev/unknown', '/base'),
    path.join('/base', 'sounds/portal.mp3')
  );
});

test('resolveSound: returns null when disabled', () => {
  const cfg = {
    enabled: false,
    default: 'portal',
    sounds: { portal: 'sounds/portal.mp3' },
    windows: { '/dev/frontend': 'portal' },
  };
  assert.strictEqual(config.resolveSound(cfg, '/dev/frontend', '/base'), null);
});

test('resolveSound: returns null when there is no binding and no default', () => {
  const cfg = { enabled: true, default: null, sounds: {}, windows: {} };
  assert.strictEqual(config.resolveSound(cfg, '/dev/x', '/base'), null);
});

test('resolveSound: returns null when the bound nickname has no sound file', () => {
  const cfg = { enabled: true, default: null, sounds: {}, windows: { '/dev/x': 'ghost' } };
  assert.strictEqual(config.resolveSound(cfg, '/dev/x', '/base'), null);
});

test('resolveSound: normalizes cwd so a trailing slash still matches', () => {
  const cfg = {
    enabled: true,
    default: null,
    sounds: { mario: 'sounds/mario.mp3' },
    windows: {},
  };
  config.setWindow(cfg, '/dev/proj', 'mario');
  assert.strictEqual(
    config.resolveSound(cfg, '/dev/proj/', '/base'),
    path.join('/base', 'sounds/mario.mp3')
  );
});

test('resolveSound: supports an absolute path stored in the sounds map', () => {
  const cfg = {
    enabled: true,
    default: 'x',
    sounds: { x: '/abs/somewhere/ding.wav' },
    windows: {},
  };
  assert.strictEqual(config.resolveSound(cfg, '/dev/x', '/base'), '/abs/somewhere/ding.wav');
});

// --- nickname operations ---------------------------------------------------

test('renameSound: updates the sounds map, window bindings, and the default', () => {
  const cfg = {
    enabled: true,
    default: 'old',
    sounds: { old: 'sounds/old.mp3', keep: 'sounds/keep.mp3' },
    windows: { '/dev/a': 'old', '/dev/b': 'keep' },
  };
  config.renameSound(cfg, 'old', 'new');
  assert.strictEqual(cfg.sounds.new, 'sounds/old.mp3');
  assert.ok(!('old' in cfg.sounds), 'old nickname removed from sounds');
  assert.strictEqual(cfg.windows['/dev/a'], 'new', 'window binding follows rename');
  assert.strictEqual(cfg.windows['/dev/b'], 'keep', 'unrelated binding untouched');
  assert.strictEqual(cfg.default, 'new', 'default follows rename');
});

test('unsetWindow: removes a binding so the cwd falls back to default', () => {
  const cfg = {
    enabled: true,
    default: 'portal',
    sounds: { portal: 'sounds/portal.mp3', mario: 'sounds/mario.mp3' },
    windows: { '/dev/frontend': 'mario' },
  };
  config.unsetWindow(cfg, '/dev/frontend');
  assert.strictEqual(
    config.resolveSound(cfg, '/dev/frontend', '/base'),
    path.join('/base', 'sounds/portal.mp3')
  );
});

test('setDefault and setEnabled mutate the expected fields', () => {
  const cfg = config.defaultConfig();
  config.setDefault(cfg, 'mario');
  config.setEnabled(cfg, false);
  assert.strictEqual(cfg.default, 'mario');
  assert.strictEqual(cfg.enabled, false);
});

// --- disk: load / save / addSound (impure, temp dir) -----------------------

test('load returns a default config when no file exists', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'chime-'));
  const cfg = config.load(base);
  assert.deepStrictEqual(cfg, config.defaultConfig());
});

test('save then load round-trips the config', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'chime-'));
  const cfg = config.defaultConfig();
  config.setWindow(cfg, '/dev/x', 'mario');
  config.save(base, cfg);
  const reloaded = config.load(base);
  assert.deepStrictEqual(reloaded.windows, cfg.windows);
});

test('addSound copies the file into <base>/sounds and maps the nickname', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'chime-'));
  const src = path.join(base, 'source-file.mp3');
  fs.writeFileSync(src, 'FAKE-AUDIO');
  const cfg = config.defaultConfig();
  config.addSound(base, cfg, 'mario', src);
  assert.strictEqual(cfg.sounds.mario, path.join('sounds', 'mario.mp3'));
  const copied = path.join(base, 'sounds', 'mario.mp3');
  assert.ok(fs.existsSync(copied), 'file copied into sounds/');
  assert.strictEqual(fs.readFileSync(copied, 'utf8'), 'FAKE-AUDIO');
});
