'use strict';
// 1.5.20: the note window kept ready (main/spare-note.js), in the main process: made once it is quiet after the start; no
// note's until one takes it (its page's note:get waits, it gets no messages and counts as no open note); the next note takes
// it (new from the taskbar, or opened), in its own place, and shows once its page has drawn it; the next one is made after.
// A new window is made while none is ready. A spare whose page died is thrown away. A locked note taken by it stays locked.
const assert = require('assert');
const app = require('./helpers/app');

(async () => {
  const { H, L, E, ev, tick } = await app.start({ spare: true });
  const { S, wins } = require('../main/state');
  const spares = () => app.noteWins().filter((w) => !w.noteId);
  const ready = async () => { for (let i = 0; i < 100 && !spares().length; i++) await tick(20); await tick(5); return spares()[0]; };
  const newest = () => S.store.all().reduce((a, b) => (b.createdAt >= a.createdAt ? b : a));

  assert.equal(spares().length, 0, 'not at once: the start comes first');
  let sp = await ready();
  assert.ok(sp && !sp.isVisible(), 'one is made, hidden');
  assert.ok(![...wins.values()].includes(sp), 'it is no note’s window');
  let got = null;
  const asked = H['note:get'](ev(sp)).then((n) => { got = n; });
  L['note:add-items'](ev(sp), [{ act: 'photo', label: 'Photo' }]);
  L['note:drawn'](ev(sp)); // (nothing to show yet)
  await tick(20);
  assert.equal(got, null, 'its page waits for a note');
  assert.ok(!sp.isVisible());

  // ---- the taskbar's New note
  const count = S.store.all().length;
  E.app.emit('second-instance', {}, ['CosmoNotes.exe', '--new-note']);
  assert.equal(S.store.all().length, count + 1);
  assert.equal(sp.noteId, newest().id, 'the new note takes it at once');
  assert.equal(wins.get(sp.noteId), sp);
  await asked;
  assert.equal(got.id, sp.noteId, 'its page gets that note');
  assert.equal(got.focusEditor, true, 'ready to type');
  assert.deepEqual(sp.getBounds(), newest().bounds, 'in the note’s place');
  assert.ok(!sp.isVisible(), 'not shown before the note is drawn');
  L['note:drawn'](ev(sp));
  assert.ok(sp.isVisible(), 'then it shows');
  assert.equal(sp.addItems.length, 1, 'what its page sent while it waited is kept');
  sp.hide(); L['note:drawn'](ev(sp)); assert.ok(!sp.isVisible(), 'only once'); sp.show();

  // ---- none ready: a new window, as before
  assert.equal(spares().length, 0);
  await H['list:new']({}, null);
  const w2 = app.winOf(newest().id);
  assert.ok(w2 && w2 !== sp && w2.isVisible(), 'a second note right after gets a window of its own');

  // ---- the next one; its page dies: thrown away
  sp = await ready();
  assert.ok(sp, 'another one is made once it is quiet');
  sp.webContents.emit('render-process-gone', {}, { reason: 'crashed' });
  assert.ok(sp.isDestroyed());
  const a = await app.newNote({ title: 'A', html: '<p>secret words</p>' });
  assert.ok(app.winOf(a).isVisible(), 'a note still opens');

  // ---- a locked note opened into it: nothing of it goes to the page; rolled up: its size
  await H['lock:set'](ev(app.winOf(a)), { next: '1234', kind: 'pin' });
  await H['note:set-locked'](ev(app.winOf(a)), true);
  await H['note:update'](ev(app.winOf(a)), { rolled: true });
  await H['note:close'](ev(app.winOf(a)));
  sp = await ready();
  const page = H['note:get'](ev(sp));
  await H['list:open-note']({}, a);
  assert.equal(sp.noteId, a);
  assert.equal(sp.getBounds().height, 34, 'rolled up');
  const seen = await page;
  assert.deepEqual([seen.hidden, seen.html], [true, ''], 'it opens locked');
  assert.ok(!/secret/.test(JSON.stringify(seen)));
  assert.ok(!sp.isVisible());
  await tick(4500); // (the same clock: 10 times sooner)
  assert.ok(sp.isVisible(), 'a page that never says it is drawn: shown anyway after 4 s');

  console.log('ok');
  await app.quit();
})();
