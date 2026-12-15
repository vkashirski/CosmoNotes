'use strict';
// Pictures in a note window (src/note/content.js "photos", menus-voice-ink.js the picture's right-click menu):
// - a GIF (1.4.54): right-click → Pause GIF stops it on its first frame (the class gif-stop, saved, so it stays paused;
//   the frame is shown by CSS from #gifStills, made from the picture's bytes, which main gives for a saved one), Play GIF
//   moves it again; one Undo step each; other pictures have no such line.
// - Copy image on a GIF (1.4.54): its still PNG and the GIF go to main; a paste of that PNG asks main for the GIF
//   (clip:gif) and the note gets the GIF; anything else main says no to pastes as it came.
// (Copy image of other pictures: note-ui.test.js.)
// - a picture with a link (content.js picLink): only the picture itself is the link; the empty line beside it and the
//   space above and under it are the note's text (a click there opens nothing and puts the caret there).
const assert = require('assert');

// a 4×3 GIF with two frames: red, then blue
const GIF64 = 'R0lGODlhBAADAIEAAP8AAAAAAAAAAAAAACH/C05FVFNDQVBFMi4wAwEAAAAh+QQACgAAACwAAAAABAADAAAICAABCBxIUGBAACH5BAEKAAEALAAAAAAEAAMAgQAA/wAAAAAAAAAAAAgIAAEIHEhQYEAAOw==';
const PNG64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==';

(async () => {
  const nu = await require('./helpers/note-ui')();
  // a stand-in main: the saved picture's bytes (att:image), Copy image (clip:image), the GIF it keeps (clip:gif), saving
  const init = `(() => {
    const base = window.sticky; const gif = Uint8Array.from(atob('${GIF64}'), (c) => c.charCodeAt(0));
    window.__m = { copied: null, saved: [], keep: null };
    window.sticky = new Proxy(base, { get: (t, k) => k === 'photoBytes' ? async (u) => (u === 'stickyfile://att/cat.gif' ? gif : null)
      : k === 'copyImage' ? async (png, g) => { window.__m.copied = { png: [...png.slice(0, 4)], gif: g ? [...g.slice(0, 6)] : null }; window.__m.keep = g || null; return true; }
      : k === 'clipGif' ? async () => window.__m.keep
      : k === 'saveAttachment' ? async (bytes, ext) => { window.__m.saved.push([ext, [...bytes.slice(0, 4)]]); return 'stickyfile://att/new.' + ext; }
      : t[k] });
  })()`;
  const ctxLabels = async (pg, sel) => {
    await pg.locator(sel).first().dispatchEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 40, clientY: 40 });
    await pg.waitForTimeout(50);
    return pg.evaluate(() => [...window.COSMO_NOTE_KIT.$('#ctx').querySelectorAll('button')].map((b) => b.textContent.trim()));
  };
  const pick = (pg, label) => pg.evaluate((l) => [...window.COSMO_NOTE_KIT.$('#ctx').querySelectorAll('button')].find((b) => b.textContent.includes(l)).click(), label);
  const still = (pg) => pg.evaluate(() => getComputedStyle(document.querySelector('#editor img')).content);
  const cls = (pg) => pg.evaluate(() => document.querySelector('#editor img').className);

  // ---- Pause GIF / Play GIF on a saved GIF (its bytes from main)
  {
    const pg = await nu.open({ html: '<p>a<img class="att-img" src="stickyfile://att/cat.gif">b</p>' }, 360, 320, init);
    assert.ok((await ctxLabels(pg, '#editor img')).includes('Pause GIF'), 'a GIF\'s menu has Pause GIF');
    await pick(pg, 'Pause GIF');
    await pg.waitForFunction(() => /blob:/.test(getComputedStyle(document.querySelector('#editor img')).content));
    assert.match(await cls(pg), /\bgif-stop\b/, 'paused: the class');
    assert.match(await still(pg), /^url\("blob:/, 'it shows a still frame');
    assert.equal(await pg.evaluate(async () => { const u = getComputedStyle(document.querySelector('#editor img')).content.slice(5, -2); const b = new Image(); b.src = u; await b.decode(); const c = new OffscreenCanvas(4, 3); const g = c.getContext('2d'); g.drawImage(b, 0, 0); return [...g.getImageData(1, 1, 1, 1).data].join(','); }), '255,0,0,255', 'its first frame (red)');
    await pg.waitForTimeout(450);
    assert.ok((await pg.updates()).some((u) => /gif-stop/.test(u.html || '')), 'saved paused');
    assert.ok(!/gifStills|blob:/.test((await pg.updates()).map((u) => u.html || '').join('')), 'nothing else goes into the note');
    assert.ok((await ctxLabels(pg, '#editor img')).includes('Play GIF'), 'paused: Play GIF');
    await pick(pg, 'Play GIF');
    await pg.waitForTimeout(60);
    assert.ok(!/gif-stop/.test(await cls(pg)), 'moving again');
    assert.equal(await still(pg), 'normal', 'no still frame');
    await pg.click('#editor p'); await pg.keyboard.press('Control+z'); await pg.waitForTimeout(80);
    assert.match(await cls(pg), /\bgif-stop\b/, 'Undo: paused again');
    assert.match(await still(pg), /^url\("blob:/, 'with its still frame');
    await pg.close();
  }
  // a note that opens with a paused GIF shows it paused; a GIF in the note as data: works too; a PNG has no Pause GIF
  {
    const pg = await nu.open({ html: `<p><img class="att-img gif-stop" src="data:image/gif;base64,${GIF64}"></p><p><img class="att-img" src="data:image/png;base64,${PNG64}"></p>` }, 360, 320, init);
    await pg.waitForFunction(() => /blob:/.test(getComputedStyle(document.querySelector('#editor img')).content));
    assert.ok(!(await ctxLabels(pg, '#editor p:nth-child(2) img')).some((l) => /GIF/.test(l)), 'not on a PNG');
    await pg.close();
  }

  // ---- Copy image on a GIF, pasted into a note: the GIF
  {
    const pg = await nu.open({ html: '<p>a<img class="att-img" src="stickyfile://att/cat.gif">b</p><p>c</p>' }, 360, 320, init);
    await ctxLabels(pg, '#editor img'); await pick(pg, 'Copy image');
    await pg.waitForFunction(() => window.__m.copied);
    const c = await pg.evaluate(() => window.__m.copied);
    assert.deepEqual(c.png, [0x89, 0x50, 0x4e, 0x47], 'a still PNG for the clipboard');
    assert.deepEqual(c.gif, [0x47, 0x49, 0x46, 0x38, 0x39, 0x61], 'and the GIF along with it');
    const paste = () => pg.evaluate((png64) => {
      const ed = document.getElementById('editor'); ed.focus();
      const r = document.createRange(); r.setStart(ed.querySelectorAll('p')[1].firstChild, 1); getSelection().removeAllRanges(); getSelection().addRange(r);
      const dt = new DataTransfer(); dt.items.add(new File([Uint8Array.from(atob(png64), (x) => x.charCodeAt(0))], 'image.png', { type: 'image/png' }));
      ed.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    }, PNG64);
    await paste(); await pg.waitForTimeout(120);
    assert.deepEqual(await pg.evaluate(() => window.__m.saved), [['gif', [0x47, 0x49, 0x46, 0x38]]], 'the note gets the GIF');
    assert.ok(await pg.evaluate(() => !!document.querySelector('#editor img[src="stickyfile://att/new.gif"]')), 'in the note');
    await pg.evaluate(() => { window.__m.keep = null; window.__m.saved = []; }); // something else copied since
    await paste(); await pg.waitForTimeout(120);
    assert.deepEqual(await pg.evaluate(() => window.__m.saved.map((x) => x[0])), ['png'], 'any other picture pastes as it came');
    await pg.close();
  }
  // ---- a linked picture: the link is only as big as the picture (a photo and a drawing)
  for (const cls of ['att-img', 'att-drawing']) {
    const opened = `(() => { const base = window.sticky; window.__opened = [];
      window.sticky = new Proxy(base, { get: (t, k) => k === 'openExternal' ? async (u) => { window.__opened.push(u); } : t[k] }); })()`;
    const pg = await nu.open({ html: `<p>a</p><p><a href="https://example.test/"><img class="${cls}" width="100" height="60" src="data:image/png;base64,${PNG64}"></a></p><p>b</p>` }, 360, 320, opened);
    const box = await pg.evaluate(() => { const r = document.querySelector('#editor img').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
    const at = (x, y) => pg.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e.tagName === 'IMG' ? 'IMG' : e.closest('a') ? 'link' : e.tagName; }, [x, y]);
    assert.equal(await at(box.x + box.w / 2, box.y + box.h / 2), 'IMG', `${cls}: the picture is under the mouse`);
    assert.notEqual(await at(box.x + box.w + 40, box.y + box.h / 2), 'link', `${cls}: beside the picture is not the link`);
    assert.notEqual(await at(box.x + box.w / 2, box.y - 2), 'link', `${cls}: above the picture is not the link`);
    assert.notEqual(await at(box.x + box.w / 2, box.y + box.h + 2), 'link', `${cls}: under the picture is not the link`);
    await pg.mouse.click(box.x + box.w + 40, box.y + box.h / 2); await pg.waitForTimeout(60);
    assert.deepEqual(await pg.evaluate(() => window.__opened), [], `${cls}: a click beside it opens nothing`);
    await pg.mouse.click(box.x + box.w / 2, box.y + box.h / 2); await pg.waitForTimeout(60);
    assert.deepEqual(await pg.evaluate(() => window.__opened), ['https://example.test/'], `${cls}: a click on it opens the link`);
    await pg.close();
  }
  await nu.done(); // (fails on any error in a page)
  console.log('ok');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
