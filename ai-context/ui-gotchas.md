# UI gotchas – note editor, toolbars, pop-ups, notes list

Open this when working in `src/note.*` or `src/list.*`. Effects have their own file: `effects.md`. The window styles are in `src/css/` (`note-*.css`, `list-*.css`); `CONTEXT.md` says what each holds.

## Drawing (draw-over)

- **Draw-over is SVG** (crisp, cheap, easy to hit-test). Don't switch it to a canvas without keeping the same saved
  format. Two erasers (`inkState.eraseMode`): "Whole line" removes whole strokes (`eraseAt`, `samplePoints` distance
  test); "Partial" (`rubOut`, called "Rub out" before 1.1.6) traces touched strokes into 2 px points along the same
  curves strokeEl draws (`tracePieces`, plain maths: keep it in step with `smoothPath`/`strokeEl`), drops the points
  under the eraser circle (radius `ew`×3 + half the line width) and saves each remaining run as its own pen/hl
  stroke, so shapes that are partly erased become pen strokes. **Never thin out or re-smooth those points**: a line
  whose points are ≤ ~3 px apart (`isDense`) is split as it is. Re-tracing/simplifying made drawings drift ("dance")
  a little more on every pass (1.1.6, fixed in 1.1.8). For speed: `boxOf` caches each
  stroke's bounding box, `queueRub` erases at most once per frame, and `paintInk` reuses each stroke's SVG element
  (`elCache`); `applyLayout` runs once when the drag ends. Toolbar tips are one short line (the bar must not change size); the eraser's size buttons stay visible and are
  only greyed out (`.iwidths.off`) for "Whole line". The undo list (`inkState.undo`) survives closing drawing (X/Draw), up to 50 steps,
  and is cleared when the note gets locked (`hideContent`). Pen/highlighter pointers: `CURSOR_SVG`, `toolCursor()`.
  Both floating toolbars (`#inkBar`, `#textPop`) use `movable()`: drag by any non-button spot (grip, gaps); saved in `localStorage.inkBarPos` / `textBarPos`; each has an X (`#inkX`,
  `#textX`), and the drawing toolbar a round pause/play button `#inkPz` outside it on the left (also drags it). Drawing ⇄ typing: `#inkPz`, the bottom bar or
  the text toolbar call `pauseInk()`; clicking a drawing tool
  or Draw calls `resumeInk()` (`inkState.paused`, `body.ink-paused`). Nothing ever disappears: the bar not in use is
  faded. `#textPop` (opens bottom-left) is NOT closed by `closePops()`: only A, its X or locking close it (rolling up only hides both toolbars: `body.rolled`)
  (`openText`/`closeText`, `body.text-open`). It fades while drawing or while the editor has focus. Its buttons act on
  the selection, or (1.1.16) with nothing selected what you type next, never the whole note (`onText`, `#tScope` says which; don't move the cursor after a button, it would forget the typing style). The only Undo button (with Redo `#btnRedo` right after it since 1.1.14, same rules: `redoAny`/`inkRedo`/`redoText`) is
  `#btnUndo` in the bottom bar (outside `.tleft`, so it never scrolls away; full opacity while the mouse is on the note
  (`body:hover`), otherwise it fades like the rest; the bar fades its children `#tools > *`, never `#tools` itself): `undoAny()` = drawing undo while drawing,
  else the text's one history (1.3.31): our own steps (`ownStep`, panels.js) in order among the editor's own. **Any change to the note's DOM that isn't an editor command (`execCommand`) must go through `domStep(fn)` (or `domRecord(keep)` … `.end()` over many events, 1.3.32)**, or Undo can't take it back (before 1.3.32, the photo, voice note, link and table menus couldn't). It records the change and plays it backwards and forwards with the same nodes. Only a change with its own Undo look (checklist lines glide back) writes its own `ownStep({ undo, redo, alive })`. What isn't saved (the voice-to-text marker, looks like `.sel-img`) stays outside on purpose. A step of ours is taken back once the note's saved form (`collect`) is what it was right after it, or when the editor has nothing left to undo; `textRedo` holds ours and `NATIVE` in Undo's order. `domStep` keeps the editor's earlier steps working because Undo puts back the very same text nodes (a hand-made Undo that rebuilt them broke the text: the web-address link before 1.3.32). Both buttons are `disabled` (grey) when `canUndo()` / `canRedo()` say there is nothing (1.3.23); `ownStep` and an `input` event call `paintUndo()`, as must any other code that changes the ink lists. `note.size` (s/m/l) has no button any more (kept for old notes).
  The note's scrollbar thumb only shows on hover/focus. Shift snaps lines/arrows to 12 directions (`shapeEnd`).
  While drawing, the editor is
  `contentEditable=false` and `#inkCatch` gets the pointer. Mouse-wheel scrolling still works because the
  catcher sits inside the scroller.

- **Smooth scrolling in the list (1.1.43):** a scrolling area (`.view`, or a new one) needs a solid background of its own
  (`var(--bg)` + the dots, `local`), or Windows redraws it on every frame of a scroll (Chromium won't scroll a see-through
  area on the graphics card, to keep ClearType text). Don't put a wheel listener with `passive: false` on `window` or
  `document` (it slows every scroll): put it on the element that needs it. `.view.scrolling` turns the mouse off for
  what's inside while it scrolls (`events.js`); don't rely on hover or clicks there during a scroll.
- **Sticky rows in the list (1.3.37):** anything `position: sticky` in a `.view` (the `.searchrow`s) needs a solid
  background too, covering its padding and the gaps between its buttons, or what scrolls under it shows through.

## Toolbars, menus and pop-ups

- **Measure a menu where it shows (1.5.10):** a window outside the note (barOut) loads its styles and fonts after it opens
  (`ready`), so anything sized by measuring (the ⋯ menu's tags: tags.js picker `fit`, two rows) runs in showAt's
  `before`, in that window once they are in, never in the note before the move. Measured early, a tag that fits was
  left out now and then (it failed the CI tests on a slower machine). Tests read a menu's order with every chip, hidden
  ones too: how many fit depends on the machine's fonts and is checked on its own.

- **A sub-menu acts on a rest only if the mouse is still there (1.5.9):** both menus (note: menus-voice-ink.js `restOn`,
  `under`; list: settings-menus.js `under`) open a sub-menu after `OPEN_REST` (110 ms) and close it after `CLOSE_REST`
  (300 ms), and when the time is up they check that the mouse is still on that line (the line under it, from the menu's
  own mouse events; null between lines and outside the window). Never act on the timer alone: a line crossed on the way
  into the sub-menu closed it, and the note's menu is its own window that grows a moment after the sub-menu opens, so a
  fast mouse is outside it meanwhile and gets no events. Not `:hover` either: a window in the background (headless
  tests) keeps no hover. A menu line's hint (`hint`, Quick open's) is the menu's own (`.mhint` / `#ctxHint`, after
  `HINT_REST` 350 ms), not the system's `title`; in the note it never goes where it would move the lists (above or left
  of them all): the menu would jump under the mouse, which then seems to leave its line.

- **Settings is a sidebar of sections (1.4.25, the owner's pick):** a new setting goes into a `.panel` (with `data-find`
  words) inside the right `.setsec` in list.html, never loose in `#viewSettings`. A new section = a `.setsec` and a
  `#setNav` button with the same `data-sec`, an icon and a short name (`.ls`, the slim rail under 560 px). No folds and no
  animation when switching: it is done often. `#viewSettings` stays the scroller (1.1.43's background, `.scrolling`).
- **No colour the browser keeps by itself (1.4.47):** the note's text colour `--ink` is a `color-mix(in oklab, …)`, so its
  computed value is `oklab(…)`. When the editor keeps a colour as you type (after a delete or a join), it writes that into a
  `<font color>`, which reads it as a hex code: red text. Only the colours a note can pick stay (`COLOR`, panels part, as for
  a paste); `cleanColors` takes the rest off on every input, when a note opens and in `collect`. Cards ignore them too
  (store.js `CARD_COLOR`).
- **Pop-up colours (1.1.16):** everything on a note's pop-ups/toolbars uses `--pop-*` variables, set per app theme by
  `body[data-apptheme]` (note.css end; `appTheme` = `listTheme`, in `noteSettings()`). Don't hard-code colours there.
- **Menus don't close each other (1.1.20, the owner's wish):** `openPop` leaves the other editing menus (`EDIT_POPS`: ⋯, Effects, Add)
  open, newest / clicked on top (`toFront`); each closes alone (`closePop(id)`: its X, its button, Enter in the title);
  Esc, a click in the note, rolling up, locking, drawing… close them all (`closePops`). `#btnCloseAll` (top bar, shown
  by `syncPops` when 2+ of ⋯ / Effects / Add / text toolbar are open) closes all, text toolbar included. Dialogs
  (`DIALOGS`: password, link, questions) still replace each other. Toolbars/menus dragged outside stick to a side only
  within `INK_SNAP` = 12 px (was 40).
- `snapInk` (1.1.22) docks a toolbar/menu only when its edge is within `INK_SNAP` (12 px) of the note's edge, either side (before: overlap of up to half its width still docked).
- **Switches (1.1.20):** a sliding switch sits right after its text (grid, text column `fit-content`), and switches one
  after another are wrapped in `.switches` at start-up (`groupSwitches` in note.js and list.js; CSS subgrid) so they
  line up. A new switch needs nothing extra; keep the `<span>` text + hidden `<input>` + `<i>` structure.
- **Renaming from the bar (1.4.26):** the title must stay a drag area (Windows maximises on a double-click there and the page
  never sees it): renaming is the pencil's (`#btnRename`, no-drag). Hover over the drag area isn't reported either (1.4.29): main polls the
  mouse (`main/bar-hover.js`) and sends `note:bar-hover`; the pencil shows on `body.bar-hover`. Never use `body:hover` for
  anything that must follow the bar. `fit` (top-bar.js) leaves out `.barfill` and `#titleEdit`, does nothing while
  `body.renaming`. A title change goes through `#titleInput`'s `input` (one save path); a rename from the bar is an `ownStep` of
  the note's Undo, never a button of its own.
- **Note design (`#menu`, the ⋯ menu until 1.5.5) and Effects pop-up outside the note (1.1.16):** like the toolbars (`barOut` kinds `menu`, `fx`; 1.3.21: the Checklists pop-up `#ckPop` (1.4.26: Other settings), kind `ck`, `cosmoCkBar` in main/ink-geometry.js). Dragging (`movable`, draw-over.js) takes one step per frame, the last move (1.3.22: each move used to send main a window move, and they queued up). The note's "click elsewhere closes the menus" mousedown must skip `#btnCloseAll` (1.3.22: it closed the inside ones, the button hid, its click never came), dragged only
  by their `.igrip`, placed from the top (`movable(…, { handle, top })`). The menu's window is focusable (title field).
- **A kept window outside the note (`barOut({ keep: true })`, the note's menu) hides only once it has drawn itself empty**
  (`hideDrawn`, 1.4.37): Windows shows a window's last picture when it comes back, so hiding it at once (with the menu
  still in its last frame) made the next menu flicker (old menu, nothing, new menu). A hide planned before the menu
  opened again is dropped (`outs`).
- **Text toolbar outside the note (1.1.16)** works exactly like the drawing toolbar below: `barOut()` makes one helper per
  toolbar (`kind` 'ink' / 'text', window name `cosmoInkBar` / `cosmoTextBar`); main keeps `win.<kind>Win/Out/State` and
  the `ink:*` messages carry `bar: 'text'`. `$`/`$$` search all outside windows (`outDocs`). Its window opens and closes
  with the text toolbar. The text buttons work from there because they use the saved selection (`savedRange`).
- **Drawing toolbar outside the note (1.1.15).** A page can't paint outside its window, so `#inkBar` *moves* (same DOM node,
  listeners and all) into a small window the note opens with `window.open('about:blank', 'cosmoInkBar')`. An about:blank
  window opened by a page is same-origin with it, so note.js can put elements into it and its code keeps running in the
  note. Rules that make this work: `$`/`$$` also search `outDocs`; anything that listens for the toolbar's pointer events
  must use `el.ownerDocument.defaultView`, not `window`; the drag captures the pointer on the page's `<html>` (an element
  that stays put), so it carries on when the toolbar changes windows; positions are screen coordinates. That window loads
  the note's stylesheets and copies `<body>`'s classes and data (`mirror`), plus `inkbar-out`. main.js allows only this
  window, only for note windows, and makes it frameless, transparent, not focusable (clicks never take the focus from the
  note, so the keyboard stays in the note) and a child (`parent`) of the note. Main places it (`inkSpot`: always fully on a
  screen; near a side = stuck, following the note's `move`/`resize`). It's made hidden when drawing starts and closed when
  drawing ends; its place is kept in `localStorage.inkBarOut` (the menus': `menuPopOut`…). localStorage is shared by
  every note, so since 1.4.2 a loose place is kept from the note (`{ mode: 'free', dx, dy }`, `fromNote` / `nearNote` in
  ink-geometry.js), never as a spot on the screen (it opened Note settings on another monitor), and it opens on its note's
  monitor; a stuck one is kept on its note's monitor too (`getDisplayMatching`). Only the drawing toolbar does this; the text toolbar stays
  inside. Pause (`#inkPz`) and Clear all (`#inkClear`) are in the toolbar's bottom row (`.ifoot`) since 1.1.15, so nothing
  sticks out of it. Needs a check on real Windows (transparent window, focus, dragging across windows).
- **Pop-ups and toolbars in a small note** (1.1.16): a scrolling pop-up keeps its X visible (`pinX`); the text and drawing
  toolbars stay inside the note's top (`movable` → `fitIn`, `.fit-tall` scrolls). A new pop-up with an `.ix` X should get `pinX`.
- Rolling a note up keeps drawing/text toolbars open but hidden (`body.rolled`), so they never cover the top bar. The pop-ups
  with a window outside (`menu`, `fx`, `ck`, `tags`) and » show on a rolled-up note (`SHOWS_ROLLED`, 1.4.65): one opened there
  goes straight outside (`startOutside`: a rolled-up note has no room inside), and nothing dropped on one goes in (`dropsIn`).
  Code that shows a note's outside windows calls `showInk(win, true)`, never `showInk(win, !n.rolled)`: `showInk` itself
  knows which ones hide while rolled up.
- **Drop hint (1.4.65):** "will it go back in?" is main's `dropsIn`, the same function for `ink:drop` and the hint
  (`ink:over`), so the outline (`#dropHint`) never shows where letting go keeps it outside. `#dropHint` is its own element,
  not a body class: `mirror` copies the note's body classes into every outside window.
- **The reminders panel never moves** (1.4.19, the owner's wish: it "did the donkey thing"): `#remPop` / `.mbox.rbox` have one
  fixed height (it scrolls inside on a small note), so its top edge stays put. Every view keeps the same rows: In fades
  Repeat and the day (`.rm-off`), Repeat puts the week days in the day's row, the calendar opens in the same box and always
  shows six weeks (1.4.38: the date box, Today / Tomorrow and Several days sit above it, so the grid is 228 px). The date box's numbers are
  separate inputs: a redraw rebuilds them, so code that redraws while one is being typed in sets `DP.focus` (which number gets
  the focus back). A click redraws with `show(view, false)` (no fade); only a change of view fades. A new row there means a
  new height: the editor says its own (`height` = `H_BASE` + `H_ROW` per optional row: Hide the note, Unlock to dismiss),
  and the window sets it as `--rm-h` (1.4.20); `note-ui.test.js` measures that nothing moves and that the form fits.
  1.4.47: when it scrolls (a small note) its scrollbar is clearly visible and "More" (`.rm-more`, sticky, its height taken
  back by a negative margin so nothing moves) sits at its bottom while there is more below (`.rmd.more-below`, `paintMore`).
  The time box: a click picks the whole number (`mouseup` → `select()`, the pick visible), a digit into a full box starts
  it again, and a first digit that can't start two (7 for hours) goes on by itself (`remindAutoNext`).

## Sizes and bars

- Minimum note size 200×120, default 340×300 (`MIN_W`/`MIN_H`/`DEFAULT_W`/`DEFAULT_H` in main.js). The bottom bar's
  formatting buttons scroll sideways (`.tleft`) on narrow notes so Undo, Draw and Add always stay visible.
- The top bar (1.1.13): All notes, New | title | (lock again) Pin, Roll, ••• | Minimise, Maximise, X. Its buttons are 24 px
  below 330 px. Since 1.4.11 (`src/note/top-bar.js`) the title gets its room first and the buttons that don't fit go into
  » (1.4.18: the note's own menu `#ctx`, `showMenu` in menus-voice-ink.js, in an outside window under », kind `'more'`; it was main's), least needed first (`ORDER`); no CSS hides a top-bar button by width any more. A new top-bar button
  needs its place in `ORDER` and a line in `ITEMS` (or it never moves, and a small note's bar runs over:
  `note-ui-bar.test.js` checks the 200 px note).
- The bottom bar must fit on a 340 px note (the default width). Order: B I U S A | bullets checklist | word wrap
  spelling, then — outside the part that scrolls — Undo, Redo (1.1.14), Draw, Add. To fit with the "Draw" label, Undo and
  Redo, the `.tb` buttons are 24 px wide below 440 px and 20 px (tighter gaps) below 430 px; below 390 px Add becomes a round "+".
  At 340 px it fits exactly: measure with a screenshot after adding a button. Narrower notes scroll `.tleft` sideways.

## Editor, CSS and icons

- **One class name, two things (1.5.6):** the list's CSS is one sheet, so a bare class rule reaches every element with that class. `.fold` is both the About / What's new folds (`details.fold`) and the sidebar's arrow (`.schev.fold`): a bare `.fold` border drew a line over the arrow. Scope a rule for a common word by its element or parent.
- **The DOM's `append` writes `null` as text (1.5.13):** our `h(tag, attrs, ...kids)` skips a null child, but
  `el.append(a, cond ? b : null)` shows "null" (a closed note's tab read "Loose onenull"). Spread instead:
  `...(cond ? [b] : [])`.
- `#scroller` has the arrow cursor (scrollbars), `#sheet` the text cursor.
- `collect()` in note.js strips UI-only state (playing voice chips, `.sel-img`) before saving.
- Editor uses `contenteditable` + `execCommand` (deprecated but fully working in Chromium/Electron).
- **CSS gotcha:** a block of declarations without a selector makes the browser drop the NEXT rule too (that hid
  `#textPop.tbar` until 1.1.16). Check for orphan `}` / missing selectors when a rule seems to do nothing.
- **`hidden` loses to a `display` rule:** an element whose class sets `display` (flex, grid…) still shows with the
  `hidden` attribute unless it has its own `[hidden] { display: none; }` (`.tab[hidden]`: hiding Locked never took it off
  the tab bar until 1.4.73). A test that reads only the attribute misses it: check with `isVisible`.
- **Padlock icons** (note lock screen, list cards): the shackle path reaches down into the body; `#lockClip` (note.html and
  list.html) only draws it above y 11, the middle of the body's top line, so no sliver of it ever shows inside the body
  (1.1.15). Keep that if the icon changes.

## Editor details and the notes list

- **Ctrl+F in notes (1.1.23):** `#find`, `findHits` over the editor's text nodes → Ranges, shown with `CSS.highlights` `cn-find` / `cn-find-cur`, scrollbar marks `#findMarks`; Enter/F3 next, Shift prev, Esc closes and selects the match; nothing saved.
- **Picture descriptions (1.1.23):** right-click → Add description…, stored as the picture's `alt` / `title`; Ctrl+F finds and outlines the picture; the list's search looks in `pics` = `pictureWords(html)` from store.js, sent by `list:get`.
- **A sidebar group's click has no timer (1.4.81):** one click opens a group with its tree, or closes both on the group
  shown. A double-click timer once paired fast clicks and went by the tree before the first, so every other quick click
  did nothing: don't bring one back. The arrow is only a mark (`pointer-events: none`).
- **The sidebar's rows are rebuilt on every paint (1.4.45):** `paintSide` replaces `#sideList` each time, so a handler reads what it needs when it runs (`moveLines` counts the siblings when the menu opens). A group's row and its open sub-groups are one `.snode` (`data-node`, not `data-side`, so `[data-side=…]` finds only the row): that is what moves when it is dragged, only among its siblings. While a row is moved (`sd.on`) or the edge dragged (`sizing`), a paint leaves them alone. Settings' `#setNav` is moved between `#side` and `#viewSettings`, never copied: keep one nav, so its handlers stay.
- **Group cards under the mouse (1.4.70, the owner's wish):** a look moves as one. The card and every moving part use one timing, `--gmove` (set on `.card.group`); every hover rule is `.card.group:not(.locked):hover`, so a shut locked group only lifts. A part moves only with what it sits on: the label (`.glabel`) has no transition or hover rule of its own (it rides the folder's front and the notebook's cover). The notebook is bound by rings along its top, so its cover is hinged there (`transform-origin: top center`, a `rotateX`): swinging it from the side left the rings behind. A new moving part follows the same three rules (`list-ui-groups.test.js` reads them from the CSS).
- **A pop-up keeps no element of the list (1.4.74):** `render` re-draws the sidebar rows and group tabs, so an element a
  pop-up opened by is gone after any change it makes. Place it once when it opens (Edit: `placeEditPop`, then only
  `keepEditPopInView`), or find the element again by its key.
- **List cards stay (1.4.16):** a note that changes keeps its card element: `cached()` → `refreshCard` (list/cards.js) moves a freshly built card's attributes and parts into the card on screen, keeping its effect canvas (`.fxc`, still first) and the classes others set (`KEEP_CLASSES`). So a note card's **own** handlers (on the card element: click, menu, drag, drop) must read the note live (`now()` = `noteById`), never the `n` it was built from; handlers on its parts are rebuilt each time. Swapping in a new card made it blink (effect restarted, picture hidden until its load event). Only the new letters get `.ink` spans (`inkIn`, `newLetters`: an LCS of the line texts). Pictures the window already has are fitted at once (`img.complete` → its load handler, in `renderNotes`). Group cards are still rebuilt.
- **Font sizes (1.4.12, the owner's wish):** a font never changes a size. Every note font has one text size (`--fs` by size only, note-base.css; store.js `FONT_PX`), line height (1.45) and box (1em, indent 1.55em: Rounded's). The letters are matched by their small-letter height: `font-size-adjust: .484` (Nunito's) on `#editor`, inherited by every font tag; cards do the same (`.card .txt`, `.sheet .txt`: one size per card size; the `font` shorthand resets `font-size-adjust`, so it is in each rule). A font tag's `size=` is its only size: **never give `font[face]` a `font-size`**. `#editor font { line-height: 1.3 }`: each font sits a little higher or lower on its line, and a line height under the line's keeps a normal-size run in another font from making its line taller. 1.3.15–1.4.11 resized each font instead (`--kf` / `--k` / `--sm`, `CARD_FACE_SIZE`): that grew the text, its line and the box on every font change. Notes from before 1.3.18 had sizes that showed nothing on such tags: `store.js` `dropDeadSizes` takes them off once (`sizes: 2`, data-model.md).
- **Checklist boxes (1.1.23; static since 1.4.13, the owner's wish):** each line's box = `--cb-s/t/p` from `alignChecks` (stripped in `collect`). Nothing is measured from the letters, and no font counts: the box's size = the note's `--fs` × the sizes from its first words up to the line (`sizeOf`: `SIZE` = font[size], `TAG_SIZE` = headings / code / sub / sup, a span's own font-size while typing), centred in the line's first line, whose height is worked out the same way (`LINE_H`: 1.45, a font tag's 1.3). `editor-code.test.js` checks the tables against note-text.css and that `alignChecks` measures no letters. An empty line with its own font / size tags: their size; with none, the box it had with words (`lastOwn`), else the line above's (its words may come in another size). Backspace at a checklist line's start: a nested line goes one level out (`outdentLines`, keeps its tick), a top-level one leaves the list (`outdent`, box removed; its tick isn't taken off first: that was outside Undo). Ticked photos are struck through (`#strikes` overlay). A ticked line's words are struck through by the highlight `cn-done` (1.4.21, `paintDone`; 1.4.23: an underline moved up to the middle of the small letters, `calc(-0.5ex - 0.75px)`, no skip-ink, since a line-through sits where each font puts it and can't be moved), never by a `text-decoration` on the `li`: Chromium draws a decoration set on a parent at the parent's size, so it ran near the top of bigger words (a card: each run's own decoration, `runSpan(r, done)`). A list line with nothing in it (no text, `<br>`, photo) has no height and its box covers the next line's: `dropEmptyLines` (content.js) removes them from copied / pasted HTML, after a paste and when the note opens.
- **Copy / paste (1.3.2):** the note writes the clipboard itself (`onCopy` in `content.js`). Every paste still goes through `sanitize`, our own `application/x-cosmonotes` data too (any web page can write that type): it only gets the `RICH` extras. A new kind of formatting that should survive copy / paste needs its tag / attribute there.
- **List lines (1.4.17, `src/note/fx-format.js` "list lines"):** Bullets, Checklist, Tab, Shift+Tab and Backspace act only on the cursor's or the selected lines (`selLines`: lines whose own words are selected, not a line only touched at its edge), never a whole list, and **move the same `li` elements** inside one `domStep`, so a line keeps its tick and Undo / Redo work. Never use the editor's `indent` / `outdent` / `insertUnorderedList` on lines that stay list lines, and never change a list's `class` or a line's `done` outside a step: the editor builds new lines (no `done`) and doesn't know our class changes (the owner lost 45 ticks to the old whole-list Bullets → Checklist). A line has a box when any list around it is `ul.checklist` (note-text.css), so Bullets works on the outermost checklist's line (`checkLine`) with what is nested in it; lines that change go into a list of their own (`splitOff`; touching lists are joined only in `collect`). Tab puts a line into the list nested in the line above it (`li > ul`); older notes have lists right inside a list (`ul > ul`, the editor's old indent): `outdentLines` / `indentLines` handle them as the line above's nested list. The editor's own commands stay for lines that leave a list (Checklist on lines that all have boxes, Shift+Tab / Backspace on a top-level line) and for making a list from words.
- **Photos (1.1.23):** Delete/Backspace next to a photo deletes it (`leafAfter` / `leafBefore`, `deleteSpan` with `execCommand` so Ctrl+Z works); the photo menu has Copy image + Open in photo viewer. The note page (file://) can't read a photo itself: `stickyfile://` and web pictures are other origins (`fetch()` fails, a canvas they are drawn on is locked), so Copy image asks main (`att:image` → the bytes, `clip:image` → Electron's clipboard, 1.4.3).
- **Fixed heights in the title rows (1.3.12, the owner's wish):** `.titlefld` (Note design), `#titleFontSeg button` and `.etrows .minput` (Edit design) have a fixed height, so picking a title font moves nothing below them. Keep it that way for anything shown in the Title font.
- **Checklist options (1.3.19, `src/note/checklists.js`):** the box's hit test is the line's left padding on its own lines (not beside the lines nested in it), screen px × the zoom (`offsetWidth / rect.width`). With drag on, a click ticks on *release* (a press that moves 4 px is a drag); with it off, on press as before. Moving a line is `relocate` (a list left empty goes too, and comes back with Undo). These changes are not the editor's own, so each is an `ownStep` (panels.js; it stays undoable after typing since 1.3.31); never change the DOM for a line move without a step. **Lists that touch (1.3.25):** two lists of the same kind side by side (the line between them deleted) look like one, so they are one group (`listGroup`, content.js; `sink` / `gather` use it). Never join them in the open note: the editor's own Undo / Redo remembers them apart, and a live join made it lose steps and put lines in the wrong place. They are joined only where there is no editor history: `collect` (what is saved), a pasted piece, a note as it opens (`joinLists`). Between two lists, spaces and a block with nothing in it at all (an empty `<div></div>` the editor leaves: zero high, invisible) count as nothing (`blank`, 1.3.26); a real empty line (`<p><br></p>`) keeps them apart. Redo goes in Undo's order (`textRedo` with `NATIVE`, panels.js). The dragging look (`.cb-moving`) is stripped in `collect`. "Keep boxes the same size": `alignChecks` gives every box the note's own size (`BOX[nf].k × the line's font size`) with the same middle as its measured box; `applyChecks` calls `decorate` when it changes.
- **Notes list (1.1.22–1.1.23):** cards show checklist boxes (`checklistMarks` in store.js → `checks` in `list:get` → `.cb` in list.js / list.css); small card pictures are not enlarged (`fitThumb`); the card menu offers favourites and Edit design, and no Open on desktop. Edit design is a small tabbed pop-up next to the card (Colour / Background / Mouse, `#editTabs`, `.epane`, `editPlace()`), no dimming; picked items have a dark ring.

## Words you can select

The windows' `body` is `user-select: none`, so dragging and clicking never pick words. Words to read are let out by
area, in one rule (list-base.css, top): `.setpane`, `.mbox:not(.rbox)`, `.bintip`, `.version`, with what you press inside
them set back to none (buttons, `summary`, `.seg`, `.pickbtns`, a switch's `i`, pictures). New reading text inside those
areas is selectable by itself: don't add `user-select: text` line by line. New reading text elsewhere: add its area to
that rule. A drag that picks words inside something clickable is not a click (list/events.js "Picking words"), so a
selectable line may sit in a clickable row or label. In a note window, a pop-up's `.hint` lines are selectable.

## Settings switches

A switch's name says what turning it on does, so it starts with a verb: "Allow click-through", "Show the panic button",
not "Click-through" or "Panic button". The hint below it says what happens or where the feature shows up, not how to turn
it on. "Mouse can interact with the background" is the owner's wording and stays. `texts.test.js` checks the verb.

## The drop bar between cards (1.4.85)
While a card is dragged next to another the cards beside the gap move aside (`translate`) and every card is tilted
(`transform`), so `getBoundingClientRect` moves under the mouse. Where the bar goes and which card the mouse is over are
measured on the layout boxes (`list/cards.js` `measure`: `offsetLeft` / `offsetTop`), never the moved ones, or the bar
jumps between the two sides of a gap.

## A dragover reads nothing from the page (1.5.15)
A dragover comes on every mouse move. `measure` reads the grid and every card's box once per drag (again after a scroll
or a new layout); `dropAt` / `planDrop` are arithmetic on that, and `over` writes to the page only when the target
changes. Reading boxes or computed styles there (after the last one changed a class) laid the whole list out again on
each move: 1.5.12–1.5.14 lagged on a real list.

## A drop moves as few cards as it can (1.5.14)
A card moved forward slides the cards between back into its place (list/base.js `moveOne`); pushing them on "to the
first gap" found that gap only at the end of the list, so one drop moved every card after it. The glide after a drop
(`glide`) animates only cards on screen, and only `translate` / `scale`: an animated `filter` or shadow paints the card on
every frame. 142 animations on one drop was the 1.5.12 lag.
