'use strict';
// .github/workflows/release.yml: the release page's notes (build/release-notes.md) are this version's lines of
// src/news.js, the same ones the app shows after an update (1.4.49). CHANGELOG.md stays the technical record.
// The big features as a list, then two folds (GitHub's <details>, closed): "Other updates" ("Small updates" when there
// is no big feature), and "Bug fixes" numbered
// ("Fixed a bug" and the one line for one).
// 1.5.0: then one line with each system's file of this version (the names .github/workflows/release.yml uploads).
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const v = require('../package.json').version;
const box = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'src', 'news.js'), 'utf8'), box);
const entry = box.window.COSMO_NEWS.NEWS.find((e) => e.v === v);
if (!entry) { console.error(`No src/news.js entry for ${v}`); process.exit(1); }
const other = entry.other || [];
const fixes = entry.fixes || [];
const fold = (title, lines) => ['', '<details>', `<summary>${title}</summary>`, '', ...lines, '', '</details>'];
const out = entry.items.map((it) => `- ${it}`);
if (!out.length && !other.length && !fixes.length) out.push('- Small changes behind the scenes.'); // nothing people can see
if (other.length) out.push(...fold(entry.items.length ? 'Other updates' : 'Small updates', other.map((it) => `- ${it}`)));
if (fixes.length === 1) out.push(...fold('Fixed a bug', [fixes[0]]));
else if (fixes.length) out.push(...fold('Bug fixes', fixes.map((f, i) => `${i + 1}. ${f}`)));
const dl = (f) => `https://github.com/vkashirski/CosmoNotes/releases/download/v${v}/${f}`;
out.push('', `**Download:** [Windows](${dl(`CosmoNotes-Setup-${v}.exe`)}) · [Mac](${dl(`CosmoNotes-${v}-mac.dmg`)}) · ` +
  `[Linux .deb](${dl(`CosmoNotes-${v}-linux.deb`)}) (Ubuntu, Debian) · [Linux .AppImage](${dl(`CosmoNotes-${v}-linux.AppImage`)}). ` +
  'How to install: [README](https://github.com/vkashirski/CosmoNotes#install).');
fs.writeFileSync(path.join(ROOT, 'build', 'release-notes.md'), `${out.join('\n').trim()}\n`);
console.log(`Release notes for ${v}: ${entry.items.length} features, ${other.length} other, ${fixes.length} fixes`);
