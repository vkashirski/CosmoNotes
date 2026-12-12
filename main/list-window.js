'use strict';
const { BrowserWindow } = require('electron');
const path = require('path');
const { APP_NAME, PRELOAD, WIN_ICON } = require('./constants');
const { visibleOnSomeDisplay } = require('./display');
const { hardenContents } = require('./web');
const { listOpenGroups } = require('./list-visibility');
const { S } = require('./state');
const OS = require('./os');

// ------------------------------------------------------------------ list window
// colours of the list window's own title strip (window buttons) for each list theme (list.css)
const LIST_THEMES = {
  cream: ['#FBF6EC', '#6B5A3E'],
  rose: ['#FFF0F3', '#7A4A58'],
  mint: ['#EDF8F2', '#3F6B57'],
  sky: ['#EDF5FD', '#3F5D7A'],
  lilac: ['#F4F0FD', '#5A4B7E'],
  night: ['#25232A', '#D8D0C2'],
  midnight: ['#1D2232', '#C3C9D8'],
  forest: ['#1C2520', '#C2D0C5'],
  plum: ['#251D29', '#D2C3D5'],
};
const listTheme = () => LIST_THEMES[S.store.settings.listTheme] || LIST_THEMES.cream;
function paintListFrame() {
  if (!S.listWin || S.listWin.isDestroyed()) return;
  const [bg, fg] = listTheme();
  try {
    if (S.listWin.setBackgroundColor) S.listWin.setBackgroundColor(bg);
    if (!OS.isMac() && S.listWin.setTitleBarOverlay) S.listWin.setTitleBarOverlay({ color: bg, symbolColor: fg, height: 44 });
  } catch { /* older Windows: the buttons just keep their colour */ }
}
// ---------- 1.4.82: Free (list/cards.js `gridNow`, the owner's wish): the window only takes sizes that fit whole cards. The
// list sends { w0, dw, h0, dh } (CSS px of its inside): inside width = w0 + n * dw, height = h0 + m * dh (n, m >= 1), or
// null when Free is off. Resizing with the mouse snaps to the nearest such size, keeping the edge that isn't dragged.
const MIN = { width: 340, height: 420 };
let grid = null;
const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
function snapped(b, edge = '') {
  const w = S.listWin;
  const out = w.getBounds(); const inner = w.getContentBounds();
  const fw = out.width - inner.width; const fh = out.height - inner.height; // the frame around the inside
  const fit = (size, base, step, frame, min) => {
    let n = Math.max(1, Math.round((size - frame - base) / step));
    while (base + n * step + frame < min) n++;
    return Math.round(base + n * step + frame);
  };
  const width = fit(b.width, grid.w0, grid.dw, fw, MIN.width);
  const height = fit(b.height, grid.h0, grid.dh, fh, MIN.height);
  return {
    x: edge.includes('left') ? b.x + b.width - width : b.x,
    y: edge.includes('top') ? b.y + b.height - height : b.y,
    width, height,
  };
}
const canSnap = () => !!(grid && S.listWin && !S.listWin.isDestroyed() && !S.listWin.isMaximized() && !S.listWin.isFullScreen() && !S.listWin.isMinimized());
function setListGrid(g) {
  grid = g && num(g.w0, -2000, 6000) && num(g.dw, 40, 2000) && num(g.h0, -2000, 6000) && num(g.dh, 40, 2000)
    ? { w0: g.w0, dw: g.dw, h0: g.h0, dh: g.dh } : null;
  if (!canSnap()) return;
  const b = S.listWin.getBounds();
  const s = snapped(b);
  if (s.width !== b.width || s.height !== b.height) S.listWin.setBounds(s);
}
function showList() {
  if (S.listWin && !S.listWin.isDestroyed()) {
    if (S.listWin.isMinimized()) S.listWin.restore();
    S.listWin.show();
    S.listWin.focus();
    return;
  }
  const saved = S.store.settings.listBounds;
  const b = saved && visibleOnSomeDisplay(saved) ? saved : { width: 420, height: 640 };
  S.listWin = new BrowserWindow({
    ...b,
    minWidth: 340,
    minHeight: 420,
    title: APP_NAME,
    icon: WIN_ICON,
    show: false,
    backgroundColor: listTheme()[0],
    // Windows and Linux: the window buttons sit in the list's own top strip, on the right (list-base.css .titlebar).
    // 1.5.0: a Mac's buttons would sit on the left, over the logo and the sidebar: it keeps its own title bar above the
    // strip (the strip then needs no room for buttons: html[data-os="darwin"] in list-base.css).
    ...(OS.isMac() ? {} : { titleBarStyle: 'hidden', titleBarOverlay: { color: listTheme()[0], symbolColor: listTheme()[1], height: 44 } }),
    webPreferences: { preload: PRELOAD, contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false },
  });
  hardenContents(S.listWin.webContents);
  S.listWin.once('ready-to-show', () => S.listWin.show());
  const remember = () => {
    if (!S.listWin || S.listWin.isDestroyed() || S.listWin.isMinimized() || S.listWin.isMaximized()) return;
    S.store.settings.listBounds = S.listWin.getBounds();
  };
  // 1.4.82: Free snaps the size to whole cards (setListGrid)
  S.listWin.on('will-resize', (e, b, details) => {
    if (!canSnap()) return;
    const s = snapped(b, (details && details.edge) || '');
    if (s.width === b.width && s.height === b.height) return;
    e.preventDefault();
    S.listWin.setBounds(s);
  });
  S.listWin.on('move', remember);
  S.listWin.on('resize', remember);
  S.listWin.on('close', () => { remember(); try { S.store.saveSettings(); } catch { /* ignore */ } });
  S.listWin.on('closed', () => { S.listWin = null; grid = null; listOpenGroups.clear(); S.listUnlockedAll = false; });
  // the mouse's back / forward buttons (some mice send these as Windows commands): move between group levels
  S.listWin.on('app-command', (e, cmd) => {
    if (cmd !== 'browser-backward' && cmd !== 'browser-forward') return;
    if (S.listWin && !S.listWin.isDestroyed()) S.listWin.webContents.send('list:nav', cmd === 'browser-backward' ? 'back' : 'forward');
  });
  S.listWin.loadFile(path.join(__dirname, '..', 'src', 'list.html'));
}
// 1.4.67: the tray's and the taskbar's New reminder: the list, with a new reminder of its own open (list/events.js)
function newReminder() {
  showList();
  const wc = S.listWin && !S.listWin.isDestroyed() ? S.listWin.webContents : null;
  if (!wc) return;
  const send = () => wc.send('list:new-reminder');
  if (wc.isLoading && wc.isLoading()) wc.once('did-finish-load', send);
  else send();
}
module.exports = { LIST_THEMES, newReminder, paintListFrame, setListGrid, showList };
