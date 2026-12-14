'use strict';
const { syncSeals } = require('./crypt');
const { retryPending } = require('./recordings');
const { S } = require('./state');

let notifyTimer = null;
// 1.5.4: others told of the same changes, once they settle (main/quick-open.js: the notes in the tray's and taskbar's menus)
const listeners = [];
function onNotesChanged(f) { listeners.push(f); }
function notifyList() {
  // 1.1.30: every change the list hears about may have locked or unlocked notes (a group's lock, a drag into a locked
  // group…): their files are sealed or opened right away (main/crypt.js; only notes whose state changed are written)
  try { syncSeals(); } catch (e) { console.error(e); }
  // 1.2.4: a recording left by a crash whose note was sealed gets its chip once the PIN was typed (main/recordings.js)
  try { retryPending(); } catch (e) { console.error(e); }
  clearTimeout(notifyTimer);
  notifyTimer = setTimeout(() => {
    if (S.listWin && !S.listWin.isDestroyed()) S.listWin.webContents.send('notes:changed');
    for (const f of listeners) { try { f(); } catch (e) { console.error(e); } }
  }, 120);
}
module.exports = { notifyList, onNotesChanged };
