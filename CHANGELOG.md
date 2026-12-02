# CosmoNotes – version history

The app shows no version history (since 1.1.41): it lives only here and in [`CHANGELOG-archive.md`](CHANGELOG-archive.md).
Settings → About shows the version, the date of the last update and the feature list. After an update the app shows
What's new (`src/news.js`, since 1.4.49): short lines for people who use the app, not this file.

This file keeps only the **two newest versions**. Older ones (1.4.51 back to 1.0.0) are in the archive. When a new
version is added at the top, move the oldest one here to the top of the archive.

**Renumbered in 1.1.41.** Six big versions were split into smaller ones, so the numbers from 1.1.13 on moved up. Each
heading says what it was. Version numbers written before 1.1.41 (in code comments, test file names such as
`tests/v1131.test.js`, `ai-context/`, and the text of older entries) are the old ones (tests are named by area since 1.1.49):

| Old number | New number |
|---|---|
| 1.0.0 – 1.1.12 | the same |
| 1.1.13 | 1.1.13 and 1.1.14 |
| 1.1.14 | 1.1.15 |
| 1.1.15 | 1.1.16 and 1.1.17 |
| 1.1.16 | 1.1.18, 1.1.19 and 1.1.20 |
| 1.1.17 – 1.1.19 | 1.1.21 – 1.1.23 |
| 1.1.20 | 1.1.24 and 1.1.25 |
| 1.1.21 | 1.1.26 |
| 1.1.22 | 1.1.27, 1.1.28 and 1.1.29 |
| 1.1.23 | 1.1.30, 1.1.31 and 1.1.32 |
| 1.1.24 – 1.1.31 | 1.1.33 – 1.1.40 (old + 9) |

## 1.4.53 – 2 December 2026

Dev mode gets its own switch (the owner's wish): a "Dev" button right of the Feedback title, shown only while dev mode
works, switches Feedback to "All reports" alone and back. Nothing new for people who use CosmoNotes (no
`dev-secret.json`, no button; its own entry is empty).

- **The button** (`#fbDevBtn` in list.html, list/feedback.js `paintParts` / `devView`, `dev.view`): off = what everyone
  sees (the choices, Your reports), and All reports no longer shows under them; on = All reports alone (`.fb.devview`:
  no line above it), the button filled (`.on`, `aria-pressed`). Hidden while a form or one report is open (Back shows
  there); Back from an issue returns to All reports. Off at every start. If `dev-secret.json` goes, the button and All
  reports go and the choices show.
- **One place decides what shows** (`paintParts`): `paintKind`, `paintReports` and `paintDev` each set the parts' `hidden`
  before; now they all call it.
- **Tests:** `list-ui-settings.test.js` (no file: no button; the button shows All reports alone and back; hidden while an
  issue is open; the file gone: no button, the choices again).

## 1.4.52 – 2 December 2026

What's new reads as one short list (the owner's wish): after an update, every change since the version you had, one
dot per change, no version numbers; the fixes stay last under "Bug fixes:". Nothing new for people who use CosmoNotes
(its own entry is empty).

- **One list** (`src/news.js` `changes` / `latest`, list/settings-menus.js `showNews`): the pop-up merges the items of
  every version after the one before, newest first, then all their fixes (`newsFixes`, as in 1.4.51), with no version
  headings ("CosmoNotes has been updated."). About → What's new shows the newest version with something to see.
- **Nothing to see = `items: []`** (1.4.50 – 1.4.52): no pop-up; the release page says "Small changes behind the
  scenes." (`build/release-notes.js`).
- **1.4.49 rewritten** as its two changes (the install screen; What's new itself) instead of four lines.
- **The rules** (CLAUDE.md → "What's new"): one dot = one change with all its details, a sentence or two of at most
  150 characters, the biggest first; fixes one sentence of at most 90; each dot stands alone. `texts.test.js` checks it.
  Then gone over with the humanizer skill: a second sentence must add a fact, never repeat the first; no contrast with
  something nobody said ("not just X"), no lists of three for rhythm, no dashes; is / has / can instead of "features",
  "offers", "serves as"; more hype words left out (seamless, effortless, streamlined, intuitive, finally, experience…).
  `texts.test.js` checks the dashes, "not just" and the words.
- **Tests:** `list-ui-settings.test.js` (merged list, no versions, fixes numbered / "Fixed a bug", an empty version
  shows nothing), `texts.test.js`, `release.test.js`.
