'use strict';

/**
 * picker.js — a zero-dependency interactive arrow-key menu for `notif pick`.
 *
 * Split into pure logic (handleKey, renderMenu) that is fully unit-tested, and
 * an imperative runPicker() that wires up the raw-mode TTY. runPicker RESOLVES a
 * promise with the outcome and never calls process.exit itself, so it's testable
 * with fake streams and the caller decides how to exit.
 *
 * Safety notes baked in (see research):
 *  - Raw mode swallows SIGINT, so Ctrl+C is detected manually (key.ctrl+'c').
 *  - Teardown is idempotent and restores the cursor + cooked mode on every path,
 *    so the terminal is never left broken.
 *  - A non-TTY guard makes it fail fast instead of hanging (critical: this must
 *    never block the Stop hook, which pipes JSON on stdin).
 */

const readline = require('node:readline');
const { spawn } = require('node:child_process');

const ESC = '\x1b[';
const POINTER = '❯'; // ❯

/**
 * Pure: given the current index, item count, and a key event, return the next
 * index and the action to take. No side effects.
 */
function handleKey(active, count, key) {
  if (!key) return { active, action: 'none' };
  if (key.ctrl && key.name === 'c') return { active, action: 'cancel', code: 130 };
  switch (key.name) {
    case 'up':
      return { active: (active - 1 + count) % count, action: 'move' };
    case 'down':
      return { active: (active + 1) % count, action: 'move' };
    case 'return':
    case 'enter':
      return { active, action: 'select' };
    case 'escape':
    case 'q':
      return { active, action: 'cancel', code: 0 };
    default:
      return { active, action: 'none' };
  }
}

/**
 * Pure: render the menu frame as a string. When `repaint` is true it prefixes
 * the cursor-up sequence so the previous frame is overwritten in place.
 */
function renderMenu(items, active, { repaint = false } = {}) {
  const up = repaint ? ESC + items.length + 'A' : '';
  const body = items
    .map((it, i) => ESC + '2K' + (i === active ? POINTER : ' ') + ' ' + it.label)
    .join('\r\n');
  return up + '\r' + body + '\r\n';
}

/**
 * Imperative: run the interactive picker. Resolves to
 *   { status: 'selected', selection: item } | { status: 'cancelled', selection: null, code }
 * Options (all for testing): input, output, spawn, platform, setupKeypress,
 * bindSignals, skipTtyGuard, startIndex.
 */
function runPicker(items, opts = {}) {
  const input = opts.input || process.stdin;
  const output = opts.output || process.stdout;
  const spawnFn = opts.spawn || spawn;
  const platform = opts.platform || process.platform;
  const setupKeypress = opts.setupKeypress || readline.emitKeypressEvents;
  const bindSignals = opts.bindSignals !== false;

  return new Promise((resolve, reject) => {
    if (!opts.skipTtyGuard && (!input.isTTY || !output.isTTY)) {
      return reject(
        new Error(
          'notif pick needs an interactive terminal. Run it directly in your shell ' +
            '(not piped or inside a hook). To set a sound non-interactively: notif set <nickname>'
        )
      );
    }

    let active = Math.min(Math.max(opts.startIndex || 0, 0), items.length - 1);
    let painted = false;
    let preview = null;
    let done = false;
    let restored = false;

    const write = (s) => {
      try {
        output.write(s);
      } catch {
        /* ignore */
      }
    };

    function stopPreview() {
      if (preview && !preview.killed) {
        try {
          preview.kill('SIGTERM');
        } catch {
          /* ignore */
        }
      }
      preview = null;
    }

    function playPreview(item) {
      if (!item || !item.file || platform !== 'darwin') return;
      stopPreview();
      try {
        preview = spawnFn('afplay', [item.file], { stdio: 'ignore' });
        if (preview && typeof preview.on === 'function') preview.on('error', () => {});
      } catch {
        preview = null;
      }
    }

    function render() {
      write(renderMenu(items, active, { repaint: painted }));
      painted = true;
    }

    function cleanup() {
      if (restored) return;
      restored = true;
      stopPreview();
      write(ESC + '?25h'); // show cursor
      try {
        if (input.isTTY && input.setRawMode) input.setRawMode(false);
      } catch {
        /* ignore */
      }
      input.removeListener('keypress', onKeypress);
      if (bindSignals) {
        process.removeListener('exit', cleanup);
        process.removeListener('SIGINT', onSigint);
      }
      try {
        if (input.pause) input.pause();
      } catch {
        /* ignore */
      }
    }

    function finish(result) {
      if (done) return;
      done = true;
      cleanup();
      resolve(result);
    }

    function onKeypress(_str, key) {
      const r = handleKey(active, items.length, key);
      active = r.active;
      if (r.action === 'move') {
        render();
        playPreview(items[active]);
      } else if (r.action === 'select') {
        finish({ status: 'selected', selection: items[active] });
      } else if (r.action === 'cancel') {
        finish({ status: 'cancelled', selection: null, code: r.code });
      }
    }

    function onSigint() {
      finish({ status: 'cancelled', selection: null, code: 130 });
    }

    setupKeypress(input);
    try {
      if (input.isTTY && input.setRawMode) input.setRawMode(true);
    } catch {
      /* ignore */
    }
    if (input.resume) input.resume();
    input.on('keypress', onKeypress);
    if (bindSignals) {
      process.on('exit', cleanup);
      process.on('SIGINT', onSigint);
    }

    write(ESC + '?25l'); // hide cursor during interaction
    render();
    playPreview(items[active]);
  });
}

module.exports = { handleKey, renderMenu, runPicker };
