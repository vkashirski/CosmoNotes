# CosmoNotes – version history

The app shows no version history (since 1.1.41): it lives only here and in [`CHANGELOG-archive.md`](CHANGELOG-archive.md).
Settings → About shows the version, the date of the last update and the feature list. After an update the app shows
What's new (`src/news.js`, since 1.4.49): short lines for people who use the app, not this file.

This file keeps only the **two newest versions**. Older ones (1.4.96 back to 1.0.0) are in the archive. When a new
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

## 1.5.0 – 12 December 2026

The owner's wish: CosmoNotes installs and runs on a Mac and on Linux, and people who find it on GitHub download a ready
file instead of building it (README.md). Windows works as before.

- **main/os.js (new):** which system runs (`os()`, `isWin` / `isMac` / `isLinux`), read at the point of use; the tests play
  the others with `setOs` (tests/helpers/app.js: Windows by default, `FAKE_OS` for a Mac or Linux).
- **Calls a system lacks are never made** (they stopped the app at start): `app.setAppUserModelId` (main.js) and
  `setUserTasks` only on Windows; `setLoginItemSettings` on Windows and a Mac. Linux's start switch writes
  `~/.config/autostart/cosmonotes.desktop` itself (tray.js `linuxAutostart`: the AppImage file when it is one). A Mac's
  login item has no `--startup`: `openedAtLogin` asks `wasOpenedAtLogin`. The switch's name: Start with Windows / Open at
  login / Start at login (tray, Settings `#sStartupName`; `settings.startWithWindows` keeps its name).
- **A Mac:** a menu bar with the app and Edit menus (tray.js `setAppMenu`), without which Cmd+C / Cmd+V do nothing in text;
  a Dock click with no window showing opens the list (main.js `activate`); the tray picture at double size; the list
  window keeps its own title bar (no `titleBarOverlay`; list-base.css `html[data-os="darwin"] .titlebar`).
- **App pins are Windows only** (app-pin.js `appPinned`, `openApps`): elsewhere reading other apps' windows asks for
  Screen Recording / a screen share. The pin's list has only Every app; a note pinned over apps from a copied Windows
  folder is just pinned, its apps kept.
- **Updates (updater.js `how`):** Windows as before ('install'). A Mac's app and a Linux AppImage replace themselves
  ('swap', the owner's wish): their own feeds (latest-mac.yml for `CosmoNotes-<v>-mac.zip`, latest-linux.yml for the
  .AppImage; written by build/update-feed.js), the same size + sha512 check; a Mac's zip is unpacked with `ditto` into
  `.CosmoNotes-update` next to the app before anything closes (`unpackMac`); on quit, after the flush, `swapNow` renames the
  old app to `.CosmoNotes-old.app` and the new one into its place (the AppImage: copied beside it, chmod 755, renamed over
  it), then `app.relaunch` it. A failed rename puts the old app back and opens it with `--update-failed`. `cleanup` removes
  what was kept aside at the next start. Where CosmoNotes can't write its place (a .deb in /opt, an app run from the .dmg's
  disk or moved aside by App Translocation) it is 'page': Download (About, the pop-up; ipc-update.js `update:open-file`)
  opens this system's file in the browser (`fileName`, `fileUrl`). Install's texts say no installer window shows on a
  Mac (`'swap'`).
- **The windows:** preload.js `os` (a value); list/base.js sets `html[data-os]` and `K.OS`; `.winonly` hides the Windows 11
  voice typing tip; About leaves out about.js `WINDOWS_ONLY` and says it runs on all three ("Starts with your computer").
- **Packaging (package.json build):** `mac` (one universal .dmg and .zip, `identity: "-"` = signed ad hoc, no hardened runtime, the
  microphone's reason in Info.plist), `linux` (AppImage + deb, x64, `/opt/CosmoNotes/cosmonotes`), file names
  `CosmoNotes-<version>-mac.dmg` / `-linux.deb` / `-linux.AppImage`; scripts `dist:mac`, `dist:linux`. Windows unchanged.
- **.github/workflows/release.yml:** test, then a job per system that builds, checks (Smart App Control; the Mac's ad hoc
  signature, both CPUs, the microphone text, the zip unpacked as an update unpacks it), writes the feeds and starts the
  app for 25 seconds (Linux: installed from the .deb), then
  `publish` (tags only, after all three) with fixed-name copies (`CosmoNotes-Setup.exe`, `CosmoNotes-mac.dmg`,
  `CosmoNotes-linux.deb`, `CosmoNotes-linux.AppImage`) for README.md's links. "Run workflow" (workflow_dispatch) builds
  and starts all three and publishes nothing. The release notes end with each system's download link.
- **README.md (new):** download links, how to install on each system (SmartScreen, Gatekeeper's Open Anyway, FUSE /
  the .deb on Ubuntu 24.04, the GNOME tray), what works where, where notes are saved, how to build.
- **Tests:** platforms (each system's start: the calls made and not made, the menu bar, the switch and its autostart file,
  the tray picture, the list's title bar, app pins off, the Dock; a Mac's and an AppImage's update swapped in on quit after
  the notes are on disk; a zip with no app, a failed swap: the old app back), list-ui-platforms (a Mac's and Linux's list: names,
  hidden Windows bits, About, Download), updates (Download's file per system), release (1.5 series; one name per file in
  package.json, the workflow, the updater, the notes and README.md).
- **Unconfirmed until tried on a real Mac / Linux PC:** the .dmg's first open (Open Anyway), the tray, always-on-top over
  full-screen apps (a Mac's Spaces), the microphone prompt and voice to text, the spellchecker (a Mac uses its own), the
  .deb's menu entry, the AppImage, and above all the first real self-update on a Mac and of an AppImage.
