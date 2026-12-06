'use strict';
// 1.4.1 (the owner's wish): reminders, main's side. src/reminders.js has the rules (times, repeats, Snooze, Done, hiding);
// this file keeps the one clock and does what a reminder does to windows. Rules that aren't obvious from the code:
// - One timer, set for the next reminder of any note (at most a minute ahead, so a PC that slept catches up within a
//   minute; waking also checks at once). A reminder over a minute late says "Missed at …" (src/reminders.js LATE), and a
//   repeat that missed several times goes off once (ring).
// - Going off: the note's window opens (or comes up where it is) without taking the keyboard, on top of other windows
//   while it rings (note-state.js applyState), and the taskbar button flashes. A window that isn't open yet appears where
//   it was if that is on the monitor with the mouse, else in that monitor's top-right corner. The window plays the sound
//   (remind:ring, or `ring` in note:get while it was still loading) and shows Snooze / Done (src/note/remind.js).
// - The panic button's notes stay closed while it keeps them (settings.panicClosed): their reminder still rings, and shows
//   when they are opened again.
// - Surprises (1.4.41): a reminder with `surprise` never leaves main until it goes off (REMIND.shown in viewOf, list:get,
//   list:remind-*), so no window and no setting can show it; setReminders keeps them (the windows never had them).
//   Going off ends the surprise (REMIND.ring). There is no way to see, change or cancel one before (the owner's pick).
// - Hiding: a note hides (its window closes, the list leaves it out unless Settings → Reminders shows them) while one of its
//   reminders has "hide" on and none is ringing (src/reminders.js hiddenNow).
// - A locked note its lock hides: nothing of it changes (1.3.28), except Snooze and Done on a reminder that doesn't ask for
//   the PIN (`unlock` off: the owner's pick). Its messages are secret (constants.js SECRET): its window gets them only
//   once unlocked, the list only through list:remind-get, and never for a note hidden in the list.
// - 1.4.55 (the owner's wish): reminders of their own, with no note (S.store.solos, reminders.json). The same clock rings
//   them; they go off in one small pop-up (main/ring-window.js) with Snooze / Done, and live in the list's Reminders view.
//   Done makes a one-off past (Past 30 days in the list, then it goes: src/reminders.js soloDone). A surprise never leaves
//   main until it goes off. A locked one keeps its message behind the PIN (sealed on disk by crypt.js): the list gets it
//   after Unlock all, or once for one change after the PIN (solo:get); the pop-up after the PIN is typed in it. Snooze and
//   Done never need the PIN; changing, deleting or unlocking one does.
const { ipcMain, powerMonitor, screen } = require('electron');
const REMIND = require('../src/reminders');
const { DEFAULT_H, DEFAULT_W } = require('./constants');
const { checkPassword, isLocked, viewOf } = require('./locks');
const { notifyList } = require('./list-notify');
const { applyState, raised } = require('./note-state');
const { senderNote } = require('./ipc-common');
const { hiddenInList, pushLook } = require('./list-visibility');
const { closeNoteWindow, openNoteWindow, unrollWin } = require('./note-window');
const ring = require('./ring-window');
const { S, wins } = require('./state');

let timer = null;
const live = () => S.store.all().filter((n) => !n.deletedAt);
const panicked = (n) => (S.store.settings.panicClosed || []).includes(n.id);

// ------------------------------------------------------------------ the clock
function arm() {
  clearTimeout(timer);
  timer = null;
  let next = Infinity;
  for (const n of live()) for (const r of n.reminders) next = Math.min(next, REMIND.dueAt(r));
  for (const r of S.store.solos) next = Math.min(next, REMIND.soloDue(r)); // 1.4.55
  if (!Number.isFinite(next)) return;
  timer = setTimeout(() => check(), Math.min(60e3, Math.max(50, next - Date.now())));
}
// everything due by `now` goes off
function check(now = Date.now()) {
  for (const n of live()) {
    const rang = [];
    const list = n.reminders.map((r) => {
      if (REMIND.dueAt(r) > now) return r;
      rang.push(r.id);
      return REMIND.ring(r, now);
    });
    if (!rang.length) continue;
    S.store.update(n.id, { reminders: list });
    popUp(S.store.get(n.id), rang);
  }
  // 1.4.55: reminders of their own go off in the pop-up; past ones older than 30 days go
  const rang = [];
  S.store.solos = S.store.solos.map((r) => {
    if (REMIND.soloDue(r) > now) return r;
    rang.push(r.id);
    return REMIND.ring(r, now);
  });
  if (rang.length) S.store.saveSolos();
  S.store.pruneSolos(now);
  if (rang.length) showRing(rang);
  notifyList();
  arm();
}

// ------------------------------------------------------------------ going off
// where a note that isn't open appears: where it was, if that is on the monitor with the mouse; else its top-right corner
function placeForRing(n) {
  const a = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  const b = n.bounds;
  const w = Math.min(b ? b.width : DEFAULT_W, a.width - 32);
  const h = Math.min(b ? b.height : DEFAULT_H, a.height - 32);
  const cx = b ? b.x + b.width / 2 : NaN;
  const cy = b ? b.y + 17 : NaN; // its top bar
  if (cx >= a.x && cx < a.x + a.width && cy >= a.y && cy < a.y + a.height) return;
  n.bounds = { x: a.x + a.width - w - 16, y: a.y + 16, width: w, height: h };
}
// open or bring up the note's window; `ids` = the reminders that just went off (they play their sound), `quiet` = none
function popUp(n, ids = [], { quiet = false } = {}) {
  if (!n || n.deletedAt || panicked(n)) return;
  let win = wins.get(n.id);
  if (!win || win.isDestroyed()) {
    placeForRing(n);
    n.open = true;
    S.store.save(n.id);
    win = openNoteWindow(n, { focus: false });
  } else {
    if (win.isMinimized()) win.restore();
    if (n.rolled) unrollWin(win, n);
    win.showInactive();
    win.moveTop();
    raised(win); // 1.4.2: and stays above the other pinned notes
  }
  applyState(win, n); // on top while it rings
  if (typeof win.flashFrame === 'function') win.flashFrame(true);
  if (!quiet && ids.length) {
    // a window still loading asks for them in note:get (ipc-notes.js); one that is there hears it now
    if (win.ringLoaded) win.webContents.send('remind:ring', ids);
    else win.ringIds = [...(win.ringIds || []), ...ids];
  }
  pushLook(n.id);
}
// after a change: a note a reminder hides closes its window; one that stopped ringing goes back to how it was
function settle(n) {
  const win = wins.get(n.id);
  if (REMIND.hiddenNow(n.reminders)) { if (win && !win.isDestroyed()) closeNoteWindow(n.id); return; }
  if (!win || win.isDestroyed()) return;
  if (!REMIND.ringing(n.reminders).length && typeof win.flashFrame === 'function') win.flashFrame(false);
  pushLook(n.id);
}

// ------------------------------------------------------------------ changes
// the reminders a window's editor sends: what it may set (time, repeat, sound, hide, unlock); a reminder whose time and
// repeat are the same as before keeps its state (ringing, snoozed, how many times it went off), a new time starts again
// 1.4.41: no window knows the surprises (they never left main, REMIND.shown), so they stay as they are, with their messages
function setReminders(n, list, msgs) {
  const old = new Map(n.reminders.map((r) => [r.id, r]));
  const secret = n.reminders.filter((r) => r.surprise);
  const out = [];
  for (const x of Array.isArray(list) ? list.slice(0, REMIND.MAX - secret.length) : []) {
    const c = REMIND.cleanOne(x && { id: x.id, start: x.start, at: x.start, repeat: x.repeat, sound: x.sound, hide: x.hide, unlock: x.unlock, surprise: x.surprise });
    if (!c || out.some((r) => r.id === c.id) || secret.some((r) => r.id === c.id)) continue;
    const was = old.get(c.id);
    if (was && was.start === c.start && JSON.stringify(was.repeat) === JSON.stringify(c.repeat)) out.push({ ...was, sound: c.sound, hide: c.hide, unlock: c.unlock, surprise: c.surprise && !was.firing });
    else out.push({ ...c, at: REMIND.firstAt(c) });
  }
  out.push(...secret);
  const kept = {};
  for (const r of secret) if (n.remindMsg && n.remindMsg[r.id]) kept[r.id] = n.remindMsg[r.id];
  S.store.update(n.id, { reminders: out, remindMsg: REMIND.cleanMsgs({ ...(msgs && typeof msgs === 'object' ? msgs : {}), ...kept }, out) });
  const cur = S.store.get(n.id);
  arm();
  check(); // one picked for a time that has passed goes off now
  settle(cur);
  notifyList();
  return cur;
}
// Snooze (mins: minutes or 'tomorrow') or Done on a reminder that is ringing
function act(n, id, what, mins) {
  const r = n.reminders.find((x) => x.id === id);
  if (!r || !r.firing) return false;
  const now = Date.now();
  const next = what === 'snooze' ? REMIND.snooze(r, mins, now) : what === 'done' ? REMIND.done(r) : r;
  if (next === r) return false;
  S.store.update(n.id, { reminders: n.reminders.map((x) => (x.id === id ? next : x)).filter(Boolean) });
  const cur = S.store.get(n.id);
  arm();
  settle(cur);
  notifyList();
  return true;
}

// ------------------------------------------------------------------ 1.4.55: reminders of their own
// what the pop-up shows: every one that rings, the soonest first (a locked one's message once the PIN was typed in it)
function showRing(ids = []) {
  const w = ring.ringWin();
  const open = !!(w && w.revealed);
  const items = S.store.solos.filter((r) => r.firing).sort((a, b) => (a.firedAt || 0) - (b.firedAt || 0)).map((r) => REMIND.soloSeen(r, open));
  const st = S.store.settings;
  ring.show({ items, settings: { remindSound: st.remindSound, remindVolume: st.remindVolume, lockKind: st.lockKind || 'pin' } }, ids);
}
// after any change: the clock, the pop-up, the list
function solosChanged() {
  arm();
  showRing();
  notifyList();
}
// ones the list may change once (after the PIN, solo:get): a locked one isn't changed, deleted or unlocked without it
const listMay = new Set();
const mayChange = (r) => !r.locked || (!r.enc && (S.listUnlockedAll || listMay.has(r.id)));
const hasPin = () => !!S.store.settings.lock;
// what the list's panel sends: [{ id, start, repeat, sound, surprise, locked, msg }]. One whose time and repeat are as
// they were keeps its state (ringing, how often it went off); a new time starts again (and a past one is a reminder again)
function setSolos(list) {
  const out = [];
  for (const x of Array.isArray(list) ? list.slice(0, 50) : []) {
    if (!x || typeof x !== 'object') continue;
    const was = S.store.solo(String(x.id));
    if (was && (was.surprise || !mayChange(was))) continue; // a surprise never came out of main; a locked one needs the PIN
    const c = REMIND.cleanSolo({ id: was ? was.id : REMIND.newId(), start: x.start, at: x.start, repeat: x.repeat, sound: x.sound, surprise: x.surprise,
      msg: x.msg, locked: !!x.locked && hasPin(), createdAt: was ? was.createdAt : Date.now() });
    if (!c) continue;
    let r;
    if (was && !was.doneAt && was.start === c.start && JSON.stringify(was.repeat) === JSON.stringify(c.repeat)) {
      r = { ...was, sound: c.sound, surprise: c.surprise && !was.firing, msg: c.msg, locked: c.locked };
    } else r = { ...c, at: REMIND.firstAt(c) };
    const saved = S.store.putSolo(r);
    if (saved) out.push(saved);
    if (was) listMay.delete(was.id);
  }
  solosChanged();
  check(); // one picked for a time that has passed goes off now
  return out;
}
// Snooze (mins) or Done on one that rings (the pop-up, the list); Done on one that waits (the list): a repeat skips this
// time, a one-off becomes past
function actSolo(id, what, mins) {
  const r = S.store.solo(String(id));
  if (!r || r.doneAt || r.surprise) return false;
  const now = Date.now();
  let next = null;
  if (what === 'snooze' && r.firing) next = REMIND.snooze(r, mins, now);
  else if (what === 'done') next = r.firing ? REMIND.soloDone(r, now) : r.repeat && r.at !== null ? { ...REMIND.ring(r, now), firing: false, firedAt: null, late: false } : REMIND.soloDone(r, now);
  if (!next) return false;
  S.store.putSolo(next);
  solosChanged();
  return true;
}
const seen = (r) => REMIND.soloSeen(r, S.listUnlockedAll || listMay.has(r.id));

function registerRemindIpc() {
  // the note's own window: a note its lock hides can't be changed from it
  ipcMain.handle('remind:set', (e, list, msgs) => {
    const { win, note } = senderNote(e);
    if (!note) return null;
    if (isLocked(note) && !win.revealed) return { error: 'hidden' };
    return viewOf(setReminders(note, list, msgs), win);
  });
  // Snooze / Done in the window: a hidden locked note only when that reminder doesn't ask to unlock first
  ipcMain.handle('remind:act', (e, id, what, mins) => {
    const { win, note } = senderNote(e);
    if (!note) return false;
    const r = note.reminders.find((x) => x.id === id);
    if (!r || (isLocked(note) && !win.revealed && r.unlock)) return false;
    return act(note, id, what, mins);
  });
  // the notes list's editor (right-click → Reminders…, a card's clock): never for a note its lock hides in the list
  ipcMain.handle('list:remind-get', (e, id) => {
    const n = S.store.get(String(id));
    if (!n || n.deletedAt || hiddenInList(n)) return null;
    const shown = REMIND.shown(n.reminders); // 1.4.41: never a surprise
    return { reminders: shown, msgs: REMIND.cleanMsgs(n.remindMsg, shown), locked: isLocked(n) };
  });
  ipcMain.handle('list:remind-set', (e, id, list, msgs) => {
    const n = S.store.get(String(id));
    if (!n || n.deletedAt || hiddenInList(n)) return null;
    const cur = setReminders(n, list, msgs);
    const shown = REMIND.shown(cur.reminders);
    return { reminders: shown, msgs: REMIND.cleanMsgs(cur.remindMsg, shown), locked: isLocked(cur) };
  });

  // ---- 1.4.55: reminders of their own, from the list (its panel, a card's menu). Never a surprise.
  // one, to change it: a locked one only after Unlock all, or with the PIN ({ error: 'pin' } asks for it); that opens it
  // for one change
  ipcMain.handle('solo:get', async (e, id, pw) => {
    const r = S.store.solo(String(id));
    if (!r || r.surprise) return null;
    if (r.locked && !(S.listUnlockedAll && !r.enc)) {
      if (typeof pw !== 'string' || !pw) return { error: 'pin' };
      if (!(await checkPassword(pw))) return { error: 'pin', wrong: true };
      const cur = S.store.solo(r.id); // (the PIN opened it: crypt.js openAll)
      if (!cur || cur.enc) return { error: 'pin', wrong: true };
      listMay.add(cur.id);
      notifyList();
    }
    return { item: seen(S.store.solo(r.id)) };
  });
  ipcMain.handle('solo:set', (e, list) => ({ items: setSolos(list).filter((r) => !r.surprise).map(seen) })); // (a surprise stays here)
  ipcMain.handle('solo:act', (e, id, what, mins) => actSolo(id, what, mins));
  // delete one: a locked one with the PIN (or after Unlock all / solo:get)
  ipcMain.handle('solo:remove', async (e, id, pw) => {
    const r = S.store.solo(String(id));
    if (!r || r.surprise) return false;
    if (!mayChange(r) && !(typeof pw === 'string' && pw && (await checkPassword(pw)))) return { error: 'pin' };
    listMay.delete(r.id);
    S.store.removeSolo(r.id);
    solosChanged();
    return true;
  });
  // lock one (a PIN must be set first: the list asks for one), or remove its lock (with the PIN)
  ipcMain.handle('solo:lock', async (e, id, on, pw) => {
    const r = S.store.solo(String(id));
    if (!r || r.surprise) return false;
    if (on) {
      if (!hasPin()) return { error: 'nopin' };
      S.store.putSolo({ ...r, locked: true });
    } else {
      if (!r.locked) return true;
      if (!(typeof pw === 'string' && pw && (await checkPassword(pw))) && !mayChange(r)) return { error: 'pin' };
      const cur = S.store.solo(r.id);
      if (cur.enc) return { error: 'pin' }; // still sealed: never written open without its message
      S.store.putSolo({ ...cur, locked: false });
      listMay.delete(r.id);
    }
    solosChanged();
    return true;
  });
  // ---- the pop-up (main/ring-window.js)
  ipcMain.handle('ring:get', () => ring.take());
  ipcMain.handle('ring:act', (e, id, what, mins) => {
    const r = S.store.solo(String(id));
    return !!r && r.firing && actSolo(r.id, what, mins);
  });
  // the PIN typed in the pop-up: its locked ones show their messages (while it is open)
  ipcMain.handle('ring:unlock', async (e, pw) => {
    const w = ring.ringWin();
    if (!w || typeof pw !== 'string' || !pw || !(await checkPassword(pw))) return false;
    w.revealed = true;
    showRing();
    notifyList(); // (the PIN opened what was sealed)
    return true;
  });
  ipcMain.on('ring:size', (e, h) => ring.fit(h));
}

// at start: what went off while CosmoNotes was closed rings now; what was still ringing when it quit comes back quietly
function startReminders() {
  // 1.4.43: a note back from the Bin (Restore, Undo, a backup) re-arms the clock: one that passed while it was there rings
  // now, as missed (store.js restore is the one way back, so no caller can forget it)
  S.store.onRestored = () => arm();
  for (const n of live()) if (REMIND.ringing(n.reminders).length) popUp(n, [], { quiet: true });
  if (S.store.solos.some((r) => r.firing)) showRing(); // 1.4.55: still ringing when it quit: the pop-up, quietly
  check();
  if (powerMonitor && typeof powerMonitor.on === 'function') {
    powerMonitor.on('resume', () => check());
    powerMonitor.on('unlock-screen', () => check());
  }
}
module.exports = { actSolo, arm, check, popUp, registerRemindIpc, setReminders, setSolos, startReminders };
