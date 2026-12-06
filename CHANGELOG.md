# CosmoNotes – version history

The app shows no version history (since 1.1.41): it lives only here and in [`CHANGELOG-archive.md`](CHANGELOG-archive.md).
Settings → About shows the version, the date of the last update and the feature list. After an update the app shows
What's new (`src/news.js`, since 1.4.49): short lines for people who use the app, not this file.

This file keeps only the **two newest versions**. Older ones (1.4.58 back to 1.0.0) are in the archive. When a new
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

## 1.4.60 – 7 December 2026

Feedback: each person can send up to 10 reports an hour (the owner's wish), instead of 5 a day.

- `feedback-worker/worker.mjs`: the per-IP count is per clock hour (UTC): KV key `ip:<YYYY-MM-DDTHH>:<hash>`, kept 2
  hours; the limit is `PER_IP_HOUR` (default 10, replaces `PER_IP_DAY`), and a refused report's `retryAfter` runs to the
  next hour (`untilNextHour`), so Submit in the app counts down to it. The whole-day count (`PER_DAY`, 50) is unchanged.
  `wrangler.toml` and the README's variables table say `PER_IP_HOUR = 10`.
- `src/list/feedback.js`: the limit line says "That’s 10 reports this hour. Try again later." instead of "…today".
- `src/about.js` FEATURES: "Send up to 10 reports an hour."
- Takes effect only once the new `worker.mjs` is deployed to Cloudflare (Edit code → paste → Deploy), with the
  `PER_IP_DAY` variable replaced by `PER_IP_HOUR` = `10` (or deleted: 10 is the default).
- Tests: feedback.test.js (10 an hour by default, the 11th waits until the next hour, the next hour counts afresh).

## 1.4.59 – 7 December 2026

What's new only shows up by itself after an update (the owner's wish): Settings → About has no What's new row any more.

- list.html: `#newsRow` / `#btnNews` gone (and `#newsRow[hidden]` in `list-cards.css`). list/settings-menus.js: `renderAbout`
  no longer touches it; `showNews` needs a `from` (no `from`: nothing). `src/news.js`: `latest` gone (only About used it).
- Tests: release.test.js (no row, no `latest`), list-ui-settings.test.js (About has no row).
