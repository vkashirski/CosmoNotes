'use strict';
// Windows, Mac and Linux (1.5.0, main/os.js): what each system starts with, played with FAKE_OS, one part each.
// - Electron calls that a system lacks are never made: setAppUserModelId and setJumpList (Windows only), app.dock (a Mac),
//   setLoginItemSettings (Windows and a Mac; Linux gets its own autostart file instead). The parts that play a Mac or
//   Linux delete those calls from the fake Electron, as the real one lacks them: calling one would stop the start.
// - a Mac has a menu bar with the app and Edit menus (Cmd+C / Cmd+V work in text); the others have none.
// - the start switch: its name in the tray, a Mac's login item (no --startup: it is asked instead), Linux's
//   ~/.config/autostart/cosmonotes.desktop (written, then removed when the switch goes off).
// - the tray's picture (a Mac: the 32 px one at double size), the list window's title bar (a Mac keeps its own).
// - 1.5.1: a pinned note (and its drawing layer, a ringing reminder) is on every desktop of a Mac and over its full-screen
//   apps (setVisibleOnAllWorkspaces), and back on one when unpinned; nothing like it elsewhere.
// - 1.5.1: 'linux-wayland': on a Wayland desktop CosmoNotes starts again through XWayland (--ozone-platform=x11, where a
//   pinned note can stay on top) before anything opens; the menu entry and the login entry start it with that already.
// - App pins are Windows only: elsewhere the pin's list has no apps, nothing reads the open windows, and a note pinned
//   over apps (its folder copied from Windows) is just pinned.
// - a click on a Mac's Dock icon with no window showing opens the list.
// - updates that replace the app (main/updater.js 'swap'), against a local server playing GitHub: a Mac's app (its .zip
//   from latest-mac.yml, unpacked next to it by ditto, played here) and a Linux AppImage (latest-linux.yml) are put in
//   the old one's place on quit, after the notes are on disk, and open again. 'mac-fail': a zip with no app fails the
//   download and changes nothing; a swap that fails puts the old app back and says so at the next start.
const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const path = require('path');
const cp = require('child_process');
const app = require('./helpers/app');

if (app.phase === 'main') {
  app.phases(__filename, [
    { name: 'windows', fresh: true, env: { FAKE_OS: 'win32' } },
    { name: 'mac', fresh: true, env: { FAKE_OS: 'darwin' } },
    { name: 'linux', fresh: true, env: { FAKE_OS: 'linux', XDG_SESSION_TYPE: 'x11', WAYLAND_DISPLAY: '', DISPLAY: ':0' } },
    { name: 'linux-wayland', fresh: true, env: { FAKE_OS: 'linux', XDG_SESSION_TYPE: 'wayland', WAYLAND_DISPLAY: 'wayland-0', DISPLAY: ':0' } },
    { name: 'mac-fail', fresh: true, env: { FAKE_OS: 'darwin' } },
  ]);
}

const E = app.E;
const OS = process.env.FAKE_OS;
const calls = { aumid: [], menu: [], login: [], tasks: [], images: [] };
const record = (name, list) => { E.app[name] = (x) => { list.push(x); return true; }; };
// the real Electron's calls on each system (what the others lack is deleted)
if (OS === 'win32') { record('setAppUserModelId', calls.aumid); record('setLoginItemSettings', calls.login); delete E.app.dock; E.app.setJumpList = (c) => { calls.tasks.push(c); return 'ok'; }; }
if (OS === 'darwin') { delete E.app.setAppUserModelId; delete E.app.setJumpList; delete E.app.getJumpListSettings; record('setLoginItemSettings', calls.login); E.app.getLoginItemSettings = () => ({ wasOpenedAtLogin: false }); }
if (OS === 'linux') { delete E.app.setAppUserModelId; delete E.app.setJumpList; delete E.app.getJumpListSettings; delete E.app.dock; delete E.app.setLoginItemSettings; }
E.Menu.setApplicationMenu = (m) => calls.menu.push(m);
const fromBuffer = E.nativeImage.createFromBuffer;
E.nativeImage.createFromBuffer = (b, o) => { calls.images.push({ bytes: b.length, o }); return fromBuffer(b, o); };
E.app.isPackaged = true; // the installed app: the start switch is real
process.resourcesPath = path.join(app.ROOT, 'build'); // (Electron sets it: the installed app's resources folder)
require('../main/updater').setPlace({ base: 'http://127.0.0.1:9' }); // the update check goes nowhere

// ---- updates that replace the app: GitHub played, the app's own place, ditto played
const NEXT = '1.0.1'; // the fake Electron says this app is 1.0.0
const NEW = crypto.randomBytes(1500000); // the new app's file (the Mac's zip, the AppImage)
const sha = (b) => crypto.createHash('sha512').update(b).digest('base64');
const FEED = { darwin: ['latest-mac.yml', `CosmoNotes-${NEXT}-mac.zip`], linux: ['latest-linux.yml', `CosmoNotes-${NEXT}-linux.AppImage`] }[OS];
const PLACE = path.join(app.APPDATA, '..', 'Applications'); // where the person put CosmoNotes
const MACAPP = path.join(PLACE, 'CosmoNotes.app');
const APPIMAGE = path.join(PLACE, 'CosmoNotes.AppImage');
const swaps = { ditto: [], relaunched: [], exited: [], unpackGives: 'app' };
const writeApp = (at, what) => {
  fs.mkdirSync(path.join(at, 'Contents', 'MacOS'), { recursive: true });
  fs.writeFileSync(path.join(at, 'Contents', 'MacOS', 'CosmoNotes'), what);
  fs.writeFileSync(path.join(at, 'Contents', 'Info.plist'), `<plist>${what}</plist>`);
};
const execFile0 = cp.execFile;
cp.execFile = function (file, args, opts, cb) {
  if (file !== 'ditto') return execFile0.apply(this, arguments);
  const done = typeof opts === 'function' ? opts : cb;
  swaps.ditto.push(args);
  const [, , zip, stage] = args;
  assert.equal(sha(fs.readFileSync(zip)), sha(NEW), 'ditto unpacks the checked zip');
  if (swaps.unpackGives === 'app') writeApp(path.join(stage, 'CosmoNotes.app'), 'new app');
  setImmediate(() => done(null, '', ''));
  return { kill() {} };
};
async function playGitHub() {
  const hits = [];
  const server = http.createServer((req, res) => {
    hits.push(req.url);
    if (FEED && req.url === `/latest/download/${FEED[0]}`) {
      res.writeHead(200);
      return res.end([`version: ${NEXT}`, 'files:', `  - url: ${FEED[1]}`, `    sha512: ${sha(NEW)}`, `    size: ${NEW.length}`,
        `path: ${FEED[1]}`, `sha512: ${sha(NEW)}`, ''].join('\n'));
    }
    if (FEED && req.url === `/download/v${NEXT}/${FEED[1]}`) { res.writeHead(200, { 'content-length': NEW.length }); return res.end(NEW); }
    res.writeHead(404); return res.end();
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { server, hits, base: `http://127.0.0.1:${server.address().port}` };
}
E.app.relaunch = (o) => swaps.relaunched.push(o);
E.app.exit = (c) => swaps.exited.push(c);
async function waitFor(fn) { for (let i = 0; i < 300 && !fn(); i++) await app.tick(10); }

if (app.phase === 'mac-fail') {
  (async () => {
    const U = require('../main/updater');
    writeApp(MACAPP, 'old app');
    const gh = await playGitHub();
    U.setPlace({ base: gh.base, app: MACAPP, dir: path.join(app.APPDATA, '..', 'update-temp') });
    const { H } = await app.start();
    assert.equal((await H['update:check']()).state, 'available');
    // a zip with no app inside: the download fails, nothing closes, the old app is as it was
    swaps.unpackGives = 'nothing';
    let st = await H['update:install']();
    assert.deepEqual([st.state, st.failure], ['failed', 'download'], 'no app in the zip: "Couldn’t download the update."');
    assert.equal(swaps.exited.length, 0, 'CosmoNotes stays open');
    assert.ok(!fs.existsSync(path.join(PLACE, '.CosmoNotes-update')), 'nothing unpacked is left');
    assert.equal(fs.readFileSync(path.join(MACAPP, 'Contents', 'MacOS', 'CosmoNotes'), 'utf8'), 'old app');
    // Try again: it unpacks, but the new app is gone when the swap comes (the rename fails): the old one goes back
    swaps.unpackGives = 'app';
    st = await H['update:install']();
    assert.equal(st.state, 'installing');
    fs.rmSync(path.join(PLACE, '.CosmoNotes-update'), { recursive: true, force: true });
    await waitFor(() => swaps.exited.length);
    assert.equal(fs.readFileSync(path.join(MACAPP, 'Contents', 'MacOS', 'CosmoNotes'), 'utf8'), 'old app', 'the old app is back in its place');
    assert.ok(!fs.existsSync(path.join(PLACE, '.CosmoNotes-old.app')), 'nothing kept aside');
    assert.ok(swaps.relaunched[0].args.includes(`--update-failed=${NEXT}`), 'the old app opens again and says so');
    assert.deepEqual([U.status().state, U.status().failure], ['failed', 'start']);
    gh.server.close();
    console.log('ok');
    process.exit(0);
  })();
}

if (app.phase === 'linux-wayland') {
  const OSM = require('../main/os');
  // main.js starts again with the switch, and nothing else: no lock, no window, no data
  E.app.requestSingleInstanceLock = () => { throw new Error('should have started again first'); };
  require('../main.js');
  assert.equal(swaps.relaunched.length, 1, 'it starts again');
  assert.deepEqual(swaps.relaunched[0].args.slice(-1), ['--ozone-platform=x11'], 'through XWayland');
  assert.equal(swaps.relaunched[0].execPath, process.execPath, 'the same program');
  assert.deepEqual(swaps.exited, [0], 'and this one leaves');
  // when it starts with the switch, or there is no X server to use, or it isn't Linux: as it is
  const env = { XDG_SESSION_TYPE: 'wayland', DISPLAY: ':0' };
  assert.ok(OSM.needsX11(['x'], env));
  assert.ok(!OSM.needsX11(['x', '--ozone-platform=x11'], env), 'started with it (the menu entry, login, the second start)');
  assert.ok(!OSM.needsX11(['x'], { XDG_SESSION_TYPE: 'wayland' }), 'no XWayland: stays on Wayland');
  assert.ok(OSM.needsX11(['x'], { WAYLAND_DISPLAY: 'wayland-0', DISPLAY: ':1' }), 'a Wayland display without the session type');
  assert.ok(!OSM.needsX11(['x'], { XDG_SESSION_TYPE: 'x11', DISPLAY: ':0' }), 'an X11 desktop: as it is');
  app.setOs('darwin');
  assert.ok(!OSM.needsX11(['x'], env), 'only Linux');
  console.log('ok');
  process.exit(0);
}

if (app.phase !== 'mac-fail' && app.phase !== 'linux-wayland') (async () => {
  const { H } = await app.start();
  const { S } = require('../main/state');
  const appPin = require('../main/app-pin');
  const { startupLabel } = require('../main/tray');
  const trayLabels = () => E.__tray.menu.t.map((m) => m.label).filter(Boolean);
  const autostart = path.join(app.APPDATA, 'autostart', 'cosmonotes.desktop');
  const list = () => app.listWin();

  // ---- the start: what each system is asked
  assert.deepEqual(calls.aumid, OS === 'win32' ? ['com.stickypins.app'] : [], 'the app id: Windows only');
  assert.equal(calls.tasks.length, OS === 'win32' ? 1 : 0, 'the taskbar menu (New note, New reminder): Windows only');
  // 1.5.4: a Mac's Dock icon menu has them instead (and the Quick open notes: below)
  if (OS === 'darwin') assert.deepEqual(E.__dock.t.map((m) => m.label), ['New note', 'New reminder'], 'a Mac: the Dock menu');
  assert.equal(calls.menu.length, 1, 'the menu bar is set once');
  if (OS === 'darwin') {
    assert.deepEqual(calls.menu[0].t.map((m) => m.role), ['appMenu', 'editMenu'], 'a Mac: the app menu and Edit (Cmd+C, Cmd+V…)');
  } else {
    assert.equal(calls.menu[0], null, 'no menu bar');
  }
  assert.ok(!list(), 'a first start shows its welcome note');
  require('../main/list-window').showList();
  await app.tick(5);
  assert.equal(!!list().o.titleBarOverlay, OS !== 'darwin', 'the window buttons over the list’s strip: not on a Mac');
  assert.equal(list().o.titleBarStyle, OS === 'darwin' ? undefined : 'hidden', 'a Mac keeps its own title bar');

  // ---- the tray
  const label = { win32: 'Start with Windows', darwin: 'Open at login', linux: 'Start at login' }[OS];
  assert.equal(startupLabel(), label);
  assert.ok(trayLabels().includes(label), `the tray’s switch: ${label}`);
  if (OS === 'darwin') assert.deepEqual(calls.images.map((c) => c.o), [{ scaleFactor: 2 }], 'a Mac: the tray picture at double size');
  else assert.equal(calls.images.length, 0, 'the tray picture as it is');

  // ---- the start switch (on by default)
  if (OS === 'linux') {
    const text = fs.readFileSync(autostart, 'utf8');
    assert.ok(text.startsWith('[Desktop Entry]\n'), 'Linux: an autostart file');
    assert.ok(text.includes(`\nExec="${process.execPath}" --startup --ozone-platform=x11\n`), 'it starts this program, as at login (1.5.1: through XWayland)');
    assert.ok(text.includes('\nName=CosmoNotes\n') && text.includes('\nType=Application\n'));
    await H['settings:set']({}, { startWithWindows: false });
    assert.ok(!fs.existsSync(autostart), 'off: the file is gone');
    process.env.APPIMAGE = '/home/ann/My "Apps"/CosmoNotes.AppImage';
    await H['settings:set']({}, { startWithWindows: true });
    assert.ok(fs.readFileSync(autostart, 'utf8').includes('\nExec="/home/ann/My \\"Apps\\"/CosmoNotes.AppImage" --startup --ozone-platform=x11\n'), 'an AppImage: the file itself, quoted');
    delete process.env.APPIMAGE;
  } else {
    assert.ok(!fs.existsSync(autostart), 'no autostart file');
    const want = OS === 'win32' ? { openAtLogin: true, args: ['--startup'] } : { openAtLogin: true };
    assert.deepEqual(calls.login[0], want, OS === 'win32' ? 'a login item that says --startup' : 'a Mac: a login item, no arguments');
    await H['settings:set']({}, { startWithWindows: false });
    assert.equal(calls.login.pop().openAtLogin, false, 'off');
  }

  // ---- 1.5.4: Quick open: the tray everywhere; the taskbar's list on Windows, the Dock's menu on a Mac
  const q = await app.newNote({ title: 'Tea & cake' });
  await H['list:quick'](null, q, true);
  await app.tick(40);
  assert.equal(E.__tray.menu.t[0].label, OS === 'win32' ? 'Tea && cake' : 'Tea & cake', 'the tray’s first line (only Windows reads & as a shortcut key)');
  if (OS === 'win32') assert.equal(calls.tasks[calls.tasks.length - 1][0].name, 'Quick open', 'Windows: the taskbar’s list');
  else assert.equal(calls.tasks.length, 0, 'no taskbar list');
  if (OS === 'darwin') assert.deepEqual(E.__dock.t.map((m) => m.label || m.type), ['Tea & cake', 'separator', 'New note', 'New reminder'], 'a Mac: the Dock menu');
  else assert.equal(E.__dock, undefined, 'no Dock menu');

  // ---- App pins: Windows only
  const id = await app.newNote({ html: '<p>over Code</p>' });
  const win = app.winOf(id);
  await H['note:update'](app.ev(win), { pinned: true, pinApps: [{ app: 'Visual Studio Code', part: null, exe: 'code' }] });
  E.__sources = [{ id: 'window:7001:0', name: 'notes.md - Visual Studio Code' }];
  E.__programs = [{ h: '7001', n: 'Code', d: 'Visual Studio Code' }];
  const apps = await H['pin:apps'](app.ev(win));
  await app.tick(30);
  if (OS === 'win32') {
    assert.ok(apps.some((a) => a.exe === 'code'), 'Windows: the open apps');
    assert.ok(appPin.appPinned(S.store.get(id)), 'pinned over apps');
    assert.ok(E.desktopCapturer.calls > 0, 'the open windows are read');
  } else {
    assert.deepEqual(apps, [], 'no apps to tick: only "Every app"');
    assert.ok(!appPin.appPinned(S.store.get(id)), 'a note pinned over apps is just pinned');
    assert.equal(S.store.get(id).pinApps.length, 1, 'its apps stay saved (for Windows)');
    assert.equal(E.desktopCapturer.calls, 0, 'nothing reads the open windows');
    assert.equal(E.__psCalls || 0, 0, 'nor asks PowerShell');
    assert.ok(win.top, 'it is on top, like any pinned note');
  }
  // ---- 1.5.1: a pinned note on every desktop of a Mac, over full-screen apps
  if (OS === 'darwin') {
    assert.deepEqual(win.allSpaces, [true, { visibleOnFullScreen: true, skipTransformProcessType: true }], 'a Mac: pinned = on every desktop, over full-screen apps, the Dock left alone');
    await H['note:update'](app.ev(win), { pinned: false });
    await app.tick(5);
    assert.deepEqual([win.top, win.allSpaces[0]], [false, false], 'unpinned: back on its own desktop');
    await H['note:update'](app.ev(win), { pinned: true });
    await app.tick(5);
    assert.deepEqual([win.top, win.allSpaces[0]], [true, true], 'pinned again');
  } else {
    assert.equal(win.allSpaces, undefined, 'nothing like it elsewhere');
  }

  // ---- a Mac's Dock icon
  if (OS === 'darwin') {
    list().close();
    await app.tick(5);
    assert.ok(!list(), 'the list closed');
    E.app.emit('activate', {}, true);
    await app.tick(5);
    assert.ok(!list(), 'a window shows (a note): the Dock click leaves it');
    E.app.emit('activate', {}, false);
    await app.tick(5);
    assert.ok(list(), 'nothing showing: the Dock click opens the list');
  }

  // ---- updates that replace the app (a Mac, an AppImage); a .deb gets Download (updates.test.js)
  if (OS !== 'win32') {
    const U = require('../main/updater');
    if (OS === 'darwin') writeApp(MACAPP, 'old app');
    else { fs.mkdirSync(PLACE, { recursive: true }); fs.writeFileSync(APPIMAGE, 'old app'); process.env.APPIMAGE = APPIMAGE; }
    const gh = await playGitHub();
    U.setPlace({ base: gh.base, app: MACAPP, dir: path.join(app.APPDATA, '..', 'update-temp') });
    let st = await H['update:check']();
    assert.deepEqual([st.state, st.how, st.latest], ['available', 'swap', NEXT], 'Install: CosmoNotes can replace itself here');
    assert.deepEqual(gh.hits, [`/latest/download/${FEED[0]}`], `its own feed: ${FEED[0]}`);
    await H['note:update'](app.ev(win), { html: '<p>typed just now</p>', text: 'typed just now' });
    st = await H['update:install']();
    assert.equal(st.state, 'installing', 'downloaded and checked');
    assert.equal(swaps.ditto.length, OS === 'darwin' ? 1 : 0, 'a Mac: unpacked before anything closes');
    await waitFor(() => swaps.exited.length);
    assert.deepEqual(swaps.exited, [0], 'it left');
    assert.ok(S.quitting, 'like Quit: every window saved');
    assert.ok(fs.readdirSync(path.join(app.DATA, 'notes')).some((f) => app.read(`notes/${f}`).includes('typed just now')), 'the notes are on disk');
    if (OS === 'darwin') {
      assert.equal(fs.readFileSync(path.join(MACAPP, 'Contents', 'MacOS', 'CosmoNotes'), 'utf8'), 'new app', 'the new app is in the old one’s place');
      assert.equal(fs.readFileSync(path.join(PLACE, '.CosmoNotes-old.app', 'Contents', 'MacOS', 'CosmoNotes'), 'utf8'), 'old app', 'the old one kept aside');
      assert.equal(path.dirname(swaps.relaunched[0].execPath), path.join(MACAPP, 'Contents', 'MacOS'), 'and the new one opens');
      U.cleanup();
      assert.ok(!fs.existsSync(path.join(PLACE, '.CosmoNotes-old.app')) && !fs.existsSync(path.join(PLACE, '.CosmoNotes-update')), 'the next start removes what was kept aside');
      assert.ok(fs.existsSync(MACAPP), 'not the app');
    } else {
      assert.equal(sha(fs.readFileSync(APPIMAGE)), sha(NEW), 'the new AppImage is in the old one’s place');
      assert.equal(fs.statSync(APPIMAGE).mode & 0o777, 0o755, 'and can run');
      assert.ok(!fs.existsSync(`${APPIMAGE}.update`), 'nothing left beside it');
      assert.equal(swaps.relaunched[0].execPath, APPIMAGE, 'it opens again');
      delete process.env.APPIMAGE;
    }
    assert.ok(!swaps.relaunched[0].args.some((a) => a.startsWith('--update-failed')), 'with nothing to report');
    gh.server.close();
    console.log('ok');
    process.exit(0);
  }

  console.log('ok');
  await app.quit();
})();
