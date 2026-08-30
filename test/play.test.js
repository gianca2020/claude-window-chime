'use strict';

// Integration test for the Stop-hook entrypoint bin/notif-play.js.
// We run it as a real subprocess, feed a fake Stop payload on stdin, and use
// its NOTIF_CHIME_LOG "dry-run" seam to observe which file it WOULD play —
// so the test never makes noise. Actual playback is covered in player.test.js.

const { test } = require('node:test');
const assert = require('node:assert');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const config = require('../lib/config.js');

const ENTRY = path.join(__dirname, '..', 'bin', 'notif-play.js');

function runHook({ home, cwd, log }) {
  return spawnSync(process.execPath, [ENTRY], {
    input: JSON.stringify({ cwd, session_id: 'test', hook_event_name: 'Stop' }),
    env: { ...process.env, NOTIF_CHIME_HOME: home, NOTIF_CHIME_LOG: log },
    encoding: 'utf8',
  });
}

function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'chime-'));
}

test('notif-play: plays the sound bound to the payload cwd, exits 0', () => {
  const home = tmpDir();
  const proj = tmpDir();
  const log = path.join(home, 'probe.log');

  const cfg = config.defaultConfig();
  config.setWindow(cfg, proj, 'mario');
  cfg.sounds.mario = 'sounds/mario.mp3';
  config.save(home, cfg);
  fs.mkdirSync(path.join(home, 'sounds'), { recursive: true });
  fs.writeFileSync(path.join(home, 'sounds', 'mario.mp3'), 'FAKE');

  const res = runHook({ home, cwd: proj, log });
  assert.strictEqual(res.status, 0, 'exits 0');

  const logged = JSON.parse(fs.readFileSync(log, 'utf8').trim());
  assert.strictEqual(logged.file, path.join(home, 'sounds', 'mario.mp3'));
});

test('notif-play: no binding and no default logs file:null and exits 0', () => {
  const home = tmpDir();
  const proj = tmpDir();
  const log = path.join(home, 'probe.log');
  config.save(home, config.defaultConfig());

  const res = runHook({ home, cwd: proj, log });
  assert.strictEqual(res.status, 0, 'exits 0');

  const logged = JSON.parse(fs.readFileSync(log, 'utf8').trim());
  assert.strictEqual(logged.file, null);
});

test('notif-play: malformed stdin does not crash (exits 0)', () => {
  const home = tmpDir();
  const log = path.join(home, 'probe.log');
  config.save(home, config.defaultConfig());

  const res = spawnSync(process.execPath, [ENTRY], {
    input: 'this is not json',
    env: { ...process.env, NOTIF_CHIME_HOME: home, NOTIF_CHIME_LOG: log },
    encoding: 'utf8',
  });
  assert.strictEqual(res.status, 0, 'exits 0 even on bad input');
});
