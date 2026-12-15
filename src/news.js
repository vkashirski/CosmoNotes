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
      v: '1.5.21',
      items: [],
      other: [
        'The tab colours stand in neat columns, one colour family each. The plus shows 18 more.',
      ],
    },
    {
      v: '1.5.20',
      items: [],
      other: [
        'All notes and Reminders can have a colour, as strong as you like. Right-click one and pick Edit.',
      ],
      fixes: [
        'New note on the taskbar opens a note quickly, even after a long break.',
      ],
    },
    {
      v: '1.5.19',
      items: [],
      other: [
        'Groups come first in the list, unless you picked your own sorting.',
        'Only the switch in the sort menu turns sorting on. The choices under it just set how the cards get sorted.',
      ],
      fixes: [
        'Undo after making a group by accident puts every card back where it was.',
      ],
    },
    {
      v: '1.5.18',
      items: [],
      fixes: [
        'The notes list stays in place when sorting turns on or off.',
      ],
    },
    {
      v: '1.5.17',
      items: [],
    },
    {
      v: '1.5.16',
      items: [],
      other: [
        'While the list is sorted, moving a card asks before it replaces the layout you made yourself.',
      ],
    },
    {
      v: '1.5.15',
      items: [],
      fixes: [
        'Dragging a card over the list follows the mouse without lag.',
      ],
    },
    {
      v: '1.5.14',
      items: [],
      fixes: [
        'Moving a card in the list is smooth again, and it no longer leaves an empty spot behind.',
      ],
    },
    {
      v: '1.5.13',
      items: [],
      fixes: [
        'A note tab in the tabs layout shows only its title, without "null" after it.',
      ],
    },
    {
      v: '1.5.12',
      items: [],
      other: [
        'Drag a card anywhere to place it yourself, with new notes first. The switch in the sort menu sorts the cards again.',
      ],
    },
    {
      v: '1.5.11',
      items: [],
      fixes: [
        'A link on a picture opens only from the picture, not from the empty space beside it.',
      ],
    },
    {
      v: '1.5.10',
      items: [],
      fixes: [
        'The ⋯ menu shows every tag that fits, also the first time it opens.',
      ],
    },
    {
      v: '1.5.9',
      items: [],
      other: [
        'Sub-menus open sooner when you rest the mouse on their line.',
      ],
      fixes: [
        'A sub-menu stays open while you move the mouse into it, even quickly.',
      ],
    },
    {
      v: '1.5.8',
      items: [],
      other: [
        'Rest the mouse on Quick open in Add to, and it says what Quick open does and where to find it.',
      ],
    },
    {
      v: '1.5.7',
      items: [],
      other: [
        'On a coloured sidebar row, the open and close arrow lights up in that row\u2019s colour when you point at it.',
      ],
    },
    {
      v: '1.5.6',
      items: [],
      fixes: [
        'The sidebar\u2019s open and close arrow has no thin line over it.',
      ],
    },
    {
      v: '1.5.5',
      items: [],
      other: [
        'The ⋯ menu looks like the right-click menu. Tags are at its top, then Add to, Note design, Effects and Other settings.',
        'Note design has the title, colour and see-through. Like Effects, it opens in a pop-up you can drag.',
        'With many tags, the ⋯ menu shows two rows of them. Click + Add for the rest, and to put them on the note.',
      ],
    },
    {
      v: '1.5.4',
      items: [
        'Quick open: add a note to it and open it straight from the tray icon or the taskbar button. Right-click the note and pick Add to.',
      ],
      other: [
        'Right-click a note or its card, or open its ⋯ menu, for Add to. It holds Favourites, the sidebar and Quick open.',
      ],
    },
    {
      v: '1.5.3',
      items: [],
      other: [
        'Cut, Copy and Paste in menus and buttons no longer show their keyboard keys.',
      ],
    },
    {
      v: '1.5.2',
      items: [],
      fixes: [
        'A card dragged and dropped very quickly no longer stays faded.',
      ],
    },
    {
      v: '1.5.1',
      items: [],
    },
    {
      v: '1.5.0',
      items: [
        'CosmoNotes runs on Mac and Linux. The download page has a file for each.',
      ],
    },
    {
      v: '1.4.96',
      items: [],
      other: [
        'In the sidebar, click the arrow by a group or Favourites to open or close it without going there.',
      ],
    },
    {
      v: '1.4.95',
      items: [],
    },
    {
      v: '1.4.94',
      items: [],
      other: [
        'In the sidebar, click Favourites to show your favourites under it. Click it again to close them.',
      ],
    },
    {
      v: '1.4.93',
      items: [],
      other: [
        'A new version shows a small pop-up in your notes, with Install and Later.',
        'When CosmoNotes can’t check for a new version, Settings → About says why.',
      ],
      fixes: [
        'The dot for a new version shows on Settings in the sidebar.',
        'CosmoNotes looks for a new version again soon when the first try fails.',
      ],
    },
    {
      v: '1.4.92',
      items: [],
      fixes: [
        'The Tags box has room around its edges and fits its tags.',
        'Reports sent from a Windows 11 PC say Windows 11 instead of Windows 10.',
      ],
    },
    {
      v: '1.4.91',
      items: [],
      other: [
        'A closed note card has no Open button. Click the card to open it.',
        'On a locked note, the lock button moves to the far right.',
      ],
    },
    {
      v: '1.4.90',
      items: [],
      other: [
        'Tips no longer stay under your notes. Click the small Tip button at the bottom to read one or turn it off.',
        'In the sidebar, the arrow by Favourites shows your favourites right under it.',
        'In the sidebar, New reminder is as big as New note.',
      ],
      fixes: [
        'Opening a group in the sidebar no longer makes the rows shift when it starts to scroll.',
      ],
    },
    {
      v: '1.4.89',
      items: [],
    },
    {
      v: '1.4.88',
      items: [],
      fixes: [
        "The pin's list shows every open window of an app, like each VS Code folder.",
      ],
    },
    {
      v: '1.4.87',
      items: [],
      other: [
        'Right-click an empty spot among your notes and pick New group to make an empty group. Name it right away.',
        'A group stays when you move its last note out. Delete it from its menu when you no longer need it.',
      ],
    },
    {
      v: '1.4.86',
      items: [],
      other: [
        'A note you add to the sidebar shows as a tab in the tabs layout, and the other way round. Right-click a note and pick Add to tabs.',
      ],
    },
    {
      v: '1.4.85',
      items: [],
      fixes: [
        'In My order, one line in the middle of the gap shows where a card will go.',
      ],
    },
    {
      v: '1.4.84',
      items: [],
      other: [
        'Cards glide to their new places when you move them in Free or My order. The card you dropped lands on top.',
      ],
    },
    {
      v: '1.4.83',
      items: [],
      other: [
        'Locked notes and groups can be moved like the others. Drag them into a group or to a new place.',
        'With Free, the window grows and shrinks by whole cards, so the grid always fits.',
      ],
      fixes: [
        'With Free, a card can go to any empty spot, even far from the other cards.',
      ],
    },
    {
      v: '1.4.82',
      items: [
        'Sort by Free to place cards anywhere, like icons on a desktop. Drag a card to an empty spot and it stays there.',
      ],
      other: [
        'Sort by My order keeps the cards packed in the order you choose. Drop a card between two others to move it there.',
      ],
    },
    {
      v: '1.4.81',
      items: [],
      other: [
        'Click a group in the sidebar to open it and show the groups inside. Click it again to close both.',
      ],
      fixes: [
        'Clicking a sidebar group quickly counts every click.',
      ],
    },
    {
      v: '1.4.80',
      items: [],
      other: [
        'Right-click a note and pick Add to sidebar. It shows under Shortcuts in the sidebar, and a click opens it.',
      ],
    },
    {
      v: '1.4.79',
      items: [],
      other: [
        'The colour of a tab or group goes from 10% to 65% strong.',
      ],
    },
    {
      v: '1.4.78',
      items: [],
      other: [
        'The other groups in the sidebar fade while one is open.',
      ],
    },
    {
      v: '1.4.77',
      items: [],
      other: [
        'The group or place open in the sidebar stands out more. A coloured one has a full ring and bar in its colour.',
      ],
    },
    {
      v: '1.4.76',
      items: [],
    },
    {
      v: '1.4.75',
      items: [],
      other: [
        'A coloured group in the sidebar has a thin edge in its colour.',
      ],
    },
    {
      v: '1.4.74',
      items: [],
      fixes: [
        'The Edit pop-up stays in place when you switch between Title and Card.',
      ],
    },
    {
      v: '1.4.73',
      items: [],
      other: [
        'Tabs and groups can have a colour in both layouts, as strong as you like. Right-click one and pick Edit.',
        'A group’s right-click is shorter. Edit holds its name, icon, colour and card look in one place.',
        'Delete group takes the place of Move its notes to Bin. It asks first and says how many notes go to the Bin.',
        'Right-click the empty space by the tabs or in the sidebar to show or hide the Locked tab.',
      ],
      fixes: [
        'Hiding the Locked tab takes it off the tab bar.',
      ],
    },
    {
      v: '1.4.72',
      items: [],
      fixes: [
        'The “Make it a surprise?” title can be read again.',
      ],
    },
    {
      v: '1.4.71',
      items: [],
      other: [
        'In a note’s right-click menu, Add opens its list beside the menu instead of in its place.',
        'Note settings shows More at its bottom when there is more below. Click it to go down.',
        'The reminders panel in a note can be dragged by its grip, also out of the note.',
      ],
    },
    {
      v: '1.4.70',
      items: [],
      other: ['Group settings change only the group’s card. To change several notes, Ctrl+click them, then right-click and pick Note design.'],
      fixes: ['Group cards move smoothly when you point at them, and a notebook opens at its rings.'],
    },
    {
      v: '1.4.69',
      items: [],
      other: ['Undo at the bottom of a note takes back a new title. The pencil no longer turns into an arrow.'],
    },
    {
      v: '1.4.68',
      items: [],
      fixes: ['A note can be pinned over all of Teams again, instead of over just one chat.'],
    },
    {
      v: '1.4.67',
      items: [],
      other: ['Right-click CosmoNotes in the tray or the taskbar to make a new reminder.'],
    },
    {
      v: '1.4.66',
      items: [],
      fixes: ['Note settings and Manage tags no longer twitch when you click them.'],
    },
    {
      v: '1.4.65',
      items: [],
      other: [
        'Note settings, Effects and Manage tags open just under a rolled-up note. One you dragged out stays open when you roll the note up.',
        'Drag a menu back over its note and the note shows an outline. Let go there and the menu goes back inside.',
      ],
    },
    {
      v: '1.4.64',
      items: [],
      other: ['Click a picture in a report to see it bigger. You can zoom in and copy it.'],
    },
    {
      v: '1.4.63',
      items: [],
      other: ['Words in Settings and pop-ups can be selected and copied, like the text of your reports.'],
    },
    {
      v: '1.4.62',
      items: [],
      other: ['Received shows as a light blue ring and Almost done is violet, so only Done is green.'],
    },
    {
      v: '1.4.61',
      items: [],
      other: [
        'Search settings stays at the top of Feedback, also while a request or a report is open.',
        'Each status of your reports has its own colour, with solid green for Done.',
      ],
    },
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
