'use strict';
// The notes list's tab bar, in a real browser (tests/helpers/list-ui.js): a group pinned as a tab (right-click → Pin as tab,
// dragging its card onto the bar, edit mode's + Group), the group tab as its own place (it opens at the group, Back / Esc
// stop there, its path starts there, a new note goes in it), moving tabs (edit mode, drag, the tab's menu), hiding Locked,
// unpinning, a hidden group never pinned, a locked pinned group asking for the password, and the order kept by main.
// 1.4.33: icons: a group's own (optional: none = only its name), on its tab and its bar; Icon / Icon + name / Name per tab;
// Favourites, Locked and the Bin keep theirs. Edit title: name, icon and how it shows in one pop-up (the built-in tabs'
// name and icon greyed out). Moving a tab with the real mouse: it follows, the others slide aside before the drop.
// 1.4.44: the Sidebar view instead of the tab bar (Settings → General → Layout).
const assert = require('assert');

(async () => {
  let A, B, C, D, F, HOME, KITCHEN, WORK, SAFE;
  const ui = await require('./helpers/list-ui')(async (s) => {
    await s.password();
    A = await s.note({ title: 'Milk' });
    B = await s.note({ title: 'Bread' });
    C = await s.note({ title: 'Spoons' });
    D = await s.note({ title: 'Report' });
    F = await s.note({ title: 'Diary' });
    await s.note({ title: 'Loose one' });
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
  assert.deepEqual((await ui.menuLabels()).filter((l) => /Icon|Show/.test(l)), [], 'one Edit title…, no Icon… / Show… lines');
  await ui.key('Escape');
  await ui.menu(htab, 'Edit title…');
  assert.ok(await ui.visible('#iconPop'), 'the Edit title pop-up opens');
  assert.equal(await page.inputValue('#iconName'), 'Home', 'with the group’s name');
  assert.equal(await ui.count('#iconGrid button[data-icon]:not([data-icon=""]):not([disabled])'), 40, 'all 40 icons to pick from');
  assert.ok(await ui.visible('#iconShow'), 'how it shows is always there for a tab');
  assert.ok(await page.$eval('#iconShow [data-v="icon"]', (b) => b.disabled) && !(await page.$eval('#iconShow [data-v="name"]', (b) => b.disabled)), 'no icon: only Name');
  // the name: on the tab as it is typed, kept by main
  await page.fill('#iconName', 'House');
  assert.equal(await ui.text(`${htab} .gtname`), 'House', 'the tab shows the new name at once');
  await page.waitForTimeout(400); await ui.settle();
  assert.equal((await ui.get()).groups.find((g) => g.id === HOME).name, 'House', 'main keeps the new name');
  await page.fill('#iconName', 'Home');
  await ui.key('Enter');
  assert.ok(await page.isHidden('#iconPop'), 'Enter closes it');
  await ui.settle();
  assert.equal((await ui.get()).groups.find((g) => g.id === HOME).name, 'Home', 'closing saves the name at once');
  await ui.menu(htab, 'Edit title…');
  await ui.click('#iconGrid [data-icon="home"]');
  assert.equal((await ui.get()).groups.find((g) => g.id === HOME).icon, 'home', 'main keeps the group’s icon');
  assert.equal(await ui.count(`${htab} > svg`), 1, 'its tab wears it');
  assert.ok(await ui.visible('#iconShow'), 'now Icon / Icon + name / Name');
  await ui.click('#iconShow [data-v="icon"]');
  assert.ok(await page.$eval(htab, (t) => t.classList.contains('t-icon')), 'icon only');
  assert.ok(await page.isHidden(`${htab} .gtname`), 'no name shown');
  assert.ok((await ui.get()).settings.listTabs.some((t) => t.group === HOME && t.show === 'icon'), 'main keeps how it shows');
  await ui.key('Escape');
  assert.ok(await page.isHidden('#iconPop'), 'Esc closes it');
  await ui.click(htab);
  assert.ok(await page.$eval('#gIcon', (x) => x.classList.contains('own')), 'the group’s bar wears its icon too');
  // the Bin keeps its name and trash can (greyed out): only how it shows changes
  await ui.menu('#tabs [data-key="bin"]', 'Edit title…');
  assert.ok(await page.$eval('#iconName', (x) => x.disabled && x.value === 'Bin'), 'a built-in tab: its name greyed out');
  assert.ok(await page.$eval('#iconGrid', (g) => g.classList.contains('off') && [...g.querySelectorAll('button')].every((b) => b.disabled)), 'and its icons too');
  assert.equal(await page.$eval('#iconGrid button.on', (b) => b.dataset.icon), 'trash', 'its own icon marked');
  await ui.click('#iconShow [data-v="icon"]');
  assert.ok(await page.$eval('#tabs [data-key="bin"]', (t) => t.classList.contains('t-icon') && !!t.querySelector('svg.tbin')), 'the Bin as its icon only');
  await ui.click('#iconShow [data-v="name"]');
  assert.ok(await page.$eval('#tabs [data-key="bin"]', (t) => t.classList.contains('t-name')), 'the Bin as its name only');
  await ui.key('Escape');
  // No icon: back to its name only, whatever it was set to show
  await ui.menu(ui.groupKey(KITCHEN), 'Edit title…');
  await ui.click('#iconGrid [data-icon="food"]');
  assert.equal((await ui.get()).groups.find((g) => g.id === KITCHEN).icon, 'food', 'a group that isn’t a tab gets one too (right-click its card)');
  assert.ok(await page.isHidden('#iconShow'), 'it has no tab: nothing to choose about one');
  await ui.key('Escape');
  await ui.menu(htab, 'Edit title…');
  await ui.click('#iconGrid .noicon');
  assert.equal((await ui.get()).groups.find((g) => g.id === HOME).icon, null, 'No icon');
  assert.ok(await page.$eval(htab, (t) => t.classList.contains('t-name') && !t.querySelector(':scope > svg')), 'its name only again');
  await ui.key('Escape');
  await ui.H['groups:update']({}, HOME, { icon: 'nope' });
  assert.equal((await ui.get()).groups.find((g) => g.id === HOME).icon, null, 'main takes only one of the 40');

  // ---- main cleans what it is sent: unknown tabs, twice the same, a group that doesn't exist; the built-in ones come back
  await ui.H['settings:set']({}, { listTabs: [{ id: 'bin', show: 'icon' }, { id: 'bin' }, { id: 'nope' }, { group: 'missing' }, { group: HOME, show: 'huge' }, { id: 'favs', hidden: true }] });
  assert.deepEqual(await saved(), ['bin', `g:${HOME}`, 'favs', 'locks'], 'cleaned: only Locked can be hidden, missing ones added');
  assert.deepEqual((await ui.get()).settings.listTabs.slice(0, 2), [{ id: 'bin', show: 'icon' }, { group: HOME }], 'only icon / name / both (both is the first way: not written)');

  // ---- a pinned group locked again: its tab shows a lock and no count, and opening it asks for the password
  await ui.H['settings:set']({}, { listTabs: [{ group: SAFE }] });
  await page.evaluate(() => window.dispatchEvent(new Event('focus'))); // the list loads main's data again (as on focus)
  await ui.settle();
  assert.equal(await ui.count(`#tabs [data-key="g:${SAFE}"] .count`), 0, 'a hidden group’s tab: no count');
  assert.equal(await ui.count(`#tabs [data-key="g:${SAFE}"] .tlock`), 1, 'but a lock');
  await ui.menu(`#tabs [data-key="g:${SAFE}"]`, 'Edit title…');
  assert.ok(await page.$eval('#iconName', (x) => x.disabled) && await page.$eval('#iconGrid', (g) => g.classList.contains('off')), 'a hidden group: its name and icon stay as they are');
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
  assert.ok(await ui.visible('#sq'), 'Feedback\u2019s choices: the settings search is there');
  await ui.click('#fbPick [data-kind="bug"]');
  assert.ok(await page.isHidden('#sq'), 'inside a report or a request: no settings search');
  await ui.section('general');
  assert.ok(await ui.visible('#sq'), 'another section has it, even with the form still open in Feedback');
  await ui.section('feedback');
  assert.ok(await page.isHidden('#sq'), 'back to the open form: hidden again');
  await ui.click('#fbBack');
  assert.ok(await ui.visible('#sq'), 'back to the choices: there again');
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
  assert.equal(await page.getAttribute('#btnRem', 'aria-pressed'), 'true');
  await ui.click(side('notes'));
  assert.equal(await page.getAttribute('#btnRem', 'aria-pressed'), 'false', 'All notes ends it');
  // ---- 1.4.45: the groups are a tree: opening Home opened it in the sidebar too, Kitchen under it, a step further in
  const left = (sel) => page.$eval(`${sel} .si`, (x) => x.getBoundingClientRect().left);
  const opened = async () => (await ui.get()).settings.sideOpen;
  assert.ok(await ui.visible(side(`g:${KITCHEN}`)), 'a group opened: the groups inside it show under it');
  assert.ok(await left(side(`g:${KITCHEN}`)) - await left(side(`g:${HOME}`)) >= 10, 'nested a little further in');
  assert.ok(await left(side(`g:${HOME}`)) > await left(side('notes')) - 1, 'the top-level groups are not left of the places');
  assert.deepEqual(await opened(), [HOME], 'main keeps it open');
  assert.equal(await page.getAttribute(side(`g:${HOME}`), 'aria-expanded'), 'true');
  assert.equal(await ui.count(`${side(`g:${WORK}`)} .schev svg`), 0, 'a group with none inside: no arrow');
  await ui.click(`${side(`g:${HOME}`)} .schev`);
  assert.equal(await ui.count(side(`g:${KITCHEN}`)), 0, 'its arrow closes it');
  assert.deepEqual(await opened(), []);
  await ui.click(`${side(`g:${HOME}`)} .schev`);
  // 1.4.46: a double-click on the group opens or closes it too (its first click opens the group itself)
  const dbl = (key) => page.evaluate((sel) => { document.querySelector(sel).click(); document.querySelector(sel).click(); }, side(key)).then(() => ui.settle());
  await page.waitForTimeout(500); // (the click on Home further up must not pair with this one: on a fast run it was < 450 ms ago)
  await dbl(`g:${HOME}`);
  assert.equal(await ui.count(side(`g:${KITCHEN}`)), 0, 'a double-click closes it');
  assert.deepEqual(await opened(), []);
  assert.deepEqual(await sideOn(), [`g:${HOME}`], 'and it is the place shown');
  await dbl(`g:${HOME}`);
  assert.ok(await ui.visible(side(`g:${KITCHEN}`)), 'again: open');
  assert.deepEqual(await opened(), [HOME]);
  await new Promise((r) => setTimeout(r, 500));
  await ui.click(side(`g:${KITCHEN}`));
  assert.deepEqual(await sideOn(), [`g:${KITCHEN}`], 'a group inside: it is the place shown');
  await ui.click(`${side(`g:${HOME}`)} .schev`);
  assert.deepEqual(await sideOn(), [`g:${HOME}`], 'closed around it: the group around it is marked');
  await ui.click(`${side(`g:${HOME}`)} .schev`);
  // the place shown is a little clearer: a short bar at its left, in the window's own ink (no accent colour)
  const onBar = await page.$eval('#side .sitem.on', (x) => getComputedStyle(x, '::before').content);
  assert.notEqual(onBar, 'none', 'the place shown has its bar');
  // ---- right-click a group: its card's menu (Edit title… = name and icon), and Move up / Move down
  await ui.rclick(side(`g:${HOME}`));
  const gm = await ui.menuLabels();
  assert.ok(gm.includes('Edit title…') && gm.includes('Move down') && !gm.includes('Move up'), 'the group menu, with a move down (it is first)');
  await page.locator('#ctx button', { hasText: 'Edit title…' }).first().dispatchEvent('click'); await ui.settle();
  assert.ok(await ui.visible('#iconPop'), 'Edit title… opens the name-and-icon pop-up');
  const pr = await page.$eval('#iconPop', (x) => x.getBoundingClientRect().left);
  const sr = await page.$eval('#side', (x) => x.getBoundingClientRect().right);
  assert.ok(pr >= sr - 4, 'beside the sidebar, not over it');
  await ui.click('#iconGrid [data-icon="heart"]');
  assert.equal((await ui.get()).groups.find((g) => g.id === HOME).icon, 'heart', 'the icon is saved');
  assert.ok(await page.$eval(`${side(`g:${HOME}`)} .si`, (x) => x.innerHTML.includes('svg')), 'and shows in the sidebar');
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
  // Locked hidden: the menu shows it again, and it keeps its place
  await ui.menu(side('locks'), 'Hide Locked');
  assert.equal(await ui.count(side('locks')), 0, 'Locked hidden (as in the tab bar)');
  await ui.menu(side('rem'), 'Move up');
  assert.deepEqual((await sideSaved()).places, ['favs', 'rem', 'notes', 'locks'], 'hidden Locked keeps its place in the order');
  await ui.menu(side('notes'), 'Show Locked');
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
  await ui.H['settings:set']({}, { listView: 'huge' });
  assert.equal((await ui.get()).settings.listView, 'sidebar', 'main takes only tabs or sidebar');
  await ui.click(side('settings'));
  await ui.click('#sView [data-v="tabs"]');
  assert.ok(await page.isHidden('#side') && await ui.visible('#tabs'), 'Tabs again');
  assert.equal((await ui.get()).settings.listView, 'tabs');
  // 1.4.45: a tag only a hidden note has is forgotten by the sidebar's order, on disk too (no tag of a locked note stays)
  await ui.H['list:set-locked']({}, D, true, 'pw1234');
  assert.deepEqual((await ui.get()).settings.sideOrder.tags, ['shop'], 'urgent (only on Report, now locked) is gone from the order');
  assert.ok(!JSON.stringify(require('./helpers/app').readJSON('settings.json')).includes('urgent'), 'and from settings.json');

  await ui.done();
  console.log('ok');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
