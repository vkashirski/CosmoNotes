'use strict';
// The entry: what has to happen before the app is ready, and whether this CosmoNotes stays. What it does then is in
// main/start.js. Only electron and main/os.js are loaded up here: a second start (the taskbar's New note) hands its
// arguments to the first one at requestSingleInstanceLock, and every file loaded before that is time you wait for the note.
const { app, protocol } = require('electron');
const OS = require('./main/os');

protocol.registerSchemesAsPrivileged([
  { scheme: 'stickyfile', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
  // 1.3.1: voice to text. Only the engine window's own session answers it (main/stt-engine.js)
  { scheme: 'cosmomodel', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);
// Kept from the "Sticky Pins" days so Windows treats CosmoNotes as the same app
// (the installer replaces the old one and "Start with Windows" keeps working). 1.5.0: Windows only: Electron has no
// such call on a Mac or Linux, and calling it there stops the app at start (main/os.js).
if (OS.isWin()) app.setAppUserModelId('com.stickypins.app');
// Use the built-in spell checker so Cyrillic words can be left alone.
app.commandLine.appendSwitch('disable-features', 'WinUseBrowserSpellChecker');

// 1.5.1: Linux on Wayland: start again through XWayland, where pinned notes can stay on top (main/os.js needsX11). An
// AppImage starts its own file again (its inside is gone once this one leaves).
if (OS.needsX11()) {
  app.relaunch({ execPath: process.env.APPIMAGE || process.execPath, args: [...process.argv.slice(1), OS.X11] });
  app.exit(0);
} else if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  const { beforeQuit, dockClicked, lastWords, start, startedAgain } = require('./main/start');
  app.on('second-instance', (e, argv) => startedAgain(argv));
  app.whenReady().then(start);
  // Keep running in the tray when every window is closed.
  app.on('window-all-closed', () => {});
  app.on('activate', (e, hasVisible) => dockClicked(hasVisible));
  app.on('before-quit', beforeQuit);
  app.on('will-quit', lastWords);
}