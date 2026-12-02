'use strict';
/*
 * CosmoNotes - what's new, in the words people who use the app read.
 * After an update the list shows one short list: the changes of every version since the one that ran before
 * (main/ipc-update.js newsFrom), newest first, with no version numbers; then the fixes under "Bug fixes:".
 * Settings -> About -> What's new shows the newest changes again. The release page shows the version's own
 * (build/release-notes.js).
 *
 * One entry per version, newest first (release.test.js).
 *   items: one per change someone will notice, every detail of it in that one line, the big ones first; [] when
 *          there is nothing to see (the pop-up skips the version).
 *   fixes: what works again (optional), one per fix. Shown last, numbered under "Bug fixes:" (one: "Fixed a bug").
 * Rules: CLAUDE.md -> "What's new"; texts.test.js checks what it can. CHANGELOG.md stays the technical record.
 */
(() => {
  const NEWS = [
    { v: '1.4.53', items: [] },
    { v: '1.4.52', items: [] },
    { v: '1.4.51', items: [] },
    { v: '1.4.50', items: [] },
    {
      v: '1.4.49',
      items: [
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
  const join = (list) => ({ items: [...new Set(list.flatMap((e) => e.items))], fixes: [...new Set(list.flatMap((e) => e.fixes || []))] });
  // after an update: every change and fix since `from`, as one list each, newest first, no versions
  const changes = (from, to) => join(since(from, to));
  // About -> What's new: the newest version up to `to` with something to see
  const latest = (to) => join(NEWS.filter((e) => !newer(e.v, to) && (e.items.length || (e.fixes || []).length)).slice(0, 1));

  window.COSMO_NEWS = { NEWS, since, changes, latest, newer };
})();
