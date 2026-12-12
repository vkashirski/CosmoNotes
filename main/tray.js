'use strict';
const { app, Tray, Menu, nativeImage } = require('electron');
const fs = require('fs');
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
const OS = require('./os');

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

// settings.startWithWindows (its name from the Windows days) is "start when the computer starts" on every system (1.5.0):
// Windows and a Mac keep a login item (a Mac's takes no arguments: openedAtLogin asks it instead); Linux has no such call
// in Electron, so the app writes its own autostart file (linuxAutostart).
function syncLoginItem() {
  if (!app.isPackaged) return;
  const on = !!S.store.settings.startWithWindows;
  if (OS.isLinux()) { linuxAutostart(on); return; }
  if (typeof app.setLoginItemSettings !== 'function') return;
  try {
    app.setLoginItemSettings(OS.isWin() ? { openAtLogin: on, args: ['--startup'] } : { openAtLogin: on });
  } catch (e) { console.error('login item:', e.message || e); }
}
// Linux (freedesktop.org): ~/.config/autostart/cosmonotes.desktop (appData is ~/.config there). It starts the program
// that runs now: the AppImage file itself when it is one (APPIMAGE; its inside is a different folder every run).
const AUTOSTART = 'cosmonotes.desktop';
const quoteExec = (p) => `"${String(p).replace(/(["`$\\])/g, '\\$1')}"`;
function linuxAutostart(on) {
  const file = path.join(app.getPath('appData'), 'autostart', AUTOSTART);
  try {
    if (!on) { fs.rmSync(file, { force: true }); return; }
    const exe = process.env.APPIMAGE || process.execPath;
    // 1.5.1: with OS.X11 (on-top works on Wayland desktops too: main/os.js needsX11)
    const text = ['[Desktop Entry]', 'Type=Application', `Name=${APP_NAME}`, `Exec=${quoteExec(exe)} --startup ${OS.X11}`, 'Icon=cosmonotes',
      'Terminal=false', 'X-GNOME-Autostart-enabled=true', ''].join('\n');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
  } catch (e) { console.error('autostart:', e.message || e); }
}
// started by the login item: --startup (Windows, Linux), or a Mac that says so
function openedAtLogin() {
  if (process.argv.includes('--startup')) return true;
  if (!OS.isMac() || typeof app.getLoginItemSettings !== 'function') return false;
  try { return !!app.getLoginItemSettings().wasOpenedAtLogin; } catch { return false; }
}
// what the switch is called on each system (the tray; the list's Settings has the same words: list/settings-menus.js)
const startupLabel = () => (OS.isWin() ? 'Start with Windows' : OS.isMac() ? 'Open at login' : 'Start at login');

// 1.5.0: Windows and Linux have no menu bar (the windows are the app's own). A Mac always shows one, and its Edit menu is
// what makes Cmd+C, Cmd+V, Cmd+X and Cmd+A work in text: without it they do nothing. Undo and redo are the pages' own
// (Cmd+Z reaches a page first).
function setAppMenu() {
  Menu.setApplicationMenu(OS.isMac() ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }]) : null);
}

// 1.4.54: the taskbar button's right-click menu (Windows' jump list) has New note. It starts CosmoNotes with --new-note: a
// running CosmoNotes gets that as a second start (main.js 'second-instance'), a closed one makes the note as it starts.
// Its icon is a file outside app.asar (resources\icon.ico, as the shortcuts': the exe has Electron's own icon).
// 1.4.67: New reminder too (--new-reminder): the list with a new reminder of its own.
const NEW_NOTE = '--new-note';
const NEW_REMINDER = '--new-reminder';
function setJumpList() {
  if (!OS.isWin() || typeof app.setUserTasks !== 'function') return;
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
    tray = new Tray(trayImage());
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
    { label: startupLabel(), type: 'checkbox', checked: !!S.store.settings.startWithWindows, click: (mi) => setStartup(mi.checked) },
    { type: 'separator' },
    // 1.4.0: a newer version (main/updater.js): opens Settings → About, where Install is
    ...(updateShown ? [{ label: updateShown, enabled: !/^Downloading|^Installing/.test(updateShown), click: showUpdate }, { type: 'separator' }] : []),
    { label: `Quit ${APP_NAME}`, click: () => { S.quitting = true; app.quit(); } },
  ]));
}
// the tray's icon: Windows' .ico; 1.5.0: a Mac's menu bar is about 16 points high, so its 32 px picture counts as a sharp
// double-size one (scaleFactor 2) instead of a big one; Linux takes the picture as it is
function trayImage() {
  if (OS.isWin()) return nativeImage.createFromPath(path.join(ASSETS, 'tray.ico'));
  const file = path.join(ASSETS, 'tray.png');
  if (!OS.isMac()) return nativeImage.createFromPath(file);
  try { return nativeImage.createFromBuffer(fs.readFileSync(file), { scaleFactor: 2 }); } catch { return nativeImage.createFromPath(file); }
}
// 1.4.0: the tray's update line ('' = none)
function updateLine() {
  const u = updater.status();
  if (u.state === 'available' || u.state === 'failed') return `Update to ${u.latest}…`;
  if (u.state === 'downloading') return 'Downloading the update…';
  if (u.state === 'installing') return 'Installing the update…';
  return '';
}
module.exports = { NEW_NOTE, NEW_REMINDER, buildTray, comeBack, openedAtLogin, setAppMenu, setJumpList, setStartup, startupLabel, syncLoginItem };
