'use strict';
const { BAR_FRAMES, BAR_KINDS, FOCUSABLE, SHOWS_ROLLED, barKind, inkSpot } = require('./ink-geometry');
const { hardenContents } = require('./web');
const { S } = require('./state');
const OS = require('./os');

let lifts = 0; // 1.4.18: counts opens and touches of the windows outside the notes (liftBars)

function watchInkBar(win) {
  win.webContents.on('did-create-window', (child, details) => {
    const k = BAR_FRAMES[details.frameName];
    if (!k || (win[`${k}Win`] && !win[`${k}Win`].isDestroyed())) { child.destroy(); return; }
    win[`${k}Win`] = child;
    child.liftedAt = ++lifts; // 1.4.18: the newest one opened is the newest touched (liftBars)
    hardenContents(child.webContents);
    try { child.setParentWindow(win); } catch { /* fine */ }
    const n = S.store.get(win.noteId);
    const top = !!(n && n.pinned) && !win.appBehind; // (1.4.5: not while app pins put it behind)
    child.setAlwaysOnTop(top, 'screen-saver');
    OS.onEverySpace(child, top); // 1.5.1: a Mac: with its note, on every desktop
    child.on('closed', () => { if (win[`${k}Win`] === child) { win[`${k}Win`] = null; win[`${k}Out`] = false; } });
    if (win[`${k}Out`]) placeInk(win, k);
    // 1.1.23: making this window could take the focus (and with it the note's text selection) from the note: give it back
    if (win.isFocused()) setTimeout(() => { if (!win.isDestroyed()) win.webContents.focus(); }, 0);
  });
  const follow = () => { for (const k of BAR_KINDS) if (win[`${k}Out`] && win[`${k}State`] && win[`${k}State`].mode === 'dock') placeInk(win, k); };
  win.on('move', follow);
  win.on('resize', follow);
}
function placeInk(win, kind = 'ink') {
  const k = barKind(kind);
  const c = win[`${k}Win`];
  if (!c || c.isDestroyed() || !win[`${k}State`] || win.isDestroyed()) return;
  c.setBounds(inkSpot(win, k));
  // (1.4.5: not while app pins hide the note: its moves while it fades out would bring the toolbar back)
  if (win[`${k}Out`] && !hidesRolled(win, k) && !win.isMinimized() && !win.appHidden && !c.isVisible()) {
    c.showInactive();
    if (win.barTop === k) win.barTop = null; // (shown again: it has to be brought up again: liftBar)
  }
}
// a toolbar hides while its note is rolled up; the » menu and the pop-ups show (SHOWS_ROLLED, 1.4.18 / 1.4.65)
function hidesRolled(win, k) {
  const n = S.store.get(win.noteId);
  return !!(n && n.rolled) && !SHOWS_ROLLED.has(k);
}
// ------------------------------------------------------------------ which of a note's windows is on top (1.4.18)
// The window touched last is on top (the owner's wish). A note's windows outside it (toolbars, menus) always stay above
// their note (they are its children), but among themselves Windows never reorders them: most of them never take the
// focus (the keyboard stays in the note), and a window that doesn't take the focus doesn't come up when clicked. So each
// one keeps the time it was opened or touched last (c.liftedAt), and liftBars puts them on top in that order, the one
// touched now (kind) last, so on top. (touchNote, main/note-window.js, also brings the note itself up first.)
function liftBars(win, kind = null) {
  const k = kind && BAR_KINDS.includes(kind) ? kind : null;
  const c = k && win[`${k}Win`];
  if (c && !c.isDestroyed()) c.liftedAt = ++lifts;
  const up = BAR_KINDS.filter((x) => win[`${x}Win`] && !win[`${x}Win`].isDestroyed() && win[`${x}Win`].isVisible());
  up.sort((a, b) => (win[`${a}Win`].liftedAt || 0) - (win[`${b}Win`].liftedAt || 0));
  for (const x of up) win[`${x}Win`].moveTop();
  win.barTop = up.length ? up[up.length - 1] : null;
}
// 1.4.66: a press while the note or one of its windows has the focus. Its windows are already in their order over it, so
// only the one pressed comes up, and only when it isn't on top already (win.barTop). One that can take the focus
// (FOCUSABLE) came up by itself with the click. liftBars moved every one of them on every press: with Note settings and
// Manage tags outside, each click made them all twitch (the owner saw it).
function liftBar(win, kind) {
  const k = kind && BAR_KINDS.includes(kind) ? kind : null;
  const c = k && win[`${k}Win`];
  if (!c || c.isDestroyed() || !c.isVisible()) return;
  c.liftedAt = ++lifts;
  if (win.barTop === k) return;
  win.barTop = k;
  if (!(FOCUSABLE.has(k) && c.isFocused())) c.moveTop();
}
// the note or one of its windows outside it has the focus (its family is in front)
const familyFocused = (win) => win.isFocused() || BAR_KINDS.some((x) => win[`${x}Win`] && !win[`${x}Win`].isDestroyed() && win[`${x}Win`].isFocused());
// kind left out: every one of the note's windows outside it. on: the ones outside show where they may (a rolled-up note:
// only SHOWS_ROLLED; 1.4.65: the callers used to pass !rolled, which hid the » menu and the pop-ups too); off: all hide.
function showInk(win, on, kind = null) {
  for (const k of kind ? [barKind(kind)] : BAR_KINDS) {
    const c = win[`${k}Win`];
    if (!c || c.isDestroyed()) continue;
    if (on && win[`${k}Out`]) { if (hidesRolled(win, k)) c.hide(); else placeInk(win, k); }
    else if (!on) c.hide();
  }
}
module.exports = { familyFocused, liftBar, liftBars, placeInk, showInk, watchInkBar };
