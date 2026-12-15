'use strict';
// 1.4.9 (the owner's wish): Undo / Redo for moves in the notes list (Ctrl+Z / Ctrl+Y there).
// A move is anything that changes where notes and groups sit: dragging into a group or up a level, Move out, Paste,
// making a group from several, Ungroup. `recorded(label, fn)` runs the change and keeps what moved: for each note
// ('n:id') and group ('g:id') whose place changed, where it was and where it went (a group id or null = top level),
// plus a copy of every group on those paths, so a group Ungroup removed can come back with its own id, look and lock
// (store.js `restoreGroup`). 1.4.87: an emptied group stays (only Delete group and Ungroup take one away), so a step
// keeps the groups it made (`made`: New group, a note dropped on a note, a group from several) and the ones it took away
// (`gone`: Ungroup): Undo takes away the made ones while nothing is in them and brings the gone ones back; Redo the
// other way round.
// Undo puts everything back where it was, Redo where it went. Things that are gone (deleted for good) stay where they
// are, and nothing goes into a group a lock hides (1.3.28); a locked note or group itself moves back like any other
// (1.4.82, the owner's wish: only where it sits changes). The history lives in memory only: it starts empty each time
// CosmoNotes starts.
// Paste of copies (`recordCopy`) is a step too, so Ctrl+Z after it never undoes an older move instead: Undo moves the
// copies to the Bin (never deleted: the Bin keeps them; a locked copy stays, since locked notes can't be binned), and the
// copied groups with them (1.4.87: store.js trashGroup; an empty one is gone at once), and Redo brings them back.
// 1.5.19: a step also keeps where the cards sat (`spots`: settings.listSpots of the places it touched), since a move
// changes that too: a group made on a note takes the note's spot, and a card that comes in pushes the others on. Undo and
// Redo put that layout back and keep the one they replace for the way back (`relayout`). What was placed by hand in the
// meantime (`hand`) stays where it was put.
const { notifyList } = require('./list-notify');
const { groupShut, hiddenInList, hideNewlyLocked } = require('./list-visibility');
const { cleanListSpots } = require('../store');
const { S, wins } = require('./state');

const LIMIT = 50;
const undos = [];
const redos = [];

// where every note and group sits now: 'n:id' / 'g:id' → group id or null (notes in the Bin too: they keep their group)
function places() {
  const m = new Map();
  for (const n of S.store.all()) m.set(`n:${n.id}`, n.groupId || null);
  for (const g of S.store.groups.values()) m.set(`g:${g.id}`, g.parentId || null);
  return m;
}
// copies of group `id` and the groups around it, from `groups` (a Map of id → group), into `out`
function copyChain(id, groups, out) {
  for (let cur = id; cur && groups.has(cur) && !out[cur]; cur = groups.get(cur).parentId) out[cur] = { ...groups.get(cur) };
}

// ---- where the cards sit (settings.listSpots; its places are replaced whole, never changed in place, so a step can hold
// on to them as they are)
const spotsNow = (places) => Object.fromEntries([...new Set(places)].map((p) => [p, (S.store.settings.listSpots || {})[p] || {}]));
const placeOf = (gid) => gid || 'top';
// a card dropped by hand (main/ipc-settings.js): every card it moved stays there, whatever Undo / Redo puts back
function placedByHand(was, now) {
  for (const place of Object.keys(now)) {
    const old = (was || {})[place] || {};
    for (const [k, s] of Object.entries(now[place])) {
      if (old[k] && old[k][0] === s[0] && old[k][1] === s[1]) continue;
      for (const step of [...undos, ...redos]) step.hand.add(`${place}|${k}`);
    }
  }
}
// one place: the cards placed by hand stay, the others go back to `back`. A spot taken by hand meanwhile: the next free
// one. A card `back` doesn't know (a new note) keeps its spot, or has none when it is taken: the list puts it first then
function mergeSpots(back, now, byHand) {
  const out = {};
  const taken = new Set();
  const free = (s) => !taken.has(`${s[0]},${s[1]}`);
  const put = (k, s) => { out[k] = s; taken.add(`${s[0]},${s[1]}`); };
  const cols = 1 + Math.max(0, ...[...Object.values(back), ...Object.values(now)].map((s) => s[0]));
  for (const [k, s] of Object.entries(now)) if (byHand(k)) put(k, s);
  const late = [];
  for (const [k, s] of Object.entries(back)) if (!out[k]) { if (free(s)) put(k, s); else late.push([k, s]); }
  for (const [k, s] of late) {
    let i = s[1] * cols + s[0];
    while (!free([i % cols, Math.floor(i / cols)])) i++;
    put(k, [i % cols, Math.floor(i / cols)]);
  }
  for (const [k, s] of Object.entries(now)) if (!out[k] && !back[k] && free(s)) put(k, s);
  return out;
}
function relayout(step) {
  const now = spotsNow(Object.keys(step.spots));
  const all = { ...(S.store.settings.listSpots || {}) };
  for (const place of Object.keys(now)) all[place] = mergeSpots(step.spots[place], now[place], (k) => step.hand.has(`${place}|${k}`));
  const has = (k) => (k[0] === 'n' ? !!S.store.get(k.slice(2)) : S.store.groups.has(k.slice(2)));
  S.store.settings.listSpots = cleanListSpots(all, has, (id) => S.store.groups.has(id));
  S.store.saveSettings();
  step.spots = now;
  step.hand = new Set();
}

function push(step) {
  step.hand = new Set();
  undos.push(step);
  if (undos.length > LIMIT) undos.shift();
  redos.length = 0;
}
// the notes a paste of copies made (ids), and the groups (ids, parents before the groups inside them)
function recordCopy(label, made, madeGroups = []) {
  const groups = {};
  for (const id of madeGroups) if (S.store.groups.has(id)) groups[id] = { ...S.store.groups.get(id) };
  // (the list hears about the copies after this, so the cards still sit where they did)
  const spots = spotsNow([...made.map((id) => placeOf(S.store.get(id)?.groupId)), ...madeGroups.map((id) => placeOf(S.store.groups.get(id)?.parentId))]);
  if (made.length || madeGroups.length) push({ label, copies: [...made], made: [...madeGroups], groups, spots });
}

function recorded(label, fn) {
  const before = places();
  const spotsBefore = S.store.settings.listSpots || {};
  const groupsBefore = new Map([...S.store.groups].map(([id, g]) => [id, { ...g }]));
  const result = fn();
  const after = places();
  const moves = [];
  for (const [k, to] of after) if (before.has(k) && before.get(k) !== to) moves.push({ k, from: before.get(k), to });
  const made = [...S.store.groups.keys()].filter((id) => !groupsBefore.has(id)); // 1.4.87: groups this step made
  const gone = [...groupsBefore.keys()].filter((id) => !S.store.groups.has(id)); // and took away
  if (moves.length || made.length || gone.length) {
    const groups = {};
    for (const m of moves) {
      copyChain(m.from, groupsBefore, groups);
      copyChain(m.to, S.store.groups, groups);
      if (m.k[0] === 'g') copyChain(m.k.slice(2), groupsBefore, groups);
    }
    for (const id of made) copyChain(id, S.store.groups, groups);
    for (const id of gone) copyChain(id, groupsBefore, groups);
    // the places whose cards this step changed: where things came from and went to, and around the groups made or gone
    const touched = new Set(moves.flatMap((m) => [placeOf(m.from), placeOf(m.to)]));
    for (const id of [...made, ...gone]) { touched.add(id); touched.add(placeOf(groups[id] && groups[id].parentId)); }
    push({ label, moves, groups, made, gone, spots: Object.fromEntries([...touched].map((p) => [p, spotsBefore[p] || {}])) });
  }
  return result;
}

// bring back group `id` (and the ones around it) if a move took it away; false = it can't be there
function ensureGroup(id, step) {
  if (!id) return true;
  if (S.store.groups.has(id)) return true;
  const copy = step.groups[id];
  if (!copy) return false;
  if (copy.parentId) ensureGroup(copy.parentId, step);
  return !!S.store.restoreGroup(copy);
}

// copies: to the Bin (back = true) or back from it
function replayCopies(step, back) {
  let moved = 0;
  let kept = 0;
  const made = step.made || [];
  if (!back) for (const id of made) ensureGroup(id, step); // the copied groups first, so their notes have a place
  for (const id of step.copies) {
    const n = S.store.get(id);
    if (!n || hiddenInList(n) || n.locked || !!n.deletedAt === back) { kept++; continue; }
    if (back) {
      const win = wins.get(id);
      S.store.trash(id);
      if (win && !win.isDestroyed()) win.close();
    } else S.store.restore(id);
    moved++;
  }
  // the copied groups go to the Bin with their notes (the outermost ones; a group still holding a locked copy stays)
  if (back) for (const id of made) if (S.store.groups.has(id) && !made.includes(S.store.groups.get(id).parentId) && !S.store.notesInTree(id).length) S.store.trashGroup(id);
  if (!back) for (const id of made) S.store.reviveGroups(id); // an empty copied group too
  relayout(step);
  notifyList();
  return { label: step.label, moved, kept };
}

// put everything of `step` where it was (back = true) or where it went
function replay(step, back) {
  if (step.copies) return replayCopies(step, back);
  let moved = 0;
  let kept = 0;
  const appear = (back ? step.gone : step.made) || []; // groups to bring back first, so things have a place
  const vanish = (back ? step.made : step.gone) || []; // and to take away again after
  for (const id of appear) ensureGroup(id, step);
  for (const m of step.moves) {
    const id = m.k.slice(2);
    const want = back ? m.from : m.to;
    const isGroup = m.k[0] === 'g';
    const thing = isGroup ? (S.store.groups.has(id) || step.groups[id]) : S.store.get(id);
    if (!thing) { kept++; continue; }
    const around = isGroup ? (S.store.groups.get(id) || {}).parentId : thing.groupId; // inside a group a lock hides: it stays
    if (around && S.store.groups.has(around) && groupShut(around)) { kept++; continue; }
    if (!ensureGroup(want, step) || groupShut(want)) { kept++; continue; }
    if (isGroup) {
      if (!ensureGroup(id, step) || !S.store.setParent(id, want)) { kept++; continue; }
    } else if ((S.store.get(id).groupId || null) !== want) S.store.setGroup(id, want);
    moved++;
  }
  if (vanish.length) S.store.dropEmptyGroups(vanish); // only while nothing is in them
  relayout(step);
  hideNewlyLocked();
  notifyList();
  return { label: step.label, moved, kept };
}

function undoMove() {
  const step = undos.pop();
  if (!step) return null;
  redos.push(step);
  return replay(step, true);
}
function redoMove() {
  const step = redos.pop();
  if (!step) return null;
  undos.push(step);
  return replay(step, false);
}
// what Undo / Redo would do now (the list shows it), null = nothing
const moveHistory = () => ({ undo: undos.length ? undos[undos.length - 1].label : null, redo: redos.length ? redos[redos.length - 1].label : null });

module.exports = { recorded, recordCopy, placedByHand, undoMove, redoMove, moveHistory };
