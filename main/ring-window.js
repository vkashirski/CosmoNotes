'use strict';
// 1.4.55 (the owner's wish): the pop-up of the reminders of their own (not on a note). One small window (src/ring.html) in
// the top-right corner of the monitor with the mouse, on top of every window (pinned notes too: enforcePinned lifts it
// last), its taskbar button flashing. It shows every one that rings, with Snooze / Done; main/reminders.js decides what is
// in it (show) and answers its buttons. Only Snooze and Done end it: closing it by hand while one rings is refused.
// - It never takes the keyboard when it comes up (showInactive): a click into it does (a locked one's PIN box).
// - `revealed`: the PIN was typed in it, so a locked one's message shows; it goes with the window.
// - The page plays the sounds: the ids that just went off are handed over once (take), when it asks (ring:get) or with the
//   list it hears (ring:list).
const { BrowserWindow, screen } = require('electron');
const path = require('path');
const { PRELOAD, WIN_ICON } = require('./constants');
const { hardenContents } = require('./web');
const { S } = require('./state');
const OS = require('./os');

const W = 344; // its width; its height follows what it shows (ring:size)
const GAP = 16;
let win = null;
let data = null; // what it shows now: { items, settings }
let play = []; // ids whose sound the page still has to play
let loaded = false;
const alive = () => !!win && !win.isDestroyed();

function make() {
  const a = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  loaded = false;
  win = new BrowserWindow({
    x: a.x + a.width - W - GAP,
    y: a.y + GAP,
    width: W,
    height: 150,
    frame: false,
    show: false,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: false, // its taskbar button flashes
    alwaysOnTop: true,
    title: 'Reminder',
    icon: WIN_ICON,
    backgroundColor: '#EEF4FF',
    webPreferences: { preload: PRELOAD, contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false },
  });
  win.ring = true; // (main/ipc-notes.js win:touch: it comes up when pressed)
  win.revealed = false;
  win.on('page-title-updated', (e) => e.preventDefault());
  win.on('close', (e) => { if (!S.quitting && data && data.items.length) e.preventDefault(); });
  win.on('session-end', () => { S.quitting = true; }); // Windows is shutting down: it may close
  win.on('closed', () => { win = null; loaded = false; });
  hardenContents(win.webContents);
  win.setAlwaysOnTop(true, 'screen-saver');
  OS.onEverySpace(win, true); // 1.5.1: a Mac: a reminder rings on whichever desktop you're on, over full-screen apps too
  win.once('ready-to-show', () => {
    if (!alive()) return;
    win.showInactive();
    lift();
    if (typeof win.flashFrame === 'function') win.flashFrame(true);
  });
  win.loadFile(path.join(__dirname, '..', 'src', 'ring.html'));
}

// what it shows: { items, settings }, and the ids that just went off (they play their sound). No items: it goes.
function show(next, ids = []) {
  data = next;
  if (!next || !next.items.length) { play = []; close(); return; }
  play = [...new Set([...play, ...ids])];
  if (!alive()) { make(); return; }
  if (loaded) win.webContents.send('ring:list', take());
  if (ids.length) {
    if (!win.isVisible()) win.showInactive();
    lift();
    if (typeof win.flashFrame === 'function') win.flashFrame(true);
  }
}
// the page asks once it is there (ring:get); later lists come with ring:list. The sounds go only once
function take() {
  loaded = true;
  const out = { ...(data || { items: [], settings: {} }), play };
  play = [];
  return out;
}
function close() {
  if (!alive()) return;
  const w = win;
  win = null;
  loaded = false;
  w.destroy();
}
// on top of everything, pinned notes too (enforcePinned calls it after lifting them; and when it is pressed)
function lift() {
  if (!alive() || !win.isVisible()) return;
  win.setAlwaysOnTop(true, 'screen-saver');
  win.moveTop();
}
// its height: what the page needs, up to the monitor's height; it keeps its top-right corner where it is
function fit(h) {
  if (!alive()) return;
  const b = win.getBounds();
  const a = screen.getDisplayMatching(b).workArea;
  const height = Math.max(90, Math.min(Math.round(Number(h) || 0), a.height - 2 * GAP));
  if (height !== b.height) win.setBounds({ x: b.x, y: Math.min(b.y, a.y + a.height - height - GAP), width: W, height });
}
const ringWin = () => (alive() ? win : null);
module.exports = { close, fit, lift, ringWin, show, take };
