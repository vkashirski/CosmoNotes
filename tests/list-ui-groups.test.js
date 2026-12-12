'use strict';
// Groups in the notes list, in a real browser (tests/helpers/list-ui.js): opening a group and its sub-groups, the crumbs and the
// back button, a new note made inside the open group, renaming from the header, how a group card moves under the mouse,
// Edit (1.4.73: Edit title and the group settings in one pop-up; the bar's button opens its Card page: look, colour, name
// font, ungroup, delete; several notes through picking), the group menu (Edit…, no Open group / Select / Cut / Copy), drag & drop (note onto note, into a group, up a level; never a group inside itself),
// the mouse's back / forward buttons, a locked group asking for the password, and 1.4.87's New group (right-click the
// empty space: an empty group, Edit opens to name it).
const assert = require('assert');

(async () => {
  let A, B, C, D, E1, F, HOME, KITCHEN, SAFE;
  const ui = await require('./helpers/list-ui')(async (s) => {
    await s.password();
    A = await s.note({ title: 'Milk', color: 'yellow' });
    B = await s.note({ title: 'Bread', color: 'mint' });
    C = await s.note({ title: 'Spoons' });
    D = await s.note({ title: 'Loose one' });
    E1 = await s.note({ title: 'Loose two' });
    F = await s.note({ title: 'Diary' });
    KITCHEN = await s.group([C], { name: 'Kitchen' });
    HOME = await s.group([A, B, KITCHEN], { name: 'Home', style: 'folder', color: 'lilac' });
    SAFE = await s.group([F], { name: 'Safe' });
    await s.lock(SAFE);
  });
  const { page } = ui;
  const shown = async () => (await ui.keys()).map((k) => k.slice(2));
  const where = async (id) => { const d = await ui.get(); const n = d.notes.find((x) => x.id === id); return n ? n.groupId || null : d.groups.find((g) => g.id === id).parentId || null; };
  const crumbs = () => page.$$eval('#crumbs .crumb', (c) => c.map((x) => x.textContent.trim()));

  // ---- the top level: groups and loose notes
  let top = await shown();
  assert.ok(top.includes(HOME) && top.includes(SAFE) && top.includes(D) && !top.includes(A) && !top.includes(KITCHEN), 'top level: groups and loose notes only');
  assert.ok(!(await ui.visible('#groupHead')), 'no group header at the top');
  const home = await page.$eval(ui.groupKey(HOME), (c) => ({ cls: c.className, t: c.title }));
  assert.ok(/look-folder/.test(home.cls) && /Home · 3 notes · 1 group inside/.test(home.t), 'the group card: its look, and what it holds');
  // the owner's pick (1.4.14): every look wears the same label (name + number of notes) in the same spot, nothing under
  // the card; its ink is fixed (the label is always cream), whatever the theme
  for (const id of [HOME, SAFE]) {
    assert.equal(await ui.count(`${ui.groupKey(id)} .glabel`), 1, 'one label on each look');
    assert.equal(await ui.text(`${ui.groupKey(id)} .glabel small`), id === HOME ? '3 notes' : '1 note', 'it says how many notes');
  }
  assert.equal(await ui.text(`${ui.groupKey(HOME)} .glabel b`), 'Home', 'with the name');
  assert.equal(await ui.count(`${ui.groupKey(HOME)} .f-front .glabel`), 1, 'the folder’s label rides on its front');
  assert.equal(await ui.count('#cards .gfoot, #cards .f-count, #cards .nb-label'), 0, 'no name or count anywhere else');
  const theme = await page.evaluate(() => { const t = document.body.dataset.theme; document.body.dataset.theme = 'night'; return t; });
  assert.equal(await page.$eval(`${ui.groupKey(HOME)} .glabel b`, (b) => getComputedStyle(b).color), 'rgb(59, 50, 38)', 'dark ink on a dark theme too');
  await page.evaluate((t) => { document.body.dataset.theme = t; }, theme);
  // 1.4.70 (the owner's wish: the looks moved in a muddle when pointed at): one timing for the card and every part, the
  // label rides what it sits on, the notebook opens at its rings, a shut group stays closed (list-groups-menus.css)
  {
    const fs = require('fs'); const path = require('path');
    const css = ['list-base.css', 'list-groups-menus.css'].map((f) => fs.readFileSync(path.join(__dirname, '..', 'src', 'css', f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')).join('\n');
    const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1].trim(), body: m[2] }));
    const parts = /\.card\.group\b|\.sheet\b|\.pk\b|\.f-front|\.nb-cover|\.glabel|\.e-front|\.e-seal/;
    for (const r of rules.filter((x) => parts.test(x.sel) && /transition\s*:/.test(x.body) && !/>\s*\.(fav|lockb)/.test(x.sel))) {
      assert.match(r.body, /transition\s*:\s*transform var\(--gmove\)\s*;/, `one timing: ${r.sel}`);
    }
    const moves = rules.filter((x) => /\.card\.group[^,{]*:hover/.test(x.sel) && /transform\s*:/.test(x.body));
    assert.ok(moves.length >= 8, 'the looks still move');
    for (const r of moves) assert.ok(r.sel.split(',').every((one) => one.includes('.card.group:not(.locked):hover')), `a shut group stays closed: ${r.sel}`);
    assert.ok(!moves.some((r) => /\.glabel/.test(r.sel)), 'the label never moves by itself');
    assert.ok(rules.some((r) => /^\.notebook \.nb-cover$/.test(r.sel) && /transform-origin\s*:\s*top center/.test(r.body)), 'the notebook opens at its rings');
    assert.ok(moves.some((r) => /\.nb-cover/.test(r.sel) && /rotateX\(/.test(r.body) && !/rotateY\(/.test(r.body)), 'it lifts, it doesn’t swing sideways');
    assert.ok(await page.$eval(ui.groupKey(SAFE), (c) => c.classList.contains('locked')), 'a shut group card is .locked');
  }

  // ---- open a group, then its sub-group; crumbs; back up
  await ui.click(ui.groupKey(HOME));
  assert.ok(await ui.visible('#groupHead'), 'the group header shows');
  assert.equal(await page.inputValue('#groupName'), 'Home');
  assert.deepEqual((await shown()).sort(), [A, B, KITCHEN].sort(), 'inside: its notes and its sub-group');
  // 1.4.90 (the owner's wish): the tip inside a group is a small button at the bottom, not a line under the cards. A click
  // shows it; Don't show again turns it off for good (main keeps it)
  assert.equal(await ui.text('#tip'), '', 'no tip line under the cards');
  assert.ok(await ui.visible('#tipChip') && !(await ui.visible('#tipBubble')), 'a small Tip button, closed');
  await ui.click('#tipChip');
  assert.ok(await ui.visible('#tipBubble') && /up a level/.test(await ui.text('#tipText')), 'a click shows the tip');
  await ui.click('#tipOk');
  assert.ok(!(await ui.visible('#tipBubble')) && await ui.visible('#tipChip'), 'Got it closes it; the button stays');
  await ui.click('#tipChip');
  await ui.click('#tipNever');
  assert.ok(!(await ui.visible('#tipDock')), 'Don’t show again: gone');
  assert.deepEqual((await ui.get()).settings.tipsOff, ['groupUp'], 'main keeps it');
  await ui.H['settings:set']({}, { tipsOff: ['groupUp', 'nope', 'groupUp'] });
  assert.deepEqual((await ui.get()).settings.tipsOff, ['groupUp'], 'main keeps only known tips, once');
  // 1.4.12 (the owner's wish): the group's bar (Back, name, settings) stays in sight under the search row while the cards scroll
  {
    const vp = page.viewportSize();
    await page.setViewportSize({ width: vp.width, height: 300 });
    await page.evaluate(() => { const v = document.getElementById('viewNotes'); v.scrollTop = v.scrollHeight; });
    await page.waitForTimeout(60); // the scroll event comes with the next frame
    await page.waitForFunction(() => !document.getElementById('viewNotes').classList.contains('scrolling')); // no mouse while it scrolls
    const st = await page.evaluate(() => {
      const v = document.getElementById('viewNotes'); const b = document.getElementById('btnBack').getBoundingClientRect();
      const row = v.querySelector('.searchrow').getBoundingClientRect(); const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
      return { scrolled: v.scrollTop > 0, stuck: v.classList.contains('gstuck'), under: Math.abs(document.getElementById('gStick').getBoundingClientRect().top - row.bottom) < 1.5, back: !!(hit && hit.closest('#btnBack')) };
    });
    assert.deepEqual(st, { scrolled: true, stuck: true, under: true, back: true }, 'scrolled down: the bar sticks under the search row, Back still clickable: ' + JSON.stringify(st));
    await ui.click('#btnGroupSettings');
    assert.ok(await page.evaluate(() => { const p = document.getElementById('tePop'); const r = p.getBoundingClientRect(); return !p.hidden && r.top >= 0 && r.bottom <= innerHeight + 1; }), 'its Edit pop-up opens in sight, the bar still stuck');
    await ui.click('#btnGroupSettings');
    assert.ok(await page.isHidden('#tePop'), 'the button closes it again');
    await page.setViewportSize(vp);
  }
  await ui.click(ui.groupKey(KITCHEN));
  assert.deepEqual(await crumbs(), ['All notes', 'Home', 'Kitchen'], 'crumbs: the way down');
  assert.deepEqual(await shown(), [C]);
  // a new note is made inside the group that is open
  const before = new Set((await ui.get()).notes.map((n) => n.id));
  await ui.click('#btnNew');
  const made = (await ui.get()).notes.find((n) => !before.has(n.id));
  assert.equal(made.groupId, KITCHEN, 'New note inside a group lands in that group');
  await ui.click('#crumbs button.crumb >> nth=1');
  assert.equal(await page.inputValue('#groupName'), 'Home', 'a crumb goes back to that level');
  await ui.click('#btnBack');
  assert.ok(!(await ui.visible('#groupHead')), 'the back button goes up to the top');

  // ---- the mouse's back / forward buttons step through the levels you visited
  await ui.click(ui.groupKey(HOME)); await ui.click(ui.groupKey(KITCHEN));
  const mouse = (b) => page.evaluate((btn) => { window.dispatchEvent(new MouseEvent('mouseup', { button: btn, bubbles: true, cancelable: true })); }, b);
  await page.waitForTimeout(300); await mouse(3); await ui.settle(); // (300 ms: one click can arrive twice, so a second one within 250 ms is ignored)
  assert.equal(await page.inputValue('#groupName'), 'Home', 'mouse back: one level back');
  await page.waitForTimeout(300); await mouse(4); await ui.settle();
  assert.deepEqual(await crumbs(), ['All notes', 'Home', 'Kitchen'], 'mouse forward: forward again');
  await ui.click('#crumbs button.crumb');

  // ---- rename from the header (saved after a short pause in typing)
  await ui.click(ui.groupKey(HOME));
  await ui.type('#groupName', 'Home sweet home');
  assert.equal((await ui.get()).groups.find((g) => g.id === HOME).name, 'Home sweet home', 'the new name is saved');

  // ---- Edit at its Card page (1.4.73: the group settings panel is gone; the bar's button opens Edit there)
  await ui.click('#btnGroupSettings');
  assert.ok(await ui.visible('#tePop'));
  assert.ok(await ui.visible('#tePop .eppage[data-page="card"]') && await page.isHidden('#tePop .eppage[data-page="title"]'), 'at its Card page');
  assert.ok(await page.$eval('#tePages [data-p="card"]', (b) => b.classList.contains('on')), 'Card shown as picked');
  await ui.click('#gStyles button[data-style="envelope"]');
  await ui.click('#gColors button >> nth=5');
  let g = (await ui.get()).groups.find((x) => x.id === HOME);
  assert.equal(g.style, 'envelope', 'its look is saved');
  assert.notEqual(g.color, 'lilac', 'its colour is saved');
  // 1.4.70 (the owner's wish): the panel is only about the group's card; no part for the notes inside
  assert.ok(await page.$eval('#tePop', (x) => !!x.querySelector('#gStyles') && !!x.querySelector('#gColors') && !!x.querySelector('#gNameFont')), 'look, colour and name font');
  assert.equal(await ui.count('#groupPanel, #tePop .gsec, #tePop .gsech, #gNoteColors, #gFont, #gInner, #gNoteDesign, #gNotesCount, #gMixed'), 0, 'no panel, no Notes inside part');
  assert.ok(!(await page.getAttribute('#btnGroupSettings', 'title')).includes('notes'), 'its button says nothing about the notes');
  // the name's own font (1.4.14): on the card's label and in the group's bar; one size for every font
  assert.equal(g.titleFont, 'hand', 'Handwritten until changed');
  await ui.click('#gNameFont button[data-font="medieval"]');
  g = (await ui.get()).groups.find((x) => x.id === HOME);
  assert.equal(g.titleFont, 'medieval', 'the name font is saved');
  assert.ok(await page.$eval('#gNameFont button[data-font="medieval"]', (b) => b.classList.contains('on')), 'and shown as picked');
  assert.equal(await page.$eval('#groupName', (i) => i.dataset.font), 'medieval', 'the group’s bar uses it');
  await ui.click('#gNameFont button[data-font="round"]');
  assert.equal(await page.$eval('#groupName', (i) => getComputedStyle(i).fontSize), '20px', 'the same size in every font');
  assert.equal(await page.$eval('#gTrash', (b) => b.textContent.trim()), 'Delete group…', 'its Delete group button');
  // its Title page: the name, icon and tab colour of the same group
  await ui.click('#tePages [data-p="title"]');
  assert.ok(await ui.visible('#teName') && await page.isHidden('#gStyles'), 'Title: the name and icon');
  assert.equal(await page.inputValue('#teName'), 'Home sweet home', 'with the group’s name');
  await ui.click('#tePages [data-p="card"]');
  if (await ui.visible('#tePop')) await ui.key('Escape');
  assert.ok(!(await ui.visible('#tePop')), 'Escape closes it');
  // several notes at once: pick them (Ctrl+click), right-click → Note design; a picked group counts for every note in it
  await ui.click(ui.noteKey(A), { ctrlKey: true }); await ui.click(ui.groupKey(KITCHEN), { ctrlKey: true });
  await ui.menu(ui.noteKey(A), 'Note design…');
  assert.ok(await ui.visible('#editSheet'), 'Note design… opens the notes’ pop-up');
  assert.equal(await ui.text('#editBox h3'), 'Note design · 3 notes', 'the picked note and the two in the picked group');
  await ui.click('#editColors [data-color="pink"]');
  let d = await ui.get();
  assert.ok([A, C, made.id].every((id) => d.notes.find((n) => n.id === id).color === 'pink'), 'all three turned pink');
  assert.equal(d.notes.find((n) => n.id === B).color, 'mint', 'a note not picked keeps its colour');
  await ui.key('Escape');
  assert.ok(!(await ui.visible('#editSheet')));
  await ui.key('Escape');
  await ui.click('#btnBack');

  // ---- drag & drop
  // 1.3.11: while a note is dragged over another note or a group, that card has the faint outline of a right-clicked card
  const overLook = (from, to) => page.evaluate(([fs, ts]) => {
    const src = document.querySelector(fs); const dst = document.querySelector(ts);
    const dt = new DataTransfer(); const o = { bubbles: true, cancelable: true, dataTransfer: dt };
    src.dispatchEvent(new DragEvent('dragstart', o)); dst.dispatchEvent(new DragEvent('dragenter', o));
    const cs = getComputedStyle(dst); const over = [dst.classList.contains('drop-on'), cs.outlineStyle, cs.outlineWidth, cs.outlineColor];
    src.dispatchEvent(new DragEvent('dragend', o));
    dst.classList.add('ctxon'); const c2 = getComputedStyle(dst); const ctx = [true, c2.outlineStyle, c2.outlineWidth, c2.outlineColor]; dst.classList.remove('ctxon');
    return { over, ctx, left: dst.classList.contains('drop-on') };
  }, [from, to]);
  for (const to of [ui.noteKey(E1), ui.groupKey(HOME)]) {
    const r = await overLook(ui.noteKey(D), to);
    assert.deepEqual(r.over, r.ctx, `dragged over ${to}: the right-click outline`);
    assert.ok(!r.left, 'gone when the drag ends');
  }
  await ui.drag(ui.noteKey(D), ui.noteKey(E1));
  const pair = await where(D);
  assert.ok(pair && pair === await where(E1), 'a note dropped on a note: the two make a new group');
  await ui.drag(ui.groupKey(pair), ui.groupKey(HOME));
  assert.equal(await where(pair), HOME, 'a group dropped on a group goes inside it');
  await ui.click(ui.groupKey(HOME));
  await ui.drag(ui.groupKey(KITCHEN), ui.groupKey(KITCHEN));
  assert.equal(await where(KITCHEN), HOME, 'a group dropped on itself: nothing happens');
  await ui.drag(ui.noteKey(A), '#btnBack');
  assert.equal(await where(A), null, 'dropped on the back button: up one level');
  await ui.click('#btnBack');
  await ui.drag(ui.groupKey(HOME), ui.groupKey(HOME));
  assert.equal(await where(HOME), null);

  // ---- a locked group asks for the password before it opens
  assert.ok(/locked/.test(await page.$eval(ui.groupKey(SAFE), (c) => c.className)), 'the locked group looks locked');
  await ui.click(ui.groupKey(SAFE));
  assert.ok(await ui.modalOpen(), 'it asks for the password');
  await ui.modalOk(['wrong']);
  assert.ok(await ui.modalOpen() && (await ui.text('#mErr')).length > 0, 'a wrong password: the pop-up stays, with a message');
  await ui.modalOk(['pw1234']);
  assert.ok(!(await ui.modalOpen()) && (await shown()).includes(F), 'the right one: the group opens');
  await ui.click('#btnBack');

  // ---- 1.4.73 (the owner's wishes): the group menu. Edit… (Edit title and Group settings in one), then Tags, favourites,
  // its tab; no Open group, Select, Cut or Copy; Delete group at the bottom
  await ui.rclick(ui.groupKey(HOME));
  const gm = await ui.menuLabels();
  assert.deepEqual(gm.slice(0, 4), ['Edit…', 'Tags…', 'Add to favourites', 'Pin as tab'], 'Edit…, Tags…, favourites, then its tab: ' + gm.join(' | '));
  assert.ok(!gm.some((l) => /Open group|Select|Cut|Copy|Edit title|Group settings|Move its notes/.test(l)), 'none of the old lines');
  assert.equal(gm[gm.length - 1], 'Delete group…', 'Delete group at the bottom');
  await ui.key('Escape');
  await ui.menu(ui.groupKey(HOME), 'Pin as tab');
  await ui.rclick(ui.groupKey(HOME));
  assert.deepEqual((await ui.menuLabels()).slice(2, 4), ['Add to favourites', 'Remove from tabs'], 'Remove from tabs under Add to favourites');
  await ui.key('Escape');
  await ui.H['settings:set']({}, { listTabs: [] });
  await ui.menu(ui.groupKey(HOME), 'Edit…');
  assert.ok(await ui.visible('#tePop .eppage[data-page="title"]'), 'Edit… opens at its Title page');
  await ui.key('Escape');

  // ---- ungroup and delete a group, both ask first
  await ui.menu(ui.groupKey(HOME), 'Ungroup…');
  assert.equal(await ui.modalTitle(), 'Are you sure you want to ungroup “Home sweet home”?', 'Ungroup asks, with its name');
  await ui.modalCancel();
  assert.ok((await ui.get()).groups.some((x) => x.id === HOME), 'cancelled: still a group');
  await ui.menu(ui.groupKey(HOME), 'Ungroup…');
  await ui.modalOk();
  d = await ui.get();
  assert.ok(!d.groups.some((x) => x.id === HOME), 'ungrouped');
  assert.equal(d.notes.find((n) => n.id === B).groupId, null, 'its notes moved up a level');
  assert.equal(d.groups.find((x) => x.id === KITCHEN).parentId, null, 'its sub-groups too');
  assert.ok(!d.notes.some((n) => n.deletedAt && [A, B].includes(n.id)), 'no note was deleted');

  // ---- 1.4.9: Undo / Redo of moves (Ctrl+Z / Ctrl+Y), the look of several groups, Move out, Cut / Paste
  await ui.key('Control+z');
  d = await ui.get();
  assert.ok(d.groups.some((x) => x.id === HOME), 'Ctrl+Z: the ungrouped group is back');
  assert.equal(d.notes.find((n) => n.id === B).groupId, HOME); assert.equal(d.groups.find((x) => x.id === KITCHEN).parentId, HOME);
  assert.ok(/Ungroup undone/.test(await ui.text('#toast')), 'and it says so');
  await ui.key('Control+y');
  assert.ok(!(await ui.get()).groups.some((x) => x.id === HOME), 'Ctrl+Y: ungrouped again');
  // the look of several picked groups at once
  await ui.click(ui.groupKey(KITCHEN), { ctrlKey: true }); await ui.click(ui.groupKey(pair), { ctrlKey: true });
  assert.ok(await ui.visible('#bLook'), 'groups picked: a Group look button');
  // 1.4.15 (the owner's wish): the two buttons say what they change: Group look = the groups' cards, Note design = notes
  assert.equal((await ui.text('#bLook')).trim(), 'Group look');
  assert.equal((await ui.text('#bEdit')).trim(), 'Note design');
  assert.ok(/notes inside the selected groups/.test(await page.getAttribute('#bEdit', 'title')), 'Note design says it is for the notes inside');
  await ui.click('#bLook');
  assert.ok(await ui.visible('#lookPop'), 'it opens the looks');
  assert.equal(await ui.text('#lookHead'), '2 groups · their cards, not the notes inside', 'headed with what it changes');
  await ui.click('#lookStyles button[data-style="notebook"]');
  await ui.click('#lookColors [data-gc="mint"]');
  await ui.click('#lookFonts button[data-font="round"]');
  d = await ui.get();
  for (const id of [KITCHEN, pair]) { const gg = d.groups.find((x) => x.id === id); assert.equal(gg.style, 'notebook', 'both got the look'); assert.equal(gg.color, 'mint', 'and the colour'); assert.equal(gg.titleFont, 'round', 'and the name font'); }
  assert.ok(await page.$eval('#lookStyles button[data-style="notebook"]', (b) => b.classList.contains('on')), 'the shared look is lit');
  assert.ok(await page.$eval('#lookFonts button[data-font="round"]', (b) => b.classList.contains('on')), 'the shared name font is lit');
  await ui.key('Escape');
  assert.ok(!(await ui.visible('#lookPop')), 'Escape closes the looks');
  await ui.key('Escape');
  // Move out: the picked ones leave the open group (1.4.87: which stays, empty); Ctrl+Z brings it all back
  await ui.click(ui.groupKey(KITCHEN));
  assert.ok(!(await ui.visible('#bOut')), 'nothing picked: no Move out');
  await ui.click(ui.noteKey(C), { ctrlKey: true }); await ui.click(ui.noteKey(made.id), { ctrlKey: true });
  assert.ok(await ui.visible('#bOut'), 'inside a group: Move out');
  await ui.click('#bOut');
  d = await ui.get();
  assert.equal(d.notes.find((n) => n.id === C).groupId, null); assert.equal(d.notes.find((n) => n.id === made.id).groupId, null, 'both moved out');
  assert.ok(d.groups.some((x) => x.id === KITCHEN), 'the emptied group stays');
  assert.ok(await ui.visible('#groupHead'), 'still open, empty');
  await ui.key('Control+z');
  d = await ui.get();
  assert.ok(d.groups.some((x) => x.id === KITCHEN && x.style === 'notebook'), 'Ctrl+Z: the group is back, with its look');
  assert.equal(d.notes.find((n) => n.id === C).groupId, KITCHEN); assert.equal(d.notes.find((n) => n.id === made.id).groupId, KITCHEN, 'both back inside');
  if (await ui.visible('#groupHead')) await ui.click('#crumbs button.crumb');
  // 1.4.87 (the owner's wish): right-click the empty space → New group: an empty group card, and Edit opens by it at
  // Title to name it; inside a group it is made there; Ctrl+Z takes a new one away
  const had = new Set((await ui.get()).groups.map((x) => x.id));
  await ui.rclick('#cards');
  assert.deepEqual(await ui.menuLabels(), ['New note', 'New group', 'New reminder'], 'the empty space: New group too');
  await ui.menu('#cards', 'New group');
  const ng = (await ui.get()).groups.find((x) => !had.has(x.id));
  assert.ok(ng && ng.parentId === null, 'an empty group at the top');
  assert.ok(await ui.visible(ui.groupKey(ng.id)), 'its card shows');
  assert.equal(await ui.text(`${ui.groupKey(ng.id)} .glabel small`), 'Empty');
  assert.ok(await ui.visible('#tePop .eppage[data-page="title"]'), 'Edit opens at Title');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'teName', 'its name box ready to type');
  await ui.type('#teName', 'Ideas');
  await page.waitForTimeout(400);
  assert.equal((await ui.get()).groups.find((x) => x.id === ng.id).name, 'Ideas', 'named');
  await ui.key('Escape');
  await ui.click(ui.groupKey(ng.id));
  assert.ok(await ui.visible('#groupHead'), 'an empty group opens');
  await ui.menu('#viewNotes', 'New group');
  const inner = (await ui.get()).groups.find((x) => !had.has(x.id) && x.id !== ng.id);
  assert.equal(inner && inner.parentId, ng.id, 'inside the open group');
  await ui.key('Escape');
  await ui.key('Control+z');
  assert.ok(!(await ui.get()).groups.some((x) => x.id === inner.id), 'Ctrl+Z takes it away');
  await ui.key('Control+z');
  assert.ok(!(await ui.get()).groups.some((x) => x.id === ng.id), 'and the first one');
  assert.ok(!(await ui.visible('#groupHead')), 'the view leaves the group that went');
  // Cut and Paste: Ctrl+X, open a group, Ctrl+V; one Ctrl+Z puts both back
  await ui.click(ui.noteKey(A), { ctrlKey: true }); await ui.click(ui.groupKey(pair), { ctrlKey: true });
  await ui.key('Control+x');
  assert.equal(await ui.count('#cards > .card.cut'), 2, 'the cut cards look cut');
  assert.ok(await ui.visible('#bPaste') && (await ui.text('#bulkCount')) === '2 cut', 'the bar offers Paste here');
  await ui.click(ui.groupKey(KITCHEN));
  await ui.key('Control+v');
  d = await ui.get();
  assert.equal(d.notes.find((n) => n.id === A).groupId, KITCHEN); assert.equal(d.groups.find((x) => x.id === pair).parentId, KITCHEN, 'pasted into the open group');
  assert.ok(!(await ui.visible('#bulk')), 'nothing cut any more: the bar goes');
  await ui.key('Control+z');
  d = await ui.get();
  assert.equal(d.notes.find((n) => n.id === A).groupId, null); assert.equal(d.groups.find((x) => x.id === pair).parentId, null, 'one Ctrl+Z: both back');
  await ui.click('#crumbs button.crumb');
  // from the right-click menus: Cut on a card, Paste into a group card
  await ui.menu(ui.noteKey(A), 'Cut (Ctrl+X)');
  await ui.menu(ui.groupKey(KITCHEN), 'Paste into this group (1)');
  assert.equal((await ui.get()).notes.find((n) => n.id === A).groupId, KITCHEN, 'Paste into this group');
  await ui.key('Control+z');
  // Copy: Ctrl+C, then Ctrl+V puts copies in the open group (and again); the originals stay; Ctrl+Z bins the last copies
  const notesNow = async () => (await ui.get()).notes.filter((n) => !n.deletedAt).length;
  const before2 = await notesNow();
  await ui.click(ui.noteKey(A), { ctrlKey: true });
  await ui.key('Control+c');
  assert.equal(await ui.count('#cards > .card.cut'), 0, 'copied cards don’t look cut');
  assert.equal(await ui.text('#bulkCount'), '1 copied');
  await ui.click(ui.groupKey(KITCHEN));
  await ui.key('Control+v');
  d = await ui.get();
  const aCopy = d.notes.find((n) => n.groupId === KITCHEN && n.title === 'Milk' && n.id !== A);
  assert.ok(aCopy, 'a copy of Milk inside Kitchen'); assert.equal(d.notes.find((n) => n.id === A).groupId, null, 'the original stays');
  assert.ok(/Pasted 1 copy/.test(await ui.text('#toast')));
  await ui.key('Control+v');
  assert.equal(await notesNow(), before2 + 2, 'copies can be pasted again');
  await ui.key('Control+z');
  assert.equal(await notesNow(), before2 + 1, 'Ctrl+Z: the last copy goes to the Bin');
  assert.ok(/in the Bin/.test(await ui.text('#toast')));
  await ui.key('Escape');
  await ui.click('#crumbs button.crumb');
  await ui.H['list:trash']({}, aCopy.id); await ui.H['list:destroy']({}, aCopy.id);
  for (const n of (await ui.get()).notes.filter((x) => x.deletedAt && x.title === 'Milk')) await ui.H['list:destroy']({}, n.id);
  await ui.settle();
  // a group can't be pasted inside itself; Escape forgets what was cut
  await ui.click(ui.groupKey(KITCHEN), { ctrlKey: true }); await ui.key('Control+x'); // (1.4.73: a group's menu has no Cut)
  await ui.click(ui.groupKey(KITCHEN));
  await ui.key('Control+v');
  assert.ok(/inside itself/.test(await ui.text('#toast')), 'not inside itself');
  assert.equal((await ui.get()).groups.find((x) => x.id === KITCHEN).parentId, null);
  await ui.key('Escape');
  assert.ok(!(await ui.visible('#bulk')), 'Escape forgets the cut');
  if (await ui.visible('#groupHead')) await ui.click('#crumbs button.crumb');
  // several cards dragged at once are one Undo step
  await ui.click(ui.noteKey(A), { ctrlKey: true }); await ui.click(ui.noteKey(B), { ctrlKey: true });
  await ui.drag(ui.noteKey(A), ui.groupKey(pair));
  d = await ui.get();
  assert.ok(d.notes.find((n) => n.id === A).groupId === pair && d.notes.find((n) => n.id === B).groupId === pair, 'both dragged in');
  await ui.key('Control+z');
  d = await ui.get();
  assert.ok(d.notes.find((n) => n.id === A).groupId === null && d.notes.find((n) => n.id === B).groupId === null, 'one Ctrl+Z: both back');

  await ui.menu(ui.groupKey(KITCHEN), 'Delete group…');
  assert.equal(await ui.modalTitle(), 'Delete “Kitchen”?', 'Delete group asks, with its name');
  assert.ok(/^2 notes will go to the Bin\./.test(await ui.text('#mText')), 'and says how many notes go to the Bin');
  assert.equal(await ui.text('#mOk'), 'Delete group');
  await ui.modalCancel();
  assert.ok(!(await ui.get()).notes.find((n) => n.id === C).deletedAt, 'cancelled: nothing moved');
  await ui.menu(ui.groupKey(KITCHEN), 'Delete group…');
  await ui.modalOk();
  d = await ui.get();
  assert.ok(d.notes.find((n) => n.id === C).deletedAt && d.notes.find((n) => n.id === made.id).deletedAt, 'its notes are in the Bin');
  await ui.menu(ui.groupKey(SAFE), 'Locked');
  assert.ok(!(await ui.get()).notes.find((n) => n.id === F).deletedAt, 'a locked group can’t be binned');
  await ui.done();
  console.log('ok');
  process.exit(0);
})();
