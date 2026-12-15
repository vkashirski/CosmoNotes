'use strict';
const { app, ipcMain, shell } = require('electron');
const { cleanListTabs, cleanPlaceColors, cleanListSort, cleanListSpots, cleanSideOrder, cleanSideOpen, cleanSideWidth, cleanSideNotes, cleanTipsOff, FONTS, CHECK_OPTS, OVERRIDE_KEYS, cleanColors, FX_EFFECTS, FX_FOLLOWERS, FX_AMOUNTS, cleanFxOpacity, resetPatch, cleanRemindSound, cleanVolume } = require('../store');
const EVENING = require('../src/evening');
const { PAPER } = require('./constants');
const { broadcastSettings, spellLanguages } = require('./settings');
const { notifyList } = require('./list-notify');
const { placedByHand } = require('./move-history');
const { LIST_THEMES, paintListFrame } = require('./list-window');
const { buildTray, setStartup } = require('./tray');
const { pushLook, seenTags } = require('./list-visibility');
const { applyClickThroughAll } = require('./note-state');
const { pushEvening } = require('./evening');
const { panicNow, pauseShortcut, syncShortcut, validKey } = require('./panic');
const { S } = require('./state');

function registerSettingsIpc() {
  ipcMain.handle('settings:set', (e, patch) => {
    patch = patch || {};
    if ('startWithWindows' in patch) setStartup(patch.startWithWindows);
    // 1.1.15: new notes pick at random from a list of colours. The old single colour (or "random") still works.
    let colors = null;
    if (Array.isArray(patch.defaultColors)) colors = patch.defaultColors;
    else if (patch.defaultColor === 'random') colors = ['yellow', 'pink', 'green', 'blue', 'purple', 'orange', 'mint'];
    else if (typeof patch.defaultColor === 'string' && PAPER[patch.defaultColor]) colors = [patch.defaultColor];
    if (colors) {
      S.store.settings.defaultColors = cleanColors(colors.filter((c) => PAPER[c]), S.store.settings.defaultColors?.[0]);
      S.store.settings.defaultColor = S.store.settings.defaultColors[0];
    }
    if (['s', 'm', 'l', 'xl', 'xxl'].includes(patch.listSize)) S.store.settings.listSize = patch.listSize;
    if (LIST_THEMES[patch.listTheme]) { S.store.settings.listTheme = patch.listTheme; paintListFrame(); }
    if (['tabs', 'sidebar'].includes(patch.listView)) S.store.settings.listView = patch.listView; // 1.4.44: Settings → General → Layout
    if (FONTS.includes(patch.defaultFont)) S.store.settings.defaultFont = patch.defaultFont;
    if (Number.isFinite(Number(patch.defaultOpacity)) && patch.defaultOpacity !== null && patch.defaultOpacity !== '') {
      S.store.settings.defaultOpacity = Math.min(1, Math.max(0.25, Math.round(Number(patch.defaultOpacity) * 20) / 20));
    }
    if ('defaultSolidOnHover' in patch) S.store.settings.defaultSolidOnHover = !!patch.defaultSolidOnHover;
    if ('newColorNoRepeat' in patch) S.store.settings.newColorNoRepeat = !!patch.newColorNoRepeat;
    // 1.1.16: effects for all notes
    let fxChanged = false;
    if (patch.fxEffect === 'none' || FX_EFFECTS.includes(patch.fxEffect)) { S.store.settings.fxEffect = patch.fxEffect; fxChanged = true; }
    if (patch.fxFollower === 'none' || FX_FOLLOWERS.includes(patch.fxFollower)) { S.store.settings.fxFollower = patch.fxFollower; fxChanged = true; }
    if (FX_AMOUNTS.includes(patch.fxEffectAmount)) { S.store.settings.fxEffectAmount = patch.fxEffectAmount; fxChanged = true; }
    if (FX_AMOUNTS.includes(patch.fxFollowerAmount)) { S.store.settings.fxFollowerAmount = patch.fxFollowerAmount; fxChanged = true; }
    // 1.1.17: opacity of the background / the mouse follower (10 % – 100 %)
    for (const k of ['fxEffectOpacity', 'fxFollowerOpacity']) {
      const v = cleanFxOpacity(patch[k]);
      if (v !== null) { S.store.settings[k] = v; fxChanged = true; }
    }
    if ('fxForceAll' in patch) { S.store.settings.fxForceAll = !!patch.fxForceAll; fxChanged = true; }
    if ('fxInteract' in patch) { S.store.settings.fxInteract = !!patch.fxInteract; fxChanged = true; } // 1.1.21
    if ('fxPaused' in patch) { S.store.settings.fxPaused = !!patch.fxPaused; fxChanged = true; buildTray(); }
    if ('spellCheck' in patch) S.store.settings.spellCheck = !!patch.spellCheck;
    if ('spellCyrillic' in patch) { S.store.settings.spellCyrillic = !!patch.spellCyrillic; spellLanguages(); }
    // 1.3.19: Settings → Checklists
    const checkKeys = Object.values(CHECK_OPTS).filter((k) => k in patch);
    for (const k of checkKeys) S.store.settings[k] = !!patch[k];
    // 1.3.27: evening colours (src/evening.js) and the panic button (main/panic.js)
    let eveChanged = false;
    if ('eveOn' in patch) { S.store.settings.eveOn = !!patch.eveOn; eveChanged = true; }
    for (const k of ['eveFrom', 'eveTo']) {
      const v = EVENING.cleanTime(patch[k], null);
      if (v !== null) { S.store.settings[k] = v; eveChanged = true; }
    }
    let panicChanged = false;
    if ('panicOn' in patch) { S.store.settings.panicOn = !!patch.panicOn; panicChanged = true; }
    if (typeof patch.panicKey === 'string' && (patch.panicKey === '' || validKey(patch.panicKey))) { S.store.settings.panicKey = patch.panicKey; panicChanged = true; }
    // 1.3.34: the click-through button (off: every click-through note takes the mouse again; each keeps its choice)
    const ctChanged = 'clickThroughOn' in patch;
    if (ctChanged) S.store.settings.clickThroughOn = !!patch.clickThroughOn;
    if ('updateCheck' in patch) S.store.settings.updateCheck = !!patch.updateCheck; // 1.4.0: main/ipc-update.js
    // 1.4.1: Settings → Reminders (main/reminders.js): the sound, how loud, and whether hidden notes show in the list
    const remindChanged = ['remindSound', 'remindVolume', 'remindSeconds', 'remindAutoNext', 'remindHide'].some((k) => k in patch);
    if ('remindSound' in patch) S.store.settings.remindSound = cleanRemindSound(patch.remindSound);
    if ('remindVolume' in patch) S.store.settings.remindVolume = cleanVolume(patch.remindVolume);
    if ('remindShowHidden' in patch) S.store.settings.remindShowHidden = !!patch.remindShowHidden;
    if ('remindSeconds' in patch) S.store.settings.remindSeconds = !!patch.remindSeconds; // 1.4.19: the panel's seconds
    if ('remindAutoNext' in patch) S.store.settings.remindAutoNext = !!patch.remindAutoNext; // 1.4.20: on to the next box
    if ('remindHide' in patch) S.store.settings.remindHide = !!patch.remindHide; // 1.4.20: the panel offers hiding
    if ('tagAny' in patch) S.store.settings.tagAny = !!patch.tagAny; // 1.4.10: the list's tag filter, All / Any
    // the list's tabs: the order, the groups pinned as tabs, Locked shown or not (store.js cleanListTabs)
    if (Array.isArray(patch.listTabs)) S.store.settings.listTabs = cleanListTabs(patch.listTabs, (id) => S.store.groups.has(id));
    if (patch.placeColors && typeof patch.placeColors === 'object') S.store.settings.placeColors = cleanPlaceColors(patch.placeColors); // 1.5.20: All notes' and Reminders' colour
    // 1.4.45: the sidebar's order (each section by itself), its open groups and its width (store.js cleanSideOrder…). Its
    // tags: only those the list may see now (seenTags), so no tag of a hidden note is written down because of it
    if (patch.sideOrder && typeof patch.sideOrder === 'object') {
      const seen = seenTags();
      const o = cleanSideOrder(patch.sideOrder, (id) => S.store.groups.has(id));
      S.store.settings.sideOrder = { ...o, tags: o.tags.filter((t) => seen.has(t)) };
    }
    if (Array.isArray(patch.sideOpen)) S.store.settings.sideOpen = cleanSideOpen(patch.sideOpen, (id) => S.store.groups.has(id));
    if ('sideWidth' in patch) S.store.settings.sideWidth = cleanSideWidth(patch.sideWidth);
    // 1.4.80: the notes added to the sidebar, in their order there. Only the list's own line changes, never a note, so a note
    // its lock hides can be in it too (its row shows what its card shows)
    if (Array.isArray(patch.sideNotes)) S.store.settings.sideNotes = cleanSideNotes(patch.sideNotes, (id) => !!S.store.get(id));
    // 1.4.90: tips turned off for good (Don't show again), and the favourites shown in the sidebar. Only the list's own lines
    if (Array.isArray(patch.tipsOff)) S.store.settings.tipsOff = cleanTipsOff(patch.tipsOff);
    if ('sideFavs' in patch) S.store.settings.sideFavs = !!patch.sideFavs;
    // 1.4.82: where the cards sit with sorting off. A patch holds whole places ('top' or a group id): each one replaces
    // that place's spots. Only the list's own line changes, never a note or group. `spotsByHand`: a card was dropped there
    // (not the list keeping a new card's spot), so Undo of an older move leaves it (main/move-history.js)
    if (patch.listSpots && typeof patch.listSpots === 'object') {
      const has = (k) => (k[0] === 'n' ? !!S.store.get(k.slice(2)) : S.store.groups.has(k.slice(2)));
      const got = cleanListSpots(patch.listSpots, has, (id) => S.store.groups.has(id));
      const all = { ...(S.store.settings.listSpots || {}) };
      for (const place of Object.keys(patch.listSpots)) { if (got[place]) all[place] = got[place]; else delete all[place]; }
      if (patch.spotsByHand) placedByHand(S.store.settings.listSpots, got);
      S.store.settings.listSpots = all;
    }
    if (patch.listSort && typeof patch.listSort === 'object') S.store.settings.listSort = cleanListSort(patch.listSort, S.store.settings.listSort);
    S.store.saveSettings();
    if (panicChanged) { syncShortcut(); buildTray(); }
    if (eveChanged) pushEvening(true);
    if (ctChanged) applyClickThroughAll();
    if ('spellCheck' in patch || 'spellCyrillic' in patch || 'listTheme' in patch || fxChanged || checkKeys.length || eveChanged || panicChanged || ctChanged || remindChanged) broadcastSettings();
    // The list already shows a new sort order itself; telling it again made it redraw twice.
    const onlySort = Object.keys(patch).every((k) => k === 'listSort' || k === 'listSize' || k === 'listTheme' || k === 'tagAny' || k === 'listTabs' || k === 'placeColors' || k === 'listView' || k === 'sideOrder' || k === 'sideOpen' || k === 'sideWidth' || k === 'sideNotes' || k === 'listSpots' || k === 'spotsByHand' || k === 'tipsOff' || k === 'sideFavs');
    if (!onlySort) notifyList();
    return true;
  });

  // 1.3.27: Settings → "Use on all notes" (one setting) or "Reset notes…" (several): every note (not in the Bin) with its own
  // value of these gets the one in Settings (store.js OVERRIDES says what that means for each). Open windows change at once.
  ipcMain.handle('settings:reapply', (e, keys = []) => {
    keys = [].concat(keys).filter((k) => OVERRIDE_KEYS.includes(k));
    let count = 0;
    for (const n of S.store.all()) {
      if (n.deletedAt) continue;
      const patch = resetPatch(n, S.store.settings, keys);
      if (!Object.keys(patch).length) continue;
      S.store.update(n.id, patch); // not an edit: "last edited" stays the same
      pushLook(n.id);
      count++;
    }
    if (count) notifyList();
    return count;
  });
  // 1.3.27: the panic button (a note's top bar), and Settings waiting for a new shortcut (the old one must not fire meanwhile)
  ipcMain.handle('panic:now', () => panicNow());
  ipcMain.handle('panic:capture', (e, on) => { pauseShortcut(on); notifyList(); });

  ipcMain.handle('backups:list', () => S.store.listBackups());
  ipcMain.handle('backups:now', () => { S.store.backupNow(); return S.store.listBackups(); });
  // 1.4.55: { notes, reminders }: the notes that came back (in their new group), and the reminders of their own (as past)
  ipcMain.handle('backups:restore', async (e, name) => {
    const notes = S.store.restoreBackup(name);
    const reminders = S.store.restoreSolos(name);
    notifyList();
    return { notes, reminders };
  });
  ipcMain.handle('backups:open-folder', () => shell.openPath(S.store.backupDir));
  ipcMain.handle('data:open-folder', () => shell.openPath(S.store.root));
  // 1.4.38: the PC's region format (Windows: Settings > Time & language > Region), for a typed date in the reminders
  ipcMain.handle('app:locale', () => { try { return app.getSystemLocale() || ''; } catch { return ''; } });
}

module.exports = { registerSettingsIpc };
