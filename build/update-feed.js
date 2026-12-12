'use strict';
// 1.5.0: the feeds a Mac and a Linux AppImage update from (main/updater.js `feed`), written by .github/workflows/release.yml
// after the build, in electron-builder's latest.yml form (version, files, path, sha512), for this version's file:
//   node build/update-feed.js mac    → dist/latest-mac.yml   for CosmoNotes-<version>-mac.zip
//   node build/update-feed.js linux  → dist/latest-linux.yml for CosmoNotes-<version>-linux.AppImage
// Written here, not taken from electron-builder, so their names and form never depend on its version.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const v = require('../package.json').version;
const KINDS = { mac: ['latest-mac.yml', `CosmoNotes-${v}-mac.zip`], linux: ['latest-linux.yml', `CosmoNotes-${v}-linux.AppImage`] };
const kind = KINDS[process.argv[2]];
if (!kind) { console.error('node build/update-feed.js mac|linux'); process.exit(1); }
const [feed, file] = kind;
const where = path.join(ROOT, 'dist', file);
if (!fs.existsSync(where)) { console.error(`No dist/${file}`); process.exit(1); }
const bytes = fs.readFileSync(where);
const sha512 = crypto.createHash('sha512').update(bytes).digest('base64');
const text = [`version: ${v}`, 'files:', `  - url: ${file}`, `    sha512: ${sha512}`, `    size: ${bytes.length}`, `path: ${file}`,
  `sha512: ${sha512}`, `releaseDate: '${new Date().toISOString()}'`, ''].join('\n');
fs.writeFileSync(path.join(ROOT, 'dist', feed), text);
console.log(`dist/${feed}: ${file}, ${bytes.length} bytes`);
