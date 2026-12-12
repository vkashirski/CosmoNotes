'use strict';
// CosmoNotes "All notes" window, part 7 of 8: Settings → Feedback (1.4.34): request a feature or
// report a bug. First the two choices; picking one opens its form (no switching inside it: the owner wants the choice to be a
// real step). ← Back (by the title) or Feedback in the sidebar again goes back to the choices and keeps what was typed: each
// kind has its own draft, and its card says "Draft". Cancel (by Submit) throws the draft away, after asking. After a report
// went out, the choices show again. 1.4.36: under the choices, "Your reports": what this PC sent and where each one is
// (main asks the relay while Feedback shows, at most every 10 minutes); a click opens one as it was sent (Back returns). main/feedback.js makes pictures smaller, keeps the drafts on disk, solves the relay's puzzle and sends it; this part is
// the form. What is sent is what the form shows. After a report went out, Submit counts down before it works again.
// Dev mode (main/feedback-dev.js; only with a dev-secret.json on this PC): Settings → Dev, a section of its own (1.4.89,
// the owner's wish). Its button sits at the very bottom of the sidebar, above the version line, in both layouts, and
// shows only while dev mode works (main is asked when Settings opens: devOn). It holds All reports: every issue in the
// feedback repo from GitHub (Open / All, Refresh); a click opens one in the report view (moved into Dev's panel), with
// "Open in GitHub"; Back (or Dev in the sidebar again) returns to the list.
// 1.4.61: in dev mode a report's status (in All reports and in the one open) is a button: its menu sets the status in
// GitHub (main setStatus). Already reported asks which report it repeats.
(() => {
  const K = window.COSMO_LIST_KIT;
  const { S, $, $$, h, toast, modal, showCtx, hideCtx, ICON, showSection } = K;

  const LINE = {
    sending: 'Sending…',
    empty: 'Add a title, and a few words or a picture.',
    email: 'Check the email.',
    closed: 'Feedback is closed for now.',
    limit: 'That’s 10 reports this hour. Try again later.',
    busy: 'Lots of reports today. Try again tomorrow.',
    offline: 'Couldn’t send. Your text is kept. Try again later.',
    failed: 'Couldn’t send. Your text is kept. Try again later.',
    wait: 'Wait a moment, then send again.',
  };
  const NAMES = {
    feature: { head: 'Request a feature', text: 'Your idea', title: 'A short name for it', body: 'What would help you?' },
    bug: { head: 'Report a bug', text: 'What happened?', title: 'A short name for the bug', body: 'What did you do, and what went wrong?' },
  };
  // GitHub's issue states (Backlog, Todo, In progress, In review, Done, Not planned, Duplicate) in plain words
  const STATUS = { backlog: 'Received', todo: 'Planned', inprogress: 'Being worked on', inreview: 'Almost done', done: 'Done',
    notplanned: 'Not planned', duplicate: 'Already reported', gone: 'Removed' };
  const SETTABLE = ['backlog', 'todo', 'inprogress', 'inreview', 'done', 'notplanned', 'duplicate']; // GitHub's order (not gone)
  const ICONS = { feature: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
    bug: '<rect x="8" y="7" width="8" height="13" rx="4"/><path d="M9.5 7.5 8 5M14.5 7.5 16 5M8 11H4M20 11h-4M8 16H5M19 16h-3M12 11v9"/>' };
  let reports = [];
  let kind = null; // null = the two choices show
  let viewing = null; // a report open to look at: { n, dev } (dev: one of All reports, shown in Settings → Dev)
  const dev = { on: false, issues: [], show: 'open', error: '' }; // All reports, as main last said
  const DEV_LINE = {
    token: 'GitHub refused the token. Check dev-secret.json.',
    repo: 'The repo wasn’t found. Check dev-secret.json.',
    offline: 'Couldn’t reach GitHub.',
    failed: 'GitHub didn’t answer. Try Refresh.',
  };
  const DEV_STATUS_LINE = { // setting a status didn't work (main setStatus)
    write: 'GitHub said no. The token needs Issues: write.',
    repo: 'The repo wasn’t found. Check dev-secret.json.',
    offline: 'Couldn’t reach GitHub.',
    failed: 'GitHub didn’t take it. Try again.',
    nostatus: 'This repo has no issue statuses.',
    dupof: 'There is no report with that number.',
    kept: 'GitHub kept the old status.',
  };
  let drafts = { feature: null, bug: null }; // what main keeps on disk, mirrored
  let pics = []; // { type, data (base64), w, h }: already made smaller by main
  let limits = { images: 3 };
  let restUntil = 0;
  let restTimer = 0;
  let busy = false;
  let saveTimer = 0;

  const draftNow = () => ({ kind, title: $('#fbTitle').value, text: $('#fbText').value, expected: $('#fbExpect').value,
    email: $('#fbEmail').value, withDetails: $('#fbWithDetails').checked, images: pics });
  const hasWords = (d) => !!d && !!((d.title || '').trim() || (d.text || '').trim() || (d.expected || '').trim() || (d.images || []).length);
  // the open form → its kind's draft (here and on disk)
  function keep() {
    clearTimeout(saveTimer);
    if (!kind) return;
    const d = draftNow();
    drafts[kind] = hasWords(d) ? d : null;
    S.feedback.draft(kind, drafts[kind]);
  }
  function saveSoon() { clearTimeout(saveTimer); saveTimer = setTimeout(keep, 500); }

  function say(key, extra) {
    const line = $('#fbLine');
    line.textContent = key ? LINE[key] + (extra ? ` ${extra}` : '') : '';
    line.classList.toggle('err', !!key && key !== 'sending');
  }

  // a counter shows once a box is nearly full
  function paintLeft() {
    for (const [box, em] of [['#fbTitle', '#fbTitleLeft'], ['#fbText', '#fbTextLeft'], ['#fbExpect', '#fbExpectLeft']]) {
      const el = $(box);
      const max = Number(el.getAttribute('maxlength'));
      $(em).textContent = el.value.length >= max * 0.9 ? `${el.value.length} / ${max}` : '';
    }
  }

  // "Sent. Thank you!" under the choices, gone after a few seconds (or when a form opens)
  let doneTimer = 0;
  function thank(missed) {
    const el = $('#fbDone');
    el.textContent = missed ? 'Sent. A picture couldn’t go.' : 'Sent. Thank you!';
    el.hidden = false;
    clearTimeout(doneTimer);
    doneTimer = setTimeout(() => { el.hidden = true; }, 4000);
  }

  // ---- "Your reports"
  const statusText = (r) => STATUS[r.status] || STATUS.backlog;
  function statusNote(r) { // the version milestone, beside In review / Done
    if (r.update) return `In ${r.version}. Update to get it.`;
    if (r.version && r.status === 'done') return `In ${r.version}`;
    if (r.version && r.status === 'inreview') return `Coming in ${r.version}`;
    return '';
  }
  // a status chip; in dev mode a button whose menu sets the status in GitHub
  function statChip(r, settable) {
    if (!settable) return h('i', { class: `fbstat s-${r.status}` }, statusText(r));
    return h('button', { type: 'button', class: `fbstat s-${r.status}`, title: 'Change status', 'aria-haspopup': 'menu',
      onclick: (e) => { e.stopPropagation(); statusMenu(r.n, e.currentTarget); },
      onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') e.stopPropagation(); } }, statusText(r));
  }
  // one line of a list: its icon, title, kind and date (+ more), its status
  function row(r, at, more, open, settable) {
    const icon = h('span', { class: 'fbrepicon' });
    icon.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[r.kind] || ICONS.feature}</svg>`;
    const when = at ? new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : '';
    const note = statusNote(r);
    return h('li', { class: 'fbrep', 'data-n': String(r.n), tabindex: '0', role: 'button', title: 'Open', onclick: open,
      onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } } }, icon,
      h('span', { class: 'fbrepmain' }, h('b', {}, r.title), h('small', {}, [...more, r.kind === 'bug' ? 'Bug' : 'Feature', when].filter(Boolean).join(' · '))),
      h('span', { class: 'fbrepstat' }, statChip(r, settable), note ? h('small', {}, note) : null));
  }
  // which parts show. Feedback: the choices and Your reports, or a form or one of Your reports alone. Dev: All reports,
  // or one of them alone. The one report view sits in the section of the list it was opened from.
  const mine = () => !!viewing && !viewing.dev; // one of Your reports shows (in Feedback)
  const devOne = () => !!viewing && viewing.dev; // one of All reports shows (in Dev)
  function paintParts() {
    const list = !kind && !mine();
    $('#fbPick').hidden = !list;
    $('#fbReports').hidden = !list || !reports.length;
    $('#fbDev').hidden = devOne();
    $('#devBack').hidden = !devOne();
    const view = $('#fbView');
    if (devOne() && view.parentElement !== $('#devPanel')) $('#devPanel').append(view);
    if (mine() && view.parentElement !== $('#fbPanel')) $('#fbPanel').insertBefore(view, $('#fbForm'));
  }
  // Dev's button and section show only while dev mode works; it going away leaves Dev for General
  function paintDevNav() {
    $('#setNav [data-sec="dev"]').hidden = !dev.on;
    $('.setsec[data-sec="dev"]').hidden = !dev.on;
    if (!dev.on && $('.setsec[data-sec="dev"]').classList.contains('on')) showSection('general');
  }
  function paintReports() {
    const list = $('#fbReportList');
    list.innerHTML = '';
    for (const r of reports) list.append(row(r, r.sentAt, [], () => openReport(r.n)));
    paintParts();
  }
  // ---- All reports (dev mode)
  function paintDev() {
    const open = dev.issues.filter((r) => r.open);
    const shown = dev.show === 'all' ? dev.issues : open;
    $$('#fbDevShow button').forEach((b) => {
      b.classList.toggle('on', b.dataset.v === dev.show);
      b.textContent = `${b.dataset.v === 'all' ? 'All' : 'Open'} (${b.dataset.v === 'all' ? dev.issues.length : open.length})`;
    });
    const list = $('#fbDevList');
    list.innerHTML = '';
    for (const r of shown) list.append(row(r, r.createdAt, [`#${r.n}`], () => openDev(r.n), true));
    $('#fbDevLine').textContent = DEV_LINE[dev.error] || (shown.length ? '' : dev.show === 'all' ? 'No reports yet.' : 'No open reports.');
    $('#fbDevLine').classList.toggle('err', !!DEV_LINE[dev.error]);
    paintParts();
  }
  async function loadDev(force) {
    const b = $('#fbDevRefresh');
    b.disabled = true;
    try {
      const r = (await S.feedback.devList(force)) || { on: false };
      dev.on = !!r.on;
      dev.issues = r.issues || [];
      dev.error = r.error || '';
    } catch { /* keep what shows */ }
    b.disabled = false;
    if (!dev.on && devOne()) viewing = null;
    paintDev();
    paintKind();
    paintDevNav();
  }
  async function checkDev() { // is dev mode on? (a file read in main; nothing goes online)
    try { dev.on = !!(await S.feedback.devOn()); } catch { return; }
    if (!dev.on && devOne()) { viewing = null; paintKind(); }
    paintDevNav();
  }
  const chip = (r, settable) => [statChip(r, settable), statusNote(r) ? h('small', {}, statusNote(r)) : null];
  const longDate = (t) => (t ? new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '');
  // the view's top (title, status, meta line) and its pictures; the rest is filled by openReport / openDev
  function showView(r, meta, settable) {
    $('#fbViewTitle').textContent = r.title;
    paintViewStat(r, settable);
    $('#fbViewMeta').textContent = meta.filter(Boolean).join(' · ');
    const box = $('#fbViewPics');
    box.innerHTML = '';
    const list = (r.pics || []).map((p) => ({ src: `data:image/${p.type};base64,${p.data}`, gif: p.type === 'gif' }));
    list.forEach((p, i) => box.append(h('span', { class: 'fbpic' + (p.gif ? ' gif' : '') }, h('img', { src: p.src, alt: `Picture ${i + 1}`, title: 'Click to make it bigger',
      onclick: () => showPic(list, i),
      oncontextmenu: (e) => { e.preventDefault(); picMenu(e, list, i); } }))));
    box.hidden = !list.length;
  }
  function paintViewStat(r, settable) {
    const stat = $('#fbViewStat');
    stat.innerHTML = '';
    stat.append(...chip(r, settable).filter(Boolean));
  }
  // ---- setting a status (dev mode): the chip's menu → main → GitHub; the list and the open report show GitHub's answer
  function statusMenu(n, btn) {
    const r = dev.issues.find((x) => x.n === n);
    if (!r || btn.classList.contains('busy')) return;
    const at = btn.getBoundingClientRect();
    showCtx({ target: btn, clientX: at.left, clientY: at.bottom + 4 }, SETTABLE.map((st) => ({
      label: STATUS[st], icon: `<i class="fbdot s-${st}"></i>`, disabled: st === r.status, run: () => setStatus(n, st),
    })));
  }
  async function setStatus(n, st) {
    let of;
    if (st === 'duplicate') {
      const got = await modal({ title: 'Already reported', text: 'Which report is the same one?', okLabel: 'Set',
        inputs: [{ type: 'text', placeholder: 'Its number, like 12' }],
        check: async ([v]) => (dev.issues.some((x) => x.n === Number(String(v).replace(/^#/, '').trim()) && x.n !== n) ? null : DEV_STATUS_LINE.dupof) });
      if (!got) return;
      of = Number(String(got[0]).replace(/^#/, '').trim());
    }
    const chips = () => [...$$(`#fbDevList .fbrep[data-n="${n}"] .fbstat`), ...(viewing && viewing.dev && viewing.n === n ? $$('#fbViewStat .fbstat') : [])];
    chips().forEach((c) => c.classList.add('busy'));
    let res;
    try { res = await S.feedback.devStatus(n, st, of); } catch { res = { error: 'failed' }; }
    if (res && res.row) { // GitHub's answer, also when it kept the old one
      dev.issues = dev.issues.map((x) => (x.n === n ? res.row : x));
      paintDev();
      if (viewing && viewing.dev && viewing.n === n) paintViewStat(res.row, true);
    } else chips().forEach((c) => c.classList.remove('busy'));
    if (!res || !res.ok) toast(DEV_STATUS_LINE[res && res.error] || DEV_STATUS_LINE.failed);
  }
  // one of All reports (dev mode): its words in the parts the relay wrote, its pictures, its details line
  async function openDev(n) {
    const r = await S.feedback.devIssue(n);
    if (!r) return;
    viewing = { n, dev: true };
    showView(r, [`#${r.n}`, r.kind === 'bug' ? 'Bug' : 'Feature', longDate(r.createdAt), r.open ? '' : 'closed',
      r.comments ? `${r.comments} comment${r.comments === 1 ? '' : 's'}` : ''], true);
    $('#fbViewText').hidden = true;
    $('#fbViewExpect').hidden = true;
    $('#fbViewOld').hidden = true;
    const parts = $('#fbViewParts');
    parts.innerHTML = '';
    for (const p of r.parts || []) parts.append(h('div', { class: 'fbvpart' }, p.head ? h('h5', {}, p.head) : null, h('p', {}, p.text)));
    $('#fbViewFoot').textContent = r.foot || '';
    $('#fbViewFoot').hidden = !r.foot;
    $('#fbViewGh').onclick = () => S.openExternal(r.url);
    $('#fbViewGhRow').hidden = false;
    paintKind();
    top();
  }
  // one sent report, as it was sent, and where it is now
  async function openReport(n) {
    const r = await S.feedback.report(n);
    if (!r) return;
    viewing = { n, dev: false };
    showView(r, [r.kind === 'bug' ? 'Bug' : 'Feature', r.sentAt && `sent ${longDate(r.sentAt)}`]);
    $('#fbViewParts').innerHTML = '';
    $('#fbViewFoot').hidden = true;
    $('#fbViewGhRow').hidden = true;
    const part = (id, head, text) => {
      const el = $(id);
      el.hidden = !text;
      if (head) el.querySelector('h5').textContent = head;
      el.querySelector('p').textContent = text || '';
    };
    part('#fbViewText', NAMES[r.kind === 'bug' ? 'bug' : 'feature'].text, r.text);
    part('#fbViewExpect', '', r.expected);
    $('#fbViewOld').hidden = !!r.kept;
    paintKind();
    top();
  }
  function closeDevView() { if (devOne()) { viewing = null; paintKind(); top(); } }
  async function loadReports(ask) {
    try { reports = (await (ask ? S.feedback.check() : S.feedback.reports())) || []; } catch { /* keep what shows */ }
    paintReports();
  }

  function paintKind() {
    paintParts();
    $('#fbView').hidden = !viewing;
    $('#fbForm').hidden = !kind;
    $('#fbBack').hidden = !kind && !mine();
    $$('#fbPick .fbchoice').forEach((b) => { b.querySelector('.fbdraft').hidden = !hasWords(drafts[b.dataset.kind]); });
    if (!kind) return;
    $('#fbDone').hidden = true;
    $('#fbKindName').textContent = NAMES[kind].head;
    $('#fbExpectRow').hidden = kind !== 'bug';
    $('#fbTextName').textContent = NAMES[kind].text;
    $('#fbTitle').placeholder = NAMES[kind].title;
    $('#fbText').placeholder = NAMES[kind].body;
  }
  const top = () => { $('#viewSettings').scrollTop = 0; }; // choices or a form: from the top
  // shows a form's words (the email and the details switch carry over to an empty one)
  function fill(d) {
    $('#fbTitle').value = (d && d.title) || '';
    $('#fbText').value = (d && d.text) || '';
    $('#fbExpect').value = (d && d.expected) || '';
    if (d && d.email) $('#fbEmail').value = d.email;
    if (d) $('#fbWithDetails').checked = d.withDetails !== false;
    pics = d && Array.isArray(d.images) ? d.images.slice(0, limits.images) : [];
    paintPics();
    paintLeft();
    say('');
  }
  function open(k) {
    kind = k;
    fill(drafts[k]);
    paintKind();
    top();
    $('#fbTitle').focus();
  }
  // back to the choices; what was typed stays as its kind's draft
  function back() {
    if (mine()) { viewing = null; paintKind(); top(); return; } // from a sent report
    if (!kind || busy) return;
    keep();
    kind = null;
    fill(null);
    paintKind();
    top();
  }
  // throw the draft away (asks once something is typed)
  async function cancel() {
    if (!kind || busy) return;
    if (hasWords(draftNow()) && !(await modal({ title: 'Discard this report?', text: 'What you wrote will be lost.', okLabel: 'Discard', danger: true }))) return;
    clearTimeout(saveTimer);
    drafts[kind] = null;
    S.feedback.draft(kind, null);
    kind = null;
    fill(null);
    paintKind();
    top();
  }

  function paintPics() {
    const box = $('#fbPics');
    box.innerHTML = '';
    // each picture shows as main's small copy (the picture itself is a file in main until it is sent)
    pics.forEach((p, i) => box.append(h('span', { class: 'fbpic' + (p.type === 'gif' ? ' gif' : '') },
      p.thumb ? h('img', { src: `data:image/${p.thumb.type};base64,${p.thumb.data}`, alt: `Picture ${i + 1}` }) : h('i', { class: 'fbnothumb' }, 'GIF'),
      h('button', { type: 'button', class: 'fbx', title: 'Remove', onclick: () => { pics.splice(i, 1); paintPics(); saveSoon(); } }, '×'))));
    box.hidden = !pics.length;
    $('#fbAddPic').disabled = pics.length >= limits.images;
  }
  function addPics(list) {
    const room = limits.images - pics.length;
    const got = list.filter(Boolean);
    if (got.length > room) toast(`Up to ${limits.images} pictures.`);
    pics.push(...got.slice(0, Math.max(0, room)));
    paintPics();
    saveSoon();
  }
  // a picture → what main can read: PNG and JPEG as they are; a GIF up to 8 MB as it is (it plays; with a small first
  // frame to show, since main can't read GIFs); anything else Chromium can show (a bigger GIF: its first frame, WebP,
  // BMP…) drawn into a PNG here
  const GIF_MAX = 8e6;
  async function draw(blob, side) { // → a canvas with the picture (its first frame), at most `side` px across
    const bm = await createImageBitmap(blob);
    const k = side ? Math.min(1, side / Math.max(bm.width, bm.height)) : 1;
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(bm.width * k));
    c.height = Math.max(1, Math.round(bm.height * k));
    c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height);
    if (bm.close) bm.close();
    return c;
  }
  const bytesOf = async (b) => (b ? new Uint8Array(await b.arrayBuffer()) : null);
  async function readable(blob) {
    if (blob.type === 'image/png' || blob.type === 'image/jpeg') return { bytes: await bytesOf(blob) };
    try {
      if (blob.type === 'image/gif' && blob.size <= GIF_MAX) {
        let preview = null;
        try { preview = { type: 'jpeg', data: (await draw(blob, 320)).toDataURL('image/jpeg', 0.8).split(',')[1] }; } catch { /* none */ }
        return { bytes: await bytesOf(blob), preview };
      }
      const c = await draw(blob, 0);
      return { bytes: await bytesOf(await new Promise((ok) => c.toBlob(ok, 'image/png'))) };
    } catch { return null; }
  }
  async function addFiles(files) { // Files (pasted, dropped) or Blobs (picked: main reads them)
    const imgs = [...files].filter((f) => f.type.startsWith('image/'));
    if ([...files].some((f) => f.type.startsWith('video/'))) toast('Videos can’t be sent. Turn it into a GIF first.');
    if (!imgs.length) return false;
    const out = [];
    for (const f of imgs.slice(0, Math.max(0, limits.images - pics.length) || 1)) {
      const got = await readable(f);
      const im = got && got.bytes && await S.feedback.image(got.bytes, got.preview);
      if (im) out.push(im); else toast('That picture couldn’t be read.');
    }
    addPics(out);
    return true;
  }

  // Submit spins while it sends ("Sending…" beside it) and counts down while it rests
  const clock = (s) => (s >= 3600 ? `${Math.ceil(s / 3600)} h` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);
  function paintSend() {
    const left = Math.max(0, Math.ceil((restUntil - Date.now()) / 1000));
    const b = $('#fbSend');
    b.disabled = busy || left > 0;
    b.classList.toggle('busy', busy);
    b.firstElementChild.textContent = left > 0 && !busy ? `Submit (${clock(left)})` : 'Submit'; // one width either way (CSS #fbSend)
    $('#fbCancel').disabled = busy;
    $('#fbBack').disabled = busy;
    if (!left && restTimer) { clearInterval(restTimer); restTimer = 0; }
  }
  function rest(secs) {
    restUntil = Date.now() + Math.max(0, secs || 0) * 1000;
    if (secs > 0 && !restTimer) restTimer = setInterval(paintSend, 1000);
    paintSend();
  }

  async function send() {
    const d = draftNow();
    if (!d.title.trim() || (!d.text.trim() && !pics.length)) { say('empty'); return; } // a title, and words or a picture
    if (d.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email.trim())) { say('email'); $('#fbEmail').focus(); return; }
    clearTimeout(saveTimer);
    busy = true;
    say('sending'); // the button only spins
    paintSend();
    let r;
    try { r = await S.feedback.send(d); } catch { r = { error: 'failed' }; }
    busy = false;
    if (r && r.ok) {
      drafts[kind] = null;
      kind = null;
      fill(null);
      paintKind();
      top();
      thank(r.missed); // "Sent. Thank you!" under the choices, for a few seconds
      loadReports(false); // the new one shows as Received
    } else say((r && LINE[r.error]) ? r.error : 'failed');
    rest(r && r.wait);
  }

  $$('#fbPick .fbchoice').forEach((b) => b.addEventListener('click', () => open(b.dataset.kind)));
  $('#fbCancel').addEventListener('click', cancel);
  $('#fbBack').addEventListener('click', back);
  // Feedback shows: ask about the reports (main keeps it to once every 10 minutes). Dev shows: ask GitHub (main keeps it
  // to once every 2 minutes). Feedback or Dev in the sidebar while it already shows: back to the choices / the list (a
  // capture listener runs before showSection)
  const whenShown = (id, run) => {
    const sec = $(`.setsec[data-sec="${id}"]`);
    let wasOn = false;
    new MutationObserver(() => {
      const on = sec.classList.contains('on');
      if (on && !wasOn) run();
      wasOn = on;
    }).observe(sec, { attributes: true, attributeFilter: ['class'] });
  };
  whenShown('feedback', () => loadReports(true));
  whenShown('dev', () => loadDev(false));
  const nav = $('#setNav [data-sec="feedback"]');
  nav.addEventListener('click', () => { if (nav.classList.contains('on')) back(); }, true);
  const devNav = $('#setNav [data-sec="dev"]');
  devNav.addEventListener('click', () => { if (devNav.classList.contains('on')) closeDevView(); }, true);
  $('#devBack').addEventListener('click', closeDevView);
  // Settings opens: is dev mode on? (adding or removing dev-secret.json needs no restart)
  new MutationObserver(() => { if (!$('#viewSettings').hidden) checkDev(); }).observe($('#viewSettings'), { attributes: true, attributeFilter: ['hidden'] });
  for (const id of ['#fbTitle', '#fbText', '#fbExpect', '#fbEmail']) $(id).addEventListener('input', () => { paintLeft(); say(''); saveSoon(); });
  $('#fbWithDetails').addEventListener('change', saveSoon);
  $('#fbAddPic').addEventListener('click', async () => addFiles(((await S.feedback.pick()) || []).map((x) => new Blob([x.bytes], { type: x.type }))));
  $('#fbSend').addEventListener('click', send);
  $('#fbDevRefresh').addEventListener('click', () => loadDev(true));
  $$('#fbDevShow button').forEach((b) => b.addEventListener('click', () => { dev.show = b.dataset.v; paintDev(); }));
  $('#viewSettings').addEventListener('scroll', () => { if (!$('#ctx').hidden) hideCtx(); }, { passive: true }); // a status menu stays by its chip
  // pictures pasted anywhere while Feedback shows, or dropped on its panel
  const shown = () => !!kind && !!$('.setsec[data-sec="feedback"].on') && !$('#viewSettings').hidden;
  document.addEventListener('paste', (e) => {
    if (!shown() || !e.clipboardData) return;
    const files = [...e.clipboardData.files];
    if (files.some((f) => f.type.startsWith('image/') || f.type.startsWith('video/'))) { e.preventDefault(); addFiles(files); }
  });
  const panel = $('#fbPanel');
  panel.addEventListener('dragover', (e) => { if (kind && [...(e.dataTransfer?.types || [])].includes('Files')) { e.preventDefault(); panel.classList.add('drop-on'); } });
  panel.addEventListener('dragleave', (e) => { if (!panel.contains(e.relatedTarget)) panel.classList.remove('drop-on'); });
  panel.addEventListener('drop', (e) => {
    panel.classList.remove('drop-on');
    if (!kind || !e.dataTransfer || !e.dataTransfer.files.length) return;
    e.preventDefault();
    e.stopPropagation();
    addFiles(e.dataTransfer.files);
  });

  // ---- a report's pictures, bigger (#picView, below the title bar): a click on one opens it, fitted to the window (never
  // stretched). Bigger / Smaller (+ / -, the mouse wheel) zoom around the mouse up to 8×; Fit (0) or a double-click goes
  // back. A picture bigger than the window is dragged to look around. Left / Right go through the report's pictures.
  // Copy (Ctrl+C, or right-click a picture) puts it on the clipboard as a PNG (main clip:image; a GIF goes along, so a
  // note it is pasted into gets it moving). Esc, X or a click beside the picture closes it.
  const pv = { list: [], i: 0, scale: 1, fit: 1, nat: null, drag: null };
  const pvImg = $('#pvImg'), pvStage = $('#pvStage');
  const ZOOM = { min: 0.1, max: 8, step: 1.25 };
  const isGifBytes = (b) => b.length > 4 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38; // "GIF8"
  async function copyPic(src) {
    try {
      const bytes = Uint8Array.from(atob(src.slice(src.indexOf(',') + 1)), (c) => c.charCodeAt(0));
      const pic = await createImageBitmap(new Blob([bytes]));
      const c = document.createElement('canvas');
      c.width = pic.width; c.height = pic.height;
      c.getContext('2d').drawImage(pic, 0, 0);
      const blob = await new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('no image'))), 'image/png'));
      if (!(await S.copyImage(new Uint8Array(await blob.arrayBuffer()), isGifBytes(bytes) ? bytes : undefined))) throw new Error('not copied');
      toast('Picture copied');
    } catch { toast('Couldn’t copy this picture'); }
  }
  function picMenu(e, list, i) {
    showCtx(e, [
      { label: 'Make bigger', icon: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5M11 8v6M8 11h6"/></svg>', run: () => showPic(list, i) },
      { label: 'Copy picture', icon: ICON.copy, run: () => copyPic(list[i].src) },
    ]);
  }
  function pvPaint() {
    const { nat, scale } = pv;
    if (!nat) return;
    pvImg.style.width = `${Math.round(nat.w * scale)}px`;
    pvImg.style.height = `${Math.round(nat.h * scale)}px`;
    pvStage.classList.toggle('big', nat.w * scale > pvStage.clientWidth - 32 || nat.h * scale > pvStage.clientHeight - 32);
    $('#pvFit').textContent = `${Math.round(scale * 100)}%`;
    $('#pvOut').disabled = scale <= ZOOM.min + 1e-6;
    $('#pvIn').disabled = scale >= ZOOM.max - 1e-6;
  }
  function pvFitNow() {
    if (!pv.nat) return;
    pv.fit = Math.min(1, (pvStage.clientWidth - 32) / pv.nat.w, (pvStage.clientHeight - 32) / pv.nat.h);
    pv.scale = Math.max(ZOOM.min, pv.fit);
    pvPaint();
  }
  // zoom to s, keeping the point under the mouse (or the middle) where it is
  function pvZoom(s, at) {
    s = Math.min(ZOOM.max, Math.max(ZOOM.min, s));
    if (!pv.nat || s === pv.scale) return;
    const r = pvImg.getBoundingClientRect();
    const st = pvStage.getBoundingClientRect();
    const x = at ? at.x : st.left + st.width / 2, y = at ? at.y : st.top + st.height / 2;
    const fx = (x - r.left) / r.width, fy = (y - r.top) / r.height;
    pv.scale = s;
    pvPaint();
    const r2 = pvImg.getBoundingClientRect();
    pvStage.scrollLeft += r2.left + fx * r2.width - x;
    pvStage.scrollTop += r2.top + fy * r2.height - y;
  }
  function pvLoad() {
    const p = pv.list[pv.i];
    pv.nat = null;
    pvImg.onload = () => { pv.nat = { w: pvImg.naturalWidth || 1, h: pvImg.naturalHeight || 1 }; pvFitNow(); };
    pvImg.src = p.src;
    pvImg.alt = `Picture ${pv.i + 1}`;
    const many = pv.list.length > 1;
    for (const id of ['#pvPrev', '#pvN', '#pvNext']) $(id).hidden = !many;
    $('.pvbar .pvsep').hidden = !many;
    $('#pvN').textContent = `${pv.i + 1} / ${pv.list.length}`;
    $('#pvPrev').disabled = pv.i === 0;
    $('#pvNext').disabled = pv.i === pv.list.length - 1;
  }
  function showPic(list, i) {
    pv.list = list;
    pv.i = i;
    hideCtx();
    $('#picView').hidden = false;
    pvLoad();
  }
  const pvOpen = () => !$('#picView').hidden;
  function closePic() { $('#picView').hidden = true; pvImg.removeAttribute('src'); pv.nat = null; pv.drag = null; }
  const pvGo = (d) => { const i = pv.i + d; if (i >= 0 && i < pv.list.length) { pv.i = i; pvLoad(); } };
  $('#pvPrev').addEventListener('click', () => pvGo(-1));
  $('#pvNext').addEventListener('click', () => pvGo(1));
  $('#pvIn').addEventListener('click', () => pvZoom(pv.scale * ZOOM.step));
  $('#pvOut').addEventListener('click', () => pvZoom(pv.scale / ZOOM.step));
  $('#pvFit').addEventListener('click', pvFitNow);
  $('#pvCopy').addEventListener('click', () => copyPic(pv.list[pv.i].src));
  $('#pvX').addEventListener('click', closePic);
  pvImg.addEventListener('dblclick', (e) => { if (Math.abs(pv.scale - pv.fit) < 1e-6) pvZoom(Math.max(1, pv.fit * 2), e); else pvFitNow(); });
  pvImg.addEventListener('contextmenu', (e) => { e.preventDefault(); showCtx(e, [{ label: 'Copy picture', icon: ICON.copy, run: () => copyPic(pv.list[pv.i].src) }]); });
  pvStage.addEventListener('wheel', (e) => { e.preventDefault(); pvZoom(pv.scale * (e.deltaY < 0 ? ZOOM.step : 1 / ZOOM.step), { x: e.clientX, y: e.clientY }); }, { passive: false });
  pvStage.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    if (e.target !== pvImg) { pv.drag = { away: true }; return; } // beside the picture: closes on release
    e.preventDefault(); // no dragging the picture out, no picking
    if (!pvStage.classList.contains('big')) return;
    pv.drag = { x: e.clientX, y: e.clientY, l: pvStage.scrollLeft, t: pvStage.scrollTop };
    pvStage.setPointerCapture(e.pointerId);
    pvStage.classList.add('moving');
  });
  pvStage.addEventListener('pointermove', (e) => {
    const d = pv.drag;
    if (!d || d.away) return;
    pvStage.scrollLeft = d.l - (e.clientX - d.x);
    pvStage.scrollTop = d.t - (e.clientY - d.y);
  });
  pvStage.addEventListener('pointerup', (e) => {
    const d = pv.drag;
    pv.drag = null;
    pvStage.classList.remove('moving');
    if (d && d.away && e.target === pvStage) closePic();
  });
  // its keys come first while it shows (a capture listener: the window's own keys wait)
  document.addEventListener('keydown', (e) => {
    if (!pvOpen() || !$('#modal').hidden) return;
    const k = e.key, ctrl = e.ctrlKey || e.metaKey;
    let used = true;
    if (k === 'Escape') closePic();
    else if (k === 'ArrowLeft') pvGo(-1);
    else if (k === 'ArrowRight') pvGo(1);
    else if (k === '+' || k === '=') pvZoom(pv.scale * ZOOM.step);
    else if (k === '-') pvZoom(pv.scale / ZOOM.step);
    else if (k === '0') pvFitNow();
    else if (ctrl && k.toLowerCase() === 'c' && !String(getSelection()).trim()) copyPic(pv.list[pv.i].src);
    else used = ctrl && ['a', 'f', 'n', 'x', 'v', 'z', 'y'].includes(k.toLowerCase()); // nothing behind it reacts
    if (used) { e.preventDefault(); e.stopPropagation(); }
  }, true);
  window.addEventListener('resize', () => { if (pvOpen() && pv.nat && Math.abs(pv.scale - pv.fit) < 1e-6) pvFitNow(); });
  // it belongs to the report: leaving the report or Settings closes it
  const pvAway = new MutationObserver(() => { if (pvOpen() && ($('#fbView').hidden || $('#viewSettings').hidden)) closePic(); });
  for (const id of ['#fbView', '#viewSettings']) pvAway.observe($(id), { attributes: true, attributeFilter: ['hidden'] });

  // first paint: the details that would go, and the drafts kept from before (their cards say "Draft")
  (async () => {
    const info = await S.feedback.info();
    if (!info) return;
    limits = info.limits || limits;
    $('#fbDetails').textContent = info.details || '';
    drafts = { feature: null, bug: null, ...(info.drafts || {}) };
    paintKind();
    loadReports(false);
    rest(info.wait);
  })();
  checkDev();
  paintKind();
})();
