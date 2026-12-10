# CosmoNotes – version history

The app shows no version history (since 1.1.41): it lives only here and in [`CHANGELOG-archive.md`](CHANGELOG-archive.md).
Settings → About shows the version, the date of the last update and the feature list. After an update the app shows
What's new (`src/news.js`, since 1.4.49): short lines for people who use the app, not this file.

This file keeps only the **two newest versions**. Older ones (1.4.79 back to 1.0.0) are in the archive. When a new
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

## 1.4.81 – 10 December 2026

In the sidebar, one click on a group does both: it opens the group and shows its groups, or (on the group shown) closes
both. Fast clicks all count, and the arrow is no button of its own (the owner's wishes).

- **The cause:** the 1.4.46 double-click rule (`press`, `DOUBLE_MS` 450 ms) paired a quick second click with the first and
  went by the tree as it was before the first, so when clicking fast every other click did nothing (it felt delayed).
  Together with 1.4.78's "click the group shown toggles its tree", one click never did both.
- **`list/events.js` `groupNode`:** a click on the group shown (`V.openGroup`, in All notes, not the reminders) runs
  `closeGroupHere`: its id leaves `settings.sideOpen` and the view goes up to the group around it (`openGroupView`), or All
  notes at the top (`sideGo`). A click on any other group opens it (`openGroupView`; `openWayTo` shows its tree). No timer.
  `press`, `DOUBLE_MS` and `setOpen` are gone; the drag code no longer skips a press on the arrow.
- **The arrow (`.schev`):** only shows which groups have groups inside (and turns when open): `aria-hidden`, no title,
  `pointer-events: none`, no hover (`list-base.css`).
- **What's new:** 1.4.78's line now only says the other groups fade (its click rule is replaced); About's feature line
  says click instead of double-click.
- Test: list-ui-tabs.test.js (a click opens a group with its tree; on the group shown it closes both and goes up; 7, 4
  and 1 fast real mouse clicks each count; a group inside goes up to the group around it; the arrow is no button).

## 1.4.80 – 10 December 2026

A note can be added to the sidebar: right-click its card → Add to sidebar; it shows under "Shortcuts" and a click opens it
(the owner's wish; "pinned" already means a note kept on top, so the menu says "Add to sidebar").

- **Data:** `settings.sideNotes` (store.js `cleanSideNotes`, `SIDE_NOTES_MAX` 100): note ids in their sidebar order. Not a
  note field: adding or removing never changes the note (not an edit). Cleaned at load (notes that exist, each once) and by
  main's `settings:set` (`ipc-settings.js`, one of the keys that don't tell the list again); `Store.destroy` takes a note
  off it when it is deleted for good. A note in the Bin keeps its place and comes back with Restore.
- **Sidebar (`list/events.js`):** a `Shortcuts` section (`data-sec="notes"`, `.snotes`) between the places and the groups,
  only when one shows (`sideNoteRows`, `noteRow`, `noteLabel`). A row only for a note shown as a card (`live()` +
  `noteShown`): not in the Bin, not inside a hidden group. A locked note's row shows what its card shows ("Locked note" or
  its title while locked, a lock icon); others have a small sheet of their paper colour (`.spaper`) and a dot while open
  (`.sopen`). Click = `S.list.openNote`. Right-click = Move up / Move down, then the card's own menu (`noteMenu(n, e,
  extra)`, read live with `noteById`). Dragging and the menu reorder it (`saveOrder` writes `sideNotes`; hidden ones stay
  at the end).
- **Card menu (`list/settings-menus.js` `sideLine`):** only in the Sidebar view: Add to sidebar (under favourites; not for
  a note its lock hides) / Remove from sidebar (also for a locked one). `setSideNote` (events.js); `sideNoted` (base.js);
  `ICON.side`.
- Tests: list-ui-tabs.test.js (add / remove from the card and the row, the click opens it, the open dot, the order, the
  Bin, a hidden group, a locked note, main's cleaning, no line in Tabs), store.test.js (load and `destroy` clean it).
