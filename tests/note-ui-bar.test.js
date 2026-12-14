'use strict';
// A note's top bar and its right-click Add, in Chromium with a stand-in main (1.4.11; main's side: windows.test.js):
// - a small note's top bar (src/note/top-bar.js): the title gets the room it needs (up to 220 px, all but » and Close on a
//   small note); the buttons that don't fit go into one » button, the least needed first (Maximise, Minimise, +…); Close stays; the bar
//   never runs over; wider again, they come back. »'s menu (1.4.18: the app's own, in a window of its own under »:
//   ink.show with bar 'more') lists the buttons in their order, each with its picture (the pin with a tick when on, and its
//   options), in the app theme's colours; a line picked does what the button does; Esc, a click in the note, » again, a
//   wider note close it; it opens on a rolled-up note too; showing it or a press in it brings it up (touch).
// - the text's right-click menu (1.4.18: the same menu, not Windows'): main's lines (onCtx) at the mouse, an off line, the
//   keys (↑ ↓ Enter, → into Add ▸ and ← back, Esc, another key closes it), the line picked goes back (ctxAct). Add ▸ is
//   first (1.4.21), its lines with the Add panel's pictures. 1.4.71: Add ▸ opens beside the menu (right, or left at the
//   screen's edge), the menu stays; the window grows (and moves) in one step; resting the mouse opens and closes it.
// - 1.4.21: the menu's window is made once and kept (only hidden when the menu shuts), and made ahead of time while the note
//   doesn't have the focus: a right-click opens no new window (that made the menu slow). 1.4.37: it is hidden only once it
//   has drawn itself empty (it flickered: Windows showed the old menu first), and not when the menu opened again meanwhile.
// - a press in the note brings it up (touch '').
// - 1.4.26: rename from the bar: the pencil after the title (shown with the mouse over the note), the field in the title's
//   place (Enter / a click away keep it, Esc puts it back), a rename as an Undo step, Rename… in » on a small note, none while hidden.
// - 1.4.65: Note design (Note settings until 1.5.5) on a rolled-up note opens outside it, under the note; rolling keeps one
//   outside open; the drop hint (#dropHint outline, the pop-up see-through) follows main's onOver.
// - 1.4.71: Note design's "More" at its bottom while it has more below (a click goes down; not at the bottom or when it fits).
// - 1.5.5: the ⋯ menu is the same menu as a right-click, in its window: at the note's top-right under the bar (also on a
//   rolled-up note), no grip; its lines (Add to ▸, Note design…, Effects…, Other settings…, Duplicate, Lock, Delete) and
//   the dates; Note design… opens its pop-up; ⋯ again or Esc closes it.
// - right-click in the text → Add ▸ (main/web.js): the window gives main the Add panel's items once (addItems); the one
//   main sends back (onAdd) runs as from the panel; not while the note's words are hidden.
// - 1.5.4: Add to ▸ (main/ipc-add-to.js): at the bottom of a right-click on the note's paper (main says addTo), not on a
//   toolbar; Favourites, Sidebar (or Tabs), Quick open, ticked as main says, a click asks main and says what it did (a
//   toast); Quick open (full) is off. The ⋯ menu's Add to ▸ opens the same lines beside it. None while main gives no lines
//   (a hidden note).
const assert = require('assert');

(async () => {
  const nu = await require('./helpers/note-ui')();
  // the stand-in main: catches the outside windows' shows / hides, touch and addItems, and keeps the callback of onAdd
  const catchMain = () => {
    const old = window.sticky;
    window.__main = []; window.__add = null;
    const ink = { show: (s) => { window.__main.push(['show', s]); }, hide: (b) => { window.__main.push(['hide', b]); }, drag() {}, size() {}, drop: () => Promise.resolve(null), onOver: (cb) => { window.__onOver = cb; } };
    window.sticky = new Proxy({}, { get: (t, k) => {
      if (k === 'ink') return ink;
      if (k === 'touch') return (part) => { window.__main.push(['touch', part]); };
      if (k === 'onCtx') return (cb) => { window.__onCtx = cb; };
      if (k === 'ctxAct') return (id) => { window.__main.push(['act', id]); };
      if (k === 'addItems') return (list) => { window.__add = list; };
      if (k === 'onAdd') return (cb) => { window.__onAdd = cb; };
      if (k === 'pinApps') return () => Promise.resolve([]);
      return old[k];
    } });
  };
  const inBar = (page) => page.evaluate(() => [...document.querySelectorAll('#bar > *')].filter((x) => x.getClientRects().length).map((x) => x.id || x.className));
  const fits = (page) => page.evaluate(() => { const b = document.querySelector('#bar'); return b.scrollWidth <= b.clientWidth && document.querySelector('#btnClose').getBoundingClientRect().right <= innerWidth; });
  const titleW = (page) => page.evaluate(() => document.querySelector('#title').getBoundingClientRect().width);
  const textW = (page) => page.evaluate(() => { const r = document.createRange(); r.selectNodeContents(document.querySelector('#title')); return r.getBoundingClientRect().width; });
  const settle = (page) => page.waitForTimeout(120);
  // a note window that keeps the windows it opens (page.pops)
  const openNote = async (...a) => { const pg = await nu.open(...a); pg.pops = []; pg.on('popup', (x) => pg.pops.push(x)); return pg; };
  // 1.4.21: the menu's one window (made once, kept)
  const menuWin = async (page) => {
    for (let i = 0; i < 80; i++) {
      for (const x of page.pops) if (!x.isClosed() && await x.evaluate(() => window.name).catch(() => '') === 'cosmoMoreBar') return x;
      await new Promise((r) => setTimeout(r, 25));
    }
    throw new Error('the menu has no window');
  };
  const menuWins = async (page) => { let n = 0; for (const x of page.pops) if (!x.isClosed() && await x.evaluate(() => window.name).catch(() => '') === 'cosmoMoreBar') n++; return n; };
  // » pressed: its menu shows in its window; its lines
  const openMore = async (page) => {
    await page.evaluate(() => { window.__main = window.__main.filter(([w]) => w !== 'show'); });
    await page.click('#btnMore');
    await page.waitForFunction(() => window.__main.some(([w, s]) => w === 'show' && s.bar === 'more'));
    const pop = await menuWin(page); pop.page = page; return pop;
  };
  // 1.5.5: ⋯ pressed: the note's menu in the same window; a line picked by its words
  const openDots = async (page) => {
    await page.evaluate(() => { window.__main = window.__main.filter(([w]) => w !== 'show'); });
    await page.evaluate(() => document.querySelector('#btnMenu').click());
    await page.waitForFunction(() => window.__main.some(([w, s]) => w === 'show' && s.bar === 'more'));
    const pop = await menuWin(page); pop.page = page;
    await pop.waitForFunction(() => !!document.querySelector('#ctx .mi'));
    return pop;
  };
  const pickWords = (pop, words) => pop.evaluate((t) => [...document.querySelectorAll('#ctx .mi')].find((b) => b.textContent === t).click(), words);
  const lines = (pop) => pop.evaluate(() => [...document.querySelectorAll('#ctx .mi')].map((b) => ({ id: b.dataset.id, label: b.textContent, checked: b.getAttribute('aria-checked'), pic: !!b.querySelector('svg:not(.mtick)'), tick: !!b.querySelector('.mtick') })));
  const pickLine = (pop, id) => pop.evaluate((i) => document.querySelector(`#ctx .mi[data-id="${i}"]`).click(), id);
  // the menu shut: back in the note, hidden (1.4.21: its window stays, hidden by main)
  const shut = async (pop) => {
    for (let i = 0; i < 20; i++) {
      if (await pop.page.evaluate(() => { const m = document.getElementById('ctx'); return !!m && m.hidden; })) return !pop.isClosed();
      await new Promise((r) => setTimeout(r, 25));
    }
    return false;
  };
  const mainSaw = (page) => page.evaluate(() => window.__main.splice(0));
  const ALL = ['btnList', 'btnNew', 'title', 'btnRename', 'barfill', 'btnPin', 'btnRoll', 'btnMenu', 'hsep', 'btnMin', 'btnMax', 'btnClose'];

  // ---- no title, wide enough: every button, no »
  let page = await openNote({ html: '<p>milk</p>' }, 360, 320, catchMain);
  await settle(page);
  assert.deepEqual(await inBar(page), ALL, 'a 360 px note: every button');
  // ---- a long title: it gets room, the least needed buttons go into »
  await page.evaluate(() => { const i = document.querySelector('#titleInput'); i.value = 'Everything for the weekend trip to the lake'; i.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.waitForTimeout(400); // the title is saved
  let now = await inBar(page);
  assert.ok(now.includes('btnMore') && !now.includes('btnMax') && !now.includes('btnMin'), `Maximise and Minimise go first (${now})`);
  assert.ok(now.includes('btnClose') && now.includes('btnPin'), 'Close stays, and the pin while there is room');
  assert.ok(!now.includes('hsep'), 'no line before Close with nothing to set apart');
  assert.ok(await titleW(page) >= 220, `a long title gets room, up to 220 px (${await titleW(page)})`);
  assert.ok(await fits(page), 'the bar never runs over');
  // ---- »'s menu: in a window of its own under », the buttons in their order, each with its picture
  await mainSaw(page);
  let pop = await openMore(page);
  let menu = await lines(pop);
  assert.deepEqual(menu.map((i) => i.id), ALL.filter((id) => id.startsWith('btn') && !now.includes(id)), 'its lines: the buttons that went, in the bar\'s order');
  assert.ok(menu.every((i) => i.pic), 'each with its button\'s picture');
  let saw = await mainSaw(page);
  const show = saw.find(([w]) => w === 'show')[1];
  const r = await page.evaluate(() => { const b = document.querySelector('#btnMore').getBoundingClientRect(); return { right: b.right, bottom: b.bottom }; });
  assert.equal(show.mode, 'free');
  assert.ok(Math.abs(show.dy + show.inset.t - (r.bottom + 3)) <= 1 && Math.abs(show.dx + show.inset.l + (show.w - show.inset.l - show.inset.r) - r.right) <= 2, `under », its right edge at »'s (${JSON.stringify(show)})`);
  assert.ok(saw.findIndex(([w, p]) => w === 'touch' && p === 'more') > saw.findIndex(([w]) => w === 'show'), 'shown, then brought up (touch)');
  await pop.evaluate(() => document.querySelector('#ctx').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
  assert.deepEqual(await mainSaw(page), [['touch', 'more']], 'a press in it brings it up');
  // Esc closes it (the keyboard stays in the note)
  await page.keyboard.press('Escape');
  assert.ok(await shut(pop), 'Esc: the menu shuts, its window stays (hidden)');
  assert.ok(await page.waitForFunction(() => window.__main.some(([w, b]) => w === 'hide' && b === 'more')).then(() => true, () => false), 'main hides it (once its window has drawn itself empty)');
  await mainSaw(page);
  // a click in the note, or » again, closes it too
  pop = await openMore(page);
  await page.mouse.click(100, 200);
  assert.ok(await shut(pop), 'a click in the note closes it');
  assert.ok((await mainSaw(page)).some(([w, p]) => w === 'touch' && p === ''), 'a press in the note brings the note up');
  pop = await openMore(page);
  await page.click('#btnMore');
  assert.ok(await shut(pop), '» again closes it');
  assert.equal(await page.evaluate(() => document.querySelector('#ctx').hidden), true, 'back in the note, hidden');
  assert.equal(await menuWins(page), 1, 'one window for the menu all along');
  // ---- a 200 px note: the title, then », Close (and Roll up while it fits)
  await page.setViewportSize({ width: 200, height: 320 });
  await settle(page);
  now = await inBar(page);
  assert.deepEqual(now, ['title', 'barfill', 'btnMore', 'btnClose'], 'a small note: the title, », Close (1.4.26: the pencil went first)');
  assert.ok(await titleW(page) >= 194 - 2 * 26, `the title has the rest (${await titleW(page)})`);
  assert.ok(await fits(page));
  pop = await openMore(page);
  menu = await lines(pop);
  const ids = menu.map((i) => i.id);
  assert.deepEqual(ids.slice(0, 2), ['btnList', 'btnNew'], `left to right (${ids})`);
  const pin = menu.find((i) => i.id === 'btnPin');
  assert.ok(pin && pin.checked === 'false' && !pin.tick && ids[ids.indexOf('btnPin') + 1] === 'pinMenu', 'the pin can be ticked, its options after it');
  assert.ok(!menu.find((i) => i.id === 'pinMenu').pic, 'Pin options… has no picture');
  await pickLine(pop, 'btnPin');
  assert.ok(await shut(pop), 'a line picked closes the menu');
  await settle(page);
  assert.deepEqual((await page.updates()).pop(), { pinned: true }, 'picking the pin pins the note');
  pop = await openMore(page);
  assert.ok((await lines(pop)).find((i) => i.id === 'btnPin').tick, 'and it shows ticked');
  await pickLine(pop, 'pinMenu');
  await settle(page);
  assert.ok(await page.isVisible('#pinPop'), 'Pin options… opens the pin\'s right-click menu');
  await page.click('#pinX');
  // ---- wider again: the buttons come back, and an open menu closes
  pop = await openMore(page);
  await page.setViewportSize({ width: 700, height: 320 });
  await settle(page);
  assert.deepEqual(await inBar(page), ALL, 'a wide note: every button again, no »');
  assert.ok(await shut(pop), 'no », no menu');
  await page.close();

  // ---- the app theme's colours (like the right-click menu); a rolled-up note's » opens it too
  page = await openNote({ html: '<p>x</p>', title: 'A long title for a rolled up note', rolled: true, settings: { appTheme: 'night' } }, 200, 34, catchMain);
  await settle(page);
  assert.ok((await inBar(page)).includes('btnMore'), 'rolled up: » is there');
  pop = await openMore(page);
  const bg = await pop.evaluate(() => getComputedStyle(document.querySelector('#ctx .cpane')).backgroundColor);
  assert.equal(bg, await page.evaluate(() => getComputedStyle(document.querySelector('#menu')).backgroundColor), `the night theme's menu colour, as its pop-ups (${bg})`);
  assert.notEqual(bg, 'rgba(0, 0, 0, 0)');
  assert.ok((await lines(pop)).some((i) => i.id === 'btnRoll' && i.label === 'Unroll'), 'Unroll is in it');
  await pickLine(pop, 'btnRoll');
  assert.ok(await shut(pop));
  await settle(page);
  assert.deepEqual((await page.updates()).pop(), { rolled: false }, 'Unroll unrolls the note');
  await page.close();

  // ---- the smallest note without a title still fits every button it shows
  page = await openNote({ html: '<p>x</p>', settings: { appTheme: 'cream', panicOn: true } }, 200, 200, catchMain);
  await settle(page);
  assert.ok(await fits(page) && (await inBar(page)).includes('btnMore'), 'a 200 px note: » holds what doesn\'t fit');
  await page.close();
  // ---- a short title keeps its whole width
  page = await openNote({ html: '<p>x</p>', title: 'Hi' }, 260, 200, catchMain);
  await settle(page);
  assert.ok(await titleW(page) >= await textW(page), 'a short title shows whole');
  await page.close();

  // ---- 1.4.18: the text's right-click menu: main sends its lines; the note shows them in its own menu
  page = await openNote({ html: '<p>one two</p>' }, 220, 200, catchMain);
  await settle(page);
  await mainSaw(page);
  // (main/web.js: Add ▸ first, then a line; `pic` = the Add item's act)
  const LINES = { x: 30, y: 60, items: [{ id: 'sub0', label: 'Add', sub: [{ id: 'm1', label: 'Photo', pic: 'photo' }, { id: 'm2', label: 'Divider', pic: 'divider' }, { id: 'm3', label: 'Odd', pic: 'no such' }] }, '-', { id: 'm4', label: 'Cut', enabled: false }, { id: 'm5', label: 'Copy' }, { id: 'm6', label: 'Paste' }] };
  // 1.4.21: the menu's window is made ahead of time while the note doesn't have the focus (here: it never had it, or it
  // lost it), never while you type or draw in it
  await page.mouse.move(60, 60); await page.waitForTimeout(400);
  assert.equal(await menuWins(page), 0, 'not while the note has the focus');
  await page.evaluate(() => { document.hasFocus = () => false; window.dispatchEvent(new Event('blur')); });
  const warm = await menuWin(page);
  await page.evaluate(() => { delete document.hasFocus; });
  assert.equal(await page.evaluate(() => !!document.getElementById('ctx')), true, 'made ahead of time, the menu still in the note');
  const rightClick = async () => {
    await page.evaluate(() => { window.__main = window.__main.filter(([w]) => w !== 'show'); });
    await page.evaluate((m) => window.__onCtx(m), LINES);
    await page.waitForFunction(() => window.__main.some(([w, s]) => w === 'show' && s.bar === 'more'));
    const p = await menuWin(page); p.page = page; return p;
  };
  const words = (p) => p.evaluate(() => [...document.querySelectorAll('#ctx .mi')].map((b) => b.textContent + (b.disabled ? ' (off)' : '') + (b.classList.contains('hot') ? ' *' : '')));
  pop = await rightClick();
  assert.equal(pop, warm, 'shown in the window made ahead of time');
  assert.deepEqual(await words(pop), ['Add', 'Cut (off)', 'Copy', 'Paste'], 'main\'s lines, Add first, Cut off');
  const lone = await pop.evaluate(() => { const p = document.querySelector('#ctx .cpane'); return { w: p.offsetWidth, h: p.offsetHeight }; });
  const sized = (await page.evaluate(() => window.__main)).filter(([w, s]) => w === 'show').pop()[1];
  assert.ok(lone.w >= 170 && sized.w - sized.inset.l - sized.inset.r === lone.w && sized.h - sized.inset.t - sized.inset.b === lone.h, `its window is as big as the menu, not cut off (${JSON.stringify([lone, sized])})`);
  saw = await mainSaw(page);
  const at = saw.find(([w]) => w === 'show')[1];
  assert.ok(at.dx + at.inset.l === 30 && at.dy + at.inset.t === 60, `at the mouse (${JSON.stringify(at)})`);
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown');
  assert.deepEqual(await words(pop), ['Add', 'Cut (off)', 'Copy', 'Paste *'], '↓ ↓ ↓: on Paste (an off line is skipped)');
  await page.keyboard.press('Enter');
  assert.ok(await shut(pop), 'Enter: the menu closes');
  assert.ok((await mainSaw(page)).some(([w, id]) => w === 'act' && id === 'm6'), 'and main is asked to paste');
  pop = await rightClick();
  assert.equal(pop, warm, 'the same window again (no new one)');
  await mainSaw(page);
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowRight');
  assert.deepEqual(await words(pop), ['Add', 'Cut (off)', 'Copy', 'Paste', 'Photo *', 'Divider', 'Odd'], '↓ is on Add, →: its lines beside the menu, the menu stays');
  // (offsets: the lists' pop-in animation scales them for a moment)
  const boxes = () => pop.evaluate(() => [...document.querySelectorAll('#ctx .cpane')].map((p) => ({ x: p.offsetLeft, y: p.offsetTop, w: p.offsetWidth, h: p.offsetHeight, cw: p.parentNode.offsetWidth, ch: p.parentNode.offsetHeight, first: p.offsetTop + p.querySelector('.mi').offsetTop })));
  let bx = await boxes();
  assert.ok(bx.length === 2 && bx[0].x === 0 && bx[1].x >= bx[0].w && bx[0].first === bx[1].first, `Add ▸ opens to the right, its first line level with Add (${JSON.stringify(bx)})`);
  assert.ok(await pop.evaluate(() => document.querySelector('#ctx .mi').classList.contains('open')), 'Add stays lit while its lines show');
  saw = await mainSaw(page);
  let moved = saw.filter(([w]) => w === 'show');
  assert.ok(moved.length === 1 && moved[0][1].w - moved[0][1].inset.l - moved[0][1].inset.r === bx[0].cw, `the window takes both lists' size in one step (${JSON.stringify(moved)})`);
  const pics = await pop.evaluate(() => [...document.querySelectorAll('#ctx .cpane')][1].querySelectorAll('.mi')).then(() => pop.evaluate(() => [...[...document.querySelectorAll('#ctx .cpane')][1].querySelectorAll('.mi')].map((b) => (b.querySelector(':scope > .ic svg') ? getComputedStyle(b.querySelector(':scope > .ic')).backgroundColor : null))));
  assert.ok(pics[0] && pics[1] && pics[0] !== pics[1] && pics[2] === null, `Add ▸'s lines have the Add panel's pictures, in their colours (${pics})`);
  await page.keyboard.press('ArrowLeft');
  assert.deepEqual(await words(pop), ['Add *', 'Cut (off)', 'Copy', 'Paste'], '←: its lines go, back on Add');
  // no room on the right (the screen's edge): it opens on the left, and the window moves so the menu stays put
  await pop.evaluate(() => {
    const right = window.screenX + document.querySelector('#ctx').getBoundingClientRect().right + 40; // the screen ends 40 px past the menu
    Object.defineProperty(screen, 'availLeft', { get: () => -1000, configurable: true });
    Object.defineProperty(screen, 'availWidth', { get: () => right + 1000, configurable: true });
  });
  await mainSaw(page);
  await page.keyboard.press('ArrowRight');
  bx = await boxes();
  assert.ok(bx.length === 2 && bx[1].x === 0 && bx[0].x >= bx[1].w, `at the screen's edge it opens on the left (${JSON.stringify(bx)})`);
  moved = (await mainSaw(page)).filter(([w]) => w === 'show');
  const was = await pop.evaluate(() => ({ x: window.screenX, y: window.screenY }));
  const note = await page.evaluate(() => ({ x: window.screenX, y: window.screenY }));
  assert.ok(moved.length === 1 && Math.abs(moved[0][1].dx - (was.x - note.x - bx[0].x)) <= 1, `its window moves left by the new list's room (${JSON.stringify(moved)})`);
  await page.keyboard.press('ArrowLeft');
  await pop.evaluate(() => { delete screen.availWidth; delete screen.availLeft; });
  // the mouse: resting on Add opens its lines, resting on another line closes them; a click in Add ▸ picks it
  // (1.5.9: the real mouse: a line acts only while the mouse is still on it)
  const restOnLine = async (t) => {
    const c = await pop.evaluate((x) => { const r = [...document.querySelectorAll('#ctx .mi')].find((b) => b.textContent === x).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, t);
    await pop.mouse.move(c.x, c.y); await pop.mouse.move(c.x + 2, c.y);
  };
  await restOnLine('Add');
  await pop.waitForTimeout(350);
  assert.equal((await boxes()).length, 2, 'resting on Add opens its lines');
  await restOnLine('Copy');
  await pop.waitForTimeout(450);
  assert.equal((await boxes()).length, 1, 'resting on Copy closes them');
  await pop.evaluate(() => [...document.querySelectorAll('#ctx .mi')].find((b) => b.textContent === 'Add').click());
  await pop.evaluate(() => [...document.querySelectorAll('#ctx .mi')].find((b) => b.textContent === 'Divider').click());
  assert.ok(await shut(pop));
  assert.ok((await mainSaw(page)).some(([w, id]) => w === 'act' && id === 'm2'), 'a click in Add ▸ picks it');
  pop = await rightClick();
  await page.keyboard.press('Escape');
  assert.ok(await shut(pop), 'Esc closes it');
  pop = await rightClick();
  await page.keyboard.press('x');
  assert.ok(await shut(pop), 'another key closes it');
  assert.equal(await menuWins(page), 1, 'every right-click in the one window');
  // it hides only once its window has drawn itself empty (Windows shows a window's last picture when it comes back: the
  // old menu flickered before the new one)
  pop = await rightClick();
  await pop.evaluate(() => {
    window.__drawn = []; window.__goneAt = null;
    const tick = () => { window.__drawn.push(Date.now()); requestAnimationFrame(tick); }; requestAnimationFrame(tick);
    new MutationObserver(() => { if (!document.getElementById('ctx') && window.__goneAt === null) window.__goneAt = Date.now(); }).observe(document.body, { childList: true });
  });
  await page.evaluate(() => { window.__main = []; const h = window.sticky.ink.hide; window.sticky.ink.hide = (b) => { window.__hidAt = Date.now(); h(b); }; });
  await page.keyboard.press('Escape');
  assert.ok(await shut(pop), 'Esc closes it');
  await page.waitForFunction(() => window.__main.some(([w, b]) => w === 'hide' && b === 'more'));
  const t = await page.evaluate(() => window.__hidAt);
  const drawn = await pop.evaluate((h) => { const g = window.__goneAt; return g !== null && window.__drawn.filter((f) => f >= g && f <= h).length; }, t);
  assert.ok(drawn >= 2, `hidden after its window drew frames without the menu (${drawn})`);
  // opened again before that: its window stays up (no late hide)
  await page.evaluate(() => { window.__main = []; });
  await page.keyboard.press('Escape'); // (already shut: nothing)
  pop = await rightClick();
  await page.evaluate((m) => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); window.__onCtx(m); }, LINES);
  await page.waitForTimeout(300);
  assert.ok(!(await page.evaluate(() => document.getElementById('ctx'))) && await pop.evaluate(() => !document.getElementById('ctx').hidden), 'closed and opened again at once: the menu shows');
  assert.ok(!(await page.evaluate(() => window.__main.some(([w, b]) => w === 'hide' && b === 'more'))), 'and its window isn\'t hidden afterwards');
  await page.keyboard.press('Escape');
  await page.close();

  // ---- right-click → Add: the panel's items go to main once; the one main sends back runs
  page = await openNote({ html: '<p>one two</p>' }, 360, 320, catchMain);
  await settle(page);
  const add = await page.evaluate(() => window.__add);
  assert.deepEqual(add.map((a) => a.act), ['remind', 'photo', 'voice', 'speak', 'drawing', 'link', 'table', 'numbers', 'divider'], 'every Add item, in the panel\'s order (1.4.21: no Today’s date; 1.4.55: Reminder first)');
  assert.deepEqual(add.find((a) => a.act === 'speak'), { act: 'speak', label: 'Voice to text' }, 'with the panel\'s names');
  await page.evaluate(() => {
    const ed = document.getElementById('editor'); ed.focus();
    const t = ed.querySelector('p').firstChild; const r = document.createRange(); r.setStart(t, 3); r.collapse(true);
    getSelection().removeAllRanges(); getSelection().addRange(r);
  });
  await page.waitForTimeout(60);
  await page.evaluate(() => window.__onAdd('divider'));
  await settle(page);
  assert.equal(await page.evaluate(() => document.querySelectorAll('#editor hr').length), 1, 'Add ▸ Divider puts a divider where the caret was');
  await page.evaluate(() => window.__onAdd('link'));
  await settle(page);
  assert.ok(await page.isVisible('#linkPop'), 'Add ▸ Link opens the link form');
  await page.click('#linkCancel');
  await page.evaluate(() => window.__onAdd('nothing'));
  await page.close();
  // a hidden locked note adds nothing
  page = await openNote({ html: '', locked: true, lockedBy: 'self', hidden: true }, 360, 320, catchMain);
  await settle(page);
  await page.evaluate(() => window.__onAdd('divider'));
  await settle(page);
  assert.equal(await page.evaluate(() => document.querySelectorAll('#editor hr').length), 0, 'hidden: nothing is added');
  await page.close();

  // ---- 1.4.26 (the owner's idea): rename from the bar. The pencil after the title opens a field in its place; Enter or a click
  // away keeps it, Esc puts it back. A rename is one step of the bottom bar's Undo (no arrow of its own). The title stays a
  // drag area.
  page = await openNote({ title: 'Shopping', html: '<p>milk</p>' }, 360, 320, catchMain);
  await settle(page);
  const titles = async () => (await page.updates()).filter((u) => 'title' in u).map((u) => u.title);
  const renState = () => page.evaluate(() => ({ renaming: document.body.classList.contains('renaming'), field: !document.querySelector('#titleEdit').hidden,
    value: document.querySelector('#titleEdit').value, focused: document.activeElement === document.querySelector('#titleEdit'),
    title: document.querySelector('#title').textContent, undoOn: !document.querySelector('#btnUndo').disabled,
    tip: document.querySelector('#btnRename').title, op: getComputedStyle(document.querySelector('#btnRename')).opacity }));
  const before26 = await inBar(page);
  assert.ok(before26.indexOf('btnRename') === before26.indexOf('title') + 1, `the pencil is right after the title (${before26})`);
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#title')).webkitAppRegion || getComputedStyle(document.querySelector('#bar')).webkitAppRegion), 'drag', 'the title is still a drag area');
  // 1.4.29: main tells the window when the mouse is on its top bar (main/bar-hover.js → body.bar-hover)
  await page.evaluate(() => document.body.classList.add('bar-hover')); await page.waitForTimeout(300);
  let st = await renState();
  assert.ok(Number(st.op) > 0.5 && st.tip === 'Rename', `with the mouse on the top bar it shows (${st.op}, ${st.tip})`);
  await page.click('#btnRename'); await settle(page);
  st = await renState();
  assert.ok(st.renaming && st.field && st.focused && st.value === 'Shopping', `a click: the field, with the title, focused (${JSON.stringify(st)})`);
  assert.ok(!(await page.isVisible('#title')) && !(await page.isVisible('#btnRename')), 'in the title\'s place');
  const during = await inBar(page);
  assert.deepEqual(during.filter((x) => x !== 'titleEdit'), before26.filter((x) => !['title', 'btnRename', 'barfill'].includes(x)), 'the other buttons stay where they were');
  assert.ok(await fits(page), 'the bar never runs over');
  await page.fill('#titleEdit', 'Groceries for the long weekend away'); await page.keyboard.press('Enter');
  await page.waitForTimeout(400);
  st = await renState();
  assert.ok(!st.renaming && !st.field && st.title === 'Groceries for the long weekend away', 'Enter: the new title');
  assert.equal((await titles()).pop(), 'Groceries for the long weekend away', 'saved');
  assert.equal(await page.inputValue('#titleInput'), 'Groceries for the long weekend away', 'the ⋯ menu\'s title field too');
  assert.ok(st.tip === 'Rename' && (await page.$$('#btnRename svg')).length === 1, 'the pencil stays a pencil (no undo arrow)');
  assert.ok(st.undoOn, 'the bottom bar\'s Undo is on');
  await page.click('#btnUndo'); await page.waitForTimeout(400);
  st = await renState();
  assert.ok(st.title === 'Shopping' && !st.renaming, 'Undo: the old title is back');
  assert.equal((await titles()).pop(), 'Shopping', 'and saved');
  await page.click('#btnRedo'); await page.waitForTimeout(400);
  assert.equal((await renState()).title, 'Groceries for the long weekend away', 'Redo: the new title again');
  // in order with the text: typing after a rename is undone first, then the rename (Ctrl+Z too)
  await page.click('#editor'); await page.keyboard.press('End'); await page.keyboard.type(' eggs'); await page.waitForTimeout(100);
  await page.keyboard.press('Control+z'); await page.waitForTimeout(400);
  st = await renState();
  assert.ok(st.title === 'Groceries for the long weekend away' && !(await page.textContent('#editor')).includes('eggs'), 'Ctrl+Z: the typing first');
  await page.keyboard.press('Control+z'); await page.waitForTimeout(400);
  assert.equal((await renState()).title, 'Shopping', 'then the rename');
  // Esc puts it back
  await page.click('#btnRename'); await page.fill('#titleEdit', 'Oops'); await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  st = await renState();
  assert.ok(st.title === 'Shopping' && !st.renaming, 'Esc: the title as it was');
  assert.ok(!(await titles()).includes('Oops'), 'nothing saved');
  await page.click('#btnRename'); await page.keyboard.press('Enter'); await settle(page);
  assert.equal(await page.evaluate(() => document.querySelector('#title').textContent), 'Shopping', 'the same title: nothing changes');
  // a click away keeps it
  await page.click('#btnRename'); await page.fill('#titleEdit', 'Lists'); await page.click('#editor');
  await page.waitForTimeout(400);
  assert.equal((await renState()).title, 'Lists', 'a click in the note keeps the new title');
  // a small note: the pencil goes into » too (after Maximise, Minimise, + and All notes), as Rename…
  await page.setViewportSize({ width: 200, height: 320 }); await settle(page);
  assert.ok(!(await inBar(page)).includes('btnRename'), 'a small note: no pencil in the bar');
  pop = await openMore(page);
  menu = await lines(pop);
  assert.ok(menu.some((i) => i.id === 'btnRename' && i.label === 'Rename…' && i.pic), `in »'s menu (${menu.map((i) => i.label)})`);
  await pickLine(pop, 'btnRename'); await settle(page);
  assert.ok((await renState()).renaming, 'Rename… there opens the field');
  await page.keyboard.press('Escape');
  await page.close();
  // no title: "Add a title"; a hidden locked note: no pencil
  page = await openNote({ html: '<p>milk</p>' }, 360, 320, catchMain);
  await settle(page);
  assert.equal(await page.getAttribute('#btnRename', 'title'), 'Add a title', 'no title yet: Add a title');
  await page.close();
  page = await openNote({ title: 'Bank', html: '', locked: true, lockedBy: 'self', hidden: true }, 360, 320, catchMain);
  await settle(page);
  assert.ok(!(await inBar(page)).includes('btnRename'), 'hidden: no pencil');
  await page.evaluate(() => document.querySelector('#btnRename').click());
  await settle(page);
  assert.ok(!(await renState()).renaming, 'and no renaming');
  await page.close();
  // locking empties the rename steps: the Undo keeps no titles of a hidden note
  page = await openNote({ title: 'Bank', html: '<p>x</p>' }, 360, 320, catchMain);
  await settle(page);
  await page.click('#btnRename'); await page.fill('#titleEdit', 'Bank 2'); await page.keyboard.press('Enter'); await page.waitForTimeout(100);
  await page.evaluate(() => document.body.classList.add('locked-hidden'));
  await page.evaluate(() => document.body.classList.remove('locked-hidden'));
  await page.evaluate(() => window.COSMO_NOTE_KIT.undoText()); await page.waitForTimeout(400);
  assert.equal(await page.textContent('#title'), 'Bank 2', 'after a lock, Undo never brings an old title back');
  await page.close();

  // ---- 1.4.65: Note settings on a rolled-up note opens outside it, stuck under the note at its right edge; one outside stays
  // open when the note rolls or unrolls, one inside closes. Dragged back over the note (main: onOver): a soft outline in the
  // note (#dropHint) and the pop-up see-through, both gone when main says it's off the note
  page = await openNote({ html: '<p>x</p>', title: 'Rolled', rolled: true }, 360, 34, catchMain);
  await settle(page);
  pop = await openDots(page);
  {
    const s1 = (await page.evaluate(() => window.__main)).filter(([w, x]) => w === 'show' && x.bar === 'more').pop()[1];
    const pw = await pop.evaluate(() => document.querySelector('#ctx .cpane').offsetWidth);
    assert.ok(Math.abs(s1.dx + s1.inset.l + pw - (360 - 4)) <= 1 && s1.dy + s1.inset.t >= 34, `the ⋯ menu of a rolled-up note: under it, at its right edge (${JSON.stringify([s1, pw])})`);
  }
  await pickWords(pop, 'Note design…');
  await page.waitForFunction(() => window.__main.some(([w, s]) => w === 'show' && s.bar === 'menu'));
  const shown = (await page.evaluate(() => window.__main)).find(([w, s]) => w === 'show' && s.bar === 'menu')[1];
  assert.equal(shown.mode, 'dock'); assert.equal(shown.side, 'bottom', 'stuck under the note');
  assert.equal(shown.off + shown.w - shown.inset.l - shown.inset.r, 360, 'lined up with the note\'s right edge');
  let settingsWin = null;
  for (let i = 0; i < 80 && !settingsWin; i++) {
    for (const x of page.pops) if (!x.isClosed() && await x.evaluate(() => window.name).catch(() => '') === 'cosmoMenuBar') settingsWin = x;
    if (!settingsWin) await new Promise((r) => setTimeout(r, 25));
  }
  assert.ok(settingsWin, 'in a window of its own');
  assert.ok(await settingsWin.evaluate(() => !!document.querySelector('#menu') && !document.querySelector('#menu').hidden), 'Note design is in it, open');
  assert.equal(await settingsWin.evaluate(() => document.title), 'Note design', 'its window\'s name');
  assert.equal(await page.evaluate(() => document.querySelector('#dropHint').hidden), true, 'no hint before dragging');
  await page.evaluate(() => window.__onOver({ bar: 'menu', on: true }));
  await page.waitForTimeout(250); // (it fades in .12 s)
  assert.equal(await page.evaluate(() => document.querySelector('#dropHint').hidden), false, 'over the note: the outline shows');
  assert.ok(await page.evaluate(() => getComputedStyle(document.querySelector('#dropHint')).boxShadow.includes('inset')), 'inside the note\'s edge');
  assert.ok(await settingsWin.evaluate(() => document.querySelector('#menu').classList.contains('drop-ghost') && Number(getComputedStyle(document.querySelector('#menu')).opacity) < 0.6), 'the pop-up goes see-through');
  await page.evaluate(() => window.__onOver({ bar: 'menu', on: false }));
  assert.equal(await page.evaluate(() => document.querySelector('#dropHint').hidden), true, 'off the note: the outline goes');
  assert.ok(!(await settingsWin.evaluate(() => document.querySelector('#menu').classList.contains('drop-ghost'))), 'and the pop-up is solid again');
  await page.evaluate(() => document.querySelector('#btnRoll').click());
  await settle(page);
  assert.ok(await settingsWin.evaluate(() => !document.querySelector('#menu').hidden), 'unrolling leaves it open outside');
  await page.close();
  page = await openNote({ html: '<p>x</p>' }, 360, 320, catchMain);
  await settle(page);
  pop = await openDots(page);
  await pickWords(pop, 'Note design…');
  await settle(page);
  assert.ok(await page.isVisible('#menu'), 'not rolled: inside the note');
  assert.ok(!(await page.evaluate(() => window.__main.some(([w, s]) => w === 'show' && s.bar === 'menu'))), 'no window for it');
  await page.evaluate(() => document.querySelector('#btnRoll').click());
  await settle(page);
  assert.equal(await page.evaluate(() => document.querySelector('#menu').hidden), true, 'rolling up closes one inside');
  await page.close();

  // ---- 1.4.71: Note settings shows "More" at its bottom while it has more below (like the reminders panel); a click goes
  // down; at the bottom, on a tall note, or outside the note it doesn't show
  // waits until More is shown (or gone): it fades in .14 s, and a busy test runner can take far longer than a fixed sleep
  const moreIs = (pg, on) => pg.waitForFunction((want) => { const m = document.querySelector('#menu'); const b = m.querySelector('.popmore'); return (m.classList.contains('more-below') && Number(getComputedStyle(b).opacity) > 0.5) === want; }, on, { timeout: 5000 }).then(() => true, () => false);
  page = await openNote({ html: '<p>x</p>' }, 360, 260, catchMain);
  await settle(page);
  pop = await openDots(page);
  await pickWords(pop, 'Note design…');
  await settle(page);
  assert.ok(await moreIs(page, true), 'a small note: More shows');
  const h0 = await page.evaluate(() => document.querySelector('#menu').scrollHeight);
  assert.equal(await page.evaluate(() => document.querySelector('#menu > .popmore') === document.querySelector('#menu').lastElementChild), true, 'it is the last thing in it');
  await page.evaluate(() => document.querySelector('#menu .popmore button').click());
  assert.ok(await page.waitForFunction(() => document.querySelector('#menu').scrollTop > 0, null, { timeout: 5000 }).then(() => true, () => false), 'a click on More goes down');
  await page.evaluate(() => { const m = document.querySelector('#menu'); m.scrollTop = m.scrollHeight; });
  assert.ok(await moreIs(page, false), 'at the bottom it goes');
  await page.setViewportSize({ width: 360, height: 900 });
  assert.ok(await moreIs(page, false), 'a tall note: nothing more below, no More');
  assert.equal(await page.evaluate(() => document.querySelector('#menu').scrollHeight), (await page.evaluate(() => document.querySelector('#menu').clientHeight)), 'and it adds no room of its own');
  assert.ok(h0 > 0);
  await page.close();

  // ---- 1.5.4: Add to ▸ in the right-click menu and the ⋯ menu
  const addToMain = () => {
    window.__state = { favorite: true, side: false, where: 'sidebar', quick: false, quickFull: false };
    const old = window.sticky;
    window.sticky = new Proxy({}, { get: (t, k) => {
      if (k === 'addTo') return () => Promise.resolve(window.__state && { ...window.__state });
      if (k === 'addToSet') return (what, on) => { window.__main.push(['set', what, on]); return Promise.resolve({ ...window.__state, [what]: on }); };
      return old[k];
    } });
  };
  page = await nu.open({ html: '<p>one two</p>' }, 360, 320, `(${catchMain})(); (${addToMain})();`);
  page.pops = []; page.on('popup', (x) => page.pops.push(x));
  await settle(page);
  const ctxOn = async (sel, m) => {
    await page.evaluate(() => { window.__main = window.__main.filter(([w]) => w !== 'show'); });
    await page.evaluate((s) => document.querySelector(s).dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 30, clientY: 60 })), sel);
    await page.evaluate((x) => window.__onCtx(x), m);
  };
  await ctxOn('#editor p', { x: 30, y: 60, items: [{ id: 'm5', label: 'Copy' }], addTo: true });
  await page.waitForFunction(() => window.__main.some(([w, s]) => w === 'show' && s.bar === 'more'));
  pop = await menuWin(page); pop.page = page;
  assert.deepEqual(await words(pop), ['Copy', 'Add to'], 'Add to ▸ at the bottom, under a line');
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowRight');
  let al = (await lines(pop)).slice(2);
  assert.deepEqual(al.map((l) => [l.label, l.checked]), [['Favourites', 'true'], ['Sidebar', 'false'], ['Quick open', 'false']], 'its lines, ticked as main says');
  // 1.5.9: Quick open says what it is on hover: the menu's own hint, under its list, a moment after the mouse rests on it
  const lineAt = (label) => pop.evaluate((t) => { const b = [...document.querySelectorAll('#ctx .mi')].find((x) => x.textContent === t); const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, label);
  const hintNow = () => pop.evaluate(() => { const t = document.querySelector('#ctx .mhint'); return t && t.textContent; });
  await pop.evaluate(() => { Object.defineProperty(screen, 'availTop', { get: () => 0, configurable: true }); Object.defineProperty(screen, 'availHeight', { get: () => 2000, configurable: true }); Object.defineProperty(screen, 'availLeft', { get: () => 0, configurable: true }); Object.defineProperty(screen, 'availWidth', { get: () => 2000, configurable: true }); }); // (room below: here the screen is only the window)
  let p = await lineAt('Quick open');
  await pop.mouse.move(p.x, p.y);
  await pop.mouse.move(p.x + 2, p.y);
  assert.equal(await hintNow(), null, 'not at once');
  await pop.waitForTimeout(450);
  assert.equal(await hintNow(), 'Open this note from the app icon: right-click it on the taskbar, or click it in the tray.', 'its hint, soon');
  assert.equal(await pop.evaluate(() => document.querySelector('#ctx [aria-description]').getAttribute('aria-description')), await hintNow(), 'read out too');
  const hb = await pop.evaluate(() => { const t = document.querySelector('#ctx .mhint').getBoundingClientRect(); const s = document.querySelectorAll('#ctx .cpane')[1].getBoundingClientRect(); return { t: t.top, l: t.left, sb: s.bottom, sl: s.left }; });
  assert.ok(hb.t >= hb.sb && Math.abs(hb.l - hb.sl) <= 1, `under the sub-menu (${JSON.stringify(hb)})`);
  assert.ok(!(await pop.evaluate(() => [...document.querySelectorAll('#ctx .mi')].some((b) => b.title))), 'no system tooltip as well');
  p = await lineAt('Favourites');
  await pop.mouse.move(p.x, p.y);
  assert.equal(await hintNow(), null, 'another line: it goes');
  // 1.5.9: the sub-menu stays while the mouse goes into it: a line crossed on the way, or leaving the menu's window
  // (it grows a moment later) closes nothing; resting on another line does
  const opened = () => pop.evaluate(() => document.querySelectorAll('#ctx .cpane').length === 2);
  p = await lineAt('Copy');
  await pop.mouse.move(p.x, p.y);
  await pop.mouse.move(p.x + 3, p.y + 1);
  const q = await lineAt('Sidebar');
  await pop.mouse.move(q.x, q.y);
  await pop.waitForTimeout(450);
  assert.ok(await opened(), 'crossing Copy on the way into the sub-menu: it stays');
  await pop.mouse.move(p.x, p.y);
  await pop.mouse.move(p.x + 3, p.y + 1);
  await pop.mouse.move(2000, 2000); // (outside the menu's window)
  await pop.waitForTimeout(450);
  assert.ok(await opened(), 'leaving the menu’s window on the way: it stays');
  await pop.mouse.move(p.x, p.y);
  await pop.mouse.move(p.x + 3, p.y + 1);
  await pop.waitForTimeout(450);
  assert.ok(!(await opened()), 'resting on Copy: it closes');
  p = await lineAt('Add to');
  await pop.mouse.move(p.x, p.y);
  await pop.mouse.move(p.x + 3, p.y);
  await pop.waitForTimeout(170);
  assert.ok(await opened(), 'resting on Add to opens it soon (110 ms)');
  assert.ok(al.every((l) => l.pic), 'each with a picture');
  await mainSaw(page);
  await pop.evaluate(() => [...document.querySelectorAll('#ctx .mi')].find((b) => b.textContent === 'Quick open').click());
  assert.ok(await shut(pop));
  await page.waitForFunction(() => !document.querySelector('#toast').hidden);
  assert.ok((await mainSaw(page)).some(([w, what, on]) => w === 'set' && what === 'quick' && on === true), 'a click asks main');
  assert.equal(await page.evaluate(() => document.querySelector('#toast').textContent), 'Added to Quick open. It is in the tray and taskbar menus.');
  // on a toolbar: no Add to (main's lines only); in the Tabs layout the line is Tabs; full: off
  await ctxOn('#tools', { x: 30, y: 200, items: [{ id: 'm5', label: 'Copy' }], addTo: true });
  await page.waitForFunction(() => window.__main.some(([w, s]) => w === 'show' && s.bar === 'more'));
  assert.deepEqual(await words(pop), ['Copy'], 'not on a toolbar');
  await page.keyboard.press('Escape');
  await page.evaluate(() => { window.__state = { favorite: false, side: true, where: 'tabs', quick: false, quickFull: true }; });
  await ctxOn('#editor p', { x: 30, y: 60, items: [], addTo: true });
  await page.waitForFunction(() => window.__main.some(([w, s]) => w === 'show' && s.bar === 'more'));
  assert.deepEqual(await words(pop), ['Add to'], 'alone when main has no lines');
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowRight');
  assert.deepEqual(await words(pop), ['Add to', 'Favourites *', 'Tabs', 'Quick open (full) (off)'], 'Tabs in the Tabs layout; full: off');
  assert.equal(await pop.evaluate(() => [...document.querySelectorAll('#ctx .mi')].pop().getAttribute('aria-description')), 'Quick open is full at 10 notes. Take one out to add this one.', 'full: its hint says why');
  await page.keyboard.press('Escape');
  // 1.5.5: the ⋯ menu: the right-click menu's look, in its window, at the note's top-right under the bar
  pop = await openDots(page);
  assert.deepEqual(await words(pop), ['Add to', 'Note design…', 'Effects…', 'Other settings…', 'Duplicate note', 'Lock note', 'Delete note'], 'its lines, in order');
  assert.equal(await pop.evaluate(() => [...document.querySelectorAll('#ctx .sep')].length), 2, 'the actions between two lines');
  assert.ok(/^Created .+Last edited .+/.test(await pop.evaluate(() => document.querySelector('#ctx .mdates').textContent)), 'the dates at the bottom');
  assert.equal(await pop.evaluate(() => document.querySelector('#ctx .cpane').lastElementChild.classList.contains('mdates')), true);
  assert.equal(await pop.evaluate(() => !!document.querySelector('#ctx .igrip')), false, 'no grip: it can\'t be dragged');
  {
    const s1 = (await mainSaw(page)).filter(([w, x]) => w === 'show' && x.bar === 'more').pop()[1];
    const pw = await pop.evaluate(() => document.querySelector('#ctx .cpane').offsetWidth);
    const barB = await page.evaluate(() => document.querySelector('#bar').getBoundingClientRect().bottom);
    assert.ok(Math.abs(s1.dx + s1.inset.l + pw - (360 - 4)) <= 1, `its right edge at the note's (${JSON.stringify([s1, pw])})`);
    assert.ok(Math.abs(s1.dy + s1.inset.t - (barB + 2)) <= 1, 'under the top bar');
  }
  assert.equal(await page.evaluate(() => document.querySelector('#btnMenu').getAttribute('aria-expanded')), 'true', '⋯ is lit while it shows');
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowRight');
  assert.deepEqual((await words(pop)).slice(7), ['Favourites *', 'Tabs', 'Quick open (full) (off)'], 'Add to ▸ opens its lines beside it');
  await page.evaluate(() => document.querySelector('#btnMenu').click());
  assert.ok(await shut(pop), '⋯ again: it closes');
  pop = await openDots(page);
  await page.keyboard.press('Escape');
  assert.ok(await shut(pop), 'Esc closes it');
  pop = await openDots(page);
  await pickWords(pop, 'Effects…');
  assert.ok(await shut(pop), 'a line picked: it closes');
  assert.ok(await page.isVisible('#fxPop'), 'Effects… opens the Effects pop-up');
  pop = await openDots(page);
  await pickWords(pop, 'Other settings…');
  assert.ok(await page.isVisible('#ckPop'), 'Other settings… opens its pop-up');
  await page.evaluate(() => window.COSMO_NOTE_KIT.closePops());
  // a note main gives no lines for (hidden): nothing
  await page.evaluate(() => { window.__state = null; window.__main = []; });
  pop = await openDots(page);
  assert.equal((await words(pop))[0], 'Note design…', 'the ⋯ menu has no Add to then');
  await page.keyboard.press('Escape');
  await ctxOn('#editor p', { x: 30, y: 60, items: [{ id: 'm5', label: 'Copy' }], addTo: true });
  await page.waitForFunction(() => window.__main.some(([w, s]) => w === 'show' && s.bar === 'more'));
  assert.deepEqual(await words(pop), ['Copy'], 'no Add to while main gives no lines');
  await page.keyboard.press('Escape');
  await page.close();

  await nu.done();
  console.log('ok');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
