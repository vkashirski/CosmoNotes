# CosmoNotes – version history

The app shows no version history (since 1.1.41): it lives only here and in [`CHANGELOG-archive.md`](CHANGELOG-archive.md).
Settings → About shows the version, the date of the last update and the feature list.

This file keeps only the **two newest versions**. Older ones (1.4.34 back to 1.0.0) are in the archive. When a new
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

## 1.4.36 – 28 November 2026

Feedback: "Your reports" shows each report the user sent and where it is: Received, Planned, Working on it, Fixed,
Shipped in 1.4.x (the owner's wish). No accounts: each report gets a private ticket.

- **Under the two choices** in Settings → Feedback: each report's title, Bug / Feature and date, and its status. Done
  (a bug says Fixed) adds "Coming in the next update" (or "Coming in 1.4.x"); Shipped in a newer version than the
  user's says "Update to get it". Also Not planned, Already reported, Removed.
- **A click opens a report** as it was sent: its words, small copies of its pictures, its status; Back (or Feedback in
  the sidebar) returns. The app keeps them (`feedback-sent.json`: `text`, `expected`, `pics` as small JPEGs; `feedback:report`).
- **Where the status comes from:** what the owner does in GitHub (`feedback-worker/README.md` → "Tracking"): labels
  `planned`, `in progress`, `done` (one label for bugs and features, the owner's pick; `fixed` works too), `duplicate`; closing the issue, as completed or as not planned; a milestone named
  like a version (`1.4.40`) is where it ships (worker `statusOf`).
- **Tickets:** the relay's `/report` answers with a ticket (its signature of the issue number); the app keeps the report
  and its ticket in `feedback-sent.json` (store.js `feedbackSent`, the 50 newest). `POST /status` answers only for a
  valid ticket, so nobody can look at anyone else's report; up to 20 tickets per call, and it works while `OPEN` is no.
  `PUZZLE_SECRET` now has to stay as it is (changing it stops every ticket).
- **When it asks** (`main/feedback.js` `check`): when the Feedback section shows, at most every 10 minutes. Offline, the
  last known status stays. Only main goes online, only to `RELAY`.
- **A title and a picture are enough** (the owner's wish): Submit needs a title, and either the words or a picture (the
  app, main's `send` and the relay all check it). "What did you expect?" stays optional.
- **GIFs play** (the owner's wish): a GIF up to 8 MB goes as it is and plays in the issue (in the form it shows by its
  first frame, marked GIF); a bigger one goes as its first frame. WebP and BMP work too (the list draws them into a PNG first, since `nativeImage` reads only PNG and JPEG; before,
  they failed with "That picture couldn't be read."). No videos: the Pictures hint says to turn one into a GIF with
  Snipping Tool or ScreenToGif, and a pasted or dropped video says so too.
- **Pictures travel on their own:** the report says which pictures follow and gets an upload token for each; then each
  picture goes in its own `PUT /picture`, as plain base64 text the relay passes on to GitHub unparsed (big GIFs in one
  JSON message would break the free plan's 10 ms of CPU). In the app each picture is a file in `feedback-pics/` from
  the moment it is added; a draft keeps its id and a small copy to show (drafts stay small, nothing big crosses IPC
  while typing). A picture that didn't go: "Sent. A picture couldn't go."
- **Label `rejected`** → Rejected.
- **"Sent. Thank you!"** goes after 4 seconds.
- **Renamed to Feedback** (the owner's wish): what was "Ground control" in the code is now Feedback everywhere:
  `src/list/feedback.js` and `tests/feedback.test.js` (were `ground-control.js` / `ground-control.test.js`), the IPC
  `feedback:*` and preload's `window.sticky.feedback` (were `gc:*` / `gc`), the element ids and classes `fb…` (were
  `gc…`), the section `data-sec="feedback"` (was `ground`).
- **The relay changed:** paste the new `feedback-worker/worker.mjs` into Cloudflare (Edit code → Deploy) before
  releasing. Reports sent before have no ticket and don't show in the list.
- **Tests:** `feedback.test.js` (tickets, `/status`, every status, main's list and its 10 minutes),
  `list-ui-settings.test.js` (the list, the relay asked when Feedback opens).

## 1.4.35 – 28 November 2026

Tabs: moving a tab now shows where it goes as you drag it, and one Edit title… sets a tab's name, icon and look (the
owner's wishes).

- **Moving tabs (edit mode, the pencil):** the dragged tab lifts and follows the mouse, and the other tabs slide aside at
  once, so its new place is always in sight; it is saved when let go (Esc puts it back). It used the browser's own drag
  and drop before: in the app's window that often only started working after the window was resized, and nothing showed
  where the tab would land until the drop. Now it runs on pointer events (`list/events.js` `followTab`, `slide`,
  `endTabDrag`; the bar holds the pointer, since the tab moves in the page). A press without a move is still a click.
- **Edit title…** (right-click a tab; right-click a group card): one pop-up with the name, the 40 icons and Show: Icon /
  Icon + name / Name. It replaces Icon… / Show… / Show icon only / Show icon and name. The name shows on the tab as it is
  typed and is saved 300 ms after (or on Enter / closing). Favourites, Locked and the Bin: their name and icon are greyed
  out, only how they show changes (they can now be shown as their name only from the menu too). A group with no icon:
  only Name can be picked. A hidden group: its name and icon greyed out (main leaves it alone anyway).
