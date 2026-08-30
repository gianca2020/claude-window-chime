'use strict';

const { test } = require('node:test');
const assert = require('node:assert');

const player = require('../lib/player.js');

test('playCommand: darwin uses afplay with the file as its only arg', () => {
  const [cmd, args] = player.playCommand('/x/ding.mp3', 'darwin');
  assert.strictEqual(cmd, 'afplay');
  assert.deepStrictEqual(args, ['/x/ding.mp3']);
});

test('playCommand: win32 uses powershell and passes the file path', () => {
  const [cmd, args] = player.playCommand('C:/x/ding.wav', 'win32');
  assert.strictEqual(cmd, 'powershell');
  assert.ok(args.join(' ').includes('C:/x/ding.wav'), 'file path present in args');
});

test('playCommand: unknown platform falls back to afplay', () => {
  const [cmd] = player.playCommand('/x/ding.mp3', 'sunos');
  assert.strictEqual(cmd, 'afplay');
});

test('play: spawns the resolved command (via injected spawn) and returns true', () => {
  let seen = null;
  const fakeSpawn = (cmd, args) => {
    seen = { cmd, args };
    return { on() {}, unref() {} };
  };
  const ok = player.play('/x/ding.mp3', { platform: 'darwin', spawn: fakeSpawn });
  assert.strictEqual(ok, true);
  assert.strictEqual(seen.cmd, 'afplay');
  assert.deepStrictEqual(seen.args, ['/x/ding.mp3']);
});

test('play: never throws and returns false when spawning fails', () => {
  const throwingSpawn = () => {
    throw new Error('boom');
  };
  let result;
  assert.doesNotThrow(() => {
    result = player.play('/x/ding.mp3', { platform: 'darwin', spawn: throwingSpawn });
  });
  assert.strictEqual(result, false);
});
