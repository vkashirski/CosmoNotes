'use strict';
// 1.4.5: app pins. Right-click a note's pin: a list of the open apps (and their workspaces / files) to tick. A note
// pinned over apps (note.pinApps, store.js cleanPinApps) mirrors its app (the owner's wish):
// - one of its apps is in front: the note is on top, like any pinned note ('top');
// - its app is open but another app is in front: the note stays on screen, but just above its app's window instead of
//   on top of everything (win.appBehind: not always-on-top, moveAbove the app's window), so the app in front covers it
//   like it covers the app ('behind');
// - its app is minimised or closed (no window of it in the list): the note is minimised ('hide'), and comes back when
//   the app (or that workspace) opens again. 1.4.28 (the owner's wish): minimised (win.minimize, win.appHidden), so it
//   stays in the taskbar and a click there brings it back; before, win.hide() took it off the taskbar, as if closed.
//   Never closed: `open` stays true.
//
// Which windows are open: Electron's desktopCapturer lists the top-level windows with their titles, front to back
// (Windows' EnumWindows order; WebRTC, which makes the list, leaves out minimised and hidden windows). Our own windows
// (the notes are always on top, so they come first) are skipped by their handle; the first one left is the app in front.
// 1.4.68: which app a window belongs to is its PROGRAM (ms-teams, Code, EXCEL), not its title: every app writes its title
// its own way (Teams' titles didn't split as 1.4.47 expected), so no title rule fits them all. PowerShell tells it
// (readMainWindows; signed by Microsoft, nothing compiled, so Smart App Control allows it). It takes about half a second,
// so it runs only when a window we haven't asked about shows up (programOf), and the answer is kept per window.
// 1.4.88: it asks for EVERY window in the list, by its handle (UI Automation's ProcessId), not only each program's main
// window (Get-Process's MainWindowHandle is one window per program). Before, a second VS Code window was known only by
// a title ending like its main window's, so VS Code windows whose titles don't end in "Visual Studio Code" (a custom
// window.title) each showed as an app of its own, named after its folder. Where UI Automation can't be loaded
// (Constrained Language Mode), the main windows are all there is, and the title ending is the fallback (tails; the
// title comes with the answer, so it works while that main window is minimised).
// UWP apps' windows belong to ApplicationFrameHost, which is not the app: those are read from their titles.
// The title gives only the part under the app (the chat, folder or file: windowOf); a title that doesn't split is one
// part. A window whose program is unknown (PowerShell failed, or no main window seen yet) is read from its title alone,
// as before 1.4.68 (parseTitle), and so is a rule saved before (no `exe`). Browsers get no parts (the tab changes).
// Not confirmed on a real PC yet: the order of the list, that minimised windows are left out, and its cost. If the list
// can't be read (an error, or it takes over SLOW_MS), every note shows on top: a broken check must never make notes vanish.
// The clock (a check every POLL_MS) runs only while a note is pinned over apps AND the focus is in another app (1.4.7):
// reading the list is costly enough that moving a note hitched twice a second (seen on the owner's PC). While one of our
// windows has the focus, the app in front is ours and no other app can come in front until the focus leaves, so there is
// nothing to read; when it leaves, a check runs at once (focusMoved).
//
// Coming and going is animated (animate: it fades in while dropping into place, and fades out rising, then minimises).
// Brought back from the taskbar while its app is still away (restored): it shows, on top, until the focus leaves it.
// On top anyway: a note whose window has the focus (you are ticking its list), one opened from the list or brought to
// front (win.peek: until another window comes in front), one whose reminder rings. One minimised with its own button
// is left alone.
const { app, BrowserWindow, desktopCapturer } = require('electron');
const childProcess = require('child_process');
const REMIND = require('../src/reminders');
const { showInk } = require('./ink-window');
const { applyState } = require('./note-state');
const { S, wins } = require('./state');
const OS = require('./os');

const POLL_MS = 500;
const SLOW_MS = 3000;

// ------------------------------------------------------------------ window titles
const ZERO_WIDTH = /[​-‍⁠﻿]/g; // Edge writes "Microsoft​ Edge"
const SEP = /\s+[-–—|]\s+/; // " - ", " – ", " — "; 1.4.47: " | " too (Teams: "Chat | Ann Lee | Microsoft Teams")
const BROWSERS = /^(google chrome|chrome|chromium|microsoft edge|edge|mozilla firefox|firefox|brave|opera|opera gx|vivaldi|arc|tor browser|zen browser|waterfox|librewolf)$/i;
// "● index.html - ShopWebsite - Visual Studio Code" → { app: 'Visual Studio Code', part: 'ShopWebsite', segs: ['index.html', 'ShopWebsite'] }
// part: the one before the app (3+ parts: file - folder - app), or the first of two (file - app); segs: every part but the app
function parseTitle(title) {
  const t = String(title || '').replace(ZERO_WIDTH, '').replace(/\s+/g, ' ').trim();
  if (!t) return null;
  const segs = t.split(SEP).map((s) => s.replace(/^[●•*]\s*/, '').trim()).filter(Boolean);
  if (!segs.length) return null;
  const app = segs.pop().slice(0, 80);
  const rest = BROWSERS.test(app) ? [] : segs.map((s) => s.slice(0, 120));
  return { app, part: rest.length ? rest[rest.length - 1] : null, segs: rest };
}
const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
const BROWSER_EXES = /^(chrome|chromium|msedge|firefox|brave|opera|vivaldi|arc|tor|zen|waterfox|librewolf)$/i;
const clean = (t) => String(t || '').replace(ZERO_WIDTH, '').replace(/\s+/g, ' ').trim();
// a window of a known program: its parts are the title's, without the app's own name at the end. A title that doesn't
// split is one part (Remote Desktop: "DevHealthRoster"), unless it is just the app's name.
function windowOf(title, prog) {
  const t = clean(title);
  const browser = BROWSER_EXES.test(prog.exe) || BROWSERS.test(prog.name);
  let segs = t.split(SEP).map((s) => s.replace(/^[●•*]\s*/, '').trim()).filter(Boolean);
  if (segs.length > 1) segs.pop();
  else if (segs.length === 1 && same(segs[0], prog.name)) segs = [];
  segs = browser ? [] : segs.map((s) => s.slice(0, 120));
  return { exe: prog.exe, app: prog.name, part: segs.length ? segs[segs.length - 1] : null, segs, title: t.slice(0, 240) };
}
// a rule of note.pinApps ({ app, part, exe? }) and a window (windowOf / parseTitle). With `exe` (1.4.68): that program,
// and the part anywhere in its title (or the whole title). Without (saved before, or the program wasn't known): by title.
function matches(rule, w) {
  if (!w) return false;
  const partOk = (segs, title) => !rule.part || segs.some((s) => same(s, rule.part)) || (!!title && same(title, rule.part));
  if (rule.exe) return !!w.exe && same(rule.exe, w.exe) && partOk(w.segs, w.title);
  const t = w.t || w; // (a window's title read alone; parseTitle's result itself in the tests)
  if (same(rule.app, t.app) && partOk(t.segs)) return true;
  return !!w.exe && same(rule.app, w.app) && partOk(w.segs, w.title);
}
// 1.5.0: Windows only (main/os.js). On a Mac, reading other apps' windows asks for Screen Recording; on Linux it asks to
// share the screen. There the list of apps is empty (openApps), and a note pinned over apps on Windows (its notes folder
// copied over) is just pinned: on top. Its apps stay saved for Windows.
const appPinned = (n) => OS.isWin() && !!(n && n.pinned && Array.isArray(n.pinApps) && n.pinApps.length);

// ------------------------------------------------------------------ which program a window is (1.4.68)
// readMainWindows(hwnds) → [{ h: '<hwnd>', n: 'ProcessName', d: 'Description', t: 'MainWindowTitle' }]: each program's
// main window (with its title), then each of `hwnds` whose program UI Automation tells (t: ''). (The tests answer via
// child_process.) The handles are digits only (openWindows), written into the script as numbers.
const psScript = (hwnds) => "try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch {}; " +
  "$ps = @{}; foreach ($p in Get-Process) { if ($p.ProcessName -ne 'ApplicationFrameHost') { $ps[$p.Id] = $p } }; " +
  "$out = @(foreach ($p in $ps.Values) { if ($p.MainWindowHandle -ne 0) { [pscustomobject]@{ h = [string]$p.MainWindowHandle; " +
  "n = $p.ProcessName; d = $p.Description; t = $p.MainWindowTitle } } }); " +
  `$hs = @(${hwnds.join(',')}); ` +
  "if ($hs.Count) { try { Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes; foreach ($h in $hs) { try { " +
  "$id = [System.Windows.Automation.AutomationElement]::FromHandle([IntPtr][long]$h).Current.ProcessId; $p = $ps[$id]; " +
  "if ($p) { $out += [pscustomobject]@{ h = [string]$h; n = $p.ProcessName; d = $p.Description; t = '' } } } catch {} } } catch {} }; " +
  "ConvertTo-Json -Compress -InputObject @($out)";
function readMainWindows(hwnds) {
  const hs = [...new Set(hwnds)].filter((h) => /^\d{1,20}$/.test(h));
  return new Promise((res, rej) => {
    childProcess.execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psScript(hs)],
      { windowsHide: true, timeout: SLOW_MS, maxBuffer: 1 << 20 }, (err, out) => {
        if (err) return rej(err);
        try { const j = JSON.parse(String(out).trim() || '[]'); res(Array.isArray(j) ? j : [j]); } catch (e) { rej(e); }
      });
  });
}
const programs = new Map(); // hwnd → { exe, name } (a main window, as Windows said)
const tails = new Map(); // a title's last part, lower case → { exe, name } (learned from main windows)
const asked = new Set(); // every hwnd seen when we last asked: a new one asks again
let asking = null;
async function learnPrograms(wins) {
  if (!wins.some((w) => !asked.has(w.hwnd))) return;
  if (!asking) {
    asking = (async () => {
      for (const w of wins) asked.add(w.hwnd);
      let list;
      try { list = await readMainWindows(wins.map((w) => w.hwnd)); } catch { return; } // can't tell: titles alone, as before
      for (const p of list) {
        const exe = clean(p && p.n).toLowerCase().slice(0, 80);
        if (!p || !p.h || !exe) continue;
        const prog = { exe, name: clean(p.d).slice(0, 80) || clean(p.n).slice(0, 80) };
        programs.set(String(p.h), prog);
        // its title's ending from Windows too (a main window's): the program's other windows are known by it where
        // UI Automation can't tell, even while this one is minimised (out of desktopCapturer's list)
        tails.set(prog.name.toLowerCase(), prog);
        const t = parseTitle(p.t);
        if (t && t.segs.length) tails.set(t.app.toLowerCase(), prog);
      }
    })().finally(() => { asking = null; });
  }
  await asking;
}
// the program of a window: Windows said (UI Automation, or it is its program's main window), or the same title ending
// as a main window of a program
function programOf(hwnd, t) {
  return programs.get(hwnd) || (t && tails.get(t.app.toLowerCase())) || null;
}
function learnTails(wins) {
  if (tails.size > 500) tails.clear();
  for (const w of wins) {
    const p = programs.get(w.hwnd);
    if (!p) continue;
    tails.set(p.name.toLowerCase(), p);
    if (w.t && w.t.segs.length) tails.set(w.t.app.toLowerCase(), p); // (a title that split: its last part is the app)
  }
}

// ------------------------------------------------------------------ the windows that are open, front first
function handleOf(w) {
  try {
    const b = w.getNativeWindowHandle();
    return b.length >= 8 ? b.readBigUInt64LE(0).toString() : String(b.readUInt32LE(0));
  } catch { return null; }
}
function inTime(p) {
  let t = null;
  return Promise.race([p, new Promise((res, rej) => { t = setTimeout(() => rej(new Error('too slow')), SLOW_MS); })]).finally(() => clearTimeout(t));
}
async function openWindows() {
  const list = await inTime(desktopCapturer.getSources({ types: ['window'], thumbnailSize: { width: 0, height: 0 }, fetchWindowIcons: false }));
  const own = new Set(BrowserWindow.getAllWindows().map(handleOf).filter(Boolean));
  const raw = [];
  for (const s of list || []) {
    const hwnd = String(s.id || '').split(':')[1] || '';
    if (own.has(hwnd)) continue;
    const t = parseTitle(s.name);
    if (t) raw.push({ hwnd, name: s.name, t });
  }
  await learnPrograms(raw);
  learnTails(raw);
  // (kept while a window is minimised and out of the list: it comes back without asking again; a long day's worth at most)
  if (asked.size > 2000) { const now = new Set(raw.map((w) => w.hwnd)); for (const h of [...asked]) if (!now.has(h)) { asked.delete(h); programs.delete(h); } }
  return raw.map((w) => {
    const prog = programOf(w.hwnd, w.t);
    return prog ? { hwnd: w.hwnd, t: w.t, ...windowOf(w.name, prog) } : { hwnd: w.hwnd, t: w.t, exe: null, ...w.t, title: clean(w.name).slice(0, 240) };
  });
}
// the pin's list (pin:apps, ipc-notes.js): each open app once, A to Z, with its parts. `exe`: its program (null: known by
// its title only). `was`: how a rule saved before 1.4.68 (no exe) named it, lower case → the part it meant (null = the
// whole app), so the list shows that rule under this app. null: can't tell
async function openApps() {
  if (!OS.isWin()) return []; // 1.5.0: only "Every app" (appPinned)
  let list;
  try { list = await openWindows(); } catch { return null; }
  const by = new Map();
  for (const w of list) {
    const k = w.exe ? `exe:${w.exe}` : `app:${w.app.toLowerCase()}`;
    if (!by.has(k)) by.set(k, { app: w.app, exe: w.exe || null, parts: new Map(), was: {} });
    const a = by.get(k);
    if (w.part) a.parts.set(w.part.toLowerCase(), w.part);
    if (w.exe) {
      // before 1.4.68 the app was the title's last part; a title that didn't split was an app of its own (one window)
      if (w.t.segs.length) a.was[w.t.app.toLowerCase()] = null;
      else if (!same(w.t.app, w.app)) { a.was[w.t.app.toLowerCase()] = w.title; if (!w.part) a.parts.set(w.title.toLowerCase(), w.title); }
    }
  }
  const az = (a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' });
  return [...by.values()].map((x) => ({ app: x.app, exe: x.exe, parts: [...x.parts.values()].sort(az), was: x.was })).sort((a, b) => az(a.app, b.app));
}

// ------------------------------------------------------------------ the watch
let list = []; // the open windows, front first (openWindows)
let front = null; // the one in front (list[0]), or null
let known = false; // a list came back since the watch started
let broken = false; // the last one failed: every note shows
let active = false; // an open note is pinned over apps (sync): the watch is on
let ours = false; // one of our windows has the focus (focusMoved): the clock rests
let timer = null; // the clock: only while active and not ours (setClock)

// how a note shows now: 'top' (on top of everything), { under: window } (just above its app's window), 'hide', or
// null = can't tell yet (leave it as it is). A note not pinned over apps: 'top' (app pins leave it alone)
function stateOf(win, n) {
  if (!appPinned(n) || win.peek || REMIND.ringing(n.reminders).length || broken || win.isFocused()) return 'top';
  if (!known) return null;
  const mine = list.find((w) => n.pinApps.some((r) => matches(r, w)));
  if (!mine) return 'hide';
  return mine === front ? 'top' : { under: mine };
}
const shows = (win, n) => { const st = stateOf(win, n); return st === null ? null : st !== 'hide'; };
// a peek lasts until another window comes in front than the one there when it started
function endPeek(win) {
  if (!win.peek || !known) return;
  const at = front ? front.hwnd : null;
  if (win.peekFrom === undefined) win.peekFrom = at;
  else if (win.peekFrom !== at) { win.peek = false; win.peekFrom = undefined; }
}
// ------------------------------------------------------------------ the animation (the owner's pick B, "Drop in")
// Coming: the window fades in while it drops ANIM.drop px into its place; going: it fades out while it rises, is put
// back while it can't be seen, then minimises (1.4.28). Only its opacity and place change (a window can't scale); its saved place never does (the
// moves end where they started, and rememberBounds skips an unchanged place). A turn the other way mid-way goes on from
// where it is. 0 ms = at once (the tests). A maximised note only fades (moving it would un-maximise it).
const ANIM = { in: 180, out: 130, drop: 10 };
const easeOut = (t) => 1 - (1 - t) ** 3;
const easeIn = (t) => t * t;
function animate(win, n, dir) {
  const prev = win.appAnim;
  if (prev) clearTimeout(prev.timer);
  win.appAnim = null;
  if (win.isDestroyed()) return;
  // coming back from the taskbar (or never shown yet): clear first, then in its place, so its place is known (a
  // minimised window has none to move)
  if (dir === 'in' && !onScreen(win)) {
    win.setOpacity(0);
    win.showInactive(); // (restores a minimised window without taking the focus)
    if (win.isMinimized()) win.restore();
  }
  const home = prev ? prev.home : { x: win.getBounds().x, y: win.getBounds().y };
  const full = n.opacity;
  const move = !win.isMaximized();
  const from = prev ? prev.p : dir === 'in' ? 0 : 1; // 0 = gone (up, clear), 1 = in its place
  const to = dir === 'in' ? 1 : 0;
  const set = (p) => {
    win.setOpacity(full * p);
    if (move) win.setPosition(home.x, Math.round(home.y - ANIM.drop * (1 - p)));
  };
  const done = () => {
    win.appAnim = null;
    if (move) win.setPosition(home.x, home.y);
    if (dir === 'out') minimise(win);
    win.setOpacity(full);
    if (dir === 'in') showInk(win, true);
  };
  if (dir === 'in') set(from); else showInk(win, false);
  const span = Math.abs(to - from) * ANIM[dir];
  if (!span) { done(); return; }
  const a = { home, p: from, timer: null };
  win.appAnim = a;
  const t0 = Date.now();
  const step = () => {
    if (win.isDestroyed() || win.appAnim !== a) return;
    const k = Math.min(1, (Date.now() - t0) / span);
    a.p = from + (to - from) * (dir === 'in' ? easeOut(k) : easeIn(k));
    set(a.p);
    if (k < 1) a.timer = setTimeout(step, 16);
    else done();
  };
  a.timer = setTimeout(step, 16);
}
// on screen: shown and not minimised (Electron's isVisible says nothing of minimised on every system)
const onScreen = (win) => win.isVisible() && !win.isMinimized();
// minimised by app pins (win.appHidden is set first: note-window.js's 'minimize' then leaves it, though it is pinned).
// Only its own button and this may minimise a note (minimizable: false); 'restore' turns it off again.
function minimise(win) {
  win.setMinimizable(true);
  win.minimize();
}
// show / minimise by the app in front (a window still loading is only marked: openNoteWindow minimises it when ready)
function comeIn(win, n) {
  win.appHidden = false;
  if (win.loaded && (!onScreen(win) || win.appAnim)) animate(win, n, 'in');
}
function goAway(win, n) {
  win.appHidden = true;
  if (onScreen(win)) animate(win, n, 'out');
}
// note-window.js 'restore': brought back from the taskbar (or by a reminder, the list…) while app pins had it
// minimised. It shows on top (its window has the focus, or a peek / reminder says so); once its app is still away
// and the focus leaves it, the next check minimises it again. (comeIn clears appHidden before it shows: no-op there.)
function restored(win) {
  if (win.isDestroyed() || !win.appHidden) return;
  win.appHidden = false;
  const n = S.store.get(win.noteId);
  if (!n) return;
  place(win, n, 'top');
  showInk(win, true);
}

// on top of everything, or just above its app's window (applyState reads win.appBehind: note-state.js onTop)
function place(win, n, st) {
  const behind = typeof st === 'object';
  const under = behind ? st.under.hwnd : null;
  if (behind === !!win.appBehind && under === (win.appUnder || null)) return;
  win.appBehind = behind;
  win.appUnder = under;
  applyState(win, n);
  if (behind && win.isVisible()) moveUnder(win);
}
function moveUnder(win) {
  if (!win.appUnder || win.isDestroyed()) return;
  try { win.moveAbove(`window:${win.appUnder}:0`); } catch { /* its app's window is gone: the next check sees it */ }
}
function apply() {
  for (const [id, win] of wins) {
    if (!win || win.isDestroyed() || win.userMin) continue;
    const n = S.store.get(id);
    if (!n) continue;
    endPeek(win);
    const st = stateOf(win, n);
    if (st === null) continue;
    // (a window shown by something else meanwhile, e.g. a reminder's pop-up for a note that stopped ringing, goes too)
    if (st === 'hide') {
      if (!win.appHidden || (onScreen(win) && !win.appAnim)) goAway(win, n);
      continue;
    }
    place(win, n, st);
    if (win.appHidden) { comeIn(win, n); moveUnder(win); }
  }
}
async function read() {
  try {
    list = await openWindows();
    front = list[0] || null;
    known = true;
    broken = false;
  } catch {
    broken = true;
  }
  if (active) apply();
}
// the clock's check: one at a time (a slow list skips a tick)
let inFlight = null;
function poll() {
  if (!inFlight) inFlight = read().finally(() => { inFlight = null; });
  return inFlight;
}
// a check now, after the one running (tests call it instead of waiting for the clock)
async function check() {
  if (inFlight) await inFlight;
  return poll();
}
// the clock ticks only while the watch is on and the focus is in another app (the top of this file)
function setClock() {
  const run = active && !ours;
  if (run && !timer) timer = setInterval(poll, POLL_MS);
  else if (!run && timer) { clearInterval(timer); timer = null; }
}
// the watch is on only while an open note is pinned over apps. It starts with a check even while one of our windows has
// the focus (a note opening pinned over apps waits for it: mayShow)
function sync() {
  const need = [...wins].some(([id, w]) => w && !w.isDestroyed() && appPinned(S.store.get(id)));
  if (need && !active) {
    active = true;
    known = false;
    broken = false;
    poll();
  } else if (!need && active) {
    active = false;
    known = false;
    front = null;
    list = [];
  }
  setClock();
}
// a window of ours got or lost the focus. A blur comes before the next window's focus, so it looks a moment later.
function focusMoved() {
  const now = BrowserWindow.getAllWindows().some((w) => !w.isDestroyed() && w.isFocused());
  if (now === ours) return;
  ours = now;
  setClock();
  if (!ours && active) poll(); // the focus went to another app: look now, not at the next tick
}
app.on('browser-window-focus', focusMoved);
app.on('browser-window-blur', () => setTimeout(focusMoved, 0));
// a note's pin changed, a window opened or closed
function changed() {
  sync();
  apply();
}
// openNoteWindow, when the window is ready: show it now? (no: it starts minimised, and shows once one of its apps is
// in front)
// (and, its app open behind another, not on top: shown(win) then puts it just above that app)
function mayShow(win) {
  const n = S.store.get(win.noteId);
  if (!n) return true;
  const st = stateOf(win, n);
  if (st === null || st === 'hide') { win.appHidden = true; return false; } // (null, not known yet: hidden until the first check says)
  place(win, n, st);
  return true;
}
const shown = (win) => moveUnder(win);
// opened from the list, Bring notes to front: it shows over whatever is in front, until another window comes in front
function peek(win) {
  if (!win || win.isDestroyed()) return;
  win.peek = true;
  win.peekFrom = known ? (front ? front.hwnd : null) : undefined;
  const n = S.store.get(win.noteId);
  if (!n) return;
  place(win, n, 'top');
  if (win.appHidden) comeIn(win, n);
}
const watching = () => active;
const ticking = () => !!timer; // (tests)
module.exports = { ANIM, appPinned, changed, check, matches, mayShow, minimise, openApps, parseTitle, peek, restored, shown, ticking, watching, windowOf };
