# Architecture, security and locks

Open this when changing `main.js`, `main/`, `preload.js`, IPC, windows, the tray, or anything about locking.

**`main.js` is only the entry** (start-up and the app lifecycle); the main process code is in `main/` (what each
file holds: `CONTEXT.md`). Where this file says "main.js `name`", grep `main/` for the name. The four shared variables
are properties of one object, `S` in `main/state.js`: `S.store`, `S.listWin`, `S.quitting`,
`S.listUnlockedAll` (plus the `wins` map, exported next to it). **Always write `S.store` etc.; never copy one into a local
variable or destructure it** (`const { store } = S` would keep the old value forever once it changes). Files only
`require()` files below them (no circles): `code-structure.test.js` checks that, that every `main/` file is loaded, and that
no loose `store` / `listWin` / `quitting` / `listUnlockedAll` is left.

## Architecture

- **Main process (`main.js`)** owns all state through one `Store` instance. Windows never touch the disk.
- **Note windows**: one frameless `BrowserWindow` per open note (`wins: Map<noteId, BrowserWindow>`),
  `win.noteId`, `win.revealed` (true after the password was typed in *that* window).
- **New notes:** `createNote` (main/note-window.js) returns a promise of the note's id, settled by the
  window's `win.ready` when it shows (or closes first). `note:new` / `list:new` return it, so the + button spins a ring
  (`.busy`) until every note it asked for has shown (seconds on a slow PC). Every click makes a note (the owner's wish:
  spamming + is allowed); don't add a guard that drops clicks.
- **A note window is kept ready** (1.5.20, main/spare-note.js): hidden, its page loaded, in no note's name (not in `wins`,
  no `noteId`, `BrowserWindow.getAllWindows()` has it). `openNoteWindow` takes it (`takeSpare`) or makes a new one
  (`makeWindow`); the next is made 2.5 s after the last note opened. Rules: what a page does before its `note:get` answers
  runs in the spare too, maybe for hours, so nothing there may need a note, read a setting or open a window; anything a
  window needs from its note is set in `openNoteWindow` after the take, not in `makeWindow`. It shows on the page's
  `note:drawn` (4 s at most), not `ready-to-show`. Tests have none unless `app.start({ spare: true })`.
- **A second start loads almost nothing** (1.5.20): the taskbar's lines start CosmoNotes again, so main.js `require()`s only
  electron and main/os.js before `requestSingleInstanceLock`; the running app's code is main/start.js (`code-structure.test.js`).
- **List window**: a single window (`listWin`) with a hidden title bar plus overlay window buttons.
- **Tray icon**: New note, All notes, Bring notes to front (also unrolls rolled-up notes), Start with Windows,
  Quit; also "Panic: hide all notes" while the panic button is on, "Reopen notes" while the panic closed some,
  "Update to X…" while a newer version is known, "Downloading / Installing the update…" while it runs.
  Closing every window keeps the app running in the tray. Single instance: launching again brings the
  notes up (without unrolling) and shows the list; launching with `--new-note` (1.4.54: the taskbar button's right-click
  menu → New note, `setJumpList` in main/tray.js) only makes a new note, also as a first start (instead of the list). Clicking the tray icon and launching again also reopen what the
  panic button closed (`comeBack`, main/tray.js).
- **IPC** (see `preload.js` for the renderer side):
  - note window: `note:get`, `note:update`, `note:update-sync` (used on unload), `note:dates`,
    `note:new`, `note:duplicate`, `note:close`, `note:trash`, `note:hover`, `note:unlock`, `note:relock`,
    `note:set-locked`, `lock:set` (`{current, next, kind}`, kind = 'pin' | 'password'), `note:minimize`, `note:maximize`, `att:save`,
    `rec:start`, `rec:chunk`, `rec:end`, `rec:done` (a voice recording written while it is made, `main/recordings.js`;
    a hidden locked window can't start one),
    `att:pick-images`, `att:open`, `open-external`, `list:show`, `ink:show`, `ink:drag`, `ink:size`, `ink:drop`, `ink:hide`
    (the toolbars' and menus' own windows outside the note: `ui-gotchas.md` → "Drawing toolbar outside the note"), `stt:start`, `stt:audio` (send), `stt:stop`, `stt:cancel`,
    `stt:transcribe` (voice to text, below), `remind:set`, `remind:act` (reminders, below)
  - list window: `list:get`, `list:new`, `list:duplicate`, `list:open-note`, `list:close-note`, `list:trash`,
    `list:restore`, `list:destroy`, `list:empty-bin`, `list:bring-front`, `list:set-locked`, `list:favorite`, `list:apply`,
    `list:edit` (the Edit sheet: title + colour; Edit design: also `opacity` and `fx`, neither an edit; `fxKeys` changes only those effect settings), `list:unlock-all` / `list:lock-all` (the Locked tab),
    `groups:make`, `groups:move-up`, `groups:move-to`, `groups:ungroup` (= move-up for a note),
    `groups:make-from`, `groups:dissolve`, `groups:rename`, `groups:update` (name/style/color), `groups:trash`, `groups:set-locked`, `groups:reveal`, `groups:hide`, `settings:set`,
    `backups:list`, `backups:now`, `backups:restore`, `backups:open-folder`, `data:open-folder`, `app:locale` (both windows: the PC's region format for a typed reminder date), `stt:status`, `stt:use`,
    `stt:download`, `stt:download-cancel`, `stt:remove`, `stt:test` (Settings → Voice to text), `update:status`,
    `update:check`, `update:install`, `update:cancel`, `update:open-page` (Settings → About, below),
    `list:remind-get`, `list:remind-set` (a note's reminders, below), `solo:get`, `solo:set`, `solo:act`, `solo:remove`,
    `solo:lock` (1.4.55: reminders of their own)
  - main → windows: `notes:changed` (list reloads), `settings:changed` (`{spellCheck, hasPassword, lockKind,
    lockLen}`), `note:look` (a note's colour/font/lock/rolled changed from outside), `note:lock-now` (note became
    locked from the list: the window saves, then calls `note:relock` and hides), `note:win-state` (`{maximized}`), `list:nav` (mouse back/forward
    buttons sent as Windows app-commands), `stt:event` (a voice-to-text job's draft / final / status / progress / ready /
    error, to its note window only), `stt:changed` (Settings → Voice to text, to the list), `update:changed` (the
    update's status, to the list), `update:show` (go to Settings → About's updates: the tray's line), `remind:ring` (reminders
    that just went off, to their note window: it plays the sound)
  - the voice-to-text engine window talks only `engine:msg`, both ways (`src/engine/preload.js`)
  - the reminders' pop-up (1.4.55, src/ring.html): `ring:get`, `ring:act`, `ring:unlock`, `ring:size` (send); main → it:
    `ring:list`
  - `note:ctx` (main → note: the text's right-click lines, by id) / `note:ctx-act` (the one picked), `win:touch`
    (any window: pressed, comes up)
  - **No native message boxes.** The list window asks every question with its own app-styled `modal()`
    (list/settings-menus.js) and only then calls main (`list:destroy`, `list:empty-bin`, `backups:restore` don't ask
    themselves). The only native dialog left is the photo file picker (`att:pick-images`).
- `note:update` only accepts keys in `EDITABLE` (main.js). Changing `html` or `title` bumps `updatedAt`.
  Other changes (colour, position…) don't count as edits.
- Speed rules: `store.update` only runs `normalizeInk` when `ink` is in the patch (the stored drawing is already
  clean). `applyPatch` re-applies window state (`applyState`) only for opacity/pinned/colour; text/title only call
  `setWinTitle`. The list reuses unchanged cards: anything a card shows or its buttons use must come from the data
  that's JSON-compared in `noteEl`/`groupEl`, or the card would go stale.

## Security model

- `contextIsolation`, `sandbox`, no `nodeIntegration`, a CSP in each HTML file, and the app menu removed.
- Navigation is blocked. Links open in the real browser only for `http/https/mailto`.
- Permissions: microphone (audio only) and clipboard write. Everything else is denied.
- Pasted HTML is sanitized with an allow-list (`cleanTree`, src/note/content.js).
- `cosmomodel://engine/` is answered only on the voice-to-text engine's own session (see below); the note and
  list windows can't load it.
- Attachments are served through the custom `stickyfile://att/<name>` protocol. Names are validated by
  regex and `path.basename`. The scheme name `stickyfile` is kept from 1.0.0 because it is stored inside
  note HTML, so **don't rename it**.

## Locks and hidden notes

- **Encryption (the owner's wish).** `main/crypt.js` explains it at
  the top. Rules that aren't obvious from the code:
  - The **recovery key** is the recovery story: without the PIN and without it, encrypted notes are gone. Never add a
    "reset by editing settings.json" for encrypted notes, and never weaken `KDF_N_PW` (it is what makes PIN guessing slow).
  - While `settings.crypt` exists, `settings.lock` is the marker `'encrypted'` (`install` puts it back): the PIN is checked
    by opening the key (`checkPassword` is **async**: always `await` it). No quick hash may sit next to the keys.
  - The store writes every note through `S.store.sealer` (`diskForm`): writeNow **and** backups. Anything new that writes a
    note to disk must go through `diskForm` too, or locked notes leak in plain text.
  - In memory a note is sealed (`n.enc` set, secret fields empty) until the PIN is typed (`openAll`). A sealed note counts as
    locked (`isLocked`, `hiddenInList`), is written back unchanged, and must never be "saved" from its empty fields.
  - `SECRET` (constants.js) = what is hidden from windows **and** what is sealed: title, html, text, firstImage, ink (and
    remindMsg, tags). A new field with note contents belongs in both `SECRET` and `SECRET_FIELDS` (crypt.js),
    with its empty value in crypt.js `blank()` and in locks.js `viewOf`.
  - Photos / drawings / voice of a locked note are sealed files; `note.encAtt` lists them so `sweepAttachments` keeps them.
    Read attachment bytes only through `attachmentBytes` / `openableCopy` (a sealed file is useless otherwise).
  - `syncSeals` (start-up and every `notifyList`) seals or opens files whose lock changed; only those are written.
  - "Turn off" keeps the keys (old encrypted backups must stay openable) and only stops sealing (`crypt.off`).
    If encryption is off and both the PIN and recovery key are lost, deleting `"crypt"` and setting `"lock": null` in
    settings.json resets it; only backups made while it was on are then lost.
  - **Backups (the owner's wish):** copies in `backups/` of a note that is locked now, or was locked when that
    backup was made (its own lock or a locked group in that backup's `groups.json`), are sealed where they are
    (`sealBackups`): one full pass (`crypt.backupsSealed`, again after turning encryption back on), then only a note that
    just became locked (`backupsDone` in `syncSeals`). New backups are sealed by `diskForm` anyway.
  - **Setting up tries everything first (`makeKeys`)**: seal + open a test note, the key locked and opened again
    with the PIN and the recovery key. If anything throws, nothing is saved, `lastError` goes to the list (`status().error`),
    and `lock:set` falls back to the old `salt:hash` so the PIN still works. Reason: the owner's PC never got encrypted in
    1.1.30, and this cloud workspace can't run Electron's own crypto library (BoringSSL) to check; only his PC can.
  - **Notes locked before 1.1.30 wait for the PIN** (the private key needs it). `status().needPin` makes main open the list
    at start (`ipc-crypt.js`) and the list ask for the PIN (`showKeyIfNeeded`).
  - Format versions: `enc.v` / file magic 2 (`CNSEAL2`) = AES key from SHA-256 (1.1.31); 1 (`CNSEAL1`, HKDF) = 1.1.30, still
    read. The temp copies for "Open" are deleted at start and on quit.
- **Locks: what "locked" means.** A note is locked if `note.locked` is set or any group in its chain is
  locked (`isLocked`, `lockedBy` = 'note' | 'group' in main.js). Note windows have `win.revealed`, which is
  true while that window may show contents (set at open for unlocked notes, after the password, or when opened
  from a group already opened in the list). The list window has `listOpenGroups` (groups opened with the
  password, cleared when the list closes). `list:get` blanks the text/photo of notes that are locked or sit in
  an unopened locked group (`locked: true` = show as a locked card, `ownLock` = the note's own lock) — except a note
  whose open window is unlocked (`win.revealed` and not `win.lockPending`, the owner's wish): it shows in the
  list too (`openUnlocked: true`) until that window is closed or locked again. A note
  locked by its group can't remove the lock from inside the note ("Locked with its group").
- **Unlocked for now (the owner's wish):** `unlockedForNow` (`main/list-visibility.js`) holds the note and group ids
  unlocked from the list ("Unlock…") until CosmoNotes quits. **Memory only: never save it** (a restart must lock them
  again). The lock itself (`n.locked` / `g.locked`) stays, so the note stays sealed on disk. `openForNow(n)` is the check
  for "may show" (list, opening a window, `hideNewlyLocked` leaves it open). Locking, removing a lock, "Lock again" (list,
  note, Locked tab) take ids out. "Remove lock…" is the only way to remove a lock from the list.
- When a note becomes locked from outside (list right-click, locking its group, dragging it into a locked
  group), main sends `note:lock-now`. The window first saves what was typed, then hides. Never hide it
  directly from main, or the last keystrokes would be lost.
- **Recording while a note gets locked:** the window puts the chip in and saves before it hides (`relock`,
  `lockNow`); when it can't (already hidden), `rec:end` with `kept` makes main add the chip. The `.part` file of a
  locked note being recorded is plain until it is finished; then the note's next save seals it (or `sealLoose` after a crash).
- The renderer of a hidden locked note must never save: `changed()`/`saveNow()` return early when
  `hidden`, and `applyPatch` takes only `WHILE_HIDDEN` (pinned, clickThrough, rolled) from a hidden window. Keep both guards.
- List cards for locked notes get `text:''` and `firstImage:null` from main, so never send content to the list.
- **Nothing of a hidden locked note or group changes until it is unlocked (the owner's wish).** While its lock hides it, it can only be picked, unlocked or have its lock removed (and opened: its
  window asks for the PIN), and moved (1.4.82, the owner's wish: where it sits, never what is in it). Main is the guard:
  `applyPatch` (`WHILE_HIDDEN` only), `note:duplicate`, and every list action that changes a note or group
  (`list:favorite` / `edit` / `apply` / `duplicate` / `close-note`, `groups:rename` / `update` / `apply` / `dissolve`)
  refuse a note `hiddenInList` or a group `groupShut` (locked and not open in the list, or inside one). Moves
  (`groups:make` / `make-from` / `move-to` / `move-up` / `move-many`, Undo / Redo in move-history.js) take a hidden note or
  shut group like any other, but never put anything into a shut group and never move what is inside one (`insideShut`):
  the list doesn't show it. The windows only hide what would be refused: the list's `isShut` (list/base.js: menu = Select +
  lock options, no card buttons, star shown only, `bulkParts(all)` for locking, the Bin and moving, no Edit design; shut
  cards can be dragged), the note's ⋯ menu and effects button (note-text.css). A new action on a
  note or group needs the same check in main. The exceptions (the owner's picks): Snooze and Done on a reminder that
  rings, when that reminder doesn't ask for the PIN (`unlock` off; `remind:act`); and renaming or deleting a tag in every
  note (Manage tags, `main/ipc-tags.js`): when a hidden note or shut group has it (or a note is still sealed), only with
  the PIN in that same call (`pinCheck`), and then the hidden ones change too.

## Evening colours and the panic button

- **One clock, in main** (`main/evening.js`): every 30 s it works out the phase (0 = day, 1 = evening, `src/evening.js`
  `phase`) and, only when it changed (steps of 0.01), sends it to every note (`note:evening`) and the list
  (`list:evening`) and sets each note window's background (`paperOf`). Windows never keep time themselves, so a note
  and its card always agree. A setting change sends it at once (`pushEvening(true)`). The phase is sent whether or not
  Settings has evening colours on: a note can turn them on for itself.
- **The palette is one list** (`src/evening.js` `PALETTE`), the window CSS only mixes (`color-mix` in oklab of `--d-*` and
  `--e-*` by `--eve`). A new light paper colour needs an evening shade there (and `evening.test.js` checks dimmer +
  contrast ≥ 7 with its ink); a dark one needs none.
- **The panic button** (`main/panic.js`) closes windows with `closeNoteWindow` (each saves on unload, a recording becomes
  a voice note as on any close), then `coverAll(keep)` (the same "Lock again" as the Locked tab) and closes the list
  window (closing, not hiding: nothing of it is left in a window). `keep` = notes with `panic === false`: their window,
  its unlock and their own "unlocked for now" are left alone (the owner's pick).
- **The shortcut is global** (`globalShortcut`): registered only while `panicOn` and a key is set; a letter, digit or sign
  needs Ctrl, Alt or the Windows key (`validKey`, the list checks the same). Settings waiting for a new one sends
  `panic:capture` so the old one is let go meanwhile; `will-quit` lets go of everything. If Windows refuses it (another
  app has it), `list:get` says `panicKeyError: 'taken'`.
- **`settings.panicClosed`** is saved, so "open CosmoNotes again" also works after a quit: start-up reopens them after
  the notes that were open. Reopened locked notes open hidden (their window asks for the PIN).

## Voice to text

Speak to text and Transcribe. Files: `main/stt-engine.js` (engine window, protocol, session), `main/ipc-stt.js` (jobs,
Settings), `main/stt-models.js` (the list), `main/stt-download.js` (the download), `src/engine/` (the page), `src/note/speech.js`
(the note window's side), `src/mic-worklet.js`. Rules that aren't obvious from the code:
- **The engine** is one hidden window owned by main, made on first use and closed after 3 idle minutes (while no job
  runs). It is sandboxed, has its own small preload and its own in-memory session `cosmonotes-stt`: no permissions,
  `will-navigate` / `will-redirect` / new windows refused, and every request that is not `cosmomodel:`/`data:`/`blob:` is
  cancelled (so the engine can never reach the internet). `cosmomodel://engine/` serves a fixed list only (`route`):
  the page, `/engine.mjs`, `/engine-core.mjs`, `/lib/<LIB_FILES>` and `/models/<id>/<file>` for the
  files of the set that is installed; anything else (`..`, unknown names, a query string) is a 404. Every answer has
  COOP/COEP/CORP (cross-origin isolation = multi-threaded WASM). The page's CSP: `script-src 'self' 'wasm-unsafe-eval'`
  plus the import map's sha256; no `blob:` (the prototype's report-only check never saw it needed), no eval.
- **The import map is fixed** (`IMPORT_MAP` in stt-models.js): `@huggingface/transformers`, `onnxruntime-web/webgpu`,
  `onnxruntime-common` → files in `src/engine/lib/` (vendored; its README says from where). ONNX Runtime loads its
  `.wasm`/`.mjs` from `/lib/` (`wasmPaths`); Transformers.js reads models from `/models/` with remote models off and
  every cache off, and its `fetch` refuses other origins.
- **Jobs never outlive their note window**: closing it, a crash of its page, or the window being hidden (locked) ends
  them; every message to the window and every audio piece from it checks `mayShow` (the note unlocked or this window
  revealed). Main never writes the text into a note: the window inserts it (the usual guards stay: a hidden window
  gets nothing and never saves). One Speak to text at a time (another window gets `busy`); Transcribe jobs wait for each
  other; the engine runs the model one piece at a time (`asrLock`), so a Transcribe can run during a Speak to text.
- **One model** (the owner's wish): Whisper small.en (`MODEL` in stt-models.js), downloaded in Settings. There
  is no choice and no built-in model (Standard / Moonshine is gone). Not downloaded: `stt:start` / `stt:transcribe`
  answer `{ error: 'nomodel' }` before anything starts (the window says "Voice to text isn't downloaded yet. Get it in
  Settings."). While a job runs, the next one uses the model already loaded. A model that fails to load (a graphics card
  problem) = the job fails (the recording is kept); `startError` shows in Settings. No other model is tried.
- **Live or after you stop** (`modeOf`): Settings → "Words appear" (`settings.sttWhen`: `live` | `stop`).
  Not set: by the installed set (there is no "Test my computer"): the graphics card's = live, the processor's = after
  you stop; only then does the window say "On this device, the words appear when you stop." (`ready` event `auto: true`) (Whisper's live pieces are padded to 30 s: 1.2–1.6× on the owner's CPU). Not
  `live` = the engine holds every piece's text until Stop (no drafts). The engine's safety net stays: more than 5 s
  behind = no more drafts for that session.
- **Speak to text and the recording**: it is the voice-note recorder (`rec.stt`). Normal finish = `rec:end 'discard'` (the
  clip is deleted at once). Cancel or a failure = `rec:end 'save'` (a voice note where the text was). Closing / locking =
  `stopRecordingNow` → `sttAbortNow` first (the caret goes to the marker), then the recorder's `kept` path.
- **Only main goes online**, and only on Download (from huggingface.co at the fixed commit). The engine window can't.
  Nothing comes with the installer.

## Updates

- **`main/updater.js`** (the feed, the download, starting the installer) and **`main/ipc-update.js`** (IPC, when to
  check, Install, `showUpdate`). The tray (`updateLine`) and the list (`paintUpdate`) only show `updater.status()`:
  `state` = idle | checking | none | checkfailed | available | downloading | installing | failed (`failure`: 'download'
  or 'start'), `latest`, `pct`, `size` (the installer's bytes, for "Downloading… 40% of 95 MB"), `page` (the release's page),
  `checkedAt` (the last check that got an answer) and `fail` (1.4.93: `{ reason, status, detail, at }` of the last
  failed check, until one gets an answer; `whyFailed` sorts the error into offline | timeout | blocked | server | bad |
  other; About shows it).
- **The feed**: `https://github.com/vkashirski/CosmoNotes/releases/latest/download/latest.yml` (electron-builder's,
  published by `.github/workflows/release.yml`; drafts and pre-releases are never "latest"). `parseLatest` reads it
  without a YAML library and refuses anything but `CosmoNotes-Setup-<version>.exe` with a size and a sha512. The
  installer comes from `…/releases/download/v<version>/<file>`. A test points both at a local server (`setPlace`).
- **When**: the installed app only (`app.isPackaged`) and while `settings.updateCheck` is on: 30 s after start, then an
  hourly tick that checks when `due`: a day after `checkedAt`. A failed check is not a done one (1.4.93: it used to
  count, so a PC offline at start waited a day): it tries again in 10 minutes (`RETRY`), and waking from sleep runs the
  tick a minute later. These checks are quiet: a failure shows only in About ("Couldn't check" and why), and a newer
  version already known (`available`, `failed`) stays as it was. `npm start` can check, but Install says it is for the
  installed app.
- **Showing a newer version** (list/settings-menus.js `paintUpdate`): one class, `body.hasupd`, and CSS puts the dot on
  every Settings button (tab bar, sidebar, rail), About's heading and About in Settings' list. Never a class on one
  button: the sidebar is drawn again by `paintSide`. `available` also shows `#updPop` at the bottom right of the cards
  (`paintUpdPop`; Later hides it for that version until the next start).
- **Install** (asked first in the list): refused while a recording or voice to text runs (`busy`: `isRecording`,
  `sttBusy`). Download to `%TEMP%\CosmoNotes-update\<file>.part`, size + sha512, rename; a file already there that
  matches is used again. Then `quitWhenFree` (waits for a recording that started meanwhile) → `S.quitting`, `app.quit()`:
  windows save on unload, will-quit finishes recordings and flushes the store, then `finishUpdate(e)` (last in
  will-quit) stops the default quit, starts the installer detached with `--updated --force-run` and `app.exit(0)`s
  once Windows says it started. 1.4.49: **not silent** (no `/S`): electron-builder's one-click window ("Installing,
  please wait..." with a progress bar) shows while CosmoNotes is closed. With `--updated`, its check for a running
  CosmoNotes waits and closes it without a question (`_CHECK_APP_RUNNING` in app-builder-lib's
  `allowOnlyOneInstallerInstance.nsh`; an older electron-builder asked "CosmoNotes is running": check that macro if
  electron-builder is ever changed). It opens CosmoNotes when done (`runAfterFinish`; `--force-run` too). If Windows refuses it (`error`: Smart App Control, antivirus): `app.relaunch` with
  `--update-failed=<version>`, and that start shows Settings → About ("Couldn't start the update", the page). No answer
  in 15 s: it leaves anyway. Never run the installer before the store is flushed.
- **At start** `cleanup` deletes `CosmoNotes-Setup-*.exe(.part)` from the temp folder (one still running stays).
- **What's new** (1.4.49): `src/news.js` (`NEWS`, newest first, each `items` (the big features only, often `[]`), and
  optional `other` and `fixes`; `since`, `changes`, `lines`), loaded by the list. main.js calls
  `markVersion` before the first run is marked done: `newsFrom(settings, version)` is `settings.seenVersion` (or 1.4.48
  for an install that ran before but has none) when this version is newer, else null (a first install, the same one,
  an older one); then `seenVersion` = this version is saved. `startUpdates` calls `showNews(from)` 2.5 s later (not
  after a refused start): the list opens and gets `update:news` `{ from, to }`; list/settings-menus.js `showNews` puts
  every change of the versions after `from` (`changes`) in a pop-up with no version numbers (1.4.52, the owner's wish):
  the `items` as a list, then two `<details class="fold">` that start closed (1.4.57, the owner's wish): "Other updates"
  (`.nother`; "Small updates" when there is no big feature) and "Bug fixes" numbered (`.nfix`; one: "Fixed a bug"; `newsFold`). Nothing in any of the three: no pop-up.
  It only shows up by itself: About has no What's new row (1.4.59, the owner's wish). The release page's notes
  are the version's own lines in the same three parts (GitHub `<details>`), or "Small changes behind the scenes."
  (`build/release-notes.js`). How to write them: CLAUDE.md → "What's new".
- **Network**: like the model download, only main goes online, only to github.com (and the download host it redirects
  to). Nothing about notes or the PC is sent: two plain GETs.
- **A Mac and Linux (1.5.0)**: `status().how` says the way. `'swap'` (a Mac's .app, a Linux AppImage, when CosmoNotes
  can write its place: `swapTarget`): Install, from its own feed (`feed()`: latest-mac.yml naming
  `CosmoNotes-<v>-mac.zip`, latest-linux.yml naming `CosmoNotes-<v>-linux.AppImage`; build/update-feed.js writes them in
  the workflow) with the same size + sha512 check. A Mac's zip is unpacked right after the download (`unpackMac`: `ditto
  -x -k` into `.CosmoNotes-update` beside the app, the same disk; no .app inside = a failed download, nothing closes).
  On quit, after the flush, `finish` calls `swapNow`: a Mac renames the old app to `.CosmoNotes-old.app` and the new one
  into its place; the AppImage is copied to `<file>.update`, chmod 755, renamed over the old file (the running one keeps
  its open copy). Then `app.relaunch({ execPath })` (the new program; it starts once this one has left, so the single
  instance lock is free) and `app.exit(0)`. A step that fails puts the old app back and relaunches it with
  `--update-failed=<v>` ("Couldn't start the update"). `cleanup` at the next start removes `.CosmoNotes-old.app` and
  `.CosmoNotes-update`. No installer window: Install's texts say so (list/settings-menus.js). A download from the app
  gets no quarantine flag, so Gatekeeper doesn't ask again. `'page'` (a .deb in /opt: it needs root; an app run from the
  .dmg's disk `/Volumes/…` or moved aside by App Translocation; a folder that isn't the person's): the check reads
  latest.yml for the version, About and the pop-up show Download (`getUpdate`: `update:open-file` →
  `shell.openExternal(file)` = this system's file, `fileName`: `-mac.dmg`, `-linux.AppImage`, `-linux.deb`, and a
  toast); `download()` and `update:install` do nothing (`error: 'page'`).

## Reminders

- **The rules are `src/reminders.js`** (times, repeats at the local clock time of `start`, `ring` / `done` / `snooze`,
  `hiddenNow`, the words); store.js cleans with it, main and both windows use it. **`main/reminders.js`** keeps the one
  clock: one `setTimeout` for the next reminder of any note, at most 60 s ahead (so a PC that slept catches up), and
  `powerMonitor` `resume` / `unlock-screen` check at once, and so does a note back from the Bin (1.4.43: `store.restore`
  calls `store.onRestored`, set in `startReminders`, for Restore, Undo and a backup alike). `check(now)` rings everything due (tests call it with a time).
- **Going off** (`popUp`): the window opens (`openNoteWindow`, not focused) or comes up (restored, unrolled, `moveTop`), with
  no move; a window that wasn't open first gets `placeForRing` (its place if its top bar is on the monitor with the mouse,
  else that monitor's top-right corner). `applyState` keeps it on top while a reminder rings (`onTop`), `flashFrame`. The
  sound is the window's: `remind:ring` to a loaded window, or `win.ringIds`, handed over once by `note:get` (`ring`) to one
  still loading (`win.ringLoaded`). What rings is in the note's data, so the strip is right after a restart; ones still
  ringing at start come back quietly (`startReminders`). The panic button's notes (`settings.panicClosed`) don't open.
- **Hiding** (`settle`): `hiddenNow` closes the window (`closeNoteWindow`: the window saves on unload); start-up doesn't open
  such a note; the list leaves it out (`remHidden`, list `live`) unless the filter or `remindShowHidden` shows it. Opening it
  from the list still works.
- **Surprises** (1.4.41, the owner's wish): a reminder with `surprise` never leaves main until it goes off: `viewOf`
  (locks.js), `list:get` (ipc-groups.js) and `list:remind-get` / `list:remind-set` send `REMIND.shown(…)` and only those
  reminders' messages. So no window, filter or setting can show one, and nothing can change or cancel it (the owner's
  pick: no way back early; the Bin and the backups still have the note). `setReminders` keeps the surprises the window
  never saw, with their messages. `REMIND.ring` clears `surprise` (a repeat is a normal reminder after its first ring).
  A surprise never hides its note (`cleanOne`: "hidden until it goes off" on the card would give it away).
- **Changes**: windows send only what the panel sets (`setReminders` takes time, repeat, sound, hide, unlock, surprise); a reminder
  whose `start` and repeat are unchanged keeps its state, a new time starts again (`firstAt`); one for a time that has passed
  rings at once. Not an edit (`updatedAt` stays). So the panel sends a repeat's old `start` and repeat object when
  its time and days are as they were (`plan` → `F.keep`), and a changed repeat starts at its first time from now (`nextFrom`
  from now): never a start in the past. Repeats it can't show as week days (every month, every N, an end) stay as they are.
- **Secrets**: `note.remindMsg` is in `SECRET` and crypt.js `SECRET_FIELDS` (one `blank()` for the store's writes and the
  backups): sealed with a locked note, `{}` while sealed, `null` in a hidden window, never in `list:get` (only `list:remind-get`,
  which refuses a note `hiddenInList`). `note.reminders` stays plain: main needs the times before the PIN.
- **Reminders of their own** (1.4.55, the owner's wish: no note). `S.store.solos` (reminders.json, data-model.md). The same
  clock (`arm` / `check`: `REMIND.soloDue`; `pruneSolos` drops past ones after 30 days) rings them in **the pop-up**
  (main/ring-window.js, `showRing`): one window for all that ring, top-right of the monitor with the mouse, `showInactive`,
  `screen-saver` on-top (`enforcePinned` calls `ring.lift()` after the pinned notes; `win:touch` lifts it too), its taskbar
  button flashing, as tall as its cards (`ring:size`). Only Snooze / Done end it (closing it by hand while one rings is
  refused; quitting isn't). Its sounds go once (`take`). Done: `REMIND.soloDone` (a repeat waits; a one-off is past).
  - What a window sees is `REMIND.soloSeen(r, open)`: never `enc`; a locked one's message only when `open`. The list:
    `list:get` `solos` (never a surprise; `open` = Unlock all). `solo:get` gives one to change: a locked one needs Unlock
    all or the PIN (`{ error: 'pin' }`), which allows one change (`listMay`). Changing, deleting or unlocking a locked one
    needs it (`mayChange`); Snooze / Done never do. The pop-up: `open` = the PIN typed in it (`ring:unlock`, `win.revealed`).
  - A surprise never leaves main until it goes off: not in `list:get`, not in what `solo:set` answers, refused by
    `solo:get` / `solo:remove` / `solo:lock`, untouched by `solo:set`.
  - Locked: crypt.js `soloSealer` seals the message alone (`SOLO_AAD`) while encryption is on; `openAll`, `syncSeals`
    (file and backups: `sealSoloBackups`) and turning encryption off cover them like notes. Lock needs a PIN set
    (`hasPin`; the list's panel asks for one first: `ensurePin`).

## Which window is on top

- **Rule (the owner's wish):** the window opened or touched last is on top: a note, its toolbars and menus outside it, the
  list. Pinned notes stay above the rest (Windows' on-top layer); among them, the one pinned or touched last (`raisedAt`,
  `enforcePinned` every 2.5 s). A note's windows outside it are its children: always above their note.
- **Why main has to do it:** Windows raises a window only when a click gives it the focus. Most windows outside a note are
  `focusable: false` (the keyboard stays in the note), and a window that has the focus already doesn't come up when
  another of ours came up over it without taking the focus.
- **How:** every page sends `win:touch` on `pointerdown` (capture): the note's page (`touch('')`), each outside window's
  document (`touch(kind)`, set up in `barOut`; also right after one is shown), the list. `touchNote` (note-window.js):
  `raised(win)`, `win.moveTop()`, then `liftBars(win, kind)` (ink-window.js) moves its visible outside windows up in their
  `liftedAt` order (stamped when made and when touched), the touched one last. A note pinned over apps gets a peek while
  it doesn't have the focus. Nothing is saved, nothing takes the focus, so a hidden locked note may do it too.
- **Only when it has to (1.4.66):** while the note or one of its outside windows has the focus (`familyFocused`), the note
  is in front and its windows are over it in order, so `touchNote` only calls `liftBar(win, kind)`: the one pressed moves
  up if it isn't `win.barTop` already, and not at all if it can take the focus (`FOCUSABLE`: Note settings, Manage tags,
  the reminders panel; Windows raised it with the click). The full `moveTop` of the note and `liftBars` runs only when another app is in front.
  Moving every window on every press made Note settings and Manage tags outside the note twitch at each click.
- A new window outside a note: a kind in `BAR_FRAMES` / `BAR_KINDS` (ink-geometry.js); made with `barOut`, it touches by
  itself. The note's menu is one (`'more'`: » and every right-click menu, `showMenu`): placed with `showAt`, shown
  on a rolled-up note too (`SHOWS_ROLLED`). The text's right-click lines come from main by id (`note:ctx`, main/web.js);
  the one picked goes back (`note:ctx-act` → `runCtx`, only ids of the last menu): no native menu in a note window.
  1.4.71: a sub-menu opens beside its line (`lay`); the first list stays put on the screen, so a sub-menu on the left or
  higher up moves the window: `barOut` `moveBy(dx, dy)` sends its new place and size in one `ink.show` (not the size
  first: the window grew from its old corner, then jumped). The reminders panel is one too (`'rem'`, 1.4.71).
- **Make a pop-up's window before showing it (1.4.71):** a window opened (`window.open`) in the same step as a pop-up
  goes from hidden to shown makes Chromium skip that step's ResizeObserver calls, so nothing that watches the pop-up's
  size hears it open ("More" in Note settings and the reminders panel). `openPop` calls `out.warm()` first, then shows it.

## App pins

- **What:** right-click a note's pin → "Pin over" (`src/note/pin-apps.js`): tick apps (or one workspace / file of an app).
  `note.pinApps` = `[{ app, part }]`; a note with some **mirrors its app** (`stateOf`): one of them in front = `'top'` (on top,
  like any pinned note); open but behind another app = `{ under }` (not always-on-top, `moveAbove('window:<hwnd>:0')` its
  app's nearest window: `place`, `win.appBehind` / `win.appUnder`; `note-state.js` `onTop(n, win)` reads it, so every
  `applyState` keeps it behind); none open (closed or minimised: WebRTC's list leaves minimised windows out) = `'hide'`
  (1.4.28: the note is minimised, so it stays in the taskbar).
  Every app = the normal pin (`pinApps: []`); unpinning forgets them (store.js keeps them only while `pinned`).
- **Which app is in front** (`main/app-pin.js`): `desktopCapturer.getSources({ types: ['window'], thumbnailSize: 0×0 })`
  gives the windows with their titles, front to back (EnumWindows order). Our own windows (`BrowserWindow.getAllWindows()`,
  by `getNativeWindowHandle()` against the source id `window:<hwnd>:0`) are skipped: the notes are always on top, so they
  come first. The first one left is the app in front. Nothing native (a `.node` module or koffi would be an unsigned DLL,
  and PowerShell's `Add-Type` is blocked in Constrained Language Mode, both Smart App Control trouble). Not confirmed on
  a real PC yet: the order, the cost. Another app's always-on-top window counts as in front.
- **An app is its program (1.4.68), the title gives only its parts:** every app writes its title its own way (1.4.47's
  " | " split for Teams failed on real titles), so the app is never worked out from the title when the program is known.
  PowerShell (`readMainWindows`, ~0.5 s) runs only when a window shows up that hasn't been asked about
  (`learnPrograms`, `asked`); answers are kept per window (`programs`). It answers for every window in the list by its
  handle (1.4.88: UI Automation `AutomationElement.FromHandle(h).Current.ProcessId` → `Get-Process` by id; the handles
  go into the script as digits only), plus each program's main window (`MainWindowHandle`, with `MainWindowTitle`).
  Main windows alone are one window per program: before 1.4.88 a second VS Code window was known only by a title ending
  like its main window's, so VS Code windows titled with just their folder (a custom `window.title`) each showed as an
  app of its own. `Add-Type -AssemblyName` (a signed framework assembly, nothing compiled) is blocked in Constrained
  Language Mode; it sits in a `try`, so there the main windows are all there is and the title ending is the fallback
  (`tails`: works while that main window is minimised). ApplicationFrameHost (UWP apps' frames) is left out: those
  windows go by their titles. `windowOf` cuts the title into parts without the app's name; a title that doesn't
  split is one part. A rule with `exe` matches that program and a part anywhere in the title (or the whole title).
  Unknown program (PowerShell failed or blocked, no main window seen yet): the window and the old rules (no `exe`) go by
  `parseTitle` as before (the last part after " - " / " – " / " — " / " | " is the app; store.js `cleanPinApps` still
  turns a pre-1.4.47 whole Teams title into app + chat). `pin:apps` gives each app `exe` and `was` (how an old rule
  named it) so `src/note/pin-apps.js` `resolve` shows an old rule under its app and saves it with `exe` at the next
  tick. Browsers (`BROWSERS`, `BROWSER_EXES`) get no parts. Tests never start PowerShell: tests/helpers/app.js answers
  for it from `E.__programs`.
- **The watch** is on only while an open note is pinned over apps (`sync`, called by `changed()` from `applyPatch`,
  `openNoteWindow` and a window's `closed`), and its clock (every `POLL_MS`, 0.5 s) ticks only while the focus is in
  another app (`focusMoved` on the app's `browser-window-focus` / `-blur`): reading the list made every note's drag
  hitch twice a second. While one of ours has the focus, ours is the app in front and nothing else can come in front;
  when the focus leaves, a check runs at once. Turning the watch on always checks once, focus or not (`mayShow` waits for it). One check at a time (`poll`); `check()` waits for the one running
  and runs again (tests call it). A list that fails or takes over `SLOW_MS` sets `broken`: every note shows.
- **Minimised, never closed (1.4.28, the owner's wish; was `win.hide()`, which took it off the taskbar as if closed):**
  `apply` sets `win.appHidden`, `showInk(win, false)` and minimises (`minimise`: `setMinimizable(true)` + `minimize()`,
  like its own button; note-window.js's `restore` sets it back to `false`, and its `minimize` handler leaves `appHidden`
  ones minimised). "Shown" is `onScreen` (visible and not minimised: Electron's `isVisible` is false while minimised on
  Windows). Showing uses `showInactive` (restores without the focus; not confirmed on a real PC yet) only once the window
  has loaded (`win.loaded`, set in `openNoteWindow`'s `showIt`, which asks `mayShow` first: a note opening pinned over
  apps waits for the first check, minimised, instead of flashing; `place` sets `appBehind` before it shows and `shown`
  moves it above its app after). A click on it in the taskbar (or anything else that restores it: the list's open, a
  reminder) calls `restored`: on top, `appHidden` off, until the focus leaves while its apps are still away. Anything
  that restores a minimised note must not do it for an `appHidden` one unless it means to show it.
  `enforcePinned` skips `appHidden` and `appBehind`; `watchInkBar`'s toolbars aren't on top while `appBehind`.
  A window minimised with its own button (`userMin`) is left alone.
- **The animation** (`animate`, the owner's pick "Drop in"): coming = fade in while dropping `ANIM.drop` px into place
  (`ANIM.in` ms, ease-out); going = fade out rising (`ANIM.out` ms), then back to its
  place, minimised, its opacity back (1.4.28; coming from minimised: clear, `showInactive`, then the drop).
  A turn mid-way goes on from where it is (`win.appAnim.p`, `home`). While it runs `rememberBounds` saves nothing, and an
  unchanged place is never saved, so app switches don't write the note; `placeInk` doesn't bring a toolbar back while
  `appHidden`. A maximised note only fades. Tests set `ANIM.in = ANIM.out = 0` (at once).
- **On top anyway** (`stateOf` → `'top'`): its window has the focus (ticking its list), a reminder rings, `broken`, or a **peek**
  (`peek(win)`: the list's open, Bring notes to front / a second start, Reopen closed note) that lasts until another window
  comes in front than the one there when it started (`peekFrom`, a window handle).
- **Locks:** `pinApps` is in `WHILE_HIDDEN` (a kind of pin): a hidden locked note's window may change it and ask `pin:apps`
  (only window titles). `list:get` sends `appPinned` for every note but the names (`pinApps`) not for one `hiddenInList`.

## Mac and Linux

1.5.0 (the owner's wish): the app installs and runs on a Mac and on Linux. Windows is the home system: every feature is
built and confirmed there. `main/os.js` says which system runs (`isWin`, `isMac`, `isLinux`); read it at the point of use
(the tests play the other systems with `setOs`). In the windows: preload.js `os` (a value), list/base.js puts it on
`html[data-os]` and in `K.OS`; `.winonly` hides an element off Windows.
- **Electron calls that exist only on some systems stop the app if called elsewhere** ("is not a function"). Guard each:
  `app.setAppUserModelId`, `app.setJumpList` / `getJumpListSettings` (Windows), `app.dock` (a Mac), `app.setLoginItemSettings` / `getLoginItemSettings` (Windows,
  Mac), `win.setTitleBarOverlay` (Windows, Linux), `hookWindowMessage`, `setThumbarButtons`, `setAppDetails`
  (Windows), `setVisibleOnAllWorkspaces` (Mac, Linux). Check Electron's docs for the platform tag of any new call.
  platforms.test.js deletes what a system lacks from the fake Electron, so a missing guard fails there.
- **What only Windows has:** app pins (app-pin.js: `appPinned` and `openApps` are off elsewhere, since reading other
  apps' windows asks for Screen Recording on a Mac and a screen share on Linux; saved `pinApps` stay); the taskbar's New
  note / New reminder and Quick open notes (`setJumpList`; a Mac has them in its Dock menu instead: `setDockMenu`; Linux
  only in the tray's menu: its docks have no menu an app can fill). Updates install themselves on a Mac and from an AppImage too ('swap'), not from a
  .deb (Updates). About leaves out about.js
  `WINDOWS_ONLY`; a new Windows-only feature line goes there too.
- **The start switch** (`settings.startWithWindows`, its old name): Windows' login item with `--startup`; a Mac's login
  item (no arguments: `openedAtLogin` asks `wasOpenedAtLogin`); Linux has no login-item call, so tray.js
  `linuxAutostart` writes `<appData>/autostart/cosmonotes.desktop` (`~/.config/autostart`) with the AppImage's own path
  when it runs as one (`APPIMAGE`; its inside moves every run), and removes it when off. Named Start with Windows / Open
  at login / Start at login (tray `startupLabel`, Settings `#sStartupName`).
- **A Mac:** `setAppMenu` gives it the app and Edit menus. Without the Edit menu Cmd+C, Cmd+V, Cmd+X and Cmd+A do nothing
  in text (a Mac sends them to the menu); Cmd+Z still reaches the pages first, so their own Undo works. The Dock icon's
  click (`activate`, with no window showing) opens the list. The list window keeps a Mac title bar (no
  `titleBarStyle: 'hidden'` / `titleBarOverlay`: the buttons would sit over the logo on the left), and its strip keeps no
  room on the right (`html[data-os="darwin"] .titlebar`). The tray's 32 px picture is used at double size (16 points).
  Cmd works in the pages' shortcuts already (`ctrlKey || metaKey`); the tooltips still say Ctrl. The microphone's reason
  is in Info.plist (package.json `mac.extendInfo`): without it a Mac stops the app when a recording starts.
- **Pinned on top (1.5.1):** a Mac keeps a window on the desktop (Space) it opened on, and a full-screen app is a Space of
  its own: whatever goes on top (note-state.js `setOnTop`, the drawing layer, a ringing reminder) also goes on every Space
  and over full-screen apps (os.js `onEverySpace`, `skipTransformProcessType` so the Dock icon doesn't blink), and back
  when it comes down. Linux: a Wayland desktop ignores a window's own "stay on top", so CosmoNotes runs through XWayland
  (`--ozone-platform=x11`). Electron chooses before main.js runs, so it comes from the command line: the .deb's menu
  entry (`linux.executableArgs`), the autostart file, else main.js starts again with it before anything opens
  (`needsX11`; needs DISPLAY). Keep it on any new way of starting CosmoNotes on Linux.
- **Linux:** the tray needs a desktop that shows tray icons (GNOME: the AppIndicator extension), and a click on it may do
  nothing there (only its menu): All notes is in the menu.
- **Notes** live in `app.getPath('userData')`: `%APPDATA%\CosmoNotes`, `~/Library/Application Support/CosmoNotes`,
  `~/.config/CosmoNotes`. The data is the same on every system: a folder copied from one works on another.
- **Not confirmed yet** (no Mac or Linux PC here; the release workflow only starts each app once): a pinned note over a
  Mac's full-screen apps (macOS may allow that only for apps with no Dock icon: then the next step is `app.dock.hide()`),
  XWayland's look on a HiDPI screen with fractional scaling, see-through windows on Linux without a compositor, the spellchecker (a Mac uses its
  own and ignores the language list), voice to text's speed, the panic shortcut on Wayland.

## Spellcheck

- `app.commandLine.appendSwitch('disable-features','WinUseBrowserSpellChecker')` forces Chromium's Hunspell
  spellchecker so that with only `en-US` loaded, Cyrillic words are skipped. When spelling is first turned
  on, Electron downloads the dictionary once from Google's CDN. That, the voice-to-text model's download (only
  when you press Download) and the update check (GitHub; Settings → About can turn the daily one off) and Settings →
  Feedback (its Submit, and its "Your reports" status while it shows, at most every 10 minutes; only to `RELAY`) are
  the only network uses. Dev mode adds one, on the owner's PC only: "All reports" (Settings → Dev) reads `api.github.com`
  (Feedback → "Dev mode" below).

## Feedback

Settings → Feedback (1.4.34; `feedback:*`): a feature request or a bug report goes to the owner's relay,
`feedback-worker/worker.mjs` (a Cloudflare Worker), which opens an issue in the private repo `CosmoNotesFeedback`.
Setup and the relay's settings: `feedback-worker/README.md`.

- **What is sent is what the form shows:** the words, the pictures added, the app details if ticked (version, Windows,
  Electron, arch), the email if given. Nothing from a note, and the list part never reads one.
- **Only the list window** may use `feedback:*` (`fromList` in `main/feedback.js`). **Only main goes online**, only on Send,
  only to `RELAY` (a test points it elsewhere with `setRelay`).
- **Submit needs** a title, and the words or a picture (list, main `send`, relay `report`).
- **Pictures are made smaller in main, never refused** (`shrink`, Electron's `nativeImage`): the longest side at most
  1600 px, PNG if it is at most 600 KB, else JPEG, then smaller sides until it fits. Re-encoding drops a photo's extra
  data (place, camera). `nativeImage` reads only PNG and JPEG: a GIF up to 1 MB goes as it is (it plays; main reads its size from its header),
  any other picture (a bigger GIF: its first frame, WebP, BMP) is drawn into a PNG by the list first (`readable`), and `feedback:pick` hands back the files' bytes for that. Up to 3 pictures (`LIMITS`, the same as the relay's).
- **The puzzle:** `GET /challenge` gives a signed challenge and `bits`; main hashes `challenge:nonce:sha256(words)`
  (`wordsOf`: every text field, in order) until it starts with `bits` zero bits, in steps of 5,000 so main never stalls
  (more than 24 bits is refused). The relay checks it with one hash; a challenge is good for 15 minutes and used once.
- **Pictures travel on their own** (1.4.36): `/report` gets only which pictures follow (`pics: [{ type }]`) and answers
  with an upload token per picture (signed path + time, 30 minutes); then main sends each one as `PUT /picture`, plain
  base64 text that the relay checks (first bytes, size, no quote or backslash) and passes on to GitHub without parsing:
  the free plan has 10 ms of CPU per request. In main each picture is a file in `feedback-pics/` (`addPicture`); drafts
  hold its id and a small copy (`thumb`), so drafts stay small and nothing big crosses IPC while typing. A GIF up to
  8 MB stays as it is (plays); the list makes its small first frame (`preview`), since main can't read GIFs.
- **The relay's other guards:** `OPEN` (off switch: the app says "closed for now"), body and field limits, 10 an hour
  per IP (`PER_IP_HOUR`, by the clock hour in UTC; kept as a hash) and 50 a day in all (KV), `@names` / `#numbers` tamed. A report GitHub refused isn't counted. Its
  GitHub token is a Cloudflare secret; it never is in the app.
- **Choose first:** the section opens on two choices; picking one opens its form, with no switching inside it (the
  owner's wish). ← Back by the title, or Feedback in the sidebar again (a capture listener: it runs before
  `showSection`), goes back and keeps the words; a card with a draft says "Draft". Cancel (by Submit) discards, after
  asking.
- **Drafts, one per kind** (`feedback:draft(kind, d)`; main `readDrafts` / `saveDraft`; store.js `feedbackDraft` /
  `saveFeedbackDraft`): on disk half a second after typing stops and on Back, kept after a failed Send. A Send that worked
  clears only its kind's draft.
- **Send rests** after a report went out (`WAIT`, 60 s), or until the relay's limit ends (`retryAfter`). The list counts
  it down on Submit. While it sends, Submit spins and "Sending…" shows beside it (`#fbLine`).
- **"Your reports" (1.4.36):** the relay's `/report` answers with a ticket (its HMAC of the issue number, with
  `PUZZLE_SECRET`); main keeps the 50 newest reports with their tickets (store.js `feedbackSent`). When the Feedback
  section shows (a MutationObserver on its class), the list calls `feedback:check`: main asks `POST /status` (20 tickets per
  call), at most every 10 minutes, and keeps the answers; offline, the last known status stays. The relay answers only
  for a valid ticket (no ticket, no GitHub call) and works while `OPEN` is no. Status = worker `statusOf`: the issue's GitHub status,
  passed on as it is (1.4.48: one app state per GitHub status, worker `STATES` = main `STATUSES` without `gone`; the words
  are list/feedback.js `STATUS`: Received, Planned, Being worked on, Almost done…): matched by its category, In review by `IN_REVIEW`; by open / closed and `state_reason` when GitHub leaves it
  out; plus a version milestone with In review / Done. Labels never set a status (only bug / enhancement). Main reads the
  pre-1.4.48 words (kept on disk, or from an older relay) through `OLD` / `stateOf`. The list
  never gets a ticket (`reportsView`). A click opens one as it was sent (`feedback:report`: its words and small pictures, kept by
  `remember` / `thumbOf`).
- **Dev mode, "All reports"** (`main/feedback-dev.js`, `feedback:dev-list` / `feedback:dev-issue`; in the list, Settings →
  Dev, 1.4.89: its button at the very bottom of the settings sidebar, right above the version line, and its section show
  only while dev mode is on: `feedback:dev-on` is asked at start and each time Settings opens, and only reads the file;
  a hidden section can't be shown, reached with Up / Down or found by the search): on only while a
  `dev-secret.json` with a GitHub token is found: `{ "githubToken": "…", "repo": "owner/name" }` (repo optional, default
  `vkashirski/CosmoNotesFeedback`), in the data folder (the installed app and `npm start` both use it), or in the app's
  folder when not packaged. It is in `.gitignore` and not in `build.files`: it never ships, never reaches GitHub. Read
  on every ask (no restart needed); no file = nothing goes online. Main sends the token only to `api.github.com` and
  never to a window (only the list window may ask). It reads every issue (100 a page, up to 10 pages, pull requests
  left out; asked again after 2 minutes or on Refresh; offline or refused, the last list stays with a line saying
  why), one issue's words split into the relay's `### ` parts and its `---` details line (`readBody`), its pictures
  from the repo's contents (only links into the same repo; once per run). Status = the relay's `statusOf`, copied
  (`feedback.test.js` checks they agree): change one, change both. Tests point it at their own files
  (`setSecretFiles`; `tests/helpers/app.js` gives it none, so the owner's real file is never read in a test) and server
  (`setApi`). Settings → Dev shows it (Open / All, Refresh); a click opens the same `#fbView` as Your reports (moved
  into Dev's panel while it shows one of these; `#devBack` returns), with `#fbViewParts`, `#fbViewFoot` and "Open in
  GitHub".
- **Dev mode sets statuses** (1.4.61, `setStatus`, `feedback:dev-status(n, state, of)`): the one thing it writes. The
  status chip in All reports and in an open dev report is a button; its menu sends one of `CATEGORY_OF`'s states. Main
  turns it into GitHub's status name (`statusNames`: `GET planning-statuses` once per run, by category, In review vs In
  progress by `IN_REVIEW`; a 404 = the repo has no statuses: `nostatus`) and sends `PATCH /issues/{n}` with
  `{ status }` only (GitHub opens or closes the issue to match); Duplicate also sends `duplicate_issue_id`, the GitHub
  id of the report it repeats (the list asks for its number). GitHub's answer replaces the issue in the cache, and
  the list shows it, also when GitHub kept the old status (`kept`). A 401 / 403 = `write`: the token needs Issues:
  write; reading still works without it. "Your reports" never sets anything.
