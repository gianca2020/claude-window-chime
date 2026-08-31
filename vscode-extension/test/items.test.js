'use strict';

const { test } = require('node:test');
const assert = require('node:assert');
const path = require('node:path');

const { buildItems } = require('../lib/items.js');

const SOUNDS = {
  blip: 'sounds/blip.wav',
  chime: 'sounds/chime.wav',
  gta: 'sounds/gta.mp3',
  custom: '/abs/elsewhere/ding.wav',
};

test('buildItems: returns an item for EVERY sound (no cap)', () => {
  const items = buildItems(SOUNDS, { base: '/base' });
  assert.strictEqual(items.length, Object.keys(SOUNDS).length);
  assert.deepStrictEqual(items.map((i) => i.nick), ['blip', 'chime', 'gta', 'custom']);
});

test('buildItems: marks the current window sound', () => {
  const items = buildItems(SOUNDS, { base: '/base', currentNick: 'gta' });
  const gta = items.find((i) => i.nick === 'gta');
  assert.match(gta.description, /current/i);
  const blip = items.find((i) => i.nick === 'blip');
  assert.ok(!/current/i.test(blip.description || ''));
});

test('buildItems: marks the default sound', () => {
  const items = buildItems(SOUNDS, { base: '/base', defaultNick: 'chime' });
  const chime = items.find((i) => i.nick === 'chime');
  assert.match(chime.description, /default/i);
});

test('buildItems: a sound that is both current and default shows both markers', () => {
  const items = buildItems(SOUNDS, { base: '/base', currentNick: 'chime', defaultNick: 'chime' });
  const chime = items.find((i) => i.nick === 'chime');
  assert.match(chime.description, /current/i);
  assert.match(chime.description, /default/i);
});

test('buildItems: resolves relative paths against base, keeps absolute paths', () => {
  const items = buildItems(SOUNDS, { base: '/base' });
  assert.strictEqual(items.find((i) => i.nick === 'blip').file, path.join('/base', 'sounds/blip.wav'));
  assert.strictEqual(items.find((i) => i.nick === 'custom').file, '/abs/elsewhere/ding.wav');
});

test('buildItems: label is the nickname', () => {
  const items = buildItems(SOUNDS, { base: '/base' });
  assert.strictEqual(items[0].label, 'blip');
});
