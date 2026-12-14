# CosmoNotes – version history

The app shows no version history (since 1.1.41): it lives only here and in [`CHANGELOG-archive.md`](CHANGELOG-archive.md).
Settings → About shows the version, the date of the last update and the feature list. After an update the app shows
What's new (`src/news.js`, since 1.4.49): short lines for people who use the app, not this file.

This file keeps only the **two newest versions**. Older ones (1.5.7 back to 1.0.0) are in the archive. When a new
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

## 1.5.9 – 14 December 2026

The owner's report: a sub-menu (Add ▸, Add to ▸) sometimes closed right after it opened when the mouse moved quickly
into it, "as if it thought the mouse was on the background". His wishes: sub-menus open sooner, Quick open's hover text
shows sooner and says it plainly.

- **The cause:** resting on a line set a timer, and the timer acted without asking where the mouse was. A line crossed
  on the way into the sub-menu (another line between Add to and its lines) started the close timer, and nothing stopped
  it: in the list the sub-menu's lines didn't, and in a note the menu is its own window that main makes bigger a moment
  after the sub-menu opens, so a fast mouse was outside it, with no events at all, when the time was up.
- **Now** (src/note/menus-voice-ink.js `restOn`, list/settings-menus.js `fillMenu`): a rest acts only if the mouse is
  still on its line when the time is up (`under`: the line under the mouse, from the menu's own mouse events; null
  between lines and outside the window; not `:hover`, which a background window doesn't keep). Opening takes 110 ms
  (was 220), closing 300 ms. In the list, the mouse in the sub-menu stops a pending close. In a note, leaving the menu
  and coming back to the same line counts again (`rest.line` cleared), or its sub-menu never closed.
- **Hints are the menu's own** (note `.mhint`, `hintOn`, `dropHint`, placed by `arrange` under the line's list; list
  `#ctxHint`), after 350 ms, instead of the system's tooltip (about a second, and Windows decides). In the note it goes
  below the list, or above when there is no room below, never where it would move the lists (the menu would jump under
  the mouse); no room: no hint (`aria-description` still reads it out).
- **Quick open's words** (`QUICK_HINT`, both windows): "Open this note from the app icon: right-click it on the taskbar,
  or click it in the tray." (a Mac: the menu bar and the Dock; Linux: the tray). Full: "Quick open is full at 10 notes.
  Take one out to add this one."
- **Unconfirmed:** how it feels with a real mouse on a real PC (the menu's window growing is Windows').
- **Tests:** note-ui-bar and list-ui-cards (the real mouse: crossing a line into the sub-menu, leaving the window, resting
  on another line, opening soon; the hint under the sub-menu, soon, gone on another line), texts.

## 1.5.8 – 14 December 2026

The owner's wish: the Quick open line (a note's Add to ▸ and a card's) says what Quick open is when the mouse rests on it.

- **A menu line's `hint`** (src/note/menus-voice-ink.js `makePane`, list/settings-menus.js `fillMenu`): its words on
  hover (the button's `title`, and `aria-description` for screen readers). Only Quick open has one.
- **`QUICK_HINT`**, one table in each window (the same words: texts.test.js checks), per system: "Keep this note one
  click away." then where it is (Windows: the tray icon's menu or the taskbar's right-click; a Mac: the menu bar icon or
  the Dock; Linux: the tray icon). When Quick open is full: "Quick open holds up to 10 notes. Take one out to make room
  for this one."
- **Quick open's menus are built only when their lines change** (main/quick-open.js `menuLines`): tray.js builds every
  menu from it, so `check` compares with what the menus show. Before, the first change of any note after start built the
  tray menu and the taskbar list again (`shown` started empty), which the platforms test saw now and then on a busy run.
- **Unconfirmed:** the hover text is Windows' (or the Mac's) own tooltip in the menu's window; only a real PC shows it.
- **Tests:** texts (the two tables alike, short sentences), note-ui-bar and list-ui-cards (the line's hover words),
  quick-open (another note's change builds no menus).
