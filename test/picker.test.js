'use strict';

const { test } = require('node:test');
const assert = require('node:assert');
const { EventEmitter } = require('node:events');

const picker = require('../lib/picker.js');

// --- pure: handleKey navigation --------------------------------------------

test('handleKey: down moves the highlight forward', () => {
  const r = picker.handleKey(0, 3, { name: 'down' });
  assert.strictEqual(r.active, 1);
  assert.strictEqual(r.action, 'move');
});

test('handleKey: down wraps from the last item to the first', () => {
  assert.strictEqual(picker.handleKey(2, 3, { name: 'down' }).active, 0);
});

test('handleKey: up wraps from the first item to the last', () => {
  assert.strictEqual(picker.handleKey(0, 3, { name: 'up' }).active, 2);
});

test('handleKey: Enter (return) selects the active item', () => {
  const r = picker.handleKey(1, 3, { name: 'return' });
  assert.strictEqual(r.action, 'select');
  assert.strictEqual(r.active, 1);
});

test('handleKey: q and Escape cancel', () => {
  assert.strictEqual(picker.handleKey(1, 3, { name: 'q' }).action, 'cancel');
  assert.strictEqual(picker.handleKey(1, 3, { name: 'escape' }).action, 'cancel');
});

test('handleKey: Ctrl+C cancels with code 130', () => {
  const r = picker.handleKey(1, 3, { name: 'c', ctrl: true });
  assert.strictEqual(r.action, 'cancel');
  assert.strictEqual(r.code, 130);
});

test('handleKey: an unrelated key is a no-op', () => {
  assert.strictEqual(picker.handleKey(1, 3, { name: 'x' }).action, 'none');
});

// --- pure: renderMenu -------------------------------------------------------

test('renderMenu: marks the active row with the pointer and shows all labels', () => {
  const items = [{ label: 'blip' }, { label: 'chime' }, { label: 'chirp' }];
  const frame = picker.renderMenu(items, 1, { repaint: false });
  for (const it of items) assert.ok(frame.includes(it.label), `${it.label} present`);
  assert.ok(frame.includes('❯ chime'), 'active row (chime) has the ❯ pointer');
  assert.ok(!frame.includes('❯ blip'), 'inactive row has no pointer');
});

// --- integration: runPicker with fake streams (no real TTY) -----------------

function fakeInput() {
  const e = new EventEmitter();
  e.isTTY = true;
  e.setRawMode = () => {};
  e.resume = () => {};
  e.pause = () => {};
  return e;
}
function fakeOutput() {
  return { isTTY: true, data: '', write(s) { this.data += s; return true; } };
}
function fakeSpawn() {
  const children = [];
  const fn = (cmd, args) => {
    const child = { cmd, args, killed: false, kill() { this.killed = true; }, on() {} };
    children.push(child);
    return child;
  };
  fn.children = children;
  return fn;
}
const baseOpts = (extra) => ({ bindSignals: false, setupKeypress: () => {}, skipTtyGuard: true, platform: 'darwin', ...extra });
const ITEMS = [
  { label: 'blip', file: '/s/blip.wav' },
  { label: 'chime', file: '/s/chime.wav' },
  { label: 'chirp', file: '/s/chirp.wav' },
];

test('runPicker: arrowing down twice then Enter resolves the third item', async () => {
  const input = fakeInput();
  const spawn = fakeSpawn();
  const p = picker.runPicker(ITEMS, baseOpts({ input, output: fakeOutput(), spawn }));
  input.emit('keypress', '', { name: 'down' });
  input.emit('keypress', '', { name: 'down' });
  input.emit('keypress', '\r', { name: 'return' });
  const res = await p;
  assert.strictEqual(res.status, 'selected');
  assert.strictEqual(res.selection.label, 'chirp');
});

test('runPicker: previews as you move and kills the previous sound (no overlap)', async () => {
  const input = fakeInput();
  const spawn = fakeSpawn();
  const p = picker.runPicker(ITEMS, baseOpts({ input, output: fakeOutput(), spawn }));
  input.emit('keypress', '', { name: 'down' }); // -> chime
  input.emit('keypress', '\r', { name: 'return' });
  await p;
  // initial preview (blip) + one move (chime) = 2 spawns; the first must be killed
  assert.ok(spawn.children.length >= 2, 'previewed at least twice');
  assert.strictEqual(spawn.children[0].killed, true, 'previous preview killed before the next');
});

test('runPicker: q cancels with no selection', async () => {
  const input = fakeInput();
  const p = picker.runPicker(ITEMS, baseOpts({ input, output: fakeOutput(), spawn: fakeSpawn() }));
  input.emit('keypress', 'q', { name: 'q' });
  const res = await p;
  assert.strictEqual(res.status, 'cancelled');
  assert.strictEqual(res.selection, null);
});

test('runPicker: Ctrl+C cancels with code 130', async () => {
  const input = fakeInput();
  const p = picker.runPicker(ITEMS, baseOpts({ input, output: fakeOutput(), spawn: fakeSpawn() }));
  input.emit('keypress', '\x03', { name: 'c', ctrl: true });
  const res = await p;
  assert.strictEqual(res.status, 'cancelled');
  assert.strictEqual(res.code, 130);
});

test('runPicker: rejects when stdin is not a TTY (never hangs a hook)', async () => {
  const input = fakeInput();
  input.isTTY = false;
  await assert.rejects(
    picker.runPicker(ITEMS, { bindSignals: false, setupKeypress: () => {}, input, output: fakeOutput() }),
    /interactive terminal/i
  );
});
