# Testing

Open this when writing or running tests, or checking the UI.

## Running
The commands are in `CLAUDE.md`. Besides them: `tests/run.js` runs each `tests/*.test.js` in its own process with its own
empty data folder (slow ones first); `npm test -- locks groups` takes several words; `npm test -- -v` lists every file with
its time. A browser test without Playwright exits with 77 and shows as skipped.

## Where a check goes
Tests are grouped by **what they check**, never by version. Add a check to the file of its area (the header comment of
each file says what is in it); make a new file only for a new area, named after it. Check each thing once: before
adding, grep the tests for it. Prefer checking what the code does over reading its text; a check that only reads the
code (regex) is for rules a test can't easily click through (each such line says why it matters).

| File | What it checks |
|---|---|
| `store.test.js` | store.js alone: saving, .bak recovery, backups (daily, restore, prune), attachments, normalize / normalizeInk / checklistMarks / pictureWords / picturePlace |
| `upgrade.test.js` | Sticky Pins → CosmoNotes: copied data, notes reopen, dates and old settings kept |
| `windows.test.js` | note windows: welcome note, see-through / hover / pinned / colour / rolled, placement, moved = remembered, min / max, title, Bring to front, second start, mouse back button, X vs Alt+F4 vs quit, reopen closed note (1.3.30), the window touched last on top (1.4.18: `win:touch` order of a note and its outside windows, pinned notes, the list; the » window on a rolled-up note; `E.__moveTops`), the text's right-click menu sent to the note (`note:ctx` by id, `note:ctx-act`), 1.4.29: the mouse over a note's top bar (`note:bar-hover` sent once per change, `E.__cursor`) |
| `app-pins.test.js` | app pins (1.4.5, `main/app-pin.js`): window titles → app + workspace (browsers: none), store.js `cleanPinApps`, the watch (only while such a note is open; own windows skipped), mirroring its app: on top / just above its app (`moveAbove`, not on top) / hidden (stays open), the animation, `enforcePinned` leaves it hidden, a whole app / two apps, focused / ringing / a list that fails = shows, peeks (list, Bring to front, a second start), unpinning forgets the apps, `pin:apps`, a hidden locked note. `check()` is called by hand; the fake's `desktopCapturer` takes `E.__sources` (a note's hwnd = 5000 + its id) |
| `safety.test.js` | attachments (images only, no path tricks), links (web only), permissions (microphone only), which child windows may open |
| `toolbars.test.js` | drawing / text toolbars outside the note: 12 px sticking, following, screen edges, rolled, pinned, back inside |
| `stt.test.js` | voice to text (1.3.1), main's side with a stub engine: jobs and the queue, close / lock / engine crash, one model (not downloaded = nothing starts, fails to start = error), live (graphics card) or after Stop (processor), old settings cleaned, `cosmomodel://` (fixed list, COOP/COEP, CSP), the engine's session, the download against a local server; the live session logic (`engine-core.mjs`) under Node |
| `reminders.test.js` | reminders (1.4.1): the rules of `src/reminders.js` under Node (cleaning, repeats and their clock time, weekdays / month end / DST, missed ones ring once, Snooze, Done, hiding, seconds in a repeat, the words), then main's side: saving (not an edit, messages only through `list:remind-get`), going off (on top, flashing, `remind:ring`, the sound queued for a window still loading), Snooze / Done, missed, hiding (window closes, list leaves it out, pops up on the mouse's monitor or its corner), Settings → Reminders, a locked note (messages sealed, no changes while hidden, Snooze / Done only without `unlock`), the Bin; 1.4.55: reminders of their own (the pop-up, Snooze / Done / past / set again, a surprise, locked: sealed on disk and in a backup, the PIN in the list and the pop-up). `main/reminders.js` `check(now)` is called with a time, so nothing waits |
| `recordings.test.js` | voice recordings on disk while made (1.2.4): Save, the X, close / page crash / lock / quit mid-recording, a real crash and the next start, a deleted note, a sealed note (chip after the PIN), the sweep |
| `tags.test.js` | tags (1.4.10): the rules of `src/tags.js` under Node (cleaning, the search's #tags, All / Any), then main's side: `list:tags` on notes / groups / several (add, remove, not an edit), `note:tags` and its suggestions, saves never change them, Duplicate, `tagAny`, a locked note (not on its card or hidden window, no changes, sealed in its file and backup), after a restart sealed until the PIN; 1.4.30 Manage tags (`tags:all`, colour, rename + join, delete; the Bin and groups; with a locked note only with the PIN, sealed after a restart) |
| `notes.test.js` | editing a note: title and what is an edit, drawing (cleaned, kept exactly while typing), dashes, zoom, word wrap off, favourites, Edit… title, the Bin |
| `colours.test.js` | paper colours, several notes / Edit… colour, new notes' colours (picked list, no repeat, old settings) |
| `duplicate.test.js` | Duplicate from the list and the note: what is copied, shared photos, locked copies, Bin |
| `groups.test.js` | groups in groups, moving, make-from, ungroup / dissolve, looks (no recolour all), new note in a group, Bin, locking a group, groups.json, the tip |
| `locks.test.js` | PIN / password rules, locking a note, nothing reaches a hidden window or the card, wrong-PIN pause, can't delete locked things |
| `unlock.test.js` | unlocking: in its window, lock removed from the list, Unlock all / Lock again, Unlock… for now (with a real restart) |
| `crypt.test.js` | encryption on disk across restarts: setup, recovery key, sealed until the PIN, backups, Duplicate, sweep, forgot PIN, off / on, groups, pre-1.1.30 notes |
| `crypt-old-data.test.js` | encryption meets old data: old backups sealed, a crypto library that can't, 1.1.30's format |
| `settings.test.js` | theme (also to notes), card size, sort, new notes' see-through / solid on hover, spelling, checklists (1.3.19: settings and a note's own), Use on all notes (1.3.27) |
| `evening.test.js` | evening colours (1.3.27): the fade (`src/evening.js` under Node), each shade (dimmer, readable, day = `PAPER`), main's phase, window background, a note's own choice, cards, Duplicate |
| `panic.test.js` | the panic button (1.3.27): off / on, shortcut rules, taken, let go while Settings waits and on quit, what closes and what stays, locks, the list, reopening (tray icon, Reopen notes, second start, next start: a real restart), the Bin |
| `effects-settings.test.js` | effects as main saves them: settings for all, a note's own, tray pause, Edit design |
| `effects-rules.test.js` | effect lists and order (src/fx/ = store.js), removed ones, resolve, cleaning, the Layer, paper tint, speed rules |
| `effects-draw.test.js` | every background and follower drawn in many sizes / papers / pointer moves: no NaN, colours exist, followers go quiet |
| `effects-backgrounds.test.js` / `effects-followers.test.js` | how each one behaves, as the owner picked it |
| `updates.test.js` | updates (1.4.0), main's side against a local server playing GitHub: latest.yml's rules, newer, the check at start and its switch, quiet failures, the tray line, Install (not from npm start, not while recording, size + sha512, Cancel, saved before the installer starts, Windows refusing it, Try again; 1.4.49: not silent, the size, What's new: `newsFrom`, `seenVersion`, the list told) |
| `feedback.test.js` | Settings → Feedback (1.4.34): the relay (`feedback-worker/worker.mjs`) under Node with a stand-in KV and GitHub (challenge, puzzle tied to the words, signed, 15 minutes, used once; limits; pictures; per IP an hour / per day; off switch; GitHub failing isn't counted; `@names` tamed), then main's side against it on a local server (list window only, the draft on disk, pictures made smaller and never refused, what is sent, a failed Send keeps the words, Send rests); 1.4.36 "Your reports" (tickets, `/status`, every status, main's list and its 10 minutes); dev mode (`main/feedback-dev.js`: off without a usable `dev-secret.json`, `statusOf` = the relay's, `readBody`, every page, the token only to GitHub, Refresh, pictures once, a refused token / missing repo / offline, never packed, in `.gitignore`; 1.4.61 setting a status: by GitHub's name from planning-statuses, asked once, Duplicate's id, a read-only token, kept, no statuses). The fake's `nativeImage` reads a PNG's size from its header |
| `code-structure.test.js` | the split into main/, src/note/, src/list/, src/fx/, src/css/: loading order, the shared kit, no circles, line endings, every IPC channel answered |
| `editor-code.test.js` | rules in the note window's code that no browser test clicks yet (checklists, Backspace, photos, find, focus) |
| `platforms.test.js` | Windows, Mac and Linux (1.5.0, `main/os.js`), one part each (`FAKE_OS`): the Electron calls a system lacks are never made (the part deletes them from the fake), a Mac's menu bar, the start switch (its name, a Mac's login item, Linux's autostart file), the tray picture, the list's title bar, app pins off, a Mac's Dock click; a Mac's app and an AppImage replaced by an update on quit (GitHub and `ditto` played), and `mac-fail`: a zip with no app, a failed swap puts the old app back; 1.5.1: a pinned note on every desktop of a Mac, and `linux-wayland`: the restart through XWayland |
| `spare-note.test.js` | the note window kept ready (1.5.20): made when quiet, waits (`note:get`), taken by the taskbar's New note, shown on `note:drawn`, none ready, its page died, a locked / rolled note |
| `quick-open.test.js` | a note's Add to ▸ and Quick open (1.5.4, main's side): `note:add-to` / `-set` (Favourites not an edit, the sidebar's list, Tabs / Sidebar, nothing for a hidden window), Quick open's tray lines (first, `&&`, the colour dot's pixels), Windows' jump list (`E.__jumps`; `E.__removed` plays "Remove from this list"), a line or `--open-note` second start opens just the note, the lines follow a title / a lock (title while locked), a hidden note not added, `QUICK_MAX`, the Bin, deleted for good, store.js cleaning |
| `release.test.js` | package.json version = newest CHANGELOG heading; its date = about.js `LAST_UPDATED` = CONTEXT.md; every version once; every version from 1.4.49 has its `src/news.js` entry |
| `texts.test.js` | short texts and the owner's wording; What's new follows CLAUDE.md → "What's new" (an item: a sentence or two, at most 150 characters; a fix: one sentence, at most 90; standing alone; no "!", emoji, version numbers, code or banned words; no "behind the scenes" line) |
| `list-logic.test.js` | the list's rules without a browser (tests/helpers/list-kit.js) |
| `list-ui-cards` / `-pictures` / `-groups` / `-picking` / `-locks-bin` / `-unlock` / `-crypt` / `-settings` / `-tags` / `-tabs` / `-platforms` (1.5.0: a Mac's and Linux's list: `FAKE_OS` reaches the page as `sticky.os`) | the notes list in Chromium against the real main process (`-settings` also Feedback's form, with a stand-in relay) |
| `note-ui.test.js` | a note window in Chromium: text toolbar keeps the selection, word wrap off, the voice recorder (fake microphone), Speak to text and Transcribe (1.3.1, a stand-in main and engine), copy / cut / paste of checklist lines and formatting (1.3.2), checklist box sizes and empty lines (1.3.15), checklist options (1.3.19: click, drag, ticked to the bottom, one box size, the ⋯ menu switches, Undo) |
| `note-ui-remind.test.js` | reminders in a note window (1.4.1; split out of `note-ui.test.js` in 1.4.40, which had reached the runner's 120 s per file): the strip of one that rings, Add → Reminder, the panel (1.4.19: nothing moves, the calendar, several days, seconds, a repeat kept as it was, a locked note; 1.4.38–1.4.40: In first, the date box, Today / Tomorrow) and the chip; 1.4.71: the panel's grip (inside the note, kept, double-click back; out of it, whole); 1.4.55: the reminders' pop-up page (`src/ring.html`) with a stand-in main |
| `note-ui-tags.test.js` | tags in a note window (1.4.10, `src/note/tags.js`): the ⋯ menu's Tags row (1.4.30: under See-through; every tag, this note's lit, the rest greyed, colours), each press its own `note:tags`, a change from the list shows; + Add → Manage tags `#tagPop` (rename + colour, join warning, new tag also on this note, delete, the PIN: none, wrong, right; its X), saves never carry tags |
| `note-ui-lists.test.js` | list lines in a window (1.4.17, `src/note/fx-format.js` "list lines"): Bullets / Checklist on the cursor's line, selected lines, a nested line, a bullet line, words under a list; Tab / Shift+Tab / Backspace move the same line and keep its tick; Enter at a ticked line's start; Undo and Redo give the ticks back; a cleared drawing's Done is one Undo step; 1.4.54: cut and paste of whole lines (`content.js` `wholeLines` / `pasteLines`: a cut takes the boxes, a triple-clicked line, pasted lines on a line break / into a line holding a block / the middle / an empty line / under nested lines, Undo) |
| `note-ui-pictures.test.js` | pictures in a note window (1.4.54): Pause GIF / Play GIF (the class, the still frame from #gifStills, saved, Undo, none on a PNG), Copy image on a GIF (its PNG and the GIF to main) and its paste (the GIF from `clip:gif`); a linked photo or drawing: only the picture is the link (1.5.11) |
| `note-ui-bar.test.js` | a note's top bar and right-click Add in a window (1.4.11, `src/note/top-bar.js`): what moves into » at 360 / 200 / 700 px, the title's room, the bar never runs over, »'s menu in its own window (1.4.18: `ink.show` with bar `'more'` under », lines with pictures, the pin's tick, picks: the pin, Pin options…, Unroll; Esc / a click in the note / » again / a wider note close it; the app theme's colours; a rolled-up note; `touch` on show and on a press); the text's right-click menu (`onCtx` lines at the mouse, keys, Add ▸ and back, `ctxAct`; 1.4.71: Add ▸ beside the menu, right or left at the screen's edge, the window moved and sized in one step, the mouse resting; Note settings' "More"); the Add items sent once (`addItems`), one picked (`onAdd`) inserts at the caret, nothing on a hidden note; 1.4.26: renaming from the bar (the pencil, the field, Enter / Esc / a click away, a rename as a step of the bottom bar's Undo, Rename… in », none while hidden) |
| `note-ui-pins.test.js` | app pins in a note window (1.4.5, `src/note/pin-apps.js`): right-click the pin → "Pin over", A to Z with workspaces, what each tick saves, a ticked app greys its parts, "not open", Every app = the normal pin, nothing ticked = unpinned, the pin's look and tooltip, a click unpins and forgets the apps, "No apps open" / "Couldn’t list your apps" |

## Helpers (`tests/helpers/`)
- `app.js`: the real main process in the test's process, under `tests/fake-electron`. `const app = require('./helpers/app')`
  installs the fake (set up old data after that), `await app.start()` starts main.js and gives `H` (handle channels), `L`
  (on channels), `E` (the fake), `ev(win)`. Also `app.newNote({ html, title, group, close })` → id, `app.card(id)` /
  `app.group(id)` (what the list gets), `app.winOf(id)`, `app.noteWins()`, `app.listWin()`, `app.sent(win, channel)`,
  `app.lastLook(win)`, `app.readJSON('settings.json')`, `app.quit()`.
  A test in parts (restarts): `if (app.phase === 'main') app.phases(__filename, ['first', 'second', { name: 'x', fresh: true }])`,
  then `if (app.phase === 'first') …`; `app.hand({ … })` passes data to the next part, `app.hand()` reads it.
  **The system (1.5.0):** the tests play Windows wherever they run (`main/os.js` `setOs('win32')`). A part with
  `env: { FAKE_OS: 'darwin' }` (or `'linux'`) plays a Mac or Linux, for main and (list-ui) for the page; `app.setOs(…)`
  switches in the middle of a test. Delete from `app.E.app` what that system's Electron lacks, so a call to it fails.
  **Faster on purpose:** scrypt runs with N = 1024 (what is saved still says 2^17); the 450 ms pause after a wrong PIN
  is skipped (`app.waited` lists what was asked); timers of 100 ms or more run 10× sooner (`app.start({ realTime: true })`
  turns that off). So a `tick(800)` in a test waits 80 ms.
- `list-ui.js`: the real list window in Chromium, backed by the real main (through the real preload.js). Write one like
  this: `const ui = await require('./helpers/list-ui')(async (seed) => { await seed.password(); const a = await seed.note({ title,
  html, color, favorite }); const g = await seed.group([a], { name }); await seed.lock(a); await seed.bin(id); })`, then
  `ui.click(sel, { ctrlKey })`, `ui.type`, `ui.key`, `ui.check`, `ui.down`, `ui.rclick`, `ui.menu(sel, 'Label')`,
  `ui.modalOk([values])` / `ui.modalCancel()`, `ui.drag(from, to)`, `ui.tab('bin')`; read with `ui.keys()` (cards shown),
  `ui.text`, `ui.visible`, `ui.count`, `ui.menuLabels()`, `ui.modalTitle()`, and `await ui.get()` (main's data); end with
  `await ui.done()` (fails on any page error). Every action waits until the window is idle: no call to main still
  answering, no short timer (≤ 400 ms) pending in the page or in main/ (main's run 10× sooner here), and still so one
  frame later. `ui.settle(ms)` also waits ms (pictures loading). Real time otherwise: a 250 ms guard in the page needs a
  real wait. Traps: events go straight to elements (cards wobble, Playwright's mouse would wait forever); clicking Settings
  while in Settings goes back to the tab before; a PIN of the saved length submits by itself (`modalOk` handles it);
  pressing the hidden pop-up's OK would reload the page (`modalOk` refuses). A first start has a welcome note too.
  Cards glide to their new places after a move (cards.js `glide`, Web Animations, 0.3 s), and "idle" doesn't wait for
  that: aim a drag at a card only once they rest (list-ui-cards `settled()`: its animations finished), or on a busy PC
  the point lands elsewhere than the list measures (1.5.2: GitHub's runner, "Make a group" became a bar).
- `note-ui.js`: a note window in Chromium with a stand-in `window.sticky` (main is not running): `const nu = await
  require('./helpers/note-ui')(); const page = await nu.open({ html }, width)`, `nu.press(page, sel)` (mousedown + click),
  `await page.updates()` (what the window saved), `await nu.done()`. `nu.open(note, w, h, init)`: `init` runs in the page
  before it loads, to answer some `window.sticky` calls differently. Chromium has a fake microphone (a beep), and
  `--allow-file-access-from-files` so Speak to text's AudioWorklet loads from file:// (Electron allows it by itself).
- The real voice-to-text engine (Transformers.js + the real model) is not in `npm test` (the model isn't in git). To
  check it in the cloud workspace: serve `main/stt-engine.js`'s `handle()` over a local http server, open its page in
  Chromium with a stand-in `window.engineBridge`, and point `stt-models.setBuiltInDir()` at a folder with the model
  (1.3.1 did this, also through the real main: Transcribe word for word, live drafts and finals).
- `fx.js`: the effects (src/fx/ parts in note.html's order) in a vm: `FX`, `recorder()` (a 2D context that logs calls and
  any NaN), `canvas(w, h)`, `clock.t` (performance.now), `seeded(n)`, `ptr()`, `PAL(dark)`, `SIZES`, `allBad()`.
- `sources.js`: the code as the windows load it: `src.note()`, `src.list()`, `src.fx()`, `src.css('note')`, `src.main()`,
  `src.files.note` …, `src.read(file)`. It reads the parts from the html, so it follows any change.
- `list-kit.js`: the seven `src/list/` parts in a vm with a stand-in DOM: `await require('./helpers/list-kit')({ notes, groups,
  settings })` → the kit `K` (`K.sortItems`, `K.canMove`, `K.noteIsLocked`…; `K.set(data)` swaps the data). For rules;
  anything about real elements needs the browser.
- `tests/fake-electron/index.js` stays where it is: the recorders load it from each code tree they compare.

## Recording a refactor (not part of `npm test`)
- **The main process:** `tests/record/record-main.js` drives every IPC handler, window event, tray item and permission under the fake Electron with the clock, timers, random numbers and ids replaced, and writes everything that happened (window calls, messages, answers, files written) to a log. Run it on the code before and after a refactor of `main.js` / `main/` and compare the logs (see its header and `splitting-code.md`).
- **The notes list** (needs Playwright): `node tests/record/record-list.js <tree with src/list.html> <tree with main.js> <out.log> [coverage.json]` runs the real `main.js` under the fake Electron with a fixed clock, seeded random numbers and counted ids, and opens the list window in Chromium with Playwright's fake clock; the page's `window.sticky` forwards every call through the real `preload.js` to it. The clicks are in `tests/record/record-list-scenario.js` (285 steps: tabs, search, sort, sizes, groups, panel, picking and the bar, menus, Edit design, Settings, Effects, passwords, Locked tab, drag & drop, Bin, keys). After each step it logs the DOM, every call with its answer, and page errors. Record the old code twice first (the logs must match), then the new (with the old `src/about.js`, or a changed feature list shows up), and compare with `node tests/record/record-list.js compare a.log b.log` (it ignores the page's own `<script>` tags, which differ by design). Then plant a few small mistakes in the new code: each must change the log. ~5 min a run; runs can go side by side.
- **A note window** (1.1.44, same idea; needs Playwright): `node tests/record/record-note.js <tree with src/note.html> <tree with main.js> <out.log> [coverage.json]`, steps in `tests/record/record-note-scenario.js` (284 steps in three windows: a new note, a full note, a locked note), compare with `node tests/record/record-note.js compare a.log b.log`. ~4 min a run. `ONLY=A` (or `C`, `CA`…) runs only those windows, `SCENARIO=<file>` another scenario, `DBG=1` prints each step. What it can't see and why: `splitting-code.md` → "note.js".

## Checking by eye
- **UI checks** (done during development): load `src/note.html` / `src/list.html` in Chromium (e.g.
  Playwright) with a mock `window.sticky` object injected before load, then click through and screenshot
  (`tests/helpers/note-ui.js` has one for a note). Playwright hides scrollbars by default
  (launch with `ignoreDefaultArgs: ['--hide-scrollbars']` to check them). The fonts live in
  `node_modules/@fontsource/*/files` (latin woff2).
