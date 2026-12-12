'use strict';
// Settings and Edit design in the notes list, in a real browser (tests/helpers/list-ui.js): 1.4.25: the sidebar of sections
// (one at a time, wide / slim, Up / Down), search across them, the window colour,
// new notes' colours (several = one at random, never none), font, see-through and switches, effects for all notes and the
// pause button, changing the password; right-click → Edit design… (title as you type, colour, see-through, its own
// effect; three tabs), Enter / Escape / outside click close it, and a change made elsewhere shows in it. About: the version
// and date, the feature list, no version history (1.1.41). Settings scrolls smoothly: a solid background that moves with
// the page, nothing reacts to the mouse while it scrolls, and Ctrl + wheel only changes card sizes outside it (1.1.43).
// 1.3.27: Evening colours (switch, times, the shades), the panic button and its shortcut (press keys: a letter alone is
// refused; quick picks; another app has it; none), "Use on all notes" under a setting and "Reset notes…" (General).
// 1.3.34: the click-through switch, and right-click → Turn off click-through on a card.
// 1.4.0: About → updates: Check, the dot, Install asks first, the switch, the tray's line opens it.
// 1.4.34: Feedback (above About): the two choices first, then a locked form (Cancel asks), the draft kept, a pasted picture, Send's words and its countdown.
const assert = require('assert');
const fs = require('fs');
const http = require('http');
const path = require('path');

(async () => {
  let A;
  const ui = await require('./helpers/list-ui')(async (s) => {
    await s.password('pw1234');
    A = await s.note({ title: 'Plan', html: '<div>the plan</div>', color: 'yellow' });
  });
  const { page } = ui;
  const settings = async () => (await ui.get()).settings;
  const note = async (id) => (await ui.get()).notes.find((n) => n.id === id);

  // ---- Settings (1.4.25, the owner's pick): a sidebar of sections, one shown at a time; General first
  await ui.tab('settings');
  const navs = await page.$$eval('#setNav [data-sec]', (bs) => bs.map((b) => b.dataset.sec));
  assert.deepEqual(navs, ['general', 'notes', 'look', 'writing', 'reminders', 'privacy', 'yournotes', 'feedback', 'about', 'dev'], `the sections (${navs})`);
  const secs = await page.$$eval('#viewSettings .setsec', (xs) => xs.map((x) => x.dataset.sec));
  assert.deepEqual(secs, navs, 'one section for each sidebar button, in the same order');
  assert.equal(await ui.count('#viewSettings .panel:not(.setsec > .panel)'), 0, 'every panel is in a section');
  const secShown = () => page.$$eval('#viewSettings .setsec', (xs) => xs.filter((x) => getComputedStyle(x).display !== 'none').map((x) => x.dataset.sec));
  assert.deepEqual(await secShown(), ['general'], 'General shows first, alone');
  assert.equal(await page.getAttribute('#setNav [data-sec="general"]', 'aria-current'), 'true', 'and is the current one');
  assert.ok(await ui.visible('#sStartup') && !(await ui.visible('#sSpell')), 'its rows only');
  await ui.section('writing');
  assert.deepEqual(await secShown(), ['writing'], 'a click shows that section instead');
  assert.ok(await ui.visible('#sSpell') && !(await ui.visible('#sStartup')), 'with its rows');
  // 1.4.28 ("make toggles more clear"): a row's picked button is filled with ink, never the panel's own colour (Voice
  // to text's "Words appear" read as the other one picked), and an off switch has a rim
  const look = await page.evaluate(() => {
    const on = document.querySelector('#sttWhen button.on') || document.querySelector('#sttWhen button');
    on.classList.add('on');
    const bg = (x) => getComputedStyle(x).backgroundColor;
    const i = document.querySelector('#sSpell + i');
    return { on: bg(on), panel: bg(on.closest('.panel')), rim: getComputedStyle(i).boxShadow };
  });
  assert.notEqual(look.on, look.panel, `the picked button stands out from its panel (${look.on})`);
  assert.ok(/inset/.test(look.rim) || (await page.isChecked('#sSpell')), `an off switch has a rim (${look.rim})`);
  assert.equal(await ui.count('#setNav [aria-current]'), 1, 'one current section');
  // 1.4.28 (the owner's wish): the version line sits at the bottom of the sidebar, under the sections, on every one
  assert.ok(await ui.visible('#setNav > .setfoot:last-child > .version:last-child') && /Made with love/.test(await ui.text('#version')), 'the version line under the sections');
  // 1.4.89: Dev, at the very bottom right above the version line, shows only in dev mode (a dev-secret.json)
  assert.ok(!(await ui.visible('#setNav [data-sec="dev"]')), 'no dev-secret.json: no Dev in the sidebar');
  assert.equal(await page.$eval('#setNav [data-sec="dev"]', (b) => b.nextElementSibling.id), 'version', 'Dev sits right above the version line');
  await ui.click('#setNav [data-sec="general"]');
  await page.evaluate(() => window.COSMO_LIST_KIT.showSection('dev'));
  assert.deepEqual(await secShown(), ['general'], 'and Dev can\'t be shown');
  await ui.section('writing');
  assert.equal(await ui.count('.setsec #version'), 0, 'not in About any more');
  // 1.4.28: "New notes" is "Notes", and click-through moved there from General
  assert.equal((await ui.text('#setNav [data-sec="notes"] .lw')).trim(), 'Notes', 'the section is called Notes');
  assert.equal(await ui.count('.setsec[data-sec="notes"] #sClickThrough'), 1, 'click-through is under Notes');
  assert.equal(await ui.count('.setsec[data-sec="general"] #sClickThrough'), 0, 'not under General');
  await page.focus('#setNav [data-sec="writing"]'); await ui.key('ArrowDown');
  assert.deepEqual(await secShown(), ['reminders'], 'Down in the sidebar: the next section');
  await ui.key('ArrowUp'); await ui.key('ArrowUp');
  assert.deepEqual(await secShown(), ['look'], 'Up: the one above');
  await ui.tab('notes'); await ui.tab('settings');
  assert.deepEqual(await secShown(), ['look'], 'coming back to Settings keeps the section');
  // wide window: the names, the search above them; narrow (under 560 px): a slim rail with short names
  const navW = () => page.$eval('#setNav', (n) => n.getBoundingClientRect().width);
  assert.ok(await navW() > 150, 'wide: the sidebar has room for the names');
  assert.ok(await ui.visible('#setNav [data-sec="look"] .lw') && !(await ui.visible('#setNav [data-sec="look"] .ls')), 'the long name');
  const above = await page.evaluate(() => document.querySelector('.setsearch').getBoundingClientRect().bottom <= document.querySelector('#setNav').getBoundingClientRect().top + 1);
  assert.ok(above, 'the search is above the sidebar');
  await page.setViewportSize({ width: 420, height: 640 }); await ui.settle();
  assert.ok(await navW() < 80, `narrow: a slim rail (${await navW()} px)`);
  assert.ok(await ui.visible('#setNav [data-sec="look"] .ls') && !(await ui.visible('#setNav [data-sec="look"] .lw')), 'with short names');
  const beside = await page.evaluate(() => document.querySelector('.setsearch').getBoundingClientRect().left >= document.querySelector('#setNav').getBoundingClientRect().right);
  assert.ok(beside, 'and the search beside it, over the section');
  const fits = await page.evaluate(() => document.querySelector('#viewSettings').scrollWidth <= document.querySelector('#viewSettings').clientWidth);
  assert.ok(fits, 'nothing runs over sideways at 420 px');
  await page.setViewportSize({ width: 1100, height: 800 }); await ui.settle();

  // ---- search in Settings (1.3.35): the matching panels of every section, under their section's name
  const shown = () => page.evaluate(() => [...document.querySelectorAll('#viewSettings .panel:not(.unfound) h3')].filter((h) => h.offsetParent).map((h) => h.textContent.trim()));
  await ui.type('#sq', 'evening');
  assert.deepEqual(await shown(), ['Evening colours'], '“evening” shows only Evening colours');
  assert.ok(await ui.visible('#sEve'), 'its rows show');
  assert.ok(await ui.visible('#sqClear') && !(await ui.visible('#sqNone')), 'a clear button, no “nothing found”');
  assert.deepEqual(await secShown(), ['look'], 'with its section’s name');
  assert.equal(await ui.count('#viewSettings.finding'), 1, 'no section is the current one while searching');
  await ui.type('#sq', 'EVENING  Colours');
  assert.deepEqual(await shown(), ['Evening colours'], 'any case, every word must match');
  await ui.type('#sq', 'ever');
  assert.ok(!(await shown()).includes('Colour'), 'a word must start with it (“never” is no match)');
  await ui.type('#sq', 'spell');
  assert.deepEqual(await shown(), ['Spelling'], 'the start of a word is enough');
  // 1.3.36: other names for a panel find it too (data-find), and every panel has some
  assert.equal(await ui.count('#viewSettings .panel:not([data-find])'), 0, 'every panel has search words');
  for (const [q, want] of [['dark mode', 'Start and theme'], ['startup', 'Start and theme'], ['dictation', 'Voice to text'], ['boss key', 'Panic button'],
    ['password', 'Locked notes'], ['todo', 'Checklists'], ['grammar', 'Spelling'], ['appdata', 'Where your notes live'], ['version', 'CosmoNotes'],
    ['volume', 'Sound'], ['snooze', 'Setting a reminder'], ['reset', 'Notes’ own settings']]) {
    await ui.type('#sq', q);
    assert.deepEqual(await shown(), [want], `“${q}” finds ${want}`);
  }
  await ui.type('#sq', 'transparent');
  assert.deepEqual(await shown(), ['Font and see-through', 'Click-through'], 'both under Notes (1.4.28: click-through moved there from General)');
  assert.deepEqual(await secShown(), ['notes'], 'under Notes');
  await ui.type('#sq', 'color');
  assert.deepEqual(await shown(), ['Start and theme', 'Colour', 'Evening colours'], 'a word can find panels in more than one section');
  assert.deepEqual(await secShown(), ['general', 'notes', 'look'], 'each under its section');
  await ui.type('#sq', 'everything');
  assert.deepEqual(await shown(), [], 'About’s feature list is not searched');
  assert.ok(await ui.visible('#sqNone'), '“No settings match.”');
  assert.deepEqual(await secShown(), [], 'and no section shows');
  await ui.click('#sqClear');
  assert.equal(await page.inputValue('#sq'), '', 'the clear button empties it');
  assert.equal(await ui.count('#viewSettings .panel.unfound, #viewSettings.finding'), 0, 'the search is gone');
  assert.deepEqual(await secShown(), ['look'], 'and the section shows again');
  await ui.type('#sq', 'backups');
  assert.deepEqual(await shown(), ['Backups'], 'Backups');
  await page.keyboard.press('Escape'); await ui.settle();
  assert.equal(await page.inputValue('#sq'), '', 'Escape clears it');
  assert.deepEqual(await secShown(), ['look'], 'and puts the section back');
  await ui.type('#sq', 'backups');
  await ui.section('privacy');
  assert.equal(await page.inputValue('#sq'), '', 'a click in the sidebar ends the search');
  assert.deepEqual(await secShown(), ['privacy'], 'and shows that section');
  await page.keyboard.press('Control+f'); await ui.settle();
  assert.ok(await page.evaluate(() => document.activeElement.id === 'sq' && !document.getElementById('viewSettings').hidden), 'Ctrl+F in Settings goes to its search');

  // ---- Voice to text (1.3.4): one model, named, with its download; no choice, no Test my computer
  await ui.section('writing');
  const vt = await ui.text('#sttModels');
  assert.ok(vt.includes('Uses Whisper small.en') && vt.includes('Not downloaded'), `says which model and that it isn't here (${vt})`);
  assert.equal(await ui.count('#sttModels button:has-text("Download")'), 1, 'a Download button');
  assert.equal(await ui.count('#sttUse, #sttTest, #sttTestInfo, #sttUsing'), 0, 'no model choice, no Test my computer');
  assert.ok(!/Standard|Best/.test(await ui.text('#sttPanel')), 'no Standard / Best');
  // "Words appear": while you talk / when you stop (not set: by the PC; no WebGPU here = when you stop)
  assert.equal(await ui.text('#sttWhen button.on'), 'When you stop', 'not set: the PC\'s pick shows');
  await ui.click('#sttWhen [data-v="live"]');
  assert.equal((await settings()).sttWhen, 'live', 'saved');
  assert.equal(await ui.text('#sttWhen button.on'), 'While you talk');
  assert.ok((await ui.text('#sttWhenInfo')).includes('lag'), 'on the processor: it can lag');
  // the hints
  assert.equal(await ui.text('#sttIntro'), 'In a note, open + Add and pick Voice to text, or right-click a voice recording and pick Transcribe.', 'one name everywhere, Transcribe in the same sentence');
  assert.ok(!/Speak to text/.test(await ui.text('#sttPanel')), 'no "Speak to text"');
  const src = await ui.text('#sttSource');
  assert.ok(src.includes('https://huggingface.co/onnx-community/whisper-small.en') && src.includes('never leaves this device'), `the model's page and "this device" (${src})`);
  assert.equal(await page.getAttribute('#sttSource a', 'href'), 'https://huggingface.co/onnx-community/whisper-small.en', 'a link to it');
  assert.ok((await ui.text('#sttTipWindows')).includes('Win + H'), 'Windows 11 voice typing and its keys');
  // the order (1.3.7): how to use it (and Transcribe) at the top, where it comes from under the model, Windows 11 last
  const order = await page.evaluate(() => [...document.querySelectorAll('#sttPanel > *')].map((e) => e.id || e.className));
  assert.deepEqual(order.slice(order.indexOf('sttIntro')), ['sttIntro', 'sttModels', 'sttSource', 'row col', 'sttTipWindows'], `the order (${order})`);

  // ---- the window's colour
  await ui.section('general');
  await ui.click('#sTheme [data-theme="night"], #sTheme button:has-text("Night")');
  assert.equal((await settings()).listTheme, 'night', 'saved');
  assert.equal(await page.getAttribute('body', 'data-theme'), 'night', 'and the window changes colour');

  // ---- new notes' colours
  await ui.section('notes');
  await ui.click('#sPickOne');
  const first = (await settings()).defaultColors;
  assert.equal(first.length, 1);
  await ui.click('#sColors .sw.on');
  assert.deepEqual((await settings()).defaultColors, first, 'the last colour can’t be taken away');
  assert.ok(/at least one colour/.test(await ui.text('#toast')), 'it says so');
  await ui.click('#sColors [data-color="sage"]');
  assert.deepEqual([...(await settings()).defaultColors].sort(), [...first, 'sage'].sort(), 'a click adds a colour');
  assert.equal(await ui.text('#sColorsCount'), '2 picked');
  await ui.click('#sColors [data-color="sage"]');
  assert.deepEqual((await settings()).defaultColors, first, 'and a second click takes it away');
  await ui.click('#sPickDark');
  assert.deepEqual([...(await settings()).defaultColors].sort(), ['charcoal', 'forest', 'midnight', 'night', 'plum'], 'Dark ones');
  await ui.click('#sPickAll'); assert.equal((await settings()).defaultColors.length, 17, 'All 17');
  await ui.click('#sPickLight'); assert.equal((await settings()).defaultColors.length, 12, 'Light ones: 12');
  await ui.click('#sPickOne'); assert.equal((await settings()).defaultColors.length, 1, 'Just one');
  // a new note gets it
  const only = (await settings()).defaultColors[0];
  const before = new Set((await ui.get()).notes.map((n) => n.id));
  await ui.key('Control+n');
  const made = (await ui.get()).notes.find((n) => !before.has(n.id));
  assert.equal(made.color, only, 'a new note gets the colour picked for new notes');
  assert.ok(await ui.visible('#viewSettings'), 'Ctrl+N doesn’t leave Settings');

  // ---- font, see-through, switches
  await ui.click('#sFont button[data-font="medieval"]');
  assert.equal((await settings()).defaultFont, 'medieval', 'the Medieval font for new notes');
  const had = new Set((await ui.get()).notes.map((n) => n.id));
  await ui.key('Control+n');
  assert.equal((await ui.get()).notes.find((n) => !had.has(n.id)).font, 'medieval', 'a new note gets it');
  await ui.click('#sFont button[data-font="hand"]');
  assert.equal((await settings()).defaultFont, 'hand');
  assert.ok(await page.isVisible('#sFont button[data-font="hand"].on'), 'the picked font is marked');
  await ui.type('#sOpacity', '70');
  assert.equal((await settings()).defaultOpacity, 0.7, 'see-through for new notes');
  assert.equal(await ui.text('#sOpVal'), '70%');
  for (const [id, key] of [['#sStartup', 'startWithWindows'], ['#sSolidHover', 'defaultSolidOnHover'], ['#sNoRepeat', 'newColorNoRepeat'], ['#sSpell', 'spellCheck'],
    ['#sCheckDrag', 'checkDrag'], ['#sCheckSink', 'checkSink'], ['#sCheckFixed', 'checkFixed']]) { // 1.3.19: Checklists
    assert.equal(await page.isChecked(id), !!(await settings())[key], `${id} shows ${key}`);
    const was = !!(await settings())[key];
    await ui.check(id);
    assert.equal(!!(await settings())[key], !was, `${id} switches ${key}`);
  }

  // ---- effects for all notes, and the pause button
  await ui.section('look');
  await ui.click('#sFxChoose');
  assert.ok(await ui.visible('#fxSheet'));
  const fx = await page.getAttribute('#fxAllEffects button >> nth=2', 'data-v');
  await ui.click(`#fxAllEffects button[data-v="${fx}"]`);
  assert.equal((await settings()).fxEffect, fx, 'a background for all notes');
  await ui.click('#fxAllEAmt button[data-a="high"], #fxAllEAmt button >> nth=2');
  assert.ok((await settings()).fxEffectAmount, 'how much of it');
  await ui.check('#fxForceAll');
  assert.equal((await settings()).fxForceAll, true, '“use on every note”');
  await ui.key('Escape');
  assert.ok(!(await ui.visible('#fxSheet')), 'Escape closes the effects pop-up');
  assert.ok((await ui.text('#sFxNow')).length > 0, 'Settings shows what is chosen');
  await ui.click('#btnFxPause');
  assert.equal((await settings()).fxPaused, true, 'the pause button pauses every effect');
  assert.equal(await page.getAttribute('#btnFxPause', 'aria-pressed'), 'true');
  await ui.click('#btnFxPause');
  assert.equal((await settings()).fxPaused, false, 'and plays them again');

  // ---- changing the password: the current one first, the rules, then saved
  await ui.section('privacy');
  await ui.click('#pwSave');
  assert.equal(await ui.modalTitle(), 'Change your password');
  assert.equal(await ui.count('#mInputs input'), 3, 'current, new, new again');
  await ui.modalOk(['wrong!', 'newpass', 'newpass']);
  assert.ok(await ui.modalOpen() && (await ui.text('#mErr')).length > 0, 'a wrong current password: refused');
  await ui.modalOk(['pw1234', 'newpass', 'newpasX']);
  assert.equal(await ui.text('#mErr'), "The two don't match.");
  await ui.modalOk(['pw1234', 'newpass', 'newpass']);
  assert.ok(!(await ui.modalOpen()) && /Password saved/.test(await ui.text('#toast')), 'saved');
  assert.equal((await ui.H['list:unlock-all']({}, 'newpass')).ok, true, 'main takes the new password');
  await ui.H['list:lock-all']({});

  // ---- Edit design
  await ui.tab('notes');
  await ui.menu(ui.noteKey(A), 'Note design…');
  assert.ok(await ui.visible('#editSheet'), 'right-click → Note design… opens the pop-up');
  assert.deepEqual(await page.$$eval('#editTabs [data-tab]', (x) => [...new Set(x.map((b) => b.dataset.tab))]), ['look', 'e', 'f'], 'three tabs: Colour, Background, Mouse (1.1.22)');
  assert.equal(await page.inputValue('#editTitle'), 'Plan');
  assert.ok(!(await ui.visible('#editFontRow')), 'no Font row for one note (1.2.2: only for several)');
  await ui.type('#editTitle', 'Big plan');
  assert.equal((await note(A)).title, 'Big plan', 'the title saves as you type');
  await ui.click('#editColors [data-color="lavender"]');
  assert.equal((await note(A)).color, 'lavender', 'the colour at once');
  assert.ok(await page.isVisible('#editColors [data-color="lavender"].on'));
  await ui.type('#editOpacity', '60');
  assert.equal((await note(A)).opacity, 0.6, 'see-through');
  assert.equal(await ui.text('#editOpVal'), '60%');
  await ui.click('#editTabs [data-tab="e"]');
  const own = await page.getAttribute('#editFxEffects button >> nth=3', 'data-v');
  await ui.click(`#editFxEffects button[data-v="${own}"]`);
  assert.equal((await note(A)).fx.e, own, 'its own background');
  // a change made elsewhere (here: main, like the note's own window would) shows in the open pop-up
  await ui.H['list:edit']({}, A, { color: 'mint' }); await ui.settle(); await ui.settle();
  await ui.click('#editTabs [data-tab="look"]');
  assert.ok(await page.isVisible('#editColors [data-color="mint"].on'), 'a colour changed elsewhere shows here');
  await page.locator('#editTitle').dispatchEvent('keydown', { key: 'Enter' }); await ui.settle();
  assert.ok(!(await ui.visible('#editSheet')), 'Enter in the title closes it');
  await ui.menu(ui.noteKey(A), 'Note design…'); await ui.key('Escape');
  assert.ok(!(await ui.visible('#editSheet')), 'Escape closes it');
  await ui.menu(ui.noteKey(A), 'Note design…'); await ui.down('#editSheet');
  assert.ok(!(await ui.visible('#editSheet')), 'a click outside closes it');
  await ui.menu(ui.noteKey(A), 'Note design…'); await ui.click('#editOpen');
  assert.ok((await note(A)).open && !(await ui.visible('#editSheet')), '“Open note” opens it on the desktop');
  // ---- About: the version and the date, the feature list, no version history (1.1.41)
  await ui.section('about');
  await ui.tab('settings');
  const line = await ui.text('#aboutLine');
  assert.ok(/^Version [\d.]+ · Last updated /.test(line), `About says the version and the date (${line})`);
  assert.equal(await ui.count('#foldVersions'), 0, 'no Version history fold');
  assert.ok(await ui.count('#features .fgroup') >= 8, 'the feature list is there');
  // ---- 1.4.49: What's new (src/news.js; main's side: updates.test.js). This app is 1.0.0: no lines, no row
  assert.equal(await ui.count('#newsRow, #btnNews'), 0, 'About has no What’s new row: it only shows up by itself (1.4.59)');
  // after an update: every change since, no version numbers: the big features as a list, then two closed folds,
  // "Other updates" and "Bug fixes" (numbered; one: "Fixed a bug"); a version with nothing to see adds nothing
  await page.evaluate(() => window.COSMO_NEWS.NEWS.unshift(
    { v: '9.0.3', items: [] },
    { v: '9.0.2', items: ['Notes can be pink.'], fixes: ['Pinning works again.'] },
    { v: '9.0.1', items: ['Reminders can repeat.'], other: ['Cards are rounder.'], fixes: ['Sizes stay as you set them.'] }));
  require('../main/ipc-update').showNews('9.0.0', '9.0.3');
  await ui.settle(100);
  assert.equal(await ui.modalTitle(), 'What’s new', 'after an update it opens by itself');
  assert.equal(await ui.text('#mText'), 'CosmoNotes has been updated.');
  assert.deepEqual(await page.$$eval('#mInputs .news > .fgroup li', (xs) => xs.map((x) => x.textContent)), ['Notes can be pink.', 'Reminders can repeat.'], 'skipped versions: one list, newest first');
  assert.equal(await ui.count('#mInputs .news h5'), 0, 'no version headings');
  assert.ok(!/\d+\.\d+\.\d+/.test(await ui.text('#mbox')), 'no version numbers');
  assert.deepEqual(await page.$$eval('#mInputs .news details', (xs) => xs.map((x) => [x.className, x.querySelector('summary').textContent, x.open])),
    [['fold nother', 'Other updates', false], ['fold nfix', 'Bug fixes', false]], 'then Other updates and Bug fixes, folded');
  assert.equal(await ui.count('#mInputs .news .nfix ol li'), 2, 'numbered');
  assert.equal(await ui.visible('#mCancel'), false, 'only Got it');
  await ui.modalOk();
  require('../main/ipc-update').showNews('9.0.1', '9.0.2');
  await ui.settle(100);
  assert.equal(await ui.text('#mInputs .news .nfix summary'), 'Fixed a bug', 'one fix: no number');
  assert.equal(await ui.count('#mInputs .news .nother'), 0, 'no other changes: no Other updates fold');
  assert.equal(await ui.count('#mInputs .news .nfix ol'), 0);
  await ui.modalOk();
  await page.evaluate(() => window.COSMO_NEWS.NEWS.unshift({ v: '9.0.4', items: [], other: ['Cards are rounder.'] }));
  require('../main/ipc-update').showNews('9.0.3', '9.0.4');
  await ui.settle(100);
  assert.equal(await ui.text('#mInputs .news .nother summary'), 'Small updates', 'no big feature: Small updates');
  await page.evaluate(() => window.COSMO_NEWS.NEWS.shift());
  await ui.modalOk();
  require('../main/ipc-update').showNews('9.0.2', '9.0.3');
  await ui.settle(100);
  assert.ok(!(await ui.visible('#modal')), 'only a version with nothing to see: no pop-up');
  await page.evaluate(() => window.COSMO_NEWS.NEWS.splice(0, 3));
  require('../main/ipc-update').showNews('1.4.47', '1.4.47');
  await ui.settle(100);
  assert.ok(!(await ui.visible('#modal')), 'nothing new: no pop-up');
  // ---- 1.4.0: About → updates, against a local server playing GitHub Releases (main's side: updates.test.js)
  const U = require('../main/updater');
  const exe = require('crypto').randomBytes(1100000);
  const sha = require('crypto').createHash('sha512').update(exe).digest('base64');
  const yml = `version: 9.9.9\nfiles:\n  - url: CosmoNotes-Setup-9.9.9.exe\n    sha512: ${sha}\n    size: ${exe.length}\npath: CosmoNotes-Setup-9.9.9.exe\nsha512: ${sha}\n`;
  let down = false; // 1.4.93: GitHub answers 503
  const server = require('http').createServer((req, res) => { res.writeHead(down ? 503 : 200); res.end(down ? '' : req.url.endsWith('.yml') ? yml : exe); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  U.setPlace({ base: `http://127.0.0.1:${server.address().port}`, dir: require('path').join(require('os').tmpdir(), `cosmo-upd-${process.pid}`) });
  assert.equal(await ui.text('#updBtns'), 'Check for updates', 'nothing known yet: a Check button');
  assert.equal(await ui.count('body.hasupd'), 0, 'no dot');
  assert.ok(await page.$eval('#updWhy', (e) => e.hidden), 'no reason while nothing failed');
  // 1.4.93: a check that fails says why, with the time and what the network said
  down = true;
  await ui.click('#updBtns button');
  await ui.settle(200);
  assert.equal(await ui.text('#updLine'), 'Couldn’t check for updates. GitHub answered with code 503.', 'why it failed');
  assert.ok(await page.$eval('#updWhy', (e) => !e.hidden), 'the details under it');
  assert.match(await ui.text('#updWhy'), /^Tried at \d\d?:\d\d.* · latest\.yml: 503$/, 'when, and what came back');
  assert.equal(await ui.text('#updBtns'), 'Try again');
  assert.ok(await page.$eval('#updPop', (e) => e.hidden), 'no pop-up for a failed check');
  down = false;
  assert.ok(await page.isChecked('#sUpdateCheck'), 'Check for updates (by itself): on');
  await ui.check('#sUpdateCheck');
  assert.equal((await settings()).updateCheck, false, 'the switch turns it off');
  await ui.check('#sUpdateCheck');
  await ui.click('#updBtns button');
  await ui.settle(200);
  assert.equal(await ui.text('#updLine'), 'Version 9.9.9 is ready.');
  assert.equal(await ui.text('#updBtns'), 'Install');
  assert.ok(await page.$eval('#updWhy', (e) => e.hidden), 'the reason goes once a check gets an answer');
  // the dot: one class on <body> (1.4.93), drawn by CSS on every Settings button
  const dot = (sel) => page.$eval(sel, (el) => getComputedStyle(el, '::after').content !== 'none');
  assert.equal(await ui.count('body.hasupd'), 1);
  assert.ok(await dot('.tab[data-tab="settings"]'), 'a dot on the Settings tab');
  assert.ok(await dot('.abouthead h3'), 'and on About');
  assert.ok(await dot('#setNav [data-sec="about"]'), 'and on About in Settings’ list (1.4.25)');
  await ui.H['settings:set']({}, { listView: 'sidebar' });
  await page.evaluate(() => window.dispatchEvent(new Event('focus'))); await ui.settle();
  assert.ok(await dot('#sideFoot .sitem[data-side="settings"] .si'), 'and on Settings in the Sidebar view (1.4.93: it had none)');
  await ui.H['settings:set']({}, { listView: 'tabs' });
  await page.evaluate(() => window.dispatchEvent(new Event('focus'))); await ui.settle();
  // 1.4.93: and a small pop-up at the bottom of the cards; Later hides it for this version
  await ui.tab('notes');
  assert.ok(await ui.visible('#updPop'), 'a pop-up in the notes');
  assert.equal(await ui.text('#updPop p'), 'A new version of CosmoNotes is ready.');
  await ui.click('#updPopLater');
  assert.ok(!(await ui.visible('#updPop')), 'Later: gone');
  await ui.H['update:check']();
  await ui.settle(200);
  assert.ok(!(await ui.visible('#updPop')), 'and stays gone for the same version');
  await ui.tab('settings');
  await ui.section('about');
  await ui.click('#updBtns button');
  assert.equal(await ui.modalTitle(), 'Install the update?', 'Install asks first');
  await ui.modalCancel();
  assert.equal(await ui.text('#updLine'), 'Version 9.9.9 is ready.', 'Cancel: nothing happens');
  await ui.click('#updBtns button'); await ui.modalOk();
  assert.match(await ui.text('#toast'), /installed app/, 'npm start: it says updates are for the installed app');
  // the tray's "Update to …": the list goes to Settings, at the updates
  await ui.section('general');
  await ui.type('#sq', 'spell');
  await ui.tab('notes');
  require('../main/ipc-update').showUpdate();
  await ui.settle(100);
  assert.ok(await ui.visible('#updRow'), 'Settings is open at About’s updates');
  assert.equal(await page.getAttribute('#setNav [data-sec="about"]', 'aria-current'), 'true', 'About is the section shown (1.4.25)');
  assert.equal(await page.inputValue('#sq'), '', 'a search left in Settings is cleared');
  server.close();
  await ui.tab('notes');

  // ---- 1.3.27: Evening colours
  await ui.section('look');
  assert.deepEqual([await page.inputValue('#sEveFrom'), await page.inputValue('#sEveTo')], ['19:00', '07:00'], '19:00 to 07:00');
  await ui.check('#sEve');
  assert.equal((await settings()).eveOn, true, 'turned on');
  await ui.type('#sEveFrom', '20:30');
  assert.equal((await settings()).eveFrom, 20 * 60 + 30, 'a new evening time');
  assert.equal(await ui.count('#sEveStrip i'), 12, 'each light paper, by day and by evening');
  await ui.check('#sEve');

  // ---- 1.3.27: the panic button and its shortcut (no shortcut until one is set)
  await ui.section('privacy');
  const GS = ui.E.globalShortcut;
  assert.ok(!(await ui.visible('#sPanicKeyRow')), 'no shortcut row while it is off');
  await ui.check('#sPanic');
  assert.equal((await settings()).panicOn, true);
  assert.equal(await ui.text('#sPanicKeyNow'), 'None', 'no shortcut yet');
  assert.ok((await ui.text('#sPanicHint')).includes('Alt+Z or F8'), 'it suggests Alt+Z and F8');
  await ui.click('#sPanicKey');
  assert.ok((await ui.text('#sPanicKey')).includes('Press the keys'), 'waiting for keys');
  await page.keyboard.press('KeyZ'); await ui.settle();
  assert.ok((await ui.text('#sPanicHint')).includes('Ctrl or Alt'), 'a letter alone is refused');
  assert.equal((await settings()).panicKey, '');
  await page.keyboard.press('Alt+KeyZ'); await ui.settle();
  assert.equal((await settings()).panicKey, 'Alt+Z', 'Alt+Z is taken as the shortcut');
  assert.ok(GS.reg['Alt+Z'], 'and registered once Settings stops waiting');
  assert.equal(await ui.text('#sPanicKeyNow'), 'Alt+Z');
  await ui.click('#sPanicKeyRow [data-key="F8"]');
  assert.equal((await settings()).panicKey, 'F8', 'a quick pick');
  GS.taken.add('Alt+Z');
  await ui.click('#sPanicKeyRow [data-key="Alt+Z"]');
  assert.ok((await ui.text('#sPanicHint')).includes('Another app'), 'it says when another app has it');
  GS.taken.clear();
  await ui.click('#sPanicClear');
  assert.equal((await settings()).panicKey, '', 'no shortcut');
  assert.deepEqual(Object.keys(GS.reg), []);

  // ---- 1.3.34: click-through: the switch, and right-click → Turn off click-through on a card (only while it is on)
  await ui.section('general');
  const { S } = require('../main/state');
  assert.ok(!(await page.isChecked('#sClickThrough')), 'click-through starts off');
  await ui.check('#sClickThrough');
  assert.equal((await settings()).clickThroughOn, true);
  S.store.update(A, { pinned: true, clickThrough: true });
  await ui.H['list:apply']({}, [A], { color: 'yellow' }); // (tells the list)
  await ui.tab('notes');
  await ui.rclick(ui.noteKey(A));
  assert.ok((await ui.menuLabels()).includes('Turn off click-through'), 'right-click offers to turn it off');
  await ui.key('Escape');
  await ui.menu(ui.noteKey(A), 'Turn off click-through');
  assert.ok(!(await note(A)).clickThrough && (await note(A)).pinned, 'off, still pinned');
  await ui.rclick(ui.noteKey(A));
  assert.ok(!(await ui.menuLabels()).includes('Turn off click-through'), 'not offered when it is off');
  await ui.key('Escape');
  await ui.tab('settings');
  await ui.check('#sClickThrough');
  assert.equal((await settings()).clickThroughOn, false);

  // ---- 1.3.27: "Use on all notes" and "Reset notes…"
  await ui.H['settings:reapply'](null, Object.keys((await settings()).overrides)); // (earlier parts gave notes their own looks)
  await ui.settle();
  assert.equal(await ui.count('.reapply:not([hidden])'), 0, 'nothing to put back yet');
  assert.ok(await page.isDisabled('#sResetNotes'), 'Reset notes… has nothing to do');
  await ui.H['list:apply']({}, [A], { font: 'medieval' });
  S.store.update(A, { spell: true, panic: false });
  await ui.H['list:apply']({}, [A], { color: 'yellow' }); // (tells the list)
  await ui.settle();
  assert.equal(await ui.text('.reapply[data-o="font"] span'), '1 note uses its own.', 'under Font: one note has its own');
  assert.equal(await ui.text('.reapply[data-o="panic"] span'), '1 note stays open.', 'under the panic button: one stays open');
  await ui.click('.reapply[data-o="font"] button');
  assert.equal(await ui.modalTitle(), 'Use this on all notes?', 'it asks first');
  await ui.modalOk();
  assert.equal((await note(A)).font, (await settings()).defaultFont, 'the note gets the font set here');
  assert.ok(!(await ui.visible('.reapply[data-o="font"]')), 'and the line goes');
  assert.ok((await ui.text('#sOwnNow')).includes('2 settings'), 'General: two settings differ on some notes');
  await ui.click('#sResetNotes');
  assert.equal(await ui.count('#mInputs .resetlist input:checked'), 2, 'Reset notes…: one tick per setting, all ticked');
  await page.locator('#mInputs .resetlist input[data-o="panic"]').evaluate((x) => x.click());
  await ui.modalOk();
  assert.deepEqual([S.store.get(A).spell, S.store.get(A).panic], [null, false], 'only the ticked one is put back');
  await ui.check('#sPanic');
  await page.evaluate(() => { document.querySelector('#viewSettings').scrollTop = 0; });
  await ui.tab('notes');

  // ---- smooth scrolling in Settings (1.1.43)
  await ui.tab('settings');
  const bg = await page.evaluate(() => { const s = getComputedStyle(document.querySelector('#viewSettings')); return [s.backgroundColor, s.backgroundAttachment]; });
  assert.ok(/^rgb\(/.test(bg[0]), `Settings has a solid background colour (${bg[0]})`);
  assert.equal(bg[1], 'local, local', 'which scrolls with the page');
  // About with its feature list open is long enough to scroll
  await ui.section('about');
  await page.evaluate(() => { document.querySelector('#foldFeatures').open = true; });
  await ui.settle();
  const seen = await page.evaluate(() => new Promise((res) => {
    const v = document.querySelector('#viewSettings');
    v.addEventListener('scroll', () => requestAnimationFrame(() => {
      const during = v.classList.contains('scrolling');
      const hit = document.elementFromPoint(v.getBoundingClientRect().left + 40, v.getBoundingClientRect().top + 60);
      setTimeout(() => res({ during, hitView: hit === v, after: v.classList.contains('scrolling') }), 400);
    }), { once: true });
    v.scrollTop = 600;
    setTimeout(() => res({ timedOut: true }), 3000);
  }));
  assert.ok(!seen.timedOut, 'Settings scrolls (About with its feature list is long enough)');
  assert.ok(seen.during, 'Settings gets .scrolling while it scrolls');
  assert.ok(seen.hitView, 'and the mouse then reaches the view, not what is in it');
  assert.ok(!seen.after, '.scrolling goes away once it stops');
  // Ctrl + wheel over Settings changes nothing (and no page zoom: Electron never zooms by itself)
  const size = (await ui.get()).settings.listSize;
  await page.mouse.move(200, 400); await page.keyboard.down('Control'); await page.mouse.wheel(0, -120); await page.keyboard.up('Control'); await ui.settle(300);
  assert.equal((await ui.get()).settings.listSize, size, 'Ctrl + wheel in Settings leaves the card size alone');
  // Ctrl + wheel over the tabs still changes the card size (back in Notes)
  await ui.tab('notes');
  const box = await page.locator('.tabs').boundingBox();
  await page.mouse.move(box.x + 20, box.y + box.height / 2); await page.keyboard.down('Control'); await page.mouse.wheel(0, -120); await page.keyboard.up('Control'); await ui.settle(300);
  assert.notEqual((await ui.get()).settings.listSize, size, 'Ctrl + wheel over the tabs still changes the card size');

  // ---- 1.4.34: Feedback, with a stand-in relay (bits 0: any nonce solves it). Main sends; this checks the form.
  let relayAnswer = 503;
  let relayDelay = 0;
  let relayStatus = 'todo';
  const pictures = []; // PUT /picture bodies
  const posts = [];
  const relay = http.createServer(async (req, res) => {
    let raw = ''; for await (const c of req) raw += c;
    if (req.method === 'POST' && req.url === '/report') posts.push(JSON.parse(raw));
    if (req.method === 'PUT' && req.url.startsWith('/picture?')) { pictures.push(raw); res.writeHead(200); res.end('{"ok":true}'); return; }
    if (relayDelay) await new Promise((ok) => setTimeout(ok, relayDelay));
    const answer = req.url === '/status' ? { reports: [{ n: 7, status: relayStatus, version: '9.9.9' }] }
      : relayAnswer !== 200 ? { error: 'closed' } : req.url === '/challenge' ? { challenge: 'c', bits: 0 }
      : { ok: true, number: 7, ticket: 'tkt', uploads: (posts[posts.length - 1].pics || []).map((p, i) => ({ path: `reports/2026-11/x-${i + 1}.png`, ts: 1, token: 't' })) };
    res.writeHead(req.url === '/status' ? 200 : relayAnswer, { 'content-type': 'application/json' });
    res.end(JSON.stringify(answer));
  });
  await new Promise((ok) => relay.listen(0, '127.0.0.1', ok));
  require('../main/feedback').setRelay(`http://127.0.0.1:${relay.address().port}`);
  await ui.tab('settings');
  await ui.section('feedback');
  assert.equal(await ui.text('#viewSettings .setsec.on .sectitle'), 'Feedback');
  assert.equal(await ui.text('#setNav [data-sec="feedback"] .lw'), 'Feedback');
  // first only the two choices; picking one opens its form, with no way to switch inside it
  assert.equal(await ui.count('#fbPick .fbchoice'), 2);
  assert.ok(!(await ui.visible('#fbReports')), 'no reports sent yet: no "Your reports"');
  assert.ok(!(await ui.visible('#fbDev')), 'no dev-secret.json: no All reports');
  assert.equal(await ui.count('.setsec[data-sec="feedback"] #fbDev, #fbDevBtn'), 0, 'All reports are not in Feedback (1.4.89: Settings → Dev)');
  assert.ok(await ui.visible('#fbPick') && !(await ui.visible('#fbForm')), 'first only the two choices, no fields');
  await ui.click('#fbPick [data-kind="feature"]');
  assert.ok(!(await ui.visible('#fbPick')) && await ui.visible('#fbForm'), 'a choice opens its form');
  assert.equal(await ui.text('#fbKindName'), 'Request a feature');
  assert.equal(await ui.text('#fbTextName'), 'Your idea');
  assert.ok(!(await ui.visible('#fbExpectRow')), 'a feature request: no "What did you expect?"');
  assert.equal(await ui.count('#fbForm [data-kind]'), 0, 'no switching to the other kind inside the form');
  await ui.click('#fbCancel'); // nothing typed: straight back
  assert.ok(await ui.visible('#fbPick') && !(await ui.visible('#fbForm')), 'Cancel with nothing typed goes back');
  await ui.click('#fbPick [data-kind="bug"]');
  assert.equal(await ui.text('#fbKindName'), 'Report a bug');
  assert.ok(await ui.visible('#fbExpectRow'), 'a bug report asks what they expected');
  assert.equal(await ui.text('#fbTextName'), 'What happened?');
  await ui.type('#fbTitle', 'Throwaway');
  await ui.click('#fbCancel');
  assert.equal(await ui.modalTitle(), 'Discard this report?', 'Cancel asks once something is typed');
  await ui.modalCancel();
  assert.equal(await page.inputValue('#fbTitle'), 'Throwaway', 'kept when not discarded');
  await ui.click('#fbCancel');
  await ui.modalOk();
  assert.ok(await ui.visible('#fbPick'), 'discarded: back to the choices');
  await ui.click('#fbPick [data-kind="bug"]');
  assert.equal(await page.inputValue('#fbTitle'), '', 'the discarded words are gone');
  assert.match(await ui.text('#fbDetails'), /^CosmoNotes .+ · Windows /, 'the app details that would go');
  await ui.click('#fbSend');
  assert.equal(await ui.text('#fbLine'), 'Add a title, and a few words or a picture.');
  await ui.type('#fbTitle', 'Pin falls off');
  await ui.click('#fbSend');
  assert.equal(await ui.text('#fbLine'), 'Add a title, and a few words or a picture.', 'a title alone isn’t enough');
  // no words this time: the picture says it all (sent below)
  // a picture pasted while Feedback shows (a PNG's header: the fake Electron reads its size from it)
  await page.evaluate(() => {
    const b = new Uint8Array(33); b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]); b.set([0, 0, 1, 0x90, 0, 0, 1, 0x2c], 16); // 400 × 300
    const dt = new DataTransfer(); dt.items.add(new File([b], 'shot.png', { type: 'image/png' }));
    document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  });
  await ui.settle(300);
  assert.equal(await ui.count('#fbPics .fbpic img'), 1, 'a pasted picture shows');
  await ui.settle(800); // the draft is saved half a second after typing stops
  const draft = JSON.parse(fs.readFileSync(path.join(require('./helpers/app').DATA, 'feedback-draft.json'), 'utf8'));
  assert.deepEqual([draft.bug.title, draft.bug.images.length, draft.feature], ['Pin falls off', 1, null], 'the bug’s draft is on disk while it is typed');
  // ← Back by the title, or Feedback in the sidebar again: back to the choices, the words kept, the card says "Draft"
  assert.ok(await ui.visible('#fbBack'), 'Back shows next to the title while a form is open');
  await ui.click('#fbBack');
  assert.ok(await ui.visible('#fbPick') && !(await ui.visible('#fbBack')), 'Back: the two choices, no Back button');
  assert.ok(await ui.visible('#fbPick [data-kind="bug"] .fbdraft') && !(await ui.visible('#fbPick [data-kind="feature"] .fbdraft')), 'only the bug card says Draft');
  await ui.click('#fbPick [data-kind="feature"]');
  assert.equal(await page.inputValue('#fbTitle'), '', 'the other kind starts empty');
  await ui.type('#fbTitle', 'Dark paper');
  // GIFs: up to 8 MB as they are (they play; a big one shows by its first frame); bigger: its first frame, as a PNG. Videos: no
  const pasteGif = (pad, type = 'image/gif') => page.evaluate(([pad, type]) => {
    const gif = Uint8Array.from(atob('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'), (c) => c.charCodeAt(0));
    const dt = new DataTransfer(); dt.items.add(new File([gif, new Uint8Array(pad)], 'clip', { type }));
    document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  }, [pad, type]);
  await pasteGif(0);
  await ui.settle(300);
  assert.equal(await ui.count('#fbPics .fbpic img'), 1, 'a pasted GIF shows');
  assert.match(await page.getAttribute('#fbPics .fbpic img', 'src'), /^data:image\/gif;base64,/, 'a small GIF shows as itself (it plays)');
  assert.ok(await page.$eval('#fbPics .fbpic', (e) => e.classList.contains('gif')), 'marked GIF');
  await pasteGif(400e3); // (the test's page → main bridge is slow with big pictures; Electron's isn't)
  await ui.settle(800);
  await ui.settle(800);
  assert.equal(await ui.count('#fbPics .fbpic img'), 2);
  assert.match(await page.getAttribute('#fbPics .fbpic:nth-child(2) img', 'src'), /^data:image\/jpeg;base64,/, 'a GIF over 300 KB: still a GIF, shown by its first frame');
  assert.ok(await page.$eval('#fbPics .fbpic:nth-child(2)', (e) => e.classList.contains('gif')));
  await page.click('#fbPics .fbpic:nth-child(2) .fbx');
  await pasteGif(8.1e6);
  await ui.settle(1200);
  assert.equal(await ui.count('#fbPics .fbpic img'), 2);
  assert.ok(!(await page.$eval('#fbPics .fbpic:nth-child(2)', (e) => e.classList.contains('gif'))), 'over 8 MB: its first frame, as a picture');
  await pasteGif(0, 'video/mp4');
  await ui.settle(300);
  assert.match(await page.textContent('#toast'), /Videos can’t be sent\. Turn it into a GIF first\./, 'a video: turn it into a GIF');
  assert.equal(await ui.count('#fbPics .fbpic img'), 2, 'and nothing added');
  await page.click('#fbPics .fbpic:nth-child(2) .fbx');
  await ui.click('#setNav [data-sec="feedback"]');
  assert.ok(await ui.visible('#fbPick'), 'Feedback in the sidebar again goes back too');
  assert.equal(await ui.count('#fbPick .fbdraft:not([hidden])'), 2, 'both kinds can have a draft');
  await ui.click('#fbPick [data-kind="bug"]');
  assert.equal(await page.inputValue('#fbTitle'), 'Pin falls off', 'the bug’s words are back');
  assert.equal(await ui.count('#fbPics .fbpic img'), 1, 'and its picture');
  await ui.click('#fbSend');
  await ui.settle(300);
  assert.equal(await ui.text('#fbLine'), 'Feedback is closed for now.');
  assert.equal(await page.inputValue('#fbTitle'), 'Pin falls off', 'the words stay');
  relayAnswer = 200;
  relayDelay = 800;
  await page.evaluate(() => document.querySelector('#fbSend').click()); // not ui.click: it would wait for the answer
  await page.waitForTimeout(200);
  assert.equal(await ui.text('#fbSend'), 'Submit', 'while it sends: Submit keeps its word');
  assert.ok(await page.$eval('#fbSend', (b) => b.classList.contains('busy') && b.disabled), 'spins, and can’t be pressed');
  assert.equal(await ui.text('#fbLine'), 'Sending…', '"Sending…" is beside it');
  await ui.settle(1200);
  relayDelay = 0;
  assert.equal(posts.length, 1);
  assert.equal(posts[0].report.title, 'Pin falls off');
  assert.equal(posts[0].report.text, '', 'a title and a picture are enough');
  assert.equal(posts[0].pics.length, 1, 'the report says a picture follows');
  assert.equal(pictures.length, 1, 'and it went, in its own upload');
  assert.ok(await ui.visible('#fbPick') && await ui.visible('#fbDone'), 'sent: back to the choices, with "Sent. Thank you!"');
  assert.ok(!(await ui.visible('#fbPick [data-kind="bug"] .fbdraft')), 'the sent report’s draft is gone');
  assert.ok(await ui.visible('#fbPick [data-kind="feature"] .fbdraft'), 'the other one stays');
  assert.equal(await ui.text('#fbDone'), 'Sent. Thank you!');
  await ui.settle(4300);
  assert.ok(!(await ui.visible('#fbDone')), 'the thank-you goes after a few seconds');
  await ui.click('#fbPick [data-kind="bug"]');
  assert.ok(!(await ui.visible('#fbDone')), 'the thank-you goes once a new report starts');
  assert.equal(await page.inputValue('#fbTitle'), '', 'the form is empty again');
  assert.equal(await ui.count('#fbPics .fbpic'), 0);
  assert.match(await ui.text('#fbSend'), /^Submit \((1:00|0:[45]\d)\)$/, 'Submit still counts down');
  assert.ok(!(await page.$eval('#fbSend', (b) => b.classList.contains('busy'))), 'no spinner once it is sent');
  assert.ok(await page.isDisabled('#fbSend'));
  // 1.4.47: counting down or not, Submit is as wide, so Cancel never moves under the mouse
  {
    const cancelX = () => page.$eval('#fbCancel', (b) => Math.round(b.getBoundingClientRect().left));
    const was = await cancelX();
    await page.evaluate(() => { document.querySelector('#fbSend > span').textContent = 'Submit'; });
    assert.equal(await cancelX(), was, 'Cancel stays where it was when the countdown ends');
    await page.evaluate(() => { document.querySelector('#fbSend > span').textContent = 'Submit (10:00)'; });
    assert.equal(await cancelX(), was, 'and with a long wait');
  }
  // ---- 1.4.36: "Your reports": the sent one shows as Received (1.4.48: GitHub's Backlog); opening Feedback again asks the relay
  await ui.click('#fbBack');
  assert.ok(await ui.visible('#fbReports'), '"Your reports" under the choices');
  assert.equal(await ui.count('#fbReportList .fbrep'), 1);
  assert.equal(await ui.text('#fbReportList .fbrep b'), 'Pin falls off');
  assert.match(await ui.text('#fbReportList .fbrep .fbrepmain small'), /^Bug · /);
  assert.equal(await ui.text('#fbReportList .fbstat'), 'Received');
  await ui.section('general');
  await ui.section('feedback');
  await ui.settle(300);
  assert.equal(await ui.text('#fbReportList .fbstat'), 'Planned', 'opening Feedback asks where each report is (GitHub\'s Todo)');
  assert.ok(await page.$eval('#fbReportList .fbstat', (e) => e.classList.contains('s-todo')));
  await ui.click('#fbPick [data-kind="feature"]');
  assert.ok(!(await ui.visible('#fbReports')), 'not under a form');
  await ui.click('#fbBack');
  // a click opens it as it was sent; Back (or Feedback in the sidebar) returns
  await ui.click('#fbReportList .fbrep');
  assert.ok(await ui.visible('#fbView') && !(await ui.visible('#fbPick')) && !(await ui.visible('#fbReports')), 'one report, alone');
  assert.equal(await ui.text('#fbViewTitle'), 'Pin falls off');
  assert.equal(await ui.text('#fbViewStat .fbstat'), 'Planned');
  assert.match(await ui.text('#fbViewMeta'), /^Bug · sent /);
  assert.ok(!(await ui.visible('#fbViewText')), 'no words were sent: no words shown');
  assert.equal(await ui.count('#fbViewPics img'), 1, 'its picture');
  assert.ok(await ui.visible('#fbBack'));
  await ui.click('#fbBack');
  assert.ok(await ui.visible('#fbPick') && await ui.visible('#fbReports') && !(await ui.visible('#fbView')), 'Back: the choices and the list');
  await ui.click('#fbReportList .fbrep');
  await ui.click('#setNav [data-sec="feedback"]');
  assert.ok(!(await ui.visible('#fbView')), 'Feedback in the sidebar again returns too');
  // ---- dev mode (main/feedback-dev.js): with a dev-secret.json, All reports: every issue in the repo, straight from GitHub
  const devIssues = [
        { id: 912, number: 12, title: 'Tray icon blurry', state: 'open', labels: [{ name: 'bug' }], created_at: '2026-11-30T10:00:00Z', comments: 2, status: { category: 'started', id: 3 },
          body: '### What happened\n\nIt is blurry.\n\n![Picture 1](https://github.com/me/fb/blob/main/reports/2026-11/a-1.png?raw=true)\n\n---\nReply to: a@b.co  \nSent from CosmoNotes 1.4.48' },
        { id: 911, number: 11, title: 'Dark paper', state: 'closed', state_reason: 'completed', labels: [{ name: 'enhancement' }], created_at: '2026-11-29T10:00:00Z', comments: 0, body: 'Old one' },
  ];
  const PLANNING = [{ id: 1, name: 'Backlog', category: 'backlog' }, { id: 2, name: 'Todo', category: 'planned' }, { id: 3, name: 'In progress', category: 'started' },
    { id: 8, name: 'In review', category: 'started' }, { id: 5, name: 'Done', category: 'completed' }, { id: 6, name: 'Not planned', category: 'not_planned' },
    { id: 7, name: 'Duplicate', category: 'duplicate' }];
  const devPatches = [];
  const devGh = http.createServer(async (req, res) => {
    let raw = ''; for await (const c of req) raw += c;
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/repos/me/fb/issues') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(u.searchParams.get('page') !== '1' ? [] : devIssues));
      return;
    }
    if (u.pathname === '/repos/me/fb/planning-statuses') { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(PLANNING)); return; }
    const one = u.pathname.match(/^\/repos\/me\/fb\/issues\/(\d+)$/);
    if (one && req.method === 'PATCH') { // GitHub sets the status by name and opens / closes the issue to match
      const body = JSON.parse(raw);
      devPatches.push(body);
      const i = devIssues.find((x) => x.number === Number(one[1]));
      const st = PLANNING.find((x) => x.name === body.status);
      i.status = { id: st.id, name: st.name, category: st.category };
      i.state = ['completed', 'not_planned', 'duplicate'].includes(st.category) ? 'closed' : 'open';
      i.state_reason = i.state === 'closed' ? st.category : null;
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(i));
      return;
    }
    if (u.pathname.startsWith('/repos/me/fb/contents/')) { res.writeHead(200); res.end(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')); return; }
    res.writeHead(404); res.end('{}');
  });
  await new Promise((ok) => devGh.listen(0, '127.0.0.1', ok));
  const devMod = require('../main/feedback-dev');
  const devFile = path.join(require('./helpers/app').DATA, 'dev-ui', devMod.SECRET_FILE);
  fs.mkdirSync(path.dirname(devFile), { recursive: true });
  fs.writeFileSync(devFile, JSON.stringify({ githubToken: 'github_pat_' + 'y'.repeat(40), repo: 'me/fb' }));
  devMod.setSecretFiles([devFile]);
  devMod.setApi(`http://127.0.0.1:${devGh.address().port}`);
  await ui.tab('notes');
  await ui.tab('settings');
  await ui.settle(200);
  assert.ok(await ui.visible('#setNav [data-sec="dev"]'), 'dev mode works: Dev shows in the sidebar once Settings opens');
  const devAt = await page.evaluate(() => {
    const r = (q) => document.querySelector(q).getBoundingClientRect();
    return { dev: r('#setNav [data-sec="dev"]'), ver: r('#version'), about: r('#setNav [data-sec="about"]') };
  });
  assert.ok(devAt.dev.top > devAt.about.bottom && devAt.dev.bottom <= devAt.ver.top + 1, 'below the sections, right above the version line');
  await ui.section('feedback');
  assert.ok(await ui.visible('#fbPick') && await ui.visible('#fbReports') && !(await ui.visible('#fbDev')), 'Feedback is what everyone sees');
  await ui.section('dev');
  await ui.settle(300);
  assert.equal(await ui.text('#viewSettings .setsec.on .sectitle'), 'Dev');
  assert.ok(await ui.visible('#fbDev') && !(await ui.visible('#fbPick')) && !(await ui.visible('#fbReports')), 'Dev: All reports alone');
  assert.equal(await ui.text('#fbDevShow .on'), 'Open (1)', 'open ones first');
  assert.equal(await ui.count('#fbDevList .fbrep'), 1);
  assert.match(await ui.text('#fbDevList .fbrep .fbrepmain small'), /^#12 · Bug · /);
  assert.equal(await ui.text('#fbDevList .fbstat'), 'Being worked on', 'the same words as Your reports');
  await ui.click('#fbDevShow [data-v="all"]');
  assert.equal(await ui.count('#fbDevList .fbrep'), 2, 'All: the closed ones too');
  assert.equal(await ui.text('#fbDevShow .on'), 'All (2)');
  await ui.click('#fbDevList .fbrep');
  await ui.settle(100);
  assert.ok(await ui.visible('#fbView') && !(await ui.visible('#fbDev')) && !(await ui.visible('#fbPick')), 'one issue, alone');
  assert.equal(await ui.count('.setsec[data-sec="dev"] #fbView'), 1, 'in Dev');
  assert.ok(await ui.visible('#devBack') && !(await ui.visible('#fbBack')), 'with Dev\'s Back');
  assert.equal(await ui.text('#fbViewTitle'), 'Tray icon blurry');
  assert.match(await ui.text('#fbViewMeta'), /^#12 · Bug · .+ · 2 comments$/);
  assert.equal(await ui.text('#fbViewParts .fbvpart h5'), 'What happened');
  assert.equal(await ui.text('#fbViewParts .fbvpart p'), 'It is blurry.');
  assert.equal(await ui.count('#fbViewPics img'), 1, 'its picture, from the repo');
  assert.match(await ui.text('#fbViewFoot'), /Reply to: a@b\.co\nSent from CosmoNotes 1\.4\.48/);
  assert.ok(!(await ui.visible('#fbViewText')) && !(await ui.visible('#fbViewOld')));
  // words to read can be selected and copied (list-base.css); what you press can't
  const dragOver = async (q) => {
    const b = await (await page.$(q)).boundingBox();
    await page.mouse.move(b.x + 1, b.y + Math.min(6, b.height / 2));
    await page.mouse.down();
    await page.mouse.move(b.x + b.width - 1, b.y + b.height - Math.min(6, b.height / 2), { steps: 5 });
    await page.mouse.up();
    return page.evaluate(() => String(getSelection()).trim());
  };
  assert.equal(await dragOver('#fbViewParts .fbvpart p'), 'It is blurry.', 'a report\'s words can be selected');
  assert.match(await dragOver('#fbViewFoot'), /Reply to: a@b\.co/, 'its details line too');
  assert.match(await dragOver('#fbViewMeta'), /^#12 · Bug/, 'and its meta line');
  const selectable = (q) => page.$eval(q, (e) => getComputedStyle(e).userSelect);
  assert.equal(await selectable('#fbViewTitle'), 'text');
  assert.equal(await selectable('#fbBack'), 'none', 'a button is not');
  assert.equal(await selectable('#setNav button'), 'none', 'nor the sidebar');
  assert.equal(await selectable('.tabs'), 'none', 'nor the tabs');
  // a report's picture: a click makes it bigger (fitted, never stretched); Bigger / Smaller / Fit; Copy; Esc closes
  await ui.click('#fbViewPics img');
  await ui.settle(100);
  assert.ok(await ui.visible('#picView'), 'a click on a report\'s picture shows it bigger');
  assert.equal(await page.getAttribute('#pvImg', 'src'), await page.getAttribute('#fbViewPics img', 'src'), 'the same picture');
  assert.equal(await ui.text('#pvFit'), '100%', 'a small picture isn\'t stretched to fit');
  assert.ok(!(await ui.visible('#pvPrev')), 'one picture: no Previous / Next');
  await ui.click('#pvIn');
  assert.equal(await ui.text('#pvFit'), '125%', 'Bigger');
  await page.keyboard.press('+');
  assert.equal(await ui.text('#pvFit'), '156%', 'and + too');
  await page.keyboard.press('-');
  await ui.click('#pvOut');
  assert.equal(await ui.text('#pvFit'), '100%', 'Smaller, and -');
  await page.keyboard.press('+');
  await ui.click('#pvFit');
  assert.equal(await ui.text('#pvFit'), '100%', 'Fit goes back');
  const appE = require('./helpers/app').E;
  const clipped = async () => { for (let i = 0; i < 40 && !appE.__clip; i++) await ui.settle(50); return appE.__clip; };
  appE.__clip = null;
  await ui.click('#pvCopy');
  await clipped();
  assert.ok(appE.__clip && !appE.__clip.isEmpty(), 'Copy puts the picture on the clipboard');
  assert.equal(await ui.text('#toast'), 'Picture copied');
  await page.keyboard.press('Escape');
  assert.ok(!(await ui.visible('#picView')) && await ui.visible('#fbView'), 'Esc closes it; the report stays');
  appE.__clip = null;
  await page.dispatchEvent('#fbViewPics img', 'contextmenu', { clientX: 10, clientY: 10 });
  assert.deepEqual(await page.$$eval('#ctx .mi', (b) => b.map((x) => x.textContent)), ['Make bigger', 'Copy picture'], 'right-click a picture');
  await ui.click('#ctx .mi:nth-child(2)');
  await clipped();
  assert.ok(appE.__clip && !appE.__clip.isEmpty(), 'Copy picture from its menu');
  // 1.4.61: the status is a button; its menu sets it in GitHub, and the open report and the list show GitHub's answer
  assert.equal(await ui.count('#fbViewStat button.fbstat.s-inprogress'), 1, 'in dev mode the status is a button');
  await ui.click('#fbViewStat .fbstat');
  assert.deepEqual(await page.$$eval('#ctx .mi', (xs) => xs.map((x) => x.textContent.trim())),
    ['Received', 'Planned', 'Being worked on', 'Almost done', 'Done', 'Not planned', 'Already reported'], 'every status, in GitHub’s order');
  assert.equal(await page.$eval('#ctx .mi:disabled', (x) => x.textContent.trim()), 'Being worked on', 'the one it has can’t be picked');
  assert.equal(await ui.count('#ctx .mi .fbdot.s-done'), 1, 'each with its colour');
  await page.$$eval('#ctx .mi', (xs) => xs.find((x) => x.textContent.trim() === 'Almost done').click());
  await ui.settle(300);
  assert.deepEqual(devPatches.pop(), { status: 'In review' }, 'GitHub gets its own name for it');
  assert.equal(await ui.text('#fbViewStat .fbstat'), 'Almost done', 'the open report shows it');
  assert.ok(await page.$eval('#fbViewStat .fbstat', (x) => x.classList.contains('s-inreview') && !x.classList.contains('busy')));
  await ui.click('#fbViewGh');
  await ui.settle(50);
  assert.equal(require('./helpers/app').E.__opened, 'https://github.com/me/fb/issues/12', 'Open in GitHub');
  await ui.click('#devBack');
  assert.ok(await ui.visible('#fbDev') && !(await ui.visible('#fbView')), 'Back: All reports again');
  assert.ok(!(await ui.visible('#devBack')), 'and no Back');
  await ui.click('#fbDevList .fbrep[data-n="12"]');
  await ui.settle(100);
  await ui.click('#setNav [data-sec="dev"]');
  assert.ok(await ui.visible('#fbDev') && !(await ui.visible('#fbView')), 'Dev in the sidebar again: All reports again');
  assert.equal(await dragOver('#fbDevList .fbrep[data-n="12"] .fbrepmain b'), 'Tray icon blurry', 'a report\'s title in the list can be selected');
  await ui.settle(50);
  assert.ok(!(await ui.visible('#fbView')), 'and picking its words doesn\'t open it');
  await page.evaluate(() => getSelection().removeAllRanges());
  assert.equal(await ui.text('#fbDevList .fbrep[data-n="12"] .fbstat'), 'Almost done', 'and so does the list');
  // from the list: Done closes it (Open shows one less); Already reported asks which report it repeats
  await ui.click('#fbDevList .fbrep[data-n="12"] .fbstat');
  assert.ok(await ui.visible('#ctx') && await ui.visible('#fbDev') && !(await ui.visible('#fbView')), 'the menu, not the report');
  await page.$$eval('#ctx .mi', (xs) => xs.find((x) => x.textContent.trim() === 'Done').click());
  await ui.settle(300);
  assert.equal(await ui.text('#fbDevShow [data-v="all"]'), 'All (2)');
  assert.equal(await ui.text('#fbDevShow [data-v="open"]'), 'Open (0)', 'Done closed it');
  assert.equal(await ui.text('#fbDevList .fbrep[data-n="12"] .fbstat'), 'Done');
  await ui.click('#fbDevList .fbrep[data-n="11"] .fbstat');
  await page.$$eval('#ctx .mi', (xs) => xs.find((x) => x.textContent.trim() === 'Already reported').click());
  await ui.settle(100);
  assert.equal(await ui.modalTitle(), 'Already reported');
  await ui.modalOk(['11']);
  assert.equal(await page.textContent('#mErr'), 'There is no report with that number.', 'not itself');
  await ui.modalOk(['#12']);
  await ui.settle(300);
  assert.deepEqual(devPatches.pop(), { status: 'Duplicate', duplicate_issue_id: 912 });
  assert.equal(await ui.text('#fbDevList .fbrep[data-n="11"] .fbstat'), 'Already reported');
  await ui.section('feedback');
  assert.ok(await ui.visible('#fbPick') && await ui.visible('#fbReports'), 'Feedback: what everyone sees');
  await ui.click('#fbReportList .fbrep');
  assert.equal(await ui.count('.setsec[data-sec="feedback"] #fbView'), 1, 'a report of yours shows in Feedback');
  assert.equal(await ui.count('#fbViewParts .fbvpart'), 0, 'a report of yours shows none of the issue’s parts');
  assert.ok(!(await ui.visible('#fbViewGhRow')) && !(await ui.visible('#fbViewFoot')));
  await ui.click('#fbBack');
  await ui.section('dev');
  devMod.setApi('http://127.0.0.1:1');
  await ui.click('#fbDevRefresh');
  await ui.settle(300);
  assert.equal(await ui.text('#fbDevLine'), 'Couldn’t reach GitHub.', 'offline: says so, the list stays');
  assert.equal(await ui.count('#fbDevList .fbrep'), 2);
  fs.rmSync(devFile);
  await ui.click('#fbDevRefresh');
  await ui.settle(200);
  assert.ok(!(await ui.visible('#fbDev')) && !(await ui.visible('#setNav [data-sec="dev"]')), 'the file gone: no All reports, no Dev in the sidebar');
  assert.equal(await ui.text('#viewSettings .setsec.on .sectitle'), 'General', 'and General shows instead');
  devGh.close();
  relay.close();
  await ui.done();
  console.log('ok');
  process.exit(0);
})();
