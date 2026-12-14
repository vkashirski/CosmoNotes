'use strict';
// 1.5.4 (the owner's wish): Quick open. A note added to it (a note's right-click or ⋯ menu → Add to ▸ Quick open, a card's
// right-click in the list) opens straight from the tray icon's menu, the taskbar button's right-click (Windows' jump list)
// and a Mac's Dock icon menu (main/tray.js builds them from `lines`). settings.quickNotes holds the ids, in the order
// added (store.js QUICK_MAX); only that list changes, never the note.
// These menus are seen by anyone at the computer, so a locked note shows its "title while locked" or "Locked note", never
// its title or words. A note its lock hides isn't added (hiddenInList), but one already there stays when it gets locked:
// opening it asks for the PIN. A note in the Bin leaves the menus and comes back with Restore; deleted for good, it leaves
// the list too (store.js destroy).
const { QUICK_MAX, cleanQuickNotes } = require('../store');
const { isLocked } = require('./locks');
const { notifyList, onNotesChanged } = require('./list-notify');
const { hiddenInList } = require('./list-visibility');
const { openNote } = require('./note-window');
const { S } = require('./state');

// started with --open-note=<id> (a line of the taskbar's list): the note to open
const OPEN_ARG = '--open-note=';
function noteArg(argv = []) {
  const a = argv.find((x) => typeof x === 'string' && x.startsWith(OPEN_ARG));
  return a ? a.slice(OPEN_ARG.length) : null;
}

const ids = () => (Array.isArray(S.store.settings.quickNotes) ? S.store.settings.quickNotes : []);
const isQuick = (id) => ids().includes(id);
const isFull = () => ids().length >= QUICK_MAX;

// a menu line's words: short, one line
const cut = (t, k) => (t.length > k ? `${t.slice(0, k - 1).trimEnd()}…` : t);
function labelOf(n) {
  if (isLocked(n)) return cut((n.coverTitle || '').trim(), 40) || 'Locked note';
  const line = (n.title || '').trim() || (n.text || '').split('\n').map((x) => x.trim()).find(Boolean) || '';
  return cut(line.replace(/\s+/g, ' '), 40) || 'Empty note';
}
// what the menus show: the notes not in the Bin, in the order added ({ id, label, color })
function lines() {
  const out = [];
  for (const id of ids()) {
    const n = S.store.get(id);
    if (n && !n.deletedAt) out.push({ id, label: labelOf(n), color: n.color });
  }
  return out;
}

// the menus are built again only when their lines change (a title typed, a note locked, binned, added…): `shown` is
// what they were last built with (menuLines), so a change of anything else builds nothing
const listeners = [];
function onQuickChange(f) { listeners.push(f); }
let shown = null;
function menuLines() { const l = lines(); shown = JSON.stringify(l); return l; } // (tray.js: every menu built from them)
function check() {
  if (!S.store) return;
  const now = JSON.stringify(lines());
  if (now === shown) return;
  shown = now;
  for (const f of listeners) { try { f(); } catch (e) { console.error(e); } }
}
onNotesChanged(check);

function save(list) {
  S.store.settings.quickNotes = cleanQuickNotes(list, (id) => !!S.store.get(id));
  S.store.saveSettings();
  notifyList(); // the list's right-click shows Add / Remove
  check();
}
// on / off. Adding refuses a note gone or its lock hides, and one more than QUICK_MAX. true = it is in Quick open now
function setQuick(id, on) {
  const n = S.store.get(id);
  if (!on) { if (isQuick(id)) save(ids().filter((x) => x !== id)); return false; }
  if (isQuick(id)) return true;
  if (!n || n.deletedAt || hiddenInList(n) || isFull()) return false;
  save([...ids(), id]);
  return true;
}
// taken off a menu outside CosmoNotes (Windows: "Remove from this list" in the taskbar's list): off Quick open too
function dropQuick(gone) {
  const out = new Set(gone);
  if (ids().some((id) => out.has(id))) save(ids().filter((id) => !out.has(id)));
}
// a line picked: the note opens (comes up if open), as from its card
function openQuick(id) { return isQuick(id) ? openNote(id) : null; }

module.exports = { OPEN_ARG, check, dropQuick, isFull, isQuick, labelOf, lines, menuLines, noteArg, onQuickChange, openQuick, setQuick };
