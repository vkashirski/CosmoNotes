'use strict';
// CosmoNotes "All notes" window, part 2 of 8: rendering, drag & drop, note and group cards, the group header
// (src/list.js until 1.1.28; the parts load in order from list.html. How they share names: ai-context/splitting-code.md)
(() => {
  const K = window.COSMO_LIST_KIT;
  const { V, S, $, $$, GCOLORS, THEMES, SIZES, sizeNow, themeNow, ICON, cardsTabNow, navBack, sel, h, when, full,
    plural, tilt, live, groupById, childGroups, chainOf, subtreeIds, notesInTree, groupHere, isInside, noteIsLocked,
    groupIsLocked, isShut, noteById, lockedOnes, favourites, sortItems, groupShown, finding, noteFits, groupFits,
    knownTags, pinnedTab, sortOn, placeOf, cardKey, spotsAt, pushInto, moveOne, arrange, sortPrefs } = K;
  // defined in a later part:
  const selItems = K.later('selItems'), starBtn = K.later('starBtn'), lockBtn = K.later('lockBtn'),
    pickCard = K.later('pickCard'), clearSel = K.later('clearSel'), paintCards = K.later('paintCards'),
    paintBulk = K.later('paintBulk'), bulkMenu = K.later('bulkMenu'), renderBin = K.later('renderBin'),
    renderSettings = K.later('renderSettings'), modal = K.later('modal'), hideCtx = K.later('hideCtx'), noteMenu = K.later('noteMenu'),
    groupMenu = K.later('groupMenu'), paintFxPause = K.later('paintFxPause'), trashNote = K.later('trashNote'),
    paintLockBar = K.later('paintLockBar'), openGroupView = K.later('openGroupView'),
    paintEditPop = K.later('paintEditPop'), newNote = K.later('newNote'),
    clearSearch = K.later('clearSearch'), openRemindSheet = K.later('openRemindSheet'), paintTabs = K.later('paintTabs'),
    paintSide = K.later('paintSide'), openSoloSheet = K.later('openSoloSheet'), soloMenu = K.later('soloMenu'),
    paintSort = K.later('paintSort');
  const R = window.COSMO_REMIND;
  // 1.3.27: evening colours (src/evening.js): each light paper's evening shade for the cards. --evp on the body says how far
  // into the evening it is (main's clock); a card whose note has them on (.eve) mixes in by it (list-cards.css)
  const EVE = window.COSMO_EVENING;
  if (EVE) document.head.append(Object.assign(document.createElement('style'), { textContent: EVE.css('.card') }));
  const paintEvening = () => document.body.style.setProperty('--evp', String(Number(V.state.settings.evePhase) || 0));
  if (S.list.onEvening) S.list.onEvening((p) => { V.state.settings.evePhase = p; paintEvening(); });

  // ---------- rendering
  function render(animate = false) {
    const liveNotes = live();
    const binned = V.state.notes.filter((n) => n.deletedAt);
    if (V.openGroup && (!groupById(V.openGroup) || !groupById(V.openGroup).open || !groupHere(V.openGroup))) {
      // the group went away (deleted, ungrouped or locked again): go to the nearest level that still exists
      const up = chainOf(V.openGroup).find((g) => g.id !== V.openGroup && g.open && groupHere(g.id));
      V.openGroup = up ? up.id : null;
    }
    // a group tab (V.tabRoot) holds while the view is that group or inside it, and the group is still a tab; else this is
    // the Notes tab again (the group was unpinned, ungrouped, deleted or locked again, or the mouse's Back went outside it)
    if (V.tabRoot && (V.tab !== 'notes' || !pinnedTab(V.tabRoot) || !V.openGroup || !(V.openGroup === V.tabRoot || isInside(V.openGroup, V.tabRoot)))) V.tabRoot = null;
    if (String(V.lastTab).startsWith('g:') && !pinnedTab(V.lastTab.slice(2))) V.lastTab = 'notes';
    // every move between group levels (opening a group, the back button, the path, Esc…) is remembered
    // for the mouse's back and forward buttons, like in a web browser
    if (V.openGroup !== V.shownGroup) {
      if (!V.navigating) { navBack.push(V.shownGroup); if (navBack.length > 100) navBack.shift(); V.navFwd = []; }
      V.shownGroup = V.openGroup;
    }
    document.body.dataset.theme = themeNow();
    paintEvening();
    document.body.classList.toggle('dark', !!THEMES.find((t) => t.id === themeNow()).dark);
    $('#cNotes').textContent = liveNotes.length;
    $('#cBin').textContent = binned.length;
    const favNow = favourites();
    $('#cFavs').textContent = favNow.notes.length + favNow.groups.length;
    const lockNow = lockedOnes();
    $('#cLocks').textContent = lockNow.notes.length + lockNow.groups.length + lockNow.hidden;
    paintTabs();
    if (K.FX) paintFxPause();
    $('#viewNotes').hidden = !cardsTabNow();
    $('#viewNotes').classList.toggle('favs', V.tab === 'favs' || V.tab === 'locks');
    paintLockBar();
    $('#viewBin').hidden = V.tab !== 'bin';
    $('#viewSettings').hidden = V.tab !== 'settings';
    $('#cards').classList.toggle('anim', animate);
    $('#binCards').classList.toggle('anim', animate);
    const size = sizeNow();
    for (const box of [$('#cards'), $('#binCards')]) {
      box.classList.remove(...SIZES.map((x) => `size-${x}`));
      box.classList.add(`size-${size}`);
    }
    const inGroup = V.openGroup ? groupById(V.openGroup) : null;
    $('#q').placeholder = V.tab === 'favs' ? 'Search your favourites' : V.tab === 'locks' ? 'Search your locked notes' : inGroup ? 'Search your notes inside this group' : 'Search your notes';
    $('#qClear').hidden = !V.query;
    $('#bqClear').hidden = !V.binQuery;
    $('#btnNew').title = inGroup ? `New note inside “${inGroup.name || 'this group'}”` : 'New note';
    if (cardsTabNow()) { paintTagRow(); renderNotes(liveNotes, animate); }
    else paintBulk();
    if (V.tab === 'bin') renderBin(binned);
    if (V.tab === 'settings') renderSettings();
    filterDone(); // 1.4.31
    paintSort(); // 1.5.12: the sort button shows when sorting is off
  }

  // ---------- 1.4.10: tags. The row under the search box: every tag in use (the picked ones first, then A–Z); a click
  // picks or drops one; with two or more picked, All / Any. A card's own tags under its words: a click picks that tag.
  // 1.4.31 (the owner's wish): a press shows at once (only the row is painted), then the notes are filtered under a spinner:
  // the browser paints the row and the spinner first (a frame, then a turn), then render(). Presses in a row: only the last
  // one filters. render() ends the spinner, whoever calls it.
  let filterJob = 0;
  function setTagPick(list) {
    V.tagPick = list;
    paintTagRow();
    paintSide(); // 1.4.44: the sidebar's tags show the press at once too
    filterSoon();
  }
  function filterSoon() {
    const job = ++filterJob;
    $('#cards').classList.add('filtering');
    $('#filterSpin').classList.add('on');
    requestAnimationFrame(() => setTimeout(() => {
      if (job !== filterJob) return;
      render();
      $('#viewNotes').scrollTop = 0;
    }, 0));
  }
  function filterDone() {
    $('#cards').classList.remove('filtering');
    $('#filterSpin').classList.remove('on');
  }
  const toggleTag = (t) => setTagPick(V.tagPick.includes(t) ? V.tagPick.filter((x) => x !== t) : [...V.tagPick, t]);
  const pickTag = (t) => { if (!V.tagPick.includes(t)) setTagPick([...V.tagPick, t]); };
  function paintTagRow() {
    const row = $('#tagRow');
    const known = knownTags();
    const have = new Set(known.map((k) => k.tag));
    if (V.tagPick.some((t) => !have.has(t))) V.tagPick = V.tagPick.filter((t) => have.has(t)); // its last note went
    row.hidden = !known.length;
    row.classList.toggle('picking', V.tagPick.length > 0); // 1.4.30: the others fade (list-base.css)
    if (row.hidden) return;
    const picked = known.filter((k) => V.tagPick.includes(k.tag));
    const rest = known.filter((k) => !V.tagPick.includes(k.tag));
    const chip = ({ tag, count }) => h('button', {
      class: 'tagchip' + (V.tagPick.includes(tag) ? ' on' : '') + (tagStyle(tag) ? ' tc' : ''), style: tagStyle(tag) || null, // 1.4.30: its colour
      title: V.tagPick.includes(tag) ? 'Click to stop filtering by it' : `Show only what has it (${count})`,
      onclick: () => toggleTag(tag),
    }, `#${tag}`, h('small', {}, String(count)));
    const any = !!V.state.settings.tagAny;
    const setAny = (v) => { if (v === any) return; V.state.settings.tagAny = v; S.settings.set({ tagAny: v }); paintTagRow(); filterSoon(); };
    row.replaceChildren(...[
      h('span', { class: 'tagico', title: 'Tags: click one to filter, or type #tag in the search', html: ICON.tag }),
      h('div', { class: 'tagchips' }, ...picked.map(chip), ...rest.map(chip)),
      V.tagPick.length >= 2 ? h('div', { class: 'seg tagmode', title: 'All: has every picked tag · Any: has one of them' },
        h('button', { class: any ? '' : 'on', onclick: () => setAny(false) }, 'All'),
        h('button', { class: any ? 'on' : '', onclick: () => setAny(true) }, 'Any')) : null,
      V.tagPick.length ? h('button', { class: 'qclear tagclear', title: 'Stop filtering by tags', html: ICON.x, onclick: () => setTagPick([]) }) : null,
    ].filter(Boolean));
  }
  // 1.4.30: a tag's colour (settings.tagColors, src/tags.js COLORS): '' = the usual look
  const tagStyle = (t) => (window.COSMO_TAGS ? window.COSMO_TAGS.chipStyle(t, V.state.settings.tagColors) : '');
  function tagPills(tags) {
    if (!tags || !tags.length) return null;
    return h('div', { class: 'ctags' }, ...tags.map((t) => h('button', {
      class: 'ctag' + (tagStyle(t) ? ' tc' : ''), style: tagStyle(t) || null, title: `Show only what has #${t}`, draggable: 'false',
      onclick: (e) => { e.stopPropagation(); pickTag(t); },
    }, `#${t}`)));
  }

  const PICTURE_ONLY = ['\u{1F5BC}\uFE0F Photo', '\u270F\uFE0F Drawing']; // must match collect() in note.js
  function fitThumb(img) {
    const bw = img.clientWidth; const bh = img.clientHeight;
    if (bw && bh && (img.naturalWidth < bw || img.naturalHeight < bh)) { img.style.maxHeight = `${bh}px`; img.classList.add('small'); } // never taller than the box was
    img.classList.remove('wait');
  }
  // 1.1.46: a picture among the words is as wide as in the note, measured in letters: a picture as wide as 5 letters
  // of the note's text is 5 letters of the card's text (never wider than the card, never bigger than the picture)
  function fitPic(img, p) {
    if (!p.px && !p.pct) {
      // full width in the note: as wide as the picture itself, up to the text's width
      const w = Math.min(img.naturalWidth || p.tw, p.tw);
      img.style.setProperty('--pw', `${Math.round((w / p.fs) * 10) / 10}em`);
    }
    if (img.naturalWidth && img.clientWidth > img.naturalWidth) img.style.maxWidth = `${img.naturalWidth}px`;
    img.classList.remove('wait');
    const body = img.closest('.body');
    if (body) markMore([body]);
  }
  // 1.3.11: one run of words in the look the note gives it (store.js cardRuns makes the runs; CARD_RUN_KEYS there).
  // The same rules as the note's own CSS (src/css/note-text.css: code, links; the browser's own <mark>, <sub>…). The size
  // (k, 1.3.13) is worked out in store.js exactly as the note's CSS does it, nested elements and all.
  // Every value is checked again here: only the app's fonts, colours as #hex / rgb(), a size from 0.2 to 6.
  const RUN_FONT = { hand: 'var(--hand)', round: 'var(--ui)', medieval: 'var(--med)' };
  const RUN_COLOR = /^(#[0-9a-f]{3,8}|rgba?\([\d.,\s%]+\))$/i;
  const runCss = {
    f: (v) => (RUN_FONT[v] ? `font-family:${RUN_FONT[v]}` : ''),
    c: (v) => (RUN_COLOR.test(v) ? `color:${v}` : ''),
    bg: (v) => (RUN_COLOR.test(v) ? `background-color:${v}` : ''),
    k: (v) => (Number(v) > 0.2 && Number(v) < 6 ? `font-size:${Number(v)}em` : ''), // 1.3.13: the size, as the note works it out (store.js)
    b: () => 'font-weight:700',
    i: () => 'font-style:italic',
    u: () => 'text-decoration-line:underline',
    s: () => 'text-decoration-line:line-through',
    mk: () => 'background-color:Mark;color:MarkText',
    sub: () => 'vertical-align:sub',
    sup: () => 'vertical-align:super',
    code: () => 'font-family:Consolas,monospace;background-color:rgba(0,0,0,.06);border-radius:4px;padding:0 .2em',
    h: () => 'font-weight:700',
    a: () => 'color:var(--accent);text-decoration-line:underline',
  };
  // 1.4.21: done = a ticked line's run: struck through by itself, in its own size and font (a strike on the line was drawn
  // at the line's size, so not in the middle of bigger or smaller words: note-text.css cn-done)
  function runSpan(r, done = false) {
    if (!r || typeof r.t !== 'string') return '';
    if (done) r = { ...r, s: true };
    const css = [];
    for (const k of Object.keys(runCss)) if (r[k] !== undefined && r[k] !== null) css.push(runCss[k](r[k]));
    // underline and strike together: one text-decoration-line with both
    const deco = ['u', 's', 'a'].filter((k) => r[k]).length > 1 ? `text-decoration-line:${r.s ? 'line-through ' : ''}underline` : '';
    const style = css.filter(Boolean).filter((x) => !deco || !x.startsWith('text-decoration-line')).concat(deco || []).join(';');
    return style ? h('span', { class: 'run', style }, r.t) : r.t;
  }
  function cardBody(n) {
    const body = h('div', { class: 'body' });
    const title = (n.title || '').trim();
    // 1.3.3: a title with its own font (Title font in the note's ⋯ menu) shows in it here too
    const tfont = n.titleFont && n.titleFont !== n.font ? n.titleFont : null;
    if (n.locked) {
      body.append(h('div', { class: 'txt' }, h('span', { class: 't1', 'data-tfont': title ? tfont : null }, title || 'Locked note')));
      body.append(h('div', { class: 'lockmark', html: ICON.lockA }));
      return body;
    }
    const lines = (n.text || '').split('\n').map((s) => s.trim()).filter(Boolean);
    // 1.3.11: each line in the look it has in the note (store.js cardRuns; null = plain)
    const runs = Array.isArray(n.runs) && n.runs.length === lines.length ? n.runs : null;
    const words = (i, done) => (runs && Array.isArray(runs[i]) ? runs[i] : [{ t: lines[i] }]).map((r) => runSpan(r, done));
    // 1.1.22: checklist lines get their box (ticked or not) like in the note; `checks` has one letter per line (main.js)
    const marks = typeof n.checks === 'string' ? n.checks : '';
    // 1.1.46: each line is its own row (`.ln`), so the card can tell how many fit (markMore)
    const line = (i, cls) => {
      const mk = marks[i]; const box = mk === 'o' || mk === 'x' ? h('span', { class: 'cb' + (mk === 'x' ? ' done' : ''), 'aria-hidden': 'true' }) : null;
      const txt = box ? h('span', { class: 'ck' + (mk === 'x' ? ' done' : '') }, ...words(i, mk === 'x')) : words(i);
      return h('span', { class: 'ln' + (cls ? ` ${cls}` : '') }, box, ...[].concat(txt));
    };
    // A note that is just a picture or drawing gets the stand-in text "🖼️ Photo" / "✏️ Drawing" (for search and
    // the window title). The card already shows the picture, so it doesn't repeat that line.
    if (n.firstImage && lines.length === 1 && PICTURE_ONLY.includes(lines[0])) lines.length = 0;
    const total = lines.length ? Math.max(lines.length, n.lines || 0) : 0; // n.lines: the whole note (text is cut at 600 letters)
    body.dataset.lines = String(total);
    // 1.3.13: a note zoomed out (Ctrl + wheel) shows its words smaller on its card too (never bigger: the card is a preview)
    const z = Number(n.zoom); if (z > 0 && z < 1) body.style.setProperty('--nz', String(z));
    if (n.firstImage && !lines.length && !title) {
      // only a picture: it fills the card as before (1.1.22: a small one keeps its own size)
      body.append(h('img', { class: 'thumb wait only', src: n.firstImage, alt: '', draggable: 'false', onerror: (e) => e.target.remove(), onload: (e) => fitThumb(e.target) }));
      return body;
    }
    if (!title && !lines.length) {
      body.append(h('div', { class: 'txt empty' }, 'Empty note'));
      return body;
    }
    const rows = [];
    if (title) rows.push(h('span', { class: 'ln t1 tt', 'data-tfont': tfont }, title));
    lines.forEach((_, i) => rows.push(line(i, !title && i === 0 ? 't1' : '')));
    // 1.1.46: the picture sits where it is in the note, between the same lines. Further down than the words the list
    // gets (600 letters), it isn't shown at all; further down than the card shows, it is cut off like the words.
    const p = n.firstImage && n.pic && typeof n.pic === 'object' ? n.pic : n.firstImage ? { at: lines.length, fs: 23, tw: 300 } : null;
    if (p && (p.at < lines.length || (p.at === lines.length && lines.length === total))) {
      const pw = p.px ? `${Math.round((p.px / p.fs) * 10) / 10}em` : p.pct ? `${p.pct}%` : null;
      const img = h('img', {
        class: 'pic wait' + (p.d ? ' drawing' : ''), src: n.firstImage, alt: '', draggable: 'false',
        style: pw ? `--pw:${pw}` : null,
        onerror: (e) => { const b = e.target.closest('.body'); e.target.remove(); if (b) markMore([b]); },
        onload: (e) => fitPic(e.target, p),
      });
      rows.splice((title ? 1 : 0) + p.at, 0, img);
      body.dataset.pic = '1';
    } else if (n.firstImage) body.dataset.pic = '0'; // a picture the card doesn't show
    body.append(h('div', { class: 'txt' }, rows));
    return body;
  }
  // 1.1.46: when a note has more than its card shows, the bottom of the card fades out (1.1.48: no "+3 lines" any
  // more, the owner didn't like it; a stronger fade instead). Read every card first, then change them, so the window
  // lays itself out once.
  function markMore(bodies) {
    const found = [];
    for (const body of bodies) {
      const txt = body.querySelector(':scope > .txt');
      if (!txt || !body.clientHeight) continue;
      const pad = parseFloat(getComputedStyle(body).paddingBottom) || 0;
      const bottom = body.clientHeight - pad + 1;
      // a line counts as shown only when all of it fits (the title isn't counted: it isn't one of the lines)
      let shown = 0; let cut = false;
      for (const el of txt.children) {
        if (el.offsetTop + el.offsetHeight > bottom) cut = true;
        else if (el.classList.contains('ln') && !el.classList.contains('tt')) shown++;
      }
      found.push([body, cut || shown < (Number(body.dataset.lines) || 0) || body.dataset.pic === '0']);
      body.dataset.m = '1'; // measured (1.2.3: a refresh measures again only cards that are new or never were)
    }
    for (const [body, on] of found) body.classList.toggle('more', on);
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => markMore(document.querySelectorAll('.card > .body, .sheet > .body')));

  // ----- drag & drop: notes onto notes make a group, notes/groups onto groups go inside
  function startDrag(e, item, card) {
    e.stopPropagation();
    V.drag = item;
    V.madeOn = null;
    hideCtx();
    // dragging one of several selected cards moves all of them
    const key = (item.kind === 'group' ? 'g:' : 'n:') + item.id;
    if (sel.size > 1 && sel.has(key)) {
      // 1.3.28: shut ones (isShut) stay where they are
      V.drag.many = selItems().map((it) => ({ id: it.id, kind: it.kind })); // 1.4.82: locked ones too
      const chip = h('div', { class: 'dragchip' }, `${V.drag.many.length} selected`);
      document.body.append(chip);
      e.dataTransfer.setDragImage(chip, 20, 16);
      setTimeout(() => chip.remove(), 0);
    }
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', item.id);
    // the drag's look from the next frame on, and only while this drag still goes on: a drag over within one frame (a
    // quick flick) had already ended, and left its card faded and the back button glowing (1.5.2)
    requestAnimationFrame(() => {
      if (V.drag !== item) return;
      card.classList.add('dragging');
      if (V.drag && V.drag.many) $$('#cards .card.sel').forEach((c) => c.classList.add('dragging'));
      document.body.classList.add('is-dragging');
    });
  }
  function endDrag() {
    V.drag = null;
    document.body.classList.remove('is-dragging');
    $$('.dragging, .drop-on').forEach((el) => el.classList.remove('dragging', 'drop-on'));
    if (V.renderLater) { V.renderLater = false; render(); }
  }
  function dropTarget(el, canDrop, onDrop, label) {
    const ok = () => V.drag && canDrop();
    el.addEventListener('dragenter', (e) => { if (ok()) { e.preventDefault(); el.classList.add('drop-on'); if (label) el.dataset.drop = label(); } });
    el.addEventListener('dragover', (e) => { if (ok()) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; el.classList.add('drop-on'); } });
    el.addEventListener('dragleave', (e) => { if (!el.contains(e.relatedTarget)) el.classList.remove('drop-on'); });
    el.addEventListener('drop', async (e) => {
      if (!ok()) return;
      e.preventDefault();
      const d = V.drag;
      el.classList.remove('drop-on');
      await onDrop(d);
    });
  }
  // where a dragged thing currently lives
  const locationOf = (d) => (d.kind === 'group' ? (groupById(d.id)?.parentId || null) : (V.state.notes.find((n) => n.id === d.id)?.groupId || null));
  // can the dragged thing move into group `gid` (null = top level)? (1.3.28: never into a shut group; 1.4.82: a shut card
  // itself moves, the owner's wish)
  function canMoveInto(d, gid) {
    if (locationOf(d) === (gid || null) || (gid && isShut('group', groupById(gid)))) return false;
    if (d.kind === 'group' && gid && (gid === d.id || isInside(gid, d.id))) return false;
    return true;
  }
  // the same for everything being dragged (one card, or all the selected ones)
  const dragList = (d) => d.many || [d];
  function canMove(d, gid) {
    const list = dragList(d);
    if (list.some((x) => x.kind === 'group' && gid && (gid === x.id || isInside(gid, x.id)))) return false;
    return list.some((x) => canMoveInto(x, gid));
  }
  async function moveInto(d, gid) {
    // 1.4.9: several cards move in one go, so one Ctrl+Z puts them all back
    if (d.many) { await S.groups.moveMany(d.many.filter((x) => canMoveInto(x, gid)).map((x) => x.id), gid || null); clearSel(); return; }
    if (canMoveInto(d, gid)) await S.groups.moveTo(d.id, gid || null);
  }

  // ---------- moving cards yourself (1.4.82 Free and My order; one way since 1.5.12, the owner's wish; list/base.js
  // arrange). V.layout = where the cards shown sit: { place, sorted, cols, cells: Map key → [col, row], spots } while the
  // top level or a group is shown (sorted: the cards follow the sort, one after another), else null.
  // A drop on a card's middle always does what it always did (a group, or inside). A drop at a card's left or right edge,
  // or in the gap between two, goes there (.insmark shows where, the cards on both sides make room; the cards after it
  // move on, as far as the first gap). A drop on an empty spot goes there (.spotghost shows it). Either one turns sorting
  // off: what you see stays as it is, with that one change. Locked cards move like the others.
  V.layout = null;
  V.insert = null; // while dragging: { key, after } next to a card, or { cell } an empty spot (target)
  V.madeOn = null; // 1.5.12: the note a group is being made on (a drop on its middle): the new group takes its spot
  const shownHere = (key) => !!(V.layout && V.layout.cells.has(key));
  const dragKey = (d) => (d.kind === 'group' ? 'g:' : 'n:') + d.id;
  // what to save for the place shown: every card's spot, plus the spots of cards not shown now (a note a reminder hides…)
  // where no card shown sits
  function spotsToSave(spots, place) {
    const used = new Set(Object.values(spots).map((s) => `${s[0]},${s[1]}`));
    const out = { ...spots };
    for (const [k, s] of Object.entries(spotsAt(place))) if (!out[k] && !used.has(`${s[0]},${s[1]}`)) { out[k] = s; used.add(`${s[0]},${s[1]}`); }
    return out;
  }
  // a drop: the new spots of the place shown are saved, and sorting turns off (1.5.12: a drag is the way to turn it off)
  function saveSpots(spots, lifted = [], e = null, place = V.layout.place) {
    const all = { ...(V.state.settings.listSpots || {}), [place]: spotsToSave(spots, place) };
    V.state.settings.listSpots = all;
    const patch = { listSpots: { [place]: all[place] }, spotsByHand: true };
    if (sortOn()) { V.state.settings.listSort = { ...sortPrefs(), on: false }; patch.listSort = V.state.settings.listSort; }
    glide(lifted, e, () => render());
    S.settings.set(patch);
  }
  // with sorting off, a card that just got its spot (a new note goes first) keeps it: saved at once, so it stays put
  function keepSpots(place, spots) {
    const all = { ...(V.state.settings.listSpots || {}), [place]: spotsToSave(spots, place) };
    V.state.settings.listSpots = all;
    S.settings.set({ listSpots: { [place]: all[place] } });
  }
  // a new group (no spot yet) made by a drop on a note's middle takes that note's spot
  function madeOnSpot(place) {
    const on = V.madeOn;
    if (!on) return null;
    const s = spotsAt(place)[`n:${on}`];
    return (it) => (it.kind === 'group' && it.notes.some((n) => n.id === on) ? s : null);
  }
  // 1.4.83 (the owner's wish): after a move the cards glide to their new places (FLIP: measured before and after `change`,
  // then each slides from where it was). The ones picked up fly from where they were dropped (`e`), lifted and on top of
  // the others. On `translate` / `scale`, so the card's tilt (`transform`) stays; none when the system asks for less motion
  function glide(lifted, e, change) {
    const box = $('#cards');
    const was = new Map([...box.children].filter((c) => c.dataset.key).map((c) => [c.dataset.key, c.getBoundingClientRect()]));
    change();
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // only the cards seen before or after: a move can shift a hundred cards, and animating the ones off screen made
    // every drop lag (1.5.12)
    const v = $('#viewNotes').getBoundingClientRect();
    const seen = (r) => r.bottom > v.top && r.top < v.bottom;
    for (const c of box.children) {
      const k = c.dataset.key;
      const b = was.get(k);
      if (!b || !c.animate) continue;
      const a = c.getBoundingClientRect();
      if (!seen(a) && !seen(b)) continue;
      const up = lifted.includes(k);
      const i = up ? lifted.indexOf(k) : 0;
      // a card picked up starts under the mouse (the next ones a little behind it), the others where they were
      const dx = up && e ? e.clientX - (a.left + a.width / 2) + i * 10 : b.left - a.left;
      const dy = up && e ? e.clientY - (a.top + a.height / 2) + i * 10 : b.top - a.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && !up) continue;
      // the card picked up has a fixed lifted shadow while it lands (.landing): only translate / scale are animated, which
      // the GPU moves without painting again; an animated filter painted the card on every frame (1.5.12)
      if (up) { c.classList.remove('dragging'); c.classList.add('landing'); c.style.zIndex = String(30 - i); }
      const run = c.animate(up
        ? [{ translate: `${dx}px ${dy}px`, scale: '1.08' }, { translate: '0 0', scale: '1' }]
        : [{ translate: `${dx}px ${dy}px` }, { translate: '0 0' }],
      { duration: up ? 380 : 300, easing: 'cubic-bezier(.22,.9,.3,1)' });
      if (up) run.onfinish = run.oncancel = () => { c.style.zIndex = ''; c.classList.remove('landing'); };
    }
  }
  // the grid's measures (CSS px)
  function gridOf(box) {
    const cs = getComputedStyle(box);
    const px = (v) => parseFloat(v) || 0;
    return { cs, cw: px(cs.getPropertyValue('--cw')) || 156, ch: px(cs.getPropertyValue('--ch')) || 168, cg: px(cs.columnGap), rg: px(cs.rowGap) };
  }
  function colsOf(box) {
    const { cs, cw, cg } = gridOf(box);
    const w = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    return Math.max(1, Math.floor((w + cg) / (cw + cg)));
  }
  // ---- 1.5.15: measured once per drag. A dragover comes on every mouse move; measuring every card there (and reading
  // computed styles) made the browser lay the whole list out again each time, which lagged on a real list. The cards
  // don't move while a drag goes on (the room beside a drop is a `translate`, the empty-spot outline has its own spot),
  // so where each sits is read once, at the drag's first dragover, and again only after a scroll or a new layout.
  // D = { drag, layout, cols, x0, y0 (the grid's first spot on screen), cw, ch, cg, rg, els: Map key → card element,
  // rect: Map key → its layout box on screen (without tilt or room: 1.4.85), moving, rest, who / restWho: Map spot index
  // → key, plans: Map target → plan }
  let D = null;
  const idxOf = (c, cols) => c[1] * cols + c[0];
  function measure(d) {
    if (D && D.drag === d && D.layout === V.layout && !D.stale) return D;
    const box = $('#cards');
    const { cs, cw, ch, cg, rg } = gridOf(box);
    const br = box.getBoundingClientRect();
    const cols = V.layout.cols;
    const els = new Map(); const rect = new Map();
    const at0 = new Map(); // each offsetParent's place on screen, read once
    for (const c of box.children) {
      if (!c.classList.contains('card') || !shownHere(c.dataset.key)) continue;
      els.set(c.dataset.key, c);
      const p = c.offsetParent;
      if (!at0.has(p)) {
        const pr = p ? p.getBoundingClientRect() : { left: 0, top: 0 };
        at0.set(p, [pr.left + (p ? p.clientLeft - p.scrollLeft : 0), pr.top + (p ? p.clientTop - p.scrollTop : 0)]);
      }
      const left = at0.get(p)[0] + c.offsetLeft;
      const top = at0.get(p)[1] + c.offsetTop;
      rect.set(c.dataset.key, { left, top, right: left + c.offsetWidth, bottom: top + c.offsetHeight, width: c.offsetWidth, height: c.offsetHeight });
    }
    const mine = new Set(dragList(d).map(dragKey));
    const moving = [...els.keys()].filter((k) => mine.has(k)); // in the order they are shown
    const rest = new Map([...V.layout.cells].filter(([k]) => !mine.has(k) || !els.has(k)));
    const who = new Map([...V.layout.cells].map(([k, c]) => [idxOf(c, cols), k]));
    const restWho = new Map([...rest].map(([k, c]) => [idxOf(c, cols), k]));
    D = { drag: d, layout: V.layout, cols, x0: br.left + parseFloat(cs.paddingLeft), y0: br.top + parseFloat(cs.paddingTop),
      cw, ch, cg, rg, els, rect, moving, rest, who, restWho, plans: new Map() };
    return D;
  }
  // the grid's spot under the mouse ([column, row]; the gaps between cards split in half). Anywhere in the view counts:
  // right of the last column is the last column, below the last row is a new row
  const spotUnder = (m, e) => [
    Math.min(m.cols - 1, Math.max(0, Math.floor((e.clientX - m.x0 + m.cg / 2) / (m.cw + m.cg)))),
    Math.max(0, Math.floor((e.clientY - m.y0 + m.rg / 2) / (m.ch + m.rg))),
  ];
  const cellOfIdx = (i, cols) => [i % cols, Math.floor(i / cols)];
  // what a drop would change: { moved: { key: [col, row] } of every card that moves, order } or null when nothing would.
  // Next to a card it goes into that card's spot (after it: the next spot; before it with a free spot just before it:
  // that one): one card moved forward slides the cards between back into its place, otherwise the cards from there move
  // on to the first gap (list/base.js moveOne, pushInto). On an empty spot the card grabbed goes there, other selected
  // ones take the next free spots after it
  function planDrop(d, at) {
    const m = measure(d);
    const sig = at.cell ? `c${at.cell}` : `${at.key}${at.after ? '>' : '<'}`;
    if (m.plans.has(sig)) return m.plans.get(sig);
    const { moving, rest, cols } = m;
    let plan = null;
    if (moving.length) {
      const first = moving.includes(dragKey(d)) ? dragKey(d) : moving[0];
      const order = [first, ...moving.filter((k) => k !== first)];
      let next;
      if (at.cell) {
        next = new Map(rest);
        const used = new Set(m.restWho.keys());
        let i = idxOf(at.cell, cols);
        for (const k of order) {
          while (used.has(i)) i++;
          next.set(k, cellOfIdx(i, cols)); used.add(i);
        }
      } else if (moving.length === 1) {
        next = moveOne(rest, moving[0], idxOf(V.layout.cells.get(moving[0]), cols), insertIndex(m, at), cols);
      } else {
        next = pushInto(rest, moving, insertIndex(m, at), cols);
      }
      const out = {};
      for (const [k, c] of next) { const was = V.layout.cells.get(k); if (!was || was[0] !== c[0] || was[1] !== c[1]) out[k] = c; }
      if (Object.keys(out).length) plan = { moved: out, order };
    }
    m.plans.set(sig, plan);
    return plan;
  }
  function insertIndex(m, at) {
    const c = m.rest.get(at.key);
    const i = idxOf(c, m.cols);
    if (at.after) return i + 1;
    return c[0] > 0 && !m.restWho.has(i - 1) ? i - 1 : i;
  }
  const EDGE = 0.3; // the outer 30% of a card on each side: a drop there goes next to it; its middle makes a group
  // where a drop at the mouse goes: { key, after } next to a card (the cards after it move on), { cell } an empty spot,
  // or null (a card's middle, or nothing would change). Only arithmetic on what measure() read: nothing is laid out
  function dropAt(e, d) {
    if (!V.layout || !d) return null;
    const m = measure(d);
    if (!m.moving.length) return null;
    const x = e.clientX;
    const cell = spotUnder(m, e);
    const there = m.who.get(idxOf(cell, m.cols)) || null;
    const r = there && m.rect.get(there);
    const inside = r && x >= r.left && x <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    let at;
    if (inside) {
      const rel = (x - r.left) / r.width;
      if (rel > EDGE && rel < 1 - EDGE) return null;
      if (m.moving.includes(there)) return null; // next to itself: nothing changes
      at = { key: there, after: rel >= 0.5 };
    } else if (e.target && e.target.closest && e.target.closest('#cards .card')) {
      return null; // over a card's own box (tilted) but not its spot: that card's drop (a group) decides
    } else if (!there || m.moving.includes(there) || !r) {
      at = { cell };
    } else {
      at = { key: there, after: x > (r.left + r.right) / 2 };
    }
    // next to a card whose spot there is free: that is a drop on the empty spot
    if (at.key) {
      const i = insertIndex(m, at);
      if (!m.restWho.has(i)) at = { cell: cellOfIdx(i, m.cols) };
    }
    return planDrop(d, at) ? at : null;
  }
  // 1.5.16 (the owner's wish): with sorting on, a drop starts a new order of your own from what you see. When this place
  // already has one saved that differs from what you see, it would be lost, so it asks first: Replace makes the drop, Cancel
  // changes nothing. The way back to the saved order is turning sorting off (1.5.17: the hint says so; no third button)
  const DROP_ASK = {
    title: 'Lose your unsorted layout?',
    text: 'Moving a card while the list is sorted makes a new layout. The one you had before sorting will be lost.',
    tip: 'To see it, cancel and turn off Sorted.',
    okLabel: 'Move and replace',
  };
  // (a saved layout the same as the sorted one shown loses nothing: turning Sorted off and on again, say. 1.5.18)
  const savedHere = (lay) => Object.entries(spotsAt(lay.place)).some(([k, s]) => { const c = lay.cells.get(k); return c && (c[0] !== s[0] || c[1] !== s[1]); });
  async function drop(d, at, e = null) {
    const plan = planDrop(d, at);
    D = null;
    if (!plan) return;
    const lay = V.layout;
    const spots = { ...lay.spots, ...plan.moved };
    if (lay.sorted && savedHere(lay)) {
      if (!(await modal({ ...DROP_ASK, icon: ICON.sort }))) return;
      if (V.layout.place !== lay.place) return; // (another place shown meanwhile)
      e = null; // the card is no longer under the mouse: it doesn't fly from there
    }
    saveSpots(spots, plan.order, e, lay.place);
    if (d.many) clearSel();
  }
  {
    const view = $('#viewNotes'); const box = $('#cards');
    const ghost = h('div', { class: 'spotghost', hidden: true });
    const mark = h('div', { class: 'insmark', hidden: true });
    // what is drawn now: the page is written only when the target changes, never on a dragover that changes nothing
    let shown = ''; let roomed = [];
    const unroom = () => { for (const c of roomed) c.classList.remove('room-l', 'room-r'); roomed = []; };
    const hide = () => { ghost.hidden = true; ghost.remove(); mark.hidden = true; mark.remove(); unroom(); V.insert = null; shown = ''; };
    // the grid's own ground: the cards area and the empty view around it, not the bars above it
    const onGround = (t) => t === view || t === $('#tip') || box.contains(t);
    // one bar, in the middle of the gap: "after A" and "before B" of the same gap draw the same bar. The cards on both
    // sides of it (on its row) make room
    function showMark(m, at) {
      const c = m.layout.cells.get(at.key);
      const side = at.after ? c[0] + 1 : c[0] - 1;
      const other = side >= 0 && side < m.cols ? m.els.get(m.who.get(idxOf([side, c[1]], m.cols))) : null;
      const left = at.after ? m.els.get(at.key) : other;
      const right = at.after ? other : m.els.get(at.key);
      const r = m.rect.get(at.key);
      const x = at.after ? r.right + m.cg / 2 : r.left - m.cg / 2;
      unroom();
      if (left && !left.classList.contains('dragging')) { left.classList.add('room-l'); roomed.push(left); }
      if (right && !right.classList.contains('dragging')) { right.classList.add('room-r'); roomed.push(right); }
      mark.style.left = `${Math.round(x - 2)}px`;
      mark.style.top = `${r.top}px`;
      mark.style.height = `${r.height}px`;
      if (mark.parentNode !== document.body) document.body.append(mark);
      mark.hidden = false;
    }
    function showGhost(cell) {
      ghost.style.gridColumn = String(cell[0] + 1); ghost.style.gridRow = String(cell[1] + 1);
      if (ghost.parentNode !== box) box.append(ghost);
      ghost.hidden = false;
    }
    // decided before a card's own handlers (capture), so a card's edge, a gap or an empty spot is a place to drop, not a group
    const over = (e) => {
      const at = V.drag && onGround(e.target) ? dropAt(e, V.drag) : null;
      if (!at) { if (V.insert) hide(); return null; }
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      const sig = at.cell ? `c${at.cell}` : `${at.key}${at.after ? '>' : '<'}`;
      if (sig !== shown) {
        if (!shown) $$('#cards .drop-on').forEach((c) => c.classList.remove('drop-on'));
        if (at.cell) {
          if (!mark.hidden) { mark.hidden = true; mark.remove(); unroom(); }
          showGhost(at.cell);
        } else {
          if (!ghost.hidden) { ghost.hidden = true; ghost.remove(); }
          showMark(D, at);
        }
        shown = sig;
      }
      V.insert = at;
      return at;
    };
    view.addEventListener('dragenter', over, true);
    view.addEventListener('dragover', over, true);
    view.addEventListener('drop', (e) => {
      const at = over(e);
      hide();
      if (!at) return;
      e.stopPropagation();
      e.preventDefault();
      drop(V.drag, at, e);
    }, true);
    view.addEventListener('dragleave', (e) => { if (!view.contains(e.relatedTarget)) hide(); });
    document.addEventListener('dragend', () => { if (V.insert || !ghost.hidden || !mark.hidden) hide(); D = null; }, true);
    // a scroll moves the cards on screen: measured again at the next dragover
    document.addEventListener('scroll', () => { if (D) D.stale = true; }, true);
    // a wider or narrower cards area: the cards are laid out again on the new number of columns
    if (window.ResizeObserver) {
      new ResizeObserver(() => {
        if (V.layout && !V.drag && colsOf(box) !== V.layout.cols) render();
      }).observe(box);
    }
  }

  function noteCard(n, i, { inGroup = false } = {}) {
    const shut = isShut('note', n); // 1.3.28: no buttons, no dragging; a click still opens it (its window asks for the PIN)
    const acts = shut ? null : h('div', { class: 'acts' },
      n.open
        ? h('button', { class: 'act', title: 'Close this note (keeps it here)', html: ICON.hide, onclick: (e) => { e.stopPropagation(); S.list.closeNote(n.id); } })
        : null, // 1.4.91: a click on the card opens it, so a closed note has no Open button
      inGroup ? h('button', { class: 'act', title: 'Take out of the group (up one level)', html: ICON.out, onclick: (e) => { e.stopPropagation(); S.groups.moveUp(n.id); } }) : null,
      noteIsLocked(n) ? null : h('button', { class: 'act', title: 'Move to Bin (Shift+click: no question)', html: ICON.trash, onclick: (e) => { e.stopPropagation(); trashNote(n, e.shiftKey); } }));
    const key = `n:${n.id}`;
    const foot = h('div', { class: 'foot' },
      h('span', { class: 'when', title: `Created ${full(n.createdAt)}\nLast edited ${full(n.updatedAt)}` },
        h('span', { class: 'cal', html: ICON.cal }), when(n.createdAt)),
      openTag(n),
      n.forNow || n.openUnlocked ? h('span', { class: 'ulk', title: n.forNow ? 'Unlocked until CosmoNotes restarts' : 'Unlocked for now. It locks again when you close the note', html: ICON.unlock }) : null,
      remIcon(n, shut),
      acts);
    // 1.4.16: a card stays when its note changes (refreshCard moves a new card's parts into it), so the card's own handlers
    // read the note as it is now, never the one it was built from
    const now = () => noteById(n.id) || n;
    const card = h('div', {
      class: 'card' + (n.eve ? ' eve' : '') + (n.remHidden ? ' remhid' : ''), // 1.3.27: evening colours; 1.4.1: hidden by a reminder
      'data-color': n.color,
      'data-font': n.font,
      'data-key': key,
      draggable: 'true', // 1.4.82: a locked one too
      style: `--r:${tilt(n.id)}deg; animation-delay:${Math.min(i, 12) * 18}ms`,
      title: n.open ? 'Click to bring to front · Ctrl+click to select · right-click for more' : 'Click to open · Ctrl+click to select · right-click for more',
      onclick: (e) => { if (pickCard(e, key)) return; S.list.openNote(n.id); },
      oncontextmenu: (e) => { e.preventDefault(); if (bulkMenu(e, key)) return; noteMenu(now(), e); },
    }, h('div', { class: 'strip' }), n.pinned ? h('span', { class: 'pin', title: n.appPinned ? 'Pinned over some apps' : 'Pinned on top' }) : null, cardBody(n), tagPills(n.tags), foot, lockBtn('note', n), starBtn(key));
    card.addEventListener('dragstart', (e) => startDrag(e, { id: n.id, kind: 'note' }, card));
    card.addEventListener('dragend', endDrag);
    dropTarget(card,
      // 1.4.82: locked notes too (the owner's wish); not while a drop goes next to a card or on an empty spot (V.insert)
      () => !V.insert && (V.drag.many ? !V.drag.many.some((x) => x.id === n.id) : V.drag.kind === 'note' && V.drag.id !== n.id),
      async (d) => {
        V.madeOn = n.id; // with sorting off, a new group takes this note's spot (madeOnSpot)
        if (!d.many) return S.groups.make(d.id, n.id);
        await S.groups.makeFrom([n.id, ...d.many.map((x) => x.id)], now().groupId || null);
        clearSel();
      },
      () => {
        if (V.drag.many) return 'Make a group';
        const from = V.state.notes.find((x) => x.id === V.drag.id);
        const gid = now().groupId;
        return gid && from && from.groupId !== gid ? 'Add to its group' : 'Make a group';
      });
    return card;
  }

  // The green "open" chip. A note pinned over some apps only (main/app-pin.js) names them in it: "open Excel", "open Excel +2"
  // (1.4.54: one chip, was "open" + "Over Excel"); a closed one says "Over Excel". The apps show on hover. A note its lock
  // hides gets no names from main, only that it has some
  function openTag(n) {
    const list = n.appPinned ? n.pinApps || [] : [];
    const name = list.length ? `${list[0].app}${list.length > 1 ? ` +${list.length - 1}` : ''}` : '';
    const apps = !n.appPinned ? '' : list.length ? `On top only over:\n${list.map((r) => (r.part ? `${r.app}: ${r.part}` : r.app)).join('\n')}` : 'On top only over some apps';
    if (n.open) return h('span', { class: 'badge', title: ['Open on your desktop', apps].filter(Boolean).join('\n') }, h('i'), 'open', name ? h('span', { class: 'apps' }, ` ${name}`) : null);
    return n.appPinned ? h('span', { class: 'over', title: apps }, `Over ${name || 'apps'}`) : null;
  }
  // 1.4.1: the card's clock: what its reminders are (on hover), red while one rings; a click opens them (not on a shut card)
  function remIcon(n, shut) {
    if (!R || !n.reminders || !n.reminders.length) return null;
    const now = Date.now();
    const ring = n.reminders.some((r) => r.firing);
    const tip = [...n.reminders.map((r) => R.line(r, now)), n.remHidden ? 'Hidden until it goes off' : ''].filter(Boolean).join('\n');
    const cls = 'rem' + (ring ? ' ring' : '') + (n.remHidden ? ' hid' : '');
    if (shut) return h('span', { class: cls, title: tip, html: ICON.clock });
    return h('button', { class: cls, title: `${tip}\nClick to change`, html: ICON.clock, onclick: (e) => { e.stopPropagation(); openRemindSheet(n); } });
  }
  // the little picture of a group, in its chosen look. 1.4.14 (the owner's pick): every look wears the same cream label
  // in the same spot (name + number of notes), and nothing is under the card. The label is always cream, so its ink is
  // fixed (never the theme's --ink: that is light on dark themes). The name shows in the group's own font (titleFont).
  function groupArt(g, notes) {
    const sorted = [...notes].sort((a, b) => b.updatedAt - a.updatedAt);
    const hiddenG = !g.open;
    const paper = (n, cls) => h('div', { class: `paper ${cls}`, 'data-color': n ? n.color : 'yellow' });
    const top = sorted[0];
    const peek = [sorted[0], sorted[1], sorted[2]].filter(Boolean);
    const lockBadge = g.locked ? h('span', { class: 'glock', html: g.open ? ICON.unlock : ICON.lockA }) : null;
    const label = h('div', { class: 'glabel' },
      h('b', { class: g.name ? '' : 'unnamed', 'data-font': g.titleFont || 'hand' }, g.name || 'Group'),
      h('small', {}, notes.length ? plural(notes.length, 'note') : 'Empty')); // 1.4.87: an empty group stays
    const style = g.style || 'stack';
    if (style === 'folder') {
      return h('div', { class: 'art folder' },
        h('div', { class: 'f-back' }),
        ...peek.slice(0, 3).map((n, k) => paper(n, `pk pk${k + 1}`)),
        h('div', { class: 'f-front' }, label), // on the front, so it tips with it
        lockBadge);
    }
    if (style === 'envelope') {
      return h('div', { class: 'art envelope' },
        h('div', { class: 'e-back' }),
        ...peek.slice(0, 2).map((n, k) => paper(n, `pk pk${k + 1}`)),
        h('div', { class: 'e-front' }),
        h('span', { class: 'e-seal', html: '<svg viewBox="0 0 24 24"><path d="M12 3l2.4 5.6 6 .5-4.6 4 1.4 5.9L12 16l-5.2 3 1.4-5.9-4.6-4 6-.5z"/></svg>' }),
        label, lockBadge);
    }
    if (style === 'notebook') {
      return h('div', { class: 'art notebook' },
        h('div', { class: 'nb-pages' }),
        h('div', { class: 'nb-cover' }, label), // on the cover, so it turns with it
        h('div', { class: 'nb-rings' }, ...Array.from({ length: 6 }, () => h('i'))),
        lockBadge);
    }
    // stack (the original look)
    const back = sorted.slice(1, 3);
    const front = hiddenG || !top ? null : cardBody(top);
    return h('div', { class: 'art sheets' },
      back[1] ? h('div', { class: 'sheet s3', 'data-color': back[1].color }) : null,
      back[0] ? h('div', { class: 'sheet s2', 'data-color': back[0].color }) : null,
      h('div', { class: 'sheet s1', 'data-color': top ? top.color : 'yellow', 'data-font': top ? top.font : 'hand' },
        front || h('div', { class: 'body' }, hiddenG ? h('div', { class: 'lockmark', html: ICON.lockA }) : null)), // empty: a blank sheet
      h('span', { class: 'clip' }),
      label,
      g.locked && g.open ? lockBadge : null);
  }

  function groupCard(g, i) {
    const notes = notesInTree(g.id);
    const subs = [...subtreeIds(g.id)].length - 1;
    const key = `g:${g.id}`;
    const card = h('div', {
      class: `card group look-${g.style || 'stack'}${g.open ? '' : ' locked'}`,
      'data-key': key,
      draggable: 'true', // 1.4.82: a locked one too
      style: `--r:${tilt(g.id) * 0.5}deg; --gc:${GCOLORS[g.color] || GCOLORS.kraft}; animation-delay:${Math.min(i, 12) * 18}ms`,
      title: `${g.name || 'Group'} · ${plural(notes.length, 'note')}${subs ? ` · ${plural(subs, 'group')} inside` : ''}${g.locked ? ' · locked' : ''}\nClick to open · Ctrl+click to select · drop a note here to add it · right-click for more`,
      onclick: (e) => { if (pickCard(e, key)) return; openGroupView(g); },
      oncontextmenu: (e) => { e.preventDefault(); if (bulkMenu(e, key)) return; groupMenu(g, e); },
    }, lockBtn('group', g), starBtn(key), groupArt(g, notes),
      tagPills(g.tags));
    card.addEventListener('dragstart', (e) => startDrag(e, { id: g.id, kind: 'group' }, card));
    card.addEventListener('dragend', endDrag);
    dropTarget(card, () => !V.insert && canMove(V.drag, g.id), (d) => (d.many ? moveInto(d, g.id) : S.groups.make(d.id, g.id)), () => 'Put inside');
    return card;
  }

  function emptyState(title, text, withButton) {
    return h('div', { class: 'emptystate' },
      withButton ? h('div', { class: 'stack' }, h('i'), h('i'), h('i')) : null,
      h('h2', {}, title),
      h('p', {}, text),
      withButton ? h('button', { class: 'pill', onclick: () => newNote() }, '+ New note') : null);
  }

  function renderGroupHeader(g) {
    let chain = chainOf(g.id).reverse(); // outermost first
    // in a group tab the path starts at its group (the tab's top: no "All notes", no Back there)
    const root = V.tabRoot ? chain.findIndex((c) => c.id === V.tabRoot) : -1;
    if (root >= 0) chain = chain.slice(root);
    const crumbs = $('#crumbs');
    crumbs.innerHTML = '';
    const crumb = (label, gid, current) => {
      const el = h(current ? 'span' : 'button', { class: 'crumb' + (current ? ' cur' : ''), onclick: current ? null : () => { V.openGroup = gid; clearSearch(); render(true); } }, label);
      if (!current) dropTarget(el, () => canMove(V.drag, gid), (d) => moveInto(d, gid), () => 'Move here');
      return el;
    };
    if (root < 0) crumbs.append(crumb('All notes', null, false));
    chain.forEach((c, i) => { if (root < 0 || i) crumbs.append(h('span', { class: 'sep' }, '›')); crumbs.append(crumb(c.name || 'Group', c.id, c.id === g.id)); });
    $('#btnBack').hidden = root >= 0 && g.id === V.tabRoot;
    const parent = groupById(g.parentId);
    $('#backLabel').textContent = parent ? (parent.name || 'Group') : 'All notes';
    const input = $('#groupName');
    if (document.activeElement !== input) input.value = g.name || '';
    input.dataset.font = g.titleFont || 'hand';
    // 1.4.33: its own icon (src/tab-icons.js), else its look's
    const TI = window.COSMO_TAB_ICONS;
    const own = TI && TI.clean(g.icon);
    $('#gIcon').innerHTML = own ? TI.svg(own) : $(`#gStyles [data-style="${g.style || 'stack'}"] svg`).outerHTML;
    $('#gIcon').classList.toggle('own', !!own);
    $('#groupHead').style.setProperty('--gc', GCOLORS[g.color] || GCOLORS.kraft);
    $('#btnRelockGroup').hidden = !chain.some((c) => c.locked);
  }

  // A background refresh (a note was edited, opened, closed…) keeps every card whose data didn't
  // change and only builds the changed ones, then puts them in order touching as little as possible.
  // A view change (tab, group, search, sort, size) builds everything again, with the drop-in animation.
  let cardCache = new Map(); // key → { sig, el }
  let cacheDay = '';
  let lastLook = ''; // card size, theme and width at the last render (1.2.3)
  const refreshed = new Set(); // 1.4.16: the cards this render kept but filled again (refreshCard)
  function cached(key, sig, build, used) {
    const hit = cardCache.get(key);
    let el;
    if (hit && hit.sig === sig) el = hit.el;
    else if (hit && key.startsWith('n:')) { el = hit.el; refreshCard(el, build()); refreshed.add(el); }
    else el = build();
    used.set(key, { sig, el });
    return el;
  }
  // 1.4.16: a note that changed keeps its card. A new card swapped in made the card blink while the owner typed (a new
  // element: its effect started again, its picture hid until it had loaded). Now the new card's parts move into the card
  // on screen (the effect's canvas stays), and only the new letters write themselves in (inkIn).
  const KEEP_CLASSES = ['sel', 'is-fav', 'cut', 'dragging', 'drop-on', 'lock-anim', 'unlock-anim']; // set by others, not by noteCard
  function refreshCard(card, fresh) {
    const before = lineTexts(card);
    const keep = KEEP_CLASSES.filter((c) => card.classList.contains(c));
    for (const a of [...card.attributes]) if (!fresh.hasAttribute(a.name) && a.name !== 'data-drop') card.removeAttribute(a.name);
    for (const a of [...fresh.attributes]) if (card.getAttribute(a.name) !== a.value) card.setAttribute(a.name, a.value);
    if (keep.length) card.classList.add(...keep);
    const fx = card.querySelector(':scope > .fxc');
    card.replaceChildren(...(fx ? [fx] : []), ...fresh.childNodes);
    inkIn(card, before);
  }
  // the words of each line of a card (null for a locked one: unlocking it shows its words without writing them in)
  const cardLines = (card) => [...card.querySelectorAll(':scope > .body > .txt > .ln')];
  const lineTexts = (card) => (card.querySelector(':scope > .body > .lockmark') ? null : cardLines(card).map((l) => l.textContent));
  // Which lines have new letters, and from where: lines that stayed the same (moved or not) don't count; a changed line
  // counts from the first letter that differs from the line it replaced
  function newLetters(a, b) {
    const n = a.length; const m = b.length;
    const L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    const out = []; const loose = []; let i = 0; let j = 0;
    while (j < m) {
      if (i < n && a[i] === b[j]) { i++; j++; loose.length = 0; } else if (i < n && L[i + 1][j] >= L[i][j + 1]) loose.push(a[i++]);
      else {
        const was = loose.length ? loose.shift() : '';
        let p = 0; while (p < was.length && p < b[j].length && was[p] === b[j][p]) p++;
        if (p < b[j].length) out.push({ line: j, from: p });
        j++;
      }
    }
    return out;
  }
  // Ink (the owner's pick): the new letters appear one after the other, as if written (.ink, list-cards.css). At most
  // INK_MAX letters write themselves in (half a second in all); the rest of a long paste fades in with the last one.
  const INK_MAX = 160;
  const INK_STEP = 22; // ms between two letters
  const graphemes = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
  const lettersOf = (t) => (graphemes ? [...graphemes.segment(t)].map((x) => x.segment) : [...t]);
  function inkIn(card, before) {
    if (!before || matchMedia('(prefers-reduced-motion: reduce)').matches) return; // "Reduce animations" in Windows
    const lines = cardLines(card);
    const parts = newLetters(before, lines.map((l) => l.textContent));
    if (!parts.length) return;
    // every text bit after the first new letter, in reading order
    const bits = [];
    for (const { line, from } of parts) {
      let skip = from;
      const walk = document.createTreeWalker(lines[line], NodeFilter.SHOW_TEXT);
      for (let t = walk.nextNode(); t; t = walk.nextNode()) {
        if (skip >= t.data.length) { skip -= t.data.length; continue; }
        bits.push({ t, from: skip }); skip = 0;
      }
    }
    const total = bits.reduce((s, b) => s + lettersOf(b.t.data.slice(b.from)).length, 0);
    const step = Math.min(INK_STEP, 520 / Math.min(total, INK_MAX));
    let k = 0;
    for (const { t, from } of bits) {
      const keep = t.data.slice(0, from);
      const spans = [];
      let rest = '';
      for (const ch of lettersOf(t.data.slice(from))) {
        if (k >= INK_MAX) { rest += ch; continue; }
        spans.push(h('span', { class: 'ink', style: `animation-delay:${Math.round(k * step)}ms` }, ch)); k++;
      }
      if (rest) spans.push(h('span', { class: 'ink', style: `animation-delay:${Math.round((INK_MAX - 1) * step)}ms` }, rest));
      t.replaceWith(...(keep ? [keep] : []), ...spans);
    }
  }
  function placeCards(box, els) {
    const keep = new Set(els);
    for (const c of [...box.children]) if (!keep.has(c)) c.remove();
    els.forEach((el, i) => { if (box.children[i] !== el) box.insertBefore(el, box.children[i] || null); });
  }
  function renderNotes(liveNotes, animate = false) {
    const box = $('#cards');
    const scroll = $('#viewNotes').scrollTop;
    const today = new Date().toDateString(); // "Today" / "Yesterday" on cards change at midnight
    if (animate || cacheDay !== today) { cardCache = new Map(); cacheDay = today; }
    const used = new Map();
    const els = [];
    const old = new Set([...cardCache.values()].map((x) => x.el));
    refreshed.clear();
    V.layout = null;
    const done = () => {
      placeCards(box, els);
      // every card on its spot of the grid (V.layout.cells; with sorting on they follow each other, as they would flow).
      // With sorting off the rows keep their height when empty, and one more row stays below to drop into
      const cells = V.layout && box.clientWidth ? V.layout.cells : null; // (none while the cards can't be measured)
      box.classList.toggle('free', !!cells);
      box.style.minHeight = '';
      if (cells && !V.layout.sorted) {
        const { ch, rg } = gridOf(box);
        const rows = Math.max(0, ...[...cells.values()].map((c) => c[1] + 1)) + 1;
        box.style.minHeight = `${rows * ch + (rows - 1) * rg}px`;
      }
      for (const el of els) {
        const c = cells && cells.get(el.dataset.key);
        el.style.gridColumn = c ? String(c[0] + 1) : '';
        el.style.gridRow = c ? String(c[1] + 1) : '';
      }
      cardCache = used;
      // 1.4.16: a picture the window already has (this card's, a moment ago) can be shown at once. Its load event only
      // comes a frame later, and until then it is hidden (.wait): the picture blinked on every refresh
      for (const img of box.querySelectorAll('img.wait')) if (img.complete && img.naturalWidth) img.dispatchEvent(new Event('load'));
      // 1.2.3 (speed): a card kept from last time looks exactly as before, so only the cards built (1.4.16: or filled again) now are measured
      // (markMore) and get their effect set up (paintFx). When the card size, the theme or the window's width changed,
      // the kept cards changed too: then all of them, as before.
      const look = `${sizeNow()}|${themeNow()}|${box.clientWidth}`;
      const fresh = look === lastLook ? new Set(els.filter((el) => !old.has(el) || refreshed.has(el))) : null;
      lastLook = look;
      paintCards(fresh);
      markMore(fresh
        ? [...new Set([...[...fresh].map((el) => el.querySelector(':scope > .body')).filter(Boolean), ...box.querySelectorAll('.card > .body:not([data-m])'), ...document.querySelectorAll('.sheet > .body')])]
        : box.querySelectorAll('.card > .body, .sheet > .body'));
    };
    // 1.4.10: the words typed (q) and the tags: picked under the search box or typed as #tag (fd.on)
    const fd = finding();
    const q = fd.text;
    const asked = [...V.tagPick.map((t) => `#${t}`), V.query.trim()].filter(Boolean).join(' ');
    const notFound = (what, inner) => emptyState('Nothing found', fd.on ? `${inner || `No ${what}`} matches “${asked}”.` : `${inner || `No ${what}`} contains “${asked}”.`);
    const fits = (it) => (it.kind === 'group' ? groupFits(it.group, fd) : noteFits(it.note, fd));
    const g = V.tab === 'notes' && V.openGroup ? groupById(V.openGroup) : null;
    $('#groupHead').hidden = !g;
    $('#tip').textContent = '';
    paintTip(null); // (the top level and a group's inside show theirs below)
    if (g) renderGroupHeader(g);
    paintEditPop(); // 1.4.73: Edit (list/events.js) shows the group or tab as it is now, or closes when it is gone

    if (!liveNotes.length && !(V.remOnly && V.tab !== 'favs' && V.tab !== 'locks')) { // (1.4.55: the Reminders view has reminders of their own)
      els.push(emptyState('No notes yet', 'Your first sticky note is one click away.', true));
      done();
      return;
    }

    // Favourites (1.1.13): every starred note and group, wherever it lives. Ones inside a locked group
    // that isn't open stay hidden; a line under the cards says how many.
    if (V.tab === 'favs') {
      const f = favourites();
      let items = [
        ...f.groups.map((fg) => ({ kind: 'group', group: fg, notes: notesInTree(fg.id) })),
        ...f.notes.map((n) => ({ kind: 'note', note: n })),
      ];
      if (q || fd.on) items = items.filter(fits);
      if (!items.length) {
        els.push(q || fd.on
          ? notFound('favourite')
          : emptyState('No favourites yet', 'Click the star on a note or group to keep it here.'));
      }
      sortItems(items).forEach((it, i) => els.push(it.kind === 'group' ? groupEl(it.group, it.notes, i, used) : noteEl(it.note, i, !!it.note.groupId, used)));
      done();
      if (f.hidden) $('#tip').textContent = `${plural(f.hidden, 'more favourite')} ${f.hidden === 1 ? 'is' : 'are'} in a locked group. Open it to see ${f.hidden === 1 ? 'it' : 'them'}.`;
      if ($('#viewNotes').scrollTop !== scroll) $('#viewNotes').scrollTop = scroll;
      return;
    }

    // Locked (1.1.15): like Favourites, for locked notes and groups. Their words only show (and can be
    // searched) after "Unlock all".
    if (V.tab === 'locks') {
      const f = lockedOnes();
      let items = [
        ...f.groups.map((fg) => ({ kind: 'group', group: fg, notes: notesInTree(fg.id) })),
        ...f.notes.map((n) => ({ kind: 'note', note: n })),
      ];
      if (q || fd.on) items = items.filter(fits);
      if (!items.length) {
        els.push(q || fd.on
          ? (V.state.settings.unlockedAll ? notFound('locked note') : emptyState('Nothing found', fd.on ? `Nothing locked matches “${asked}”. Unlock all to see their tags and words too.` : `No locked note’s title has “${asked}”. Unlock all to search their words too.`))
          : emptyState('Nothing locked', 'Lock a note or group with the lock on its card, or by right-clicking it.'));
      }
      sortItems(items).forEach((it, i) => els.push(it.kind === 'group' ? groupEl(it.group, it.notes, i, used) : noteEl(it.note, i, !!it.note.groupId, used)));
      done();
      if (f.hidden) $('#tip').textContent = f.hidden === 1 ? '1 more is in a locked group. Unlock all to see it.' : `${f.hidden} more are in a locked group. Unlock all to see them.`;
      if ($('#viewNotes').scrollTop !== scroll) $('#viewNotes').scrollTop = scroll;
      return;
    }

    // 1.4.1: the reminders filter: every note with a reminder (and the search), the ones ringing first, then the soonest.
    // 1.4.55: first the reminders of their own (the same order), then those notes, then the past ones (Done, 30 days).
    // 1.4.56 (the owner's wish): they don't look like notes: small tiles in a row of their own, each part under a line
    if (V.remOnly) {
      const due = (n) => (n.reminders.some((r) => r.firing) ? -1 : (R && R.nextOf(n.reminders)) ?? Infinity);
      const found = liveNotes.filter((n) => n.reminders && n.reminders.length && noteFits(n, fd));
      found.sort((a, b) => due(a) - due(b));
      const solos = fd.on ? [] : (V.state.solos || []).filter((r) => !q || `${r.msg}\n${r.sealed ? 'locked reminder' : ''}`.toLowerCase().includes(q));
      const soon = (r) => (r.firing ? -1 : R ? R.soloDue(r) : 0);
      const mine = solos.filter((r) => !r.doneAt).sort((a, b) => soon(a) - soon(b));
      const past = solos.filter((r) => r.doneAt).sort((a, b) => b.doneAt - a.doneAt);
      if (!found.length && !mine.length && !past.length) {
        els.push(q || fd.on ? notFound('', 'No reminder') : emptyState('No reminders', 'Click the clock by New note, or add one in a note (Add → Reminder).'));
      }
      const tiles = (list) => h('div', { class: 'stiles' }, ...list.map(soloTile));
      if (mine.length) els.push(h('div', { class: 'cardsec' }, 'Reminders'), tiles(mine));
      if (found.length && (mine.length || past.length)) els.push(h('div', { class: 'cardsec' }, 'Notes with reminders'));
      found.forEach((n, i) => els.push(noteEl(n, i, !!n.groupId, used)));
      if (past.length) els.push(h('div', { class: 'cardsec' }, 'Past 30 days'), tiles(past));
      done();
      if ($('#viewNotes').scrollTop !== scroll) $('#viewNotes').scrollTop = scroll;
      return;
    }

    // search: one flat list of every matching note (only inside the open group, when one is open). 1.4.10: with tags,
    // the groups that have them too (the outermost: one inside it has them as well, and its notes show anyway)
    if (q || fd.on) {
      const pool = g ? notesInTree(g.id) : liveNotes;
      const found = pool.filter((n) => noteFits(n, fd)).map((n) => ({ kind: 'note', note: n }));
      if (fd.on) {
        const inside = g ? subtreeIds(g.id) : null;
        for (const x of V.state.groups) {
          if ((inside && (!inside.has(x.id) || x.id === g.id)) || !groupShown(x) || !groupFits(x, fd)) continue;
          const up = x.parentId ? groupById(x.parentId) : null;
          if (up && (!g || up.id !== g.id) && groupFits(up, fd)) continue;
          if (groupHere(x.id)) found.push({ kind: 'group', group: x, notes: notesInTree(x.id) });
        }
      }
      const items = sortItems(found);
      if (!items.length) els.push(notFound('', `No note${g ? ' in this group' : ''}`));
      items.forEach((it, i) => els.push(it.kind === 'group' ? groupEl(it.group, it.notes, i, used) : noteEl(it.note, i, !!it.note.groupId, used)));
      done();
      return;
    }

    const here = g ? g.id : null;
    const items = [];
    for (const cg of childGroups(here)) {
      if (groupHere(cg.id)) items.push({ kind: 'group', group: cg, notes: notesInTree(cg.id) });
    }
    const known = new Set(V.state.groups.map((x) => x.id));
    for (const n of liveNotes) {
      const at = n.groupId && known.has(n.groupId) ? n.groupId : null;
      if (at === here) items.push({ kind: 'note', note: n });
    }
    let shown = sortItems(items);
    const place = placeOf(here);
    const cols = colsOf(box);
    if (sortOn()) {
      const cells = new Map(shown.map((it, i) => [cardKey(it), [i % cols, Math.floor(i / cols)]]));
      V.layout = { place, sorted: true, cols, cells, spots: Object.fromEntries(cells) };
    } else { // 1.5.12: sorting off: the cards stay where they were put (list/base.js arrange)
      const a = arrange(shown, place, cols, madeOnSpot(place));
      V.layout = { place, sorted: false, cols, cells: a.cells, spots: a.spots };
      shown = a.items;
      // a card that got its spot now (a new note) keeps it; never while the cards can't be measured (another tab shown)
      if (a.changed && box.clientWidth) keepSpots(place, a.spots);
    }
    shown.forEach((it, i) => els.push(it.kind === 'group' ? groupEl(it.group, it.notes, i, used) : noteEl(it.note, i, !!g, used)));
    done();
    paintTip(g ? 'groupUp' : liveNotes.length >= 2 && !V.state.groups.length && !V.state.settings.madeGroup ? 'makeGroup' : null);
    if ($('#viewNotes').scrollTop !== scroll) $('#viewNotes').scrollTop = scroll;
  }
  // ---------- 1.4.90 (the owner's wish): a tip no longer stays under the cards all the time. A small "Tip" button sits at the
  // bottom right; a click shows the tip in a bubble, with Got it (closes it) and Don't show again (settings.tipsOff: that tip
  // never shows again). The keys = store.js TIP_IDS. #tip under the cards is only for facts (favourites in a locked group)
  const TIPS = {
    groupUp: 'To move a note up a level, drag it onto the button left of the group’s name.',
    makeGroup: 'Drag a note onto another one to put them in a group.',
  };
  let tipShown = null;
  function paintTip(id) {
    const off = V.state.settings.tipsOff || [];
    const want = id && TIPS[id] && !off.includes(id) ? id : null;
    if (want !== tipShown) $('#tipBubble').hidden = true;
    tipShown = want;
    $('#tipDock').hidden = !want;
    $('#tipChip').setAttribute('aria-expanded', String(!$('#tipBubble').hidden));
    if (want) $('#tipText').textContent = TIPS[want];
  }
  const tipOpen = (on) => { $('#tipBubble').hidden = !on; $('#tipChip').setAttribute('aria-expanded', String(on)); };
  $('#tipChip').addEventListener('click', () => tipOpen($('#tipBubble').hidden));
  $('#tipOk').addEventListener('click', () => tipOpen(false));
  $('#tipNever').addEventListener('click', () => {
    if (!tipShown) return;
    const off = [...new Set([...(V.state.settings.tipsOff || []), tipShown])];
    V.state.settings.tipsOff = off;
    S.settings.set({ tipsOff: off });
    paintTip(null);
  });
  document.addEventListener('pointerdown', (e) => { if (!$('#tipBubble').hidden && !e.target.closest('#tipDock')) tipOpen(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#tipBubble').hidden) { tipOpen(false); e.stopImmediatePropagation(); } }, true);
  // 1.4.55: a reminder of its own (no note). 1.4.56 (the owner's wish): a small tile, not a paper card: a round clock (red
  // while it rings), its time ("Done …" when past), its message on one line (a locked one: "Locked reminder", until Unlock
  // all) and its repeat. A click changes it (a past one: sets it again); right-click for more (soloMenu). Built anew each
  // time (they are few)
  function soloTile(r) {
    const now = Date.now();
    const past = !!r.doneAt;
    const msg = r.sealed ? '' : (r.msg || '').split('\n').map((x) => x.trim()).filter(Boolean).join(' · ');
    const rep = R.repeatText(r.repeat, r.start);
    return h('div', {
      class: 'stile' + (r.firing ? ' ring' : '') + (past ? ' past' : ''),
      'data-solo': r.id,
      role: 'button',
      tabindex: '0',
      title: [r.sealed ? 'Locked reminder' : r.msg, rep, past ? 'Click to set it again · right-click for more' : 'Click to change · right-click for more'].filter(Boolean).join('\n'),
      onclick: () => openSoloSheet(r),
      onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openSoloSheet(r); } },
      oncontextmenu: (e) => { e.preventDefault(); soloMenu(r, e); },
    },
    h('span', { class: 'sic', html: r.sealed ? ICON.lock : ICON.clock }),
    h('span', { class: 'stx' },
      h('span', { class: 'swhen' }, h('b', {}, past ? `Done ${R.when(r.doneAt, now)}` : R.status(r, now)), rep ? h('span', { class: 'srep' }, rep) : null),
      h('span', { class: 'smsg' + (msg ? '' : ' empty') }, r.sealed ? 'Locked reminder' : msg || 'No message')));
  }
  // a card is reused when everything it shows (and its buttons use) is the same as last time
  // (the star and the selection outline are painted afterwards by paintCards, so starring doesn't rebuild a card)
  const sigOf = (x) => JSON.stringify(x, (k, v) => (k === 'favorite' ? undefined : v));
  const tagLook = (tags) => (tags || []).map(tagStyle).join('|'); // 1.4.30: a tag's new colour builds its cards again
  function noteEl(n, i, inGroup, used) {
    return cached(`n:${n.id}:${inGroup ? 1 : 0}`, sigOf([n, noteIsLocked(n), tagLook(n.tags)]), () => noteCard(n, i, { inGroup }), used);
  }
  function groupEl(g, notes, i, used) {
    const subs = subtreeIds(g.id).size - 1;
    return cached(`g:${g.id}`, sigOf([g, notes, subs, groupIsLocked(g), tagLook(g.tags)]), () => groupCard(g, i), used);
  }

  Object.assign(K, { render, cardBody, markMore, dropTarget, canMove, moveInto, emptyState, setTagPick, toggleTag, tagStyle });
})();
