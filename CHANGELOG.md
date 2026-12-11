# CosmoNotes – version history

The app shows no version history (since 1.1.41): it lives only here and in [`CHANGELOG-archive.md`](CHANGELOG-archive.md).
Settings → About shows the version, the date of the last update and the feature list. After an update the app shows
What's new (`src/news.js`, since 1.4.49): short lines for people who use the app, not this file.

This file keeps only the **two newest versions**. Older ones (1.4.86 back to 1.0.0) are in the archive. When a new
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

## 1.4.88 – 11 December 2026

App pins: the pin's list showed one VS Code window when three were open (the owner's report, from his work laptop). The
other two showed as apps of their own, named after their folders.

- **Cause:** PowerShell's `Get-Process` names one window per program (`MainWindowHandle`). A program's other windows were
  known only by a title ending like its main window's (`tails`). VS Code windows whose title is just the folder (a
  custom `window.title`) have no common ending, so each one was read by its title alone and became its own app.
- **Fix:** `readMainWindows(hwnds)` also asks UI Automation for the process of every window in desktopCapturer's list
  (`AutomationElement.FromHandle(h).Current.ProcessId`, then `Get-Process` by id), so every window has its own program.
  `Add-Type -AssemblyName UIAutomationClient` loads a signed framework assembly (nothing compiled). In Constrained
  Language Mode it is blocked and caught: the main windows and `tails` work as before. ApplicationFrameHost is left
  out (UWP apps' frames, not the app): those windows go by their titles.
- Tests: `app-pins.test.js` checks that every new window's handle is asked about and that three VS Code windows titled
  only by their folders make one VS Code with three workspaces. tests/helpers/app.js: `E.__programs` may be a
  function of the asked handles.
- Not confirmed on a real PC: UI Automation's answer and its cost (it runs only when a new window shows up), and the
  fallback under Constrained Language Mode.

## 1.4.87 – 11 December 2026

Right-click the list's empty space → New group: an empty group, made where the view is, with Edit open to name it. Empty
groups stay (the owner's choice): the rule "a group goes once nothing is in it" is gone, and Delete group puts the group
itself in the Bin.

- **The cause it needed fixing:** `store.cleanupGroups` removed every group with no note in it after each move, delete or
  Ungroup, and the list hid a group with no live note. An empty group could not last, and Undo leaned on the cleanup to
  take away the groups a step made. Removed, with every call (ipc-groups.js, ipc-list-actions.js, move-history.js,
  `destroy`, `dissolveGroup`, `restoreBackup`).
- **Groups in the Bin (`group.deletedAt`):** `groups:trash` bins the notes and then the group (`store.trashGroup`; an
  empty one is gone at once; a locked empty one is refused like a locked full one). `inBin` = it or a group around it.
  `restore` and a live note or group moved in bring the chain back (`reviveGroups`, from `setGroup` / `setParent`);
  `purgeGroups` (from `destroy`) removes a binned group once none of its notes is left, Bin included. `list:get` and
  `seenTags` leave binned groups out. groups.json is now `{ v: 2, groups }`; loading an older one bins, once, every group
  whose notes are all in the Bin (it hid before, so it doesn't turn up empty).
- **The list:** base.js `groupHere(id)` replaces the "has live notes" checks (cards, sidebar tree, Locked, Favourites,
  tags, the open group, Back / forward): a group shows empty or not, except one whose notes all hide behind a reminder.
  An empty card's label says "Empty"; the stack look draws a blank sheet (the lock mark was for a hidden group).
- **New group:** `groups:new(parentId)` (one Undo step, never inside a group a lock hides; preload `groups.add`);
  settings-menus.js `spaceMenu` (Notes tab, not the Reminders view) → events.js `newGroup`: loads the list, then
  `openEditPop` by the new card at Title with the name box focused.
- **Undo / Redo (move-history.js):** a step keeps the groups it made (`made`) and took away (`gone`, Ungroup) with
  copies; Undo brings back `gone` and drops `made`, Redo the other way, only while nothing is in them
  (`store.dropEmptyGroups`). Undo of a paste sends the copied groups to the Bin with their copies (`recordCopy`).
- Delete group's toast says "Group deleted" for an empty one. Tests: groups.test.js (empty groups stay, the Bin, New group
  with Undo / Redo / Ungroup / a lock), store.test.js (the one-time load of old groups, purge), list-ui-groups.test.js
  (the menu, the "Empty" card, Edit opens to name it, inside a group, Ctrl+Z; Move out leaves the group).

