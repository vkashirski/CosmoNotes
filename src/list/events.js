'use strict';
// CosmoNotes "All notes" window, part 8 of 8: the buttons, search, keys and mouse of the window, and the first load
// (src/list.js until 1.1.28; the parts load in order from list.html. How they share names: ai-context/splitting-code.md)
(() => {
  const K = window.COSMO_LIST_KIT;
  const { V, S, $, $$, SIZES, SIZE_NAMES, sizeNow, ICON, cardsTabNow, sel, load, groupById, sortPrefs, sortOn, render,
    dropTarget, canMove, moveInto, visibleKeys, clearSel, paintCards, bulkTrash, renderSettings, renderBackups,
    bulkCut, bulkCopy, cancelCut, pasteCut, undoMove, openLook,
    pickBackup, modal, toast, hideCtx, closeFxSheet, closeEdit, emptyBin, NEW_INPUTS, checkNew, savedLock,
    showKeyIfNeeded, clearSettingsSearch, showSection, closeRemindSheet, closeTagSheet, h, isShut, notesInTree, groupHere,
    chainOf, showCtx, tabsNow, pinnedTab, tabKey, openGroupView, live, childGroups, knownTags, setTagPick, toggleTag,
    tagStyle, groupMenu, openSoloSheet, spaceMenu, GCOLORS, GNAMES, THEMES, themeNow, groupIsLocked, lockGroup, unlockGroup,
    dissolveGroup, trashGroup, noteMenu, noteById, noteShown, SWATCH, shortcutsNow, isShortcut, favourites, sortItems } = K;
  // ================================================================ events
  // Settings is a toggle: clicking it while it's open goes back to the tab that was open before. v is a tabKey():
  // 'g:<id>' is a group's tab (it opens at the group itself; a locked one asks for the password first)
  function setTab(v) {
    if (v === 'settings' && V.tab === 'settings') v = V.lastTab;
    if (String(v).startsWith('g:')) {
      const g = groupById(v.slice(2));
      if (g && pinnedTab(g.id)) { clearSearch(); openGroupView(g, { root: true }); return; }
      v = 'notes';
    }
    if (V.tabRoot) { V.tabRoot = null; V.openGroup = null; } // leaving a group tab: Notes starts at the top again
    if (v !== 'settings') V.lastTab = v;
    V.tab = v;
    render(true);
  }

  // ================================================================ the tab bar
  // Notes first, Settings last; between them the tabs of settings.listTabs in order: Favourites, Locked, Bin and the groups
  // pinned as tabs (.gtab). The pencil (#btnTabsEdit) edits them: drag to move, × unpins a group, the eye shows / hides
  // Locked, + Group pins one. A group card dragged onto the bar is pinned, and right-click a group card → Pin as tab.
  // 1.4.86 (the owner's wish): after them the note tabs (.ntab), which are the sidebar's shortcuts (settings.sideNotes, "the
  // shortcuts" below): one list, so a note added in either layout shows in both. A click opens the note; they move only
  // among themselves; × or a card's "Remove from tabs" takes one off. A note card dragged onto the bar is added
  // Tabs that don't fit go into » (#tabMore), the last ones first, never the one open.
  const bar = $('#tabs');
  const saveTabs = (list) => {
    V.state.settings.listTabs = list;
    S.settings.set({ listTabs: list });
    render();
  };
  const tabOf = (t) => (t.group ? `g:${t.group}` : t.id);
  let td = null; // a tab being moved while editing (below): { el, key, id, x, y, gx, gy, on }
  let tdClick = false; // the click that ends a drag opens no tab
  function tabDragging() { return !!(td && td.on); }
  function pinTab(gid) {
    if (pinnedTab(gid) || !groupById(gid) || isShut('group', groupById(gid))) return;
    saveTabs([...tabsNow(), { group: gid }]);
    toast('Pinned as a tab');
  }
  function unpinTab(gid) { saveTabs(tabsNow().filter((t) => t.group !== gid)); }
  const isNoteKey = (key) => String(key).startsWith('n:');
  function moveTab(key, to) { // to: the key it goes before, or null = the end (a note tab: among the note tabs)
    if (isNoteKey(key)) {
      const id = key.slice(2);
      const rest = shortcutsNow().filter((x) => x !== id);
      if (rest.length === shortcutsNow().length || key === to) return;
      const at = to ? rest.indexOf(to.slice(2)) : -1;
      rest.splice(at < 0 ? rest.length : at, 0, id);
      setShortcuts(rest);
      return;
    }
    const list = tabsNow();
    const it = list.find((t) => tabOf(t) === key);
    if (!it || key === to) return;
    const rest = list.filter((t) => t !== it);
    const at = to ? rest.findIndex((t) => tabOf(t) === to) : -1;
    rest.splice(at < 0 ? rest.length : at, 0, it);
    saveTabs(rest);
  }
  const groupLabel = (g) => chainOf(g.id).reverse().map((c) => c.name || 'Group').join(' › ');
  // a group's tab: its icon (if it has one: src/tab-icons.js), its name, how many notes (a hidden one: a lock instead)
  const TI = window.COSMO_TAB_ICONS;
  function groupTab(g) {
    const key = `g:${g.id}`;
    let el = bar.querySelector(`.gtab[data-key="${CSS.escape(key)}"]`);
    if (!el) el = h('button', { class: 'tab gtab', 'data-key': key });
    const shut = isShut('group', g);
    const icon = TI.clean(g.icon);
    el.title = groupLabel(g);
    el.innerHTML = (icon ? TI.svg(icon) : '');
    el.append(h('span', { class: 'gtname' }, g.name || 'Group'),
      shut ? h('span', { class: 'tlock', html: ICON.lock }) : h('span', { class: 'count' }, String(notesInTree(g.id).length)),
      h('span', { class: 'tx', title: 'Remove from tabs', html: ICON.x }));
    return el;
  }
  // a note's tab (1.4.86): what its sidebar row shows (its paper colour or a lock, its title, a dot while open). A note the
  // list shows no card of (in the Bin, in a hidden group, gone) keeps a hidden tab, so the order around it stays
  function noteTab(id, n) {
    const key = `n:${id}`;
    let el = bar.querySelector(`.ntab[data-key="${CSS.escape(key)}"]`);
    if (!el) el = h('button', { class: 'tab ntab', 'data-key': key });
    el.hidden = !n;
    if (!n) return el;
    const label = noteLabel(n);
    el.title = n.locked ? 'Locked note' : label;
    el.innerHTML = n.locked ? ICON.lock : `<i class="spaper" style="background: ${SWATCH[n.color] || SWATCH.yellow}"></i>`;
    // DOM append writes a null as the text "null": only real elements go in
    el.append(h('span', { class: 'gtname' }, label), ...(n.open ? [h('i', { class: 'sopen', title: 'Open' })] : []),
      h('span', { class: 'tx', title: 'Remove from tabs', html: ICON.x }));
    return el;
  }
  // how a tab shows: 'both' | 'icon' | 'name'; a group with no icon: its name
  const showOf = (t) => (t.group && !TI.clean(groupById(t.group)?.icon) ? 'name' : t.show || 'both');
  function paintTabs() {
    paintSide(); // 1.4.44: the Sidebar view (below) is painted with the bar
    if (tabDragging()) return; // the tab being moved: its drop paints the bar
    const list = tabsNow();
    const now = tabKey();
    const editing = V.tabsEditing;
    bar.classList.toggle('editing', editing);
    $('#btnTabsEdit').setAttribute('aria-pressed', String(editing));
    $('#btnTabsEdit').title = editing ? 'Done' : 'Edit tabs';
    const keep = new Set();
    const before = $('#tabAddGroup');
    for (const t of list) {
      const el = t.group ? groupTab(groupById(t.group)) : bar.querySelector(`.tab[data-tab="${t.id}"]`);
      el.dataset.key = tabOf(t);
      tint(el, tintOf(tabOf(t))); // 1.4.73: its colour
      keep.add(el);
      bar.insertBefore(el, before);
      // Locked can be hidden (only it): while editing it still shows, faded, with its eye
      const off = !!t.hidden;
      el.hidden = off && !editing;
      el.classList.toggle('off', off);
      const show = showOf(t);
      el.classList.toggle('t-icon', show === 'icon');
      el.classList.toggle('t-name', show === 'name');
      if (!t.group) el.title = { favs: 'Your starred notes and groups', locks: 'Your locked notes and groups', bin: 'Deleted notes' }[t.id] + (show === 'icon' ? ` (${tabName(t.id)})` : '');
      if (t.id === 'locks') {
        let eye = el.querySelector('.teye');
        if (!eye) { eye = h('span', { class: 'teye' }); el.append(eye); }
        eye.innerHTML = off ? ICON.eyeOff : ICON.eye;
        eye.title = off ? 'Show this tab' : 'Hide this tab';
      }
    }
    const shown = shownShortcuts();
    for (const id of shortcutsNow()) {
      const el = noteTab(id, shown.get(id));
      keep.add(el);
      bar.insertBefore(el, before);
    }
    bar.querySelectorAll('.gtab, .ntab').forEach((el) => { if (!keep.has(el)) el.remove(); });
    tint(tabEl('notes'), tintOf('notes')); // 1.5.20: Notes has a colour too (it has no entry in the list above)
    $$('.tab').forEach((el) => {
      const key = el.dataset.key || el.dataset.tab;
      el.classList.toggle('on', key === now);
      const movable = keep.has(el);
      el.classList.toggle('movable', movable && editing);
    });
    $('#tabAddGroup').hidden = !editing;
    fitTabs();
  }
  let tabsOut = []; // the keys of the tabs in » now
  // tabs that don't fit go into »: the last movable ones first, never the open one; while editing the bar wraps instead
  function fitTabs() {
    const more = $('#tabMore');
    const tabs = [...bar.querySelectorAll('.tab.movable, .tab[data-key]')].filter((el) => el.dataset.key);
    tabs.forEach((el) => el.classList.remove('ovf'));
    more.hidden = true;
    if (V.tabsEditing || !bar.clientWidth) return;
    const shown = tabs.filter((el) => !el.hidden);
    const out = [];
    for (let i = shown.length - 1; i >= 0 && bar.scrollWidth > bar.clientWidth + 1; i--) {
      if (shown[i].classList.contains('on')) continue;
      shown[i].classList.add('ovf');
      out.unshift(shown[i]);
      more.hidden = false;
    }
    more.classList.toggle('on', false);
    tabsOut = out.map((el) => el.dataset.key);
  }
  window.addEventListener('resize', () => { clearTimeout(fitTabs.t); fitTabs.t = setTimeout(fitTabs, 80); });
  const tabName = (key) => {
    if (key.startsWith('g:')) { const g = groupById(key.slice(2)); return g ? g.name || 'Group' : ''; }
    if (isNoteKey(key)) { const n = noteById(key.slice(2)); return n ? noteLabel(n) : ''; }
    return { notes: sideOn() ? 'All notes' : 'Notes', rem: 'Reminders', favs: 'Favourites', locks: 'Locked', bin: 'Bin' }[key] || key;
  };
  // the groups not pinned yet, A–Z by their path (a sub-group shows it). A hidden one (shut) can't be pinned
  function addGroupMenu(e) {
    const free = V.state.groups.filter((g) => !pinnedTab(g.id) && !isShut('group', g));
    free.sort((a, b) => groupLabel(a).localeCompare(groupLabel(b)));
    if (!free.length) { toast(V.state.groups.length ? 'Every group is a tab' : 'No groups yet'); return; }
    showCtx(e, free.map((g) => ({ label: groupLabel(g), icon: ICON.folder, run: () => pinTab(g.id) })));
  }
  // ---- 1.4.73: a tab's colour (src/tab-icons.js COLORS): a group's own (tabColor / tabAlpha), a built-in tab's in its
  // settings.listTabs entry, All notes' and Reminders' in settings.placeColors (1.5.20). The same in both layouts (the tab bar and the sidebar): the colour at its strength over the
  // window, and words dark or light, whichever reads on that mix (worked out from the window's own colour)
  function tintOf(key) { // key: 'g:<id>' | 'notes' | 'favs' | 'rem' | 'locks' | 'bin'
    const x = key.startsWith('g:') ? groupById(key.slice(2)) : tabsNow().find((t) => t.id === key) || (V.state.settings.placeColors || {})[key];
    return x && x.tabColor && TI.cleanColor(x.tabColor) ? { color: x.tabColor, alpha: TI.cleanAlpha(x.tabAlpha) } : null;
  }
  const rgbOf = (hex) => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  const linear = (v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  function tint(el, t) {
    el.classList.toggle('tint', !!t);
    if (!t) { for (const p of ['--tc', '--ta', '--tf', '--tfo']) el.style.removeProperty(p); return; }
    const c = rgbOf(TI.hex(t.color));
    const bg = rgbOf((THEMES.find((x) => x.id === themeNow()) || THEMES[0]).bg);
    const words = (alpha) => {
      const [r, g, b] = c.map((v, i) => alpha * v + (1 - alpha) * bg[i]);
      return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b) > 0.22 ? '#2B2620' : '#F6F2EA';
    };
    el.style.setProperty('--tc', TI.hex(t.color));
    el.style.setProperty('--ta', `${Math.round(t.alpha * 100)}%`);
    el.style.setProperty('--tf', words(t.alpha));
    el.style.setProperty('--tfo', words(Math.min(1, t.alpha + 0.22))); // the sidebar row shown: 22% more of it (1.4.77)
  }
  // ---- Locked can be hidden (only it, settings.listTabs): its eye while editing the tabs, its own right-click, and a
  // right-click on the empty space of the tab bar or the sidebar (1.4.73)
  const locksHidden = () => !!(tabsNow().find((t) => t.id === 'locks') || {}).hidden;
  const setLocksHidden = (hidden) => saveTabs(tabsNow().map((x) => (x.id === 'locks' ? { ...x, hidden } : x)));
  const locksLine = () => (locksHidden()
    ? { label: 'Show Locked tab', icon: ICON.eye, run: () => setLocksHidden(false) }
    : { label: 'Hide Locked tab', icon: ICON.eyeOff, run: () => setLocksHidden(true) });

  // ---- Edit (1.4.73, the owner's wish: 1.4.35's Edit title and the Group settings panel in one pop-up). Two pages:
  // - Title: the name, the icon (one of the 40, or none), the tab's colour and how strong (src/tab-icons.js ALPHA), how its tab shows
  //   (Icon / Icon + name / Name; only with a tab). The head shows the tab as it will look.
  // - Card (a group only): the group card's look, colour and name font, and Lock / Ungroup / Delete group.
  // All notes, Favourites, Reminders, Locked and the Bin keep their name and icon (greyed out); their colour can change, and
  // how a tab shows (not Notes, which is always its name, nor Reminders, which is no tab). A
  // hidden group can't be changed (main's groups:update and groups:rename leave a shut group alone): all greyed out.
  // Only the tab bar and the group's own look change, never anything inside it. Opened by: right-click a group (card,
  // tab, sidebar row) or a tab → Edit…; the group bar's palette button (#btnGroupSettings) opens it at Card.
  // editFor: what it is for: { key } a tab (its tabKey) or { gid } a group (with its tab, if it has one)
  let editFor = null;
  let renameTimer = null;
  let moreColors = false; // 1.5.20: the 15 more colours show (the plus)
  V.editPage = 'title'; // the page shown: Title from a menu, Card from the group bar's button
  const editGroupId = () => (editFor ? editFor.gid || (editFor.key.startsWith('g:') ? editFor.key.slice(2) : null) : null);
  function closeEditPop() {
    if (renameTimer) { clearTimeout(renameTimer); renameTimer = null; saveName(); }
    $('#tePop').hidden = true;
    $('#btnGroupSettings').classList.remove('on');
    editFor = null;
  }
  // the parts that never change: the icons, the tab colours (None + COLORS), the card colours. Made the first time it opens
  let editBuilt = false;
  function buildEditPop() {
    if (editBuilt) return;
    editBuilt = true;
    const grid = $('#teIcons');
    for (const id of TI.IDS) grid.append(h('button', { type: 'button', title: TI.name(id), 'data-icon': id, html: TI.svg(id) }));
    grid.append(h('button', { type: 'button', class: 'noicon', 'data-icon': '' }, 'No icon'));
    const swatch = (id) => h('button', { type: 'button', class: 'tcsw', 'data-tc': id, title: TI.colorName(id), style: `--sw:${TI.hex(id)}` });
    $('#teFirst').append(h('button', { type: 'button', class: 'tcsw none', 'data-tc': '', title: 'No colour' }), ...TI.FIRST_IDS.map(swatch),
      h('button', { type: 'button', class: 'tcsw tcplus', id: 'tePlus', 'aria-controls': 'teMore', html: '<svg viewBox="0 0 24 24"><path class="v" d="M12 5v14"/><path d="M5 12h14"/></svg>' }));
    $('#teMore').append(...TI.MORE_IDS.map(swatch)); // 1.5.20: behind the plus
    // the strength slider's ends: TI.ALPHA (one place for them)
    $('#teAlpha').min = String(Math.round(TI.ALPHA.min * 100));
    $('#teAlpha').max = String(Math.round(TI.ALPHA.max * 100));
    for (const [k, v] of Object.entries(GCOLORS)) {
      $('#gColors').append(h('button', { type: 'button', class: 'sw', 'data-gc': k, title: GNAMES[k], style: `background:${v}` }));
    }
  }
  // how far along its track the slider is, for its look
  const fillOf = (alpha) => `${((alpha - TI.ALPHA.min) / (TI.ALPHA.max - TI.ALPHA.min)) * 100}%`;
  function paintEditPop() {
    if (!editFor) return;
    const gid = editGroupId();
    const g = gid ? groupById(gid) : null;
    const key = gid ? `g:${gid}` : editFor.key;
    const t = tabsNow().find((x) => tabOf(x) === key); // none: a group not pinned, All notes, Reminders
    if (gid ? !g : !TI.FIXED[key]) { closeEditPop(); return; }
    const canEdit = !g || !isShut('group', g); // a built-in place: its colour and how its tab shows
    const own = !!g && canEdit; // name, icon, card
    const icon = g ? TI.clean(g.icon) : TI.FIXED[key];
    const tc = tintOf(key);
    const label = g ? g.name || 'Group' : tabName(key);
    // the head: the tab as it looks (its icon, name and colour), or the group's row in the sidebar
    const prev = $('#tePrev');
    const pic = g || t ? TI.svg(icon) : sideOn() ? { notes: SIDE_ICON.notes, rem: ICON.clock }[key] : ''; // (the Notes tab has none)
    prev.replaceChildren(...[pic ? h('span', { class: 'epi', html: pic }) : null, h('span', { class: 'epn' }, label)].filter(Boolean));
    tint(prev, tc);
    $('#teHead').textContent = g ? 'Edit group' : t ? `Edit ${label} tab` : `Edit ${label}`;
    // the pages: Card only for a group that can be changed
    const page = own ? V.editPage : 'title';
    $('#tePages').hidden = !own;
    $$('#tePages button').forEach((b) => b.classList.toggle('on', b.dataset.p === page));
    $$('#tePop .eppage').forEach((p) => { p.hidden = p.dataset.page !== page; });
    // Title: name, icon, colour, how its tab shows
    const name = $('#teName');
    if (document.activeElement !== name) name.value = g ? g.name || '' : label;
    name.disabled = !own;
    name.placeholder = g ? 'Group' : '';
    const grid = $('#teIcons');
    grid.classList.toggle('off', !own);
    grid.querySelectorAll('button').forEach((b) => { b.classList.toggle('on', (b.dataset.icon || null) === (icon || null)); b.disabled = !own; });
    grid.querySelector('.noicon').hidden = !g;
    $$('#teColors [data-tc]').forEach((b) => { b.classList.toggle('on', (b.dataset.tc || null) === (tc ? tc.color : null)); b.disabled = !canEdit; });
    const plus = $('#tePlus');
    $('#teMore').hidden = !moreColors;
    plus.classList.toggle('open', moreColors);
    plus.classList.toggle('on', !moreColors && !!tc && TI.MORE_IDS.includes(tc.color)); // (its colour is one of those hidden)
    plus.title = moreColors ? 'Fewer colours' : 'More colours';
    plus.setAttribute('aria-expanded', String(moreColors));
    plus.disabled = !canEdit;
    $('#teColors').classList.toggle('off', !canEdit);
    const alpha = tc ? tc.alpha : TI.ALPHA.normal;
    const range = $('#teAlpha');
    if (document.activeElement !== range) range.value = String(Math.round(alpha * 100));
    range.disabled = !canEdit || !tc;
    range.style.setProperty('--sw', tc ? TI.hex(tc.color) : 'var(--soft2)');
    range.style.setProperty('--fill', fillOf(alpha));
    $('#teAlphaOut').textContent = `${Math.round(alpha * 100)}%`;
    $('#teAlphaRow').classList.toggle('off', range.disabled);
    $('#teShowHead').hidden = $('#teShow').hidden = !t;
    const show = t ? showOf(t) : null;
    $$('#teShow button').forEach((x) => {
      x.classList.toggle('on', x.dataset.v === show);
      x.disabled = !icon && x.dataset.v !== 'name';
    });
    // Card: the group card's look, colour and name font; lock, ungroup, delete
    if (own) {
      $$('#gStyles button').forEach((b) => b.classList.toggle('on', b.dataset.style === (g.style || 'stack')));
      $('#gStyles').style.setProperty('--gc', GCOLORS[g.color] || GCOLORS.kraft);
      $$('#gColors .sw').forEach((b) => b.classList.toggle('on', b.dataset.gc === (g.color || 'kraft')));
      $$('#gNameFont button').forEach((b) => b.classList.toggle('on', b.dataset.font === (g.titleFont || 'hand')));
      $('#gLock').innerHTML = g.locked ? ICON.unlock + 'Remove lock…' : ICON.lock + 'Lock group';
      const locked = groupIsLocked(g);
      $('#gTrash').disabled = locked;
      $('#gTrash').title = locked ? 'Locked: can’t be deleted' : '';
    }
    editFor.tab = t ? tabOf(t) : null;
    editFor.key2 = key; // what its colour belongs to
    editFor.g = own ? g.id : null;
    editFor.can = canEdit;
  }
  // what: { key } a tab or { gid } a group; anchor: the element it opens by (else the mouse: at); page: 'title' (the first) | 'card'
  function openEditPop(what, anchor, at, page) {
    if (renameTimer) { clearTimeout(renameTimer); renameTimer = null; saveName(); }
    buildEditPop();
    editFor = what;
    V.editPage = page || 'title';
    const its = tintOf(what.gid ? `g:${what.gid}` : what.key);
    moreColors = !!its && TI.MORE_IDS.includes(its.color); // (its own colour always shows)
    const pop = $('#tePop');
    pop.hidden = false;
    paintEditPop();
    if (!editFor) return;
    $('#btnGroupSettings').classList.toggle('on', !!(anchor && anchor.id === 'btnGroupSettings'));
    placeEditPop(anchor, at);
    if (editFor.g && V.editPage === 'title') { $('#teName').focus(); $('#teName').select(); }
  }
  // its place is set once, when it opens: a change on the Card page re-draws the sidebar and the tabs (the row or tab it
  // opened by is a new element then), so placing it again would put it somewhere else
  function placeEditPop(a0, m) {
    const pop = $('#tePop');
    pop.style.maxHeight = '';
    // an anchor that doesn't show (a tab in », a row scrolled away): by the mouse, else under the tab bar
    const a = a0 && a0.isConnected && a0.getClientRects().length ? a0 : null;
    const r = a ? a.getBoundingClientRect() : m ? { left: m.clientX, right: m.clientX, top: m.clientY, bottom: m.clientY } : bar.getBoundingClientRect();
    // a sidebar row (1.4.45): it opens beside it, at its top; the group bar's button: under it, at its right edge
    const beside = !!(a && a.closest && a.closest('#side'));
    const right = !!(a && a.id === 'btnGroupSettings');
    const x = beside ? r.right + 8 : right ? r.right - pop.offsetWidth : r.left;
    pop.style.left = `${Math.max(8, Math.min(x, innerWidth - pop.offsetWidth - 8))}px`;
    pop.style.top = `${Math.max(8, Math.min(beside ? r.top : r.bottom + 6, innerHeight - pop.offsetHeight - 8))}px`;
  }
  // the other page (Title / Card) has another height: it stays where it is and scrolls inside, unless too little room is
  // left under it; then it moves up, never sideways
  function keepEditPopInView() {
    const pop = $('#tePop');
    pop.style.maxHeight = '';
    const room = innerHeight - pop.offsetTop - 8;
    if (pop.offsetHeight <= room) return;
    if (room >= 260) { pop.style.maxHeight = `${room}px`; return; }
    pop.style.top = `${Math.max(8, innerHeight - pop.offsetHeight - 8)}px`;
  }
  // right-click a group card → Edit… (list/settings-menus.js groupMenu): by its tab, its sidebar row (1.4.45) or the mouse
  const openGroupEdit = (g, e, page) => openEditPop({ gid: g.id }, sideOn() ? side.querySelector(`.sitem[data-side="g:${CSS.escape(g.id)}"]`) : tabEl(`g:${g.id}`), e, page);
  // the group open in the list: its bar's palette button opens its Card page (and closes it again)
  $('#btnGroupSettings').addEventListener('click', () => {
    const g = groupById(V.openGroup);
    if (!g) return;
    if (editFor && editGroupId() === g.id && $('#btnGroupSettings').classList.contains('on')) { closeEditPop(); return; }
    openEditPop({ gid: g.id }, $('#btnGroupSettings'), null, 'card');
  });
  $('#tePages').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || !editFor) return;
    V.editPage = b.dataset.p;
    paintEditPop();
    keepEditPopInView();
  });
  $('#teClose').addEventListener('click', () => closeEditPop());
  // the name: shown on the tab as it is typed, saved 300 ms after the typing stops (and when the pop-up closes)
  let nameFor = null;
  function saveName() {
    const g = nameFor ? groupById(nameFor) : null;
    nameFor = null;
    if (g && !isShut('group', g)) S.groups.rename(g.id, g.name || '');
  }
  $('#teName').addEventListener('input', (e) => {
    const g = editFor && editFor.g ? groupById(editFor.g) : null;
    if (!g || isShut('group', g)) return;
    g.name = e.target.value;
    nameFor = g.id;
    render();
    clearTimeout(renameTimer);
    renameTimer = setTimeout(() => { renameTimer = null; saveName(); }, 300);
  });
  $('#teName').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); closeEditPop(); } });
  // a change of the group itself: shown at once, then saved (main sends the list again)
  async function editGroup(patch) {
    const g = editFor && editFor.g ? groupById(editFor.g) : null;
    if (!g || isShut('group', g)) return;
    Object.assign(g, patch);
    render();
    paintEditPop();
    await S.groups.update(g.id, patch);
  }
  $('#teIcons').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b && !b.disabled) editGroup({ icon: b.dataset.icon || null });
  });
  // the colour: a group's own, a tab's entry in settings.listTabs, else the place's in settings.placeColors
  function setTint(color, alpha) {
    if (!editFor || !editFor.can) return;
    const key = editFor.key2;
    const patch = { tabColor: color, tabAlpha: alpha };
    if (key.startsWith('g:')) { editGroup(patch); return; }
    if (!tabsNow().some((x) => x.id === key)) { // All notes, Reminders: settings.placeColors (1.5.20)
      const { [key]: was, ...others } = V.state.settings.placeColors || {};
      saveSide({ placeColors: color ? { ...others, [key]: patch } : others });
      render();
      paintEditPop();
      return;
    }
    saveTabs(tabsNow().map((x) => {
      if (x.id !== key) return x;
      const { tabColor, tabAlpha, ...rest } = x;
      return color ? { ...rest, ...patch } : rest;
    }));
    paintEditPop();
  }
  $('#teColors').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled || !editFor) return;
    if (b.id === 'tePlus') { moreColors = !moreColors; paintEditPop(); keepEditPopInView(); return; }
    const now = tintOf(editFor.key2);
    setTint(b.dataset.tc || null, now ? now.alpha : TI.ALPHA.normal);
  });
  // the strength: shown while it is dragged, saved when let go
  $('#teAlpha').addEventListener('input', (e) => {
    if (!editFor) return;
    const now = tintOf(editFor.key2);
    if (!now) return;
    const alpha = TI.cleanAlpha(Number(e.target.value) / 100);
    $('#teAlphaOut').textContent = `${Math.round(alpha * 100)}%`;
    e.target.style.setProperty('--fill', fillOf(alpha));
    const live = { color: now.color, alpha };
    tint($('#tePrev'), live);
    // its tab and its sidebar row too
    [tabEl(editFor.key2), side.querySelector(`.sitem[data-side="${CSS.escape(editFor.key2)}"]`)].forEach((x) => x && tint(x, live));
  });
  $('#teAlpha').addEventListener('change', (e) => {
    const now = editFor && tintOf(editFor.key2);
    if (now) setTint(now.color, TI.cleanAlpha(Number(e.target.value) / 100));
  });
  $('#teShow').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled || !editFor || !editFor.tab) return;
    saveTabs(tabsNow().map((x) => (tabOf(x) === editFor.tab ? { ...x, show: b.dataset.v } : x)));
    paintEditPop();
  });
  // Card
  $('#gStyles').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) editGroup({ style: b.dataset.style }); });
  $('#gColors').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) editGroup({ color: b.dataset.gc }); });
  $('#gNameFont').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) editGroup({ titleFont: b.dataset.font }); });
  const cardGroup = () => (editFor && editFor.g ? groupById(editFor.g) : null);
  $('#gLock').addEventListener('click', () => { const g = cardGroup(); if (!g) return; closeEditPop(); (g.locked ? unlockGroup(g) : lockGroup(g)); });
  $('#gUngroup').addEventListener('click', () => { const g = cardGroup(); if (!g) return; closeEditPop(); dissolveGroup(g); });
  $('#gTrash').addEventListener('click', () => { const g = cardGroup(); if (!g) return; closeEditPop(); trashGroup(g); });
  document.addEventListener('mousedown', (e) => { if (editFor && !e.target.closest('#tePop, #ctx, #ctxSub, #btnGroupSettings')) closeEditPop(); });
  // (Notes has no data-key: it never moves, and never goes into »)
  const tabEl = (key) => bar.querySelector(key === 'notes' ? '.tab[data-tab="notes"]' : `.tab[data-key="${CSS.escape(key)}"]`);
  function tabMenu(e, key) {
    if (isNoteKey(key)) { // a note's tab: Move left / right among the note tabs, then its card's menu (Remove from tabs…)
      const n = noteById(key.slice(2));
      if (!n) return;
      const keys = [...bar.querySelectorAll('.ntab:not([hidden])')].map((el) => el.dataset.key);
      const i = keys.indexOf(key);
      noteMenu(n, e, [
        i > 0 ? { label: 'Move left', icon: '', run: () => moveTab(key, keys[i - 1]) } : null,
        i >= 0 && i < keys.length - 1 ? { label: 'Move right', icon: '', run: () => moveTab(key, keys[i + 2] || null) } : null,
        { label: 'Edit tabs', icon: ICON.edit, run: () => { V.tabsEditing = true; paintTabs(); } }, '-']);
      return;
    }
    const list = tabsNow().map(tabOf);
    const i = list.indexOf(key);
    const t = tabsNow().find((x) => tabOf(x) === key);
    const g = t && t.group ? groupById(t.group) : null;
    showCtx(e, [
      { label: 'Edit…', icon: ICON.edit, run: () => openEditPop({ key }, tabEl(key) || bar) },
      key === 'locks' ? locksLine() : null,
      '-',
      // (Notes always comes first: no Move)
      i > 0 ? { label: 'Move left', icon: '', run: () => moveTab(key, list[i - 1]) } : null,
      i >= 0 && i < list.length - 1 ? { label: 'Move right', icon: '', run: () => moveTab(key, list[i + 2] || null) } : null,
      { label: 'Edit tabs', icon: ICON.edit, run: () => { V.tabsEditing = true; paintTabs(); } },
      key.startsWith('g:') ? '-' : null,
      key.startsWith('g:') ? { label: 'Remove from tabs', icon: ICON.pin, run: () => unpinTab(key.slice(2)) } : null,
    ]);
  }
  // a menu opened by a button of the bar opens under it
  const under = (el) => { const r = el.getBoundingClientRect(); return { target: el, clientX: r.left, clientY: r.bottom + 4 }; };
  bar.addEventListener('click', (e) => {
    const t = e.target;
    if (t.closest('#btnTabsEdit')) { V.tabsEditing = !V.tabsEditing; paintTabs(); return; }
    if (t.closest('#tabAddGroup')) { addGroupMenu(under(t.closest('#tabAddGroup'))); return; }
    if (t.closest('#tabMore')) {
      showCtx(under(t.closest('#tabMore')), tabsOut.map((key) => ({ label: tabName(key), icon: key.startsWith('g:') ? ICON.folder : '',
        run: () => (isNoteKey(key) ? S.list.openNote(key.slice(2)) : setTab(key)) })));
      return;
    }
    const tab = t.closest('.tab');
    if (!tab) return;
    const key = tab.dataset.key || tab.dataset.tab;
    if (t.closest('.tx') && key.startsWith('g:')) { unpinTab(key.slice(2)); return; }
    if (isNoteKey(key)) { if (t.closest('.tx')) setShortcut(key.slice(2), false); else S.list.openNote(key.slice(2)); return; }
    if (t.closest('.teye')) { setLocksHidden(!locksHidden()); return; }
    setTab(key);
  });
  // right-click a tab: its menu; the bar's empty space (1.4.73): show / hide Locked, Edit tabs
  bar.addEventListener('contextmenu', (e) => {
    const tab = e.target.closest('.tab');
    const key = tab && (tab.dataset.key || (tab.dataset.tab === 'notes' ? 'notes' : ''));
    if (tab && !key) return; // Settings
    e.preventDefault();
    if (key) { tabMenu(e, key); return; }
    if (e.target.closest('button')) return;
    showCtx(e, [locksLine(), '-', { label: V.tabsEditing ? 'Done editing tabs' : 'Edit tabs', icon: ICON.edit, run: () => { V.tabsEditing = !V.tabsEditing; paintTabs(); } }]);
  });
  // a group card dropped on the bar is pinned (at the end); a note card is added to the note tabs (1.4.86)
  const tabDrop = () => {
    const d = V.drag;
    if (d.many) return false;
    if (d.kind === 'group') return !pinnedTab(d.id);
    const n = d.kind === 'note' && noteById(d.id);
    return !!n && !isShortcut(n.id) && !isShut('note', n);
  };
  dropTarget(bar, tabDrop, (d) => (d.kind === 'group' ? pinTab(d.id) : setShortcut(d.id, true)), () => (V.drag.kind === 'group' ? 'Pin as tab' : 'Add to tabs'));
  // ---- while editing, a tab is moved by dragging it. Pointer events, not the browser's drag and drop (that only started
  // in the app's window after a resize, and showed nothing until the drop): the tab follows the mouse and the other tabs
  // slide aside at once, so where it lands is always in sight; it is saved when let go. A press that doesn't move is a
  // click. The bar holds the pointer (the tab itself moves in the page, which would lose it)
  const movables = () => [...bar.querySelectorAll('.tab.movable')];
  // where the mouse is in the bar's own layout (offsetLeft / offsetTop: the tabs' places without their slides)
  const inBar = (e) => { const b = bar.getBoundingClientRect(); return [e.clientX - b.left - bar.clientLeft, e.clientY - b.top - bar.clientTop]; };
  // the tabs that change place glide there from where they were
  function slide(list, change) {
    const was = new Map(list.map((el) => [el, [el.offsetLeft, el.offsetTop]]));
    change();
    for (const el of list) {
      const [x, y] = was.get(el);
      const dx = x - el.offsetLeft;
      const dy = y - el.offsetTop;
      if (!dx && !dy) continue;
      el.style.transition = 'none';
      el.style.transform = `translate(${dx}px, ${dy}px)`;
      void el.offsetWidth;
      el.style.transition = '';
      el.style.transform = '';
    }
  }
  function followTab(e) {
    const { el } = td;
    const [px, py] = inBar(e);
    // it goes before the first tab after the mouse (a later row, or this row and past its middle); else at the end. A note
    // tab moves among the note tabs, the others among themselves (the note tabs come after them: two lists)
    const note = isNoteKey(td.key);
    const others = movables().filter((o) => o !== el && isNoteKey(o.dataset.key) === note);
    const end = note ? $('#tabAddGroup') : bar.querySelector('.ntab') || $('#tabAddGroup');
    const next = others.find((o) => py < o.offsetTop || (py < o.offsetTop + o.offsetHeight && px < o.offsetLeft + o.offsetWidth / 2)) || end;
    if (el.nextElementSibling !== next) slide(others, () => bar.insertBefore(el, next));
    el.style.transform = `translate(${px - td.gx - el.offsetLeft}px, ${py - td.gy - el.offsetTop}px)`;
  }
  function endTabDrag(save) {
    const t = td;
    td = null;
    bar.classList.remove('tabsmoving');
    if (!t || !t.on) return;
    try { bar.releasePointerCapture(t.id); } catch { /* already let go */ }
    t.el.classList.remove('tdrag');
    t.el.style.transform = ''; // it glides into its place
    if (save && isNoteKey(t.key)) {
      const ids = movables().map((el) => el.dataset.key).filter(isNoteKey).map((k) => k.slice(2));
      if (ids.length === shortcutsNow().length && ids.some((id, i) => id !== shortcutsNow()[i])) { setShortcuts(ids); return; }
    } else if (save) {
      const list = tabsNow();
      const keys = movables().map((el) => el.dataset.key).filter((k) => !isNoteKey(k));
      const next = keys.map((k) => list.find((x) => tabOf(x) === k)).filter(Boolean);
      if (next.length === list.length && next.some((x, i) => x !== list[i])) { saveTabs(next); return; }
    }
    paintTabs(); // nothing moved (or Esc): the saved order
  }
  bar.addEventListener('pointerdown', (e) => {
    tdClick = false;
    if (!V.tabsEditing || e.button !== 0 || td) return;
    const el = e.target.closest('.tab.movable');
    if (!el || e.target.closest('.tx, .teye')) return;
    td = { el, key: el.dataset.key, id: e.pointerId, x: e.clientX, y: e.clientY, on: false };
  });
  bar.addEventListener('pointermove', (e) => {
    if (!td || e.pointerId !== td.id) return;
    if (!td.on) {
      if (Math.hypot(e.clientX - td.x, e.clientY - td.y) < 4) return;
      td.on = true;
      bar.setPointerCapture(e.pointerId);
      const [px, py] = inBar({ clientX: td.x, clientY: td.y });
      td.gx = px - td.el.offsetLeft;
      td.gy = py - td.el.offsetTop;
      td.el.classList.add('tdrag');
      bar.classList.add('tabsmoving');
    }
    followTab(e);
  });
  bar.addEventListener('pointerup', (e) => {
    if (!td || e.pointerId !== td.id) return;
    tdClick = td.on;
    endTabDrag(true);
    setTimeout(() => { tdClick = false; });
  });
  bar.addEventListener('pointercancel', (e) => { if (td && e.pointerId === td.id) endTabDrag(false); });
  bar.addEventListener('click', (e) => { if (tdClick) { tdClick = false; e.stopImmediatePropagation(); } }, true);
  // ================================================================ 1.4.44: the Sidebar view
  // Settings → General → Layout (settings.listView): 'tabs' (the bar above) or 'sidebar': the same places down the left side,
  // plus the groups (a tree: 1.4.45) and every tag. A click does what its tab, group card or tag chip does (setTab,
  // openGroupView, toggleTag); Reminders is the clock button's filter (V.remOnly). A card dragged onto a group moves into it,
  // onto All notes up to the top. Meanwhile the tab bar and the tag row hide, and a narrow window gets a rail of icons
  // (list-base.css body.sidebar).
  // 1.4.45 (the owner's wishes):
  // - Settings turns the sidebar into its sections: Settings' own #setNav moves in here (body.sideset), and back out to
  //   #viewSettings when Settings closes or the layout is Tabs. One nav, so showSection and its keys work the same.
  // - The width is dragged at the edge (#sideGrip): 20% narrower to 20% wider than 212 px (store.js SIDE_WIDTH), saved as
  //   settings.sideWidth when let go; a double-click puts it back. The rail ignores it.
  // - Groups are a tree, like folders in Explorer (settings.sideOpen): its sub-groups show under it, a step further in.
  //   1.4.81 (the owner's wish): one click does both, at once and as fast as you click (no double-click timer): a click on a
  //   group opens it and shows the groups inside; a click on the group shown closes it (hides them) and goes up to the group
  //   around it, or All notes. The arrow only shows which groups have groups inside (not a button of its own). Opening a
  //   group anywhere opens the way to it here. While a group is open, the other groups fade to 75% (.sdim; the groups around
  //   it stay), back to full on hover. A hidden group shows none of its own.
  // - Each section is put in order by dragging (places, groups among their own siblings, tags: settings.sideOrder), or by
  //   the right-click menu's Move up / Move down. Right-click a group: its card's menu (Edit title… = its name and icon).
  const side = $('#side');
  let sd = null; // a row being moved (below): { unit, box, id, x, y, gy, was, on }
  let sdClick = false; // the click that ends a move opens nothing
  let sizing = null; // the edge being dragged (below): { id, x, w, now }
  const SIDE_ICON = {
    notes: '<svg viewBox="0 0 24 24"><path d="M5 3h14v12l-6 6H5z"/><path d="M13 21v-6h6"/></svg>',
    gear: $('.tab[data-tab="settings"] svg').outerHTML, // 1.4.47: the Settings tab's own cog (it had rays: a sun)
    fx: '<svg viewBox="0 0 24 24"><path d="M12 3c.6 3.6 2.4 5.4 6 6-3.6.6-5.4 2.4-6 6-.6-3.6-2.4-5.4-6-6 3.6-.6 5.4-2.4 6-6z"/><path d="M18.5 15c.3 1.6 1 2.3 2.5 2.5-1.5.3-2.2 1-2.5 2.5-.3-1.5-1-2.2-2.5-2.5 1.5-.2 2.2-.9 2.5-2.5z"/><path class="slash" d="M4 20 20 4"/></svg>',
    chev: '<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>',
  };
  const SIDE_W = { min: 170, normal: 212, max: 254 }; // = store.js SIDE_WIDTH (main cleans what is saved)
  const PLACES = ['notes', 'favs', 'rem', 'locks']; // = store.js SIDE_PLACES: their first order
  const sideOn = () => V.state.settings.listView === 'sidebar';
  const sideOrder = () => V.state.settings.sideOrder || { places: [], groups: [], tags: [] };
  const saveSide = (patch) => { Object.assign(V.state.settings, patch); S.settings.set(patch); };
  // the saved order first, the rest after in their own order (`rest`: a compare, or the order they came in)
  function inOrder(items, keyOf, saved, rest = null) {
    const at = new Map(saved.map((k, i) => [k, i]));
    const known = items.filter((x) => at.has(keyOf(x))).sort((a, b) => at.get(keyOf(a)) - at.get(keyOf(b)));
    const others = items.filter((x) => !at.has(keyOf(x)));
    return [...known, ...(rest ? others.sort(rest) : others)];
  }
  // one row: { key, icon, label, count, on, title, run, drop: { can, run, label }, depth, kids: 'open' | 'shut' | '' (a group
  // with sub-groups or none: the arrow), menu }; key: what it is ('notes', 'g:<id>', 't:<tag>'…)
  // the arrow in a row's left edge. 1.4.96 (the owner's wish): with o.fold it is a button of its own that only opens or
  // closes what is under the row (the view stays where it is); a click on the rest of the row still does both (opens the
  // place and its tree). Without o.fold (a row with nothing under it) it only keeps its room
  function chevOf(o) {
    const open = o.kids === 'open';
    if (!o.kids || !o.fold) return h('span', { class: 'schev' + (o.kids ? ` ${o.kids}` : ''), 'aria-hidden': 'true', html: o.kids ? SIDE_ICON.chev : '' });
    const fold = (e) => { e.preventDefault(); e.stopPropagation(); o.fold(); };
    const c = h('span', {
      class: `schev fold ${o.kids}`, role: 'button', tabindex: '0', 'aria-expanded': String(open),
      title: open ? 'Collapse' : 'Expand', html: SIDE_ICON.chev, onclick: fold,
    });
    c.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') fold(e); });
    return c;
  }
  function sideItem(o) {
    const b = h('button', {
      class: 'sitem' + (o.on ? ' on' : '') + (o.cls ? ` ${o.cls}` : ''), type: 'button', 'data-side': o.key, title: o.title || o.label, 'aria-current': o.on ? 'page' : null,
      style: o.depth ? `--d: ${o.depth}` : null, 'aria-expanded': o.kids ? String(o.kids === 'open') : null,
      onclick: o.run,
    }, o.kids == null ? null : chevOf(o),
    h('span', { class: 'si', style: o.iconStyle || null, html: o.icon }), h('span', { class: 'sl' }, o.label),
    o.count == null ? null : typeof o.count === 'string' && o.count.startsWith('<') ? h('span', { class: 'sn', html: o.count }) : h('span', { class: 'sn' }, String(o.count)));
    if (o.drop) dropTarget(b, o.drop.can, o.drop.run, o.drop.label);
    if (o.tint) tint(b, o.tint); // 1.4.73: a tab's colour, the same as in the tab bar
    if (o.menu) b.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation(); o.menu(e); });
    return b;
  }
  // the reminders filter is also the clock button's: both show it
  function setRemOnly(on) {
    V.remOnly = on;
    $('#btnRem').classList.toggle('on', on);
    $('#btnRem').setAttribute('aria-pressed', String(on));
  }
  // to a place of the cards: the top of Notes, Favourites, Locked, or the reminders
  function sideGo(tab, rem = false) {
    setRemOnly(rem);
    if (tab === 'notes') { V.openGroup = null; V.tabRoot = null; }
    if (V.tab === tab && V.tab !== 'settings') { render(true); $('#viewNotes').scrollTop = 0; return; }
    setTab(tab);
  }
  // ---- the groups' tree. Shown: a hidden group (with its lock) or one the list shows (groupHere: an empty one too)
  const gname = (g) => g.name || 'Group';
  const sideKids = (pid) => (pid && isShut('group', groupById(pid)) ? [] // a hidden group shows nothing of its own
    : inOrder(childGroups(pid).filter((g) => isShut('group', g) || groupHere(g.id)), (g) => g.id, sideOrder().groups,
      (a, b) => gname(a).localeCompare(gname(b), undefined, { sensitivity: 'base' })));
  const openSet = () => new Set(V.state.settings.sideOpen || []);
  // a group opened anywhere (a card, a tab, a path, here): the way to it opens in the tree, and the group itself
  let sideSeen = null;
  function openWayTo(id) {
    if (id === sideSeen) return;
    sideSeen = id;
    if (!id) return;
    const set = openSet();
    const size = set.size;
    // the groups around it, and itself when it has groups inside to show
    chainOf(id).forEach((g) => { if (!isShut('group', g) && (g.id !== id || sideKids(id).length)) set.add(g.id); });
    if (set.size !== size) saveSide({ sideOpen: [...set] });
  }
  // 1.4.81: the group shown, closed from its row: its tree shuts and the view goes up one level (All notes at the top)
  function closeGroupHere(g) {
    const set = openSet();
    if (set.delete(g.id)) saveSide({ sideOpen: [...set] });
    const up = g.parentId ? groupById(g.parentId) : null;
    if (up) openGroupView(up); else sideGo('notes');
  }
  // 1.4.96: the arrow's own click: the group's tree opens or closes, nothing else
  function foldGroup(id) {
    const set = openSet();
    if (!set.delete(id)) set.add(id);
    saveSide({ sideOpen: [...set] });
    paintSide();
  }
  // path: the open group and the groups around it (1.4.78: the other groups fade while a group is open), else null
  function groupNode(g, depth, mark, path) {
    const shut = isShut('group', g);
    const icon = TI.clean(g.icon);
    const kids = sideKids(g.id);
    const open = !!kids.length && openSet().has(g.id);
    const row = sideItem({
      key: `g:${g.id}`, icon: icon ? TI.svg(icon) : ICON.folder, label: gname(g), count: shut ? ICON.lock : notesInTree(g.id).length, title: groupLabel(g),
      depth, kids: kids.length ? (open ? 'open' : 'shut') : '', on: mark === g.id, tint: tintOf(`g:${g.id}`),
      cls: path && !path.has(g.id) ? 'sdim' : null,
      // 1.4.81: the group shown closes (its tree too); any other opens (openGroupView → openWayTo shows its tree)
      run: () => {
        const shown = V.tab === 'notes' && !V.remOnly && V.openGroup === g.id;
        setRemOnly(false); clearSearch();
        if (shown) closeGroupHere(g); else openGroupView(g);
      },
      drop: { can: () => canMove(V.drag, g.id), run: (d) => moveInto(d, g.id), label: () => 'Move into this group' },
      menu: (e) => groupMenu(g, e, [...moveLines(row), '-']),
      fold: () => foldGroup(g.id), // (1.4.96: only its tree)
    });
    return h('div', { class: 'snode', 'data-node': `g:${g.id}` }, row,
      open ? h('div', { class: 'skids', role: 'group' }, ...kids.map((k) => groupNode(k, depth + 1, mark, path))) : null);
  }
  // ---- the shortcuts. 1.4.80 (the owner's wish): notes added to the sidebar (settings.sideNotes, in their order; a card's
  // menu → Add to sidebar). "Pinned" already means a note kept on top, so these are Shortcuts. 1.4.86 (the owner's wish): the
  // same list is the note tabs of the Tabs layout (.ntab above; a card's menu there → Add to tabs), so adding or removing
  // one in either layout shows in both. A click opens the note, as its card does. Shown only for a note the list shows as a
  // card: one in the Bin or in a hidden group stays in the list (back with it); a note its lock hides shows what its card
  // shows (its title while locked and a lock). Never a change to the note
  function setShortcuts(ids) {
    saveSide({ sideNotes: ids });
    paintTabs(); // the sidebar too
  }
  function setShortcut(id, on) {
    const n = noteById(id);
    if (on && (!n || isShut('note', n) || isShortcut(id))) return;
    setShortcuts(on ? [...shortcutsNow(), id] : shortcutsNow().filter((x) => x !== id));
    if (on) toast(sideOn() ? 'Added to the sidebar' : 'Added to the tabs');
  }
  // the shortcuts shown now: id → note
  function shownShortcuts() {
    const ids = new Set(shortcutsNow());
    return new Map(live().filter((n) => ids.has(n.id) && noteShown(n)).map((n) => [n.id, n]));
  }
  function noteLabel(n) {
    const title = (n.title || '').trim();
    if (n.locked) return title || 'Locked note';
    return title || (n.text || '').split('\n').map((x) => x.trim()).find(Boolean) || 'Empty note';
  }
  // fav: a row under Favourites (1.4.90): a step in, and no Move up / down (their order is the Favourites tab's)
  function noteRow(n, fav = false) {
    const paper = SWATCH[n.color] || SWATCH.yellow;
    const row = sideItem({
      key: `${fav ? 'fn' : 'n'}:${n.id}`, label: noteLabel(n), cls: 'snote', title: n.locked ? 'Locked note' : noteLabel(n),
      icon: n.locked ? ICON.lock : `<i class="spaper" style="background: ${paper}"></i>`,
      count: n.open ? '<i class="sopen" title="Open"></i>' : null, depth: fav ? 1 : 0, kids: fav ? '' : null, // (under Favourites: in line with it)
      run: () => S.list.openNote(n.id),
      // the note as it is now (the row is rebuilt on every paint, but a menu stays open a while)
      menu: (e) => { const m = noteById(n.id); if (m) noteMenu(m, e, fav ? [] : [...moveLines(row), '-']); },
    });
    return row;
  }
  // ---- 1.4.90 (the owner's wish): the favourites can show under Favourites, a step in, like a group's sub-groups
  // (settings.sideFavs). 1.4.94 (the owner's wish): the row itself opens and closes them, as a group's row does (the arrow
  // in its left edge, 1.4.96: a button of its own that only shows or hides them): a click on the row goes to the Favourites view with them open; a click while it is shown only
  // opens or closes them (favsClick, 1.4.95). Its right-click shows or hides them too. The same ones the Favourites view
  // shows (favourites(): none from inside a hidden group), in its order. A group opens as its card does (and takes a
  // dropped card), a note opens as a shortcut does. They are not moved here
  const favsOpen = () => !!V.state.settings.sideFavs;
  const setFavsOpen = (on) => { saveSide({ sideFavs: on }); paintSide(); };
  function favRows() {
    const f = favourites();
    const items = sortItems([...f.groups.map((g) => ({ kind: 'group', group: g, notes: notesInTree(g.id) })), ...f.notes.map((n) => ({ kind: 'note', note: n }))]);
    return items.map((it) => (it.kind === 'note' ? noteRow(it.note, true) : favGroupRow(it.group)));
  }
  function favGroupRow(g) {
    const icon = TI.clean(g.icon);
    return sideItem({
      key: `fg:${g.id}`, icon: icon ? TI.svg(icon) : ICON.folder, label: gname(g), count: isShut('group', g) ? ICON.lock : notesInTree(g.id).length,
      title: groupLabel(g), depth: 1, kids: '', tint: tintOf(`g:${g.id}`),
      run: () => { setRemOnly(false); clearSearch(); openGroupView(g); },
      drop: { can: () => canMove(V.drag, g.id), run: (d) => moveInto(d, g.id), label: () => 'Move into this group' },
      menu: (e) => groupMenu(g, e),
    });
  }
  // a click on the Favourites row. 1.4.95 (the owner's wish): while the Favourites view is shown, a click only opens or
  // closes the favourites under it (the view stays); from anywhere else it shows the view with them open
  function favsClick(any) {
    if (V.tab === 'favs') {
      if (any) setFavsOpen(!favsOpen());
      return;
    }
    if (any && !favsOpen()) saveSide({ sideFavs: true });
    sideGo('favs');
  }
  const sideNoteRows = () => {
    const shown = shownShortcuts();
    return shortcutsNow().filter((id) => shown.has(id)).map((id) => noteRow(shown.get(id)));
  };
  // the row shown as the place: the open group, or the nearest group around it whose tree is closed
  function markOf() {
    if (!(V.tab === 'notes' && !V.remOnly && V.openGroup)) return null;
    const open = openSet();
    const chain = chainOf(V.openGroup).reverse(); // the top first
    let mark = null;
    for (const g of chain) { mark = g.id; if (!open.has(g.id)) break; }
    return mark;
  }
  function paintSide() {
    const on = sideOn();
    document.body.classList.toggle('sidebar', on);
    side.hidden = !on;
    // Settings' sections: in the sidebar while Settings is open there, else in Settings itself
    const inSet = on && V.tab === 'settings';
    document.body.classList.toggle('sideset', inSet);
    const nav = $('#setNav');
    if (inSet && nav.parentElement !== side) side.insertBefore(nav, $('#sideFoot'));
    if (!inSet && nav.parentElement === side) $('#viewSettings').insertBefore(nav, $('#viewSettings .setpane'));
    if (!on) return;
    if (V.tabsEditing) V.tabsEditing = false; // there is no tab bar to edit
    const w = V.state.settings.sideWidth;
    if (!sizing) document.body.style.setProperty('--sidewant', `${w ? Math.min(SIDE_W.max, Math.max(SIDE_W.min, w)) : SIDE_W.normal}px`);
    openWayTo(V.tab === 'notes' ? V.openGroup : null);
    if (sd && sd.on) return; // a row being moved: its drop paints the sidebar
    const cards = cardsTabNow();
    const inNotes = V.tab === 'notes' && !V.remOnly;
    const locksOff = locksHidden();
    const remCount = live().filter((n) => n.reminders && n.reminders.length).length + (V.state.solos || []).filter((r) => !r.doneAt).length; // (1.4.55: and their own)
    const PLACE = {
      notes: { icon: SIDE_ICON.notes, label: 'All notes', count: $('#cNotes').textContent, on: inNotes && !V.openGroup, run: () => sideGo('notes'),
        drop: { can: () => canMove(V.drag, null), run: (d) => moveInto(d, null), label: () => 'Move to the top' } },
      favs: { icon: ICON.star, label: 'Favourites', count: $('#cFavs').textContent, on: V.tab === 'favs', title: 'Your starred notes and groups' },
      rem: { icon: ICON.clock, label: 'Reminders', count: remCount, on: V.tab === 'notes' && V.remOnly, title: 'Your reminders', run: () => sideGo('notes', true) },
      locks: { icon: ICON.lock, label: 'Locked', count: $('#cLocks').textContent, on: V.tab === 'locks', title: 'Your locked notes and groups', run: () => sideGo('locks') },
    };
    // Edit… changes a place's colour (1.4.73; 1.5.20: All notes' and Reminders' too), and Locked hides
    const editLine = (k, row) => ({ label: 'Edit…', icon: ICON.edit, run: () => openEditPop({ key: k }, row) });
    const favs = favRows();
    PLACE.favs.run = () => favsClick(!!favs.length);
    PLACE.favs.fold = () => setFavsOpen(!favsOpen()); // (1.4.96: the arrow only shows or hides them)
    // every place keeps the arrow's room (as a group without groups inside does), so the icons stay in line with the groups;
    // Favourites shows its arrow while it has favourites to show
    const kidsOf = (k) => (k === 'favs' && favs.length ? (favsOpen() ? 'open' : 'shut') : '');
    const favLine = () => (favs.length ? { label: favsOpen() ? 'Hide favourites here' : 'Show favourites here', icon: ICON.star, run: () => setFavsOpen(!favsOpen()) } : null);
    const places = inOrder(PLACES, (k) => k, sideOrder().places).filter((k) => !(k === 'locks' && locksOff)).map((k) => {
      const row = sideItem({
        key: k, ...PLACE[k], kids: kidsOf(k), tint: tintOf(k),
        menu: (e) => showCtx(e, [editLine(k, row), k === 'favs' ? favLine() : null, k === 'locks' ? locksLine() : null, '-', ...moveLines(row),
          locksOff ? '-' : null, locksOff ? locksLine() : null]),
      });
      if (k !== 'favs' || !favs.length) return row;
      // (the row and its list move as one, like a group and its open tree)
      return favsOpen() ? h('div', { class: 'snode', 'data-node': 'favs' }, row, h('div', { class: 'skids sfavs', role: 'group' }, ...favs)) : row;
    });
    // the groups at the top level, then (opened) the ones inside them
    const mark = markOf();
    const path = mark ? new Set(chainOf(mark).map((x) => x.id)) : null;
    const groupNodes = sideKids(null).map((g) => groupNode(g, 0, mark, path));
    const noteRows = sideNoteRows();
    // every tag in use: a click picks or drops it, like the chips (they hide in this view). Picking one goes to the top of All
    // notes first, so it finds the notes everywhere (the chips filter where you are). Two or more: All / Any
    const tags = inOrder(knownTags(), (t) => t.tag, sideOrder().tags);
    const tagRows = tags.map(({ tag, count }) => {
      const row = sideItem({
        key: `t:${tag}`, icon: ICON.tag, iconStyle: tagStyle(tag), label: `#${tag}`, count, cls: 'stag', on: cards && V.tagPick.includes(tag),
        title: V.tagPick.includes(tag) ? 'Click to stop filtering by it' : 'Show only what has it',
        run: () => { if (!V.tagPick.includes(tag) && (V.tab !== 'notes' || V.openGroup || V.remOnly)) sideGo('notes'); toggleTag(tag); },
        menu: (e) => showCtx(e, moveLines(row)),
      });
      return row;
    });
    const any = !!V.state.settings.tagAny;
    const setAny = (v) => { if (v === any) return; V.state.settings.tagAny = v; S.settings.set({ tagAny: v }); setTagPick(V.tagPick); };
    const head = (text, extra) => h('div', { class: 'shead' }, h('span', {}, text), extra || null);
    $('#sideList').replaceChildren(...[
      h('nav', { class: 'sgroup', 'aria-label': 'Places', 'data-sec': 'places' }, ...places),
      noteRows.length ? h('nav', { class: 'sgroup snotes', 'aria-label': 'Shortcuts', 'data-sec': 'notes' }, head('Shortcuts'), ...noteRows) : null,
      groupNodes.length ? h('nav', { class: 'sgroup stree', 'aria-label': 'Groups', 'data-sec': 'groups' }, head('Groups'), ...groupNodes) : null,
      tagRows.length ? h('nav', { class: 'sgroup stags', 'aria-label': 'Tags', 'data-sec': 'tags' },
        head('Tags', cards && V.tagPick.length ? h('button', { class: 'sclear', type: 'button', title: 'Stop filtering by tags', html: ICON.x, onclick: () => setTagPick([]) }) : null),
        ...tagRows,
        cards && V.tagPick.length >= 2 ? h('div', { class: 'seg tagmode', title: 'All: has every picked tag · Any: has one of them' },
          h('button', { class: any ? '' : 'on', onclick: () => setAny(false) }, 'All'),
          h('button', { class: any ? 'on' : '', onclick: () => setAny(true) }, 'Any')) : null) : null,
    ].filter(Boolean));
    const paused = !!V.state.settings.fxPaused;
    const fx = sideItem({
      key: 'fx', icon: SIDE_ICON.fx, label: paused ? 'Effects paused' : 'Pause effects', cls: 'sfx' + (paused ? ' paused' : ''),
      title: paused ? 'Effects are paused: click to play them again' : 'Pause all effects',
      run: () => { $('#btnFxPause').click(); paintSide(); },
    });
    fx.setAttribute('aria-pressed', String(paused));
    $('#sideFoot').replaceChildren(
      sideItem({ key: 'bin', icon: ICON.trash, label: 'Bin', count: $('#cBin').textContent, on: V.tab === 'bin', title: 'Deleted notes', run: () => sideGo('bin'),
        tint: tintOf('bin'), menu: (e) => showCtx(e, [editLine('bin', e.target.closest('.sitem'))]) }),
      fx,
      sideItem({ key: 'settings', icon: SIDE_ICON.gear, label: 'Settings', on: V.tab === 'settings', title: 'Settings (click again to go back)', run: () => setTab('settings') }));
  }
  $('#sideNew').addEventListener('click', () => newNote());
  $('#sideBack').addEventListener('click', () => setTab('settings')); // Settings is a toggle: back to where you were (1.4.47: at the bottom)

  // ---- the order: each section by itself. A row (a group with its open tree) is dragged among its own siblings: it follows
  // the mouse, the others slide aside at once, and the new order is saved when let go (as the tabs: pointer events, the list
  // holds the pointer). A press that doesn't move is a click
  const sideList = $('#sideList');
  const unitsOf = (box) => [...box.children].filter((c) => c.matches('.snode, nav > .sitem'));
  const unitOf = (row) => row.closest('.snode') || row;
  const secOf = (box) => box.closest('[data-sec]').dataset.sec;
  const keyOf = (unit) => unit.dataset.node || unit.dataset.side; // a group: its node (the row and its open tree)
  // the new order of a section (box: its nav, or the sub-groups of one group)
  function saveOrder(box) {
    const sec = secOf(box);
    const keys = unitsOf(box).map(keyOf);
    const o = { ...sideOrder() };
    if (sec === 'places') {
      const was = inOrder(PLACES, (k) => k, o.places);
      if (!keys.includes('locks')) keys.splice(Math.min(was.indexOf('locks'), keys.length), 0, 'locks'); // hidden: it keeps its place
      o.places = keys;
    } else if (sec === 'notes') { // 1.4.80: the shortcuts are their own list; ones not shown now (in the Bin…) stay at the end
      const ids = keys.map((k) => k.slice(2));
      setShortcuts([...ids, ...shortcutsNow().filter((id) => !ids.includes(id))]);
      return;
    } else if (sec === 'tags') o.tags = keys.map((k) => k.slice(2));
    else { // groups: only their order among these siblings counts
      const ids = keys.map((k) => k.slice(2));
      o.groups = [...o.groups.filter((id) => !ids.includes(id)), ...ids];
    }
    saveSide({ sideOrder: o });
    paintSide();
  }
  // right-click: one step up or down among its siblings
  function moveLines(row) {
    const unit = unitOf(row);
    const box = () => unit.parentElement;
    const step = (d) => {
      const list = unitsOf(box());
      const i = list.indexOf(unit);
      const to = list[i + d];
      if (!to) return;
      box().insertBefore(unit, d < 0 ? to : to.nextSibling);
      saveOrder(box());
    };
    // (called when the menu opens: the row is in the sidebar then)
    const list = unitsOf(box());
    const i = list.indexOf(unit);
    return [
      i > 0 ? { label: 'Move up', icon: '', run: () => step(-1) } : null,
      i < list.length - 1 ? { label: 'Move down', icon: '', run: () => step(1) } : null,
    ];
  }
  const inBox = (box, e) => e.clientY - box.getBoundingClientRect().top - box.clientTop;
  function followRow(e) {
    const { unit, box } = sd;
    const y = inBox(box, e);
    const others = unitsOf(box).filter((o) => o !== unit);
    const last = others[others.length - 1];
    const next = others.find((o) => y < o.offsetTop + o.offsetHeight / 2) || (last ? last.nextSibling : null);
    if (unit.nextSibling !== next && next !== unit) slide(others, () => box.insertBefore(unit, next));
    const top = unitsOf(box)[0].offsetTop;
    const bottom = last ? Math.max(last.offsetTop + last.offsetHeight, unit.offsetTop + unit.offsetHeight) : unit.offsetTop + unit.offsetHeight;
    const want = Math.min(bottom - unit.offsetHeight, Math.max(top, y - sd.gy));
    unit.style.transform = `translateY(${want - unit.offsetTop}px)`;
  }
  function endRowDrag(save) {
    const t = sd;
    sd = null;
    if (!t || !t.on) return;
    try { sideList.releasePointerCapture(t.id); } catch { /* already let go */ }
    t.unit.classList.remove('sdrag');
    t.box.classList.remove('smoving');
    t.unit.style.transform = '';
    const moved = unitsOf(t.box).map(keyOf).join('\n') !== t.was;
    if (save && moved) saveOrder(t.box); else paintSide();
  }
  sideList.addEventListener('pointerdown', (e) => {
    sdClick = false;
    if (e.button !== 0 || sd) return;
    const row = e.target.closest('.sitem');
    if (!row || row.closest('.sfavs')) return; // (1.4.90: the favourites under Favourites keep the Favourites view's order)
    const unit = unitOf(row);
    const box = unit.parentElement;
    if (unitsOf(box).length < 2) return;
    sd = { unit, box, id: e.pointerId, x: e.clientX, y: e.clientY, on: false };
  });
  sideList.addEventListener('pointermove', (e) => {
    if (!sd || e.pointerId !== sd.id) return;
    if (!sd.on) {
      if (Math.hypot(e.clientX - sd.x, e.clientY - sd.y) < 5) return;
      sd.on = true;
      sideList.setPointerCapture(e.pointerId);
      sd.gy = inBox(sd.box, { clientY: sd.y }) - sd.unit.offsetTop;
      sd.was = unitsOf(sd.box).map(keyOf).join('\n');
      sd.unit.classList.add('sdrag');
      sd.box.classList.add('smoving');
    }
    followRow(e);
  });
  sideList.addEventListener('pointerup', (e) => {
    if (!sd || e.pointerId !== sd.id) return;
    sdClick = sd.on;
    endRowDrag(true);
    setTimeout(() => { sdClick = false; });
  });
  sideList.addEventListener('pointercancel', (e) => { if (sd && e.pointerId === sd.id) endRowDrag(false); });
  sideList.addEventListener('click', (e) => { if (sdClick) { sdClick = false; e.stopImmediatePropagation(); } }, true);
  // 1.4.73: a right-click on the sidebar's empty space: show / hide Locked (as on the tab bar's)
  side.addEventListener('contextmenu', (e) => {
    if (e.defaultPrevented || e.target.closest('button, input, a, #setNav')) return;
    e.preventDefault();
    showCtx(e, [locksLine()]);
  });

  // ---- the width: dragged at the edge, between SIDE_W.min and .max; saved when let go (null = the usual 212 px)
  const grip = $('#sideGrip');
  const sideWidthNow = () => side.getBoundingClientRect().width;
  grip.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    sizing = { id: e.pointerId, x: e.clientX, w: sideWidthNow() };
    grip.setPointerCapture(e.pointerId);
    document.body.classList.add('sidesizing');
  });
  grip.addEventListener('pointermove', (e) => {
    if (!sizing || e.pointerId !== sizing.id) return;
    const w = Math.round(Math.min(SIDE_W.max, Math.max(SIDE_W.min, sizing.w + e.clientX - sizing.x)));
    sizing.now = w;
    document.body.style.setProperty('--sidewant', `${w}px`);
  });
  const endSizing = (e) => {
    if (!sizing || e.pointerId !== sizing.id) return;
    const w = sizing.now;
    sizing = null;
    document.body.classList.remove('sidesizing');
    try { grip.releasePointerCapture(e.pointerId); } catch { /* already let go */ }
    if (w != null) saveSide({ sideWidth: w === SIDE_W.normal ? null : w });
    paintSide();
    fitTabs();
  };
  grip.addEventListener('pointerup', endSizing);
  grip.addEventListener('pointercancel', endSizing);
  grip.addEventListener('dblclick', () => { saveSide({ sideWidth: null }); paintSide(); });

  // inside a group, a new note is made right there. 1.4.6: every click makes a note; the + spins until they have shown
  // (1.4.44: the sidebar's New note too)
  let coming = 0;
  const newNote = () => {
    coming++;
    $$('#btnNew, #sideNew').forEach((b) => b.classList.add('busy'));
    S.list.newNote(V.tab === 'notes' ? V.openGroup || null : null).finally(() => { if (--coming === 0) $$('#btnNew, #sideNew').forEach((b) => b.classList.remove('busy')); });
  };
  $('#btnNew').addEventListener('click', newNote);
  // 1.4.87 (the owner's wish): an empty group, from the right-click on the list's empty space (spaceMenu), made where the
  // view is (inside the open group). Edit opens by its new card, at Title, to name it
  async function newGroup(e) {
    const id = await S.groups.add(V.tab === 'notes' ? V.openGroup || null : null);
    if (!id) { toast('Could not make a group'); return; }
    await load();
    if (!groupById(id)) return;
    openEditPop({ gid: id }, $(`#viewNotes .card[data-key="g:${CSS.escape(id)}"]`), e, 'title');
  }
  // 1.4.55 (the owner's wish): a reminder of its own: the clock by New note (in the Sidebar view: under it), and a
  // right-click on the list's empty space (New note / New reminder)
  $$('#btnNewRem, #sideNewRem').forEach((b) => b.addEventListener('click', () => openSoloSheet(null)));
  $('#viewNotes').addEventListener('contextmenu', (e) => {
    if (e.target.closest('.card, .stile, button, a, input, select, textarea, label, .searchrow, .lockbar, .sortpop, #groupHead') || !cardsTabNow()) return;
    e.preventDefault();
    spaceMenu(e);
  });
  $('#btnFront').addEventListener('click', () => S.list.bringToFront());
  // 1.4.18: the window touched last is on top: a press in the list brings it up, also when it has the focus already and a
  // note came up over it (main/ipc-notes.js win:touch)
  document.addEventListener('pointerdown', () => S.touch(), true);
  $('#q').addEventListener('input', (e) => { V.query = e.target.value; render(); });
  // the words typed (the X in the box); going to another group forgets the picked tags too (1.4.10)
  const clearText = () => { V.query = ''; $('#q').value = ''; };
  const clearSearch = () => { clearText(); V.tagPick = []; };
  $('#qClear').addEventListener('click', () => { clearText(); render(); $('#q').focus(); });
  // the Bin has its own search, working the same way
  $('#bq').addEventListener('input', (e) => { V.binQuery = e.target.value; render(); });
  const clearBinSearch = () => { V.binQuery = ''; $('#bq').value = ''; };
  $('#bqClear').addEventListener('click', () => { clearBinSearch(); render(); $('#bq').focus(); });
  $('#btnEmpty').addEventListener('click', emptyBin);

  // inside a group: up one level / drop to move up
  // (a group tab's own group is its top: no level above it there)
  const upLevel = () => (!V.openGroup || V.openGroup === V.tabRoot ? V.openGroup : groupById(V.openGroup)?.parentId || null);
  $('#btnBack').addEventListener('click', () => { V.openGroup = upLevel(); clearSearch(); render(true); });
  // the back button (left of the group's name) is where to drop a note or group to move it up a level
  dropTarget($('#btnBack'), () => !!V.openGroup && V.openGroup !== V.tabRoot && canMove(V.drag, upLevel()), (d) => moveInto(d, upLevel()), () => 'Move up');
  let nameTimer = null;
  $('#groupName').addEventListener('input', (e) => {
    const id = V.openGroup;
    const name = e.target.value;
    const g = groupById(id);
    if (g) g.name = name;
    clearTimeout(nameTimer);
    nameTimer = setTimeout(() => S.groups.rename(id, name), 300);
  });
  $('#groupName').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); });

  // card size menu
  $('#btnSize').addEventListener('click', (e) => {
    e.stopPropagation();
    const pop = $('#sizePop');
    pop.hidden = !pop.hidden;
    $('#sortPop').hidden = true; $('#btnSort').classList.remove('on');
    $('#btnSize').classList.toggle('on', !pop.hidden);
    paintSize();
  });
  function paintSize() {
    const v = sizeNow();
    $$('#sizeSeg button').forEach((b) => b.classList.toggle('on', b.dataset.v === v));
  }
  function setSize(v, animate = true) {
    if (sizeNow() === v) return;
    V.state.settings.listSize = v;
    paintSize();
    render(animate);
    S.settings.set({ listSize: v });
  }
  $$('#sizeSeg button').forEach((b) => b.addEventListener('click', () => setSize(b.dataset.v)));
  // Ctrl + mouse wheel: bigger (wheel up) or smaller (wheel down), one size per notch.
  // Touchpads send many tiny steps, so they are added up first.
  // 1.1.43: only over the title bar, the tabs, Notes and the Bin, not the whole window: a wheel listener that can stop
  // scrolling makes Chromium wait for this page before every scroll there, and Settings has no card sizes.
  // (Electron never zooms the page on Ctrl + wheel by itself, so Settings needs no listener.)
  let wheelSum = 0;
  let wheelAt = 0;
  const onSizeWheel = (e) => {
    if (!e.ctrlKey) return;
    e.preventDefault(); // no page zoom
    if (V.tab === 'settings' || !$('#modal').hidden) return;
    const now = Date.now();
    if (now - wheelAt > 400) wheelSum = 0;
    wheelSum += e.deltaY;
    if (Math.abs(wheelSum) < 60 || now - wheelAt < 140) return;
    wheelAt = now;
    const i = SIZES.indexOf(sizeNow());
    const next = SIZES[Math.max(0, Math.min(SIZES.length - 1, i + (wheelSum < 0 ? 1 : -1)))];
    wheelSum = 0;
    if (next === sizeNow()) return;
    setSize(next, false);
    toast(`Card size: ${SIZE_NAMES[next]}`);
  };
  for (const el of [$('.titlebar'), $('.tabs'), $('#viewNotes'), $('#viewBin')]) el.addEventListener('wheel', onSizeWheel, { passive: false });

  // 1.1.43: while a view scrolls it gets .scrolling (until 150 ms after the last step): what's inside then ignores the
  // mouse (list-base.css), so nothing under the mouse has to redraw its hover look on the way past.
  for (const view of $$('.view')) {
    let still = null;
    view.addEventListener('scroll', () => {
      if (!still) view.classList.add('scrolling'); else clearTimeout(still);
      still = setTimeout(() => { still = null; view.classList.remove('scrolling'); }, 150);
    }, { passive: true });
  }

  // 1.4.12: inside a group its bar (Back, name, settings) stays in sight while the cards scroll (list-base.css .gstick).
  // It sticks right under the search row: --stickTop = that row's height (it grows when the tags wrap). The bar is
  // stuck once the crumbs above it have gone under the search row: #viewNotes.gstuck, watched off the scroll itself.
  {
    const view = $('#viewNotes'); const row = view.querySelector('.searchrow'); const crumbs = $('#crumbs');
    let io = null; let top = -1;
    const watch = () => {
      const h = row.offsetHeight;
      if (h === top) return;
      top = h;
      view.style.setProperty('--stickTop', `${h}px`);
      if (io) io.disconnect();
      io = new IntersectionObserver(([e]) => {
        view.classList.toggle('gstuck', e.boundingClientRect.height > 0 && e.boundingClientRect.bottom <= e.rootBounds.top + 0.5);
      }, { root: view, rootMargin: `-${h}px 0px 0px 0px` });
      io.observe(crumbs);
    };
    new ResizeObserver(watch).observe(row);
    watch();
  }

  // sort menu
  $('#btnSort').addEventListener('click', (e) => {
    e.stopPropagation();
    const pop = $('#sortPop');
    pop.hidden = !pop.hidden;
    $('#sizePop').hidden = true; $('#btnSize').classList.remove('on');
    $('#btnSort').classList.toggle('on', !pop.hidden);
    paintSort();
  });
  // 1.5.12 (the owner's wish): the switch says if the cards are sorted. Off: they stay where they were put (a drag turns
  // it off too: list/cards.js saveSpots). 1.5.19 (the owner's wish): only the switch turns sorting on; a pick under it
  // changes how the cards get sorted, now or once it is on
  function paintSort() {
    const p = sortPrefs(); const on = sortOn();
    $('#sortOn').checked = on;
    $('#sortPop').classList.toggle('off', !on);
    $$('#sortPop .seg').forEach((seg) => seg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', p[seg.dataset.key] === b.dataset.v)));
    $('#btnSort').title = on ? 'Sort' : 'Sort (off: your own layout)';
  }
  function setSort(patch) {
    V.state.settings.listSort = { ...sortPrefs(), ...patch };
    paintSort();
    render(true);
    S.settings.set({ listSort: V.state.settings.listSort });
  }
  $$('#sortPop .seg button').forEach((b) => b.addEventListener('click', () => {
    const key = b.parentElement.dataset.key;
    if (sortPrefs()[key] !== b.dataset.v) setSort({ [key]: b.dataset.v });
  }));
  $('#sortOn').addEventListener('change', () => setSort({ on: $('#sortOn').checked }));
  document.addEventListener('mousedown', (e) => {
    if (!e.target.closest('#sortPop, #btnSort')) { $('#sortPop').hidden = true; $('#btnSort').classList.remove('on'); }
    if (!e.target.closest('#sizePop, #btnSize')) { $('#sizePop').hidden = true; $('#btnSize').classList.remove('on'); }
  });

  // settings
  $('#sStartup').addEventListener('change', (e) => S.settings.set({ startWithWindows: e.target.checked }));
  // 1.4.44: Layout, Tabs or Sidebar (settings.listView): the window changes at once, Settings stays open
  $('#sView').addEventListener('click', (e) => {
    const b = e.target.closest('.layout');
    if (!b || (V.state.settings.listView === 'sidebar') === (b.dataset.v === 'sidebar')) return;
    V.state.settings.listView = b.dataset.v;
    S.settings.set({ listView: b.dataset.v });
    render();
  });
  $('#sSpell').addEventListener('change', (e) => S.settings.set({ spellCheck: e.target.checked }));
  $('#sCyr').addEventListener('change', (e) => S.settings.set({ spellCyrillic: e.target.checked }));
  for (const [id, key] of [['#sCheckDrag', 'checkDrag'], ['#sCheckSink', 'checkSink'], ['#sCheckFixed', 'checkFixed']]) { // 1.3.19
    $(id).addEventListener('change', (e) => S.settings.set({ [key]: e.target.checked }));
  }
  $$('#sFont button').forEach((b) => b.addEventListener('click', () => S.settings.set({ defaultFont: b.dataset.font })));
  // see-through for new notes: shown while dragging, saved when let go
  $('#sOpacity').addEventListener('input', (e) => { $('#sOpVal').textContent = `${e.target.value}%`; });
  $('#sOpacity').addEventListener('change', (e) => { V.state.settings.defaultOpacity = Number(e.target.value) / 100; S.settings.set({ defaultOpacity: Number(e.target.value) / 100 }); });
  $('#sSolidHover').addEventListener('change', (e) => S.settings.set({ defaultSolidOnHover: e.target.checked }));
  $('#sNoRepeat').addEventListener('change', (e) => S.settings.set({ newColorNoRepeat: e.target.checked }));
  // 1.3.27: evening colours (times as minutes after midnight) and the panic button (its shortcut: list/settings-menus.js)
  $('#sEve').addEventListener('change', (e) => S.settings.set({ eveOn: e.target.checked }));
  for (const [id, key] of [['#sEveFrom', 'eveFrom'], ['#sEveTo', 'eveTo']]) {
    $(id).addEventListener('change', (e) => {
      const m = /^(\d{2}):(\d{2})/.exec(e.target.value);
      if (m) S.settings.set({ [key]: Number(m[1]) * 60 + Number(m[2]) });
    });
  }
  $('#sPanic').addEventListener('change', (e) => S.settings.set({ panicOn: e.target.checked }));
  $('#sClickThrough').addEventListener('change', (e) => S.settings.set({ clickThroughOn: e.target.checked })); // 1.3.34
  $('#sUpdateCheck').addEventListener('change', (e) => S.settings.set({ updateCheck: e.target.checked })); // 1.4.0
  // 1.4.1: Settings → Reminders (the volume is saved when let go), and the reminders filter next to the search
  $('#sRemSound').addEventListener('change', (e) => { V.state.settings.remindSound = e.target.value; S.settings.set({ remindSound: e.target.value }); });
  $('#sRemPlay').addEventListener('click', () => { if (window.COSMO_REMIND_UI) window.COSMO_REMIND_UI.play($('#sRemSound').value, Number($('#sRemVol').value) / 100); });
  $('#sRemVol').addEventListener('input', (e) => { $('#sRemVolVal').textContent = `${e.target.value}%`; });
  $('#sRemVol').addEventListener('change', (e) => { V.state.settings.remindVolume = Number(e.target.value) / 100; S.settings.set({ remindVolume: Number(e.target.value) / 100 }); });
  $('#sRemShow').addEventListener('change', (e) => S.settings.set({ remindShowHidden: e.target.checked }));
  $('#sRemSec').addEventListener('change', (e) => { V.state.settings.remindSeconds = e.target.checked; S.settings.set({ remindSeconds: e.target.checked }); }); // 1.4.19
  $('#sRemNext').addEventListener('change', (e) => { V.state.settings.remindAutoNext = e.target.checked; S.settings.set({ remindAutoNext: e.target.checked }); }); // 1.4.20
  $('#sRemHide').addEventListener('change', (e) => { V.state.settings.remindHide = e.target.checked; S.settings.set({ remindHide: e.target.checked }); }); // 1.4.20
  $('#btnRem').addEventListener('click', () => {
    V.remOnly = !V.remOnly;
    $('#btnRem').classList.toggle('on', V.remOnly);
    $('#btnRem').setAttribute('aria-pressed', String(V.remOnly));
    render(true);
  });
  // 1.4.0: the tray's "Update to …" (and a start Windows refused): Settings, at About's updates
  S.updates.onShow(() => {
    if (V.tab !== 'settings') setTab('settings');
    showSection('about');
    requestAnimationFrame(() => $('#updRow').scrollIntoView({ block: 'center' }));
  });
  // password or PIN: set / change in an app-styled pop-up
  $('#pwSave').addEventListener('click', async () => {
    const has = !!V.state.settings.hasPassword;
    const pinNow = V.state.settings.lockKind === 'pin';
    const inputs = has ? [{ placeholder: pinNow ? 'Current PIN' : 'Current password', pin: pinNow }, ...NEW_INPUTS] : NEW_INPUTS;
    let saved = null;
    const r = await modal({
      title: has ? `Change your ${pinNow ? 'PIN' : 'password'}` : 'Set a password or PIN',
      text: 'One for all your locked notes and groups. A PIN opens as soon as you type it.',
      tip: 'Locked notes are encrypted with it. A password, or a PIN of 8+ digits, is safest.',
      kindPick: has ? (pinNow ? 'pin' : 'password') : 'pin',
      inputs,
      icon: ICON.lock,
      okLabel: 'Save',
      check: async (v, kind) => {
        const [cur, a, b] = has ? v : ['', v[0], v[1]];
        const bad = checkNew(a, b, kind);
        if (bad) return bad;
        const res = await S.setPassword(cur, a, kind);
        if (!savedLock(res, kind)) return (res && res.error) || 'Could not save it.';
        saved = kind;
        return null;
      },
    });
    if (r) { toast(`${saved === 'pin' ? 'PIN' : 'Password'} saved ✓`); renderSettings(); showKeyIfNeeded(true); } // the first one: the recovery key
  });
  $('#btnBackupNow').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    renderBackups(await S.backups.now());
    btn.textContent = 'Backed up ✓';
    setTimeout(() => { btn.textContent = 'Back up now'; btn.disabled = false; }, 1800);
  });
  $('#btnBackupFolder').addEventListener('click', () => S.backups.openFolder());
  $('#btnRestorePick').addEventListener('click', pickBackup);
  $('#btnDataFolder').addEventListener('click', () => S.openDataFolder());
  document.addEventListener('keydown', (e) => {
    if (!$('#modal').hidden) { if (e.key === 'Escape' && V.modalDone) V.modalDone(null); return; }
    if (!$('#editSheet').hidden) { if (e.key === 'Escape') { e.preventDefault(); closeEdit(); } return; }
    if (!$('#fxSheet').hidden) { if (e.key === 'Escape') { e.preventDefault(); closeFxSheet(); } return; }
    if (!$('#remSheet').hidden) { if (e.key === 'Escape') { e.preventDefault(); closeRemindSheet(); } return; } // 1.4.1
    if (!$('#tagSheet').hidden) { if (e.key === 'Escape') { e.preventDefault(); closeTagSheet(); } return; } // 1.4.10
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') { e.preventDefault(); newNote(); }
    // 1.3.30: the note closed last opens again, like a browser's closed tabs (also the tray's "Reopen closed note")
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 't') { e.preventDefault(); S.list.reopenClosed(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      const box = $(V.tab === 'settings' ? '#sq' : V.tab === 'bin' ? '#bq' : '#q');
      box.focus();
      box.select();
    }
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
    const cardsTab = cardsTabNow();
    // Ctrl+A picks every card shown; Delete moves the picked ones to the Bin (Shift+Delete: no question)
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a' && cardsTab && !typing) {
      e.preventDefault();
      visibleKeys().forEach((k) => sel.add(k));
      paintCards();
    }
    if (e.key === 'Delete' && sel.size && cardsTab && !typing) { e.preventDefault(); bulkTrash(e.shiftKey); }
    // 1.4.9: Ctrl+X / Ctrl+C then Ctrl+V move the picked cards, or put copies of them, in another group; Ctrl+Z / Ctrl+Y
    // (Ctrl+Shift+Z) undo and redo moves and pastes
    const ctrl = (e.ctrlKey || e.metaKey) && !e.altKey;
    const key = e.key.toLowerCase();
    if (ctrl && cardsTab && !typing && !e.repeat) {
      if (key === 'x' && sel.size) { e.preventDefault(); bulkCut(); }
      else if (key === 'c' && sel.size) { e.preventDefault(); bulkCopy(); }
      else if (key === 'v' && V.cut.size) { e.preventDefault(); pasteCut(); }
      else if (key === 'z' && !e.shiftKey) { e.preventDefault(); undoMove(false); }
      else if (key === 'y' || (key === 'z' && e.shiftKey)) { e.preventDefault(); undoMove(true); }
    }
    if (e.key === 'Escape') {
      if (tabDragging()) endTabDrag(false);
      else if (sd && sd.on) endRowDrag(false); // 1.4.45: a sidebar row being moved goes back
      else if (!$('#ctx').hidden) hideCtx();
      else if (!$('#lookPop').hidden) openLook(false);
      else if (sel.size && cardsTab) clearSel();
      else if (V.cut.size && cardsTab) cancelCut();
      else if (!$('#sortPop').hidden) { $('#sortPop').hidden = true; $('#btnSort').classList.remove('on'); }
      else if (!$('#sizePop').hidden) { $('#sizePop').hidden = true; $('#btnSize').classList.remove('on'); }
      else if (V.tab === 'bin' && V.binQuery) { clearBinSearch(); render(); }
      else if (cardsTab && V.query) { clearText(); render(); }
      else if (cardsTab && V.tagPick.length) { V.tagPick = []; render(); } // 1.4.10
      else if (V.tab === 'settings' && $('#sq').value) clearSettingsSearch();
      else if (V.tab === 'settings' && (!typing || document.activeElement === $('#sq'))) setTab('settings'); // 1.4.47: Esc = back to your notes
      else if (editFor) closeEditPop();
      else if (V.tabsEditing) { V.tabsEditing = false; paintTabs(); }
      else if (V.tab === 'notes' && V.openGroup && V.openGroup !== V.tabRoot && document.activeElement !== $('#groupName')) { V.openGroup = upLevel(); render(true); }
    }
  });
  window.addEventListener('focus', load);
  // ---- Picking words: words to read can be selected (list-base.css). A press that drags across words in something you
  // can click (a report in a list, a setting's line) picks the words and is not a click: it doesn't open or switch it.
  let pressAt = null;
  document.addEventListener('pointerdown', (e) => { pressAt = e.button === 0 ? { x: e.clientX, y: e.clientY } : null; }, true);
  document.addEventListener('click', (e) => {
    const p = pressAt;
    pressAt = null;
    if (!p || !e.detail || Math.abs(e.clientX - p.x) + Math.abs(e.clientY - p.y) < 4) return; // a keypress, or a plain click
    const s = getSelection();
    if (!s || s.isCollapsed || !String(s).trim()) return;
    const at = e.target.closest('label, [role="button"], a, li') || e.target;
    if (!at.contains(s.focusNode)) return;
    e.preventDefault();
    e.stopPropagation();
  }, true);
  // clicking empty space between the cards forgets the picked cards
  $('#viewNotes').addEventListener('mousedown', (e) => {
    if (sel.size && e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.target.closest('.card, .searchrow, .sortpop, #groupHead')) clearSel();
  });

  const firstLoad = (async () => { V.state = await S.list.get(); V.lastSig = JSON.stringify(V.state); render(true); showKeyIfNeeded(); })(); // 1.1.30: a recovery key waiting to be seen
  // 1.4.67: the tray's / taskbar's New reminder (main/list-window.js newReminder): once the settings are in
  S.list.onNewReminder(() => { firstLoad.then(() => openSoloSheet(null)); });
  Object.assign(K, { paintSort, newNote, newGroup, clearSearch, paintTabs, pinTab, unpinTab, openGroupEdit, closeEditPop, paintEditPop, paintSide, setShortcut });
})();
