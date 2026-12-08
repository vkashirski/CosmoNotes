'use strict';
const { ipcMain } = require('electron');
const { barKind, cleanInkSize, dropsIn, fromNote, nearNote, snapInk } = require('./ink-geometry');
const { placeInk, showInk } = require('./ink-window');
const { senderNote } = require('./ipc-common');

// 1.4.65: while one is dragged, the note shows whether letting go puts it back inside (a soft outline in the note, the
// dragged one see-through: src/note/ink-out.js). Sent only when that changes; off again once it's dropped or hidden.
function tellOver(win, k, on) {
  if (!!win[`${k}Over`] === on) return;
  win[`${k}Over`] = on;
  if (!win.isDestroyed()) win.webContents.send('ink:over', { bar: k, on });
}

function registerInkIpc() {
  // 1.1.15: the drawing toolbar in its own window (see "drawing toolbar outside the note")
  // (1.1.16: also the text toolbar, with `bar: 'text'`)
  // put it at a remembered place ({ mode: 'dock', side, off } or { mode: 'free', dx, dy }: from the note, 1.4.2) and show it
  ipcMain.on('ink:show', (e, s) => {
    const { win, note } = senderNote(e);
    if (!note || !s || typeof s !== 'object') return;
    const k = barKind(s.bar);
    const st = cleanInkSize(s);
    if (s.mode === 'dock' && ['left', 'right', 'top', 'bottom'].includes(s.side)) Object.assign(st, { mode: 'dock', side: s.side, off: Number(s.off) || 0 });
    else Object.assign(st, { mode: 'free', ...nearNote(win, st, Number(s.dx) || 0, Number(s.dy) || 0) });
    win[`${k}State`] = st;
    win[`${k}Out`] = true;
    placeInk(win, k);
  });
  // dragging it: x, y = where its window would go, px, py = the mouse pointer (screen)
  ipcMain.on('ink:drag', (e, p) => {
    const { win, note } = senderNote(e);
    if (!note || !p || typeof p !== 'object') return;
    const k = barKind(p.bar);
    win[`${k}State`] = snapInk(win, p);
    win[`${k}Out`] = true;
    placeInk(win, k);
    tellOver(win, k, dropsIn(win, p.px, p.py));
  });
  // its size changed (it's measured in the note)
  ipcMain.on('ink:size', (e, s) => {
    const { win, note } = senderNote(e);
    const k = barKind(s && s.bar);
    if (!note || !win[`${k}State`]) return;
    Object.assign(win[`${k}State`], cleanInkSize(s));
    if (win[`${k}Out`]) placeInk(win, k);
  });
  // let go: on the note → back inside it; anywhere else it stays (stuck to a side, or free). 1.4.65: a rolled-up note
  // keeps it outside (dropsIn)
  ipcMain.handle('ink:drop', (e, p = {}) => {
    const { win, note } = senderNote(e);
    if (!note) return null;
    const k = barKind(p && p.bar);
    tellOver(win, k, false);
    const b = win.getBounds();
    if (dropsIn(win, p && p.px, p && p.py)) {
      win[`${k}Out`] = false;
      showInk(win, false, k);
      return { inside: true, x: b.x, y: b.y };
    }
    const st = win[`${k}State`];
    if (!st) return null;
    return { inside: false, state: st.mode === 'dock' ? { mode: 'dock', side: st.side, off: st.off } : { mode: 'free', ...fromNote(win, st) } };
  });
  ipcMain.on('ink:hide', (e, bar) => {
    const { win, note } = senderNote(e);
    if (!note) return;
    const k = barKind(bar);
    win[`${k}Out`] = false;
    tellOver(win, k, false);
    showInk(win, false, k);
  });
}

module.exports = { registerInkIpc };
