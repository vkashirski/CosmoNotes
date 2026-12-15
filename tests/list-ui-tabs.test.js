'use strict';
// The notes list's tab bar, in a real browser (tests/helpers/list-ui.js): a group pinned as a tab (right-click → Pin as tab,
// dragging its card onto the bar, edit mode's + Group), the group tab as its own place (it opens at the group, Back / Esc
// stop there, its path starts there, a new note goes in it), moving tabs (edit mode, drag, the tab's menu), hiding Locked,
// unpinning, a hidden group never pinned, a locked pinned group asking for the password, and the order kept by main.
// 1.4.33: icons: a group's own (optional: none = only its name), on its tab and its bar; Icon / Icon + name / Name per tab;
// Favourites, Locked and the Bin keep theirs. 1.4.73: Edit: name, icon, the tab's colour and how strong, how it shows in
// one pop-up (the built-in tabs' name and icon greyed out), plus the group card's look on its Card page. Moving a tab with the real mouse: it follows, the others slide aside before the drop.
// 1.4.44: the Sidebar view instead of the tab bar (Settings → General → Layout). 1.4.73: a right-click on the empty space of
// the bar or the sidebar shows / hides Locked. 1.4.81: one click on a sidebar group opens it with its tree, or closes both
// (fast clicks all count; the arrow is no button). 1.4.80: notes added to the sidebar (Shortcuts): a card's menu → Add to
// sidebar, a click opens the note, their order, the Bin and a hidden group hide a row, a locked note's row, main's cleaning.
// 1.4.86: the same shortcuts are the note tabs of the Tabs layout (1.5.4: a card's Add to ▸ Tabs / Sidebar, a click opens the note).
const assert = require('assert');

(async () => {
  let A, B, C, D, F, L, HOME, KITCHEN, WORK, SAFE;
  const ui = await require('./helpers/list-ui')(async (s) => {
    await s.password();
    A = await s.note({ title: 'Milk' });
    B = await s.note({ title: 'Bread' });
    C = await s.note({ title: 'Spoons' });
    D = await s.note({ title: 'Report' });
    F = await s.note({ title: 'Diary' });
    L = await s.note({ title: 'Loose one', color: 'pink' });
    KITCHEN = await s.group([C], { name: 'Kitchen' });
    HOME = await s.group([A, B, KITCHEN], { name: 'Home', color: 'lilac' });
    WORK = await s.group([D], { name: 'Work' });
    SAFE = await s.group([F], { name: 'Safe' });
    await s.lock(SAFE);
  });
  const { page } = ui;
  const order = () => page.$$eval('#tabs > .tab:not([hidden])', (ts) => ts.map((t) => t.dataset.key || t.dataset.tab));
  const saved = async () => (await ui.get()).settings.listTabs.map((t) => (t.group ? `g:${t.group}` : t.id + (t.hidden ? '-' : '')));
  const on = () => page.$eval('#tabs > .tab.on', (t) => t.dataset.key || t.dataset.tab);
  const crumbs = () => page.$$eval('#crumbs .crumb', (c) => c.map((x) => x.textContent.trim()));
  const shown = async () => (await ui.keys()).map((k) => k.slice(2));

  // ---- the first order, and nothing pinned
  assert.deepEqual(await order(), ['notes', 'favs', 'locks', 'bin', 'settings'], 'the first order');
  assert.deepEqual(await saved(), ['favs', 'locks', 'bin'], 'main keeps the order of the tabs between Notes and Settings');

  // ---- right-click a group card → Pin as tab
  await ui.menu(ui.groupKey(HOME), 'Pin as tab');
  assert.deepEqual(await saved(), ['favs', 'locks', 'bin', `g:${HOME}`], 'pinned at the end');
  assert.deepEqual(await order(), ['notes', 'favs', 'locks', 'bin', `g:${HOME}`, 'settings']);
  const tab = `#tabs .gtab[data-key="g:${HOME}"]`;
  assert.equal(await ui.text(`${tab} .gtname`), 'Home', 'the tab says the group’s name');
  assert.equal(await ui.text(`${tab} .count`), '3', 'and how many notes it holds');
  await ui.rclick(ui.groupKey(HOME));
  assert.ok((await ui.menuLabels()).includes('Remove from tabs') && !(await ui.menuLabels()).includes('Pin as tab'), 'a pinned group’s menu offers to remove it');
  await ui.key('Escape');

  // ---- the group tab is its own place
  await ui.click(tab);
  assert.equal(await on(), `g:${HOME}`, 'its tab is the one open');
  assert.deepEqual((await shown()).sort(), [A, B, KITCHEN].sort(), 'it opens at the group itself');
  assert.deepEqual(await crumbs(), ['Home'], 'its path starts at the group: no All notes');
  assert.ok(await page.isHidden('#btnBack'), 'no Back at its top');
  await ui.key('Escape');
  assert.deepEqual((await shown()).sort(), [A, B, KITCHEN].sort(), 'Esc stays at its top');
  await ui.click(ui.groupKey(KITCHEN));
  assert.equal(await on(), `g:${HOME}`, 'a group inside stays in the tab');
  assert.deepEqual(await crumbs(), ['Home', 'Kitchen']);
  assert.ok(!(await page.isHidden('#btnBack')), 'Back shows inside');
  await ui.key('Escape');
  assert.deepEqual((await shown()).sort(), [A, B, KITCHEN].sort(), 'Esc goes up to the tab’s top, no further');
  const before = new Set((await ui.get()).notes.map((n) => n.id));
  await ui.click('#btnNew');
  const made = (await ui.get()).notes.find((n) => !before.has(n.id));
  assert.equal(made.groupId, HOME, 'a new note goes into the tab’s group');
  await ui.H['list:close-note']({}, made.id); await ui.settle();
  // Notes starts at the top again; Settings and back returns to the group tab
  await ui.tab('notes');
  assert.equal(await on(), 'notes');
  assert.ok((await shown()).includes(HOME) && (await shown()).includes(WORK), 'Notes: the top level');
  await ui.click(tab);
  await ui.tab('settings');
  await ui.tab('settings');
  assert.equal(await on(), `g:${HOME}`, 'clicking Settings again goes back to the group tab');

  // ---- dragging a group card onto the bar pins it
  await ui.tab('notes');
  await ui.drag(ui.groupKey(WORK), '#tabs');
  assert.deepEqual(await saved(), ['favs', 'locks', 'bin', `g:${HOME}`, `g:${WORK}`], 'dropped on the bar: pinned');

  // ---- a hidden group is never pinned, and its card's menu stays as it is
  await ui.rclick(ui.groupKey(SAFE));
  assert.ok(!(await ui.menuLabels()).includes('Pin as tab'), 'a locked group’s menu: no Pin as tab');
  await ui.key('Escape');

  // ---- edit mode: + Group, moving, hiding Locked, unpinning
  await ui.click('#btnTabsEdit');
  assert.ok(await page.$eval('#tabs', (b) => b.classList.contains('editing')), 'the bar is in edit mode');
  assert.ok(await ui.visible('#tabAddGroup'), '+ Group shows');
  await ui.click('#tabAddGroup');
  const offered = await ui.menuLabels();
  assert.deepEqual(offered, ['Home › Kitchen'], 'only groups not pinned yet, with their path; never a hidden one');
  await page.locator('#ctx button', { hasText: 'Kitchen' }).first().dispatchEvent('click'); await ui.settle();
  assert.deepEqual(await saved(), ['favs', 'locks', 'bin', `g:${HOME}`, `g:${WORK}`, `g:${KITCHEN}`]);
  // drag Work before Favourites with the real mouse (pointer events, not the browser's drag and drop)
  const mid = async (sel) => { const b = await page.locator(sel).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  const [wx, wy] = await mid(`#tabs [data-key="g:${WORK}"]`);
  const [fx, fy] = await mid('#tabs [data-key="favs"]');
  await page.mouse.move(wx, wy);
  await page.mouse.down();
  await page.mouse.move(wx - 10, wy, { steps: 3 });
  assert.ok(await page.$eval(`#tabs [data-key="g:${WORK}"]`, (t) => t.classList.contains('tdrag')), 'the tab lifts as it is dragged');
  await page.mouse.move(fx - 20, fy, { steps: 8 });
  assert.equal((await order())[1], `g:${WORK}`, 'the others slide aside before the drop: its new place shows');
  assert.deepEqual(await saved(), ['favs', 'locks', 'bin', `g:${HOME}`, `g:${WORK}`, `g:${KITCHEN}`], 'nothing saved before the drop');
  const box = await page.locator(`#tabs [data-key="g:${WORK}"]`).boundingBox();
  assert.ok(Math.abs(box.x + box.width / 2 - (fx - 20)) < 30, 'it follows the mouse');
  await page.mouse.up();
  await ui.settle();
  assert.deepEqual(await saved(), [`g:${WORK}`, 'favs', 'locks', 'bin', `g:${HOME}`, `g:${KITCHEN}`], 'a tab dragged before another');
  assert.equal((await order())[0], 'notes', 'Notes stays first');
  assert.ok(!(await page.$eval(`#tabs [data-key="g:${WORK}"]`, (t) => t.classList.contains('tdrag'))), 'let go: it lands');
  assert.notEqual(await on(), `g:${WORK}`, 'the drop opens no tab');
  // Esc while dragging: back where it was, nothing saved
  const [hx, hy] = await mid(`#tabs [data-key="g:${HOME}"]`);
  await page.mouse.move(hx, hy);
  await page.mouse.down();
  await page.mouse.move(fx - 20, fy, { steps: 8 });
  await ui.key('Escape');
  await page.mouse.up();
  await ui.settle();
  assert.deepEqual(await saved(), [`g:${WORK}`, 'favs', 'locks', 'bin', `g:${HOME}`, `g:${KITCHEN}`], 'Esc: nothing moved');
  assert.deepEqual((await order()).slice(1), [`g:${WORK}`, 'favs', 'locks', 'bin', `g:${HOME}`, `g:${KITCHEN}`, 'settings'], 'Esc: the bar as saved');
  assert.ok(await page.$eval('#tabs', (b) => b.classList.contains('editing')), 'Esc while dragging leaves edit mode on');
  // hide Locked: still there faded while editing, gone after Done
  await ui.click('#tabs [data-key="locks"] .teye');
  assert.ok((await saved()).includes('locks-'), 'Locked hidden');
  assert.ok(await ui.visible('#tabs [data-key="locks"]'), 'while editing it still shows');
  await ui.click(`#tabs [data-key="g:${KITCHEN}"] .tx`);
  assert.ok(!(await saved()).includes(`g:${KITCHEN}`), '× unpins a group');
  await ui.click('#btnTabsEdit');
  assert.deepEqual(await order(), ['notes', `g:${WORK}`, 'favs', 'bin', `g:${HOME}`, 'settings'], 'after Done: Locked hidden');
  // 1.4.73: a right-click on the bar's empty space shows Locked again, or hides it; and Locked's own menu hides it
  await ui.rclick('#tabs');
  assert.deepEqual(await ui.menuLabels(), ['Show Locked tab', '-', 'Edit tabs'], 'the empty space: Locked and Edit tabs');
  await ui.key('Escape');
  await ui.menu('#tabs', 'Show Locked tab');
  assert.ok(!(await saved()).includes('locks-') && await ui.visible('#tabs [data-key="locks"]'), 'Locked shows again');
  await ui.menu('#tabs', 'Hide Locked tab');
  assert.ok((await saved()).includes('locks-'), 'and hides again: ' + (await saved()).join());
  assert.ok(!(await ui.visible('#tabs [data-key="locks"]')), 'and hides again (gone from the bar)');
  await ui.menu('#tabs', 'Show Locked tab');
  await ui.menu('#tabs [data-key="locks"]', 'Hide Locked tab');
  assert.ok((await saved()).includes('locks-'), 'Locked’s own menu hides it');
  await ui.rclick(`#tabs [data-key="g:${WORK}"]`);
  assert.ok(!(await ui.menuLabels()).some((l) => /Locked/.test(l)), 'a tab’s own menu: nothing about Locked');
  await ui.key('Escape');

  // ---- the tab's own menu: Move right, Remove from tabs
  await ui.menu(`#tabs [data-key="g:${WORK}"]`, 'Move right');
  assert.deepEqual((await saved()).slice(0, 2), ['favs', `g:${WORK}`], 'Move right');
  await ui.click(`#tabs [data-key="g:${WORK}"]`);
  await ui.menu(`#tabs [data-key="g:${WORK}"]`, 'Remove from tabs');
  assert.ok(!(await saved()).includes(`g:${WORK}`), 'removed');
  assert.equal(await on(), 'notes', 'the open group tab that was removed: Notes');
  assert.ok((await ui.get()).groups.some((g) => g.id === WORK), 'the group itself is untouched');

  // ---- 1.4.33: icons. A group without one: only its name (no dot)
  const htab = `#tabs [data-key="g:${HOME}"]`;
  assert.equal(await ui.count(`${htab} > svg`), 0, 'no icon yet: no icon on its tab');
  assert.equal(await ui.count(`${htab} .gdot`), 0, 'and no colour dot');
  await ui.rclick(htab);
  assert.deepEqual((await ui.menuLabels()).filter((l) => /Icon|Show|title|settings/i.test(l)), [], 'one Edit…: no Icon… / Show… / Edit title… / Group settings… lines');
  await ui.key('Escape');
  await ui.menu(htab, 'Edit…');
  assert.ok(await ui.visible('#tePop'), 'the Edit pop-up opens');
  assert.ok(await ui.visible('#tePop .eppage[data-page="title"]') && await ui.visible('#tePages'), 'at Title, with a Card page (a group)');
  assert.equal(await page.inputValue('#teName'), 'Home', 'with the group’s name');
  assert.equal(await ui.count('#teIcons button[data-icon]:not([data-icon=""]):not([disabled])'), 40, 'all 40 icons to pick from');
  assert.ok(await ui.visible('#teShow'), 'how it shows is always there for a tab');
  assert.ok(await page.$eval('#teShow [data-v="icon"]', (b) => b.disabled) && !(await page.$eval('#teShow [data-v="name"]', (b) => b.disabled)), 'no icon: only Name');
  // the name: on the tab as it is typed, kept by main
  await page.fill('#teName', 'House');
  assert.equal(await ui.text(`${htab} .gtname`), 'House', 'the tab shows the new name at once');
  await page.waitForTimeout(400); await ui.settle();
  assert.equal((await ui.get()).groups.find((g) => g.id === HOME).name, 'House', 'main keeps the new name');
  await page.fill('#teName', 'Home');
  await ui.key('Enter');
  assert.ok(await page.isHidden('#tePop'), 'Enter closes it');
  await ui.settle();
  assert.equal((await ui.get()).groups.find((g) => g.id === HOME).name, 'Home', 'closing saves the name at once');
  await ui.menu(htab, 'Edit…');
  await ui.click('#teIcons [data-icon="home"]');
  assert.equal((await ui.get()).groups.find((g) => g.id === HOME).icon, 'home', 'main keeps the group’s icon');
  assert.equal(await ui.count(`${htab} > svg`), 1, 'its tab wears it');
  assert.ok(await ui.visible('#teShow'), 'now Icon / Icon + name / Name');
  await ui.click('#teShow [data-v="icon"]');
  assert.ok(await page.$eval(htab, (t) => t.classList.contains('t-icon')), 'icon only');
  assert.ok(await page.isHidden(`${htab} .gtname`), 'no name shown');
  assert.ok((await ui.get()).settings.listTabs.some((t) => t.group === HOME && t.show === 'icon'), 'main keeps how it shows');
  await ui.key('Escape');
  assert.ok(await page.isHidden('#tePop'), 'Esc closes it');
  await ui.click(htab);
  assert.ok(await page.$eval('#gIcon', (x) => x.classList.contains('own')), 'the group’s bar wears its icon too');
  // the Bin keeps its name and trash can (greyed out): only how it shows changes
  await ui.menu('#tabs [data-key="bin"]', 'Edit…');
  assert.ok(await page.$eval('#teName', (x) => x.disabled && x.value === 'Bin'), 'a built-in tab: its name greyed out');
  assert.ok(await page.$eval('#teIcons', (g) => g.classList.contains('off') && [...g.querySelectorAll('button')].every((b) => b.disabled)), 'and its icons too');
  assert.equal(await page.$eval('#teIcons button.on', (b) => b.dataset.icon), 'trash', 'its own icon marked');
  await ui.click('#teShow [data-v="icon"]');
  assert.ok(await page.$eval('#tabs [data-key="bin"]', (t) => t.classList.contains('t-icon') && !!t.querySelector('svg.tbin')), 'the Bin as its icon only');
  await ui.click('#teShow [data-v="name"]');
  assert.ok(await page.$eval('#tabs [data-key="bin"]', (t) => t.classList.contains('t-name')), 'the Bin as its name only');
  await ui.key('Escape');
  // No icon: back to its name only, whatever it was set to show
  await ui.menu(ui.groupKey(KITCHEN), 'Edit…');
  await ui.click('#teIcons [data-icon="food"]');
  assert.equal((await ui.get()).groups.find((g) => g.id === KITCHEN).icon, 'food', 'a group that isn’t a tab gets one too (right-click its card)');
  assert.ok(await page.isHidden('#teShow'), 'it has no tab: nothing to choose about one');
  await ui.key('Escape');
  await ui.menu(htab, 'Edit…');
  await ui.click('#teIcons .noicon');
  assert.equal((await ui.get()).groups.find((g) => g.id === HOME).icon, null, 'No icon');
  assert.ok(await page.$eval(htab, (t) => t.classList.contains('t-name') && !t.querySelector(':scope > svg')), 'its name only again');
  await ui.key('Escape');
  await ui.H['groups:update']({}, HOME, { icon: 'nope' });
  assert.equal((await ui.get()).groups.find((g) => g.id === HOME).icon, null, 'main takes only one of the 40');

  // ---- 1.4.73: a tab's colour (both layouts) and how strong it shows (10–65%, 1.4.79), in Edit under the icons
  await ui.menu(htab, 'Edit…');
  assert.equal(await ui.count('#teFirst [data-tc]'), 10, 'No colour and 9 colours');
  // 1.5.20: the plus at their end shows 15 more; a colour from there keeps them open the next time
  assert.ok(await page.isHidden('#teMore'), 'the 18 more wait behind the plus');
  assert.ok(await page.$eval('#teFirst', (x) => x.lastElementChild.id === 'tePlus'), 'the plus is at the end');
  await ui.click('#tePlus');
  assert.ok(await page.isVisible('#teMore'));
  assert.equal(await ui.count('#teMore [data-tc]'), 18);
  // 1.5.21: they stand right under the nine, three to a column
  const cols = (sel) => page.$$eval(sel, (l) => l.map((b) => Math.round(b.getBoundingClientRect().left)));
  const nine = (await cols('#teFirst [data-tc]')).slice(1);
  assert.deepEqual(await cols('#teMore [data-tc]'), [...nine, ...nine], 'in the same columns');
  await ui.click('#teMore [data-tc="navy"]');
  assert.equal((await ui.get()).groups.find((g) => g.id === HOME).tabColor, 'navy', 'one of the 18 is kept');
  await ui.click('#tePlus');
  assert.ok(await page.isHidden('#teMore') && await page.$eval('#tePlus', (b) => b.classList.contains('on')), 'closed again: the plus is marked, its colour is in there');
  await ui.key('Escape');
  await ui.menu(htab, 'Edit…');
  assert.ok(await page.isVisible('#teMore'), 'opened again: its colour shows');
  await ui.click('#teFirst [data-tc=""]');
  await ui.key('Escape');
  await ui.menu(htab, 'Edit…');
  assert.ok(await page.isHidden('#teMore'));
  assert.ok(await page.$eval('#teAlpha', (x) => x.disabled), 'no colour yet: no strength to set');
  await ui.click('#teColors [data-tc="sky"]');
  let hg = (await ui.get()).groups.find((g) => g.id === HOME);
  assert.deepEqual([hg.tabColor, hg.tabAlpha], ['sky', 0.4], 'main keeps the colour, at 40% at first');
  assert.ok(await page.$eval(htab, (t) => t.classList.contains('tint') && t.style.getPropertyValue('--ta') === '40%'), 'its tab wears it');
  assert.ok(await page.$eval('#tePrev', (t) => t.classList.contains('tint') && t.textContent.includes('Home')), 'the pop-up shows the tab as it looks');
  assert.ok(!(await page.$eval('#teAlpha', (x) => x.disabled)), 'now its strength can be set');
  await page.$eval('#teAlpha', (x) => { x.value = '60'; x.dispatchEvent(new Event('input', { bubbles: true })); x.dispatchEvent(new Event('change', { bubbles: true })); });
  await ui.settle();
  assert.equal((await ui.get()).groups.find((g) => g.id === HOME).tabAlpha, 0.6, 'a stronger colour is kept');
  assert.equal(await ui.text('#teAlphaOut'), '60%');
  assert.equal(await page.$eval(htab, (t) => t.style.getPropertyValue('--ta')), '60%', 'and shown on the tab');
  assert.equal(await page.$eval('#teAlpha', (x) => [x.min, x.max].join('-')), '10-65', 'from 10% to 65%');
  await ui.key('Escape');
  // a built-in tab's colour: kept in its tab's entry; No colour takes it away
  await ui.menu('#tabs [data-key="bin"]', 'Edit…');
  assert.ok(await ui.visible('#teColors') && !(await page.$eval('#teColors [data-tc="coral"]', (b) => b.disabled)), 'the Bin can have a colour');
  assert.ok(await page.isHidden('#tePages'), 'and has no Card page');
  await ui.click('#teColors [data-tc="coral"]');
  let bt = (await ui.get()).settings.listTabs.find((t) => t.id === 'bin');
  assert.deepEqual([bt.tabColor, bt.tabAlpha, bt.show], ['coral', 0.4, 'name'], 'kept with how it shows');
  assert.ok(await page.$eval('#tabs [data-key="bin"]', (t) => t.classList.contains('tint')), 'the Bin’s tab wears it');
  await ui.click('#teColors [data-tc=""]');
  bt = (await ui.get()).settings.listTabs.find((t) => t.id === 'bin');
  assert.ok(!('tabColor' in bt) && !('tabAlpha' in bt) && bt.show === 'name', 'No colour: gone, the rest kept');
  assert.ok(!(await page.$eval('#tabs [data-key="bin"]', (t) => t.classList.contains('tint'))));
  await ui.key('Escape');
  // 1.5.20: Notes has a colour too (settings.placeColors); its name and icon stay, it has no Show and no Move
  await ui.menu('#tabs [data-tab="notes"]', 'Edit…');
  assert.equal(await ui.text('#teHead'), 'Edit Notes');
  assert.ok(await page.$eval('#teName', (x) => x.disabled && x.value === 'Notes') && await page.$eval('#teIcons', (x) => [...x.querySelectorAll('button')].every((b) => b.disabled)), 'its name and icon can’t change');
  assert.ok(await page.isHidden('#teShow'));
  await ui.click('#teColors [data-tc="teal"]');
  await page.$eval('#teAlpha', (x) => { x.value = '55'; x.dispatchEvent(new Event('input', { bubbles: true })); x.dispatchEvent(new Event('change', { bubbles: true })); });
  await ui.settle();
  assert.deepEqual((await ui.get()).settings.placeColors, { notes: { tabColor: 'teal', tabAlpha: 0.55 } });
  assert.ok(await page.$eval('#tabs [data-tab="notes"]', (t) => t.classList.contains('tint') && t.style.getPropertyValue('--ta') === '55%'), 'its tab wears it');
  await ui.key('Escape');
  await ui.H['settings:set']({}, { placeColors: { notes: { tabColor: 'nope' }, rem: { tabColor: 'plum', tabAlpha: 9 }, bin: { tabColor: 'sky' } } });
  assert.deepEqual((await ui.get()).settings.placeColors, { rem: { tabColor: 'plum', tabAlpha: 0.65 } }, 'cleaned: known places, colours and strengths');
  await ui.H['settings:set']({}, { placeColors: { notes: { tabColor: 'denim' } } });
  assert.equal((await ui.get()).settings.placeColors.notes.tabColor, 'navy', 'a colour gone since 1.5.20: its nearest');
  await ui.H['settings:set']({}, { placeColors: {} });
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await ui.settle();
  // main takes only its colours and strengths
  await ui.H['groups:update']({}, HOME, { tabAlpha: 5 });
  assert.equal((await ui.get()).groups.find((g) => g.id === HOME).tabAlpha, 0.65, 'at most 65%');
  await ui.H['groups:update']({}, HOME, { tabColor: 'nope', tabAlpha: 0.01 });
  hg = (await ui.get()).groups.find((g) => g.id === HOME);
  assert.deepEqual([hg.tabColor, hg.tabAlpha], [null, 0.1], 'an unknown colour: none; at least 10%');
  await ui.H['groups:update']({}, HOME, { tabColor: 'lime', tabAlpha: 0.5 });

  // ---- main cleans what it is sent: unknown tabs, twice the same, a group that doesn't exist; the built-in ones come back
  await ui.H['settings:set']({}, { listTabs: [{ id: 'bin', show: 'icon' }, { id: 'bin' }, { id: 'nope' }, { group: 'missing' }, { group: HOME, show: 'huge' }, { id: 'favs', hidden: true }] });
  assert.deepEqual(await saved(), ['bin', `g:${HOME}`, 'favs', 'locks'], 'cleaned: only Locked can be hidden, missing ones added');
  assert.deepEqual((await ui.get()).settings.listTabs.slice(0, 2), [{ id: 'bin', show: 'icon' }, { group: HOME }], 'only icon / name / both (both is the first way: not written)');
  await ui.H['settings:set']({}, { listTabs: [{ id: 'bin', tabColor: 'nope' }, { id: 'favs', tabColor: 'teal', tabAlpha: 0.33 }, { group: HOME, tabColor: 'sky' }] });
  assert.deepEqual((await ui.get()).settings.listTabs.slice(0, 3), [{ id: 'bin' }, { id: 'favs', tabColor: 'teal', tabAlpha: 0.35 }, { group: HOME }], 'a built-in tab’s colour cleaned; a group’s lives on the group');

  // ---- a pinned group locked again: its tab shows a lock and no count, and opening it asks for the password
  await ui.H['settings:set']({}, { listTabs: [{ group: SAFE }] });
  await page.evaluate(() => window.dispatchEvent(new Event('focus'))); // the list loads main's data again (as on focus)
  await ui.settle();
  assert.equal(await ui.count(`#tabs [data-key="g:${SAFE}"] .count`), 0, 'a hidden group’s tab: no count');
  assert.equal(await ui.count(`#tabs [data-key="g:${SAFE}"] .tlock`), 1, 'but a lock');
  await ui.menu(`#tabs [data-key="g:${SAFE}"]`, 'Edit…');
  assert.ok(await page.$eval('#teName', (x) => x.disabled) && await page.$eval('#teIcons', (g) => g.classList.contains('off')), 'a hidden group: its name and icon stay as they are');
  await ui.key('Escape');
  await ui.click(`#tabs [data-key="g:${SAFE}"]`);
  assert.ok(await ui.modalOpen(), 'it asks for the password');
  await ui.modalOk(['pw1234']);
  assert.equal(await on(), `g:${SAFE}`, 'then the group tab opens');
  assert.deepEqual(await shown(), [F]);

  // ---- 1.4.44: the Sidebar view (Settings → General → Layout, under Colour Theme): the places, the top-level groups and the
  // tags down the left side; the tab bar and the tag row hide. A click works like the tab or the group card, a card dropped
  // on a group moves into it, a tag finds its notes everywhere; main keeps the choice (and nothing else)
  await ui.H['settings:set']({}, { listTabs: [] }); // (no group tab open)
  await ui.H['list:tags']({}, [D], { add: ['urgent'] });
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await ui.settle();
  const side = (key) => `#side [data-side="${key}"]`;
  const sideOn = () => page.$$eval('#side .sitem.on', (xs) => xs.map((x) => x.dataset.side));
  assert.ok(await page.isHidden('#side') && await ui.visible('#tabs'), 'Tabs is the first way: no sidebar');
  await ui.section('general');
  const layouts = () => page.$$eval('#sView .layout', (bs) => bs.map((b) => b.dataset.v + (b.classList.contains('on') ? '*' : '')));
  assert.deepEqual(await layouts(), ['tabs*', 'sidebar'], 'Layout: Tabs picked');
  assert.ok(await page.evaluate(() => !!(document.querySelector('#sTheme').compareDocumentPosition(document.querySelector('#sView')) & Node.DOCUMENT_POSITION_FOLLOWING)), 'below the colour theme');
  await ui.click('#sView [data-v="sidebar"]');
  assert.equal((await ui.get()).settings.listView, 'sidebar', 'main keeps it');
  assert.ok(await ui.visible('#side') && await page.isHidden('#tabs'), 'the sidebar shows, the tab bar hides');
  assert.deepEqual(await layouts(), ['tabs', 'sidebar*']);
  // 1.4.45: Settings turns the sidebar into its sections (the one #setNav moves in); the arrow goes back
  assert.ok(await ui.visible('#side #setNav') && await ui.visible('#sideBack') && await page.isHidden('#sideList') && await page.isHidden('#sideFoot'), 'Settings: the sidebar shows its sections');
  assert.equal(await ui.count('#viewSettings #setNav'), 0, 'not a second one beside the section');
  await ui.click('#side #setNav [data-sec="notes"]');
  assert.ok(await ui.visible('#viewSettings .setsec[data-sec="notes"]'), 'a section picked in the sidebar shows');
  assert.equal(await page.$eval('#side #setNav [data-sec="notes"]', (b) => b.classList.contains('on')), true, 'and is marked');
  await ui.click('#side #setNav [data-sec="general"]');
  // 1.4.47 (the owner's pick): "Settings" on top is only a title; "Back to notes" is at the bottom, under the sections
  assert.equal(await page.$eval('#sideTitle', (x) => x.tagName + ':' + x.textContent.trim()), 'DIV:Settings', 'the title is only text');
  assert.ok(await page.evaluate(() => document.querySelector('#side #setNav').getBoundingClientRect().bottom <= document.querySelector('#sideBack').getBoundingClientRect().top), 'Back to notes is below the sections');
  assert.equal((await ui.text('#sideBack')).trim(), 'Back to notes');
  await ui.click('#sideBack');
  assert.ok(await page.isHidden('#viewSettings') && await ui.visible('#sideList') && await page.isHidden('#sideBack'), 'Back to notes: the notes, the places again');
  assert.equal(await ui.count('#viewSettings #setNav'), 1, 'the sections are back in Settings');
  // 1.4.47: the sidebar's Settings has the Settings tab's own cog (it had a sun); Esc in Settings goes back too
  assert.equal(await page.$eval('#side [data-side="settings"] svg', (x) => x.outerHTML), await page.$eval('.tab[data-tab="settings"] svg', (x) => x.outerHTML), 'the cog');
  await ui.click(side('settings'));
  assert.ok(await ui.visible('#viewSettings'));
  await ui.section('feedback');
  // 1.4.61 (the owner's wish): the settings search is always there, whatever Feedback shows (1.4.47 hid it in a form)
  assert.ok(await ui.visible('#sq'), 'Feedback\u2019s choices: the settings search is there');
  await ui.click('#fbPick [data-kind="bug"]');
  assert.ok(await ui.visible('#sq'), 'inside a request: still there');
  await ui.click('#fbBack');
  assert.ok(await ui.visible('#sq'), 'back to the choices: there');
  await ui.key('Escape');
  assert.ok(await page.isHidden('#viewSettings') && await ui.visible('#sideList'), 'Esc: back to the notes');
  const rows = await page.$$eval('#sideList .sitem', (xs) => xs.map((x) => x.dataset.side));
  assert.deepEqual(rows, ['notes', 'favs', 'rem', 'locks', `g:${HOME}`, `g:${SAFE}`, `g:${WORK}`, 't:urgent'], 'places, the top-level groups A–Z (Kitchen is inside Home, closed), the tags');
  await ui.click(side(`g:${HOME}`));
  assert.deepEqual(await sideOn(), [`g:${HOME}`], 'a group: its view opens');
  assert.equal(await ui.count(`#cards [data-key="g:${KITCHEN}"]`), 1, 'the group itself, with Kitchen inside');
  assert.ok(await page.isHidden('#tagRow'), 'the tag row hides (the tags are in the sidebar)');
  await ui.drag(ui.noteKey(A), side(`g:${WORK}`));
  assert.equal((await ui.get()).notes.find((n) => n.id === A).groupId, WORK, 'a card dropped on a group moves into it');
  await ui.click(side('t:urgent'));
  assert.deepEqual(await sideOn(), ['notes', 't:urgent'], 'a tag: the top of All notes, filtered');
  assert.deepEqual(await shown(), [D], 'it finds the note inside a group');
  await ui.click(side('t:urgent'));
  assert.deepEqual(await sideOn(), ['notes'], 'again: the filter goes');
  await ui.click(side('favs'));
  assert.deepEqual(await sideOn(), ['favs'], 'Favourites');
  await ui.click(side('rem'));
  assert.deepEqual(await sideOn(), ['rem'], 'Reminders: the clock button’s filter');
  // 1.5.20: every place's colour can change here (All notes and Reminders too); never its name or icon
  for (const [k, label] of [['notes', 'All notes'], ['favs', 'Favourites'], ['rem', 'Reminders'], ['locks', 'Locked']]) {
    await ui.menu(side(k), 'Edit…');
    assert.ok(await page.$eval('#teName', (x, l) => x.disabled && x.value === l, label) && await page.$eval('#teIcons .on', (b) => b.disabled), `${label}: its name and icon stay`);
    await ui.click('#teColors [data-tc="pink"]');
    assert.ok(await page.$eval(side(k), (b) => b.classList.contains('tint')), `${label}: its row wears the colour`);
    assert.ok(!(await page.$eval('#teAlpha', (x) => x.disabled)), `${label}: and how strong`);
    await ui.click('#teColors [data-tc=""]');
    assert.ok(!(await page.$eval(side(k), (b) => b.classList.contains('tint'))), `${label}: No colour`);
    await ui.key('Escape');
  }
  assert.deepEqual((await ui.get()).settings.placeColors, {}, 'No colour leaves nothing behind');
  assert.equal(await page.getAttribute('#btnRem', 'aria-pressed'), 'true');
  await ui.click(side('notes'));
  assert.equal(await page.getAttribute('#btnRem', 'aria-pressed'), 'false', 'All notes ends it');
  // ---- 1.4.90 (the owner's wishes): New reminder is as big as New note; the scrollbar's room is always kept, so the rows
  // keep their width when the list starts to scroll; the favourites can show under Favourites (main keeps it)
  const sizeOf = (sel) => page.$eval(sel, (x) => { const r = x.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; });
  assert.deepEqual(await sizeOf('#sideNewRem'), await sizeOf('#sideNew'), 'New reminder: the size of New note');
  assert.equal(await page.$eval('#sideList', (x) => getComputedStyle(x).scrollbarGutter), 'stable', 'the scrollbar has its room even with nothing to scroll');
  const rowW = () => page.$eval(side('notes'), (x) => x.getBoundingClientRect().width);
  const w0 = await rowW();
  await page.$eval('#sideList', (x) => x.append(Object.assign(document.createElement('div'), { id: 'tall', style: 'height: 3000px; flex: none' })));
  assert.ok(await page.$eval('#sideList', (x) => x.scrollHeight > x.clientHeight), '(the list scrolls now)');
  assert.equal(await rowW(), w0, 'and the rows keep their width');
  await page.$eval('#tall', (x) => x.remove());
  // 1.4.94 (the owner's wish): the Favourites row itself opens and closes them, like a group's row (no button of its own)
  const favsExp = () => page.getAttribute(side('favs'), 'aria-expanded');
  assert.equal(await favsExp(), null, 'no favourites: Favourites has no arrow');
  await ui.H['list:favorite']({}, [WORK, B], true);
  await page.evaluate(() => window.dispatchEvent(new Event('focus'))); await ui.settle();
  assert.equal(await favsExp(), 'false', 'with favourites: its arrow, closed at first');
  assert.equal(await ui.count(`${side('favs')} .schev.shut`), 1, 'the arrow in the row\u2019s left edge, as a group\u2019s');
  assert.equal(await ui.count('#side .sfavs'), 0, 'closed at first');
  const iconLeft = (sel) => page.$eval(`${sel} .si`, (x) => x.getBoundingClientRect().left);
  assert.equal(await iconLeft(side('favs')), await iconLeft(side(`g:${HOME}`)), 'the places\u2019 icons in line with the groups\u2019');
  assert.equal(await iconLeft(side('notes')), await iconLeft(side('favs')), 'and with each other');
  await ui.click(side('notes'));
  await ui.click(side('favs'));
  assert.equal((await ui.get()).settings.sideFavs, true, 'a click opens them; main keeps it open');
  assert.deepEqual(await sideOn(), ['favs'], 'and shows the Favourites view');
  assert.equal(await favsExp(), 'true');
  const favKeys = () => page.$$eval('#side .sfavs .sitem', (xs) => xs.map((x) => x.dataset.side).sort());
  assert.deepEqual(await favKeys(), [`fg:${WORK}`, `fn:${B}`].sort(), 'the favourite group and note, under Favourites');
  assert.ok(await iconLeft(`#side [data-side="fg:${WORK}"]`) - await iconLeft(side('favs')) >= 10, 'a step further in');
  await ui.click(`#side [data-side="fg:${WORK}"]`);
  assert.deepEqual(await sideOn(), [`g:${WORK}`], 'a favourite group opens');
  await ui.click(`#side [data-side="fn:${B}"]`);
  assert.ok((await ui.get()).notes.find((n) => n.id === B).open, 'a favourite note opens its window');
  await ui.H['list:close-note']({}, B);
  await ui.rclick(side('favs'));
  assert.ok((await ui.menuLabels()).includes('Hide favourites here'), 'its right-click hides them too');
  await ui.key('Escape');
  await ui.click(side('favs'));
  assert.deepEqual(await sideOn(), ['favs'], 'from elsewhere: the Favourites view');
  assert.equal(await ui.count('#side .sfavs'), 1, 'they stay open');
  await ui.click(side('favs'));
  assert.equal(await ui.count('#side .sfavs'), 0, 'clicked while shown: they close');
  assert.deepEqual(await sideOn(), ['favs'], 'and the Favourites view stays (1.4.95)');
  assert.equal((await ui.get()).settings.sideFavs, false);
  await ui.click(side('favs'));
  assert.equal(await ui.count('#side .sfavs'), 1, 'again: they open, still in Favourites');
  assert.deepEqual(await sideOn(), ['favs']);
  await ui.click(side('favs'));
  assert.equal((await ui.get()).settings.sideFavs, false);
  // 1.4.96 (the owner's wish): the arrow is a button of its own: it only shows or hides them, the view stays
  await ui.click(side('notes'));
  await ui.click(`${side('favs')} .schev.fold`);
  assert.equal(await ui.count('#side .sfavs'), 1, 'the arrow shows them');
  assert.deepEqual(await sideOn(), ['notes'], 'and the view stays where it was');
  assert.equal(await page.getAttribute(`${side('favs')} .schev`, 'aria-expanded'), 'true');
  // 1.5.6: no line over the arrow (the folds' border-top hit it: list-groups-menus.css details.fold)
  assert.equal(await page.$eval(`${side('favs')} .schev.fold`, (e) => getComputedStyle(e).borderTopWidth), '0px', 'no line over the arrow');
  await ui.click(`${side('favs')} .schev.fold`);
  assert.equal(await ui.count('#side .sfavs'), 0, 'again: hidden');
  assert.deepEqual(await sideOn(), ['notes']);
  assert.equal((await ui.get()).settings.sideFavs, false);
  await ui.H['settings:set']({}, { sideFavs: 'yes' });
  assert.equal((await ui.get()).settings.sideFavs, true, 'main keeps only true or false');
  await ui.H['settings:set']({}, { sideFavs: false });
  await ui.H['list:favorite']({}, [WORK, B], false);
  await ui.click(side('notes'));
  // ---- 1.4.45: the groups are a tree: opening Home opened it in the sidebar too, Kitchen under it, a step further in
  const left = (sel) => page.$eval(`${sel} .si`, (x) => x.getBoundingClientRect().left);
  const opened = async () => (await ui.get()).settings.sideOpen;
  assert.ok(await ui.visible(side(`g:${KITCHEN}`)), 'a group opened: the groups inside it show under it');
  assert.ok(await left(side(`g:${KITCHEN}`)) - await left(side(`g:${HOME}`)) >= 10, 'nested a little further in');
  assert.ok(await left(side(`g:${HOME}`)) > await left(side('notes')) - 1, 'the top-level groups are not left of the places');
  assert.deepEqual(await opened(), [HOME], 'main keeps it open');
  assert.equal(await page.getAttribute(side(`g:${HOME}`), 'aria-expanded'), 'true');
  assert.equal(await ui.count(`${side(`g:${WORK}`)} .schev svg`), 0, 'a group with none inside: no arrow');
  assert.equal(await ui.count(`${side(`g:${WORK}`)} .schev.fold`), 0, 'and nothing to click');
  // 1.4.96 (the owner's wish): the arrow is a button of its own: it only opens or closes the tree, the view stays
  await ui.click(`${side(`g:${HOME}`)} .schev.fold`);
  assert.equal(await ui.count(side(`g:${KITCHEN}`)), 0, 'the arrow closes the tree');
  assert.deepEqual([await opened(), await sideOn()], [[], ['notes']], 'and the view stays where it was');
  await ui.click(`${side(`g:${HOME}`)} .schev.fold`);
  assert.ok(await ui.visible(side(`g:${KITCHEN}`)), 'again: open');
  assert.deepEqual([await opened(), await sideOn()], [[HOME], ['notes']]);
  // 1.4.81 (the owner's wish): one click does both. On the group shown: its tree shuts and it closes (up to All notes); on
  // it again: it opens with its tree. As fast as you click: no double-click timer
  assert.deepEqual(await sideOn(), ['notes'], 'All notes is shown, Home’s groups still show');
  await ui.click(`${side(`g:${HOME}`)} .sl`);
  assert.deepEqual(await sideOn(), [`g:${HOME}`], 'a click on a group that isn’t shown opens it');
  assert.ok(await ui.visible(side(`g:${KITCHEN}`)), 'with its groups');
  await ui.click(`${side(`g:${HOME}`)} .sl`);
  assert.equal(await ui.count(side(`g:${KITCHEN}`)), 0, 'a click on the open group hides the groups inside');
  assert.deepEqual(await opened(), []);
  assert.deepEqual(await sideOn(), ['notes'], 'and closes it: All notes is shown');
  await ui.click(`${side(`g:${HOME}`)} .sl`);
  assert.ok(await ui.visible(side(`g:${KITCHEN}`)), 'again: open, with its groups');
  assert.deepEqual(await opened(), [HOME]);
  assert.deepEqual(await sideOn(), [`g:${HOME}`], 'and it is the place shown');
  const spam = async (key, n) => {
    const b = await page.locator(side(key)).boundingBox();
    for (let i = 0; i < n; i++) await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    await ui.settle();
  };
  await spam(`g:${HOME}`, 7);
  assert.equal(await ui.count(side(`g:${KITCHEN}`)), 0, '7 fast clicks: every one counts (closed)');
  assert.deepEqual([await opened(), await sideOn()], [[], ['notes']]);
  await spam(`g:${HOME}`, 4);
  assert.deepEqual([await opened(), await sideOn()], [[], ['notes']], '4 more: closed again');
  await spam(`g:${HOME}`, 1);
  assert.ok(await ui.visible(side(`g:${KITCHEN}`)), 'one more: open');
  assert.deepEqual([await opened(), await sideOn()], [[HOME], [`g:${HOME}`]]);
  await ui.click(`${side(`g:${HOME}`)} .schev.fold`);
  assert.deepEqual([await opened(), await sideOn()], [[], [`g:${HOME}`]], 'the arrow on the group shown: its tree closes, it stays shown');
  assert.equal(await ui.count(side(`g:${KITCHEN}`)), 0);
  await ui.click(`${side(`g:${HOME}`)} .schev.fold`);
  assert.deepEqual([await opened(), await sideOn()], [[HOME], [`g:${HOME}`]]);
  // while a group is open, the other groups fade to 75% (not the open one, nor the groups around it)
  const dimmed = () => page.$$eval('#side .sitem.sdim', (xs) => xs.map((x) => x.dataset.side));
  assert.ok(!(await dimmed()).includes(`g:${HOME}`) && (await dimmed()).includes(`g:${WORK}`), 'Work fades, Home doesn’t');
  assert.equal(await page.$eval(side(`g:${WORK}`), (x) => getComputedStyle(x).opacity), '0.75');
  assert.ok(!(await page.$$eval('#side .sitem.sdim', (xs) => xs.some((x) => !x.dataset.side.startsWith('g:')))), 'only groups fade');
  await ui.click(side(`g:${KITCHEN}`));
  assert.deepEqual(await sideOn(), [`g:${KITCHEN}`], 'a group inside: it is the place shown');
  assert.ok(!(await dimmed()).includes(`g:${HOME}`) && !(await dimmed()).includes(`g:${KITCHEN}`), 'the group around it doesn’t fade');
  await ui.click(side(`g:${KITCHEN}`));
  assert.deepEqual(await sideOn(), [`g:${HOME}`], 'closing a group inside goes up to the group around it');
  assert.ok(await ui.visible(side(`g:${KITCHEN}`)), 'which stays open');
  await ui.click(side(`g:${KITCHEN}`));
  assert.deepEqual(await sideOn(), [`g:${KITCHEN}`]);
  // the place shown is a little clearer: a short bar at its left, in the window's own ink (no accent colour)
  const onBar = await page.$eval('#side .sitem.on', (x) => getComputedStyle(x, '::before').content);
  assert.notEqual(onBar, 'none', 'the place shown has its bar');
  // ---- right-click a group: its card's menu (Edit… = name, icon, colour, card), and Move up / Move down
  assert.ok(await page.$eval(side(`g:${HOME}`), (x) => x.classList.contains('tint') && x.style.getPropertyValue('--tc') !== ''), 'a group’s colour shows in the sidebar too');
  assert.ok(await page.$eval(side(`g:${HOME}`), (x) => getComputedStyle(x).boxShadow.includes('inset')), 'with a thin edge of its colour (1.4.75)');
  // 1.5.7 (the owner's wish): the arrow's hover button on a coloured row is its colour, not the grey one (--soft2) of a row
  // with no colour
  await page.hover(`${side(`g:${HOME}`)} .schev.fold`);
  const [ownBtn, greyBtn] = await page.$eval(`${side(`g:${HOME}`)} .schev.fold`, (x) => { const g = document.createElement('i'); g.style.background = 'var(--soft2)'; document.body.append(g); const grey = getComputedStyle(g).backgroundColor; g.remove(); return [getComputedStyle(x).backgroundColor, grey]; });
  assert.notEqual(ownBtn, greyBtn, 'a coloured row\u2019s arrow button is not the grey one');
  assert.notEqual(ownBtn, 'rgba(0, 0, 0, 0)', 'and it shows');
  await page.mouse.move(600, 600);
  // 1.4.77: hovering shows 13% more of its colour (a row that isn't the one shown)
  const bgOf = () => page.$eval(side(`g:${HOME}`), (x) => [x.classList.contains('on'), getComputedStyle(x).backgroundColor, x.style.getPropertyValue('--ta')]);
  assert.ok(await page.$eval(side(`g:${HOME}`), (x) => /^#/.test(x.style.getPropertyValue('--tfo'))), 'words for the stronger colour when it is the row shown (1.4.77)');
  await page.mouse.move(600, 600);
  const [isOn, rest, ta] = await bgOf();
  await page.hover(side(`g:${HOME}`));
  const [, hover] = await bgOf();
  if (!isOn) {
    const alpha = (c) => Number((c.match(/[\d.]+(?=\)$)/) || ['1'])[0]);
    assert.ok(Math.abs(alpha(hover) - alpha(rest) - 0.13) < 0.02, `hover: 13% more of the colour (${ta}: ${rest} → ${hover})`);
  }
  await page.mouse.move(600, 600);
  await ui.rclick(side(`g:${HOME}`));
  const gm = await ui.menuLabels();
  assert.ok(gm.includes('Edit…') && gm.includes('Move down') && !gm.includes('Move up'), 'the group menu, with a move down (it is first)');
  await page.locator('#ctx button', { hasText: 'Edit…' }).first().dispatchEvent('click'); await ui.settle();
  assert.ok(await ui.visible('#tePop'), 'Edit… opens the pop-up');
  const pr = await page.$eval('#tePop', (x) => x.getBoundingClientRect().left);
  const sr = await page.$eval('#side', (x) => x.getBoundingClientRect().right);
  assert.ok(pr >= sr - 4, 'beside the sidebar, not over it');
  await ui.click('#teIcons [data-icon="heart"]');
  assert.equal((await ui.get()).groups.find((g) => g.id === HOME).icon, 'heart', 'the icon is saved');
  assert.ok(await page.$eval(`${side(`g:${HOME}`)} .si`, (x) => x.innerHTML.includes('svg')), 'and shows in the sidebar');
  // its place stays when the pages switch, even after a change re-draws the row it opened by
  const at = async () => page.$eval('#tePop', (x) => { const r = x.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top)]; });
  const at0 = await at();
  await ui.click('#tePages [data-p="card"]');
  await ui.click('#gStyles button[data-style="folder"]');
  assert.equal((await ui.get()).groups.find((g) => g.id === HOME).style, 'folder');
  assert.deepEqual(await at(), at0, 'Card: it stays put');
  await ui.click('#tePages [data-p="title"]');
  assert.deepEqual(await at(), at0, 'back at Title: still in the same place');
  await ui.key('Escape');
  // ---- each section is put in order by itself: dragging with the real mouse, or the menu
  const sorder = async (sec) => page.$$eval(`#sideList [data-sec="${sec}"] > .sitem, #sideList [data-sec="${sec}"] > .snode`, (xs) => xs.map((x) => x.dataset.node || x.dataset.side));
  const sideSaved = async () => (await ui.get()).settings.sideOrder;
  const mid2 = async (sel) => { const b = await page.locator(sel).first().boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  const [wx2, wy2] = await mid2(side(`g:${WORK}`));
  const [hx2, hy2] = await mid2(side(`g:${HOME}`));
  await page.mouse.move(wx2, wy2);
  await page.mouse.down();
  await page.mouse.move(wx2, wy2 - 10, { steps: 3 });
  assert.ok(await page.$eval(`#sideList .snode[data-node="g:${WORK}"]`, (x) => x.classList.contains('sdrag')), 'the row lifts as it is dragged');
  await page.mouse.move(hx2, hy2 - 8, { steps: 10 });
  assert.equal((await sorder('groups'))[0], `g:${WORK}`, 'the others slide aside before the drop');
  assert.deepEqual((await sideSaved()).groups, [], 'nothing saved before the drop');
  await page.mouse.up();
  await ui.settle();
  assert.deepEqual(await sorder('groups'), [`g:${WORK}`, `g:${HOME}`, `g:${SAFE}`], 'Work dragged above Home');
  assert.deepEqual((await sideSaved()).groups, [WORK, HOME, SAFE], 'main keeps the order');
  assert.ok(await ui.visible(side(`g:${KITCHEN}`)), 'Home moved with its open tree');
  assert.notDeepEqual(await sideOn(), [`g:${WORK}`], 'the drop opens nothing');
  // Esc while dragging: back where it was
  const [sx2, sy2] = await mid2(side(`g:${SAFE}`));
  const [wx3, wy3] = await mid2(side(`g:${WORK}`));
  await page.mouse.move(sx2, sy2);
  await page.mouse.down();
  await page.mouse.move(wx3, wy3 - 8, { steps: 10 });
  await ui.key('Escape');
  await page.mouse.up();
  await ui.settle();
  assert.deepEqual(await sorder('groups'), [`g:${WORK}`, `g:${HOME}`, `g:${SAFE}`], 'Esc: nothing moved');
  // a group can't leave its siblings: Kitchen is alone inside Home (nothing to move); the places and the tags have their own
  await ui.menu(side('favs'), 'Move up');
  assert.deepEqual(await sorder('places'), ['favs', 'notes', 'rem', 'locks'], 'a place moved up by the menu');
  assert.deepEqual((await sideSaved()).places, ['favs', 'notes', 'rem', 'locks']);
  assert.deepEqual(await sorder('groups'), [`g:${WORK}`, `g:${HOME}`, `g:${SAFE}`], 'the groups stay as they were');
  await ui.H['list:tags']({}, [B], { add: ['shop'] });
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await ui.settle();
  assert.deepEqual(await sorder('tags'), ['t:shop', 't:urgent'], 'tags A–Z at first');
  await ui.menu(side('t:urgent'), 'Move up');
  assert.deepEqual(await sorder('tags'), ['t:urgent', 't:shop'], 'a tag moved up');
  assert.deepEqual((await sideSaved()).tags, ['urgent', 'shop']);
  // Locked hidden: a right-click on the sidebar's empty space shows it again (1.4.73), and it keeps its place
  await ui.menu(side('locks'), 'Hide Locked tab');
  assert.equal(await ui.count(side('locks')), 0, 'Locked hidden (as in the tab bar)');
  await ui.menu(side('rem'), 'Move up');
  assert.deepEqual((await sideSaved()).places, ['favs', 'rem', 'notes', 'locks'], 'hidden Locked keeps its place in the order');
  await ui.rclick('#sideList');
  assert.deepEqual(await ui.menuLabels(), ['Show Locked tab'], 'the sidebar’s empty space: Locked');
  await ui.key('Escape');
  await ui.menu('#sideList', 'Show Locked tab');
  assert.deepEqual(await sorder('places'), ['favs', 'rem', 'notes', 'locks']);
  // main takes only what it knows: known places, groups that exist, tags the list may see
  await ui.H['settings:set']({}, { sideOrder: { places: ['bin', 'favs', 'favs'], groups: ['nope', HOME], tags: ['urgent', 'ghost'] }, sideOpen: ['nope', HOME, HOME] });
  let so = await sideSaved();
  assert.deepEqual([so.places, so.groups, so.tags, await opened()], [['favs'], [HOME], ['urgent'], [HOME]], 'main cleans the order and the open groups');
  await ui.H['settings:set']({}, { sideOrder: { places: ['favs', 'rem', 'notes', 'locks'], groups: [WORK, HOME, SAFE], tags: ['urgent', 'shop'] } });
  // ---- the width: dragged at the edge, 20% narrower to 20% wider than 212 px; a double-click puts it back
  const sideW = () => page.$eval('#side', (x) => Math.round(x.getBoundingClientRect().width));
  assert.equal(await sideW(), 212, 'the usual width');
  const grip = async (dx) => {
    const [gx, gy] = await mid2('#sideGrip');
    await page.mouse.move(gx, gy);
    await page.mouse.down();
    await page.mouse.move(gx + dx, gy, { steps: 6 });
    await page.mouse.up();
    await ui.settle();
  };
  await grip(30);
  assert.equal(await sideW(), 242, 'wider');
  assert.equal((await ui.get()).settings.sideWidth, 242, 'main keeps it');
  await grip(200);
  assert.equal(await sideW(), 254, 'never more than 20% wider');
  await grip(-300);
  assert.equal(await sideW(), 170, 'never more than 20% narrower');
  await page.dblclick('#sideGrip');
  await ui.settle();
  assert.equal(await sideW(), 212, 'a double-click: the usual width');
  assert.equal((await ui.get()).settings.sideWidth, null);
  await ui.H['settings:set']({}, { sideWidth: 9999 });
  assert.equal((await ui.get()).settings.sideWidth, 254, 'main keeps it in the range');
  await ui.H['settings:set']({}, { sideWidth: null });
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await ui.settle();
  await ui.page.setViewportSize({ width: 460, height: 700 });
  await ui.settle();
  assert.ok(await page.$eval('#side', (x) => x.getBoundingClientRect().width) < 80 && await page.isHidden(`${side('notes')} .sl`), 'a narrow window: a rail of icons');
  await ui.page.setViewportSize({ width: 1100, height: 800 });
  await ui.settle();
  // ---- 1.4.80: notes added to the sidebar ("Shortcuts": pinned means on top). Right-click a card → Add to sidebar
  const sideNotes = async () => (await ui.get()).settings.sideNotes;
  const refresh = async () => { await page.evaluate(() => window.dispatchEvent(new Event('focus'))); await ui.settle(); };
  const shortcuts = () => page.$$eval('#sideList [data-sec="notes"] > .sitem', (xs) => xs.map((x) => x.dataset.side));
  assert.deepEqual(await sideNotes(), [], 'none at first');
  assert.equal(await ui.count('#sideList [data-sec="notes"]'), 0, 'no Shortcuts section while there are none');
  await ui.click(side('notes'));
  await ui.rclick(ui.noteKey(L));
  await ui.subMenu('Add to');
  assert.ok((await ui.subLabels()).includes('Sidebar'), 'a card’s menu: Add to ▸ Sidebar');
  await ui.key('Escape');
  await ui.menu(ui.noteKey(L), 'Add to › Sidebar');
  assert.deepEqual(await sideNotes(), [L], 'main keeps it');
  assert.deepEqual(await shortcuts(), [`n:${L}`], 'its row shows under Shortcuts');
  assert.equal(await ui.text('#sideList [data-sec="notes"] .shead'), 'Shortcuts');
  assert.equal(await ui.text(`${side(`n:${L}`)} .sl`), 'Loose one', 'the row says the note’s title');
  assert.ok(await page.$eval(`${side(`n:${L}`)} .spaper`, (x) => x.style.background !== ''), 'a little sheet of its colour');
  const secs = await page.$$eval('#sideList > nav', (xs) => xs.map((x) => x.dataset.sec));
  assert.deepEqual(secs.slice(0, 3), ['places', 'notes', 'groups'], 'Shortcuts sit between the places and the groups');
  await ui.rclick(ui.noteKey(L));
  await ui.subMenu('Add to');
  assert.ok((await ui.subLabels()).includes('Sidebar ✓'), 'then its line is ticked');
  await ui.key('Escape');
  const noteBefore = JSON.stringify((await ui.get()).notes.find((n) => n.id === L));
  // a click opens the note, as its card does; an open one has a dot
  await ui.click(side(`n:${L}`));
  assert.ok((await ui.get()).notes.find((n) => n.id === L).open, 'a click opens the note');
  await refresh();
  assert.equal(await ui.count(`${side(`n:${L}`)} .sopen`), 1, 'an open note’s row has a dot');
  await ui.H['list:close-note']({}, L);
  await refresh();
  assert.equal(await ui.count(`${side(`n:${L}`)} .sopen`), 0);
  // more of them: in the order added; Move up / down and dragging keep their own order
  await ui.click(`${side(`g:${HOME}`)}`);
  await ui.menu(ui.noteKey(B), 'Add to › Sidebar');
  assert.deepEqual(await shortcuts(), [`n:${L}`, `n:${B}`], 'added at the end');
  await ui.rclick(side(`n:${B}`));
  const rowMenu = await ui.menuLabels();
  assert.equal(rowMenu[0], 'Move up', 'a row’s menu: Move up first');
  assert.ok(rowMenu.includes('Note design…') && rowMenu.includes('Add to'), 'then the card’s own menu');
  await ui.key('Escape');
  await ui.menu(side(`n:${B}`), 'Move up');
  assert.deepEqual(await shortcuts(), [`n:${B}`, `n:${L}`], 'Bread moved up');
  assert.deepEqual(await sideNotes(), [B, L], 'main keeps the order');
  assert.deepEqual((await ui.get()).settings.sideOrder.groups, [WORK, HOME, SAFE], 'the groups’ order is untouched');
  // the Bin hides its row, Restore brings it back where it was; deleted for good, it's gone from the list too
  await ui.H['list:trash']({}, L);
  await refresh();
  assert.deepEqual(await shortcuts(), [`n:${B}`], 'in the Bin: no row');
  assert.deepEqual(await sideNotes(), [B, L], 'but it stays in the list');
  await ui.H['list:restore']({}, L);
  await refresh();
  assert.deepEqual(await shortcuts(), [`n:${B}`, `n:${L}`], 'restored: back in its place');
  // a note inside a hidden group has no row; a note with its own lock shows what its card shows
  await ui.H['groups:hide']({}, SAFE); // (opened with the password earlier)
  await ui.H['settings:set']({}, { sideNotes: [B, L, F, 'nope', L] });
  await refresh();
  assert.deepEqual(await sideNotes(), [B, L, F], 'main keeps notes that exist, each once');
  assert.deepEqual(await shortcuts(), [`n:${B}`, `n:${L}`], 'Diary (inside the locked Safe) has no row');
  await ui.H['list:set-locked']({}, L, true, 'pw1234');
  await refresh();
  assert.equal(await ui.text(`${side(`n:${L}`)} .sl`), 'Locked note', 'a locked note’s row hides its title');
  assert.equal(await ui.count(`${side(`n:${L}`)} .spaper`), 0, 'and has a lock instead of its colour');
  await ui.rclick(side(`n:${L}`));
  assert.ok((await ui.menuLabels()).includes('Add to') && !(await ui.menuLabels()).includes('Note design…'), 'a locked one: only the locked card’s menu, and Add to');
  await ui.subMenu('Add to');
  assert.deepEqual(await ui.subLabels(), ['Sidebar ✓'], 'with only what it is in, to take it off');
  await ui.key('Escape');
  await ui.H['list:set-locked']({}, L, false, 'pw1234');
  await ui.H['settings:set']({}, { sideNotes: [B] });
  await ui.H['list:set-locked']({}, L, true, 'pw1234');
  await refresh();
  await ui.click(side('notes'));
  await ui.rclick(ui.noteKey(L));
  assert.ok(!(await ui.menuLabels()).includes('Add to'), 'a locked note isn’t added');
  await ui.key('Escape');
  await ui.H['list:set-locked']({}, L, false, 'pw1234');
  await ui.H['settings:set']({}, { sideNotes: [B, L] });
  await refresh();
  // only the sidebar changed, never the note
  const noteAfter = JSON.parse(JSON.stringify((await ui.get()).notes.find((n) => n.id === L)));
  const was = JSON.parse(noteBefore);
  assert.deepEqual([noteAfter.title, noteAfter.groupId, noteAfter.pinned, noteAfter.favorite], [was.title, was.groupId, was.pinned, was.favorite], 'the note itself is the same');
  // Remove from sidebar (its row's menu)
  await ui.menu(side(`n:${B}`), 'Add to › Sidebar');
  assert.deepEqual(await sideNotes(), [L]);
  assert.deepEqual(await shortcuts(), [`n:${L}`]);
  await ui.H['settings:set']({}, { listView: 'huge' });
  assert.equal((await ui.get()).settings.listView, 'sidebar', 'main takes only tabs or sidebar');
  await ui.click(side('settings'));
  await ui.click('#sView [data-v="tabs"]');
  assert.ok(await page.isHidden('#side') && await ui.visible('#tabs'), 'Tabs again');
  assert.equal((await ui.get()).settings.listView, 'tabs');
  // 1.4.86 (the owner's wish): the shortcuts are the note tabs of the Tabs layout. One list: added in either layout, it
  // shows in both, in the same order
  const noteTabs = () => page.$$eval('#tabs > .ntab:not([hidden])', (ts) => ts.map((t) => t.dataset.key));
  const ntab = (id) => `#tabs .ntab[data-key="n:${id}"]`;
  await ui.tab('notes');
  assert.deepEqual(await noteTabs(), [`n:${L}`], 'the sidebar’s shortcut is a tab here');
  assert.equal(await ui.text(`${ntab(L)} .gtname`), 'Loose one', 'the tab says the note’s title');
  assert.equal((await page.$eval(ntab(L), (t) => t.textContent)).trim(), 'Loose one', 'a closed note’s tab shows only its title (no "null")');
  assert.ok(await page.$eval(`${ntab(L)} .spaper`, (x) => x.style.background !== ''), 'with a little sheet of its colour');
  const bar = await order();
  assert.equal(bar[bar.length - 2], `n:${L}`, 'after the other tabs, before Settings');
  await ui.rclick(ui.noteKey(L));
  await ui.subMenu('Add to');
  assert.ok((await ui.subLabels()).includes('Tabs ✓') && !(await ui.subLabels()).some((x) => /Sidebar/.test(x)), 'Tabs: the card’s menu says Tabs, not Sidebar');
  await ui.key('Escape');
  await ui.menu(ui.noteKey(L), 'Add to › Tabs');
  assert.deepEqual(await sideNotes(), [], 'removed from the one list');
  assert.deepEqual(await noteTabs(), []);
  await ui.menu(ui.noteKey(L), 'Add to › Tabs');
  assert.deepEqual(await sideNotes(), [L], 'Add to ▸ Tabs adds to the same list');
  assert.deepEqual(await noteTabs(), [`n:${L}`]);
  assert.equal(await on(), 'notes', 'a note’s tab is never the place shown');
  await ui.click(ntab(L));
  assert.ok((await ui.get()).notes.find((n) => n.id === L).open, 'a click opens the note');
  assert.equal(await on(), 'notes', 'and the list stays where it was');
  await ui.H['list:close-note']({}, L);
  await ui.H['settings:set']({}, { sideNotes: [B, L] });
  await refresh();
  assert.deepEqual(await noteTabs(), [`n:${B}`, `n:${L}`], 'in the list’s order');
  await ui.rclick(ntab(L));
  const tabMenu = await ui.menuLabels();
  assert.equal(tabMenu[0], 'Move left', 'a note tab’s menu: Move left first');
  assert.ok(tabMenu.includes('Note design…') && tabMenu.includes('Add to'), 'then the card’s own menu');
  await ui.key('Escape');
  await ui.menu(ntab(L), 'Move left');
  assert.deepEqual(await sideNotes(), [L, B], 'moved in the one list');
  await ui.H['list:trash']({}, L); // (Loose one: no tag, so the sidebar's tag order is untouched)
  await refresh();
  assert.deepEqual(await noteTabs(), [`n:${B}`], 'in the Bin: no tab');
  await ui.H['list:restore']({}, L);
  // and the sidebar shows the same, in the same order
  await ui.H['settings:set']({}, { listView: 'sidebar' });
  await refresh();
  assert.deepEqual(await shortcuts(), [`n:${L}`, `n:${B}`], 'the sidebar has what the tabs have');
  await ui.H['settings:set']({}, { listView: 'tabs', sideNotes: [] });
  await refresh();
  // 1.4.45: a tag only a hidden note has is forgotten by the sidebar's order, on disk too (no tag of a locked note stays)
  await ui.H['list:set-locked']({}, D, true, 'pw1234');
  assert.deepEqual((await ui.get()).settings.sideOrder.tags, ['shop'], 'urgent (only on Report, now locked) is gone from the order');
  assert.ok(!JSON.stringify(require('./helpers/app').readJSON('settings.json')).includes('urgent'), 'and from settings.json');

  await ui.done();
  console.log('ok');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
