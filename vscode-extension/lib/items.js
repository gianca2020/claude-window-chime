'use strict';

/**
 * items.js — pure logic for turning the config's sounds map into VS Code
 * QuickPick items. Kept free of the `vscode` module so it can be unit-tested
 * with plain `node --test`.
 */

const path = require('node:path');

/**
 * @param {Object<string,string>} sounds  nickname -> file (relative to base, or absolute)
 * @param {{base?:string, defaultNick?:string, currentNick?:string}} opts
 * @returns {Array<{label:string, description:string, file:string, nick:string}>}
 */
function buildItems(sounds, opts = {}) {
  const base = opts.base || '';
  return Object.keys(sounds || {}).map((nick) => {
    const rel = sounds[nick];
    const file = path.isAbsolute(rel) ? rel : path.join(base, rel);
    const marks = [];
    if (nick === opts.currentNick) marks.push('● current');
    if (nick === opts.defaultNick) marks.push('default');
    return { label: nick, description: marks.join('  ·  '), file, nick };
  });
}

module.exports = { buildItems };
