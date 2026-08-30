'use strict';

// Integration tests for bin/notif-cli.js — run as a subprocess with a temp HOME
// and a temp project cwd, so the per-window binding uses the child's real cwd.

const { test } = require('node:test');
const assert = require('node:assert');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const config = require('../lib/config.js');
const CLI = path.join(__dirname, '..', 'bin', 'notif-cli.js');

function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'chime-'));
}
function run(args, { home, cwd }) {
  return spawnSync(process.execPath, [CLI, ...args], {
    env: { ...process.env, NOTIF_CHIME_HOME: home },
    cwd,
    encoding: 'utf8',
  });
}
function makeSound(dir) {
  const p = path.join(dir, 'src.mp3');
  fs.writeFileSync(p, 'FAKE');
  return p;
}

test('add then list shows the imported nickname', () => {
  const home = tmpDir();
  const proj = tmpDir();
  const src = makeSound(proj);

  const added = run(['add', 'mario', src], { home, cwd: proj });
  assert.strictEqual(added.status, 0, added.stderr);

  const listed = run(['list'], { home, cwd: proj });
  assert.strictEqual(listed.status, 0);
  assert.match(listed.stdout, /mario/);
});

test('a bare nickname binds the current window', () => {
  const home = tmpDir();
  const proj = tmpDir();
  const src = makeSound(proj);
  run(['add', 'mario', src], { home, cwd: proj });

  const bound = run(['mario'], { home, cwd: proj });
  assert.strictEqual(bound.status, 0, bound.stderr);

  const cfg = config.load(home);
  assert.strictEqual(Object.keys(cfg.windows).length, 1);
  assert.ok(Object.values(cfg.windows).includes('mario'));
});

test('binding an unknown nickname fails with a helpful message', () => {
  const home = tmpDir();
  const proj = tmpDir();
  config.save(home, config.defaultConfig());

  const res = run(['ghost'], { home, cwd: proj });
  assert.notStrictEqual(res.status, 0);
  assert.match(res.stderr, /Unknown sound/i);
});

test('unset removes the current window binding', () => {
  const home = tmpDir();
  const proj = tmpDir();
  const src = makeSound(proj);
  run(['add', 'mario', src], { home, cwd: proj });
  run(['mario'], { home, cwd: proj });

  const res = run(['unset'], { home, cwd: proj });
  assert.strictEqual(res.status, 0, res.stderr);
  assert.strictEqual(Object.keys(config.load(home).windows).length, 0);
});

test('default and off are reflected in the saved config', () => {
  const home = tmpDir();
  const proj = tmpDir();
  const src = makeSound(proj);
  run(['add', 'mario', src], { home, cwd: proj });

  assert.strictEqual(run(['default', 'mario'], { home, cwd: proj }).status, 0);
  assert.strictEqual(run(['off'], { home, cwd: proj }).status, 0);

  const cfg = config.load(home);
  assert.strictEqual(cfg.default, 'mario');
  assert.strictEqual(cfg.enabled, false);
});
