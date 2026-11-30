# CosmoNotes – version history

The app shows no version history (since 1.1.41): it lives only here and in [`CHANGELOG-archive.md`](CHANGELOG-archive.md).
Settings → About shows the version, the date of the last update and the feature list.

This file keeps only the **two newest versions**. Older ones (1.4.44 back to 1.0.0) are in the archive. When a new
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

## 1.4.46 – 30 November 2026

The sidebar: a double-click on a group opens or closes it, like a folder (the owner's wish: the arrow is small).

- **How:** a group row's first click opens the group, as before (and so its tree). A second click on the same row within
  450 ms (`DOUBLE_MS`) opens or closes its tree, going by how it was before the first click (`press`): the row is rebuilt
  between the clicks, so the browser's own `dblclick` can't be used. A group with nothing inside ignores it. The arrow
  still works.
- **Tests:** `list-ui-tabs.test.js` (a double-click closes Home's tree and opens it again; Home stays the place shown).

## 1.4.45 – 30 November 2026

The Sidebar view, better (the owner's wishes): Settings in the sidebar itself, a resizable sidebar, groups as a tree,
right-click a group to change its icon, a clearer place shown, and every section put in order by dragging.

- **Settings:** a click on Settings turns the sidebar into the Settings sections (no second sidebar beside them). The arrow
  by "Settings" at its top goes back. Settings' own `#setNav` moves into `#side` while it is open there (`body.sideset`)
  and back out after, so `showSection`, Up / Down and the update dot work as before. The search sits above the section.
  The old 640–771 px rail rule is gone (`body.sidebar { --setrail: 0 }`).
- **Width:** drag the sidebar's edge (`#sideGrip`): 170 to 254 px (212 ± 20%, `store.js SIDE_WIDTH`). Saved when let go
  (`settings.sideWidth`, null = 212); a double-click resets it. The rail of icons (under 640 px) ignores it.
- **Groups as a tree:** a group with groups inside has an arrow; it opens or closes like a folder in Explorer
  (`settings.sideOpen`). Sub-groups show under it, 14 px further in each step. Opening a group anywhere opens the way to
  it (`openWayTo`). The row marked is the open group, or the nearest one around it whose tree is closed. A hidden group
  shows nothing inside it. The rail shows only the top level.
- **Right-click a group:** its card's menu, with Move up / Move down at the top (`groupMenu(g, e, extra)`). Edit title…
  (now with the group's own icon) opens the name-and-icon pop-up beside the row.
- **The place shown:** a little more of the ink mixed into its card, a thin edge and a short bar on its left, in the
  window's own colours (also for the Settings sections in the sidebar).
- **Order:** places, groups and tags are each put in order by dragging a row (pointer events, like the tabs: it follows
  the mouse, the others slide aside, saved when let go; Esc puts it back) or by right-click → Move up / Move down. A group
  moves with its open tree, only among its own siblings. `settings.sideOrder` `{ places, groups, tags }`; the rest come
  after in the first order (places) or A–Z. Locked hidden keeps its place; right-click Locked → Hide Locked, any place →
  Show Locked (the same flag as the tab bar's eye).
- **Tags stay private:** main keeps only tags the list may see in the order (`seenTags`, main/list-visibility.js), when it
  is saved and on every `list:get`, so a tag that only locked notes have never stays in settings.json because of it.
  Renaming or deleting a tag everywhere updates the order.
- **Code:** `store.js` (`sideOrder`, `sideOpen`, `sideWidth`, `cleanSideOrder`, `cleanSideOpen`, `cleanSideWidth`);
  `main/ipc-settings.js`, `main/ipc-groups.js` (`list:get` prunes), `main/ipc-tags.js` (`sideTags`); `list.html`
  (`#sideBack`, `#sideGrip`); `list/events.js` (the Sidebar view); `list/settings-menus.js` (`groupMenu` extra lines);
  `list-base.css`, `list-settings-fx.css`.
- **Tests:** `list-ui-tabs.test.js` (Settings in the sidebar and back; the tree, its arrow and marking; the group menu and
  the icon pop-up; dragging a group, Esc; Move up for a place and a tag; hidden Locked keeps its place; main's cleaning;
  the width, its limits and the reset; a tag of a now-locked note gone from settings.json).
