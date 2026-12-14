'use strict';
// A note's Add to ▸ (1.5.4, main/ipc-add-to.js) and Quick open (main/quick-open.js), in the main process:
// - Add to's three lines from a note window: what it is in (ticked), Favourites (not an edit), the sidebar (Tabs in the
//   Tabs layout: the same list as the list's Add to sidebar), Quick open. Nothing for a window that hides its note.
// - Quick open: at most QUICK_MAX (store.js), in the order added; the list's card line (list:quick); a note its lock hides
//   isn't added but stays; in the Bin it leaves the menus, deleted for good it leaves the list.
// - the menus: the tray's lines first (a dot of the paper's colour; Windows doubles &), a locked note's "title while
//   locked" or "Locked note" (never its title), a click opens the note; Windows' taskbar list (setJumpList: Quick open
//   above New note / New reminder, each a --open-note=<id> start; a note taken off there leaves Quick open); the lines
//   follow a title typed. A second start with --open-note opens just that note.
const assert = require('assert');
const app = require('./helpers/app');
const store = require('../store');

(async () => {
  const { H, E, ev, tick } = await app.start();
  const { S } = require('../main/state');
  const quick = require('../main/quick-open');
  const settle = () => tick(40); // (the list's "something changed" and the menus after it)
  const trayLines = () => E.__tray.menu.t;
  const trayNote = (label) => trayLines().find((m) => m.label === label);
  const lastJump = () => E.__jumps[E.__jumps.length - 1];

  assert.equal(store.QUICK_MAX, 10);

  // ---- at start: the taskbar's list has New note and New reminder, nothing else
  assert.ok(E.__jumps.length >= 1, 'the taskbar list is set at start');
  assert.deepEqual(lastJump().map((c) => c.type), ['tasks'], 'no Quick open notes yet');
  assert.deepEqual(lastJump()[0].items.map((i) => i.title), ['New note', 'New reminder']);
  assert.equal(trayLines()[0].label, 'New note', 'the tray starts with New note');
  // a change that isn't Quick open's builds no menus again (1.5.8: the menus remember what they were built with)
  const jumpsAtStart = E.__jumps.length;
  const D = await app.newNote({ title: 'not in Quick open' });
  await H['note:update'](ev(app.winOf(D)), { title: 'still not' });
  await settle();
  assert.equal(E.__jumps.length, jumpsAtStart, 'other notes changing: the taskbar list stays as it is');

  // ---- Add to from a note: nothing in anything yet
  const A = await app.newNote({ title: 'Shopping & more', html: '<p>milk</p>' });
  const B = await app.newNote({ html: '<p>first line\nsecond</p>', text: 'first line\nsecond' });
  const wA = app.winOf(A);
  const wB = app.winOf(B);
  let st = await H['note:add-to'](ev(wA));
  assert.deepEqual(st, { favorite: false, side: false, where: 'tabs', quick: false, quickFull: false });
  const before = (await app.card(A)).updatedAt;
  await tick(5);

  // Favourites: the list's star, not an edit
  st = await H['note:add-to-set'](ev(wA), 'favorite', true);
  assert.equal(st.favorite, true);
  assert.equal((await app.card(A)).favorite, true, 'starred in the list');
  assert.equal((await app.card(A)).updatedAt, before, 'not an edit');
  // the sidebar: the list's shortcuts (named Tabs in the Tabs layout, Sidebar in the Sidebar one)
  st = await H['note:add-to-set'](ev(wA), 'side', true);
  assert.equal(st.side, true);
  assert.deepEqual(S.store.settings.sideNotes, [A], 'the same list as the card’s Add to sidebar');
  await H['settings:set']({}, { listView: 'sidebar' });
  assert.equal((await H['note:add-to'](ev(wA))).where, 'sidebar');
  st = await H['note:add-to-set'](ev(wA), 'side', false);
  assert.deepEqual([st.side, S.store.settings.sideNotes], [false, []], 'taken off');
  assert.equal(await H['note:add-to-set'](ev(wA), 'nonsense', true), null, 'only the three');

  // ---- Quick open: the tray, the taskbar list
  st = await H['note:add-to-set'](ev(wA), 'quick', true);
  assert.equal(st.quick, true);
  assert.deepEqual(S.store.settings.quickNotes, [A]);
  await settle();
  assert.equal(trayLines()[0].label, 'Shopping && more', 'the tray’s first line (Windows: & doubled, or it is a shortcut key)');
  assert.equal(trayLines()[1].type, 'separator', 'then a line, then New note');
  assert.equal(trayLines()[2].label, 'New note');
  const dot = trayLines()[0].icon;
  assert.ok(dot && dot.o && dot.o.width === 32 && dot.o.scaleFactor === 2, 'a 32 px dot at double size');
  const px = dot.toBitmap();
  const at = (x, y) => [...px.slice((y * 32 + x) * 4, (y * 32 + x) * 4 + 4)];
  assert.deepEqual(at(16, 16), [0xA3, 0xF4, 0xFF, 255], 'its middle is the note’s paper (yellow, BGRA)');
  assert.equal(at(0, 0)[3], 0, 'its corner is see-through');
  let jump = lastJump();
  assert.deepEqual(jump.map((c) => c.name || c.type), ['Quick open', 'tasks'], 'the taskbar list: Quick open above the tasks');
  assert.equal(jump[0].items[0].title, 'Shopping & more');
  assert.ok(jump[0].items[0].args.endsWith(`--open-note=${A}`), 'it starts CosmoNotes with the note’s id');

  // a line picked opens its note (closed first)
  await H['list:close-note'](null, A);
  await tick(5);
  assert.ok(!app.winOf(A), 'closed');
  trayNote('Shopping && more').click();
  await tick(5);
  assert.ok(app.winOf(A), 'the tray’s line opens it');
  assert.equal(S.store.get(A).open, true);
  // a second start from the taskbar's line: just that note (the list stays shut)
  await H['list:close-note'](null, A);
  await tick(5);
  if (app.listWin()) app.listWin().close();
  E.app.emit('second-instance', {}, ['CosmoNotes.exe', `--open-note=${A}`]);
  await tick(5);
  assert.ok(app.winOf(A), 'the taskbar’s line opens it');
  assert.ok(!app.listWin(), 'and nothing else');
  E.app.emit('second-instance', {}, ['CosmoNotes.exe', `--open-note=${B}`]);
  await tick(5);
  assert.equal(quick.noteArg(['x', '--open-note=abc']), 'abc');
  assert.ok(!app.listWin(), 'a note not in Quick open: nothing happens');

  // ---- the lines follow the note: a title typed, the first line when there is no title, locked
  await H['note:update'](ev(app.winOf(A)), { title: 'Groceries' });
  await settle();
  assert.equal(trayLines()[0].label, 'Groceries', 'a new title: the menus follow');
  assert.equal(lastJump()[0].items[0].title, 'Groceries');
  assert.ok(await H['list:quick'](null, B, true), 'the list’s card line adds it');
  await settle();
  assert.deepEqual(trayLines().slice(0, 2).map((m) => m.label), ['Groceries', 'first line'], 'in the order added; no title: the first line');
  assert.equal(quick.labelOf({ ...S.store.get(B), title: 'x'.repeat(60) }).length, 40, 'a long one is cut');
  await H['lock:set'](null, { next: '2580', kind: 'pin' });
  await H['note:update'](ev(app.winOf(A)), { coverTitle: 'Errands' });
  await H['note:set-locked'](ev(app.winOf(A)), true);
  await settle();
  assert.equal(trayLines()[0].label, 'Errands', 'locked: its title while locked, never its title');
  assert.equal(lastJump()[0].items[0].title, 'Errands');
  assert.equal(await H['note:add-to'](ev(app.winOf(A))), null, 'a window that hides its note gets no Add to lines');
  assert.equal(await H['note:add-to-set'](ev(app.winOf(A)), 'favorite', false), null, 'and can change nothing');
  assert.ok(await H['list:quick'](null, A, true), 'still in Quick open');
  assert.equal(S.store.get(A).favorite, true, 'its star stays');

  // a note its lock hides isn't added, but can be taken off
  const C = await app.newNote({ title: 'Secret' });
  await H['note:set-locked'](ev(app.winOf(C)), true);
  await tick(5);
  assert.equal(await H['list:quick'](null, C, true), false, 'hidden: not added');
  assert.ok(!S.store.settings.quickNotes.includes(C));
  assert.equal(quick.labelOf(S.store.get(C)), 'Locked note', 'locked with no title while locked: "Locked note"');
  assert.equal(await H['list:quick'](null, A, false), false, 'a hidden one taken off');
  assert.deepEqual(S.store.settings.quickNotes, [B]);

  // ---- at most QUICK_MAX
  const more = [];
  for (let i = 0; i < 9; i++) more.push(await app.newNote({ title: `n${i}` }));
  for (const id of more.slice(0, 8)) assert.ok(await H['list:quick'](null, id, true));
  assert.equal(S.store.settings.quickNotes.length, 9);
  const w8 = app.winOf(more[8]);
  assert.ok(await H['list:quick'](null, more[8], true), 'the tenth');
  const extra = await app.newNote({ title: 'one too many' });
  st = await H['note:add-to'](ev(app.winOf(extra)));
  assert.deepEqual([st.quick, st.quickFull], [false, true], 'full: the line says so');
  assert.equal(await H['list:quick'](null, extra, true), false, 'and adds nothing');
  st = await H['note:add-to'](ev(w8));
  assert.deepEqual([st.quick, st.quickFull], [true, false], 'one already in can still be taken off');
  await settle();
  assert.equal(lastJump()[0].items.length, 10);

  // ---- the Bin: off the menus, back with Restore; deleted for good: off the list
  await H['list:trash'](null, B);
  await settle();
  assert.ok(!trayNote('first line'), 'in the Bin: not in the menus');
  assert.ok(S.store.settings.quickNotes.includes(B), 'but still in Quick open');
  await H['list:restore'](null, B);
  await settle();
  assert.ok(trayNote('first line'), 'restored: back');
  await H['list:trash'](null, B);
  await H['list:destroy'](null, B);
  await settle();
  assert.ok(!S.store.settings.quickNotes.includes(B), 'deleted for good: gone from Quick open');
  assert.ok(!app.readJSON('settings.json').quickNotes.includes(B), 'on disk too');

  // ---- taken off the taskbar's list by the person (Windows: "Remove from this list"): off Quick open too
  const first = S.store.settings.quickNotes[0];
  E.__removed = [{ type: 'task', args: lastJump()[0].items[0].args }];
  await H['list:quick'](null, S.store.settings.quickNotes[1], false); // (any change builds the list again)
  E.__removed = [];
  await settle();
  assert.ok(!S.store.settings.quickNotes.includes(first), 'removed there: out of Quick open');
  assert.ok(!lastJump()[0].items.some((i) => i.args.endsWith(first)), 'and not added back (Windows would refuse the list)');

  // ---- store: cleaned on load (notes that exist, each once, at most QUICK_MAX)
  assert.deepEqual(store.cleanQuickNotes(['a', 'a', 'b', 3, '', 'c'], (x) => x !== 'c'), ['a', 'b']);
  assert.equal(store.cleanQuickNotes(Array.from({ length: 30 }, (_, i) => `n${i}`)).length, store.QUICK_MAX);
  // the list's own limit is the same number
  const menus = require('fs').readFileSync(require('path').join(app.ROOT, 'src', 'list', 'settings-menus.js'), 'utf8');
  assert.ok(menus.includes(`const QUICK_MAX = ${store.QUICK_MAX};`), 'list/settings-menus.js QUICK_MAX = store.js QUICK_MAX');

  console.log('ok');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
