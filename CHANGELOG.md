# CosmoNotes – version history

The app shows no version history (since 1.1.41): it lives only here and in [`CHANGELOG-archive.md`](CHANGELOG-archive.md).
Settings → About shows the version, the date of the last update and the feature list. After an update the app shows
What's new (`src/news.js`, since 1.4.49): short lines for people who use the app, not this file.

This file keeps only the **two newest versions**. Older ones (1.4.69 back to 1.0.0) are in the archive. When a new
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

## 1.4.71 – 8 December 2026

A note's menu opens Add ▸ beside itself, Note settings shows "More" while it has more below, and the reminders panel moves
like the other pop-ups (the owner's three wishes).

- **Sub-menus beside the menu (`src/note/menus-voice-ink.js` "right-click menus"):** a line with › used to fill the whole
  menu with its lines and a Back line. Now `#ctx` is only the box of one list per level (`.cpane`); a sub-menu opens
  beside the line that opened it (its first line level with it), to the right, or to the left when the screen (outside
  the note) or the note (inside) has no room on the right; never past the top or bottom. The first list never moves:
  `lay` works out every list's place from it, and `barOut`'s new `moveBy` (ink-out.js) moves and sizes the menu's window
  in one `ink.show`, so it neither grows from its old corner nor jumps when the sub-menu opens on the left. It opens on a
  click, → or Enter, or when the mouse rests on its line 220 ms; resting on another line of that list closes it; ← closes
  it and goes back to its line, ↑ ↓ work in the list the line is on. The line keeps a light background (`.open`) while
  its sub-menu shows. The Back line (`.mback`) is gone. CSS: `note-drawing.css` (`.ctx` is a plain box, `.cpane` has the
  menu's look), the night themes' shadow in `note-popups-find.css` is on `.ctx .cpane`. A list alone is in the flow
  (`.cpane:only-child`), so `#ctx` takes its size by itself: `showAt` clears its width, and with every list placed
  absolutely the menu's window came out about 80 px wide, the menu cut off until Add ▸ opened.
- **"More" in Note settings (`src/note/panels.js` `moreBelow`, CSS `.popmore` in `note-effects-lock.css`):** the same pill
  as the reminders panel's (1.4.47), sticky at the bottom over the last rows (its height taken back by its margin, so
  nothing moves), while the pop-up has more below; a click scrolls down. Never outside the note (the pop-up shows whole
  there; `body.inkbar-out .popmore` hides it).
- **Why "More" didn't show at first (root cause):** `openPop` showed the pop-up and opened its window (`barOut` `start`)
  in the same step. Chromium skips the ResizeObservers' calls of a step in which a window opens, so a pop-up's size change
  from hidden to shown never reached them: the reminders panel's "More" broke too as soon as it got a window. `openPop`
  now makes the window first (`out.warm()`), then shows the pop-up (the window was made on every open already).
- **The reminders panel moves (`#remPop`):** a grip on top (`.igrip`, 12 px more height: `calc(var(--rm-h) + 12px)`), and
  the same `barOut` + `movable` as Note settings (ink-out.js list; kind `'rem'`, frame `cosmoRemBar`, key `remPopPos`):
  dragged inside the note (kept for next time, a double-click on the grip puts it back), out of it into a window of its
  own, and on a rolled-up note it opens there. Main: `'rem'` in `BAR_FRAMES`, `BAR_KINDS`, `BAR_TITLES` ("Reminders"),
  `SHOWS_ROLLED` and `FOCUSABLE` (its time box and message need the keyboard). Outside it has a fixed 340 px width and
  its whole height (no `vw` / `vh` there: its window takes its size from it).
- **Note settings:** 3 px between the Tags row and Effects… under it (`#tagHere`, note-popups-find.css; they touched).
- **Tests:** `note-ui-bar.test.js` (Add ▸ beside the menu, the window in one step, the left side at the screen's edge,
  resting the mouse; Note settings' "More"), `note-ui-remind.test.js` (the grip, inside and out), `safety.test.js`
  (`cosmoRemBar`). Unconfirmed until tried on Windows: the menu's window moving with a sub-menu on the left, and the
  reminders panel's own window (on top, the keyboard in it).

## 1.4.70 – 8 December 2026

Group cards move as one under the mouse, and the group settings panel is only about the group's card (the owner: the
looks moved in a weird way, the notebook's rings didn't go with its cover; "Notes inside" goes, several notes are changed
by picking them and right-click → Note design).

- **Why (the motion):** each part of a look moved on its own. The card lifted in .15 s, the stack's sheets fanned in
  .18 s, the rest in .2 s; the label straightened and rose by itself while riding a folder front or notebook cover that
  tilted too (two motions at once); and the notebook, bound by rings along its top, swung open from its left side
  (`rotateY`), so its top edge tipped away from the rings that stayed put. A shut locked group opened as well, its lock
  badge left behind.
- **How (`src/css/list-groups-menus.css` "group looks", `list-base.css` `.sheet`):** one timing, `--gmove` on
  `.card.group`, for the card and every moving part; every hover rule is `.card.group:not(.locked):hover` (a shut group
  only lifts); the label has no transition or hover rule of its own; the notebook's cover is hinged at the rings
  (`transform-origin: top center`, `perspective(1000px) rotateX(26deg)`: it lifts and shows the pages under it).
- **Group settings:** the "Notes inside" part (paper, font, "also the groups inside", Note design…) and the two-part
  frame are gone: the panel has Look, Colour, Name font, then the buttons. Several notes: Ctrl+click, right-click →
  Note design… (picking.js `bulkMenu`, unchanged; a picked group counts for every note in it, `designNotes`). Gone with
  it: `paintPanel`'s note part, `panelScope`, `shared`, `massEdit`, main `groups:apply` and preload `groups.apply`,
  the CSS `.gsec*`, `.row2`, `.gpanel .check`, `.gmixed`, `.swstrip.small`.
- Tests: list-ui-groups.test.js (how a group card moves, read from the CSS; the panel without a notes part; Ctrl+click a
  note and a group → Note design → all of them), groups.test.js (no `groups:apply`), locks.test.js and notes.test.js
  (`list:apply` instead).
- **Not confirmed on a real PC:** nothing Windows-only is touched.
