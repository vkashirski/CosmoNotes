'use strict';
// Reminders in a note window (1.4.1; main's side: reminders.test.js; the panel: src/remind-ui.js), in Chromium with a stand-in
// main: the strip of one that rings (Snooze, Done, a locked note's), Add → Reminder and its panel (1.4.19: nothing moves,
// the calendar, several days, seconds, a repeat kept as it was, a locked note; 1.4.38–1.4.40: In first, the date box,
// Today / Tomorrow) and the chip; 1.4.71: the panel moves by its grip, inside the note and out of it. Moved out of
// note-ui.test.js in 1.4.40 (that file reached the runner's 120 s).
const assert = require('assert');

(async () => {
  const nu = await require('./helpers/note-ui')();
  // ---- 1.4.1: reminders (main's side: reminders.test.js). A reminder that rings shows a strip under the top bar with its
  // message ("Missed at …" when late), Snooze 10 min (the arrow: other times) and Done, and the note glows; a locked note
  // shows no message and waits for the PIN when the reminder asks for it. Add → Reminder opens the panel (1.4.19: the
  // owner's design, below); setting one sends it to main (remindSet) with its message, and the chip shows it.
  {
    const catchRemind = () => {
      const old = window.sticky;
      window.__rem = [];
      window.sticky = new Proxy({}, { get: (t, k) => {
        if (k === 'remindAct') return (...a) => { window.__rem.push(['act', ...a]); return Promise.resolve(true); };
        if (k === 'remindSet') return (list, msgs) => { window.__rem.push(['set', list, msgs]); return Promise.resolve({ reminders: list.map((r) => ({ ...r, at: r.start, firing: false, count: 0, target: 'note' })), remindMsg: msgs }); };
        return old[k];
      } });
    };
    const now = Date.now();
    const late = { id: 'late01', start: now - 2 * 3600e3, at: now - 2 * 3600e3, repeat: null, sound: null, hide: false, unlock: true, target: 'note', firing: true, firedAt: now - 2 * 3600e3, late: true, snooze: null, count: 1 };
    const S = { appTheme: 'cream', remindSound: 'none', remindVolume: 0.5 };
    let page = await nu.open({ html: '<div>buy milk</div>', reminders: [late], remindMsg: { late01: 'Call the dentist' }, settings: S }, 380, 360, catchRemind);
    assert.ok(await page.isVisible('#remBar'), 'the strip shows');
    assert.match(await page.textContent('#remWhen'), /^Missed /, 'late: "Missed …"');
    assert.equal(await page.textContent('#remMsg'), 'Call the dentist');
    assert.ok(await page.evaluate(() => document.body.classList.contains('ringing')), 'the note glows');
    await page.click('#remSnoozeMore');
    assert.ok(await page.isVisible('#remMenu'), 'the arrow: other times');
    await page.click('#remMenu [data-m="30"]');
    await page.click('#remDone');
    assert.deepEqual(await page.evaluate(() => window.__rem), [['act', 'late01', 'snooze', 30], ['act', 'late01', 'done', undefined]]);
    await page.close();
    // a locked note: no message; this reminder asks for the PIN: the buttons wait
    page = await nu.open({ html: '', hidden: true, lockedBy: 'note', locked: true, reminders: [late], remindMsg: null, settings: S }, 380, 360, catchRemind);
    assert.ok(await page.isVisible('#remBar') && !(await page.isVisible('#remMsg')), 'locked: the strip, no message');
    assert.ok(await page.isDisabled('#remDone') && await page.isVisible('#remLockHint'), 'Unlock to dismiss');
    await page.close();
    // Add → Reminder (1.4.19, the owner's design): one panel of a fixed size: In / At, a time box (hours and minutes;
    // Settings can add seconds), a message, Repeat (week days) or the day (its own calendar), a sound, hiding. Set saves it
    // with its message, the panel closes, and a chip at the bottom of the note shows it; the chip opens it again
    page = await nu.open({ html: '<div>x</div>', settings: S }, 380, 620, catchRemind);
    assert.ok(!(await page.isVisible('#remBar')), 'nothing rings: no strip');
    assert.ok(!(await page.isVisible('#remChip')), 'no reminder: no chip');
    await nu.press(page, '#btnInsert');
    await page.click('#insert [data-act="remind"]');
    await page.waitForTimeout(80);
    assert.ok(await page.isVisible('#remPop'), 'the panel opens');
    assert.equal(await page.textContent('#remPop .rm-hd b'), 'New reminder', 'straight to a new one');
    assert.equal(await page.getAttribute('#remPop .rm-mode button.on', 'data-mode'), 'in', '1.4.38: a new one starts on In');
    await page.click('#remPop .rm-mode [data-mode="at"]');
    assert.equal(await page.locator('#remPop .rm-frame input').count(), 2, 'hours and minutes');
    // nothing moves: In, At, Repeat, and the calendar keep the panel and its rows where they are
    const where = () => page.evaluate(() => ['.rmd', '.rm-mode', '.rm-frame', '.rm-row textarea', '.rm-save'].map((s) => {
      const e = document.querySelector('#remPop ' + s); if (!e) return null; const b = e.getBoundingClientRect(); return [b.x, b.y, b.width, b.height].map(Math.round).join(',');
    }));
    const atPlace = await where();
    await page.click('#remPop .rm-mode [data-mode="in"]');
    assert.deepEqual(await where(), atPlace, 'In: nothing moves');
    assert.ok(await page.evaluate(() => document.querySelector('#remPop .rm-repeat').classList.contains('rm-off')), 'In: Repeat and the day fade, they stay');
    await page.click('#remPop .rm-mode [data-mode="at"]');
    await page.click('#remPop .rm-repeat');
    assert.deepEqual(await where(), atPlace, 'Repeat: the week days take the day’s row');
    assert.equal(await page.locator('#remPop .rm-days button').count(), 7);
    await page.click('#remPop .rm-repeat');
    const panelSize = await page.evaluate(() => { const b = document.querySelector('#remPop').getBoundingClientRect(); return [b.y, b.height].map(Math.round).join(','); });
    assert.match(await page.textContent('#remPop .rm-day span'), /^\w{3} \d{1,2} \w{3}( \d{4})? \((Today|Tomorrow)\)$/, 'the day: its date, and how far (1.4.20)');
    assert.ok(!(await page.$('#remPop .rm-hide')), 'Settings → Hiding notes is off: no Hide the note');
    await page.click('#remPop .rm-day');
    assert.equal((await page.textContent('#remPop .rm-back')).trim(), 'Back', 'the calendar, in the same box: its header is Back');
    assert.equal(await page.evaluate(() => { const b = document.querySelector('#remPop').getBoundingClientRect(); return [b.y, b.height].map(Math.round).join(','); }), panelSize);
    assert.equal(await page.locator('#remPop .rm-grid.d button').count(), 42, 'always six weeks');
    assert.equal(await page.evaluate(() => { const r = document.querySelector('#remPop .rmd'); return r.scrollHeight - r.clientHeight; }), 0, 'the calendar fits');
    const tops = await page.evaluate(() => ['.rm-dtype', '.rm-quick', '.rm-multi', '.rm-dphd', '.rm-grid'].map((s) => Math.round(document.querySelector('#remPop ' + s).getBoundingClientRect().top)));
    assert.deepEqual([...tops].sort((x, y) => x - y), tops, '1.4.38: a typed date, Today / Tomorrow, Several days, then the calendar');
    await page.click('#remPop .rm-ttl');
    assert.equal(await page.locator('#remPop .rm-grid.m button').count(), 12, 'the month: the months');
    await page.click('#remPop .rm-ttl');
    assert.equal(await page.textContent('#remPop .rm-grid.y button.now'), String(new Date().getFullYear()), 'the year: the years, from this one');
    await page.click('#remPop .rm-back svg');
    assert.equal(await page.textContent('#remPop .rm-hd b'), 'New reminder', 'Back (its arrow too) goes back');
    // 1.4.39: the date box is written out already, its marks fixed; a click picks a whole number and only digits go in; a full
    // number takes the date and moves on; Today / Tomorrow pick the day and stay on the calendar (Back goes back)
    const ahead = new Date(Date.now() + 10 * 864e5);
    const tmr = new Date(Date.now() + 864e5);
    await page.click('#remPop .rm-day');
    const boxText = () => page.evaluate(() => [...document.querySelectorAll('#remPop .rm-dtype .rm-dseg')].map((i) => i.value).join('|'));
    const segOf = (c) => `#remPop .rm-dseg.${c}`;
    const now0 = new Date();
    assert.equal(await page.inputValue(segOf('y')), String(now0.getFullYear()), 'written out already');
    assert.ok(await page.evaluate(() => document.querySelectorAll('#remPop .rm-dtype .rm-dsep').length === 2), 'two fixed marks');
    assert.ok(await page.evaluate(() => { const b = document.querySelector('#remPop .rm-dtype').getBoundingClientRect(); const q = document.querySelector('#remPop .rm-quick').getBoundingClientRect(); return b.width < q.width * 0.6 && Math.abs((b.left + b.right) - (q.left + q.right)) < 4; }), '1.4.40: as wide as its numbers, centred');
    await page.click('#remPop .rm-tomorrow');
    assert.equal(await page.textContent('#remPop .rm-hd .rm-back'), 'Back', 'Tomorrow stays on the calendar');
    assert.equal(await page.inputValue(segOf('d')), String(tmr.getDate()).padStart(2, '0'), 'Tomorrow writes the date');
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#remPop .rm-grid button.sel')].map((b) => b.textContent)), [String(tmr.getDate())], 'and marks it on the calendar');
    assert.ok(await page.evaluate(() => document.querySelector('#remPop .rm-tomorrow').classList.contains('on')), 'Tomorrow is on');
    // a click picks the whole day; letters and marks don't go in
    await page.click(segOf('d'));
    assert.ok(await page.evaluate(() => { const i = document.activeElement; return i.classList.contains('d') && i.selectionStart === 0 && i.selectionEnd === i.value.length; }), 'a click picks the whole number');
    await page.keyboard.type('a/');
    assert.equal(await page.inputValue(segOf('d')), String(tmr.getDate()).padStart(2, '0'), 'no letters, no marks');
    // 31 February can't be: red, nothing changes
    const before = await boxText();
    await page.fill(segOf('m'), '02');
    await page.fill(segOf('d'), '31');
    assert.ok(await page.evaluate(() => document.querySelector('#remPop .rm-dtype').classList.contains('bad')), 'no 31 February: red');
    // a whole date typed, number by number: it is picked on the calendar, the focus moving on
    await page.click(segOf('y'));
    await page.keyboard.type(String(ahead.getFullYear()));
    await page.click(segOf('m'));
    await page.keyboard.type(String(ahead.getMonth() + 1).padStart(2, '0'));
    await page.click(segOf('d'));
    await page.keyboard.type(String(ahead.getDate()).padStart(2, '0'));
    assert.equal(await page.textContent('#remPop .rm-hd .rm-back'), 'Back', 'typing stays on the calendar');
    assert.equal(await page.inputValue(segOf('d')), String(ahead.getDate()).padStart(2, '0'), 'the typed day stays written');
    assert.ok(await page.evaluate(() => document.activeElement && document.activeElement.classList.contains('rm-dseg')), 'the focus stays in the box');
    assert.notEqual(await boxText(), before);
    await page.click('#remPop .rm-back');
    assert.match(await page.textContent('#remPop .rm-day span'), /\(in 10 days\)$/, 'the typed day');
    await page.click('#remPop .rm-day');
    await page.click('#remPop .rm-today');
    assert.equal(await page.textContent('#remPop .rm-hd .rm-back'), 'Back', 'Today stays on the calendar');
    await page.click('#remPop .rm-back');
    assert.match(await page.textContent('#remPop .rm-day span'), /\((Today|Tomorrow)\)$/, 'Today');
    // 1.4.20: a click between the digits picks the number; 7 then 5 is 07:05 (7 can't start an hour: on to the minutes)
    const hb = await page.locator('#remPop .rm-frame input[data-k="atH"]').boundingBox();
    await page.mouse.click(hb.x + hb.width / 2, hb.y + hb.height / 2);
    await page.keyboard.type('75');
    assert.deepEqual([await page.inputValue('#remPop [data-k="atH"]'), await page.inputValue('#remPop [data-k="atM"]')], ['07', '5'], 'typed over, on to the minutes');
    await page.keyboard.type('8');
    assert.equal(await page.inputValue('#remPop [data-k="atM"]'), '58', 'the minutes: two digits');
    await page.keyboard.type('3');
    assert.equal(await page.inputValue('#remPop [data-k="atM"]'), '3', 'a full box starts again (it never just stops)');
    await page.click('#remPop .rm-mode [data-mode="in"]');
    await page.fill('#remPop [data-k="inH"]', '00'); await page.fill('#remPop [data-k="inM"]', '00');
    assert.equal(await page.textContent('#remPop .rm-when'), 'Choose how long.', 'In at 0: a hint');
    assert.ok(await page.evaluate(() => document.querySelector('#remPop .rm-when').classList.contains('wait')) && await page.isDisabled('#remPop .rm-save'), 'not an error; nothing to set yet');
    await page.click('#remPop .rm-mode [data-mode="at"]');
    // 09:30 with a message: today if it's still ahead, else tomorrow
    await page.fill('#remPop .rm-frame input[data-k="atH"]', '09');
    await page.fill('#remPop .rm-frame input[data-k="atM"]', '30');
    await page.fill('#remPop .rm-row textarea', 'Water the plants');
    await page.click('#remPop .rm-save');
    await page.waitForTimeout(80);
    let sent = await page.evaluate(() => window.__rem.filter((x) => x[0] === 'set').pop());
    const d = new Date(sent[1][0].start);
    assert.ok(d.getHours() === 9 && d.getMinutes() === 30 && sent[1][0].start > Date.now() && sent[1][0].start - Date.now() < 864e5, 'the next 09:30');
    assert.equal(sent[1][0].repeat, null);
    assert.deepEqual(Object.values(sent[2]), ['Water the plants'], 'with its message');
    assert.ok(!(await page.isVisible('#remPop')), 'Set closes the panel');
    assert.match(await page.textContent('#remChip'), /(Today|Tomorrow) 09:30/, 'the chip shows it');
    // the chip opens it; a repeat on Mondays and Fridays
    await page.click('#remChip');
    assert.equal(await page.textContent('#remPop .rm-hd b'), 'Edit reminder');
    assert.equal(await page.inputValue('#remPop .rm-row textarea'), 'Water the plants');
    await page.click('#remPop .rm-repeat');
    const isOn = (x) => page.evaluate((k) => document.querySelector(`#remPop .rm-days [data-d="${k}"]`).classList.contains('on'), x);
    for (const x of [1, 5]) if (!(await isOn(x))) await page.click(`#remPop .rm-days [data-d="${x}"]`); // each click draws the row again
    for (const x of [0, 2, 3, 4, 6]) if (await isOn(x)) await page.click(`#remPop .rm-days [data-d="${x}"]`);
    const on = await page.$$eval('#remPop .rm-days button.on', (bs) => bs.map((b) => Number(b.dataset.d)));
    assert.deepEqual(on, [1, 5], 'Monday and Friday');
    await page.click('#remPop .rm-save');
    await page.waitForTimeout(80);
    sent = await page.evaluate(() => window.__rem.filter((x) => x[0] === 'set').pop());
    assert.equal(sent[1].length, 1, 'changed, not added');
    assert.deepEqual(sent[1][0].repeat, { k: 'week', days: on.sort() }, 'the week days');
    assert.ok([0, 1, 2, 3, 4, 5, 6].filter((x) => on.includes(x)).includes(new Date(sent[1][0].start).getDay()) && sent[1][0].start > Date.now(), 'it starts on its first day from now');
    await page.close();
    // several days: one reminder each, the same time and message; Settings → Show seconds: a third box
    page = await nu.open({ html: '<div>x</div>', settings: { ...S, remindSeconds: true, remindAutoNext: false, remindHide: true } }, 380, 620, catchRemind);
    await nu.press(page, '#btnInsert');
    await page.click('#insert [data-act="remind"]');
    await page.waitForTimeout(80);
    await page.click('#remPop .rm-mode [data-mode="at"]');
    assert.equal(await page.locator('#remPop .rm-frame input').count(), 3, 'seconds too');
    await page.click('#remPop [data-k="atH"]');
    await page.keyboard.type('11');
    assert.equal(await page.evaluate(() => document.activeElement.dataset.k), 'atH', 'Settings → Jump to the next box off: it stays');
    assert.ok(await page.isVisible('#remPop .rm-hide'), 'Settings → Hiding notes on: Hide the note');
    assert.equal(await page.evaluate(() => { const r = document.querySelector('#remPop .rmd'); return r.scrollHeight - r.clientHeight; }), 0, 'it fits, that row too');
    await page.click('#remPop .rm-day');
    await page.click('#remPop .rm-multi');
    await page.click('#remPop .rm-dphd .rm-ib[title="Next"]');
    await page.click('#remPop .rm-grid.d button:not(.other):not(.past) >> nth=2'); // each click draws the month again
    await page.click('#remPop .rm-grid.d button:not(.other):not(.past) >> nth=9');
    await page.click('#remPop .rm-done');
    assert.match(await page.textContent('#remPop .rm-day span'), /^2 days: /);
    await page.fill('#remPop .rm-row textarea', 'Pay the bills');
    await page.click('#remPop .rm-save');
    await page.waitForTimeout(80);
    sent = await page.evaluate(() => window.__rem.filter((x) => x[0] === 'set').pop());
    assert.equal(sent[1].length, 2, 'two reminders');
    assert.deepEqual(Object.values(sent[2]), ['Pay the bills', 'Pay the bills']);
    assert.equal(new Set(sent[1].map((r) => new Date(r.start).toTimeString().slice(0, 8))).size, 1, 'the same time');
    await page.close();
    // 1.4.41: Surprise, the small button before Set reminder: lit when on, Set surprise; it sends surprise and never hide
    // (main keeps it from every window until it goes off: reminders.test.js)
    page = await nu.open({ html: '<div>x</div>', settings: { ...S, remindHide: true } }, 380, 620, catchRemind);
    await nu.press(page, '#btnInsert');
    await page.click('#insert [data-act="remind"]');
    await page.waitForTimeout(80);
    await page.click('#remPop [data-k="inM"]');
    await page.keyboard.type('30');
    await page.click('#remPop .rm-hide');
    assert.equal(await page.getAttribute('#remPop .rm-gift', 'aria-pressed'), 'false', 'off at first');
    // 1.4.42: turning it on asks first (No and Esc: still off; Yes: on, a short warning above the gift)
    await page.click('#remPop .rm-gift');
    assert.ok(await page.isVisible('#remPop .rm-ask'), 'it asks');
    await page.click('#remPop .rm-ask .no');
    assert.ok(!(await page.isVisible('#remPop .rm-ask')) && await page.getAttribute('#remPop .rm-gift', 'aria-pressed') === 'false', 'No: still off');
    await page.click('#remPop .rm-gift');
    await page.keyboard.press('Escape');
    assert.ok(await page.isVisible('#remPop .rmd'), 'Esc closes only the question');
    assert.ok(!(await page.isVisible('#remPop .rm-ask')) && await page.getAttribute('#remPop .rm-gift', 'aria-pressed') === 'false', 'Esc: still off');
    await page.click('#remPop .rm-gift');
    await page.click('#remPop .rm-ask .yes');
    assert.ok(await page.evaluate(() => document.querySelector('#remPop .rm-gift').classList.contains('on')), 'lit');
    assert.match(await page.textContent('#remPop .rm-warn'), /won’t see this reminder/, 'the warning');
    assert.equal((await page.textContent('#remPop .rm-save')).trim(), 'Set surprise');
    assert.ok(await page.evaluate(() => document.querySelector('#remPop .rm-hide').classList.contains('rm-off')), 'Hide the note fades: a surprise doesn’t hide it');
    assert.equal(await page.evaluate(() => { const r = document.querySelector('#remPop .rmd'); return r.scrollHeight - r.clientHeight; }), 0, 'it fits');
    await page.click('#remPop .rm-save');
    await page.waitForTimeout(80);
    sent = await page.evaluate(() => window.__rem.filter((x) => x[0] === 'set').pop());
    assert.equal(sent[1].length, 1);
    assert.ok(sent[1][0].surprise === true && sent[1][0].hide === false, 'surprise, not hidden');
    await page.close();
    // a repeat as it was (only its message changed) keeps its start, so main keeps it as it is; one that isn't week days
    // (every month) shows as words and stays
    const start = Date.now() - 20 * 864e5;
    const mon = { id: 'mon01', start, at: Date.now() + 5 * 864e5, repeat: { k: 'month', until: null, times: null }, sound: null, hide: false, unlock: false, target: 'note', firing: false, firedAt: null, late: false, snooze: null, count: 3 };
    page = await nu.open({ html: '<div>x</div>', lockedBy: 'note', reminders: [mon], remindMsg: {}, settings: S }, 380, 660, catchRemind);
    assert.match(await page.textContent('#remChip'), /^\D*\w/, 'the chip');
    await page.click('#remChip');
    assert.match(await page.textContent('#remPop .rm-other'), /Every month on the/, 'every month, in words');
    assert.ok(await page.isVisible('#remPop .rm-unlock'), 'a locked note: Unlock to dismiss');
    assert.equal(await page.evaluate(() => document.querySelector('#remPop').style.getPropertyValue('--rm-h')), '490px', 'one row more (1.4.20: the panel says its height)');
    assert.equal(await page.evaluate(() => { const r = document.querySelector('#remPop .rmd'); return r.scrollHeight - r.clientHeight; }), 0, 'it fits');
    await page.fill('#remPop .rm-row textarea', 'Rent');
    await page.click('#remPop .rm-save');
    await page.waitForTimeout(80);
    sent = await page.evaluate(() => window.__rem.filter((x) => x[0] === 'set').pop());
    assert.equal(sent[1][0].start, start, 'its start stays');
    assert.deepEqual(sent[1][0].repeat, mon.repeat, 'and its repeat');
    assert.deepEqual(sent[2], { mon01: 'Rent' });
    assert.deepEqual(page.errors, []);
    await page.close();
  }

  // ---- 1.4.47: a small note: the panel scrolls, and "More" shows at its bottom while there is more below (a click goes
  // down); at the end it goes. It takes no room: the rows stay where they are.
  {
    const page = await nu.open({ html: '<div>x</div>', settings: { appTheme: 'cream', remindSound: 'none' } }, 260, 220);
    await nu.press(page, '#btnInsert');
    await page.click('#insert [data-act="remind"]');
    await page.waitForTimeout(150);
    const moreOn = () => page.evaluate(() => { const r = document.querySelector('#remPop .rmd'); return r.classList.contains('more-below') && getComputedStyle(r.querySelector('.rm-more')).opacity === '1'; });
    const rowsAt = () => page.$$eval('#remPop .rm-view > *', (xs) => xs.map((x) => Math.round(x.offsetTop)).join());
    assert.ok(await moreOn(), 'more below: "More" shows');
    assert.equal(await page.evaluate(() => document.querySelector('#remPop .rmd').lastElementChild.className), 'rm-more', 'after the rows');
    const rows = await rowsAt();
    await page.evaluate(() => document.querySelector('#remPop .rm-more').classList.add('x')); // (no change of layout)
    assert.equal(await rowsAt(), rows);
    await page.click('#remPop .rm-more button');
    await page.waitForTimeout(500);
    assert.ok(await page.evaluate(() => document.querySelector('#remPop .rmd').scrollTop > 0), 'a click goes down');
    await page.evaluate(() => { const r = document.querySelector('#remPop .rmd'); r.scrollTop = r.scrollHeight; });
    await page.waitForTimeout(100);
    assert.ok(!(await moreOn()), 'at the end it goes');
    await page.close();
  }
  {
    const page = await nu.open({ html: '<div>x</div>', settings: { appTheme: 'cream', remindSound: 'none' } }, 380, 660);
    await nu.press(page, '#btnInsert');
    await page.click('#insert [data-act="remind"]');
    await page.waitForTimeout(150);
    assert.ok(!(await page.evaluate(() => document.querySelector('#remPop .rmd').classList.contains('more-below'))), 'a big note: it all shows, no "More"');
    await page.close();
  }

  // ---- 1.4.55: the pop-up of the reminders of their own (src/ring.html; main's side: reminders.test.js): one card each,
  // "Missed …" when late, the message, Snooze 10 min (the arrow: other times), Done; a locked one shows no message and a
  // PIN box (a wrong PIN says so; Snooze / Done still work); the window is told how tall it is; nothing goes wrong
  {
    const page = await nu.browser.newPage({ viewport: { width: 344, height: 600 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const now = Date.now();
    await page.addInitScript((t) => {
      window.__calls = [];
      const items = [
        { id: 'solo1', start: t - 2 * 3600e3, at: t - 2 * 3600e3, repeat: null, firing: true, firedAt: t - 2 * 3600e3, late: true, msg: 'Call the dentist', locked: false, sealed: false },
        { id: 'solo2', start: t, at: t + 864e5, repeat: { k: 'day' }, firing: true, firedAt: t, late: false, msg: '', locked: true, sealed: true },
      ];
      let listen = null;
      window.sticky = {
        touch: () => {},
        ring: {
          get: () => Promise.resolve({ items, settings: { remindSound: 'none', remindVolume: 0.5, lockKind: 'pin' }, play: ['solo2'] }),
          act: (...a) => { window.__calls.push(['act', ...a]); return Promise.resolve(true); },
          unlock: (pw) => {
            window.__calls.push(['unlock', pw]);
            if (pw !== '2580') return Promise.resolve(false);
            setTimeout(() => listen({ items: [items[0], { ...items[1], msg: 'bank code', sealed: false }], settings: { lockKind: 'pin' }, play: [] }), 10);
            return Promise.resolve(true);
          },
          size: (h) => window.__calls.push(['size', h]),
          onList: (cb) => { listen = cb; },
        },
      };
    }, now);
    await page.goto('file://' + require('path').join(__dirname, '..', 'src', 'ring.html'));
    await page.waitForSelector('.rg[data-id="solo2"]');
    assert.deepEqual(await page.$$eval('.rg', (cs) => cs.map((c) => c.dataset.id)), ['solo1', 'solo2'], 'one card each');
    assert.match(await page.textContent('.rg[data-id="solo1"] .rg-hd b'), /^Missed /, 'late: "Missed …"');
    assert.equal(await page.textContent('.rg[data-id="solo1"] .rg-msg'), 'Call the dentist');
    assert.match(await page.textContent('.rg[data-id="solo2"] .rg-hd small'), /Every day/, 'its repeat');
    assert.match(await page.textContent('.rg[data-id="solo2"] .rg-lock'), /Locked reminder/, 'a locked one: no message');
    assert.ok(await page.evaluate(() => document.querySelector('.rg[data-id="solo2"]').classList.contains('wobble')), 'the one that just went off wobbles');
    assert.ok((await page.evaluate(() => window.__calls)).some(([k, h]) => k === 'size' && h > 150), 'main hears how tall it is');
    await page.fill('.rg[data-id="solo2"] .rg-pin input', '1111');
    await page.press('.rg[data-id="solo2"] .rg-pin input', 'Enter');
    await page.waitForSelector('.rg-err');
    assert.equal(await page.textContent('.rg-err'), 'Wrong PIN');
    await page.fill('.rg[data-id="solo2"] .rg-pin input', '2580');
    await page.click('.rg[data-id="solo2"] .rg-pin button');
    await page.waitForSelector('.rg[data-id="solo2"] .rg-msg');
    assert.equal(await page.textContent('.rg[data-id="solo2"] .rg-msg'), 'bank code', 'the right PIN: its message');
    await page.click('.rg[data-id="solo1"] .rgb.more');
    assert.ok(await page.isVisible('.rg[data-id="solo1"] .rg-menu'), 'the arrow: other times');
    await page.click('.rg[data-id="solo1"] .rg-menu [data-m="tomorrow"]');
    await page.click('.rg[data-id="solo2"] .rgb.done');
    await page.click('.rg[data-id="solo1"] .rgb.snooze');
    const acts = (await page.evaluate(() => window.__calls)).filter((c) => c[0] === 'act');
    assert.deepEqual(acts, [['act', 'solo1', 'snooze', 'tomorrow'], ['act', 'solo2', 'done', undefined], ['act', 'solo1', 'snooze', 10]]);
    assert.deepEqual(errors, [], 'no errors in the pop-up');
    await page.close();
  }

  // ---- 1.4.71: the panel moves like the other pop-ups: by its grip inside the note (kept for next time, a double-click puts
  // it back), and out of the note into a window of its own (kind 'rem'; on a rolled-up note it opens there), whole there
  {
    const catchMain = () => {
      const old = window.sticky;
      window.__main = [];
      const ink = { show: (s) => { window.__main.push(['show', s]); }, hide: (b) => { window.__main.push(['hide', b]); }, drag() {}, size() {}, drop: () => Promise.resolve(null), onOver() {} };
      window.sticky = new Proxy({}, { get: (t, k) => (k === 'ink' ? ink : old[k]) });
    };
    const S = { appTheme: 'cream', remindSound: 'none' };
    let page = await nu.open({ html: '<div>x</div>', settings: S }, 380, 620, catchMain);
    await page.evaluate(() => window.COSMO_NOTE_KIT.openRemind('new'));
    await page.waitForTimeout(150);
    // (offsets: the pop-in animation scales its box for a moment)
    const box = () => page.evaluate(() => { const b = document.querySelector('#remPop'); return { x: b.offsetLeft, y: b.offsetTop, w: b.offsetWidth, h: b.offsetHeight }; });
    const at0 = await box();
    assert.equal(await page.evaluate(() => { const r = document.querySelector('#remPop .rmd'); return r.scrollHeight - r.clientHeight; }), 0, 'the grip takes no room from the panel');
    const g = await page.locator('#remPop > .igrip').boundingBox();
    await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2);
    await page.mouse.down();
    await page.mouse.move(g.x + g.width / 2 - 20, g.y + g.height / 2 - 60, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(80);
    const at1 = await box();
    assert.ok(Math.abs(at1.x - (at0.x - 20)) <= 1 && Math.abs(at1.y - (at0.y - 60)) <= 1 && at1.w === at0.w && at1.h === at0.h, `dragged by its grip, same size (${JSON.stringify([at0, at1])})`);
    assert.ok(await page.evaluate(() => !!localStorage.getItem('remPopPos')), 'its place is kept for next time');
    await page.evaluate(() => document.querySelector('#remPop .rm-hd .rm-ib:last-child').click());
    await page.evaluate(() => window.COSMO_NOTE_KIT.openRemind('new'));
    await page.waitForTimeout(150);
    assert.deepEqual(await box(), at1, 'it opens there again');
    await page.dblclick('#remPop > .igrip');
    await page.waitForTimeout(80);
    assert.deepEqual(await box(), at0, 'a double-click on the grip puts it back');
    await page.close();
    // a rolled-up note: in a window of its own, whole, and it works there
    page = await nu.open({ html: '<div>x</div>', title: 'Rolled', rolled: true, settings: S }, 360, 34, catchMain);
    page.pops = []; page.on('popup', (x) => page.pops.push(x));
    await page.evaluate(() => window.COSMO_NOTE_KIT.openRemind('new'));
    await page.waitForFunction(() => window.__main.some(([w, s]) => w === 'show' && s.bar === 'rem'));
    let win = null;
    for (let i = 0; i < 80 && !win; i++) {
      for (const x of page.pops) if (!x.isClosed() && await x.evaluate(() => window.name).catch(() => '') === 'cosmoRemBar') win = x;
      if (!win) await new Promise((r) => setTimeout(r, 25));
    }
    assert.ok(win, 'in a window of its own');
    await win.waitForTimeout(150);
    const shown = (await page.evaluate(() => window.__main)).filter(([w, s]) => w === 'show' && s.bar === 'rem').pop()[1];
    const want = await win.evaluate(() => { const p = document.querySelector('#remPop'); return { w: p.offsetWidth, h: p.offsetHeight, rm: parseFloat(p.style.getPropertyValue('--rm-h')) }; });
    assert.ok(want.w === 340 && want.h === want.rm + 12, `whole there: its own size, not the note's (${JSON.stringify(want)})`);
    assert.equal(await win.evaluate(() => { const r = document.querySelector('#remPop .rmd'); return r.scrollHeight - r.clientHeight; }), 0, 'nothing to scroll');
    assert.ok(shown.w - shown.inset.l - shown.inset.r === want.w && shown.h - shown.inset.t - shown.inset.b === want.h, `its window has the panel's size (${JSON.stringify(shown)})`);
    await win.evaluate(() => document.querySelector('#remPop .rm-mode [data-mode="at"]').click());
    assert.equal(await win.evaluate(() => document.querySelector('#remPop .rm-mode button.on').dataset.mode), 'at', 'its buttons work there');
    await page.close();
  }

  await nu.done(); // (fails on any error in a page)
  console.log('ok');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
