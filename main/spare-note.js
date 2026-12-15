'use strict';
// A note's window, and one kept ready (1.5.20, the owner's report: a new note from the taskbar took too long when
// CosmoNotes hadn't been used for a while). Making a window starts a new process and loads the note's page into it, the
// slow part of a new note, most of all once Windows has moved an idle app out of memory. So one is made ahead of time,
// hidden, with its page loaded: the next note that opens (new or not) takes it, and another is made once it is quiet again.
// - The spare is no note's: it isn't in `wins`, has no noteId, and nothing is sent to it. Its page asks for its note as
//   every page does (note:get) and waits for the answer until the spare is taken (claimed), so what it gets is always the
//   note, lock and settings of that moment. Nothing of a note is ever in a spare.
// - It is shown once its page has drawn the note (note:drawn), not at ready-to-show, which came while it was empty.
// - With none ready (several notes one after the other, just started) a note gets a new window, as before.
const { BrowserWindow } = require('electron');
const path = require('path');
const { APP_NAME, BIG, DEFAULT_H, DEFAULT_W, MIN_H, MIN_W, PAPER, PRELOAD, ROLLED_H, WIN_ICON } = require('./constants');
const { isLocked } = require('./locks');
const { hardenContents } = require('./web');
const { watchInkBar } = require('./ink-window');
const { S } = require('./state');

const QUIET_MS = 2500; // no note opened for this long: make the next spare

let wanted = false; // keepSpare was called (the app has started)
let allowed = true; // (tests: setAllowed)
let spare = null;
let timer = null;
const claims = new WeakMap(); // a window made as a spare -> { taken: a promise, take: settles it }

// b: where it goes ({ x, y, width, height }); none for a spare
function makeWindow({ b = {}, rolled = false, title = APP_NAME, paper = PAPER.yellow } = {}) {
  const win = new BrowserWindow({
    x: b.x,
    y: b.y,
    width: b.width || DEFAULT_W,
    height: rolled ? ROLLED_H : b.height || DEFAULT_H,
    minWidth: MIN_W,
    minHeight: rolled ? ROLLED_H : MIN_H,
    frame: false,
    show: false,
    title,
    icon: WIN_ICON,
    backgroundColor: paper,
    minimizable: false, // only the note's own minimise button minimises it (see 'note:minimize')
    maximizable: true, // 1.1.13: maximise button, and double-clicking the top bar
    fullscreenable: false,
    skipTaskbar: false,
    webPreferences: {
      preload: PRELOAD,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
    },
  });
  // the window title is the note's title (setWinTitle); the page's own <title> must not replace it
  win.on('page-title-updated', (e) => e.preventDefault());
  if (rolled) win.setMaximumSize(BIG, ROLLED_H);
  // 1.4.11: right-click → Add ▸, only while the note's words show (not on a hidden locked note's lock screen)
  hardenContents(win.webContents, { inkBarFor: win, addItems: () => { const m = S.store.get(win.noteId); return m && !(isLocked(m) && !win.revealed) ? win.addItems : null; } });
  watchInkBar(win);
  win.loadFile(path.join(__dirname, '..', 'src', 'note.html'));
  return win;
}

function drop(win) { if (spare === win) spare = null; }
function makeSpare() {
  if (!wanted || !allowed || S.quitting || spare) return;
  const win = makeWindow();
  const c = {};
  c.taken = new Promise((res) => { c.take = res; });
  claims.set(win, c);
  win.on('closed', () => drop(win));
  // its page died while it waited: thrown away (the next note that opens has another made)
  win.webContents.on('render-process-gone', () => { if (spare === win) { drop(win); win.destroy(); } });
  spare = win;
}
function makeSoon() {
  if (!wanted || !allowed) return;
  clearTimeout(timer);
  timer = setTimeout(makeSpare, QUIET_MS);
}
// the app has started: from now on one is kept ready
function keepSpare() { wanted = true; makeSoon(); }

// the spare, as this note's window (null: none ready). Its place and size are set here; the rest as for a new one
// (openNoteWindow)
function takeSpare({ b, rolled = false }) {
  const win = spare;
  makeSoon();
  if (!win || win.isDestroyed()) return null;
  spare = null;
  if (rolled) { win.setMinimumSize(MIN_W, ROLLED_H); win.setMaximumSize(BIG, ROLLED_H); }
  const at = { x: b.x, y: b.y, width: b.width, height: rolled ? ROLLED_H : b.height };
  win.setBounds(at);
  // on a monitor with another scale Windows sizes it by the old monitor's the first time
  const r = win.getBounds();
  if (r.width !== at.width || r.height !== at.height) win.setBounds(at);
  claims.get(win).take();
  return win;
}
// note:get waits for this: a promise while the window is a spare no note has taken (null: it never was one)
const claimed = (win) => { const c = win && claims.get(win); return c ? c.taken : null; };

// tests only: no spare (most count the note windows)
function setAllowed(on) { allowed = !!on; }

module.exports = { claimed, keepSpare, makeWindow, setAllowed, takeSpare };
