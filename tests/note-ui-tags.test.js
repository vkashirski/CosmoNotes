'use strict';
// Tags in a note window (1.4.10, src/note/tags.js). 1.4.30 (like GitHub labels): the ⋯ menu's Tags (1.5.5: at the top of
// the menu, in its own window like the right-click menu) shows every tag to press (this note's lit, the rest greyed, each in
// its colour); a press adds or removes it, each as its own change (note:tags), never with the note's words, and the menu
// stays open. 1.5.5: two rows at most: the tags that don't fit are left out (this note's last), and Manage tags has them.
// + Add opens Manage tags (#tagPop; the menu closes): a row's chip puts its tag on this note or takes it off (1.5.5),
// rename or colour a tag (tags:rename / tags:color), make one (it goes on this note too), delete one (tags:delete); a tag a
// locked note may have asks for the PIN first. Changes from the notes list show while the menu is open.
const assert = require('assert');

(async () => {
  const nu = await require('./helpers/note-ui')();
  const page = await nu.open({ html: '<div>milk</div>', text: 'milk', tags: ['home'], settings: { appTheme: 'cream', lockKind: 'pin' } }, 380, 640, () => {
    const base = window.sticky;
    window.__tagCalls = [];
    window.__manage = [];
    let have = ['home'];
    let all = [{ tag: 'home', count: 3, locked: false }, { tag: 'secret', count: 1, locked: true }, { tag: 'work', count: 5, locked: false }, { tag: 'workshop', count: 1, locked: false }];
    let colors = { work: 'blue' };
    let wrongOnce = true;
    const look = [];
    window.__look = (v) => { if (v && v.tags) have = [...v.tags]; look.forEach((cb) => cb(v)); };
    window.sticky = new Proxy({}, {
      get: (t, k) => {
        if (k === 'tags') return (c) => { window.__tagCalls.push(c); have = [...have.filter((x) => !(c.remove || []).includes(x)), ...(c.add || [])]; return Promise.resolve(have); };
        if (k === 'tagsAll') return () => Promise.resolve(JSON.parse(JSON.stringify({ tags: all, colors })));
        if (k === 'tagColor') return (tag, c) => { window.__manage.push(['color', tag, c]); colors = { ...colors, [tag]: c }; if (!all.some((x) => x.tag === tag)) all = [...all, { tag, count: 0, locked: false }]; return Promise.resolve({ ok: true }); };
        if (k === 'tagRename') return (a, b, pw) => { window.__manage.push(['rename', a, b, pw]); all = all.map((x) => (x.tag === a ? { ...x, tag: b } : x)); return Promise.resolve({ ok: true, count: 5 }); };
        if (k === 'tagDelete') return (tag, pw) => {
          window.__manage.push(['delete', tag, pw]);
          const it = all.find((x) => x.tag === tag);
          if (it && it.locked && !pw) return Promise.resolve({ ok: false, error: 'pin' });
          if (it && it.locked && wrongOnce) { wrongOnce = false; return Promise.resolve({ ok: false, error: 'wrong' }); }
          all = all.filter((x) => x.tag !== tag);
          return Promise.resolve({ ok: true, count: 1 });
        };
        if (k === 'onLook') return (cb) => { look.push(cb); return base.onLook(cb); };
        return base[k];
      },
    });
  });
  // the ⋯ menu: in its own window (cosmoMoreBar), or in the note when that can't open
  const pops = [];
  page.on('popup', (x) => pops.push(x));
  const menuDoc = async () => {
    for (let i = 0; i < 80; i++) {
      for (const x of pops) if (!x.isClosed() && await x.evaluate(() => window.name === 'cosmoMoreBar' && !!document.querySelector('#ctx:not([hidden])')).catch(() => false)) return x;
      if (await page.evaluate(() => !!document.querySelector('#ctx:not([hidden])'))) return page;
      await new Promise((r) => setTimeout(r, 25));
    }
    throw new Error('the ⋯ menu did not open');
  };
  const openDots = async () => { await nu.press(page, '#btnMenu'); return menuDoc(); };
  let m = await openDots();
  // every tag chip, the ones two rows leave out too: these checks are about the order and what is lit, which no screen's
  // fonts change (how many fit is checked on its own, below: many tags)
  const chips = (d = m) => d.$$eval('#ctx .mtags .tq', (x) => x.map((b) => `${b.classList.contains('on') ? '+' : '-'}${b.textContent}`));
  const open = (d) => d.evaluate(() => { const c = document.querySelector('#ctx'); return !!c && !c.hidden; }).catch(() => false);
  const shown = async () => (await open(page)) || (m !== page && await open(m)); // (it goes back into the note when it shuts)
  assert.ok(await m.isVisible('#ctx .mtags .tagpick'), 'the ⋯ menu has the Tags');
  assert.equal(await m.evaluate(() => document.querySelector('#ctx .cpane').firstElementChild.classList.contains('mtags')), true, 'at its top');
  assert.deepEqual(await chips(), ['+#home', '-#secret', '-#work', '-#workshop'], 'every tag A to Z: this note’s lit, the rest greyed');
  assert.ok(Number(await m.$eval('#ctx .tq[data-tag="work"]', (b) => getComputedStyle(b).opacity)) < 0.6, 'not on this note: greyed');
  assert.ok((await m.getAttribute('#ctx .tq[data-tag="work"]', 'style')).includes('background'), 'a tag’s colour');
  assert.equal(await m.getAttribute('#ctx .tq[data-tag="home"]', 'style'), '', 'none: the usual dark pill');
  assert.equal(Number(await m.$eval('#ctx .tq[data-tag="home"]', (b) => getComputedStyle(b).opacity)), 1, 'on this note: not greyed');
  await m.evaluate(() => document.querySelector('#ctx .tq[data-tag="work"]').click());
  await page.waitForTimeout(60);
  await m.evaluate(() => document.querySelector('#ctx .tq[data-tag="home"]').click());
  await page.waitForTimeout(60);
  assert.deepEqual(await chips(), ['-#home', '-#secret', '+#work', '-#workshop'], 'a press lights it or greys it');
  assert.deepEqual(await page.evaluate(() => window.__tagCalls), [{ add: ['work'] }, { remove: ['home'] }], 'each change on its own');
  assert.equal(await shown(), true, 'the menu stays open');
  // changed from the list while the menu is open
  await page.evaluate(() => window.__look({ tags: ['secret'] }));
  await page.waitForTimeout(60);
  assert.deepEqual((await chips()).filter((r) => r.startsWith('+')), ['+#secret'], 'the list’s change shows');

  // ---- Manage tags
  await m.evaluate(() => document.querySelector('#ctx .tqadd').click());
  await page.waitForTimeout(80);
  assert.ok(await page.isVisible('#tagPop .tagman'), '+ Add: Manage tags, a pop-up of its own');
  assert.equal(await shown(), false, 'the ⋯ menu closes');
  const mrows = () => page.$$eval('#tagPop .tmrow', (x) => x.map((r) => r.dataset.tag));
  assert.deepEqual(await mrows(), ['home', 'secret', 'work', 'workshop']);
  // 1.5.5: a row's chip puts the tag on this note or takes it off
  const mlit = () => page.$$eval('#tagPop .tmrow .tmpick.on', (x) => x.map((b) => b.textContent));
  assert.deepEqual(await mlit(), ['#secret'], 'this note’s tags are lit');
  await nu.press(page, '#tagPop .tmrow[data-tag="home"] .tmpick');
  await page.waitForTimeout(60);
  assert.deepEqual(await mlit(), ['#home', '#secret'], 'a press puts it on this note');
  await nu.press(page, '#tagPop .tmrow[data-tag="home"] .tmpick');
  await page.waitForTimeout(60);
  assert.deepEqual(await mlit(), ['#secret'], 'again: off');
  assert.deepEqual((await page.evaluate(() => window.__tagCalls)).slice(-2), [{ add: ['home'] }, { remove: ['home'] }], 'saved as from the menu');
  // rename + colour
  await nu.press(page, '#tagPop .tmrow[data-tag="work"] .tmedit-b');
  assert.equal(await page.inputValue('#tagPop .tmedit .tinput'), 'work');
  await page.fill('#tagPop .tmedit .tinput', 'home');
  await page.dispatchEvent('#tagPop .tmedit .tinput', 'input');
  assert.ok((await page.textContent('#tagPop .tmmsg')).includes('joins them'), 'a name already there: it says they join');
  await page.fill('#tagPop .tmedit .tinput', 'Job');
  await page.dispatchEvent('#tagPop .tmedit .tinput', 'input');
  assert.ok((await page.textContent('#tagPop .tmmsg')).includes('5 notes'), 'how many notes it renames');
  await nu.press(page, '#tagPop .tsw[data-c="mint"]');
  await nu.press(page, '#tagPop .tmsave');
  await page.waitForTimeout(80);
  assert.deepEqual(await mrows(), ['home', 'job', 'secret', 'workshop'], 'renamed');
  // make one
  await nu.press(page, '#tagPop .tmadd');
  await page.fill('#tagPop .tmedit .tinput', 'Later');
  await page.dispatchEvent('#tagPop .tmedit .tinput', 'input');
  await page.press('#tagPop .tmedit .tinput', 'Enter');
  await page.waitForTimeout(80);
  assert.ok((await mrows()).includes('later'), 'a new tag');
  assert.ok((await mlit()).includes('#later'), 'made from this note: on it too, lit');
  // delete: a tag no locked note has; then one that a locked note may have (the PIN, a wrong one, the right one)
  await nu.press(page, '#tagPop .tmrow[data-tag="workshop"] .tmdel-b');
  assert.ok((await page.textContent('#tagPop .tmq')).includes('1 note'));
  assert.ok(await page.isHidden('#tagPop .tmdel .tpin'), 'no PIN needed');
  await nu.press(page, '#tagPop .tmremove');
  await page.waitForTimeout(80);
  assert.ok(!(await mrows()).includes('workshop'), 'deleted');
  await nu.press(page, '#tagPop .tmrow[data-tag="secret"] .tmdel-b');
  assert.ok(await page.isVisible('#tagPop .tmdel .tpin'), 'a locked note may have it: the PIN');
  assert.ok((await page.textContent('#tagPop .tmdel .tmmsg')).includes('PIN'));
  await nu.press(page, '#tagPop .tmremove');
  await page.waitForTimeout(60);
  assert.ok((await mrows()).includes('secret'), 'not without the PIN');
  assert.ok(await page.evaluate(() => document.activeElement.classList.contains('tpin')), 'the PIN field gets the keyboard');
  await page.fill('#tagPop .tpin', '0000');
  await page.press('#tagPop .tpin', 'Enter');
  await page.waitForTimeout(60);
  assert.equal(await page.textContent('#tagPop .tmdel .tmmsg'), 'Wrong PIN.');
  await page.fill('#tagPop .tpin', '2580');
  await nu.press(page, '#tagPop .tmremove');
  await page.waitForTimeout(80);
  assert.ok(!(await mrows()).includes('secret'), 'the right PIN: deleted');
  assert.deepEqual(await page.evaluate(() => window.__manage), [
    ['rename', 'work', 'job', null], ['color', 'job', 'mint'], ['color', 'later', 'dark'],
    ['delete', 'workshop', null], ['delete', 'secret', '0000'], ['delete', 'secret', '2580'],
  ]);
  await nu.press(page, '#tagX');
  assert.ok(!(await page.isVisible('#tagPop')), 'its X closes Manage tags');
  m = await openDots();
  assert.ok((await chips()).includes('-#job') && !(await chips()).some((c) => c.endsWith('#workshop')), 'the ⋯ menu shows the new names');
  await nu.press(page, '#btnMenu');
  await page.waitForTimeout(60);
  assert.equal(await shown(), false, '⋯ again closes it');

  // typing in the note never sends tags
  await page.focus('#editor');
  await page.keyboard.type(' and eggs');
  await page.waitForTimeout(500);
  const ups = await page.updates();
  assert.ok(ups.length && ups.every((u) => !('tags' in u)), 'saves carry the words, never the tags');

  // ---- 1.5.5: many tags: two rows at most in the ⋯ menu, this note's kept, the rest in Manage tags (+ Add)
  const many = Array.from({ length: 24 }, (_, i) => `tag${String(i).padStart(2, '0')}`);
  const page2 = await nu.open({ html: '<p>x</p>', tags: ['tag23'], settings: { appTheme: 'cream' } }, 380, 640, `(() => {
    const base = window.sticky;
    const all = ${JSON.stringify(many)}.map((tag) => ({ tag, count: 1, locked: false }));
    window.sticky = new Proxy({}, { get: (t, k) => (k === 'tagsAll' ? () => Promise.resolve({ tags: all, colors: {} }) : base[k]) });
  })()`);
  const pops2 = [];
  page2.on('popup', (x) => pops2.push(x));
  await nu.press(page2, '#btnMenu');
  let m2 = null;
  for (let i = 0; i < 80 && !m2; i++) {
    for (const x of pops2) if (!x.isClosed() && await x.evaluate(() => window.name === 'cosmoMoreBar' && !!document.querySelector('#ctx:not([hidden]) .mtags')).catch(() => false)) m2 = x;
    if (!m2 && await page2.evaluate(() => !!document.querySelector('#ctx:not([hidden]) .mtags'))) m2 = page2;
    if (!m2) await new Promise((r) => setTimeout(r, 25));
  }
  assert.ok(m2, 'the menu opened');
  // (in its own window the tags measure once its styles and fonts are in: wait for that, at most 3 s)
  await m2.waitForFunction(() => { const seen = [...document.querySelectorAll('#ctx .tagpick > *')].filter((c) => !c.hidden); return new Set(seen.map((c) => c.offsetTop)).size <= 2; }, null, { timeout: 3000 }).catch(() => {});
  const fit = await m2.evaluate(() => {
    const box = document.querySelector('#ctx .tagpick');
    const seen = [...box.children].filter((c) => !c.hidden);
    return { rows: new Set(seen.map((c) => c.offsetTop)).size, shown: seen.filter((c) => c.classList.contains('tq')).map((c) => c.dataset.tag),
      left: [...box.querySelectorAll('.tq')].filter((c) => c.hidden).length, add: !!box.querySelector('.tqadd:not([hidden])') };
  });
  assert.equal(fit.rows, 2, `two rows, no more (${JSON.stringify(fit)})`);
  assert.ok(fit.add, '+ Add stays');
  assert.ok(fit.left > 0 && fit.shown.length + fit.left === 24, 'the rest are left out');
  assert.ok(fit.shown.includes('tag23'), 'this note’s own tag is kept, though it is last');
  assert.deepEqual(fit.shown.slice(0, -1), many.slice(0, fit.shown.length - 1), 'the others in order, from the start');
  await m2.evaluate(() => document.querySelector('#ctx .tqadd').click());
  await page2.waitForTimeout(80);
  assert.equal((await page2.$$('#tagPop .tmrow')).length, 24, 'Manage tags has them all');
  await nu.done();
  console.log('ok');
  process.exit(0);
})();
