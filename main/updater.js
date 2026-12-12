'use strict';
// 1.4.0: updates from GitHub Releases. What is newest, the installer's download and check, and starting it on quit.
// When it runs (the button, the tray, the daily check) is main/ipc-update.js. Rules (ai-context/architecture.md → "Updates"):
// - Only main goes online, only to https://github.com/vkashirski/CosmoNotes/releases. latest.yml (made by electron-builder,
//   published by .github/workflows/release.yml) names the newest version and its installer, with size and sha512.
// - The installer is written as <file>.part in the temp folder, checked (size + sha512) and only then renamed. A file
//   that doesn't match is deleted and never started.
// - Install = Quit: every window saves on unload, will-quit finishes recordings and flushes the store, and only then
//   (finish) the installer starts. 1.4.49: not silently (no /S): its small "Installing, please wait" window with a
//   progress bar shows while CosmoNotes is closed, so nobody wonders whether it is coming back. --updated tells it this
//   is an update (it waits for CosmoNotes to close, no question); it opens CosmoNotes again when done (runAfterFinish,
//   and --force-run). The notes are in %APPDATA%\CosmoNotes, which the installer never touches. If Windows won't start the installer, CosmoNotes opens
//   again by itself with --update-failed=<version> and says so.
// - 1.5.0: that is Windows (`how` 'install'). A Mac and a Linux AppImage update themselves too ('swap'): Install downloads
//   the new app (the Mac's .zip, the .AppImage; their own feeds latest-mac.yml / latest-linux.yml, made by
//   build/update-feed.js), checked the same way; a Mac's is unpacked next to the old app (unpackMac) before anything
//   closes. On quit, after the store is flushed, swapNow puts it in the old one's place (the old Mac app is kept aside as
//   .CosmoNotes-old.app until the next start; a failed step puts it back) and CosmoNotes opens again (relaunch). The notes
//   live elsewhere (Application Support, ~/.config) and are never touched. Where CosmoNotes can't write its own place (a
//   .deb in /opt, an app run from the .dmg or a folder that isn't the person's) `how` is 'page': Download opens the file
//   in the browser (fileUrl), and the person installs it as the first time (README.md).
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const childProcess = require('child_process');
const { app, net } = require('electron');
const OS = require('./os');

const REPO = 'https://github.com/vkashirski/CosmoNotes/releases';
let base = REPO; // a test points this at its own server
let dir = path.join(os.tmpdir(), 'CosmoNotes-update'); // and this at its own folder
let macAppAt = null; // a Mac's CosmoNotes.app (null: the one running); a test gives its own
function setPlace(o = {}) {
  if (o.base) base = String(o.base).replace(/\/+$/, '');
  if (o.dir) dir = o.dir;
  if (o.app !== undefined) macAppAt = o.app;
}
// Electron's net.fetch uses the PC's proxy settings; plain Node (the tests) has fetch too
const fetcher = () => (process.versions.electron && net && net.fetch ? net.fetch.bind(net) : globalThis.fetch);
const rm = (p) => { try { fs.rmSync(p, { force: true }); } catch { /* ignore */ } };

// ------------------------------------------------------------------ versions and latest.yml
const parts = (v) => String(v).split('.').map(Number);
function newer(a, b) {
  const x = parts(a); const y = parts(b);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}
const current = () => app.getVersion();

// ------------------------------------------------------------------ 1.5.0: each system's way
// 'install': the installer, downloaded and started on quit (Windows). 'swap': the new app, downloaded and put in the old
// one's place on quit (a Mac's app, a Linux AppImage, in a folder CosmoNotes can write to). 'page': Download opens fileUrl.
const canWrite = (p) => { try { fs.accessSync(p, fs.constants.W_OK); return true; } catch { return false; } };
const macApp = () => macAppAt || path.resolve(process.execPath, '..', '..', '..'); // …/CosmoNotes.app/Contents/MacOS/CosmoNotes
// what a swap replaces, or null: a Mac's .app (not on the .dmg's disk, not moved aside by macOS's App Translocation),
// Linux's AppImage file (APPIMAGE, set inside it; a .deb has none)
function swapTarget() {
  if (OS.isMac()) {
    const a = macApp();
    if (!/\.app$/.test(a) || a.startsWith('/Volumes/') || a.includes('/AppTranslocation/')) return null;
    return canWrite(path.dirname(a)) && canWrite(a) ? a : null;
  }
  if (OS.isLinux()) {
    const a = process.env.APPIMAGE;
    return a && canWrite(path.dirname(a)) && canWrite(a) ? a : null;
  }
  return null;
}
const how = () => (OS.isWin() ? 'install' : swapTarget() ? 'swap' : 'page');
// Install's file and the feed that names it: Windows' installer (latest.yml), a Mac's .zip (latest-mac.yml), the AppImage
// (latest-linux.yml). 'page' reads latest.yml for the version only.
const winName = (v) => `CosmoNotes-Setup-${v}.exe`;
function updateName(v) {
  if (how() !== 'swap') return winName(v);
  return OS.isMac() ? `CosmoNotes-${v}-mac.zip` : `CosmoNotes-${v}-linux.AppImage`;
}
const feed = () => (how() !== 'swap' ? 'latest.yml' : OS.isMac() ? 'latest-mac.yml' : 'latest-linux.yml');
// the file of version v for this system, as package.json's build names it (artifactName): a Mac's .dmg (Apple silicon and
// Intel in one), Linux's .AppImage when this is one (APPIMAGE is set inside it), else the .deb
function fileName(v) {
  if (OS.isWin()) return `CosmoNotes-Setup-${v}.exe`;
  if (OS.isMac()) return `CosmoNotes-${v}-mac.dmg`;
  return process.env.APPIMAGE ? `CosmoNotes-${v}-linux.AppImage` : `CosmoNotes-${v}-linux.deb`;
}
const fileUrl = (v) => `${base}/download/v${v}/${fileName(v)}`;

// electron-builder's latest.yml, read without a YAML library: its top-level keys, and the size of the first file
function parseLatest(text, want = winName) {
  const top = {};
  let size = null;
  for (const line of String(text).split(/\r?\n/)) {
    let m = line.match(/^([A-Za-z]\w*):\s*'?([^']*?)'?\s*$/);
    if (m) { top[m[1]] = m[2]; continue; }
    m = line.match(/^\s+size:\s*(\d+)\s*$/);
    if (m && size === null) size = Number(m[1]);
  }
  const version = top.version || '';
  const file = top.path || '';
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('latest.yml: no version');
  if (file !== want(version)) throw new Error(`latest.yml: unexpected file ${file}`);
  if (!/^[A-Za-z0-9+/]{86}==$/.test(top.sha512 || '')) throw new Error('latest.yml: no sha512');
  if (!(size > 1e6 && size < 1e9)) throw new Error('latest.yml: no size');
  return { version, file, size, sha512: top.sha512 };
}

// ------------------------------------------------------------------ why a check failed
// 1.4.93: Settings → About says why (src/list/settings-menus.js UPD_WHY has the words). Electron's net.fetch fails with
// "net::ERR_…" in the message; Node's fetch (the tests) with a cause that has a code (ENOTFOUND…).
// reason: offline | timeout | blocked (a proxy, firewall or certificate stopped it) | server (GitHub's answer was not
// 200: status) | bad (latest.yml can't be read) | other
function whyFailed(e) {
  const code = String((e && e.cause && e.cause.code) || (e && e.code) || '');
  const msg = String((e && e.message) || e || '');
  const all = `${code} ${msg} ${String((e && e.cause && e.cause.message) || '')}`;
  let reason = 'other';
  if (e && e.status) reason = 'server';
  else if ((e && (e.name === 'TimeoutError' || e.name === 'AbortError')) || /ERR_TIMED_OUT|ETIMEDOUT|UND_ERR_CONNECT_TIMEOUT|timed out/i.test(all)) reason = 'timeout';
  else if (/ERR_INTERNET_DISCONNECTED|ERR_NAME_NOT_RESOLVED|ERR_NAME_RESOLUTION_FAILED|ERR_NETWORK_CHANGED|ERR_ADDRESS_UNREACHABLE|ERR_NETWORK_ACCESS_DENIED|ENOTFOUND|EAI_AGAIN|ENETUNREACH|EHOSTUNREACH|ENETDOWN/.test(all)) reason = 'offline';
  else if (/ERR_PROXY|ERR_TUNNEL|ERR_CERT|ERR_SSL|ERR_BAD_SSL|ERR_BLOCKED|ERR_CONNECTION_(REFUSED|RESET|CLOSED|ABORTED)|ECONNREFUSED|ECONNRESET|CERT_|SELF_SIGNED|UNABLE_TO_VERIFY|EPROTO/.test(all)) reason = 'blocked';
  else if (/^latest\.yml:/.test(msg)) reason = 'bad';
  const detail = [code && !msg.includes(code) ? code : '', msg].filter(Boolean).join(' ').slice(0, 160);
  return { reason, status: (e && e.status) || 0, detail };
}

// ------------------------------------------------------------------ state (what Settings and the tray show)
// state: idle | checking | none (this is the newest) | checkfailed | available | downloading | installing |
// failed (failure: 'download' or 'start')
// checkedAt: when a check last got an answer (ms; 0: never). fail: the last check that failed, { reason, status, detail,
// at }, until one gets an answer. main/ipc-update.js reads both for its timing.
const st = { state: 'idle', latest: null, pct: 0, failure: null, checkedAt: 0, fail: null };
let info = null; // the newest release: { version, file, size, sha512 }
let ctl = null; // the download's AbortController
let pending = null; // the checked installer, started on quit
const listeners = new Set();
function onChange(fn) { listeners.add(fn); }
function set(patch) {
  Object.assign(st, patch);
  for (const fn of listeners) { try { fn(status()); } catch (e) { console.error(e); } }
}
function status() {
  return {
    state: st.state, current: current(), latest: st.latest, pct: st.pct, failure: st.failure,
    checkedAt: st.checkedAt, fail: st.fail ? { ...st.fail } : null,
    size: info && st.latest === info.version ? info.size : 0, // 1.4.49: the installer's size in bytes (Downloading… of 95 MB)
    page: st.latest ? `${base}/tag/v${st.latest}` : `${base}/latest`, // the release's page (Open the download page)
    how: how(), // 1.5.0: 'install' (Windows), 'swap' (a Mac, an AppImage: Install too), 'page' (Download)
    file: st.latest ? fileUrl(st.latest) : null, // 1.5.0: the newer version's file for this system (Download)
  };
}
const busyStates = ['checking', 'downloading', 'installing'];

// quiet (the check at start and the daily one): a failure shows only in Settings → About ("Couldn't check", and why).
// A newer version already known stays as it was (its Install button, or its failed download), as does its dot.
async function check({ quiet = false } = {}) {
  if (busyStates.includes(st.state)) return status();
  const was = { ...st };
  set({ state: 'checking' });
  try {
    const res = await fetcher()(`${base}/latest/download/${feed()}`, { headers: { 'cache-control': 'no-cache' }, redirect: 'follow', signal: AbortSignal.timeout(30000) });
    if (!res.ok) throw Object.assign(new Error(`latest.yml: ${res.status}`), { status: res.status });
    info = parseLatest(await res.text(), updateName);
    const fresh = newer(info.version, current());
    const ok = { checkedAt: Date.now(), fail: null };
    // a download or start that failed for this same version stays failed (its message and the page button)
    if (fresh && was.state === 'failed' && was.latest === info.version) set({ ...ok, state: 'failed' });
    else set({ ...ok, state: fresh ? 'available' : 'none', latest: fresh ? info.version : null, failure: null, pct: 0 });
  } catch (e) {
    console.error('update check:', e.message || e);
    const fail = { ...whyFailed(e), at: Date.now() };
    const keep = quiet && (was.state === 'available' || was.state === 'failed');
    set({ fail, state: keep ? was.state : 'checkfailed' });
  }
  return status();
}

async function hashOf(p) {
  const h = crypto.createHash('sha512');
  for await (const c of fs.createReadStream(p)) h.update(c);
  return h.digest('base64');
}
async function getFile(url, part, x, signal, onBytes) {
  const res = await fetcher()(url, { signal, redirect: 'follow' });
  if (!res.ok || !res.body) throw new Error(`${x.file}: ${res.status}`);
  const h = crypto.createHash('sha512');
  const fd = fs.openSync(part, 'w');
  let got = 0;
  try {
    const reader = res.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      got += value.length;
      if (got > x.size) throw new Error(`${x.file}: bigger than expected`);
      h.update(value);
      fs.writeSync(fd, value);
      onBytes(got);
    }
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  if (got !== x.size || h.digest('base64') !== x.sha512) throw new Error(`${x.file}: not the right file (size or sha512)`);
}

// Download and check the newest installer. Resolves with the status: 'installing' = checked, ready to start on quit.
async function download() {
  if (busyStates.includes(st.state) || how() === 'page') return status(); // 1.5.0: Download instead (fileUrl)
  if (!info || st.latest !== info.version) await check();
  if (!info || !newer(info.version, current())) return status();
  if (info.file !== updateName(info.version)) await check(); // (the way changed since the check: its own feed)
  if (!info || info.file !== updateName(info.version) || !newer(info.version, current())) return status();
  const x = info;
  const way = how();
  const target = swapTarget();
  ctl = new AbortController();
  set({ state: 'downloading', pct: 0, failure: null });
  fs.mkdirSync(dir, { recursive: true });
  const dest = path.join(dir, x.file);
  const part = dest + '.part';
  try {
    let ok = false;
    try { ok = fs.statSync(dest).size === x.size && (await hashOf(dest)) === x.sha512; } catch { ok = false; }
    if (!ok) {
      rm(dest);
      let shown = 0;
      await getFile(`${base}/download/v${x.version}/${x.file}`, part, x, ctl.signal, (got) => {
        const pct = Math.floor((got / x.size) * 100);
        if (pct !== shown) { shown = pct; set({ pct }); }
      });
      fs.renameSync(part, dest);
    }
    // 1.5.0: a Mac's app is unpacked next to the old one now, so a bad zip fails here, before anything closes
    const staged = way === 'swap' && OS.isMac() ? await unpackMac(dest, target) : null;
    pending = { file: dest, version: x.version, how: way, target, staged };
    set({ state: 'installing', pct: 100 });
  } catch (e) {
    rm(part);
    const cancelled = ctl.signal.aborted;
    if (!cancelled) console.error('update download:', e.message || e);
    set(cancelled ? { state: 'available', pct: 0 } : { state: 'failed', failure: 'download', pct: 0 });
  } finally {
    ctl = null;
  }
  return status();
}
function cancel() { if (ctl) ctl.abort(); return status(); }

// After a start that Windows refused: CosmoNotes opened again with --update-failed=<version>
function startFailed(version) {
  if (/^\d+\.\d+\.\d+$/.test(version || '') && newer(version, current())) set({ state: 'failed', failure: 'start', latest: version });
}

// At start: installers from earlier updates go (one that is still running stays until next time); 1.5.0: a Mac's zip
// and AppImage too, and the old Mac app a swap kept aside, with an unpacked one that never went in
const OUR_FILES = /^CosmoNotes-(Setup-[\d.]+\.exe|[\d.]+-mac\.zip|[\d.]+-linux\.AppImage)(\.part)?$/;
const OLD_APP = '.CosmoNotes-old.app';
const STAGE = '.CosmoNotes-update';
const rmTree = (p) => { try { fs.rmSync(p, { recursive: true, force: true }); } catch { /* ignore */ } };
function cleanup() {
  if (OS.isMac() && swapTarget()) for (const f of [OLD_APP, STAGE]) rmTree(path.join(path.dirname(macApp()), f));
  let list = [];
  try { list = fs.readdirSync(dir); } catch { return; }
  for (const f of list) if (OUR_FILES.test(f)) rm(path.join(dir, f));
}

// ------------------------------------------------------------------ 1.5.0: a Mac's app and a Linux AppImage
// The Mac's .zip unpacked (ditto, macOS's own) into .CosmoNotes-update next to the app (the same disk, so the swap is a
// rename). Resolves with the new .app inside it.
async function unpackMac(zip, target) {
  const stage = path.join(path.dirname(target), STAGE);
  rmTree(stage);
  fs.mkdirSync(stage, { recursive: true });
  await new Promise((res, rej) => childProcess.execFile('ditto', ['-x', '-k', zip, stage], { timeout: 300000 }, (err) => (err ? rej(err) : res())));
  const found = fs.readdirSync(stage).find((f) => /\.app$/.test(f));
  const staged = found && path.join(stage, found);
  if (!staged || !fs.existsSync(path.join(staged, 'Contents', 'MacOS')) || !fs.existsSync(path.join(staged, 'Contents', 'Info.plist'))) {
    rmTree(stage);
    throw new Error('the update has no CosmoNotes.app inside');
  }
  return staged;
}
// will-quit, after the store was flushed: the new app in the old one's place. Throws with the old one back in place.
function swapNow(p) {
  if (OS.isMac()) {
    const old = path.join(path.dirname(p.target), OLD_APP);
    rmTree(old);
    fs.renameSync(p.target, old);
    try { fs.renameSync(p.staged, p.target); } catch (err) { fs.renameSync(old, p.target); throw err; }
    return path.join(p.target, 'Contents', 'MacOS', path.basename(process.execPath));
  }
  const next = `${p.target}.update`; // the same folder: the rename over the old file is one step
  try {
    fs.copyFileSync(p.file, next);
    fs.chmodSync(next, 0o755);
    fs.renameSync(next, p.target);
  } catch (err) { rm(next); throw err; }
  return p.target;
}

// will-quit, after the store was flushed: start the checked installer, then leave. Returns true if it took over the
// quit (the event's default is stopped until Windows says whether the installer started).
function finish(e) {
  if (!pending) return false;
  const p = pending;
  pending = null;
  if (e && e.preventDefault) e.preventDefault();
  const args = process.argv.slice(1).filter((a) => !a.startsWith('--update-failed'));
  if (p.how === 'swap') {
    // 1.5.0: a Mac, an AppImage: the new app in place, then it opens (relaunch starts it once this one has left)
    try {
      app.relaunch({ execPath: swapNow(p), args });
    } catch (err) {
      console.error('update: the new app could not be put in place', err);
      set({ state: 'failed', failure: 'start' });
      app.relaunch({ execPath: OS.isLinux() ? p.target : process.execPath, args: [...args, `--update-failed=${p.version}`] });
    }
    app.exit(0);
    return true;
  }
  let settled = false;
  const leave = (ok) => {
    if (settled) return;
    settled = true;
    if (!ok) {
      set({ state: 'failed', failure: 'start' });
      app.relaunch({ args: [...args, `--update-failed=${p.version}`] });
    }
    app.exit(0);
  };
  try {
    const child = childProcess.spawn(p.file, ['--updated', '--force-run'], { detached: true, stdio: 'ignore' });
    child.once('spawn', () => { child.unref(); leave(true); });
    child.once('error', (err) => { console.error('update: the installer did not start', err); leave(false); });
  } catch (err) {
    console.error('update: the installer did not start', err);
    leave(false);
  }
  setTimeout(() => leave(true), 15000).unref(); // Windows never answered: leave anyway (the installer may be running)
  return true;
}

module.exports = { cancel, check, cleanup, download, finish, newer, onChange, parseLatest, setPlace, startFailed, status, whyFailed };
