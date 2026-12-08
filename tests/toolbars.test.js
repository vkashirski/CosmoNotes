'use strict';
// The drawing and text toolbars outside the note (main/ink-geometry.js): each in a small window of its own, stuck to a
// side of the note when dropped within 12 px of it (and following the note), loose further away, always on the screen,
// hidden while the note is rolled up, on top with a pinned note, and back inside when dropped on the note. 1.4.65: the
// pop-ups (Note settings…) show on a rolled-up note, nothing dropped on one goes in, and main tells the note while letting go
// would put one back inside (ink:over, the drop hint).
const assert = require('assert');
const app = require('./helpers/app');

(async () => {
  const { H, L, E, ev } = await app.start();
  const w = app.noteWins()[0];
  const barWin = (frameName) => {
    const child = new E.BrowserWindow(w.webContents.openHandler({ url: 'about:blank', frameName }).overrideBrowserWindowOptions);
    w.webContents.emit('did-create-window', child, { frameName });
    return child;
  };

  // ---- one drawing toolbar window per note
  const child = barWin('cosmoInkBar');
  assert.equal(w.inkWin, child); assert.equal(child.parent, w);
  const extra = barWin('cosmoInkBar');
  assert.ok(extra.destroyed, 'only one toolbar window per note');

  // ---- sticking to a side: only within 12 px of the note's edge (1.1.20 / 1.1.22), on either side of it
  w.setBounds({ x: 400, y: 300, width: 340, height: 300 });
  const size = { w: 308, h: 176, inset: { l: 6, t: 8, r: 12, b: 14 } };
  const dragAt = (gap) => { L['ink:drag'](ev(w), { x: 740 + gap - 6, y: 320 - 8, px: 800, py: 340, ...size }); return w.inkState.mode; };
  assert.equal(dragAt(11), 'dock', '11 px away: sticks');
  assert.equal(dragAt(13), 'free', '13 px away: stays loose');
  assert.equal(dragAt(-11), 'dock', 'over the edge by 11 px: sticks');
  assert.equal(dragAt(-13), 'free', 'over the edge by more: loose (no longer up to half its width)');
  L['ink:drag'](ev(w), { x: 400 + 340 + 10 - 6, y: 320 - 8, px: 800, py: 340, ...size });
  assert.equal(w.inkState.mode, 'dock'); assert.equal(w.inkState.side, 'right');
  assert.ok(child.visible, 'shown');
  assert.equal(child.bounds.x, 400 + 340 + 4 - 6, 'right next to the note (4 px gap)');
  assert.equal(child.bounds.y, 320 - 8, 'at the height it was dropped');
  // the note moves: the toolbar goes with it; the note gets shorter: it stays along its side
  w.setPosition(100, 200);
  assert.equal(child.bounds.x, 100 + 340 + 4 - 6); assert.equal(child.bounds.y, 220 - 8);
  w.setSize(340, 150);
  assert.ok(child.bounds.y + 8 >= 200, 'still level with the note');
  // the top, the left
  L['ink:drag'](ev(w), { x: 120 - 6, y: 200 - 10 - 154 - 8, px: 200, py: 150, ...size });
  assert.equal(w.inkState.side, 'top');
  assert.equal(child.bounds.y + 8 + 154, 200 - 4, 'just above the note');
  w.setPosition(600, 200);
  L['ink:drag'](ev(w), { x: 600 - 10 - 290, y: 210, px: 550, py: 230, ...size });
  assert.equal(w.inkState.side, 'left');
  assert.equal(child.bounds.x + 6 + 290, 600 - 4, 'just left of the note');
  // at the screen's left edge there's no room on the left: it comes over the note instead of off the screen
  w.setPosition(100, 200);
  assert.equal(child.bounds.x + 6, 0, 'kept on the screen');

  // ---- loose: stays where it was dropped, and on the screen
  L['ink:drag'](ev(w), { x: 1200, y: 600, px: 1300, py: 620, ...size });
  assert.equal(w.inkState.mode, 'free');
  let dropped = await H['ink:drop'](ev(w), { px: 1300, py: 620 });
  assert.deepEqual(dropped, { inside: false, state: { mode: 'free', dx: 1200 - 100, dy: 600 - 200 } }, '1.4.2: remembered from the note, not as a spot on the screen');
  w.setPosition(150, 220);
  assert.equal(child.bounds.x, 1200, 'a loose toolbar stays put');
  L['ink:drag'](ev(w), { x: 1900, y: 1000, px: 1950, py: 1030, ...size });
  assert.ok(child.bounds.x + 6 + 290 <= 1920 && child.bounds.y + 8 + 154 <= 1040, 'always on the screen');

  // ---- rolled up: hidden; pinned: on top too; shown again at a remembered place; dropped on the note: inside again
  L['ink:drag'](ev(w), { x: 150 + 340 + 2, y: 230, px: 600, py: 250, ...size });
  dropped = await H['ink:drop'](ev(w), { px: 600, py: 250 });
  assert.equal(dropped.state.mode, 'dock'); assert.equal(dropped.state.side, 'right');
  await H['note:update'](ev(w), { rolled: true });
  assert.equal(child.visible, false, 'hidden while rolled up');
  await H['note:update'](ev(w), { rolled: false });
  assert.equal(child.visible, true, 'back when unrolled');
  await H['note:update'](ev(w), { pinned: true });
  assert.equal(child.top, true, 'a pinned note’s toolbar is on top too');
  L['ink:hide'](ev(w));
  assert.equal(child.visible, false);
  L['ink:show'](ev(w), { mode: 'dock', side: 'bottom', off: 10, ...size });
  assert.equal(child.visible, true); assert.equal(child.bounds.y + 8, w.bounds.y + w.bounds.height + 4, 'under the note');
  dropped = await H['ink:drop'](ev(w), { px: w.bounds.x + 50, py: w.bounds.y + 50 });
  assert.equal(dropped.inside, true); assert.equal(child.visible, false);
  child.close();
  assert.equal(w.inkWin, null, 'its window closing forgets it');

  // ---- 1.4.2: two monitors. Opening at a remembered loose spot: that far from this note, on this note's monitor (it used
  // to be the same spot on the screen for every note, even on another monitor); stuck to a side at a monitor's edge: it
  // stays on the note's monitor
  E.__displays = [{ workArea: { x: 0, y: 0, width: 1920, height: 1040 } }, { workArea: { x: 1920, y: 0, width: 1920, height: 1040 } }];
  const loose = barWin('cosmoInkBar');
  w.setBounds({ x: 2400, y: 300, width: 340, height: 300 });
  L['ink:show'](ev(w), { mode: 'free', dx: 360, dy: 20, ...size });
  assert.deepEqual([loose.bounds.x, loose.bounds.y], [2400 + 360, 300 + 20], 'next to the note on the second monitor');
  w.setBounds({ x: 200, y: 300, width: 340, height: 300 });
  L['ink:show'](ev(w), { mode: 'free', dx: 360, dy: 20, ...size });
  assert.deepEqual([loose.bounds.x, loose.bounds.y], [200 + 360, 300 + 20], 'the same note on the first monitor: there');
  L['ink:show'](ev(w), { mode: 'free', x: 2500, y: 300, ...size });
  assert.ok(loose.bounds.x < 1920, 'an old screen spot (x, y) does not take it to the other monitor');
  w.setBounds({ x: 1920 - 340 - 20, y: 300, width: 340, height: 300 });
  L['ink:show'](ev(w), { mode: 'free', dx: 360, dy: 20, ...size });
  assert.ok(loose.bounds.x + 6 + 290 <= 1920, 'room only on the next monitor: it stays on the note\'s');
  L['ink:show'](ev(w), { mode: 'dock', side: 'right', off: 10, ...size });
  assert.ok(loose.bounds.x + 6 + 290 <= 1920, 'stuck to the right side at the monitor\'s edge: over the note, not on the next monitor');
  L['ink:drag'](ev(w), { x: 2600, y: 400, px: 2700, py: 420, ...size });
  assert.equal(loose.bounds.x, 2600, 'dragged loose, it can still go to the other monitor');
  L['ink:hide'](ev(w)); loose.close(); delete E.__displays;

  // ---- the text toolbar: its own window, the same rules, the drawing toolbar untouched (1.1.16)
  await H['note:update'](ev(w), { pinned: false });
  const inkChild = barWin('cosmoInkBar');
  const textChild = barWin('cosmoTextBar');
  assert.equal(w.textWin, textChild, 'both toolbars can have a window'); assert.equal(w.inkWin, inkChild); assert.ok(!textChild.destroyed && !inkChild.destroyed);
  delete w.inkState;
  w.setBounds({ x: 400, y: 300, width: 340, height: 300 });
  const tsize = { bar: 'text', w: 274, h: 190, inset: { l: 12, t: 8, r: 12, b: 14 } };
  L['ink:drag'](ev(w), { x: 400 - 4 - 250 - 12, y: 320 - 8, px: 200, py: 340, ...tsize });
  assert.equal(w.textState.mode, 'dock'); assert.equal(w.textState.side, 'left', 'the text toolbar sticks to the left side');
  assert.ok(textChild.visible); assert.ok(!inkChild.visible, 'the drawing toolbar is not touched');
  assert.equal(w.inkState, undefined);
  w.setBounds({ x: 500, y: 300, width: 340, height: 300 }); w.emit('move');
  assert.equal(textChild.bounds.x + 12 + 250 + 4, 500, 'it follows the note');
  await H['note:update'](ev(w), { rolled: true });
  assert.equal(textChild.visible, false, 'hidden while rolled up');
  await H['note:update'](ev(w), { rolled: false });
  assert.equal(textChild.visible, true);
  const tdrop = await H['ink:drop'](ev(w), { bar: 'text', px: 300, py: 340 });
  assert.equal(tdrop.inside, false); assert.deepEqual(tdrop.state, { mode: 'dock', side: 'left', off: 20 });
  L['ink:hide'](ev(w), 'text');
  assert.equal(textChild.visible, false); assert.equal(w.textOut, false);
  textChild.close();
  assert.equal(w.textWin, null); assert.equal(w.inkWin, inkChild, 'closing one leaves the other');
  // stuck to a side, it slides past the note's corners (it only has to keep touching the side)
  const tc2 = barWin('cosmoTextBar');
  w.setBounds({ x: 400, y: 300, width: 340, height: 300 }); w.emit('move');
  L['ink:drag'](ev(w), { x: 400 + 340 + 4 - 12, y: 300 + 300 - 60 - 8, px: 900, py: 560, ...tsize });
  assert.equal(w.textState.side, 'right');
  assert.ok(tc2.bounds.y + 8 + 168 > 300 + 300, 'it goes past the bottom corner instead of stopping there');
  L['ink:hide'](ev(w), 'text');

  // ---- 1.4.65: the pop-ups (Note settings…) show on a rolled-up note; the toolbars still hide. Dragging one back over the
  // note: main says when letting go puts it back inside (ink:over, the same rule as the drop); a rolled-up note keeps it out
  const msize = { bar: 'menu', w: 284, h: 300, inset: { l: 12, t: 8, r: 12, b: 14 } };
  const menuChild = barWin('cosmoMenuBar');
  w.setBounds({ x: 400, y: 300, width: 340, height: 300 }); w.emit('move');
  L['ink:show'](ev(w), { mode: 'dock', side: 'bottom', off: 80, ...msize });
  L['ink:drag'](ev(w), { x: 1200, y: 600, px: 1300, py: 620, ...size }); // the drawing toolbar outside too
  assert.ok(menuChild.visible && inkChild.visible);
  await H['note:update'](ev(w), { rolled: true });
  assert.equal(w.bounds.height, 34);
  assert.equal(menuChild.visible, true, 'Note settings outside stays while rolled up');
  assert.equal(inkChild.visible, false, 'a toolbar hides while rolled up');
  assert.equal(menuChild.bounds.y + 8, 300 + 34 + 4, 'stuck under the note, it follows it up');
  const overs = () => w.webContents.sentArgs.filter(([ch]) => ch === 'ink:over').map(([, d]) => d);
  w.webContents.sentArgs = [];
  L['ink:drag'](ev(w), { x: 450, y: 290, px: 500, py: 310, ...msize });
  assert.deepEqual(overs(), [], 'over a rolled-up note: no hint');
  dropped = await H['ink:drop'](ev(w), { bar: 'menu', px: 500, py: 310 });
  assert.equal(dropped.inside, false, 'dropped on a rolled-up note: it stays outside');
  assert.equal(menuChild.visible, true);
  L['ink:show'](ev(w), { bar: 'tags', mode: 'free', dx: 0, dy: 40, ...msize });
  await H['note:update'](ev(w), { rolled: false });
  assert.ok(menuChild.visible && inkChild.visible, 'unrolled: both show');
  w.webContents.sentArgs = [];
  L['ink:drag'](ev(w), { x: 450, y: 390, px: 500, py: 410, ...msize });
  L['ink:drag'](ev(w), { x: 460, y: 400, px: 510, py: 420, ...msize });
  assert.deepEqual(overs(), [{ bar: 'menu', on: true }], 'over the note: the hint shows (told once)');
  L['ink:drag'](ev(w), { x: 1200, y: 400, px: 1250, py: 420, ...msize });
  assert.deepEqual(overs().pop(), { bar: 'menu', on: false }, 'off the note: it goes');
  L['ink:drag'](ev(w), { x: 450, y: 390, px: 500, py: 410, ...msize });
  dropped = await H['ink:drop'](ev(w), { bar: 'menu', px: 500, py: 410 });
  assert.equal(dropped.inside, true); assert.deepEqual(overs().pop(), { bar: 'menu', on: false }, 'let go: the hint goes');
  assert.equal(menuChild.visible, false);
  L['ink:hide'](ev(w)); menuChild.close();
  console.log('ok');
  process.exit(0);
})();
