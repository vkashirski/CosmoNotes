'use strict';
const { app, Tray, Menu, nativeImage } = require('electron');
const path = require('path');
const { APP_NAME, ASSETS, WIN_ICON } = require('./constants');
const { broadcastSettings } = require('./settings');
const { notifyList } = require('./list-notify');
const { bringToFront, createNote, reopenClosed } = require('./note-window');
const { hasClosed, onClosedChange } = require('./closed-notes');
const { newReminder, showList } = require('./list-window');
const { onPanicChange, panicNow, reopenPanicked } = require('./panic');
const updater = require('./updater');
const { showUpdate } = require('./ipc-update');
const { S } = require('./state');

let tray = null;
let updateShown = ''; // 1.4.0: what the tray's update line says now (rebuilt only when that changes, not on every %)
function setFxPaused(on) {
  S.store.settings.fxPaused = !!on;
  S.store.saveSettings();
  broadcastSettings();
  buildTray();
  notifyList();
}

// ------------------------------------------------------------------ tray & startup
function setStartup(enabled) {
  S.store.settings.startWithWindows = !!enabled;
  S.store.saveSettings();
  syncLoginItem();
  buildTray();
  notifyList();
}

function syncLoginItem() {
  if (!app.isPackaged || process.platform !== 'win32') return;
  app.setLoginItemSettings({ openAtLogin: !!S.store.settings.startWithWindows, args: ['--startup'] });
}

// 1.4.54: the taskbar button's right-click menu (Windows' jump list) has New note. It starts CosmoNotes with --new-note: a
// running CosmoNotes gets that as a second start (main.js 'second-instance'), a closed one makes the note as it starts.
// Its icon is a file outside app.asar (resources\icon.ico, as the shortcuts': the exe has Electron's own icon).
// 1.4.67: New reminder too (--new-reminder): the list with a new reminder of its own.
const NEW_NOTE = '--new-note';
const NEW_REMINDER = '--new-reminder';
function setJumpList() {
  if (process.platform !== 'win32' || typeof app.setUserTasks !== 'function') return;
  const args = (flag) => (app.isPackaged ? flag : `"${app.getAppPath()}" ${flag}`); // (npm start: electron.exe runs this folder)
  const icon = app.isPackaged ? path.join(process.resourcesPath, 'icon.ico') : WIN_ICON;
  const task = (flag, title, description) => ({ program: process.execPath, arguments: args(flag), iconPath: icon, iconIndex: 0, title, description });
  try {
    app.setUserTasks([task(NEW_NOTE, 'New note', 'Write a new note'), task(NEW_REMINDER, 'New reminder', 'Set a new reminder')]);
  } catch { /* the taskbar menu just lacks it */ }
}

// clicking the tray icon, or starting CosmoNotes again: the list, and the notes the panic button closed (1.3.27)
function comeBack() {
  reopenPanicked();
  showList();
}

function buildTray() {
  if (!tray) {
    const img = nativeImage.createFromPath(path.join(ASSETS, process.platform === 'win32' ? 'tray.ico' : 'tray.png'));
    tray = new Tray(img);
    tray.setToolTip(APP_NAME);
    tray.on('click', comeBack);
    onPanicChange(buildTray); // 1.3.27: "Reopen notes" comes and goes
    onClosedChange(buildTray); // 1.3.30: "Reopen closed note" is grey with nothing to reopen
    updater.onChange(() => { if (updateLine() !== updateShown) buildTray(); }); // 1.4.0
  }
  const s = S.store.settings;
  updateShown = updateLine();
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'New note', click: () => createNote() },
    { label: 'New reminder', click: newReminder }, // 1.4.67: a reminder of its own, in the list
    { label: 'All notes', click: showList },
    { label: 'Bring notes to front', click: () => bringToFront({ unroll: true }) },
    { label: 'Reopen closed note', enabled: hasClosed(), click: () => reopenClosed() }, // 1.3.30, like a browser's closed tabs
    // 1.3.27: the panic button (main/panic.js), and the notes it closed
    ...(s.panicOn ? [{ label: 'Panic: hide all notes', click: () => panicNow() }] : []),
    ...(s.panicClosed.length ? [{ label: 'Reopen notes', click: () => reopenPanicked() }] : []),
    { type: 'separator' },
    { label: 'Pause effects', type: 'checkbox', checked: !!S.store.settings.fxPaused, click: (mi) => setFxPaused(mi.checked) }, // 1.1.16
    { label: 'Start with Windows', type: 'checkbox', checked: !!S.store.settings.startWithWindows, click: (mi) => setStartup(mi.checked) },
    { type: 'separator' },
    // 1.4.0: a newer version (main/updater.js): opens Settings → About, where Install is
    ...(updateShown ? [{ label: updateShown, enabled: !/^Downloading|^Installing/.test(updateShown), click: showUpdate }, { type: 'separator' }] : []),
    { label: `Quit ${APP_NAME}`, click: () => { S.quitting = true; app.quit(); } },
  ]));
}
// 1.4.0: the tray's update line ('' = none)
function updateLine() {
  const u = updater.status();
  if (u.state === 'available' || u.state === 'failed') return `Update to ${u.latest}…`;
  if (u.state === 'downloading') return 'Downloading the update…';
  if (u.state === 'installing') return 'Installing the update…';
  return '';
}
module.exports = { NEW_NOTE, NEW_REMINDER, buildTray, comeBack, setJumpList, setStartup, syncLoginItem };
