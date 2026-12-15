'use strict';
// What the running CosmoNotes does when it starts, is started again, and quits. main.js loads this file only in the
// CosmoNotes that stays: the taskbar's New note, New reminder and Quick open lines each start CosmoNotes a second time,
// and that one only hands its arguments over and leaves, so it loads none of this (1.5.20: it used to read it all first).
const { app, screen, protocol, net, session } = require('electron');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { Store } = require('../store');
const { WELCOME_HTML } = require('./constants');
const { migrateOldData } = require('./migrate');
const { spellLanguages } = require('./settings');
const { bringToFront, createNote, enforcePinned, openNoteWindow, refitAll } = require('./note-window');
const { keepSpare } = require('./spare-note');
const { newReminder, showList } = require('./list-window');
const { NEW_NOTE, NEW_REMINDER, buildTray, comeBack, openedAtLogin, setAppMenu, setDockMenu, setJumpList, syncLoginItem } = require('./tray');
const quick = require('./quick-open');
const { reopenPanicked, stopShortcut, syncShortcut } = require('./panic');
const { startEveningClock } = require('./evening');
const { registerIpc } = require('./ipc');
const { finishUpdate, markVersion, startUpdates } = require('./ipc-update');
const { startReminders } = require('./reminders');
const { startBarHover } = require('./bar-hover');
const REMIND = require('../src/reminders');
const { S } = require('./state');
const { attachmentBytes, clearOpenCopies, install: installCrypt, mimeOf } = require('./crypt');
const recordings = require('./recordings');

function start() {
  setAppMenu(); // none on Windows and Linux; 1.5.0: a Mac's menu bar has the app and Edit menus (main/tray.js)
  migrateOldData();
  S.store = new Store(app.getPath('userData'));
  installCrypt(); // 1.1.30: locked notes are encrypted on disk (main/crypt.js)
  recordings.recover(); // 1.2.4: voice recordings a crash left behind get their chip back (main/recordings.js)

  protocol.handle('stickyfile', (req) => {
    const u = new URL(req.url);
    const p = S.store.attachmentPath(decodeURIComponent(u.pathname.replace(/^\/+/, '')));
    if (!p || !fs.existsSync(p)) return new Response('Not found', { status: 404 });
    const sealed = attachmentBytes(p); // an encrypted photo / clip: its plain bytes once the PIN was typed
    if (sealed === false) return new Response('Locked', { status: 403 });
    if (sealed) return new Response(sealed, { headers: { 'content-type': mimeOf(p) } });
    return net.fetch(pathToFileURL(p).toString());
  });

  const ses = session.defaultSession;
  const allowed = (perm, details) => {
    if (perm === 'clipboard-sanitized-write') return true;
    if (perm === 'media') return !details || !details.mediaTypes || details.mediaTypes.every((t) => t === 'audio');
    return false;
  };
  ses.setPermissionRequestHandler((wc, perm, cb, details) => cb(allowed(perm, details)));
  ses.setPermissionCheckHandler((wc, perm) => perm === 'media' || perm === 'clipboard-sanitized-write');
  spellLanguages();

  registerIpc();

  markVersion(); // 1.4.49: the version that ran before, for What's new (before the first run is marked done)
  if (!S.store.settings.firstRunDone) {
    S.store.settings.firstRunDone = true;
    S.store.saveSettings();
    if (S.store.all().length === 0) {
      S.store.create({ title: 'Hi there! 👋', html: WELCOME_HTML, text: 'Welcome to CosmoNotes ✨', open: true, color: 'yellow', font: 'hand' });
    }
  }
  syncLoginItem();
  buildTray();
  setJumpList(); // 1.4.54: New note in the taskbar button's right-click menu (main/tray.js); 1.5.4: and the Quick open notes
  setDockMenu(); // 1.5.4: a Mac's Dock icon menu: the Quick open notes, New note, New reminder
  syncShortcut(); // 1.3.27: the panic button's shortcut (main/panic.js)
  startEveningClock(); // 1.3.27: evening colours (main/evening.js)
  startUpdates(); // 1.4.0: the update check (main/ipc-update.js)

  const atLogin = openedAtLogin(); // --startup (Windows, Linux) or a Mac's login item (main/tray.js)
  const newNote = process.argv.includes(NEW_NOTE); // 1.4.54: started by the taskbar's New note
  const newRem = process.argv.includes(NEW_REMINDER); // 1.4.67: ... or its New reminder
  const quickId = quick.noteArg(process.argv); // 1.5.4: ... or one of its Quick open notes
  // 1.4.1: not a note one of its reminders hides until it goes off (main/reminders.js)
  const toOpen = S.store.all().filter((n) => n.open && !n.deletedAt && !REMIND.hiddenNow(n.reminders));
  for (const n of toOpen) openNoteWindow(n, { focus: false });
  const back = reopenPanicked(); // 1.3.27: notes the panic button closed before CosmoNotes quit
  if (newNote) createNote();
  else if (newRem) newReminder();
  else if (quickId && quick.openQuick(quickId)) { /* that note, with the focus */ }
  else if (!atLogin && toOpen.length === 0 && !back) showList();
  startReminders(); // 1.4.1: what went off while CosmoNotes was closed (main/reminders.js)

  S.store.backupIfNeeded();
  setInterval(() => S.store.backupIfNeeded(), 3 * 3600e3);
  setInterval(enforcePinned, 2500);
  startBarHover(); // 1.4.29: the mouse over a note's top bar (the rename pencil)
  keepSpare(); // 1.5.20: a note window ready for the next note (main/spare-note.js)
  screen.on('display-removed', () => setTimeout(refitAll, 800));
  screen.on('display-metrics-changed', () => setTimeout(refitAll, 800));
}

// started again (the shortcut, the taskbar's list): the second CosmoNotes' arguments
function startedAgain(argv = []) {
  if (!S.store) return;
  if (argv.includes(NEW_NOTE)) { createNote(); return; } // 1.4.54: the taskbar's New note: just the note
  if (argv.includes(NEW_REMINDER)) { newReminder(); return; } // 1.4.67: its New reminder: the list with a new one
  const quickId = quick.noteArg(argv); // 1.5.4: a Quick open note: just that note (nothing if it left Quick open)
  if (quickId) { quick.openQuick(quickId); return; }
  bringToFront();
  comeBack(); // the list, and (1.3.27) the notes the panic button closed
}
// 1.5.0: a click on the Mac's Dock icon with no window showing: the list (a Mac sends this at start too, when the notes
// may already be open: hasVisible)
function dockClicked(hasVisible) { if (S.store && !hasVisible) comeBack(); }

function beforeQuit() {
  S.quitting = true;
  if (S.listWin && !S.listWin.isDestroyed()) {
    try { S.store.settings.listBounds = S.listWin.getBounds(); S.store.saveSettings(); } catch { /* ignore */ }
  }
}
function lastWords(e) {
  stopShortcut(); // 1.3.27: Windows gets the panic shortcut back
  if (S.store) { recordings.finishAll(); S.store.flush(); } // 1.2.4: a recording still running is kept
  clearOpenCopies(); // 1.1.31: no plain photo copies left in temp
  finishUpdate(e); // 1.4.0: Install was pressed: the installer starts now, after everything is saved (main/updater.js)
}
module.exports = { beforeQuit, dockClicked, lastWords, start, startedAgain };
