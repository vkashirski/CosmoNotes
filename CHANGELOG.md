# CosmoNotes – version history

The app shows no version history (since 1.1.41): it lives only here and in [`CHANGELOG-archive.md`](CHANGELOG-archive.md).
Settings → About shows the version, the date of the last update and the feature list. After an update the app shows
What's new (`src/news.js`, since 1.4.49): short lines for people who use the app, not this file.

This file keeps only the **two newest versions**. Older ones (1.5.0 back to 1.0.0) are in the archive. When a new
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

## 1.5.2 – 12 December 2026

The release workflow's tests failed on GitHub's runner (list-ui-cards: "over a card's middle: Make a group"); behind it,
a small drag bug.

- **A drag over within one frame left its look behind** (list/cards.js `startDrag`): the card's faded look and the
  glowing back button (`.dragging`, `body.is-dragging`) come from the next frame, which came after `endDrag` had already
  taken them off. A quick flick, and every drag in the tests. The frame now adds them only while that drag still goes on
  (`V.drag === item`).
- **The test aimed at gliding cards:** after a move the cards glide 0.3 s to their new places (1.4.83 `glide`). On a busy
  PC the test's next drag came during that, at the card's drawn middle, while the list measures where the card rests
  (1.4.85 `spotRect`): 59 to 84 px apart, the edge zone, so a bar instead of a group. The test's `dragTo` waits for the
  cards' animations (`settled`) as a person would see them rest; reproduced 3 failures in 8 runs side by side before,
  0 in 8 after. testing.md says so.
- **Tests:** list-ui-cards (no card left faded, no back button glowing, after drags within one frame).

## 1.5.1 – 12 December 2026

Pinned notes stay on top on a Mac and on Linux the way they do on Windows (the owner asked whether a plain pin works
there: on most of today's desktops it would not have).

- **A Mac:** a full-screen app is a desktop (Space) of its own, and a window stays on the Space it opened on, so a pinned
  note was neither over full-screen apps nor on the other desktops. main/os.js `onEverySpace`: an on-top window goes on
  every Space and over full-screen apps (`setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true,
  skipTransformProcessType: true })`), and back on one when it comes down: note-state.js `setOnTop`, the drawing layer
  (ink-window.js), a ringing reminder (ring-window.js). `skipTransformProcessType`: without it every call hides the Dock
  icon and the windows for a moment.
- **Linux on Wayland** (most desktops now; Electron draws with Wayland there by itself): Wayland desktops ignore a window
  that asks to stay on top, so a pinned note was a normal window. Through XWayland it works: `--ozone-platform=x11`.
  Electron picks how it draws before main.js runs, so the switch is on the command line: package.json
  `linux.executableArgs` (the .deb's menu entry), tray.js `linuxAutostart` (at login), and else main.js starts CosmoNotes
  again with it before anything opens (os.js `needsX11`: Linux, a Wayland session, an X server to use, the switch not
  there yet; an AppImage starts its own file). Updates keep it (their restart keeps the arguments).
- **Tests:** platforms (a Mac: pinned on every desktop and back; `linux-wayland`: the restart, and when not; the autostart
  line), release (`executableArgs`).
- **Unconfirmed until tried on a real Mac / Linux PC:** a pinned note over a full-screen app (a Mac may show it only for
  apps that have no Dock icon; then the next step is CosmoNotes without one), how CosmoNotes looks through XWayland on a
  sharp (HiDPI) screen with fractional scaling (it can be a little soft there).
