'use strict';
// CosmoNotes note window, part 7 of 16: right-click menus, voice notes, drawing, photo resizing
// (src/note.js until 1.1.44; the parts load in order from note.html. How they share names: ai-context/splitting-code.md)
(() => {
  const K = window.COSMO_NOTE_KIT;
  const { V, api, $, $$, editor, body, esc, fmt, changed, saveNow, saveSel, insertNodes, closePops, openLinkForm, picLink,
    unlinkPic, openDesc, tableOp, copyPhoto, openPhoto, domStep, domRecord, isGif, toggleGif, openPop, paintFxPop,
    applyChecks, datesLines, duplicateNote, trashNote } = K;
  // defined in a later part:
  const zoomNow = K.later('zoomNow'), hasInk = K.later('hasInk'), needsResizeWarning = K.later('needsResizeWarning'),
    resizeWarning = K.later('resizeWarning'), toast = K.later('toast'), textWidth = K.later('textWidth'),
    transcribe = K.later('transcribe'), sttStop = K.later('sttStop'), sttCancel = K.later('sttCancel'), sttMic = K.later('sttMic'),
    sttAbortNow = K.later('sttAbortNow'), toggleLock = K.later('toggleLock'), tagsBlock = K.later('tagsBlock');
  // ================================================================ right-click menus
  // 1.4.18: one menu for the whole note, in the app's own look (#ctx, --pop-* colours): the right-click menus (pictures,
  // links, voice notes, tables, and the text's Cut / Copy / Paste / spelling / Add ▸ that main used to show as Windows'
  // menu) and a small note's » (top-bar.js). It opens in a see-through window of its own (barOut, kind 'more'), so it
  // shows whole on the smallest and on a rolled-up note; if that window can't open, inside the note. The keyboard stays in
  // the note: ↑ ↓ pick a line, Enter does it, → / ← open a sub-menu and close it, Esc or any other key closes it; so do a
  // click anywhere else (panels.js), the note losing the focus, and hideCtx().
  // 1.4.71 (the owner's wish): a sub-menu (Add ▸) opens beside its line, to the right, or to the left when there is no room
  // on the right (the screen's edge; inside the note, the note's), instead of taking the menu's place. #ctx holds one list
  // (.cpane) per level, placed by `lay`; the first list never moves: the menu's window grows (and moves when a sub-menu
  // opens on the left or higher up) in one step (barOut moveBy). A sub-menu opens on a click, → or Enter, or when the
  // mouse rests on its line; resting on another line closes it.
  // showMenu(items, at, { owner }): items = [{ label, run, icon (an svg), checked (true / false: a line that can be
  // ticked), danger, disabled, hint (1.5.8: words on hover), sub: [items] } | { block: an element, fit() } | '-'], at(w, h) = where its top-left goes
  // (px from the note's top-left). 1.5.5: a block (the ⋯ menu's tags and dates) is shown as it is, not a line: the keys
  // skip it, a click in it leaves the menu open; its fit() runs once it is on the page, before the menu is placed.
  // owner: the button that opened it (aria-expanded; a press on it doesn't close it, so it can close it itself).
  const ctx = $('#ctx');
  let ctxOut = null; // its window (menuOut)
  let ctxOwner = null;
  let panes = []; // the lists shown: [{ el, from (the line that opened it) }], a sub-menu's last
  let rest = { line: null, timer: 0 }; // the line the mouse rests on (a sub-menu opens after OPEN_REST ms, closes after CLOSE_REST)
  // 1.5.9 (the owner's wish): a sub-menu opens sooner, and closes only when the mouse really rests on another line: a line
  // crossed on the way to the sub-menu, or one the menu's window lies over for a moment while it grows (main gives it its
  // new size a little later, and the mouse is outside it meanwhile), closes nothing, since the mouse isn't on it any more
  const OPEN_REST = 110;
  const CLOSE_REST = 300;
  // 1.5.9: a line's hint (Quick open's): the menu's own, under its list, after HINT_REST ms (the system's tooltip took about
  // a second); `tip` = { el, line } while it shows
  const HINT_REST = 350;
  let tip = null;
  let tipTimer = 0;
  // the line (or block) the mouse is on now, from the menu's own mouse events: null between lines, and outside the menu's
  // window (it leaves). A rest acts only if the mouse is still on its line when the time is up
  let under = null;
  ctx.addEventListener('mousemove', (e) => { under = e.target && e.target.closest ? e.target.closest('.mi, .mblock') : null; }, true);
  ctx.addEventListener('mouseleave', () => { under = null; rest.line = null; }); // (back on the same line: it counts again)
  const GAP = 2; // px between a list and its sub-menu
  const TICK = '<svg class="mtick" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  const MORE = '<svg class="msub" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
  const ctxOpen = () => !ctx.hidden;
  // 1.4.21: its window is made once and kept (hidden while the menu is shut), so a right-click shows it at once. It is made
  // ahead of time too, so the first right-click is quick: only while the note doesn't have the focus (it opens in the
  // background, or you leave it), since making a window takes the page's focus for a moment (a stroke being drawn ends).
  // (barOut is a later part: K.barOut)
  function menuOut() {
    if (!ctxOut && K.barOut) ctxOut = K.barOut({ el: ctx, kind: 'more', frame: 'cosmoMoreBar', title: 'Menu', key: null, mover: () => null, keep: true });
    return ctxOut;
  }
  const idle = window.requestIdleCallback || ((f) => setTimeout(f, 200));
  const warmMenu = () => idle(() => { if (ctx.hidden && !document.hasFocus() && menuOut()) ctxOut.warm(); }, { timeout: 2000 });
  window.addEventListener('blur', warmMenu);
  if (!document.hasFocus()) warmMenu();
  function hideCtx() {
    if (ctx.hidden) return;
    ctx.hidden = true;
    clearTimeout(rest.timer);
    rest = { line: null, timer: 0 };
    dropHint();
    panes = [];
    if (ctxOut) ctxOut.stop(); // back into the note; its window hides (kept for next time)
    if (ctxOwner) ctxOwner.setAttribute('aria-expanded', 'false');
    ctxOwner = null;
  }
  // one list: its lines and separators
  function makePane(items, depth) {
    const pane = document.createElement('div');
    pane.className = 'cpane';
    pane.setAttribute('role', 'menu');
    const pics = items.some((it) => it && it.icon);
    for (const it of items) {
      if (it === '-') { const s = document.createElement('div'); s.className = 'sep'; pane.appendChild(s); continue; }
      if (it.block) { it.block.classList.add('mblock'); it.block.addEventListener('mousemove', () => { hot(null); restOn(it.block, it, depth); hintOn(it.block, it); }); pane.appendChild(it.block); continue; }
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'mi' + (it.danger ? ' danger' : '');
      if (it.id) b.dataset.id = it.id;
      const box = typeof it.checked === 'boolean';
      b.setAttribute('role', box ? 'menuitemcheckbox' : 'menuitem');
      if (box) b.setAttribute('aria-checked', String(it.checked));
      if (it.disabled) b.disabled = true;
      if (it.hint) b.setAttribute('aria-description', it.hint); // 1.5.8: words on hover (1.5.9: the menu's own hint, below)
      if (pics) b.append(it.icon ? it.icon.cloneNode(true) : document.createElement('i')); // (no picture: the words still line up)
      const words = document.createElement('span');
      words.textContent = it.label;
      b.append(words);
      if (it.checked) b.insertAdjacentHTML('beforeend', TICK);
      if (it.sub) { b.insertAdjacentHTML('beforeend', MORE); b.setAttribute('aria-haspopup', 'menu'); }
      b.dataset.sub = it.sub ? '1' : '';
      b.addEventListener('mousedown', (ev) => ev.preventDefault()); // the note keeps its text selection
      b.addEventListener('mousemove', () => { hot(b); restOn(b, it, depth); hintOn(b, it); });
      if (it.hint) b.addEventListener('mouseleave', () => { if (tip || tipTimer) dropHint(true); });
      b.addEventListener('click', () => {
        if (it.sub) { openSub(b, it.sub, depth); return; }
        hideCtx();
        it.run();
      });
      pane.appendChild(b);
    }
    return pane;
  }
  // the mouse rests on a line: after OPEN_REST ms its sub-menu opens, or (another line) the sub-menu of this list closes
  function restOn(b, it, depth) {
    if (rest.line === b) return;
    clearTimeout(rest.timer);
    rest = { line: b, timer: setTimeout(() => {
      // only if the mouse is still on it: gone on into the sub-menu, or outside the menu's window, it does nothing (and
      // resting on it again later counts again)
      if (ctx.hidden || !b.isConnected || under !== b) { if (rest.line === b) rest.line = null; return; }
      if (it.sub) openSub(b, it.sub, depth);
      else if (panes.length > depth + 1) closeFrom(depth + 1);
    }, it.sub ? OPEN_REST : CLOSE_REST) };
  }
  // 1.5.9: the hint of the line the mouse is on (another line: it goes)
  function hintOn(b, it) {
    if (tip && tip.line === b) return;
    if (tip || tipTimer) dropHint(true);
    if (!it.hint) return;
    tipTimer = setTimeout(() => {
      tipTimer = 0;
      if (ctx.hidden || !b.isConnected || under !== b) return;
      const el = document.createElement('div');
      el.className = 'mhint';
      el.setAttribute('role', 'tooltip');
      el.textContent = it.hint;
      tip = { el, line: b };
      ctx.appendChild(el);
      lay();
    }, HINT_REST);
  }
  function dropHint(again = false) {
    clearTimeout(tipTimer);
    tipTimer = 0;
    if (!tip) return;
    tip.el.remove();
    tip = null;
    if (again) lay();
  }
  function openSub(b, items, depth) {
    clearTimeout(rest.timer);
    if (panes[depth + 1] && panes[depth + 1].from === b) return;
    closeFrom(depth + 1, false);
    const el = makePane(items, depth + 1);
    panes.push({ el, from: b });
    b.classList.add('open');
    b.setAttribute('aria-expanded', 'true');
    ctx.appendChild(el);
    lay();
  }
  // close the lists from level i on
  function closeFrom(i, again = true) {
    if (i < 1 || panes.length <= i) return;
    if (tip && panes.slice(i).some((p) => p.el.contains(tip.line))) dropHint();
    for (const p of panes.splice(i)) {
      p.el.remove();
      p.from.classList.remove('open');
      p.from.setAttribute('aria-expanded', 'false');
    }
    if (again) lay();
  }
  // where each list goes, from the first one's top-left (px): a sub-menu beside its line, on the side it went before while
  // it fits in `lim` (the room: px in this view, from where the first list is), else on the side with more room; never
  // past the top or bottom. #ctx gets the size of them all, the lists their places in it; returns where the first list is
  // in #ctx (it is left or above the others when a sub-menu opens on the left or higher up).
  function arrange(lim) {
    const pos = [{ x: 0, y: 0 }];
    let side = 1;
    for (let i = 1; i < panes.length; i++) {
      const prev = pos[i - 1];
      const pw = panes[i - 1].el.offsetWidth;
      const w = panes[i].el.offsetWidth;
      const h = panes[i].el.offsetHeight;
      const roomR = lim.r - (prev.x + pw + GAP);
      const roomL = prev.x - GAP - lim.l;
      if (side > 0 ? roomR < w && roomL > roomR : roomL < w && roomR > roomL) side = -side;
      const top = parseFloat(getComputedStyle(panes[i].el).paddingTop) || 0; // its first line lines up with the one that opened it
      const y = prev.y + panes[i].from.offsetTop - top;
      pos.push({ x: side > 0 ? prev.x + pw + GAP : prev.x - GAP - w, y: Math.max(lim.t, Math.min(y, lim.b - h)) });
    }
    // 1.5.9: a hint goes under the list of its line, lined up with it, or above it when there is no room below. Never
    // where it would move the lists (above them all, or left of them): the menu would jump under the mouse, which then
    // seems to leave its line. No room: no hint (its words are still read out: aria-description)
    let tipAt = null;
    if (tip) {
      const i = Math.max(0, panes.findIndex((p) => p.el.contains(tip.line)));
      const pe = panes[i].el;
      tip.el.style.width = `${Math.max(pe.offsetWidth, 220)}px`;
      const th = tip.el.offsetHeight;
      const tw = tip.el.offsetWidth;
      const below = pos[i].y + pe.offsetHeight + 4;
      const above = pos[i].y - th - 4;
      const top = Math.min(...pos.map((p) => p.y));
      const left = Math.min(...pos.map((p) => p.x));
      const x = Math.max(left, Math.min(pos[i].x, lim.r - tw));
      if (below + th <= lim.b) tipAt = { x, y: below };
      else if (above >= top) tipAt = { x, y: above };
      tip.el.hidden = !tipAt;
    }
    const all = tipAt ? [...pos, tipAt] : pos;
    const minX = Math.min(...all.map((p) => p.x));
    const minY = Math.min(...all.map((p) => p.y));
    let W = 0;
    let H = 0;
    panes.forEach((p, i) => {
      const x = pos[i].x - minX;
      const y = pos[i].y - minY;
      p.el.style.left = `${x}px`;
      p.el.style.top = `${y}px`;
      W = Math.max(W, x + p.el.offsetWidth);
      H = Math.max(H, y + p.el.offsetHeight);
    });
    if (tipAt) {
      const x = tipAt.x - minX;
      const y = tipAt.y - minY;
      tip.el.style.left = `${x}px`;
      tip.el.style.top = `${y}px`;
      W = Math.max(W, x + tip.el.offsetWidth);
      H = Math.max(H, y + tip.el.offsetHeight);
    }
    ctx.style.width = `${W}px`;
    ctx.style.height = `${H}px`;
    return { x: -minX, y: -minY };
  }
  // after a sub-menu opened or closed: the lists placed again, the first one stays where it is on the screen
  function lay() {
    if (ctx.hidden || !panes.length) return;
    const view = ctx.ownerDocument.defaultView || window;
    const out = !!(ctxOut && ctxOut.isOut());
    const box = ctx.getBoundingClientRect();
    // (from its offsets: a list's pop-in animation moves and scales its box for a moment)
    const first = { left: box.left + panes[0].el.offsetLeft, top: box.top + panes[0].el.offsetTop };
    // the room, from the first list's top-left: the screen it is on (outside), or the note (inside)
    const sc = view.screen;
    const lim = out
      ? { l: sc.availLeft - view.screenX, t: sc.availTop - view.screenY, r: sc.availLeft + sc.availWidth - view.screenX, b: sc.availTop + sc.availHeight - view.screenY }
      : { l: 4, t: 4, r: innerWidth - 4, b: innerHeight - 4 };
    for (const k of ['l', 'r']) lim[k] -= first.left;
    for (const k of ['t', 'b']) lim[k] -= first.top;
    const at = arrange(lim);
    const dx = Math.round(first.left - at.x - box.left);
    const dy = Math.round(first.top - at.y - box.top);
    if (out) ctxOut.moveBy(dx, dy);
    else { ctx.style.left = `${box.left + dx}px`; ctx.style.top = `${box.top + dy}px`; }
  }
  function hot(b) { if (tip && tip.line !== b && b) dropHint(true); for (const x of ctx.querySelectorAll('.mi.hot')) x.classList.remove('hot'); if (b) b.classList.add('hot'); }
  const paneOf = (b) => panes.findIndex((p) => p.el.contains(b));
  const lines = (i) => [...panes[i].el.querySelectorAll('.mi:not(:disabled)')];
  function showMenu(items, at, { owner = null } = {}) {
    if (!items.some((it) => it !== '-')) return;
    hideCtx();
    ctx.textContent = '';
    panes = [{ el: makePane(items, 0), from: null }];
    ctx.appendChild(panes[0].el);
    ctx.hidden = false;
    // a block's fit() (the ⋯ menu's tags: two rows at most) measures: where the menu shows (1.5.10). In its own window that
    // is once the window's styles and fonts are in (showAt's `before`); measured in the note, or before them, a tag that
    // fits was sometimes left out
    const fitAll = () => { for (const it of items) if (it && it.block && it.fit) it.fit(); };
    ctx.style.left = '';
    ctx.style.top = '';
    ctx.style.width = ''; // one list alone is in the flow (CSS .cpane:only-child): #ctx takes its size by itself
    ctx.style.height = '';
    ctxOwner = owner;
    if (owner) owner.setAttribute('aria-expanded', 'true');
    if (menuOut() && ctxOut.showAt(at, fitAll)) return;
    fitAll(); // (inside the note: its own styles are in)
    const p = at(ctx.offsetWidth, ctx.offsetHeight);
    ctx.style.left = Math.max(4, Math.min(p.x, innerWidth - ctx.offsetWidth - 4)) + 'px';
    ctx.style.top = Math.max(4, Math.min(p.y, innerHeight - ctx.offsetHeight - 4)) + 'px';
  }
  // the right-click menus: at the mouse
  const showCtx = (x, y, items) => showMenu(items, () => ({ x, y }));
  // the keys work in the list of the line they are on (none yet: the last list opened)
  document.addEventListener('keydown', (e) => {
    if (!ctxOpen()) return;
    const now = ctx.querySelector('.mi.hot');
    const d = now ? Math.max(0, paneOf(now)) : panes.length - 1;
    const all = lines(d);
    const at = all.indexOf(now);
    const k = e.key;
    const n = all.length;
    const into = () => { all[at].click(); if (panes[d + 1]) hot(lines(d + 1)[0]); };
    const move = (b) => { hot(b); if (panes[d + 1] && panes[d + 1].from !== b) closeFrom(d + 1); };
    if (k === 'ArrowDown') move(all[at < 0 ? 0 : (at + 1) % n]);
    else if (k === 'ArrowUp') move(all[at < 0 ? n - 1 : (at - 1 + n) % n]);
    else if ((k === 'Enter' || k === ' ') && at >= 0) { if (all[at].dataset.sub) into(); else all[at].click(); }
    else if (k === 'ArrowRight' && at >= 0 && all[at].dataset.sub) into();
    else if (k === 'ArrowLeft' && d > 0) { const from = panes[d].from; closeFrom(d); hot(from); }
    else if (k === 'Escape') hideCtx();
    else { if (!['Shift', 'Control', 'Alt', 'Meta'].includes(k)) hideCtx(); return; } // anything else: the menu goes, the key works as usual
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
  window.addEventListener('blur', hideCtx);
  // the text's own menu (Add ▸, spelling, Cut / Copy / Paste): main knows the spelling, so it sends the lines; the one
  // picked goes back (main does it: it can paste, and fix a word). 1.4.21: Add ▸'s lines have the Add panel's pictures
  // (`pic`: the item's act)
  const addPic = (act) => { const ic = /^[A-Za-z]{1,20}$/.test(act || '') && $(`#insert [data-act="${act}"] .ic`); return ic ? ic.cloneNode(true) : null; };
  // 1.5.4: right-click in the note's paper (not a pop-up or a toolbar) also has Add to ▸ at the bottom (main sends addTo when
  // the click wasn't in a box like the title's; the page knows where it was)
  let ctxAt = null;
  document.addEventListener('contextmenu', (e) => { ctxAt = e.target; }, true);
  if (api.onCtx) api.onCtx(async (m) => {
    if (!m || !Array.isArray(m.items)) return;
    const conv = (list) => list.map((it) => (it === '-' ? '-' : { label: it.label, disabled: it.enabled === false, icon: addPic(it.pic), run: () => api.ctxAct(it.id), ...(it.sub ? { sub: conv(it.sub) } : {}) }));
    const items = conv(m.items);
    const onPaper = ctxAt && ctxAt.closest && ctxAt.closest('#scroller');
    const sub = m.addTo && onPaper ? await addToLines() : null;
    if (sub) items.push(...(items.length ? ['-'] : []), { label: 'Add to', icon: pic(ADD_TO.add), sub });
    closePops();
    showCtx(Number(m.x) || 0, Number(m.y) || 0, items);
  });

  // ================================================================ Add to ▸ (1.5.4, the owner's wish)
  // Favourites, the sidebar (named Tabs in the list's Tabs layout) and Quick open (main/quick-open.js: the tray's menu, the
  // taskbar button's right-click, a Mac's Dock): one line each, ticked while the note is in it; a click puts it in or takes
  // it out (main/ipc-add-to.js). In the right-click menu (above) and the ⋯ menu's "Add to…" (#miAddTo), whose lines open
  // beside it: to the right, or to the left when the screen has no room on the right. No lines while the note's lock hides it
  const ADD_TO = {
    add: '<svg viewBox="0 0 24 24"><path d="M6 3h12v18l-6-4-6 4z"/><path d="M12 7v6M9 10h6"/></svg>',
    favorite: '<svg viewBox="0 0 24 24"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/></svg>',
    side: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M9 4v16M5.5 8.5h1M5.5 12h1"/></svg>',
    quick: '<svg viewBox="0 0 24 24"><path d="M13 3 5 13.5h6L10 21l8-10.5h-6z"/></svg>', // (src/list/base.js ICON.quick)
  };
  function pic(svg) { const t = document.createElement('template'); t.innerHTML = svg; return t.content.firstElementChild; }
  // where Quick open's notes are on this system (said once a note is added)
  const QUICK_WHERE = { win32: 'It is in the tray and taskbar menus.', darwin: 'It is in the menu bar and Dock menus.', linux: 'It is in the tray menu.' };
  // 1.5.8 (the owner's wish): what Quick open is, on hover of its line (list/settings-menus.js QUICK_HINT has the same;
  // texts.test.js checks)
  const QUICK_HINT = {
    win32: 'Open this note from the app icon: right-click it on the taskbar, or click it in the tray.',
    darwin: 'Open this note from the app icon: click it in the menu bar, or right-click it in the Dock.',
    linux: 'Open this note from the app icon in the tray.',
    full: 'Quick open is full at 10 notes. Take one out to add this one.',
  };
  async function addToLines() {
    const st = api.addTo ? await api.addTo() : null;
    if (!st) return null;
    const set = async (what, on, words) => { if (await api.addToSet(what, on)) toast(words); };
    const tabs = st.where === 'tabs';
    return [
      { label: 'Favourites', icon: pic(ADD_TO.favorite), checked: st.favorite,
        run: () => set('favorite', !st.favorite, st.favorite ? 'Removed from favourites.' : 'Added to favourites.') },
      { label: tabs ? 'Tabs' : 'Sidebar', icon: pic(ADD_TO.side), checked: st.side,
        run: () => set('side', !st.side, `${st.side ? 'Removed from' : 'Added to'} the ${tabs ? 'tabs' : 'sidebar'}.`) },
      { label: st.quickFull ? 'Quick open (full)' : 'Quick open', icon: pic(ADD_TO.quick), checked: st.quick, disabled: st.quickFull,
        hint: st.quickFull ? QUICK_HINT.full : QUICK_HINT[api.os] || QUICK_HINT.win32,
        run: () => set('quick', !st.quick, st.quick ? 'Removed from Quick open.' : `Added to Quick open. ${QUICK_WHERE[api.os] || QUICK_WHERE.win32}`) },
    ];
  }
  // ================================================================ the ⋯ menu (1.5.5, the owner's wish)
  // Like the right-click menu (showMenu, its own window: it shows whole on a small or rolled-up note), clipped to the
  // note's top-right corner, under the top bar. It can't be dragged; a click anywhere else, or on ⋯ again, closes it.
  // Tags at the top (two rows at most: tags.js tagsBlock), Add to ▸, then the pop-ups (Note design = #menu, Effects,
  // Other settings: each can be dragged, also out of the note), the note's actions and its dates. The ⋯ button doesn't
  // show while the note's lock hides it (note-text.css), so nothing here is for a hidden note.
  const MENU_PICS = {
    design: '<svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 0 0 0 18c1.4 0 2-1 2-2 0-1.4-1.2-1.8-1.2-3 0-1 .8-1.6 1.9-1.6H17a4 4 0 0 0 4-4C21 6.4 17 3 12 3z"/><circle cx="7.5" cy="11" r="1.1"/><circle cx="10" cy="7" r="1.1"/><circle cx="15" cy="7.5" r="1.1"/></svg>',
    fx: '<svg viewBox="0 0 24 24"><path d="M12 3c.6 3.6 2.4 5.4 6 6-3.6.6-5.4 2.4-6 6-.6-3.6-2.4-5.4-6-6 3.6-.6 5.4-2.4 6-6z"/><path d="M18.5 15c.3 1.6 1 2.3 2.5 2.5-1.5.3-2.2 1-2.5 2.5-.3-1.5-1-2.2-2.5-2.5 1.5-.2 2.2-.9 2.5-2.5z"/></svg>',
    other: '<svg viewBox="0 0 24 24"><path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/></svg>',
    dup: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="13" height="13" rx="2.5"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></svg>',
    lock: '<svg viewBox="0 0 24 24"><rect x="4" y="11" width="16" height="10" rx="2.5"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
    del: '<svg viewBox="0 0 24 24"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>',
  };
  const btnMenu = $('#btnMenu');
  let menuAsk = 0; // the newest open (the lines are fetched from main: an older one that comes back late is dropped)
  async function noteMenu() {
    if (!V.note || V.hidden) return;
    const ask = ++menuAsk;
    const [tags, addTo] = await Promise.all([tagsBlock(), addToLines()]);
    if (ask !== menuAsk || !V.note || V.hidden) return;
    const n = V.note;
    const byGroup = !n.locked && n.lockedBy === 'group';
    const dates = document.createElement('div');
    dates.className = 'mdates';
    for (const [what, when] of datesLines()) {
      const d = document.createElement('div');
      const b = document.createElement('b');
      b.textContent = when;
      d.append(`${what} `, b);
      dates.append(d);
    }
    const items = [
      ...(tags ? [tags, '-'] : []),
      ...(addTo ? [{ label: 'Add to', icon: pic(ADD_TO.add), sub: addTo }] : []),
      { label: 'Note design…', icon: pic(MENU_PICS.design), run: () => { saveSel(); openPop('#menu'); } },
      { label: 'Effects…', icon: pic(MENU_PICS.fx), run: () => { saveSel(); openPop('#fxPop'); requestAnimationFrame(paintFxPop); } },
      { label: 'Other settings…', icon: pic(MENU_PICS.other), run: () => { saveSel(); openPop('#ckPop'); applyChecks(); } },
      '-',
      { label: 'Duplicate note', icon: pic(MENU_PICS.dup), run: duplicateNote },
      { label: n.locked ? 'Remove lock' : byGroup ? 'Locked with its group' : 'Lock note', icon: pic(MENU_PICS.lock), disabled: byGroup, run: toggleLock },
      // 1.1.13: a locked note can't be deleted (remove the lock first)
      { label: n.lockedBy ? 'Delete note (remove the lock first)' : 'Delete note', icon: pic(MENU_PICS.del), danger: true, disabled: !!n.lockedBy, run: trashNote },
      '-',
      { block: dates },
    ];
    // its right edge at the note's (4 px in, like the pop-ups), its top under the top bar
    const bar = $('#bar').getBoundingClientRect();
    showMenu(items, (w) => ({ x: window.innerWidth - 4 - w, y: bar.bottom + 2 }), { owner: btnMenu });
  }
  btnMenu.addEventListener('mousedown', (e) => e.preventDefault()); // the note keeps its text selection
  btnMenu.addEventListener('click', () => {
    if (ctxOpen() && ctxOwner === btnMenu) { menuAsk++; hideCtx(); return; }
    noteMenu();
  });
  editor.addEventListener('contextmenu', (e) => {
    const img = e.target.closest('img');
    const voice = e.target.closest('.voice');
    const a = e.target.closest('a[href]');
    const cell = e.target.closest('td,th');
    let items = null;
    if (img) {
      const drawing = img.classList.contains('att-drawing');
      const guarded = (fn) => () => (needsResizeWarning() ? resizeWarning(fn) : fn());
      const fixed = img.classList.contains('fixed');
      // A locked layout with a drawing keeps every picture at its size, so the drawing stays on
      // what it marked. The option would do nothing there, so the menu says why instead.
      const pinnedByInk = hasInk() && !!V.note.wrapWidth;
      const keep = pinnedByInk ? {
        label: '✓ Keep size (on while there’s a drawing)',
        run: () => toast('Pictures keep their size to match your drawing. Turn word wrap on to shrink them.'),
      } : {
        label: (fixed ? '✓ ' : '') + 'Keep size when the note gets narrower',
        run: () => {
          domStep(() => {
            if (fixed) img.classList.remove('fixed');
            else {
              // remember the size it has with the note at full width (not a squeezed size)
              if (!img.getAttribute('width')) img.setAttribute('width', String(Math.round(Math.min(img.naturalWidth || Infinity, textWidth()))));
              img.classList.add('fixed');
            }
          });
          changed();
          toast(fixed ? 'This picture now shrinks with the note' : 'This picture keeps its size; scroll sideways if the note gets narrower');
        },
      };
      // 1.1.23: words you can find the picture by (Ctrl+F and the notes list's search); shown when you point at it
      const desc = { label: img.getAttribute('alt') ? 'Edit description…' : 'Add description…', run: () => openDesc(img) };
      // 1.4.11: a link on the photo (content.js picLink): a click on it opens the link
      const link = picLink(img);
      const links = link ? [
        { label: 'Open link', run: () => api.openExternal(link.getAttribute('href')) },
        { label: 'Edit link…', run: () => openLinkForm(null, img) },
        { label: 'Copy link address', run: () => navigator.clipboard.writeText(link.getAttribute('href')).catch(() => {}) },
        { label: 'Remove link', run: () => unlinkPic(img) },
      ] : [{ label: 'Add link…', run: () => openLinkForm(null, img) }];
      items = drawing
        ? [{ label: 'Edit sketch', run: () => openDraw(img) }, desc, '-', keep]
        : [
          { label: 'Copy image', run: () => copyPhoto(img) }, // 1.1.22 (sixth round)
          // 1.4.54: a GIF stops on its first frame and moves again (content.js toggleGif)
          ...(isGif(img) ? [{ label: img.classList.contains('gif-stop') ? 'Play GIF' : 'Pause GIF', run: () => toggleGif(img) }] : []),
          { label: 'Open in photo viewer', run: () => openPhoto(img) }, // was "Open full size"
          desc,
          '-',
          ...links,
          '-',
          { label: 'Small', run: guarded(() => setImgWidth(img, textWidth() * 0.4)) },
          { label: 'Medium', run: guarded(() => setImgWidth(img, textWidth() * 0.7)) },
          { label: 'Full width', run: guarded(() => { domStep(() => { img.classList.remove('w-s', 'w-m', 'fixed'); img.removeAttribute('width'); }); changed(); placeHandle(); }) },
          '-',
          keep,
        ];
      items.push('-', { label: drawing ? 'Remove drawing' : 'Remove photo', danger: true, run: () => { domStep(() => (picLink(img) || img).remove()); changed(); } }); // its link goes with it
    } else if (voice) {
      items = [
        { label: playingChip === voice ? 'Pause' : 'Play', run: () => togglePlay(voice) },
        { label: 'Transcribe', run: () => transcribe(voice) }, // 1.3.1: the text goes on the line after it (src/note/speech.js)
        '-',
        { label: 'Remove recording', danger: true, run: () => { if (playingChip === voice) stopPlay(); domStep(() => voice.remove()); changed(); } },
      ];
    } else if (a) {
      items = [
        { label: 'Open link', run: () => api.openExternal(a.getAttribute('href')) },
        { label: 'Edit link', run: () => openLinkForm(a) },
        { label: 'Copy link address', run: () => navigator.clipboard.writeText(a.getAttribute('href')).catch(() => {}) },
        '-',
        { label: 'Remove link (keep text)', run: () => { domStep(() => a.replaceWith(...a.childNodes)); changed(); } },
      ];
    } else if (cell) {
      items = [
        { label: 'Add row above', run: () => tableOp(cell, 'rowAbove') },
        { label: 'Add row below', run: () => tableOp(cell, 'rowBelow') },
        { label: 'Add column left', run: () => tableOp(cell, 'colLeft') },
        { label: 'Add column right', run: () => tableOp(cell, 'colRight') },
        '-',
        { label: 'Delete row', danger: true, run: () => tableOp(cell, 'delRow') },
        { label: 'Delete column', danger: true, run: () => tableOp(cell, 'delCol') },
        { label: 'Delete table', danger: true, run: () => tableOp(cell, 'delTable') },
      ];
    }
    if (!items) return; // regular text: the normal Cut/Copy/Paste + spelling menu
    e.preventDefault();
    closePops();
    showCtx(e.clientX, e.clientY, items);
  });

  // ================================================================ voice notes
  let player = null;
  let playingChip = null;
  function togglePlay(chip) {
    if (playingChip === chip) { stopPlay(); return; }
    stopPlay();
    const audio = new Audio(chip.dataset.src);
    player = audio;
    playingChip = chip;
    chip.classList.add('playing');
    const bars = [...chip.querySelectorAll('.v-bars i')];
    const dur = +chip.dataset.dur || 0;
    audio.ontimeupdate = () => {
      const d = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : dur;
      const k = d ? Math.round((audio.currentTime / d) * bars.length) : 0;
      bars.forEach((b, i) => b.classList.toggle('on', i < k));
      chip.querySelector('.v-time').textContent = fmt(audio.currentTime);
    };
    audio.onended = stopPlay;
    audio.onerror = () => { toast("Couldn't play this recording"); stopPlay(); };
    audio.play().catch(() => {});
  }
  function stopPlay() {
    if (player) { player.pause(); player = null; }
    if (playingChip) {
      playingChip.classList.remove('playing');
      playingChip.querySelectorAll('i.on').forEach((i) => i.classList.remove('on'));
      const t = playingChip.querySelector('.v-time');
      if (t) t.textContent = fmt(+playingChip.dataset.dur);
      playingChip = null;
    }
  }
  function voiceChip(url, dur) {
    let x = [...url].reduce((acc, c) => (acc * 31 + c.charCodeAt(0)) >>> 0, 7);
    let bars = '';
    for (let i = 0; i < 18; i++) {
      x = (Math.imul(x, 1103515245) + 12345) >>> 0;
      bars += `<i class="h${1 + ((x >>> 16) % 5)}"></i>`;
    }
    return `<span class="voice" contenteditable="false" data-src="${esc(url)}" data-dur="${dur}"><span class="v-play"></span><span class="v-bars">${bars}</span><span class="v-time">${fmt(dur)}</span></span>&nbsp;`;
  }

  // 1.2.4: the recording goes to disk while you talk (main/recordings.js: rec.id names the file), so closing the note,
  // locking it, quitting or a crash keeps what was said. The pieces stay here too, in case the file can't be written.
  // rec.keep: true = Save, false = thrown away, 'kept' = closed or locked mid-recording (stopRecordingNow),
  // 'stt' = Speak to text stopped: the clip is on disk, and src/note/speech.js decides (rec.onSttStop) whether it stays.
  // 1.3.1: rec.stt = this recording is Speak to text: the same recorder (the file is the safety net), plus the 16 kHz
  // audio for the engine (sttMic); the bar says "Listening…" with Stop and Cancel.
  const rec = { mr: null, stream: null, chunks: [], start: 0, timer: null, keep: true, ctx: null, raf: 0, id: null, url: null, q: null, starting: false,
    stt: false, onSttStop: null };
  async function startRecording({ stt = false } = {}) {
    if (rec.mr || rec.starting) return false;
    rec.starting = true;
    saveSel();
    try {
      rec.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      rec.starting = false;
      toast('No microphone found, or Windows blocked it (Settings → Privacy → Microphone)');
      return false;
    }
    rec.id = null;
    rec.url = null;
    rec.q = Promise.resolve();
    try {
      const r = await api.recStart();
      if (r && r.id) { rec.id = r.id; rec.url = r.url; }
    } catch { /* kept in memory only, as before 1.2.4 */ }
    rec.starting = false;
    const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : 'audio/webm';
    rec.mr = new MediaRecorder(rec.stream, { mimeType: mime });
    rec.chunks = [];
    rec.keep = true;
    rec.mr.ondataavailable = (e) => {
      if (!e.data || !e.data.size) return;
      rec.chunks.push(e.data);
      const id = rec.id;
      const blob = e.data;
      // in order: each piece is appended to the file only after the one before it
      if (id) rec.q = rec.q.then(() => blob.arrayBuffer()).then((b) => api.recChunk(id, new Uint8Array(b))).catch(() => {});
    };
    rec.mr.onstop = finishRecording;
    rec.mr.start(250);
    rec.start = Date.now();
    rec.stt = stt;
    $('#recbar').classList.toggle('stt', stt);
    $('#recStop').lastChild.textContent = stt ? 'Stop' : 'Save';
    $('#recStop').title = stt ? 'Stop and write it down' : 'Stop and save';
    $('#recCancel').title = stt ? 'Cancel' : 'Throw away';
    $('#recbar').hidden = false;
    $('#recTime').textContent = stt ? 'Listening…' : '0:00';
    if (!stt) rec.timer = setInterval(() => { $('#recTime').textContent = fmt((Date.now() - rec.start) / 1000); }, 250);
    startMeter();
    if (stt) sttMic(rec.stream);
    return true;
  }
  function startMeter() {
    const meter = $('#meter');
    meter.innerHTML = '<i></i>'.repeat(40);
    const bars = [...meter.children];
    try {
      rec.ctx = new AudioContext();
      const src = rec.ctx.createMediaStreamSource(rec.stream);
      const an = rec.ctx.createAnalyser();
      an.fftSize = 512;
      src.connect(an);
      const data = new Uint8Array(an.fftSize);
      const levels = new Array(bars.length).fill(3);
      let last = 0;
      const tick = (t) => {
        rec.raf = requestAnimationFrame(tick);
        if (t - last < 70) return;
        last = t;
        an.getByteTimeDomainData(data);
        let peak = 0;
        for (const v of data) peak = Math.max(peak, Math.abs(v - 128));
        levels.shift();
        levels.push(3 + Math.min(19, peak / 2.2));
        bars.forEach((b, i) => { b.style.height = levels[i] + 'px'; });
      };
      rec.raf = requestAnimationFrame(tick);
    } catch { /* meter is just decoration */ }
  }
  function stopRecording(keep) {
    if (!rec.mr || rec.keep === 'kept') return;
    rec.keep = keep;
    try { rec.mr.stop(); } catch { finishRecording(); }
  }
  // 1.2.4: the note closes or gets locked mid-recording. The chip goes in right away, so the save that follows
  // (beforeunload, relock, lockNow) has it; main finishes the file with what arrived (and adds the chip if this window
  // can't save any more). Returns false when there is no file to keep (the slower Save path is used then).
  function stopRecordingNow() {
    if (rec.stt || !rec.mr) sttAbortNow(); // 1.3.1: Speak to text stops at once; the chip goes where its text was
    if (!rec.mr || rec.keep === 'kept' || !rec.id) return false;
    rec.keep = 'kept';
    insertNodes(voiceChip(rec.url, Math.max(1, Math.round((Date.now() - rec.start) / 1000))));
    api.recEnd(rec.id, 'kept').catch(() => {});
    try { rec.mr.stop(); } catch { finishRecording(); }
    return true;
  }
  async function finishRecording() {
    clearInterval(rec.timer);
    cancelAnimationFrame(rec.raf);
    if (rec.ctx) { rec.ctx.close().catch(() => {}); rec.ctx = null; }
    if (rec.stream) rec.stream.getTracks().forEach((t) => t.stop());
    $('#recbar').hidden = true;
    const dur = Math.max(1, Math.round((Date.now() - rec.start) / 1000));
    const chunks = rec.chunks;
    const keep = rec.keep;
    const { id, url } = rec;
    rec.mr = null;
    rec.stream = null;
    rec.chunks = [];
    rec.id = null;
    rec.url = null;
    rec.keep = true;
    rec.stt = false;
    if (keep === 'kept') return; // done already (stopRecordingNow)
    await rec.q; // every piece is in the file
    const clip = { id, url, chunks, dur };
    if (keep === 'stt') { const r = rec.onSttStop; rec.onSttStop = null; if (r) r(clip); else keepClip(clip); return; }
    if (!keep || !chunks.length) { dropClip(clip); return; }
    await keepClip(clip);
  }
  // a finished recording becomes a voice note (its chip where the caret is), or is thrown away
  async function keepClip({ id, url, chunks, dur }) {
    if (!chunks.length) { dropClip({ id }); return false; }
    try {
      let got = id ? await api.recEnd(id, 'save').catch(() => null) : null;
      // the file couldn't be written: save the pieces kept here, as before 1.2.4
      if (!got) got = await api.saveAttachment(new Uint8Array(await new Blob(chunks, { type: 'audio/webm' }).arrayBuffer()), 'webm');
      insertNodes(voiceChip(got, dur));
      if (id && got === url) { await saveNow(); api.recDone(id).catch(() => {}); } // the note has it: main tidies up
      return true;
    } catch {
      toast('Could not save the recording');
      return false;
    }
  }
  function dropClip({ id }) { if (id) api.recEnd(id, 'discard').catch(() => {}); }
  $('#recStop').addEventListener('click', () => (rec.stt ? sttStop() : stopRecording(true)));
  $('#recCancel').addEventListener('click', () => (rec.stt ? sttCancel() : stopRecording(false)));

  // ================================================================ drawing
  const cv = $('#cv');
  const g = cv.getContext('2d');
  const draw = { strokes: [], color: '#2B2B2B', size: 4, erase: false, bg: null, target: null, cur: null, dpr: 1, w: 0, h: 0 };

  function openDraw(target) {
    closePops();
    hideCtx();
    if (!target) saveSel();
    draw.target = target;
    draw.strokes = [];
    draw.bg = null;
    draw.cur = null;
    $('#draw').hidden = false;
    sizeCanvas();
    if (target) {
      const im = new Image();
      im.onload = () => {
        const w = Number(target.getAttribute('width')) || im.naturalWidth;
        const scale = Math.min(1, draw.w / w);
        draw.bg = { img: im, w: w * scale, h: (im.naturalHeight * (w / im.naturalWidth)) * scale };
        redraw();
      };
      im.src = target.getAttribute('src');
    }
  }
  function closeDraw() {
    $('#draw').hidden = true;
    draw.cur = null;
  }
  function sizeCanvas() {
    const r = cv.getBoundingClientRect();
    draw.dpr = window.devicePixelRatio || 1;
    draw.w = r.width;
    draw.h = r.height;
    cv.width = Math.max(1, Math.round(r.width * draw.dpr));
    cv.height = Math.max(1, Math.round(r.height * draw.dpr));
    g.setTransform(draw.dpr, 0, 0, draw.dpr, 0, 0);
    redraw();
  }
  window.addEventListener('resize', () => { if (!$('#draw').hidden) sizeCanvas(); });

  function strokeWidth(s, p) { return s.erase ? s.size * 4 : s.size * (0.45 + p * 1.1); }
  function paintStroke(s) {
    const pts = s.pts;
    g.save();
    g.globalCompositeOperation = s.erase ? 'destination-out' : 'source-over';
    g.strokeStyle = s.color;
    g.fillStyle = s.color;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    if (pts.length === 1) {
      g.beginPath();
      g.arc(pts[0].x, pts[0].y, strokeWidth(s, pts[0].p) / 2, 0, Math.PI * 2);
      g.fill();
    } else {
      const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      let from = pts[0];
      for (let i = 1; i < pts.length; i++) {
        const to = i === pts.length - 1 ? pts[i] : mid(pts[i], pts[i + 1]);
        g.lineWidth = strokeWidth(s, pts[i].p);
        g.beginPath();
        g.moveTo(from.x, from.y);
        g.quadraticCurveTo(pts[i].x, pts[i].y, to.x, to.y);
        g.stroke();
        from = to;
      }
    }
    g.restore();
  }
  function redraw() {
    g.clearRect(0, 0, draw.w, draw.h);
    if (draw.bg) g.drawImage(draw.bg.img, 0, 0, draw.bg.w, draw.bg.h);
    draw.strokes.forEach(paintStroke);
    $('#dHint').hidden = draw.strokes.length > 0 || !!draw.bg;
    $('#dUndo').disabled = !draw.strokes.length; // 1.3.23: nothing drawn, nothing to undo
  }
  const ptOf = (e) => ({ x: e.offsetX, y: e.offsetY, p: e.pointerType === 'pen' ? (e.pressure || 0.5) : 0.5 });
  cv.addEventListener('pointerdown', (e) => {
    cv.setPointerCapture(e.pointerId);
    draw.cur = { color: draw.color, size: draw.size, erase: draw.erase, pts: [ptOf(e)] };
    draw.strokes.push(draw.cur);
    redraw();
  });
  cv.addEventListener('pointermove', (e) => {
    if (!draw.cur) return;
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    for (const ev of (evs.length ? evs : [e])) draw.cur.pts.push(ptOf(ev));
    redraw();
  });
  const endStroke = () => { draw.cur = null; };
  cv.addEventListener('pointerup', endStroke);
  cv.addEventListener('pointercancel', endStroke);

  function drawUndo() { draw.strokes.pop(); redraw(); }
  $('#dUndo').addEventListener('click', drawUndo);
  $('#dClear').addEventListener('click', () => { draw.strokes = []; draw.bg = null; redraw(); });
  $('#dCancel').addEventListener('click', closeDraw);
  $$('#pens .pen').forEach((b) => b.addEventListener('click', () => {
    draw.color = b.dataset.pen;
    draw.erase = false;
    body.classList.remove('erasing');
    $('#eraser').classList.remove('on');
    $$('#pens .pen').forEach((x) => x.classList.toggle('on', x === b));
  }));
  $$('#sizes .size').forEach((b) => b.addEventListener('click', () => {
    draw.size = Number(b.dataset.w);
    $$('#sizes .size').forEach((x) => x.classList.toggle('on', x === b));
  }));
  $('#eraser').addEventListener('click', () => {
    draw.erase = !draw.erase;
    body.classList.toggle('erasing', draw.erase);
    $('#eraser').classList.toggle('on', draw.erase);
  });

  function contentBox() {
    const { width, height } = cv;
    const px = g.getImageData(0, 0, width, height).data;
    let x0 = width; let y0 = height; let x1 = -1; let y1 = -1;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (px[(y * width + x) * 4 + 3] > 8) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
      }
    }
    if (x1 < 0) return null;
    const pad = Math.round(6 * draw.dpr);
    x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad);
    x1 = Math.min(width - 1, x1 + pad); y1 = Math.min(height - 1, y1 + pad);
    return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }

  $('#dDone').addEventListener('click', async () => {
    const target = draw.target;
    if (!draw.strokes.length && (target ? draw.bg : true)) { closeDraw(); return; }
    redraw();
    const box = contentBox();
    if (!box) {
      if (target) { domStep(() => target.remove()); changed(); } // 1.4.17: one Undo step (before, Undo couldn't bring it back)
      closeDraw();
      return;
    }
    const out = document.createElement('canvas');
    out.width = box.w;
    out.height = box.h;
    out.getContext('2d').drawImage(cv, box.x, box.y, box.w, box.h, 0, 0, box.w, box.h);
    const blob = await new Promise((res) => out.toBlob(res, 'image/png'));
    try {
      const url = await api.saveAttachment(new Uint8Array(await blob.arrayBuffer()), 'png');
      const cssW = Math.round(box.w / draw.dpr);
      closeDraw();
      if (target && editor.contains(target)) {
        domStep(() => { target.setAttribute('src', url); target.setAttribute('width', String(cssW)); }); // one Undo step: the old sketch back
        changed();
      } else {
        insertNodes(`<img class="att-drawing" src="${esc(url)}" width="${cssW}">`);
      }
    } catch {
      toast('Could not save the drawing');
    }
  });

  // ================================================================ photo resizing
  const handle = $('#imgHandle');
  V.resizing = false;
  const MIN_IMG = 60;
  function selectedImage() {
    const img = editor.querySelector('img.sel-img');
    return img && editor.contains(img) ? img : null;
  }
  function selectImage(img) {
    $$('#editor .sel-img').forEach((i) => i !== img && i.classList.remove('sel-img'));
    const r = document.createRange();
    r.selectNode(img);
    const s = getSelection();
    s.removeAllRanges();
    s.addRange(r);
    img.classList.add('sel-img');
    placeHandle();
  }
  function placeHandle() {
    const img = selectedImage();
    if (!img || V.hidden || V.note?.rolled) { handle.hidden = true; return; }
    const r = img.getBoundingClientRect();
    const box = $('#scroller').getBoundingClientRect();
    if (r.bottom < box.top + 4 || r.bottom > box.bottom - 2) { handle.hidden = true; return; }
    handle.hidden = false;
    handle.style.left = `${Math.min(r.right, box.right - 10)}px`;
    handle.style.top = `${r.bottom}px`;
  }
  function setImgWidth(img, w) {
    const max = textWidth();
    w = Math.round(Math.max(Math.min(MIN_IMG, max), Math.min(max, w)));
    domStep(() => { img.classList.remove('w-s', 'w-m'); img.setAttribute('width', String(w)); });
    changed();
    placeHandle();
  }
  handle.addEventListener('pointerdown', (e) => {
    const img = selectedImage();
    if (!img) return;
    e.preventDefault();
    if (needsResizeWarning()) { resizeWarning(); return; }
    handle.setPointerCapture(e.pointerId);
    V.resizing = true;
    body.classList.add('resizing');
    // the whole drag is one Undo step: only this photo's size counts (not its selection look)
    const rec = domRecord((r) => r.target === img && (r.attributeName === 'width' || (r.attributeName === 'class' && /\bw-[sm]\b/.test(r.oldValue || ''))));
    const startX = e.clientX;
    const startW = img.getBoundingClientRect().width;
    const max = textWidth();
    const min = Math.min(MIN_IMG, max);
    const move = (ev) => {
      const w = Math.round(Math.max(min, Math.min(max, (startW + ev.clientX - startX) / zoomNow())));
      img.classList.remove('w-s', 'w-m');
      img.setAttribute('width', String(w));
      placeHandle();
    };
    const up = () => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', up);
      handle.removeEventListener('pointercancel', up);
      V.resizing = false;
      body.classList.remove('resizing');
      rec.end();
      changed();
      placeHandle();
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', up);
    handle.addEventListener('pointercancel', up);
  });
  $('#scroller').addEventListener('scroll', placeHandle, { passive: true });
  window.addEventListener('resize', placeHandle);
  editor.addEventListener('load', placeHandle, true);

  Object.assign(K, { hideCtx, showMenu, ctxOpen, togglePlay, stopPlay, voiceChip, rec, startRecording, stopRecording, stopRecordingNow, keepClip, dropClip,
    openDraw, closeDraw, drawUndo,
    handle, selectImage, placeHandle });
})();
