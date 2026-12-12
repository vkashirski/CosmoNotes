# Building, packaging and releasing

Open this when changing `build.bat`, `release.bat`, `.github/workflows/release.yml` or the `build` section of `package.json`,
the Electron or Node version, when a build error appears, or when files are saved into the owner's folder. The per-update
checklist is in `CLAUDE.md`. What the app does differently on a Mac and on Linux: `architecture.md` → "Mac and Linux".

## Releasing (1.4.0)

- **The owner releases with `release.bat`**: it checks git is there, the branch is main, nothing is uncommitted and the tag
  `v<version>` doesn't exist (here or on GitHub); asks; pushes main, then the tag; opens the Actions page.
- **`.github/workflows/release.yml`** runs on that tag: job `test` (Linux: the tag must be `v` + package.json's version;
  `npm test -- -v` with Playwright installed globally and `NODE_PATH`, so the browser tests run too), then (1.5.0) one
  job per system, side by side, each on its own system with `npm ci` and `--publish never`:
  - `windows`: `electron-builder --win nsis --x64`, the Smart App Control check (CosmoNotes.exe = node_modules'
    electron.exe, by hash), CosmoNotes.exe started for 25 s;
  - `mac`: `electron-builder --mac dmg zip --universal`, `codesign --verify` (ad hoc), both CPUs (`lipo`), the
    microphone text in Info.plist, the app started for 25 s, the zip unpacked with `ditto` as an update unpacks it
    (CosmoNotes.app at its top, still signed), `node build/update-feed.js mac` → latest-mac.yml;
  - `linux`: `electron-builder --linux AppImage deb --x64`, `node build/update-feed.js linux` → latest-linux.yml, the
    .deb installed with apt and started under `xvfb-run` for 25 s.
  Then `publish` (only for a tag, only after all three): `gh release create v<version>` with the installer, its
  `.blockmap`, `latest.yml`, the .dmg, the Mac's .zip and `latest-mac.yml`, the .deb, the .AppImage and
  `latest-linux.yml` (the feeds a Mac and an AppImage update themselves from), and a copy of each download with a fixed name
  (`CosmoNotes-Setup.exe`, `CosmoNotes-mac.dmg`, `CosmoNotes-linux.deb`, `CosmoNotes-linux.AppImage`: README.md links
  `…/releases/latest/download/<name>`, which always gets the newest). Notes = that version's What's new lines and a
  download line (`build/release-notes.js` → `build/release-notes.md`, git-ignored). A failed step publishes nothing;
  the tag stays, so the next try needs a new version.
- **"Run workflow"** on GitHub's Actions page (`workflow_dispatch`) runs the tests and the three builds with their
  checks for the code on main, and publishes nothing: a try before `release.bat`. Its files are under the run's
  Artifacts for a week (to try the .dmg or the .deb by hand).
- **The installer's name is `CosmoNotes-Setup-<version>.exe`** (`nsis.artifactName`, 1.4.0). No spaces: GitHub turns
  spaces in uploaded file names into dots, and `latest.yml` (which the app reads) must name the file as uploaded.
  `main/updater.js` refuses any other name.
- **`build.publish`** (provider github, vkashirski/CosmoNotes) makes electron-builder write `latest.yml` (and
  `resources/app-update.yml`, unused). Nothing uploads from electron-builder: both `build.bat` and the workflow pass
  `--publish never`; the workflow uploads with `gh`.
- **Line endings** are in `.gitattributes`. Git keeps the CRLF files as LF inside the repo (as before) and checks them
  out as CRLF everywhere, so a fresh clone (GitHub's machines too) has the endings `code-structure.test.js` checks.
  A new CRLF file needs a line there and in CLAUDE.md.
- **Smart App Control and a downloaded installer**: so far SAC has allowed the installers built on the owner's PC. One
  built by GitHub is a different (unsigned) file; if SAC refuses it, the app says "Couldn't start the update" and opens
  again, and the release page offers the file. Known only after the first real update (1.4.0 → 1.4.1).

## Mac and Linux packages (1.5.0)

- **A Mac:** one .dmg for Apple silicon and Intel (`arch: universal`; Electron 39 needs macOS 12+). No Apple Developer
  certificate, so it is signed ad hoc (`mac.identity: "-"`; an Apple silicon Mac refuses an app with no signature at
  all) and not notarized: the first open needs System Settings → Privacy & Security → Open Anyway (README.md).
  `hardenedRuntime: false`: with an ad hoc signature the hardened runtime's library check stops Electron's framework
  from loading. `extendInfo.NSMicrophoneUsageDescription`: a Mac stops an app that uses the microphone without a reason.
  electron-builder 27 moves these keys under `mac.sign` (`migrate-schema`): change them when electron-builder is.
  A Developer ID certificate (Apple's yearly fee) would remove the Open Anyway step: CSC_LINK / CSC_KEY_PASSWORD
  secrets, `identity` removed, `hardenedRuntime: true`, notarization. Updates don't need it: the app swaps itself
  (architecture.md → "Updates").
- **Linux:** a .deb (Ubuntu, Debian: a menu entry, `/opt/CosmoNotes/cosmonotes`, `cosmonotes` on the PATH; its
  maintainer line is required: `linux.maintainer`) and an AppImage for the rest. x64 only. Ubuntu 24.04+ restricts the
  sandbox an AppImage needs (README.md says to take the .deb there).
- **File names** (`mac.artifactName`, `dmg.artifactName`, `linux.artifactName`): `CosmoNotes-<version>-mac.dmg`,
  `-mac.zip` (updates only), `-linux.deb`, `-linux.AppImage`. The feeds `latest-mac.yml` / `latest-linux.yml` are written
  by build/update-feed.js (not taken from electron-builder, which may write its own with another form). main/updater.js `fileName`, the workflow, `build/release-notes.js` and README.md use the same
  names (release.test.js checks all of them). The Windows rules below (Smart App Control) are about Windows only.
- **Building by hand:** each system's files are built on that system (`npm run dist:mac`, `npm run dist:linux`).
  `build.bat` stays the owner's Windows button.

## Packaging identity

- **Keep `appId` `com.stickypins.app` and `setAppUserModelId('com.stickypins.app')`.** They make the
  CosmoNotes installer replace the old Sticky Pins install and keep the "Start with Windows" entry.
  Changing them would leave two apps installed.
- Electron version is `^39` in package.json, installed on the owner's PC by `build.bat`.

## Node.js for building

- **Node.js for building: 22.12 or newer.** `@electron/rebuild` 4.2.1 (pulled in by electron-builder 26) requires
  `>=22.12.0`; older Node fails (on Node 14: `stream/promises` missing). `build.bat` checks major.minor; if Node is
  missing or older, it downloads Node 22.14.0 into `tools\node` and prepends it to `PATH` for that run only, never
  changing the system Node. If electron-builder ever needs a newer Node, raise the version in both the check and
  the download URL in `build.bat`.

## Voice to text in the build (1.3.1)

- **No model in the installer** (1.3.4: the built-in Standard / Moonshine was removed, the owner's wish). `build.bat` has
  two steps again (npm install, electron-builder) and `extraResources` packs only the icon. `build/fetch-model.js` is a
  no-op stub and `build/models/` is no longer used (both can be deleted).
- **The engine's library is vendored** in `src/engine/lib/` (Transformers.js 4.3.1 and ONNX Runtime Web, unchanged; its
  README lists versions and sha256). No npm dependency for it, so nothing native (`onnxruntime-node`, `sharp`) is ever
  installed or packed. It is packed in `app.asar` with the rest of `src/` (the 27 MB `.wasm` is read from there by
  `main/stt-engine.js`). Nothing about voice to text touches `CosmoNotes.exe`.
- **The model** (Whisper small.en) is never in the installer: Settings downloads it at run time into `<data>/models/`.

## Smart App Control (SAC)

- **Smart App Control (SAC) – never modify CosmoNotes.exe.** The owner's PC has SAC **On**: it left
  Evaluation by itself, and switching it off is permanent on that PC until the April 2026 rollout reaches it.
  SAC blocks unknown, unsigned programs, and we have no code-signing certificate. Electron's own `electron.exe`
  *is* trusted (proved with `test-run.bat`). So the build must leave `CosmoNotes.exe` byte-identical to
  `node_modules\electron\dist\electron.exe`:
  - `build.disableAsarIntegrity: true` stops electron-builder embedding the asar hash (resedit) in the exe.
  - `win.signAndEditExecutable: false` stops it editing the icon/version (rcedit).
  - No afterPack / rcedit / resedit / fuses (`electronFuses`) or anything else that touches the exe.
  - The exe shows Electron's icon, so `build/installer.nsh` re-points the shortcuts to `resources\icon.ico`.
  - `build.bat` verifies this with `fc /b` after each build. If it ever says the files differ, fix the build.
  Changing the Electron version gives a new electron.exe. That's fine as long as it's an official release
  (also widely trusted), but check that it starts. The installer (`CosmoNotes-Setup-<version>.exe`) and the uninstaller are
  NSIS exes; so far SAC has allowed them. If SAC ever blocks the installer, an alternative is copying
  `dist\win-unpacked` into `%LOCALAPPDATA%\Programs\sticky-pins` (the install folder kept its old name).

## Build errors

- **Build gotcha (`spawn UNKNOWN`)**: near the end, electron-builder runs a small helper exe it just made
  (`dist\<Setup name>.exe`) to create the uninstaller. Windows Security or SAC can refuse to start it. `build.bat`
  retries once, then explains. It happened once (1.0.3), most likely when SAC switched itself on.
- **Don't look inside `app.asar` from the Claude desktop app's file tools.** That app is Electron too, and keeps the
  archive open, which breaks the next build (`EBUSY ... app.asar`) until the Claude app is restarted.
- **Build gotcha (`EBUSY ... app.asar` from a running app)**: the same error also appears when CosmoNotes itself
  (the tray icon, a `test-run.bat` window, or an install running from `dist\win-unpacked`) or an Explorer preview /
  antivirus scan has the archive open. Quit the app fully, end any `CosmoNotes.exe` / `electron.exe` in Task Manager,
  delete `dist\win-unpacked`, then run `build.bat` again. It is not a code bug.

## Saving files to the owner's folder

- The bridge can keep the OLD file while reporting success: the check after every commit is in `CLAUDE.md` →
  "Saving into the owner's folder".
