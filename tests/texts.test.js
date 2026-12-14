'use strict';
// The app's texts, as the owner wants them (CLAUDE.md, "Texts in the app"): short and plain. Hints in Settings and
// pop-ups and the feature list's items stay short, the long locked-note warnings are gone (1.1.41), and the wording the
// owner picked stays: the Bin (1.1.42), Settings (1.1.45), "Mouse can interact with the background" (1.1.22).
// What's new (src/news.js, 1.4.49) keeps the rules of CLAUDE.md → "What's new" that a test can see.
const assert = require('assert');
const vm = require('vm');
const src = require('./helpers/sources');

const { read } = src;
const listHtml = read('src/list.html'); const noteHtml = read('src/note.html');

// ---- short
for (const m of (listHtml + noteHtml).matchAll(/<(small|p class="(?:muted|hint|ehint)[^"]*")[^>]*>([^<]+)</g)) {
  assert.ok(m[2].length <= 130, `a hint in Settings or a pop-up is short (${m[2].length}): ${m[2]}`);
}
const box = { window: {} };
vm.runInNewContext(read('src/about.js'), box);
for (const f of box.window.COSMO_ABOUT.FEATURES) for (const it of f.items) assert.ok(it.length <= 140, `a feature item is short (${it.length}): ${it}`);
const lockCode = read('src/list/actions-locks.js');
for (const gone of ['weak spot', '4 digits in seconds', 'Since this update', 'not even CosmoNotes', 'written back in plain text']) {
  assert.ok(!lockCode.includes(gone), `the long locked-note text is gone: "${gone}"`);
}

// ---- 1.5.8: Quick open's words on hover: the same in a note and in the list, one table each; short sentences
const hints = (code) => { const m = /const QUICK_HINT = (\{[\s\S]*?\n  \});/.exec(code); assert.ok(m, 'QUICK_HINT'); return vm.runInNewContext(`(${m[1]})`); };
const noteHint = hints(read('src/note/menus-voice-ink.js'));
assert.deepEqual(hints(read('src/list/settings-menus.js')), noteHint, 'Quick open’s hover words: the list’s = the note’s');
assert.deepEqual(Object.keys(noteHint).sort(), ['darwin', 'full', 'linux', 'win32']);
for (const t of Object.values(noteHint)) {
  assert.ok(t.length <= 130, `a hover text is short (${t.length}): ${t}`);
  for (const s of t.split(/(?<=\.) /)) assert.ok(s.length <= 90, `one idea per sentence: ${s}`);
}

// ---- the owner's wording
assert.ok(!/wait here/.test(listHtml + src.list()), 'no "wait here" left in the Bin');
assert.ok(listHtml.includes('<p class="bintip">You can restore these notes, or delete them for good.</p>'), 'the tip above the Bin');
assert.ok(src.list().includes("emptyState('The bin is empty', 'Deleted notes show up here.')"), 'the empty Bin');
assert.ok(listHtml.includes('<span><b id="sStartupName">Start with Windows</b></span>'), 'Start with Windows: no text below (1.5.0: its name per system)');
assert.ok(listHtml.includes('<span><b>Colour Theme</b></span>'), 'Colour Theme: renamed, no text below');
assert.ok(!listHtml.includes('by the clock'), 'Pause all effects: no "by the clock"');
assert.ok(listHtml.includes('Also with the sparkle button, or the CosmoNotes icon.</small>'));
for (const [f, html] of [['note.html', noteHtml], ['list.html', listHtml]]) {
  assert.ok(html.includes('Mouse can interact with the background') && !html.includes('Mouse plays with the background'), `${f}: the switch’s name`);
}
// a switch's name says what turning it on does, so it starts with a verb ("Allow click-through", not "Click-through");
// "Mouse can interact with the background" is the owner's wording
for (const m of listHtml.matchAll(/<label class="row toggle"[^>]*>\s*<span><b>([^<]+)<\/b>/g)) {
  if (m[1] === 'Mouse can interact with the background') continue;
  assert.ok(/^(Add|Allow|Check|Jump|Keep|Let|Move|Never|Pause|Show|Soften|Start|Turn|Use)\b/.test(m[1]), `a switch in Settings starts with a verb: "${m[1]}"`);
}
assert.ok(listHtml.indexOf('<b>Let reminders hide notes</b>') > 0 && listHtml.indexOf('<b>Let reminders hide notes</b>') < listHtml.indexOf('<b>Show hidden notes</b>'), 'Reminders: Let reminders hide notes, then Show hidden notes');

// ---- What's new: what people who use the app read after an update (CLAUDE.md → "What's new")
const nbox = { window: {} };
vm.runInNewContext(read('src/news.js'), nbox);
const BANNED = /\b(bugs?|fix|fixe[sd]|fixing|issues?|crash\w*|errors?|improv\w*|enhanc\w*|optimi[sz]\w*|various|minor|tweak\w*|refactor\w*|performance|stability|under the hood|etc|and more|seamless\w*|powerful|awesome|amazing|robust|leverag\w*|utili[sz]\w*|now supports?|functionality|users?|effortless\w*|streamlin\w*|intuitive\w*|finally|experiences?|sleek|delight\w*|elevat\w*|supercharg\w*|game.?chang\w*|revamp\w*|exciting|introducing|serves as|boasts?|offers?)\b/i;
const CODE = /`|\w\.(js|css|html|json|md)\b|\(\)|=>|_|\b(ipc|api|renderer|main process|json|css|html|electron)\b/i;
const CAMEL = /\b[a-z]+[A-Z]\w*/; // seenVersion, showNews…
for (const e of nbox.window.COSMO_NEWS.NEWS) {
  const fixes = e.fixes || [];
  const lines = [...e.items, ...(e.other || []), ...fixes]; // one per change; nothing to see: all empty (the pop-up skips it)
  assert.ok(e.items.length <= 3, `What's new ${e.v}: at most three big features (the rest go in other)`);
  assert.equal(new Set(lines).size, lines.length, `What's new ${e.v}: no line twice`);
  for (const it of lines) {
    const say = `What's new ${e.v}: "${it}"`;
    const fix = fixes.includes(it);
    assert.ok(it.length <= (fix ? 90 : 150), `${say} is at most ${fix ? 90 : 150} characters (${it.length})`);
    assert.ok(/^[A-Z]/.test(it) && /[^.]\.$/.test(it), `${say}: a capital letter first, a full stop at the end`);
    assert.ok((it.match(/[.?]\s/g) || []).length <= (fix ? 0 : 1), `${say} is ${fix ? 'one sentence' : 'a sentence or two'}`);
    assert.ok(!/^(also|too)\b|\b(also|too|this version)[.,]?$/i.test(it), `${say} stands alone (versions are merged into one list)`);
    assert.ok(!/behind the scenes/i.test(it), `${say}: nothing to see is no lines (the pop-up skips it)`);
    assert.ok(!/!/.test(it), `${say} has no "!"`);
    assert.ok(!/[\u2013\u2014]| -- /.test(it), `${say} has no dash`);
    assert.ok(!/\bnot (just|only|merely)\b/i.test(it), `${say}: no contrast with something nobody said ("not just X")`);
    assert.ok(!/\p{Extended_Pictographic}/u.test(it), `${say} has no emoji`);
    assert.ok(!/\d+\.\d+/.test(it), `${say} names no version number`);
    assert.ok(!BANNED.test(it), `${say}: "${(it.match(BANNED) || [])[0]}" is on the list of words to leave out`);
    assert.ok(!CODE.test(it) && !CAMEL.test(it), `${say} reads like code ("${(it.match(CODE) || it.match(CAMEL) || [])[0]}")`);
  }
}
console.log('ok');
