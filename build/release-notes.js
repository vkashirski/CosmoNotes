'use strict';
// .github/workflows/release.yml: the release page's notes (build/release-notes.md) are this version's lines of
// src/news.js, the same ones the app shows after an update (1.4.49). CHANGELOG.md stays the technical record.
// The items as a list, then the fixes: "Bug fixes:" and numbered, or "Fixed a bug" and the one line.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const v = require('../package.json').version;
const box = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'src', 'news.js'), 'utf8'), box);
const entry = box.window.COSMO_NEWS.NEWS.find((e) => e.v === v);
if (!entry) { console.error(`No src/news.js entry for ${v}`); process.exit(1); }
const fixes = entry.fixes || [];
const out = entry.items.map((it) => `- ${it}`);
if (!out.length && !fixes.length) out.push('- Small changes behind the scenes.'); // nothing people can see
if (fixes.length === 1) out.push('', '**Fixed a bug**', '', fixes[0]);
else if (fixes.length) out.push('', '**Bug fixes:**', '', ...fixes.map((f, i) => `${i + 1}. ${f}`));
fs.writeFileSync(path.join(ROOT, 'build', 'release-notes.md'), `${out.join('\n').trim()}\n`);
console.log(`Release notes for ${v}: ${entry.items.length} lines, ${fixes.length} fixes`);
