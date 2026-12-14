'use strict';
// 1.5.4 (the owner's wish): a note's Add to ▸ (its right-click menu and its ⋯ menu, src/note/menus-voice-ink.js): Favourites,
// the sidebar (the Tabs layout: tabs) and Quick open (main/quick-open.js), each a line that is ticked while the note is
// in it, and a click puts it in or takes it out. The list's card menu has Quick open too (list:quick).
// None of it is a change to the note's contents: no "last edited". A window that doesn't show its note (locked) gets no
// lines, and a note its lock hides in the list is refused (architecture.md → "Locks and hidden notes").
const { ipcMain } = require('electron');
const { cleanSideNotes } = require('../store');
const { isLocked } = require('./locks');
const { notifyList } = require('./list-notify');
const { hiddenInList } = require('./list-visibility');
const { senderNote } = require('./ipc-common');
const quick = require('./quick-open');
const { S } = require('./state');

// the sender's note, if its window shows it and its lock doesn't hide it
function shownNote(e) {
  const { win, note } = senderNote(e);
  if (!note || note.deletedAt || (isLocked(note) && !win.revealed) || hiddenInList(note)) return null;
  return note;
}
const sideNow = () => (Array.isArray(S.store.settings.sideNotes) ? S.store.settings.sideNotes : []);
// what the lines show: ticked or not; `where` = the sidebar's name in the list's layout now; quickFull = no room for one more
function stateOf(n) {
  return {
    favorite: !!n.favorite,
    side: sideNow().includes(n.id),
    where: S.store.settings.listView === 'sidebar' ? 'sidebar' : 'tabs',
    quick: quick.isQuick(n.id),
    quickFull: !quick.isQuick(n.id) && quick.isFull(),
  };
}
function setSide(id, on) {
  const now = sideNow().filter((x) => x !== id);
  S.store.settings.sideNotes = cleanSideNotes(on ? [...now, id] : now, (x) => !!S.store.get(x));
  S.store.saveSettings();
}

function registerAddToIpc() {
  ipcMain.handle('note:add-to', (e) => { const n = shownNote(e); return n ? stateOf(n) : null; });
  // what: 'favorite' | 'side' | 'quick'; returns the new state (null = refused)
  ipcMain.handle('note:add-to-set', (e, what, on) => {
    const n = shownNote(e);
    if (!n) return null;
    if (what === 'favorite') S.store.update(n.id, { favorite: !!on }); // (as the list's star: not an edit)
    else if (what === 'side') setSide(n.id, !!on);
    else if (what === 'quick') quick.setQuick(n.id, !!on);
    else return null;
    notifyList();
    return stateOf(S.store.get(n.id));
  });
  // the list's card menu: Add to Quick open / Remove from Quick open (a note its lock hides is only taken off)
  ipcMain.handle('list:quick', (e, id, on) => {
    const n = S.store.get(String(id));
    if (!n) return false;
    return quick.setQuick(n.id, !!on);
  });
}
module.exports = { registerAddToIpc };
