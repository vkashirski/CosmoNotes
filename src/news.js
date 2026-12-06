'use strict';
/*
 * CosmoNotes - what's new, in the words people who use the app read.
 * After an update the list shows one pop-up for every version since the one that ran before (main/ipc-update.js
 * newsFrom), newest first, with no version numbers: the big new features as a list, then two folds, closed at first:
 * "Other updates" ("Small updates" when there is no big feature) and "Bug fixes" ("Fixed a bug" for one). It only shows up
 * by itself (Settings -> About has no What's new row). The release page shows the version's own, in the same three parts (build/release-notes.js).
 *
 * One entry per version, newest first (release.test.js).
 *   items: the big new features only, one line each, biggest first: something people will go looking for, such as
 *          reminders with no note. Most versions have none ([]).
 *   other: every smaller change someone will notice (optional), one line each: a new right-click, a button that moved.
 *   fixes: what works again (optional), one line each.
 *   A version with none of the three is skipped by the pop-up.
 * Rules: CLAUDE.md -> "What's new"; texts.test.js checks what it can. CHANGELOG.md stays the technical record.
 */
(() => {
  const NEWS = [
    {
      v: '1.4.60',
      items: [],
      other: [
        'Feedback takes up to 10 reports an hour from you, instead of 5 a day.',
      ],
    },
    {
      v: '1.4.59',
      items: [],
      other: [
        'What’s new shows up by itself after an update, and no longer has a row in About.',
      ],
    },
    {
      v: '1.4.58',
      items: [],
      other: [
        'Switches in Settings say what they turn on, such as Allow click-through and Show the panic button.',
      ],
    },
    {
      v: '1.4.57',
      items: [],
      other: [
        'What’s new lists the big new features first. Smaller changes and repairs are folded away below them.',
      ],
    },
    {
      v: '1.4.56',
      items: [],
      other: [
        'In Reminders, reminders with no note are small tiles of their own, above your notes and apart from them.',
      ],
    },
    {
      v: '1.4.55',
      items: [
        'A reminder can stand on its own, with no note. Click the clock by New note, or right-click an empty spot in All notes.',
      ],
      other: [
        'A reminder with no note goes off in a small card in the corner of your screen, with Snooze and Done. It can be locked or a surprise.',
        'Done reminders wait under Past 30 days in Reminders, so you can set one again.',
        'Reminder comes first in Add, and in the Add menu of a right-click.',
      ],
    },
    {
      v: '1.4.54',
      items: [],
      other: [
        'Right-click a GIF in a note to pause it. It stays paused until you play it again.',
        'Right-click CosmoNotes on the taskbar to start a new note.',
        'Copy image on a GIF pastes the moving GIF into a note.',
        'The card of an open note pinned over an app shows one tag, like “open Excel”.',
      ],
      fixes: [
        'Pasting below a checklist line puts the lines below it, with one box each.',
        'Cutting a whole checklist line takes its box along.',
        'Clicking away from the menu of several picked notes unpicks them.',
      ],
    },
    { v: '1.4.53', items: [] },
    { v: '1.4.52', items: [] },
    { v: '1.4.51', items: [] },
    { v: '1.4.50', items: [] },
    {
      v: '1.4.49',
      items: [],
      other: [
        'Installing an update now shows its progress, instead of CosmoNotes just closing. It opens again when done.',
        'After an update, a short note tells you what changed.',
      ],
    },
  ];

  const parts = (v) => String(v).split('.').map(Number);
  const newer = (a, b) => {
    const x = parts(a); const y = parts(b);
    for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
    return false;
  };
  // the entries newer than `from` up to `to` (both kept as written), newest first; no `from`: only `to`'s own
  const since = (from, to) => NEWS.filter((e) => (from ? newer(e.v, from) : e.v === to) && !newer(e.v, to));
  const all = (list, key) => [...new Set(list.flatMap((e) => e[key] || []))];
  const join = (list) => ({ items: all(list, 'items'), other: all(list, 'other'), fixes: all(list, 'fixes') });
  const lines = (e) => e.items.length + (e.other || []).length + (e.fixes || []).length;
  // after an update: every feature, other change and fix since `from`, one list each, newest first, no versions
  const changes = (from, to) => join(since(from, to));

  window.COSMO_NEWS = { NEWS, since, changes, newer, lines };
})();
