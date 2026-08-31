'use strict';

/**
 * Claude Window Chime — VS Code extension.
 *
 * Command "Claude Chime: Pick Sound for This Window" (⌘K ⌘N) opens a native
 * QuickPick listing ALL your sounds (no cap), with live audio preview as you
 * arrow through, and binds the chosen sound to the current workspace on Enter.
 *
 * It reuses the SAME config library the CLI/Stop-hook use
 * (~/.claude/notif-sounds/lib/config.js), so the per-window key it writes is
 * guaranteed to match what the hook reads back.
 */

const vscode = require('vscode');
const path = require('path');
const os = require('os');
const cp = require('child_process');
const { buildItems } = require('./lib/items.js');

function baseDir() {
  return process.env.NOTIF_CHIME_HOME || path.join(os.homedir(), '.claude', 'notif-sounds');
}

// Load the installed config lib fresh each time (picks up external edits).
function loadConfigLib() {
  const libPath = path.join(baseDir(), 'lib', 'config.js');
  const resolved = require.resolve(libPath);
  delete require.cache[resolved];
  return require(resolved);
}

let preview = null;
function stopPreview() {
  if (preview && !preview.killed) {
    try { preview.kill('SIGTERM'); } catch (e) { /* ignore */ }
  }
  preview = null;
}
function playPreview(file) {
  if (process.platform !== 'darwin' || !file) return;
  stopPreview();
  try {
    preview = cp.spawn('afplay', [file], { stdio: 'ignore' });
    preview.on('error', () => {});
  } catch (e) {
    preview = null;
  }
}

function currentWorkspaceDir() {
  const folders = vscode.workspace.workspaceFolders;
  if (folders && folders.length) return folders[0].uri.fsPath;
  const active = vscode.window.activeTextEditor;
  if (active) return path.dirname(active.document.uri.fsPath);
  return process.cwd();
}

async function pickSound() {
  let config;
  try {
    config = loadConfigLib();
  } catch (e) {
    vscode.window.showErrorMessage(
      'Claude Window Chime: the CLI tool is not installed. Run ./install.sh from the repo first.'
    );
    return;
  }

  const base = baseDir();
  const cfg = config.load(base);
  if (!cfg.sounds || Object.keys(cfg.sounds).length === 0) {
    vscode.window.showWarningMessage('No sounds yet. Add one from a terminal:  notif add <name> <file>');
    return;
  }

  const cwd = currentWorkspaceDir();
  const here = config.normalizeCwd(cwd);
  const currentNick = (cfg.windows && cfg.windows[here]) || null;
  const items = buildItems(cfg.sounds, { base, defaultNick: cfg.default, currentNick });

  const qp = vscode.window.createQuickPick();
  qp.title = `Claude chime — sound for: ${path.basename(cwd)}`;
  qp.placeholder = 'Type to filter · ↑/↓ to preview · Enter to select · Esc to cancel';
  qp.matchOnDescription = true;
  qp.items = items;
  const cur = items.find((i) => i.nick === currentNick);
  if (cur) qp.activeItems = [cur];

  qp.onDidChangeActive((active) => {
    const it = active && active[0];
    if (it) playPreview(it.file);
  });

  qp.onDidAccept(() => {
    const sel = qp.selectedItems[0] || qp.activeItems[0];
    if (sel) {
      try {
        config.setWindow(cfg, cwd, sel.nick);
        config.save(base, cfg);
        vscode.window.setStatusBarMessage(
          `$(bell) Claude chime: ${path.basename(cwd)} → ${sel.nick}`,
          4000
        );
      } catch (e) {
        vscode.window.showErrorMessage('Claude Window Chime: could not save — ' + e.message);
      }
    }
    qp.hide();
  });

  qp.onDidHide(() => {
    stopPreview();
    qp.dispose();
  });

  qp.show();
}

function activate(context) {
  context.subscriptions.push(
    vscode.commands.registerCommand('claudeWindowChime.pickSound', pickSound)
  );
}

function deactivate() {
  stopPreview();
}

module.exports = { activate, deactivate };
