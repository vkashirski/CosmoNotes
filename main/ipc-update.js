'use strict';
// 1.4.0: updates, the app's side: Settings → About (update:*), the tray's "Update to …" (showUpdate), the check at start
// and once a day while settings.updateCheck is on (installed app only), and Install. The release feed, the download and
// starting the installer are main/updater.js.
// - Install waits for a voice recording or voice to text: asked while one runs, it says 'busy'; one that starts during
//   the download is waited for before the app quits.
// - Install quits like the tray's Quit (S.quitting, app.quit): windows save on unload, will-quit flushes, then
//   main.js calls finishUpdate, which starts the installer (its own progress window shows: main/updater.js).
// - 1.4.93: the timing (tick): a day after the last check that got an answer; a failed one again in 10 minutes; after
//   the PC wakes up. Why a check failed is in the status (updater.js whyFailed) for Settings → About.
// - 1.4.49: What's new. settings.seenVersion is the version that ran last. When this one is newer, the list opens a
//   little after the notes and shows the lines of every version in between (src/news.js), however the update came
//   (Install, or an installer run by hand). A first install shows nothing.
const { app, ipcMain, powerMonitor, shell } = require('electron');
const updater = require('./updater');
const { showList } = require('./list-window');
const { isRecording } = require('./recordings');
const { sttBusy } = require('./ipc-stt');
const { S } = require('./state');

const FIRST = 30e3; // the check at start waits a little: the notes open first
const NEWS_AFTER = 2500; // What's new comes up after the notes have opened, so the list is in front of them
// seenVersion is new in 1.4.49: a CosmoNotes that ran before (firstRunDone) but never wrote it was 1.4.48 or older
const BEFORE_SEEN = '1.4.48';
const HOUR = 3600e3;
const DAY = 24 * HOUR;
const RETRY = 10 * 60e3; // 1.4.93: a check that failed (no network yet at start, a VPN not up) tries again this soon
const WOKE = 60e3; // after the PC wakes up, the network gets a minute to come back
const autoOn = () => app.isPackaged && S.store.settings.updateCheck !== false;
// 1.4.93: due = a day since a check last got an answer (updater's checkedAt; the button counts too). A failed check no
// longer counts as done: it used to wait a whole day, so a PC that started offline didn't hear of a new version.
// Hourly, so a PC that slept still checks once a day; a failure tries again in RETRY.
let retryTimer = null;
const due = (u, now = Date.now()) => now - (u.checkedAt || 0) >= DAY - 60e3;
async function tick() {
  if (!autoOn() || !due(updater.status())) return;
  const u = await updater.check({ quiet: true });
  if (u.fail && !retryTimer) retryTimer = setTimeout(() => { retryTimer = null; tick(); }, RETRY);
}
const busy = () => isRecording() || sttBusy();

function notify(st) { if (S.listWin && !S.listWin.isDestroyed()) S.listWin.webContents.send('update:changed', st); }

// the list, at Settings → About
function showUpdate() {
  showList();
  const wc = S.listWin && !S.listWin.isDestroyed() ? S.listWin.webContents : null;
  if (!wc) return;
  if (wc.isLoading && wc.isLoading()) wc.once('did-finish-load', () => wc.send('update:show'));
  else wc.send('update:show');
}

// ---- What's new (1.4.49)
// the version to show the news since, or null: nothing new (a first install, the same version, an older one)
function newsFrom(settings, now) {
  const before = settings.seenVersion || (settings.firstRunDone ? BEFORE_SEEN : null);
  return before && updater.newer(now, before) ? before : null;
}
let newsSince = null;
// main.js, at start, before the first run is marked done: remember which version runs now
function markVersion() {
  const s = S.store.settings;
  const now = app.getVersion();
  newsSince = newsFrom(s, now);
  if (s.seenVersion !== now) { s.seenVersion = now; S.store.saveSettings(); }
}
// the list, with the pop-up (list/settings-menus.js showNews); to: the version shown up to (tests pass their own)
function showNews(from, to = app.getVersion()) {
  showList();
  const wc = S.listWin && !S.listWin.isDestroyed() ? S.listWin.webContents : null;
  if (!wc) return;
  const send = () => wc.send('update:news', { from, to });
  if (wc.isLoading && wc.isLoading()) wc.once('did-finish-load', send);
  else send();
}

function quitWhenFree() {
  if (busy()) { setTimeout(quitWhenFree, 2000); return; }
  S.quitting = true;
  app.quit();
}

function registerUpdateIpc() {
  ipcMain.handle('update:status', () => updater.status());
  ipcMain.handle('update:check', () => updater.check());
  ipcMain.handle('update:install', async () => {
    if (!app.isPackaged) return { ...updater.status(), error: 'notinstalled' }; // npm start: there is no install to update
    if (busy()) return { ...updater.status(), error: 'busy' };
    if (updater.status().how === 'page') return { ...updater.status(), error: 'page' }; // 1.5.0: Download instead
    const st = await updater.download();
    if (st.state === 'installing') setImmediate(quitWhenFree);
    return st;
  });
  ipcMain.handle('update:cancel', () => updater.cancel());
  ipcMain.handle('update:open-page', () => shell.openExternal(updater.status().page));
  // 1.5.0: Download (a .deb, or an app CosmoNotes can't replace). The browser gets the new version's file (the release
  // page while none is known)
  ipcMain.handle('update:open-file', () => { const u = updater.status(); return shell.openExternal(u.file || u.page); });
}

function startUpdates() {
  updater.cleanup();
  updater.onChange(notify);
  // Windows refused to start the installer, and CosmoNotes opened again (main/updater.js finish)
  const failed = process.argv.find((a) => a.startsWith('--update-failed='));
  if (failed) { updater.startFailed(failed.slice('--update-failed='.length)); showUpdate(); }
  else if (newsSince) { const from = newsSince; setTimeout(() => showNews(from), NEWS_AFTER); }
  setTimeout(tick, FIRST);
  setInterval(tick, HOUR);
  if (powerMonitor && typeof powerMonitor.on === 'function') powerMonitor.on('resume', () => setTimeout(tick, WOKE));
}

module.exports = { due, finishUpdate: updater.finish, markVersion, newsFrom, registerUpdateIpc, showNews, showUpdate, startUpdates, tick };
