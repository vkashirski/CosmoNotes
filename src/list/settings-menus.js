'use strict';
// CosmoNotes "All notes" window, part 4 of 8: Settings (new-note colours, About, backups), app-styled pop-ups, the right-click menu
// (src/list.js until 1.1.28; the parts load in order from list.html. How they share names: ai-context/splitting-code.md)
(() => {
  const K = window.COSMO_LIST_KIT;
  const { V, S, OS, $, $$, COLORS, DARK_COLORS, COLOR_NAMES, SWATCH, THEMES, themeNow, ICON, sel, h, plural, noteIsLocked,
    groupIsLocked, isShut, render, setFav, paintCards, unlockedNow, bulkCut, bulkCopy, pasteCut, pinnedTab, isShortcut } = K;
  // defined in a later part:
  const fxSummary = K.later('fxSummary'), openEdit = K.later('openEdit'), trashNote = K.later('trashNote'),
    dissolveGroup = K.later('dissolveGroup'), trashGroup = K.later('trashGroup'), lockNote = K.later('lockNote'),
    unlockNote = K.later('unlockNote'), lockGroup = K.later('lockGroup'), unlockGroup = K.later('unlockGroup'),
    unlockNoteNow = K.later('unlockNoteNow'), relockNote = K.later('relockNote'), unlockGroupNow = K.later('unlockGroupNow'),
    relockGroup = K.later('relockGroup'),
    paintCrypt = K.later('paintCrypt'),
    openRemindSheet = K.later('openRemindSheet'), openTagSheet = K.later('openTagSheet'), pinTab = K.later('pinTab'), setShortcut = K.later('setShortcut'),
    unpinTab = K.later('unpinTab'), openGroupEdit = K.later('openGroupEdit'), openSoloSheet = K.later('openSoloSheet'),
    deleteSolo = K.later('deleteSolo'), lockSolo = K.later('lockSolo'), unlockSolo = K.later('unlockSolo'), newNote = K.later('newNote'),
    newGroup = K.later('newGroup');
  // ---- Settings → For new notes → Colour (1.1.15): pick one or more colours; each new note gets one of them at random
  const newColors = () => {
    const s = V.state.settings || {};
    const list = Array.isArray(s.defaultColors) ? s.defaultColors.filter((c) => COLORS.includes(c)) : [];
    if (list.length) return list;
    if (s.defaultColor === 'random') return COLORS.slice(0, 7);
    return [COLORS.includes(s.defaultColor) ? s.defaultColor : 'yellow'];
  };
  function setNewColors(list) {
    const set = new Set(list);
    const clean = COLORS.filter((c) => set.has(c));
    if (!clean.length) return;
    V.state.settings.defaultColors = clean; // paint straight away; main sends the list a refresh too
    V.state.settings.defaultColor = clean[0];
    paintNewColors();
    S.settings.set({ defaultColors: clean });
  }
  function paintNewColors() {
    const sc = $('#sColors');
    const picked = newColors();
    if (!sc.childElementCount) {
      for (const c of COLORS) {
        sc.append(h('button', {
          class: 'sw pick' + (DARK_COLORS.includes(c) ? ' darkp' : ''),
          'data-color': c,
          style: `background:${SWATCH[c]}`,
          title: COLOR_NAMES[c],
          html: '<svg class="tick" viewBox="0 0 24 24"><path d="m5.5 12.5 4.5 4.5 8.5-10"/></svg>',
          onclick: () => {
            const now = newColors();
            if (now.includes(c)) {
              if (now.length === 1) { toast('Keep at least one colour for new notes'); return; }
              setNewColors(now.filter((x) => x !== c));
            } else setNewColors([...now, c]);
          },
        }));
      }
    }
    for (const b of sc.children) {
      const on = picked.includes(b.dataset.color);
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    }
    $('#sColorsCount').textContent = picked.length === 1 ? COLOR_NAMES[picked[0]] : `${picked.length} picked`;
    $('#sColorsHint').textContent = picked.length === 1
      ? 'New notes get this colour. Pick more for a random mix.'
      : 'Each new note gets one of these at random.';
  }
  $('#sPickAll').addEventListener('click', () => setNewColors(COLORS));
  $('#sPickLight').addEventListener('click', () => setNewColors(COLORS.filter((c) => !DARK_COLORS.includes(c))));
  $('#sPickDark').addEventListener('click', () => setNewColors(DARK_COLORS));
  $('#sPickOne').addEventListener('click', () => setNewColors([newColors()[0]]));
  // 1.5.0: the start switch's name on each system (the tray's too: main/tray.js startupLabel)
  $('#sStartupName').textContent = OS === 'darwin' ? 'Open at login' : OS === 'linux' ? 'Start at login' : 'Start with Windows';

  async function renderSettings() {
    const s = V.state.settings;
    $('#sStartup').checked = !!s.startWithWindows;
    $('#sSpell').checked = !!s.spellCheck;
    $('#sCyr').checked = !!s.spellCyrillic;
    $('#sCheckDrag').checked = !!s.checkDrag; // 1.3.19: Settings → Checklists
    $('#sCheckSink').checked = !!s.checkSink;
    $('#sCheckFixed').checked = !!s.checkFixed;
    paintNewColors();
    $$('#sFont button').forEach((b) => b.classList.toggle('on', b.dataset.font === s.defaultFont));
    const op = Math.round((Number(s.defaultOpacity) || 1) * 100);
    if (document.activeElement !== $('#sOpacity')) $('#sOpacity').value = op; // not while it's being dragged
    $('#sOpVal').textContent = `${$('#sOpacity').value}%`;
    $('#sSolidHover').checked = s.defaultSolidOnHover !== false;
    $('#sNoRepeat').checked = s.newColorNoRepeat !== false;
    if (K.FX) { $('#sFxNow').textContent = fxSummary(); $('#sFxPause').checked = !!s.fxPaused; }
    const th = $('#sTheme');
    th.innerHTML = '';
    for (const t of THEMES) {
      th.append(h('button', {
        class: 'theme' + (themeNow() === t.id ? ' on' : ''),
        style: `--tb:${t.bg}; --td:${t.dot}`,
        title: t.name,
        onclick: () => {
          if (themeNow() === t.id) return;
          V.state.settings.listTheme = t.id;
          render();
          S.settings.set({ listTheme: t.id });
        },
      }, h('i'), h('span', {}, t.name)));
    }
    // 1.4.44: Layout, Tabs or Sidebar (settings.listView; the sidebar: list/events.js paintSide)
    const view = s.listView === 'sidebar' ? 'sidebar' : 'tabs';
    $$('#sView .layout').forEach((b) => { b.classList.toggle('on', b.dataset.v === view); b.setAttribute('aria-pressed', String(b.dataset.v === view)); });
    const pinNow = s.lockKind === 'pin';
    $('#lockInfo').textContent = s.hasPassword
      ? `Your ${pinNow ? 'PIN' : 'password'} unlocks every locked note and group. To lock one, right-click it or use its ⋯ menu.`
      : 'No password or PIN yet. Set one here, or when you first lock something.';
    $('#pwSave').innerHTML = ICON.lock + (s.hasPassword ? `Change ${pinNow ? 'PIN' : 'password'}` : 'Set password or PIN');
    paintCrypt();
    $('#dataPath').textContent = s.dataPath || '';
    $('#version').textContent = `CosmoNotes ${s.version || ''} - Made with love.`;
    renderAbout(s.version);
    paintEve();
    paintPanic();
    $('#sClickThrough').checked = !!s.clickThroughOn; // 1.3.34
    $('#sUpdateCheck').checked = s.updateCheck !== false; // 1.4.0
    paintRemindSettings(); // 1.4.1
    paintReapply();
    paintVoice(await S.stt.status());
    paintUpdate(await S.updates.status());
    renderBackups(await S.backups.list());
  }

  // ---- 1.4.1: Settings → Reminders: the sound (src/reminders.js SOUNDS, or none), how loud, hidden notes shown or not
  function paintRemindSettings() {
    const s = V.state.settings;
    const R = window.COSMO_REMIND;
    const pick = $('#sRemSound');
    if (R && !pick.options.length) {
      for (const x of R.SOUNDS) pick.append(h('option', { value: x.id }, x.name));
      pick.append(h('option', { value: 'none' }, 'No sound'));
    }
    pick.value = s.remindSound || (R ? R.DEFAULT_SOUND : 'drops');
    const vol = Math.round((s.remindVolume ?? 0.6) * 100);
    if (document.activeElement !== $('#sRemVol')) $('#sRemVol').value = vol; // not while it's being dragged
    $('#sRemVolVal').textContent = `${$('#sRemVol').value}%`;
    $('#sRemShow').checked = !!s.remindShowHidden;
    $('#sRemSec').checked = !!s.remindSeconds; // 1.4.19
    $('#sRemNext').checked = s.remindAutoNext !== false; // 1.4.20
    $('#sRemHide').checked = !!s.remindHide; // 1.4.20
  }

  // ---- 1.3.27: "Use on all notes". Settings a note can change for itself (store.js OVERRIDES says what each puts back):
  // under each one, how many notes have their own and a button; "Reset notes…" (General) does several at once.
  const OWN = {
    font: ['Font', 'font'], opacity: ['See-through', 'see-through'], solidOnHover: ['Turn solid on hover', '“turn solid” choice'],
    effect: ['Background effect', 'background effect'], follower: ['Mouse follower', 'mouse follower'],
    fxPause: ['Paused effects', 'choice to pause or play effects'], spell: ['Spelling', 'spelling choice'],
    checkDrag: ['Reorder by dragging', 'choice for dragging boxes'], checkSink: ['Ticked items to the bottom', 'choice for ticked items'],
    checkFixed: ['Boxes the same size', 'choice for box sizes'], evening: ['Evening colours', 'evening colours choice'],
    panic: ['Panic button', 'panic button choice'],
  };
  const FOR_NEW = ['font', 'opacity', 'solidOnHover']; // "for new notes": Settings' value is copied in (the rest follow Settings again)
  const ownCount = (k) => Number((V.state.settings.overrides || {})[k]) || 0;
  const ownLine = (k, n) => (k === 'panic' ? `${plural(n, 'note')} stay${n === 1 ? 's' : ''} open.` : `${plural(n, 'note')} use${n === 1 ? 's' : ''} ${n === 1 ? 'its' : 'their'} own.`);
  function paintReapply() {
    for (const row of $$('.reapply')) {
      const k = row.dataset.o;
      const n = ownCount(k);
      row.hidden = !n;
      row.innerHTML = '';
      if (n) row.append(h('span', {}, ownLine(k, n)), h('button', { class: 'pill ghost small', onclick: () => reapply(k) }, 'Use on all notes'));
    }
    const keys = Object.keys(OWN).filter(ownCount);
    $('#sOwnNow').textContent = keys.length ? `${plural(keys.length, 'setting')} differ${keys.length === 1 ? 's' : ''} on some notes.` : 'Every note uses Settings.';
    $('#sResetNotes').disabled = !keys.length;
  }
  const done = (count) => toast(count ? `Done. ${plural(count, 'note')} changed.` : 'Nothing to change.');
  async function reapply(k) {
    const n = ownCount(k);
    const text = k === 'panic' ? `${plural(n, 'note')} stay${n === 1 ? 's' : ''} open on panic. They will close with it again.`
      : `${plural(n, 'note')} ${n === 1 ? 'has its' : 'have their'} own ${OWN[k][1]}. ${FOR_NEW.includes(k) ? 'They get the one set here.' : 'They follow Settings again.'}`;
    if (!(await modal({ title: 'Use this on all notes?', text, okLabel: 'Use on all notes' }))) return;
    done(await S.settings.reapply([k]));
  }
  $('#sResetNotes').addEventListener('click', async () => {
    const keys = Object.keys(OWN).filter(ownCount);
    if (!keys.length) { toast('Every note uses Settings.'); return; }
    const box = h('div', { class: 'resetlist' }, ...keys.map((k) => h('label', { class: 'check' },
      h('input', { type: 'checkbox', checked: true, 'data-o': k }), h('span', {}, OWN[k][0]), h('em', {}, plural(ownCount(k), 'note')))));
    const ok = await modal({ title: 'Reset notes to Settings', text: 'Notes with their own choice get the one set here. Pick which.', content: box, okLabel: 'Reset', icon: ICON.info });
    if (!ok) return;
    const picked = [...box.querySelectorAll('input:checked')].map((x) => x.dataset.o);
    if (picked.length) done(await S.settings.reapply(picked));
  });

  // ---- 1.3.27: Settings → Evening colours (times are minutes after midnight; main keeps the clock: main/evening.js)
  const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  function paintEve() {
    const s = V.state.settings;
    const EVE = window.COSMO_EVENING;
    $('#sEve').checked = !!s.eveOn;
    if (document.activeElement !== $('#sEveFrom')) $('#sEveFrom').value = hhmm(Number.isInteger(s.eveFrom) ? s.eveFrom : 1140);
    if (document.activeElement !== $('#sEveTo')) $('#sEveTo').value = hhmm(Number.isInteger(s.eveTo) ? s.eveTo : 420);
    const strip = $('#sEveStrip');
    // each light paper: its day colour, and the evening shade it turns into
    if (EVE && !strip.childElementCount) for (const p of Object.values(EVE.PALETTE)) strip.append(h('i', { style: `--a:${p.day}; --b:${p.paper}`, title: p.name }));
  }

  // ---- 1.3.27: Settings → Panic button → Shortcut. "Set a shortcut…", then press the keys (Esc stops). Meanwhile main lets
  // go of the old shortcut (capturePanicKey), so pressing it here doesn't hide everything. A letter, digit or sign needs Ctrl
  // or Alt with it (main checks the same: main/panic.js validKey); an F key may be on its own. No shortcut until one is set.
  const KEYS = { Space: 'Space', Minus: '-', Equal: '=', Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", BracketLeft: '[',
    BracketRight: ']', Backslash: '\\', Backquote: '`', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Home: 'Home',
    End: 'End', PageUp: 'PageUp', PageDown: 'PageDown', Insert: 'Insert', Delete: 'Delete', Backspace: 'Backspace' };
  function shortcutOf(e) {
    const m = /^(?:Key([A-Z])|Digit(\d))$/.exec(e.code);
    const key = m ? m[1] || m[2] : /^F([1-9]|1\d|2[0-4])$/.test(e.code) ? e.code : KEYS[e.code];
    if (!key) return null; // a modifier on its own (or a key a shortcut can't use): keep waiting
    const mods = [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', e.metaKey && 'Super'].filter(Boolean);
    if (!/^F\d/.test(key) && !mods.some((x) => x !== 'Shift')) return { error: 'Hold Ctrl or Alt with it, or use an F key.' };
    return { key: [...mods, key].join('+') };
  }
  let capturing = false;
  let captureHint = '';
  function setPanicKey(key) {
    V.state.settings.panicKey = key;
    V.state.settings.panicKeyError = null; // main says again after it tried (the list reloads)
    S.settings.set({ panicKey: key });
    paintPanic();
  }
  function onCaptureKey(e) {
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.key === 'Escape') { stopCapture(); return; }
    const r = shortcutOf(e);
    if (!r) return;
    if (r.error) { captureHint = r.error; paintPanic(); return; }
    setPanicKey(r.key);
    stopCapture();
  }
  function startCapture() {
    if (capturing) return;
    capturing = true;
    captureHint = '';
    window.addEventListener('keydown', onCaptureKey, true);
    window.addEventListener('blur', stopCapture);
    S.settings.capturePanicKey(true);
    paintPanic();
  }
  function stopCapture() {
    if (!capturing) return;
    capturing = false;
    window.removeEventListener('keydown', onCaptureKey, true);
    window.removeEventListener('blur', stopCapture);
    S.settings.capturePanicKey(false);
    paintPanic();
  }
  function paintPanic() {
    const s = V.state.settings;
    $('#sPanic').checked = !!s.panicOn;
    $('#sPanicKeyRow').hidden = !s.panicOn;
    $('#sPanicKeyNow').textContent = s.panicKey || 'None';
    const b = $('#sPanicKey');
    b.classList.toggle('on', capturing);
    b.textContent = capturing ? 'Press the keys… (Esc: stop)' : s.panicKey ? 'Change…' : 'Set a shortcut…';
    $$('#sPanicKeyRow [data-key]').forEach((x) => x.classList.toggle('on', x.dataset.key === s.panicKey));
    $('#sPanicClear').disabled = !s.panicKey;
    const bad = !capturing && s.panicKeyError;
    $('#sPanicHint').classList.toggle('warn', !!bad || (capturing && !!captureHint));
    $('#sPanicHint').textContent = capturing ? (captureHint || 'Hold Ctrl or Alt and press a letter, or press an F key.')
      : s.panicKeyError === 'taken' ? `Another app already uses ${s.panicKey}. Pick another.`
        : s.panicKeyError === 'bad' ? 'That shortcut can’t be used. Pick another.'
          : s.panicKey ? 'Works in every app, even when CosmoNotes is hidden.' : 'No shortcut yet. Alt+Z or F8 are good picks.';
  }
  $('#sPanicKey').addEventListener('click', () => (capturing ? stopCapture() : startCapture()));
  $$('#sPanicKeyRow [data-key]').forEach((x) => x.addEventListener('click', () => { stopCapture(); setPanicKey(x.dataset.key); }));
  $('#sPanicClear').addEventListener('click', () => { stopCapture(); setPanicKey(''); });

  // ---- Settings → Voice to text (1.3.1; main/ipc-stt.js): the model it uses and its download (1.3.4: one model, no
  // choice and no Test my computer)
  function paintVoice(st) {
    if (!st || !st.model) return;
    const m = st.model;
    const box = $('#sttModels');
    box.innerHTML = '';
    const size = m.mbMax ? `${m.mb}–${m.mbMax} MB` : `${m.mb} MB`;
    const where = m.device === 'gpu' ? 'graphics card' : 'processor';
    const bits = [];
    let btn = null;
    if (m.state === 'ready') {
      bits.push('Ready', size, `Runs on the ${where}`);
      btn = h('button', { class: 'pill ghost small', onclick: () => removeModel(m) }, 'Remove');
    } else if (m.state === 'downloading') {
      bits.push(`Downloading ${m.pct || 0}%`);
      btn = h('button', { class: 'pill ghost small', onclick: async () => paintVoice(await S.stt.cancelDownload(m.id)) }, 'Cancel');
    } else if (m.state === 'failed') {
      bits.push(size, 'The download stopped');
      btn = h('button', { class: 'pill small', onclick: async () => paintVoice(await S.stt.download(m.id)) }, 'Try again');
    } else {
      bits.push('Not downloaded', size);
      btn = h('button', { class: 'pill small', onclick: async () => paintVoice(await S.stt.download(m.id)) }, 'Download');
    }
    const err = st.startError && m.state === 'ready' ? h('small', { class: 'err' }, "Didn't start last time.") : null;
    box.append(h('div', { class: 'row sttm', 'data-id': m.id },
      h('span', {}, h('b', {}, `Uses ${m.name}`), h('small', {}, bits.join(' · ')), err),
      btn,
      m.state === 'downloading' ? h('div', { class: 'sttbar' }, h('i', { style: `width:${m.pct || 0}%` })) : null));
    // where it comes from: the model's page, opened in the browser
    const src = $('#sttSource');
    src.textContent = '';
    src.append('It downloads from ', h('a', { href: m.url, onclick: (e) => { e.preventDefault(); S.openExternal(m.url); } }, m.url), '. Your voice never leaves this device.');
    for (const b of document.querySelectorAll('#sttWhen button')) b.classList.toggle('on', b.dataset.v === st.when);
    $('#sttWhenInfo').textContent = st.when === 'live' && m.device === 'cpu' ? 'On the processor, the words can lag behind.'
      : st.when === 'stop' ? 'The words appear when you press Stop.' : 'The words appear as you speak.';
  }
  for (const b of document.querySelectorAll('#sttWhen button')) {
    b.addEventListener('click', async () => paintVoice(await S.stt.when(b.dataset.v)));
  }
  async function removeModel(m) {
    const ok = await modal({ title: `Remove ${m.name}?`, text: 'Voice to text stops working until you download it again.', okLabel: 'Remove', danger: true });
    if (!ok) return;
    const st = await S.stt.remove(m.id);
    if (st && st.error === 'busy') toast('Voice to text is busy. Try again in a moment.');
    paintVoice(st);
  }
  S.stt.onChanged((st) => { if (V.tab === 'settings') paintVoice(st); });

  const niceDate = (iso) => {
    const [y, m, d] = String(iso).split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' });
  };
  let aboutDone = false;
  function renderAbout(version) {
    const A = window.COSMO_ABOUT;
    if (!A) return;
    $('#aboutLine').textContent = `${version ? `Version ${version} · ` : ''}Last updated ${niceDate(A.LAST_UPDATED)}`;
    if (aboutDone) return;
    aboutDone = true;
    // 1.5.0: what only Windows has (about.js WINDOWS_ONLY) is left out on a Mac and on Linux
    const here = (it) => OS === 'win32' || !(A.WINDOWS_ONLY || []).includes(it);
    $('#features').append(...A.FEATURES.map((f) => h('div', { class: 'fgroup' },
      h('h5', {}, f.title),
      h('ul', {}, f.items.filter(here).map((it) => h('li', {}, it))))));
  }

  // ---- Settings → About → updates (1.4.0; main/ipc-update.js, main/updater.js). A newer version that is ready (or whose
  // download or start failed) puts a dot on every Settings button (the tab, the sidebar's, the rail's), on About's
  // heading and on About in Settings' list. 1.4.93: by one class on <body> (body.hasupd, list-cards.css), so a button that
  // is drawn again (the sidebar's, by paintSide) has it too; it used to be a class on each button, and the sidebar's
  // never got it.
  const UPD_LINE = {
    idle: () => '', checking: () => 'Checking…', none: () => 'You have the newest version.',
    checkfailed: () => 'Couldn’t check for updates.', available: (u) => `Version ${u.latest} is ready.`,
    downloading: (u) => `Downloading… ${u.pct || 0}%${u.size ? ` of ${Math.max(1, Math.round(u.size / 1048576))} MB` : ''}`,
    // 1.4.49: the installer's own window (Windows); 1.5.0: a Mac and an AppImage just open again (u.how 'swap')
    installing: (u) => (u.how === 'swap' ? 'Closing to install.' : 'Closing to install. A small window shows the progress.'),
    failed: (u) => (u.failure === 'start' ? 'Couldn’t start the update.' : 'Couldn’t download the update.'),
  };
  // 1.4.93: why a check failed (main/updater.js whyFailed), under "Couldn't check for updates." with the time and what
  // the network said (net::ERR_…), so a blocked work network can be told from no network
  const UPD_WHY = {
    offline: () => 'No internet connection.',
    timeout: () => 'GitHub took too long to answer.',
    blocked: () => 'The connection was blocked. A firewall or proxy may stop it.',
    server: (f) => `GitHub answered with code ${f.status}.`,
    bad: () => 'The update details could not be read.',
    other: () => 'Something went wrong.',
  };
  const clock = (ms) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  function paintUpdate(u) {
    if (!u || !UPD_LINE[u.state]) return;
    const ready = u.state === 'available' || u.state === 'failed';
    document.body.classList.toggle('hasupd', ready);
    const line = $('#updLine');
    const f = u.state === 'checkfailed' && u.fail ? u.fail : null;
    line.textContent = UPD_LINE[u.state](u) + (f ? ` ${(UPD_WHY[f.reason] || UPD_WHY.other)(f)}` : '');
    line.classList.toggle('err', u.state === 'failed' || u.state === 'checkfailed');
    const why = $('#updWhy');
    why.hidden = !f;
    why.textContent = f ? `Tried at ${clock(f.at)}${f.detail ? ` · ${f.detail}` : ''}` : '';
    paintUpdPop(u);
    $('#updBar').hidden = u.state !== 'downloading';
    $('#updBar i').style.width = `${u.pct || 0}%`;
    const btn = (label, run, ghost) => h('button', { class: `pill small${ghost ? ' ghost' : ''}`, onclick: run }, label);
    const box = $('#updBtns');
    box.innerHTML = '';
    // 1.5.0: where CosmoNotes can't replace itself (u.how 'page', main/updater.js) Download gets the new file in the browser
    if (u.state === 'available') box.append(u.how === 'page' ? btn('Download', getUpdate) : btn('Install', installUpdate));
    else if (u.state === 'downloading') box.append(btn('Cancel', async () => paintUpdate(await S.updates.cancel()), true));
    else if (u.state === 'failed') box.append(btn('Open the download page', () => S.updates.openPage(), true), btn('Try again', installUpdate));
    else if (u.state !== 'installing') {
      const b = btn(u.state === 'checkfailed' ? 'Try again' : 'Check for updates', async () => paintUpdate(await S.updates.check()), true);
      b.disabled = u.state === 'checking';
      box.append(b);
    }
  }
  async function getUpdate() {
    await S.updates.openFile();
    toast('The download starts in your browser. Open it to install the new version.');
  }
  async function installUpdate() {
    if (updNow && updNow.how === 'page') { getUpdate(); return; } // the pop-up's button
    // 1.4.49: what happens, and how long: the installer's window shows while CosmoNotes is closed (main/updater.js)
    const text = updNow && updNow.how === 'swap' // 1.5.0: a Mac, an AppImage: no installer window
      ? 'CosmoNotes saves your notes and closes. Then it opens again with the new version.'
      : 'CosmoNotes saves your notes and closes. A small window shows the install. Then CosmoNotes opens again, in about a minute.';
    const ok = await modal({ title: 'Install the update?', text, okLabel: 'Install' });
    if (!ok) return;
    const u = await S.updates.install();
    if (u && u.error === 'busy') toast('Wait for the voice recording or voice to text to finish.');
    else if (u && u.error === 'notinstalled') toast('Updates work in the installed app.');
    paintUpdate(u);
  }
  // 1.4.93 (the owner's wish): a newer version that is ready also shows a small pop-up at the bottom right of the cards,
  // above the tip (list.html #updPop). Later hides it until CosmoNotes starts again; Install is About's Install.
  let updLater = null; // the version Later was clicked for
  let updNow = null;
  function paintUpdPop(u) {
    updNow = u;
    $('#updPop').hidden = !(u.state === 'available' && u.latest !== updLater);
    $('#updPopInstall').textContent = u.how === 'page' ? 'Download' : 'Install';
  }
  $('#updPopLater').addEventListener('click', () => { updLater = updNow && updNow.latest; $('#updPop').hidden = true; });
  $('#updPopInstall').addEventListener('click', installUpdate);
  S.updates.onChanged(paintUpdate);
  (async () => paintUpdate(await S.updates.status()))(); // the dot, as soon as the list opens

  // ---- What's new (src/news.js, 1.4.49; three parts 1.4.56). After an update main sends { from, to }: every change of
  // the versions after `from` up to `to` (skipped ones too), no version numbers (the owner's wish). The big features as
  // a list; then two folds, closed at first: "Other updates" ("Small updates" when there is no big feature) and "Bug
  // fixes" ("Fixed a bug" for one). Nothing to see: no pop-up. It only shows up by itself: About has no What's new
  // row (1.4.59, the owner's wish).
  function showNews({ from, to } = {}) {
    const N = window.COSMO_NEWS;
    const got = N && from ? N.changes(from, to) : { items: [], other: [], fixes: [] };
    if (!got.items.length && !got.other.length && !got.fixes.length) return;
    modal({
      title: 'What’s new',
      text: 'CosmoNotes has been updated.',
      icon: ICON.gift,
      content: h('div', { class: 'news' },
        got.items.length ? h('div', { class: 'fgroup' }, h('ul', {}, got.items.map((it) => h('li', {}, it)))) : null,
        newsFold('nother', got.items.length ? 'Other updates' : 'Small updates', got.other.length ? h('ul', {}, got.other.map((it) => h('li', {}, it))) : null),
        newsFold('nfix', got.fixes.length === 1 ? 'Fixed a bug' : 'Bug fixes',
          got.fixes.length === 1 ? h('p', {}, got.fixes[0]) : got.fixes.length ? h('ol', {}, got.fixes.map((f) => h('li', {}, f))) : null)),
      okLabel: 'Got it',
      noCancel: true,
    });
  }
  const newsFold = (cls, title, body) => body && h('details', { class: `fold ${cls}` }, h('summary', {}, title), body);
  S.updates.onNews(showNews);

  // Backups aren't listed in Settings any more: just the newest one, and a button that opens a
  // pop-up to pick the day to restore.
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  function backupLabel(name) {
    const m = String(name).match(/^(\d{4})-(\d{2})-(\d{2})(?:_(\d{2})-(\d{2}))?/);
    if (!m) return { day: name, time: '' };
    const d = new Date(+m[1], +m[2] - 1, +m[3]);
    return { day: `${DAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`, time: m[4] ? `${m[4]}:${m[5]}` : '' };
  }
  function renderBackups(list) {
    const box = $('#backups');
    if (!list.length) { box.textContent = 'The first backup is made today.'; return; }
    const l = backupLabel(list[0].name);
    box.textContent = `Newest backup: ${l.day}${l.time ? `, ${l.time}` : ''}${list[0].count != null ? ` · ${plural(list[0].count, 'note')}` : ''}`;
  }
  async function pickBackup() {
    const list = await S.backups.list();
    if (!list.length) {
      await modal({ title: 'No backups yet', text: 'The first backup is made today. You can also press “Back up now”.', okLabel: 'OK', noCancel: true, icon: ICON.restore });
      return;
    }
    let chosen = null;
    const rows = list.map((b) => {
      const l = backupLabel(b.name);
      const row = h('button', {
        type: 'button', class: 'bkpick',
        onclick: () => { chosen = b.name; $$('.bkpick').forEach((x) => x.classList.toggle('on', x === row)); $('#mErr').textContent = ''; },
        ondblclick: () => { chosen = b.name; $('#mbox').requestSubmit(); },
      }, h('i'), h('span', {}, h('b', {}, l.day), h('small', {}, [l.time, b.count != null ? plural(b.count, 'note') : ''].filter(Boolean).join(' · '))));
      return row;
    });
    const ok = await modal({
      title: 'Restore from a backup',
      text: 'Pick a day. Its notes come back in a new group. Nothing is replaced.',
      content: h('div', { class: 'bklist' }, rows),
      okLabel: 'Restore',
      icon: ICON.restore,
      check: async () => (chosen ? null : 'Pick a day first.'),
    });
    if (!ok || !chosen) return;
    const back = (await S.backups.restore(chosen)) || {};
    const count = back.notes || 0;
    const rems = back.reminders || 0; // 1.4.55: reminders of their own, in Reminders → Past 30 days
    const remText = rems ? `${plural(rems, 'reminder')} ${rems === 1 ? 'is' : 'are'} in Reminders, under Past 30 days.` : '';
    await modal({
      title: count || rems ? `Brought back ${[count ? plural(count, 'note') : '', rems ? plural(rems, 'reminder') : ''].filter(Boolean).join(' and ')}` : 'Nothing to bring back',
      text: count ? `They are in the group “Restored Notes from ${backupLabel(chosen).day}”.${remText ? ` ${remText}` : ''}` : remText || 'Every note in that backup matches what you already have.',
      okLabel: 'OK',
      noCancel: true,
    });
  }

  // ================================================================ app-styled pop-ups
  V.modalDone = null;
  // modal({ title, text, tip, icon, okLabel, cancelLabel, danger, inputs, check, noCancel, kindPick, pinLen })
  // inputs: [{ placeholder, pin, kinded: { password: '…', pin: '…' } }]. pin = digits only.
  // kindPick ('password' | 'pin'): shows a Password | PIN switch; inputs with `kinded` follow it.
  // pinLen: submit by itself as soon as the first input has that many digits (opening with a PIN).
  // check(values, kind) returns an error text or null.
  // → resolves with the input values (or true) when confirmed, null when cancelled.
  const digitsOnly = (el) => { const v = el.value.replace(/\D/g, ''); if (v !== el.value) el.value = v; };
  function modal(o) {
    if (V.modalDone) V.modalDone(null);
    hideCtx();
    $('#mTitle').textContent = o.title || '';
    $('#mText').textContent = o.text || '';
    $('#mText').hidden = !o.text;
    $('#mTip').textContent = o.tip || '';
    $('#mTip').hidden = !o.tip;
    $('#mErr').textContent = '';
    $('#mIcon').innerHTML = o.icon || (o.danger ? ICON.warn : ICON.info);
    $('#mIcon').className = 'micon' + (o.danger ? ' danger' : '');
    const ok = $('#mOk');
    ok.textContent = o.okLabel || 'OK';
    ok.className = 'pill' + (o.danger ? ' red' : '');
    $('#mCancel').textContent = o.cancelLabel || 'Cancel';
    $('#mCancel').hidden = !!o.noCancel;
    const inputs = $('#mInputs');
    inputs.innerHTML = '';
    let kind = o.kindPick || null;
    const els = [];
    const isPin = (inp) => inp.pin || (inp.kinded && kind === 'pin');
    const paintKind = () => {
      (o.inputs || []).forEach((inp, i) => {
        const el = els[i];
        const pin = isPin(inp);
        if (inp.kinded) el.placeholder = inp.kinded[kind] || '';
        el.inputMode = pin ? 'numeric' : 'text';
        el.maxLength = pin ? (o.pinLen && i === 0 ? o.pinLen : 12) : 200;
        if (pin) digitsOnly(el);
      });
      $$('#mKind button').forEach((b) => b.classList.toggle('on', b.dataset.k === kind));
    };
    if (kind) {
      inputs.append(h('div', { class: 'seg mkind', id: 'mKind' },
        ...[['password', 'Password'], ['pin', 'PIN (numbers)']].map(([k, label]) => h('button', {
          type: 'button', 'data-k': k,
          onclick: () => { kind = k; $('#mErr').textContent = ''; paintKind(); (els.find((x, i) => o.inputs[i].kinded) || els[0]).focus(); },
        }, label))));
    }
    if (o.content) inputs.append(o.content); // any extra content (e.g. the list of backups)
    let busy = false;
    (o.inputs || []).forEach((inp, i) => {
      const el = h('input', { type: inp.type || 'password', placeholder: inp.placeholder || '', class: 'minput' });
      el.addEventListener('input', () => {
        if (isPin(inp)) digitsOnly(el);
        if (i === 0 && o.pinLen && isPin(inp) && el.value.length === o.pinLen && !busy) $('#mbox').requestSubmit();
      });
      els.push(el);
      inputs.append(el);
    });
    paintKind();
    $('#modal').hidden = false;
    requestAnimationFrame(() => { (inputs.querySelector('input') || ok).focus(); });
    return new Promise((resolve) => {
      V.modalDone = (v) => { V.modalDone = null; $('#modal').hidden = true; resolve(v); };
      $('#mbox').onsubmit = async (e) => {
        e.preventDefault();
        if (busy) return;
        const values = els.map((x) => x.value);
        if (o.check) {
          ok.disabled = true;
          busy = true;
          const err = await o.check(values, kind);
          busy = false;
          ok.disabled = false;
          if (err) {
            $('#mErr').textContent = err;
            const box = $('#mbox');
            box.classList.remove('shake');
            void box.offsetWidth;
            box.classList.add('shake');
            const first = els[0];
            // a wrong PIN is cleared so it can simply be typed again; a password is selected
            if (first && o.pinLen && isPin((o.inputs || [])[0])) first.value = '';
            else if (first) first.select();
            return;
          }
        }
        V.modalDone(values.length ? values : true);
      };
    });
  }
  $('#mCancel').addEventListener('click', () => V.modalDone && V.modalDone(null));
  $('#modal').addEventListener('mousedown', (e) => { if (e.target.id === 'modal' && V.modalDone) V.modalDone(null); });

  let toastTimer = null;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 2600);
  }

  // ---------- right-click menu
  // the card that was right-clicked gets a faint outline while its menu is open (1.1.16)
  // items: [{ label, icon, run, danger, disabled, checked (true / false: a line that can be ticked), hint (1.5.8: words on
  // hover), sub: [items] } | '-' | null]
  // 1.5.4 (the owner's wish): a line with `sub` (Add to ▸) opens its lines in a second list (#ctxSub) beside it: to the
  // right, or to the left when the window has no room on the right; a click on the line or the mouse resting on it opens
  // it, resting on another line closes it
  V.ctxCard = null;
  // away(e): run when a click outside the menu closes it (1.4.54: the picked cards' menu forgets the picks)
  let ctxAway = null;
  let subRest = 0; // the timer of the line the mouse rests on
  // 1.5.9 (the owner's wish): a sub-menu opens sooner, and closes only when the mouse really rests on another line (still on
  // it when the time is up): a line crossed on the way into the sub-menu closes nothing, and the sub-menu itself stops it
  const OPEN_REST = 110;
  const CLOSE_REST = 300;
  // 1.5.9: a line's hint (Quick open's): the menu's own (#ctxHint), under the list of its line, after HINT_REST ms
  const HINT_REST = 350;
  let hintTimer = 0;
  // the menu line the mouse is on now (null between lines and outside the menus): a rest acts only if it is still there
  let under = null;
  document.addEventListener('mousemove', (e) => { under = e.target && e.target.closest ? e.target.closest('#ctx .mi, #ctxSub .mi') : null; }, true);
  document.documentElement.addEventListener('mouseleave', () => { under = null; });
  document.addEventListener('mouseout', (e) => { if (!e.relatedTarget) under = null; }, true); // (out of the window)
  function hideHint() { clearTimeout(hintTimer); hintTimer = 0; $('#ctxHint').hidden = true; $('#ctxHint').textContent = ''; }
  function hintOn(b, it) {
    const box = $('#ctxHint');
    if (!box.hidden && box.dataset.for === it.label) return;
    hideHint();
    if (!it.hint) return;
    hintTimer = setTimeout(() => {
      if (!b.isConnected || under !== b) return;
      const list = b.parentElement.getBoundingClientRect();
      box.textContent = it.hint;
      box.dataset.for = it.label;
      box.style.width = `${Math.max(list.width, 220)}px`;
      box.hidden = false;
      const hgt = box.offsetHeight;
      const below = list.bottom + 4;
      box.style.left = `${Math.max(6, Math.min(list.left, innerWidth - box.offsetWidth - 6))}px`;
      box.style.top = `${below + hgt <= innerHeight - 6 ? below : Math.max(6, list.top - hgt - 4)}px`;
    }, HINT_REST);
  }
  const GAP = 2; // px between the menu and its sub-menu
  const TICK = '<svg class="mtick" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  const MORE = '<svg class="msub" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
  function hideSub() {
    clearTimeout(subRest);
    hideHint();
    $('#ctxSub').hidden = true;
    $('#ctxSub').innerHTML = '';
    for (const b of $('#ctx').querySelectorAll('.mi.open')) { b.classList.remove('open'); b.setAttribute('aria-expanded', 'false'); }
  }
  function hideCtx() { ctxAway = null; hideSub(); $('#ctx').hidden = true; document.querySelectorAll('.card.ctxon').forEach((c) => c.classList.remove('ctxon')); }
  // one list's lines into box (#ctx or #ctxSub)
  function fillMenu(box, items, top) {
    box.innerHTML = '';
    for (const it of items) {
      if (!it) continue;
      if (it === '-') { box.append(h('div', { class: 'sep' })); continue; }
      const box2 = typeof it.checked === 'boolean';
      const b = h('button', {
        class: 'mi' + (it.danger ? ' danger' : ''),
        disabled: it.disabled || null,
        role: box2 ? 'menuitemcheckbox' : 'menuitem',
        onclick: () => { if (it.sub) { openSub(b, it.sub); return; } hideCtx(); it.run(); },
      }, h('span', { class: 'mic', html: it.icon || '' }), h('span', {}, it.label));
      if (box2) b.setAttribute('aria-checked', String(it.checked));
      if (it.hint) b.setAttribute('aria-description', it.hint); // (1.5.9: shown by the menu's own hint, hintOn)
      if (it.checked) b.insertAdjacentHTML('beforeend', TICK);
      if (it.sub) { b.insertAdjacentHTML('beforeend', MORE); b.setAttribute('aria-haspopup', 'menu'); b.setAttribute('aria-expanded', 'false'); }
      b.addEventListener('mousemove', () => hintOn(b, it));
      if (it.hint) b.addEventListener('mouseleave', hideHint);
      if (top) {
        b.addEventListener('mousemove', () => {
          clearTimeout(subRest);
          if (b.classList.contains('open')) return;
          subRest = setTimeout(() => {
            if (!b.isConnected || under !== b) return; // the mouse went on: into the sub-menu, or away
            if (it.sub) openSub(b, it.sub); else if (!$('#ctxSub').hidden) hideSub();
          }, it.sub ? OPEN_REST : CLOSE_REST);
        });
      }
      box.append(b);
    }
  }
  function openSub(b, items) {
    clearTimeout(subRest);
    if (b.classList.contains('open')) return;
    hideSub();
    const sub = $('#ctxSub');
    fillMenu(sub, items, false);
    sub.hidden = false;
    b.classList.add('open');
    b.setAttribute('aria-expanded', 'true');
    const r = b.getBoundingClientRect();
    const menu = $('#ctx').getBoundingClientRect();
    const w = sub.offsetWidth;
    const hgt = sub.offsetHeight;
    const pad = parseFloat(getComputedStyle(sub).paddingTop) || 0; // its first line level with the one that opened it
    const x = menu.right + GAP + w <= innerWidth - 6 ? menu.right + GAP : menu.left - GAP - w;
    sub.style.left = `${Math.max(6, x)}px`;
    sub.style.top = `${Math.max(6, Math.min(r.top - pad, innerHeight - hgt - 6))}px`;
  }
  function showCtx(e, items, away = null) {
    const ctx = $('#ctx');
    hideSub();
    document.querySelectorAll('.card.ctxon').forEach((c) => c.classList.remove('ctxon'));
    const card = e.target && e.target.closest ? e.target.closest('.card') : null;
    if (card) card.classList.add('ctxon');
    V.ctxCard = card; // 1.1.22: Edit design opens next to it (the menu item runs after hideCtx)
    fillMenu(ctx, items, true);
    ctx.hidden = false;
    ctxAway = away;
    const w = ctx.offsetWidth;
    const hgt = ctx.offsetHeight;
    ctx.style.left = `${Math.max(6, Math.min(e.clientX, innerWidth - w - 6))}px`;
    ctx.style.top = `${Math.max(6, Math.min(e.clientY, innerHeight - hgt - 6))}px`;
  }
  document.addEventListener('mousedown', (e) => {
    if (e.target.closest('#ctx, #ctxSub')) return;
    const away = $('#ctx').hidden ? null : ctxAway;
    hideCtx();
    if (away) away(e);
  });
  window.addEventListener('blur', hideCtx);
  $('#viewNotes').addEventListener('scroll', hideCtx, { passive: true });
  // 1.5.9: the mouse in the sub-menu: a line it crossed on the way there closes nothing
  $('#ctxSub').addEventListener('mouseenter', () => clearTimeout(subRest));

  // "Select" in a note's menu (and nothing else but the lock options on a shut note: isShut, 1.3.28); a group's has none (1.4.73)
  const pickItem = (key) => ({ label: 'Select (Ctrl+click)', icon: ICON.check, run: () => { sel.add(key); V.selAnchor = key; paintCards(); } });
  // 1.5.4 (the owner's wish): Add to ▸, as in a note (src/note/menus-voice-ink.js): Favourites, the sidebar and Quick open,
  // each ticked while the note is in it; a click puts it in or takes it out. 1.4.80: the sidebar's shortcuts
  // (list/events.js setShortcut; 1.4.86: in the Tabs layout the same shortcut is a tab, so the line says Tabs). Quick open
  // (main/quick-open.js): the tray's and taskbar's menus. Only those lists change, never the note, except the star. A note
  // its lock hides isn't added to anything: its Add to has only what it is in, to take it off (no star: that changes it)
  const QUICK_MAX = 10; // = store.js QUICK_MAX (quick-open.test.js checks)
  // 1.5.8 (the owner's wish): what Quick open is, on hover of its line (src/note/menus-voice-ink.js QUICK_HINT has the
  // same; texts.test.js checks)
  const QUICK_HINT = {
    win32: 'Open this note from the app icon: right-click it on the taskbar, or click it in the tray.',
    darwin: 'Open this note from the app icon: click it in the menu bar, or right-click it in the Dock.',
    linux: 'Open this note from the app icon in the tray.',
    full: 'Quick open is full at 10 notes. Take one out to add this one.',
  };
  function addToLine(n) {
    const tabs = V.state.settings.listView !== 'sidebar';
    const quick = Array.isArray(V.state.settings.quickNotes) ? V.state.settings.quickNotes : [];
    const inSide = isShortcut(n.id);
    const inQuick = quick.includes(n.id);
    const full = !inQuick && quick.length >= QUICK_MAX;
    const shut = isShut('note', n);
    const lines = [
      shut ? null : { label: 'Favourites', icon: ICON.star, checked: !!n.favorite, run: () => setFav([`n:${n.id}`], !n.favorite) },
      shut && !inSide ? null : { label: tabs ? 'Tabs' : 'Sidebar', icon: tabs ? ICON.pin : ICON.side, checked: inSide, run: () => setShortcut(n.id, !inSide) },
      shut && !inQuick ? null : { label: full ? 'Quick open (full)' : 'Quick open', icon: ICON.quick, checked: inQuick, disabled: full,
        hint: full ? QUICK_HINT.full : QUICK_HINT[OS] || QUICK_HINT.win32,
        run: async () => { if (await S.list.quick(n.id, !inQuick) !== inQuick) toast(inQuick ? 'Removed from Quick open.' : 'Added to Quick open.'); } },
    ].filter(Boolean);
    return lines.length ? { label: 'Add to', icon: ICON.addTo, sub: lines } : null;
  }
  // extra: lines above the rest (1.4.80: the sidebar's Move up / Move down)
  function noteMenu(n, e, extra = []) {
    // 1.1.47 (the owner's wish): "Unlock…" lasts until CosmoNotes restarts; "Remove lock…" under it is for good
    const locks = [
      !n.ownLock ? { label: 'Lock note', icon: ICON.lock, run: () => lockNote(n), disabled: false }
        : unlockedNow('note', n) ? { label: 'Lock again', icon: ICON.lock, run: () => relockNote(n) }
          : { label: 'Unlock…', icon: ICON.unlock, run: () => unlockNoteNow(n) },
      n.ownLock ? { label: 'Remove lock…', icon: ICON.unlock, run: () => unlockNote(n) } : null,
    ];
    if (isShut('note', n)) { showCtx(e, [...extra, pickItem(`n:${n.id}`), addToLine(n), '-', ...locks]); return; }
    showCtx(e, [
      ...extra,
      // 1.1.22 (sixth round, the owner's order): favourites first (1.5.4: in Add to ▸), then Edit design; "Open on desktop" / "Bring to front"
      // is gone (clicking the card opens it)
      addToLine(n), // 1.5.4: Favourites, Sidebar / Tabs, Quick open (was three lines)
      { label: 'Note design…', icon: ICON.edit, run: () => openEdit(n) }, // 1.4.15: was Edit design
      { label: 'Reminders…', icon: ICON.clock, run: () => openRemindSheet(n) }, // 1.4.1
      { label: 'Tags…', icon: ICON.tag, run: () => openTagSheet([{ kind: 'note', note: n }]) }, // 1.4.10
      n.open ? { label: 'Close note', icon: ICON.hide, run: () => S.list.closeNote(n.id) } : null,
      // 1.3.34: the one way back besides the note's own button (only while Settings → Click-through is on: else it's off anyway)
      n.clickThrough && V.state.settings.clickThroughOn ? { label: 'Turn off click-through', icon: ICON.through, run: () => S.list.clickThroughOff(n.id) } : null,
      { label: 'Duplicate note', icon: ICON.copy, run: async () => { await S.list.duplicate(n.id); toast('Note duplicated'); } },
      pickItem(`n:${n.id}`),
      '-',
      ...locks,
      n.groupId ? { label: 'Take out of group', icon: ICON.out, run: () => S.groups.moveUp(n.id) } : null,
      { label: 'Cut', icon: ICON.cut, run: () => bulkCut([`n:${n.id}`]) }, // 1.4.9
      { label: 'Copy', icon: ICON.copy, run: () => bulkCopy([`n:${n.id}`]) },
      '-',
      noteIsLocked(n)
        ? { label: 'Locked: can’t be deleted', icon: ICON.trash, disabled: true, run: () => {} }
        : { label: 'Move to Bin', icon: ICON.trash, danger: true, run: () => trashNote(n, false) },
    ]);
  }
  // extra: lines above the rest (1.4.45: the sidebar's Move up / Move down)
  function groupMenu(g, e, extra = []) {
    const locks = [
      !g.locked ? { label: 'Lock group', icon: ICON.lock, run: () => lockGroup(g) }
        : unlockedNow('group', g) ? { label: 'Lock again', icon: ICON.lock, run: () => relockGroup(g) }
          : { label: 'Unlock…', icon: ICON.unlock, run: () => unlockGroupNow(g) },
      g.locked ? { label: 'Remove lock…', icon: ICON.unlock, run: () => unlockGroup(g) } : null,
    ];
    // a group as a tab of its own (list/events.js): only the tab bar changes, never the group. Not for a hidden one
    const tab = pinnedTab(g.id)
      ? { label: 'Remove from tabs', icon: ICON.pin, run: () => unpinTab(g.id) }
      : { label: 'Pin as tab', icon: ICON.pin, run: () => pinTab(g.id) };
    if (isShut('group', g)) { showCtx(e, [...extra, ...locks]); return; }
    // 1.4.73 (the owner's wishes): Edit… is Edit title and Group settings in one (list/events.js openEditPop); no Open group,
    // Select, Cut or Copy here (a click opens it, Ctrl+click picks it, Ctrl+X / Ctrl+C still work); its tab under favourites
    showCtx(e, [
      ...extra,
      { label: 'Edit…', icon: ICON.edit, run: () => openGroupEdit(g, e) }, // name, icon, tab colour; the card's look
      { label: 'Tags…', icon: ICON.tag, run: () => openTagSheet([{ kind: 'group', group: g }]) }, // 1.4.10
      g.favorite
        ? { label: 'Remove from favourites', icon: ICON.star, run: () => setFav([`g:${g.id}`], false) }
        : { label: 'Add to favourites', icon: ICON.star, run: () => setFav([`g:${g.id}`], true) },
      tab,
      '-',
      ...locks,
      g.parentId ? { label: 'Move up one level', icon: ICON.out, run: () => S.groups.moveUp(g.id) } : null,
      // 1.4.9: paste what was cut into it
      V.cut.size && !V.cut.has(`g:${g.id}`) ? { label: `Paste into this group (${V.cut.size})`, icon: ICON.paste, run: () => pasteCut(g.id) } : null,
      { label: 'Ungroup…', icon: ICON.ungroup, run: () => dissolveGroup(g) },
      '-',
      groupIsLocked(g)
        ? { label: 'Locked: can’t be deleted', icon: ICON.trash, disabled: true, run: () => {} }
        : { label: 'Delete group…', icon: ICON.trash, danger: true, run: () => trashGroup(g) },
    ]);
  }

  // 1.4.55: a reminder of its own (its card in the Reminders view): change it (a past one: set it again), Done / Snooze while
  // it rings, Done early, lock, delete
  function soloMenu(r, e) {
    const past = !!r.doneAt;
    showCtx(e, [
      { label: past ? 'Set again…' : 'Change…', icon: ICON.clock, run: () => openSoloSheet(r) },
      r.firing ? { label: 'Snooze 10 min', icon: ICON.clock, run: () => S.solo.act(r.id, 'snooze', 10) } : null,
      !past ? { label: r.firing ? 'Done' : r.repeat ? 'Done for this time' : 'Done now', icon: ICON.check, run: () => S.solo.act(r.id, 'done') } : null,
      '-',
      r.locked ? { label: 'Remove lock…', icon: ICON.unlock, run: () => unlockSolo(r) } : { label: 'Lock', icon: ICON.lock, run: () => lockSolo(r) },
      '-',
      { label: r.locked && !V.state.settings.unlockedAll ? 'Delete…' : 'Delete', icon: ICON.trash, danger: true, run: () => deleteSolo(r) },
    ]);
  }
  // 1.4.55 (the owner's wish): right-click on the list's empty space: a new note or a new reminder. 1.4.87: a new empty
  // group too, in All notes and inside a group, not in the Reminders view (list/events.js newGroup)
  function spaceMenu(e) {
    showCtx(e, [
      { label: 'New note', icon: ICON.edit, run: () => newNote() },
      V.tab === 'notes' && !V.remOnly ? { label: 'New group', icon: ICON.folder, run: () => newGroup(e) } : null,
      { label: 'New reminder', icon: ICON.clock, run: () => openSoloSheet(null) },
    ]);
  }

  Object.assign(K, { renderSettings, renderBackups, pickBackup, modal, toast, hideCtx, showCtx, noteMenu, groupMenu, soloMenu, spaceMenu });
})();
