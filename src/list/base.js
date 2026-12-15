'use strict';
// CosmoNotes "All notes" window, part 1 of 8: colours, themes, sizes, icons, the DOM helper, the colour row, data (load)
// (src/list.js until 1.1.28; the parts load in order from list.html. How they share names: ai-context/splitting-code.md)
(() => {
  // K: the names the parts share. V: variables more than one part changes (V.tab etc.). K.later('f'): a function a later part
  // defines, looked up when it is called.
  const K = window.COSMO_LIST_KIT = { V: {}, later: (n) => (...a) => K[n](...a) };
  const { V } = K;
  // defined in a later part:
  const render = K.later('render'), editRefresh = K.later('editRefresh'), showKeyIfNeeded = K.later('showKeyIfNeeded');
  const S = window.sticky;
  // 1.5.0: the system (preload.js `os`): 'win32', 'darwin' (a Mac) or 'linux'. html[data-os] lets the CSS hide what only
  // Windows has (.winonly) and give a Mac's title strip the room its own title bar leaves (list-base.css)
  const OS = typeof S.os === 'string' ? S.os : 'win32';
  document.documentElement.dataset.os = OS;
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];

  // paper colours (1.1.15: with the colours of this window's themes), in the order they're shown:
  // each colour next to its light version, the dark ones last (same as store.js)
  const COLORS = ['yellow', 'cream', 'orange', 'pink', 'rose', 'purple', 'lavender', 'blue', 'mist', 'mint', 'sage', 'green',
    'charcoal', 'night', 'plum', 'midnight', 'forest'];
  const DARK_COLORS = ['charcoal', 'night', 'midnight', 'forest', 'plum'];
  const COLOR_NAMES = {
    yellow: 'Lemon', pink: 'Bubblegum', green: 'Lime', blue: 'Sky', purple: 'Lilac', orange: 'Peach', mint: 'Mint', charcoal: 'Charcoal',
    cream: 'Cream', rose: 'Rose', sage: 'Sage', mist: 'Mist', lavender: 'Lavender', night: 'Night', midnight: 'Midnight', forest: 'Forest', plum: 'Plum',
  };
  // the dark theme colours are all nearly black: a small dot of each theme's own colour tells them apart
  const darkDot = (dot, paper) => `radial-gradient(circle, ${dot} 0 22%, ${paper} 25%)`;
  const SWATCH = {
    yellow: '#FFE968', pink: '#FFB5D0', green: '#B9E79C', blue: '#A9D8FF', purple: '#D0BDFF', orange: '#FFC38C', mint: '#A4E5D1', charcoal: '#3A3940',
    cream: '#E8DCC0', rose: '#F2CAD6', sage: '#C4E2D1', mist: '#C5DAF0', lavender: '#D5CAF2',
    night: darkDot('#8E7BEF', '#2F2D35'), midnight: darkDot('#6E8BFF', '#252B3D'), forest: darkDot('#5BBF8A', '#232E28'), plum: darkDot('#C77DDB', '#2D2432'),
  };
  // group colours (for folders, envelopes, notebooks and the clip of a stack)
  const GCOLORS = { kraft: '#D9B77E', sun: '#FFD54F', rose: '#F4A6C0', coral: '#FF9F87', lilac: '#BFA9F2', sky: '#92C6F2', mint: '#93D8BF', graphite: '#6E6A78' };
  const GNAMES = { kraft: 'Kraft', sun: 'Sunshine', rose: 'Rose', coral: 'Coral', lilac: 'Lilac', sky: 'Sky', mint: 'Mint', graphite: 'Graphite' };
  // colours of this window (Settings → General). The colours themselves live in list.css (body[data-theme]).
  const THEMES = [
    { id: 'cream', name: 'Cream', bg: '#FBF6EC', dot: '#FFE45C' },
    { id: 'rose', name: 'Rose', bg: '#FFF0F3', dot: '#F4A6C0' },
    { id: 'mint', name: 'Mint', bg: '#EDF8F2', dot: '#93D8BF' },
    { id: 'sky', name: 'Sky', bg: '#EDF5FD', dot: '#92C6F2' },
    { id: 'lilac', name: 'Lilac', bg: '#F4F0FD', dot: '#BFA9F2' },
    { id: 'night', name: 'Night', bg: '#25232A', dot: '#8E7BEF', dark: true },
    { id: 'midnight', name: 'Midnight', bg: '#1D2232', dot: '#6E8BFF', dark: true },
    { id: 'forest', name: 'Forest', bg: '#1C2520', dot: '#5BBF8A', dark: true },
    { id: 'plum', name: 'Plum', bg: '#251D29', dot: '#C77DDB', dark: true },
  ];
  // card sizes in the notes list (and the Bin), smallest first. Ctrl + mouse wheel steps through them.
  const SIZES = ['s', 'm', 'l', 'xl', 'xxl'];
  const SIZE_NAMES = { s: 'Small', m: 'Medium', l: 'Large', xl: 'Extra large', xxl: 'Biggest' };
  const sizeNow = () => (SIZES.includes(V.state.settings.listSize) ? V.state.settings.listSize : 'm');
  const themeNow = () => (THEMES.some((t) => t.id === V.state.settings.listTheme) ? V.state.settings.listTheme : 'cream');
  const ICON = {
    edit: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="m13.5 6.5 4 4"/></svg>',
    open: '<svg viewBox="0 0 24 24"><path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>',
    hide: '<svg viewBox="0 0 24 24"><path d="M9.9 4.24A9 9 0 0 1 12 4c7 0 10 8 10 8a13 13 0 0 1-1.67 2.68M6.6 6.6A13.5 13.5 0 0 0 2 12s3 8 10 8a9.7 9.7 0 0 0 5.4-1.6M14.1 14.1a3 3 0 1 1-4.2-4.2M2 2l20 20"/></svg>',
    trash: '<svg viewBox="0 0 24 24"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>',
    out: '<svg viewBox="0 0 24 24"><path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"/><path d="M10 16l-4-4 4-4M6 12h10"/></svg>',
    lock: '<svg viewBox="0 0 24 24"><rect x="4" y="11" width="16" height="10" rx="2.5"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
    unlock: '<svg viewBox="0 0 24 24"><rect x="4" y="11" width="16" height="10" rx="2.5"/><path d="M8 11V7a4 4 0 0 1 7.6-1.8"/></svg>',
    cal: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18"/></svg>',
    folder: '<svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
    palette: '<svg viewBox="0 0 24 24"><path d="M12 22a10 10 0 1 1 10-10c0 2.8-2.2 3.5-4 3.5h-1.8a1.7 1.7 0 0 0-1.2 2.9c.7.8.3 2.6-1.4 3.4-.5.2-1 .2-1.6.2z"/><circle cx="7.5" cy="10.5" r="1.3"/><circle cx="11" cy="6.5" r="1.3"/><circle cx="16" cy="8" r="1.3"/></svg>',
    ungroup: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="13" width="8" height="8" rx="1.5"/><path d="M14 7h3a2 2 0 0 1 2 2v1M10 17H7a2 2 0 0 1-2-2v-1"/></svg>',
    // 1.4.9: Cut / Paste and Undo / Redo of moves
    cut: '<svg viewBox="0 0 24 24"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M8.1 8.1 20 20M8.1 15.9 20 4"/></svg>',
    paste: '<svg viewBox="0 0 24 24"><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M9 11h6M9 15h4"/></svg>',
    undo: '<svg viewBox="0 0 24 24"><path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/></svg>',
    redo: '<svg viewBox="0 0 24 24"><path d="m15 14 5-5-5-5"/><path d="M20 9H9a5 5 0 0 0 0 10h3"/></svg>',
    copy: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="13" height="13" rx="2.5"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></svg>',
    restore: '<svg viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>',
    info: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/></svg>',
    gift: '<svg viewBox="0 0 24 24"><rect x="3" y="8" width="18" height="5" rx="1.5"/><path d="M5 13v7h14v-7M12 8v12M12 8c-1.5-3.5-6-4-6-1.5S10 8 12 8c2 0 6 1 6-1.5S13.5 4.5 12 8"/></svg>', // 1.4.49: What's new
    // 1.1.14: the padlock that animates ("snap shut"): its shackle's long side reaches down inside the body (hidden by
    // the clip path #lockClip in list.html: nothing of the shackle below the middle of the body's top line, 1.1.15),
    // so it never comes loose when the shackle opens, and never shows inside the body
    lockA: '<svg viewBox="0 0 24 24"><g clip-path="url(#lockClip)"><path class="shackle" d="M8 16.5V7a4 4 0 0 1 8 0v4"/></g><rect x="4" y="11" width="16" height="10" rx="2.5"/></svg>',
    star: '<svg viewBox="0 0 24 24"><path d="M12 3.2l2.6 5.5 6 .7-4.4 4.1 1.2 5.9L12 16.5l-5.4 2.9 1.2-5.9L3.4 9.4l6-.7z"/></svg>',
    check: '<svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
    // 1.3.34: click-through (the note's top-bar button has the same arrow)
    clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M5 3 2 6M19 3l3 3"/></svg>', // 1.4.1: reminders
    pin: '<svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v1H3z"/><path d="M3 10h18v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>', // a group pinned as a tab
    eye: '<svg viewBox="0 0 24 24"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    eyeOff: '<svg viewBox="0 0 24 24"><path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>',
    tag: '<svg viewBox="0 0 24 24"><path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z"/><circle cx="7.5" cy="7.5" r="1.5"/></svg>', // 1.4.10: tags
    through: '<svg viewBox="0 0 24 24"><path d="M4.04 4.69a.5.5 0 0 1 .65-.65l16 6.5a.5.5 0 0 1-.06.95l-6.13 1.58a2 2 0 0 0-1.43 1.43l-1.58 6.13a.5.5 0 0 1-.95.06z"/></svg>',
    x: '<svg viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12"/></svg>',
    side: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M9 4v16M5.5 8.5h1M5.5 12h1"/></svg>', // 1.4.80: Add to sidebar
    quick: '<svg viewBox="0 0 24 24"><path d="M13 3 5 13.5h6L10 21l8-10.5h-6z"/></svg>', // 1.5.4: Quick open (src/note/menus-voice-ink.js has the same)
    addTo: '<svg viewBox="0 0 24 24"><path d="M6 3h12v18l-6-4-6 4z"/><path d="M12 7v6M9 10h6"/></svg>', // 1.5.4: Add to ▸ (the same as a note's)
    sort: '<svg viewBox="0 0 24 24"><path d="M3 6h13M3 12h9M3 18h5"/><path d="M18 8v12M15 17l3 3 3-3"/></svg>', // 1.5.16: the sort button's (the question before a drop replaces your order)
    warn: '<svg viewBox="0 0 24 24"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>',
  };

  V.state = { notes: [], groups: [], solos: [], settings: {} }; // (1.4.55: solos = reminders of their own)
  V.lastSig = '';
  V.tab = 'notes';
  const cardsTabNow = () => V.tab === 'notes' || V.tab === 'favs' || V.tab === 'locks'; // tabs that show cards
  V.lastTab = 'notes'; // the tab (tabKey) clicking Settings again goes back to
  // a group pinned as a tab is its own place: V.tab stays 'notes', V.tabRoot is that group (the top of its view: Back and
  // Esc stop there). null = the Notes tab. render() lets go of it once the view is outside that group (list/cards.js)
  V.tabRoot = null;
  V.tabsEditing = false; // the tab bar's edit mode (the pencil): move tabs, unpin groups, + Group, show / hide Locked
  // group levels visited, for the mouse's back / forward buttons (null = all notes)
  let navBack = [];
  V.navFwd = [];
  V.shownGroup = null;
  V.navigating = false;
  V.query = '';
  V.binQuery = '';
  V.openGroup = null; // id of the group being looked at (null = top level)
  V.drag = null; // { id, kind: 'note' | 'group', at } while dragging
  V.renderLater = false;
  // 1.1.13: cards picked with Ctrl+click (keys "n:<id>" / "g:<id>"), the last one clicked (for Shift+click),
  // and how locked each card looked last time (for the lock / unlock animation)
  const sel = new Set();
  V.selAnchor = null;
  V.cut = new Set(); // 1.4.9: cards cut (Ctrl+X) or copied (Ctrl+C) in picking.js: they go where Ctrl+V is pressed
  V.cutMode = 'cut'; // 'cut' = Paste moves them (once) | 'copy' = Paste puts copies there (again and again)
  V.lockSeen = new Map();

  // ---------- tiny DOM helper
  function h(tag, attrs = {}, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'html') el.innerHTML = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'style') el.style.cssText = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid);
    return el;
  }

  // Date formats, made once: the same output as toLocale…String(), but a new formatter for every card
  // was most of the time a notes-list redraw took.
  const FMT = {
    time: new Intl.DateTimeFormat([], { hour: '2-digit', minute: '2-digit' }),
    weekday: new Intl.DateTimeFormat([], { weekday: 'long' }),
    dayMonth: new Intl.DateTimeFormat([], { day: 'numeric', month: 'short' }),
    dayMonthYear: new Intl.DateTimeFormat([], { day: 'numeric', month: 'short', year: 'numeric' }),
    full: new Intl.DateTimeFormat([], { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
  };
  function when(ts) {
    const d = new Date(ts);
    const now = new Date();
    const time = FMT.time.format(d);
    const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const diff = Math.round((day(now) - day(d)) / 864e5);
    if (diff === 0) return `Today ${time}`;
    if (diff === 1) return `Yesterday ${time}`;
    if (diff < 7) return FMT.weekday.format(d);
    return (d.getFullYear() === now.getFullYear() ? FMT.dayMonth : FMT.dayMonthYear).format(d);
  }
  const full = (ts) => FMT.full.format(new Date(ts));
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

  function tilt(id) {
    let x = 0;
    for (const c of id) x = (x * 31 + c.charCodeAt(0)) >>> 0;
    return ((x % 7) - 3) * 0.45;
  }

  // ================================================================ colour row
  // A row of colour circles that scrolls sideways (1.1.15): drag it, use the mouse wheel, or the arrows that
  // show up on a side when there are more colours that way. A drag never counts as picking a colour.
  // (The same function is in note.js.)
  function swatchStrip(view) {
    const wrap = view.parentElement;
    const arrow = (side) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `swarr ${side}`;
      b.title = 'More colours';
      b.setAttribute('aria-label', side === 'l' ? 'More colours to the left' : 'More colours to the right');
      b.innerHTML = `<svg viewBox="0 0 24 24"><path d="${side === 'l' ? 'm14.5 6-6 6 6 6' : 'm9.5 6 6 6-6 6'}"/></svg>`;
      b.addEventListener('mousedown', (e) => e.preventDefault()); // keeps the focus where it was
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        view.scrollBy({ left: (side === 'l' ? -1 : 1) * Math.max(60, Math.round(view.clientWidth * 0.75)), behavior: 'smooth' });
      });
      wrap.append(b);
      return b;
    };
    const left = arrow('l');
    const right = arrow('r');
    const paint = () => {
      const max = view.scrollWidth - view.clientWidth;
      left.hidden = view.scrollLeft <= 1;
      right.hidden = max <= 1 || view.scrollLeft >= max - 1;
    };
    view.addEventListener('scroll', paint, { passive: true });
    new ResizeObserver(paint).observe(view);
    view.addEventListener('wheel', (e) => {
      if (view.scrollWidth <= view.clientWidth + 1) return;
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (!d) return;
      e.preventDefault();
      view.scrollLeft += d;
    }, { passive: false });
    let drag = null;
    view.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      drag = { x: e.clientX, left: view.scrollLeft, moved: false, id: e.pointerId };
    });
    view.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x;
      if (!drag.moved && Math.abs(dx) < 4) return;
      if (!drag.moved) {
        drag.moved = true;
        view.classList.add('dragging');
        try { view.setPointerCapture(e.pointerId); } catch { /* fine */ }
      }
      view.scrollLeft = drag.left - dx;
    });
    const end = () => {
      if (!drag) return;
      const moved = drag.moved;
      drag = null;
      view.classList.remove('dragging');
      if (moved) { view.dataset.dragged = '1'; setTimeout(() => { delete view.dataset.dragged; }, 0); }
    };
    view.addEventListener('pointerup', end);
    view.addEventListener('pointercancel', end);
    view.addEventListener('click', (e) => { if (view.dataset.dragged) { e.stopPropagation(); e.preventDefault(); } }, true);
    paint();
    return {
      paint,
      // scroll so a colour (the chosen one) is in view
      reveal(el) {
        if (!el) { paint(); return; }
        const l = el.offsetLeft;
        const r = l + el.offsetWidth;
        if (l < view.scrollLeft + 6 || r > view.scrollLeft + view.clientWidth - 6) view.scrollLeft = Math.max(0, l - (view.clientWidth - el.offsetWidth) / 2);
        paint();
      },
    };
  }

  // ---------- data
  // Redraw only when something really changed, and only animate the cards when
  // the view itself changes (tab, group, search, sort). Fixes the "double refresh".
  async function load() {
    const next = await S.list.get();
    const sig = JSON.stringify(next);
    if (sig === V.lastSig) return;
    V.lastSig = sig;
    V.state = next;
    editRefresh();
    if (V.drag) { V.renderLater = true; return; }
    render();
    showKeyIfNeeded(); // 1.1.30: encryption was just set up (maybe from a note window): show the recovery key once
  }
  S.list.onChanged(load);

  // 1.4.1: a note one of its reminders hides is left out (counts, groups, search, tabs) unless Settings → Reminders shows
  // them, or the reminders filter is on (main/reminders.js; remHidden comes from main)
  V.remOnly = false;
  const remShown = (n) => !n.remHidden || V.remOnly || !!V.state.settings.remindShowHidden;
  const live = () => V.state.notes.filter((n) => !n.deletedAt && remShown(n));
  // 1.2.3 (speed): a note by its id without searching the whole list for every card. The index is made again whenever
  // V.state.notes is a new list (each load); nothing adds to or removes from that list in place.
  let idxOf = null; let idx = new Map();
  function noteById(id) {
    if (idxOf !== V.state.notes) { idxOf = V.state.notes; idx = new Map(V.state.notes.map((n) => [n.id, n])); }
    return idx.get(id);
  }
  const groupById = (id) => V.state.groups.find((g) => g.id === id);
  const childGroups = (pid) => V.state.groups.filter((g) => (g.parentId || null) === (pid || null));
  function chainOf(id) {
    const out = [];
    const seen = new Set();
    for (let g = groupById(id); g && !seen.has(g.id); g = groupById(g.parentId)) { seen.add(g.id); out.push(g); }
    return out; // innermost first
  }
  function subtreeIds(id) {
    const ids = new Set([id]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const g of V.state.groups) if (g.parentId && ids.has(g.parentId) && !ids.has(g.id)) { ids.add(g.id); grew = true; }
    }
    return ids;
  }
  const notesInTree = (id) => { const ids = subtreeIds(id); return live().filter((n) => n.groupId && ids.has(n.groupId)); };
  // 1.4.87 (the owner's wish): a group shows, empty or not (main sends none in the Bin), except one whose notes are all
  // hidden by their reminders: it hides with them
  const groupHere = (id) => {
    if (notesInTree(id).length) return true;
    const ids = subtreeIds(id);
    return !V.state.notes.some((n) => !n.deletedAt && n.groupId && ids.has(n.groupId));
  };
  const isInside = (id, ancestorId) => chainOf(id).some((g) => g.id === ancestorId);
  // 1.1.13: locked = its own lock or a locked group around it. Locked notes and groups can't be deleted.
  const noteIsLocked = (n) => !!(n.ownLock || n.locked || chainOf(n.groupId).some((g) => g.locked));
  function groupIsLocked(g) {
    if (chainOf(g.id).some((x) => x.locked)) return true;
    const ids = subtreeIds(g.id);
    return V.state.groups.some((x) => ids.has(x.id) && x.locked) || notesInTree(g.id).some((n) => n.ownLock);
  }
  const LOCKED_NO_DELETE = 'Locked notes and groups can’t be deleted. Remove the lock first.';
  // 1.3.28 (the owner's wish): a "shut" card is a locked note or group its lock hides right now (main sends it as
  // `locked`; a group isn't `open`). It can only be picked, unlocked or have its lock removed. Everything else (favourite,
  // Edit design, copy, close, move, group…) waits until it is unlocked; main refuses those too.
  const isShut = (kind, t) => !!t && (kind === 'group' ? !t.open : !!t.locked);
  // shown in the list, i.e. not inside a locked group that hasn't been opened with the password
  const noteShown = (n) => !n.groupId || !groupById(n.groupId) || groupById(n.groupId).open;
  const groupShown = (g) => !g.parentId || !groupById(g.parentId) || groupById(g.parentId).open;
  // Locked (1.1.15): every note with its own lock and every locked group. Ones inside a locked group that
  // isn't open stay hidden (a line under the cards says how many) until "Unlock all".
  function lockedOnes() {
    const notes = live().filter((n) => n.ownLock);
    const groups = V.state.groups.filter((g) => g.locked && groupHere(g.id));
    const sn = notes.filter(noteShown);
    const sg = groups.filter(groupShown);
    return { notes: sn, groups: sg, hidden: notes.length + groups.length - sn.length - sg.length };
  }
  function favourites() {
    const notes = live().filter((n) => n.favorite);
    const groups = V.state.groups.filter((g) => g.favorite && groupHere(g.id));
    const sn = notes.filter(noteShown);
    const sg = groups.filter(groupShown);
    return { notes: sn, groups: sg, hidden: notes.length + groups.length - sn.length - sg.length };
  }

  // ---------- 1.4.10: tags (src/tags.js). A note counts as tagged with its own tags and its groups' (a group's count for
  // everything inside it, its groups too). The filter: the tags picked under the search box (V.tagPick: all of them, or any
  // with settings.tagAny) and #tags typed in the search (each the start of a tag), with the words typed
  const T = window.COSMO_TAGS;
  V.tagPick = [];
  const groupTags = (id) => chainOf(id).flatMap((g) => g.tags || []);
  const tagsOfNote = (n) => [...new Set([...(n.tags || []), ...groupTags(n.groupId)])];
  const tagsOfGroup = (g) => [...new Set(groupTags(g.id))];
  function finding() {
    const p = T ? T.parse(V.query) : { tags: [], text: V.query.trim().toLowerCase() };
    return { text: p.text, typed: p.tags, picked: V.tagPick, any: !!V.state.settings.tagAny, on: !!(p.tags.length || V.tagPick.length) };
  }
  const tagsFit = (have, f) => !T || T.match(have, f.picked, f.typed, f.any);
  const noteFits = (n, f) => (!f.text || `${n.title || ''}\n${n.text || ''}\n${n.pics || ''}`.toLowerCase().includes(f.text)) && tagsFit(tagsOfNote(n), f);
  const groupFits = (g, f) => (!f.text || (g.name || '').toLowerCase().includes(f.text)) && tagsFit(tagsOfGroup(g), f);
  // every tag on a note or group in the list (not in the Bin), and on how many
  function knownTags() {
    const count = new Map();
    const add = (t) => count.set(t, (count.get(t) || 0) + 1);
    for (const n of live()) for (const t of n.tags || []) add(t);
    for (const g of V.state.groups) if ((g.tags || []).length && groupHere(g.id)) for (const t of g.tags) add(t);
    return [...count.keys()].sort((a, b) => a.localeCompare(b)).map((tag) => ({ tag, count: count.get(tag) }));
  }

  // 1.5.12: { on, by, dir, groups } (store.js cleanListSort). on: false = the cards stay where they were put (arrange)
  function sortPrefs() {
    return { on: true, by: 'updated', dir: 'desc', groups: 'first', ...(V.state.settings.listSort || {}) };
  }
  const sortOn = () => sortPrefs().on !== false;
  function keyOf(item, by) {
    if (item.kind === 'group') {
      return by === 'created' ? item.group.createdAt : Math.max(item.group.createdAt, ...item.notes.map((n) => n.updatedAt));
    }
    return by === 'created' ? item.note.createdAt : item.note.updatedAt;
  }
  // ---------- the tabs between Notes (always first) and Settings (always last), in order: { id: 'favs' | 'locks' | 'bin' }
  // or { group } (store.js cleanListTabs). A pinned group that is gone (an Undo can bring it back) is left out here.
  const BUILT_TABS = ['favs', 'locks', 'bin'];
  function tabsNow() {
    const list = Array.isArray(V.state.settings.listTabs) ? V.state.settings.listTabs : [];
    const out = list.filter((t) => t && (BUILT_TABS.includes(t.id) || (t.group && groupById(t.group))));
    for (const id of BUILT_TABS) if (!out.some((t) => t.id === id)) out.push({ id });
    return out;
  }
  const pinnedTab = (gid) => tabsNow().some((t) => t.group === gid);
  // the shortcuts (settings.sideNotes, 1.4.80; list/events.js "the shortcuts"): notes added to the sidebar, which are also
  // the note tabs of the Tabs layout (1.4.86, the owner's wish). One list, in its order, for both layouts
  const shortcutsNow = () => (Array.isArray(V.state.settings.sideNotes) ? V.state.settings.sideNotes : []);
  const isShortcut = (id) => shortcutsNow().includes(id);
  // the tab being looked at: 'notes' | 'favs' | 'locks' | 'bin' | 'settings' | 'g:<group id>'
  const tabKey = () => (V.tab === 'notes' && V.tabRoot ? `g:${V.tabRoot}` : V.tab);

  // With sorting off (1.5.12) the cards still come here first: Favourites, Locked and a search are always sorted, and
  // cards with no spot yet go first in this order (arrange)
  function sortItems(items) {
    const p = sortPrefs();
    const sign = p.dir === 'asc' ? 1 : -1;
    const by = p.by === 'created' ? 'created' : 'updated';
    items.sort((a, b) => sign * (keyOf(a, by) - keyOf(b, by)));
    if (p.groups !== 'mixed') {
      const groups = items.filter((i) => i.kind === 'group');
      const notes = items.filter((i) => i.kind === 'note');
      return p.groups === 'first' ? [...groups, ...notes] : [...notes, ...groups];
    }
    return items;
  }

  // ---------- sorting off (1.4.82 Free and My order, one way since 1.5.12, the owner's wish). The cards of a place (the top
  // level: 'top', or a group: its id) stay where they were put: settings.listSpots[place]['n:<id>' | 'g:<id>'] =
  // [column, row], gaps and all (like icons on a desktop). A card dropped between two others pushes the cards after it one
  // spot on, as far as the first gap (pushInto); a card with no spot yet (a new note) goes first the same way. Only the
  // top level and the inside of a group; Favourites, Locked and a search stay sorted (sortItems).
  const placeOf = (gid) => gid || 'top';
  const cardKey = (it) => (it.kind === 'group' ? `g:${it.group.id}` : `n:${it.note.id}`);
  function spotsAt(place) {
    const all = V.state.settings.listSpots;
    const o = all && typeof all === 'object' ? all[place] : null;
    return o && typeof o === 'object' ? o : {};
  }
  const spotOk = (v) => Array.isArray(v) && Number.isInteger(v[0]) && Number.isInteger(v[1]) && v[0] >= 0 && v[1] >= 0;
  const cellAt = (i, cols) => [i % cols, Math.floor(i / cols)];
  // `keys` go in, in order, from reading-order spot `start` (column + row * cols): each takes the next spot, and a card
  // already there moves on to the one after, until a free spot takes the last one. → a new Map key → [col, row]
  function pushInto(cells, keys, start, cols) {
    const out = new Map(cells);
    const who = new Map([...out].map(([k, c]) => [`${c[0]},${c[1]}`, k]));
    const carry = [...keys];
    for (let i = Math.max(0, start); carry.length; i++) {
      const c = cellAt(i, cols); const at = `${c[0]},${c[1]}`;
      const there = who.get(at);
      const k = carry.shift();
      out.set(k, c); who.set(at, k);
      if (there && there !== k) carry.push(there);
    }
    return out;
  }
  // 1.5.12: one card moved from reading-order spot `from` to go in at `start` (`rest` = the cells without it). Moved
  // forward over cards with no gap between, those cards slide back one spot into the place it left, as in a list;
  // otherwise it pushes the cards from `start` on, as far as the first gap (pushInto; a card moved back fills its own
  // place that way). Pushing forward from past its own place left that place empty and moved every card after it
  // (1.5.12's first try: a drop made the whole list glide)
  function moveOne(rest, key, from, start, cols) {
    if (from < start) {
      const who = new Map([...rest].map(([k, c]) => [c[1] * cols + c[0], k]));
      let full = true;
      for (let i = from + 1; i < start; i++) if (!who.has(i)) { full = false; break; }
      if (full) {
        const out = new Map(rest);
        for (let i = from + 1; i < start; i++) out.set(who.get(i), cellAt(i - 1, cols));
        out.set(key, cellAt(start - 1, cols));
        return out;
      }
    }
    return pushInto(rest, [key], start, cols);
  }
  // Where the cards of `place` go with `cols` columns. `items` come in sortItems' order. A card with no spot goes first
  // (`take(it)` may give it one instead: a new group takes the spot of the note it was made on); one whose spot another
  // card already took gets the first free spot. → { items (in reading order), cells: Map key → [col, row], spots: { key:
  // [col, row] } = what to save for every card shown (a spot right of the window's columns is kept, only shown elsewhere
  // meanwhile, so a wider window puts the card back), changed: the spots to save differ from the saved ones }
  function arrange(items, place, cols, take = null) {
    cols = Math.max(1, cols | 0);
    const saved = spotsAt(place);
    const at = (c) => `${c[0]},${c[1]}`;
    let cells = new Map(); const taken = new Set(); const spots = {};
    const fresh = []; const later = [];
    for (const it of items) {
      const k = cardKey(it); const s = saved[k];
      if (!spotOk(s)) fresh.push(it);
      else if (s[0] < cols && !taken.has(at(s))) { cells.set(k, [s[0], s[1]]); taken.add(at(s)); } else later.push(it);
    }
    const wide = new Set(); // spots right of the columns shown: each kept, unless another card's spot is the same
    for (const it of later) {
      const k = cardKey(it); const s = saved[k];
      if (s[0] >= cols && !wide.has(at(s))) { wide.add(at(s)); spots[k] = [s[0], s[1]]; }
    }
    const first = [];
    for (const it of fresh) {
      const c = take && take(it);
      if (spotOk(c) && c[0] < cols && !taken.has(at(c))) { cells.set(cardKey(it), [c[0], c[1]]); taken.add(at(c)); } else first.push(cardKey(it));
    }
    if (first.length) cells = pushInto(cells, first, 0, cols);
    const used = new Set([...cells.values()].map(at));
    let i = 0; // the others take the first free spots, left to right, top to bottom
    for (const it of later) {
      while (used.has(at(cellAt(i, cols)))) i++;
      const c = cellAt(i, cols);
      used.add(at(c)); cells.set(cardKey(it), c);
    }
    for (const [k, c] of cells) if (!spots[k]) spots[k] = c;
    const changed = Object.keys(spots).some((k) => !saved[k] || saved[k][0] !== spots[k][0] || saved[k][1] !== spots[k][1]);
    const ordered = [...items].sort((a, b) => { const x = cells.get(cardKey(a)); const y = cells.get(cardKey(b)); return x[1] - y[1] || x[0] - y[0]; });
    return { items: ordered, cells, spots, changed };
  }

  Object.assign(K, { S, OS, $, $$, COLORS, DARK_COLORS, COLOR_NAMES, SWATCH, GCOLORS, GNAMES, THEMES, SIZES, SIZE_NAMES,
    sizeNow, themeNow, ICON, cardsTabNow, navBack, sel, h, when, full, plural, tilt, swatchStrip, load, live, noteById,
    groupById, childGroups, chainOf, subtreeIds, notesInTree, groupHere, isInside, noteIsLocked, groupIsLocked, LOCKED_NO_DELETE,
    isShut, noteShown, groupShown, lockedOnes, favourites, tagsOfNote, tagsOfGroup, finding, noteFits, groupFits, knownTags,
    sortPrefs, sortOn, sortItems, tabsNow, pinnedTab, shortcutsNow, isShortcut, tabKey, placeOf, cardKey, spotsAt, pushInto, moveOne, arrange });
})();
