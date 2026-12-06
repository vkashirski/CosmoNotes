'use strict';
// The version and its paperwork agree (CLAUDE.md, "Every update"): package.json's version is the newest heading of
// CHANGELOG.md, with the same date as src/about.js's LAST_UPDATED and ai-context/CONTEXT.md's "Last updated" line;
// CHANGELOG.md keeps the two newest and CHANGELOG-archive.md the rest, every version once, newest first; the app shows
// no version history itself (1.1.41), only the version, the date and the feature list. 1.4.49: every version from
// 1.4.49 on has its What's new lines (src/news.js, shown once after an update and on the release page).
const assert = require('assert');
const vm = require('vm');
const src = require('./helpers/sources');

const { read } = src;
const version = require('../package.json').version;
const [MAJ, MIN, NOW] = version.split('.').map(Number);
assert.deepEqual([MAJ, MIN], [1, 4], 'the owner decides when the first or second number goes up: update this check then');
// where each 1.x series starts and ends: 1.0.0 – 1.0.4, 1.1.0 – 1.1.49, 1.2.1 – 1.2.4 (the owner's pick: there is no 1.2.0),
// then 1.3.1 – 1.3.38 (voice to text; the owner's pick: there is no 1.3.0), then 1.4.0 on (updates)
const SERIES = [[4, 0, NOW], [3, 1, 38], [2, 1, 4], [1, 0, 49], [0, 0, 4]];

// ---- the newest version everywhere, with one date
const box = { window: {} };
vm.runInNewContext(read('src/about.js'), box);
const A = box.window.COSMO_ABOUT;
const top = read('CHANGELOG.md').match(/^## (\d+\.\d+\.\d+) – (\d{1,2}) (\w+) (\d{4})$/m);
assert.ok(top, 'CHANGELOG.md has a version heading');
assert.equal(top[1], version, 'the newest CHANGELOG.md entry is the version in package.json');
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const iso = `${top[4]}-${String(MONTHS.indexOf(top[3]) + 1).padStart(2, '0')}-${top[2].padStart(2, '0')}`;
assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(A.LAST_UPDATED), 'about.js has LAST_UPDATED');
assert.equal(A.LAST_UPDATED, iso, 'about.js LAST_UPDATED is the date of the newest version');
assert.ok(read('ai-context/CONTEXT.md').includes(`**Last updated: ${top[2]} ${top[3]} ${top[4]} · App version ${version}**`), 'CONTEXT.md’s "Last updated" line is current');

// ---- the changelog: the two newest here, the rest in the archive, every version from 1.0.0 once, newest first
const heads = (f) => [...read(f).matchAll(/^## (\d+)\.(\d+)\.(\d+) – /gm)].map((m) => `${m[1]}.${m[2]}.${m[3]}`);
const want = SERIES.flatMap(([min, first, last]) => Array.from({ length: last - first + 1 }, (_, i) => `1.${min}.${last - i}`));
assert.deepEqual(heads('CHANGELOG.md'), want.slice(0, 2), 'CHANGELOG.md keeps the two newest');
assert.deepEqual([...heads('CHANGELOG.md'), ...heads('CHANGELOG-archive.md')], want, 'every version from the newest down to 1.0.0 once, newest first');
for (const m of read('CHANGELOG-archive.md').matchAll(/^## 1\.1\.(\d+) – .*$/gm)) {
  if (+m[1] >= 13 && +m[1] <= 40) assert.ok(/\(was (part \d of \d of )?1\.1\.\d+\)$/.test(m[0]), `the renumbered heading says what it was: ${m[0]}`);
}
assert.ok(/\| 1\.1\.24 – 1\.1\.31 \| 1\.1\.33 – 1\.1\.40/.test(read('CHANGELOG.md')), 'the old → new number table (1.1.41)');

// ---- What's new (1.4.49): one entry per version from 1.4.49 to this one, newest first, and the release page uses it
const nbox = { window: {} };
vm.runInNewContext(read('src/news.js'), nbox);
const N = nbox.window.COSMO_NEWS;
assert.deepEqual(N.NEWS.map((e) => e.v), Array.from({ length: NOW - 49 + 1 }, (_, i) => `1.4.${NOW - i}`), 'src/news.js: every version from 1.4.49 on, newest first, this one at the top');
assert.ok(N.NEWS.every((e) => Array.isArray(e.items) && ['other', 'fixes'].every((k) => e[k] === undefined || Array.isArray(e[k]))), 'each with its items (and other, fixes)');
assert.deepEqual(N.since('1.4.48', version).map((e) => e.v), N.NEWS.map((e) => e.v), 'since 1.4.48: all of them');
assert.deepEqual(N.since(null, version).map((e) => e.v), [version], 'no from: only this version');
assert.deepEqual(N.changes('1.4.48', version).items, [...new Set(N.NEWS.flatMap((e) => e.items))], 'after an update: every feature since, one list');
assert.deepEqual(N.changes('1.4.48', version).other, [...new Set(N.NEWS.flatMap((e) => e.other || []))], 'and every other change, one list');
assert.deepEqual(N.changes(version, version), { items: [], other: [], fixes: [] }, 'the same version: nothing');
assert.ok(N.latest === undefined && !/newsRow|btnNews/.test(read('src/list.html')), 'What’s new only shows up by itself: no row in About (1.4.59)');
assert.ok(/<script src="news\.js"><\/script>/.test(read('src/list.html')), 'the list loads src/news.js');
assert.ok(/src', 'news\.js'/.test(read('build/release-notes.js')) && !/CHANGELOG/.test(read('build/release-notes.js').split('\n').slice(3).join('\n')), 'the release page’s notes are the What’s new lines');

// ---- no version history in the app (1.1.41): the feature list, no VERSIONS, nothing that draws them
assert.ok(Array.isArray(A.FEATURES) && A.FEATURES.length >= 8, 'about.js has the feature list');
assert.equal(A.VERSIONS, undefined, 'but no VERSIONS');
assert.ok(!/Version history|id="versions"|foldVersions/.test(read('src/list.html')), 'list.html has no "Version history" fold');
assert.ok(!/VERSIONS|vblock|vchanges/.test(src.list()), "the list's code doesn't draw a version history");
assert.ok(!/\.(vblock|vhead|vtag|vdate|vnow|vchanges)\b/.test(src.css('list')), 'its styles are gone');
console.log('ok');
