'use strict';
// The notes list on a Mac and on Linux (1.5.0, main/os.js), in a real browser (tests/helpers/list-ui.js), one part each
// (FAKE_OS plays the system for main and for the page). Windows is the other list-ui tests.
// - html[data-os]; the start switch's name (Open at login / Start at login); a Mac's title strip keeps no room for
//   window buttons (its own title bar has them); Windows 11's voice typing tip is gone;
// - About's feature list leaves out what only Windows has (app pins, the taskbar), and says it runs on all three;
// - a newer version: Download instead of Install (About and the pop-up). It asks nothing: the browser gets this system's
//   file (main/updater.js fileUrl) and a toast says what to do with it.
const assert = require('assert');
const http = require('http');
const app0 = require('./helpers/app');

if (app0.phase === 'main') {
  app0.phases(__filename, [
    { name: 'mac', fresh: true, env: { FAKE_OS: 'darwin' } },
    { name: 'linux', fresh: true, env: { FAKE_OS: 'linux' } },
  ]);
}

(async () => {
  const OS = process.env.FAKE_OS;
  const ui = await require('./helpers/list-ui')(async (s) => { await s.note({ title: 'A' }); });
  const { page } = ui;
  const E = app0.E;

  // ---- the page knows the system
  assert.equal(await page.getAttribute('html', 'data-os'), OS);
  await ui.section('general');
  assert.equal(await ui.text('#sStartupName'), OS === 'darwin' ? 'Open at login' : 'Start at login', 'the start switch’s name');
  const pad = await page.$eval('.titlebar', (e) => getComputedStyle(e).paddingRight);
  assert.equal(pad, OS === 'darwin' ? '14px' : '146px', 'room for the window buttons only where they sit in the strip');
  await ui.section('writing');
  assert.ok(!(await ui.visible('#sttTipWindows')), 'no Windows 11 voice typing tip');

  // ---- About: no Windows-only features
  await ui.section('about');
  const feats = await ui.text('#features');
  assert.ok(feats.includes('Runs on Windows, Mac and Linux.'), 'it runs on all three');
  assert.ok(!feats.includes('taskbar') && !feats.includes('pin a note to some apps') && !feats.includes('Teams is one app'), 'no app pins, no taskbar');
  assert.ok(feats.includes('Starts with your computer'), 'the start, in words for every system');

  // ---- a newer version: Download
  const U = require('../main/updater');
  const sha = require('crypto').createHash('sha512').update('x').digest('base64');
  const yml = `version: 9.9.9\nfiles:\n  - url: CosmoNotes-Setup-9.9.9.exe\n    sha512: ${sha}\n    size: 2000000\npath: CosmoNotes-Setup-9.9.9.exe\nsha512: ${sha}\n`;
  const hits = [];
  const server = http.createServer((req, res) => { hits.push(req.url); res.writeHead(200); res.end(yml); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const BASE = `http://127.0.0.1:${server.address().port}`;
  U.setPlace({ base: BASE });
  await ui.click('#updBtns button');
  await ui.settle(200);
  assert.equal(await ui.text('#updLine'), 'Version 9.9.9 is ready.');
  assert.equal(await ui.text('#updBtns'), 'Download', 'Download, not Install');
  const file = OS === 'darwin' ? 'CosmoNotes-9.9.9-mac.dmg' : 'CosmoNotes-9.9.9-linux.deb';
  await ui.click('#updBtns button');
  await ui.settle(100);
  assert.equal(E.__opened, `${BASE}/download/v9.9.9/${file}`, `the browser gets ${file}`);
  assert.ok(!(await ui.visible('#modal')), 'nothing to confirm: the app doesn’t close');
  assert.ok(/browser/.test(await ui.text('#toast')), 'a toast says where it went');
  assert.deepEqual(hits, ['/latest/download/latest.yml'], 'only the check went online');
  assert.equal(U.status().state, 'available', 'nothing downloading');
  // the pop-up in the notes says Download too
  await ui.tab('notes');
  assert.ok(await ui.visible('#updPop'), 'the pop-up');
  assert.equal(await ui.text('#updPopInstall'), 'Download');
  E.__opened = null;
  await ui.click('#updPopInstall');
  await ui.settle(100);
  assert.equal(E.__opened, `${BASE}/download/v9.9.9/${file}`, 'its Download gets the same file');

  server.close();
  await ui.done();
  console.log('ok');
  process.exit(0);
})();
