# CosmoNotes – version history

The app shows no version history (since 1.1.41): it lives only here and in [`CHANGELOG-archive.md`](CHANGELOG-archive.md).
Settings → About shows the version, the date of the last update and the feature list.

This file keeps only the **two newest versions**. Older ones (1.4.45 back to 1.0.0) are in the archive. When a new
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

## 1.4.47 – 30 November 2026

Six fixes: red text in a note, the way back from Settings in the sidebar, the sidebar's Settings icon, Submit's countdown,
the reminder panel in a small note, and pinning a note over Teams.

- **Red text out of nowhere:** the note's text colour is a mix (`--ink`, `color-mix(in oklab, …)`). When the editor keeps
  the old words' colour as you type (after a delete, a join), it writes the computed `oklab(…)` into a `<font color>`,
  which reads it as a hex code: `#b00003` on Moss, red. Not reproduced step by step here (it needs the editor to keep the
  colour: likely while the evening colours fade, 19:00–19:30). Fixed at the source of the red: only the colours a note can
  pick are kept (`COLOR`, now one regex in the panels part, also used by paste). `cleanColors` (was `cleanResetColor`, the
  "Normal" sentinel too) runs on every input, when a note opens (so the owner's red line goes back to normal) and in
  `collect`. The cursor stays on its letter.
- **Settings in the sidebar (the owner's pick of four mockups, A):** "Settings" on top is only a title; "Back to notes",
  a pill at the bottom of the sidebar, goes back (`#sideBack`; a round arrow in the narrow rail). Esc in Settings goes back
  too (not while typing in a box other than the search). While a request or a report is open (the form, or one of Your reports) the settings search is hidden; the
  choices page keeps it (CSS `:has(… #fbPick[hidden])`, no state to keep in step).
- **The sidebar's Settings icon** was a sun (rays round a circle): it is now the Settings tab's own cog (read from the tab).
- **Submit's countdown:** Submit got narrower when "Submit (0:59)" turned into "Submit", so Cancel slid under the mouse.
  Its words are in a `<span>` sharing one cell with a hidden "Submit (00:00)": one width either way.
- **The reminder panel in a small note:** its scrollbar is wider and darker, and "More" (a small pill, bottom right, over a
  fade) shows while there is more below; a click scrolls down. It is sticky and takes no room, so the panel's rows never
  move. In both windows (`src/remind-ui.js`).
- **Pin over Teams:** Teams writes " | " between its parts ("Chat | Ann Lee | Microsoft Teams"), so every chat was an app
  of its own. `parseTitle` splits on " | " too: Teams is one app, its chats and pages its parts. A rule saved before (a
  whole title) becomes that app with that chat in store.js `cleanPinApps`, so it still means the same window.
- **Not confirmed on a real PC:** Teams' real titles; the scrollbar's look (the test browser hides scrollbars).
- **Tests:** `note-ui.test.js` (a kept oklab colour comes off as you type, on open, on save; picked red stays),
  `list-ui-tabs.test.js` (title only, Back to notes below the sections, Esc, the cog, no settings search inside a request or report, only there),
  `list-ui-settings.test.js` (Cancel stays put), `note-ui-remind.test.js` ("More" in a small note, gone at the end, none
  in a big one), `app-pins.test.js` (Teams titles, an old Teams rule).

## 1.4.46 – 30 November 2026

The sidebar: a double-click on a group opens or closes it, like a folder (the owner's wish: the arrow is small).

- **How:** a group row's first click opens the group, as before (and so its tree). A second click on the same row within
  450 ms (`DOUBLE_MS`) opens or closes its tree, going by how it was before the first click (`press`): the row is rebuilt
  between the clicks, so the browser's own `dblclick` can't be used. A group with nothing inside ignores it. The arrow
  still works.
- **Tests:** `list-ui-tabs.test.js` (a double-click closes Home's tree and opens it again; Home stays the place shown).
