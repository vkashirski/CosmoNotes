# CosmoNotes – version history

The app shows no version history (since 1.1.41): it lives only here and in [`CHANGELOG-archive.md`](CHANGELOG-archive.md).
Settings → About shows the version, the date of the last update and the feature list. After an update the app shows
What's new (`src/news.js`, since 1.4.49): short lines for people who use the app, not this file.

This file keeps only the **two newest versions**. Older ones (1.5.19 back to 1.0.0) are in the archive. When a new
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

## 1.5.21 – 15 December 2026

The owner's report: 1.5.20's extra tab colours looked horrible.

- **The colours** (src/tab-icons.js `MORE_COLORS`): 18 instead of 15, two rows of nine in the order of the first nine, so
  each column is one family: the colour, a bright neighbour, a deep one. New: Poppy, Orchid, Pear, Grape, Slate. Gone: Denim
  and Blush (a tab that had one gets Navy or Pink: `OLD_COLORS`); several others have a new shade.
- **The grid** (list-base.css `.tcsw`): every row uses the same eleven columns (the extra rows had eight). The ring of the
  colour picked stays in its own cell. No colour is an empty circle with a line through it, the plus has no circle, and
  the system's orange focus ring is gone (a quiet one shows for the keyboard).
- What's new for 1.5.20 no longer names the 15; this version's line says it.
- Tests: list-ui-tabs (the columns line up; Denim becomes Navy), code-structure (9 + 18).

## 1.5.20 – 15 December 2026

The owner's three: the taskbar's New note was slow when CosmoNotes hadn't been used for a while; colours for All notes and
Reminders; more tab colours.

- **A note window is kept ready** (new main/spare-note.js). The cause: every note that opened started a new process and
  loaded the whole page into it, the slow part once Windows has moved an idle app out of memory. Now one window is made
  ahead of time (2.5 s after the last note opened), hidden, with its page loaded, and the next note that opens takes it
  (`takeSpare`; a new note, Quick open, a card). Its page's `note:get` waits until then (`claimed`), so it never holds
  anything of a note before; the page says when it has drawn the note (`note:drawn`) and the window shows. None ready: a
  new window, as before. It costs the memory of one more open note.
- **A second start is lighter** (main.js, new main/start.js). The taskbar's lines start CosmoNotes a second time, and that
  one loaded the whole main process (54 files) before it handed its arguments over. main.js now loads only electron and
  main/os.js until it knows it stays; the rest of it moved to main/start.js.
- **Colours for All notes and Reminders** (`settings.placeColors`, store.js `cleanPlaceColors`): Edit… on their sidebar
  rows and on the Notes tab. Like Favourites, Locked and the Bin, only the colour and its strength change; the name and the
  icon are greyed out (`TAB_ICONS.FIXED` has all five). Locked still hides as before.
- **15 more tab colours** (src/tab-icons.js `MORE_COLORS`), behind a plus at the end of the colours (`#tePlus`, `#teMore`).
  They stay open when the tab already has one of them.
- The note's right-click menu window is made ahead once the page has its note (`warmMenu` from the end of `init`).
- Tests: new spare-note; code-structure (what main.js loads before the lock, the colours), note-ui (a page that waits for
  its note), list-ui-tabs (the places' colours in both layouts, the plus).
