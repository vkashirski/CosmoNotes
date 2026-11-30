'use strict';
// CosmoNotes "All notes" window, part 7 of 8: Settings → Feedback (1.4.34): request a feature or
// report a bug. First the two choices; picking one opens its form (no switching inside it: the owner wants the choice to be a
// real step). ← Back (by the title) or Feedback in the sidebar again goes back to the choices and keeps what was typed: each
// kind has its own draft, and its card says "Draft". Cancel (by Submit) throws the draft away, after asking. After a report
// went out, the choices show again. 1.4.36: under the choices, "Your reports": what this PC sent and where each one is
// (main asks the relay while Feedback shows, at most every 10 minutes); a click opens one as it was sent (Back returns). main/feedback.js makes pictures smaller, keeps the drafts on disk, solves the relay's puzzle and sends it; this part is
// the form. What is sent is what the form shows. After a report went out, Submit counts down before it works again.
(() => {
  const K = window.COSMO_LIST_KIT;
  const { S, $, $$, h, toast, modal } = K;

  const LINE = {
    sending: 'Sending…',
    empty: 'Add a title, and a few words or a picture.',
    email: 'Check the email.',
    closed: 'Feedback is closed for now.',
    limit: 'That’s all for today. Try again tomorrow.',
    busy: 'Lots of reports today. Try again tomorrow.',
    offline: 'Couldn’t send. Your text is kept. Try again later.',
    failed: 'Couldn’t send. Your text is kept. Try again later.',
    wait: 'Wait a moment, then send again.',
  };
  const NAMES = {
    feature: { head: 'Request a feature', text: 'Your idea', title: 'A short name for it', body: 'What would help you?' },
    bug: { head: 'Report a bug', text: 'What happened?', title: 'A short name for the bug', body: 'What did you do, and what went wrong?' },
  };
  const STATUS = { received: 'Received', planned: 'Planned', working: 'Working on it', ready: 'Done', shipped: 'Shipped',
    done: 'Done', rejected: 'Rejected', notplanned: 'Not planned', duplicate: 'Already reported', gone: 'Removed' };
  const ICONS = { feature: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
    bug: '<rect x="8" y="7" width="8" height="13" rx="4"/><path d="M9.5 7.5 8 5M14.5 7.5 16 5M8 11H4M20 11h-4M8 16H5M19 16h-3M12 11v9"/>' };
  let reports = [];
  let kind = null; // null = the two choices show
  let viewing = null; // a sent report open to look at (its number)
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
  function statusText(r) {
    if (r.status === 'shipped' && r.version) return `Shipped in ${r.version}`;
    if (r.status === 'ready' && r.kind === 'bug') return 'Fixed'; // the owner's one label "done": Fixed for a bug, Done for a feature
    return STATUS[r.status] || STATUS.received;
  }
  function statusNote(r) {
    if (r.status === 'ready') return r.version ? `Coming in ${r.version}` : 'Coming in the next update';
    if (r.update) return 'Update to get it';
    return '';
  }
  function paintReports() {
    const list = $('#fbReportList');
    list.innerHTML = '';
    for (const r of reports) {
      const icon = h('span', { class: 'fbrepicon' });
      icon.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[r.kind] || ICONS.feature}</svg>`;
      const when = r.sentAt ? new Date(r.sentAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : '';
      const note = statusNote(r);
      list.append(h('li', { class: 'fbrep', tabindex: '0', role: 'button', title: 'Open', onclick: () => openReport(r.n),
        onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openReport(r.n); } } }, icon,
        h('span', { class: 'fbrepmain' }, h('b', {}, r.title), h('small', {}, [r.kind === 'bug' ? 'Bug' : 'Feature', when].filter(Boolean).join(' · '))),
        h('span', { class: 'fbrepstat' }, h('i', { class: `fbstat s-${r.status}` }, statusText(r)), note ? h('small', {}, note) : null)));
    }
    $('#fbReports').hidden = !!kind || !!viewing || !reports.length;
  }
  const chip = (r) => [h('i', { class: `fbstat s-${r.status}` }, statusText(r)), statusNote(r) ? h('small', {}, statusNote(r)) : null];
  // one sent report, as it was sent, and where it is now
  async function openReport(n) {
    const r = await S.feedback.report(n);
    if (!r) return;
    viewing = n;
    $('#fbViewTitle').textContent = r.title;
    const stat = $('#fbViewStat');
    stat.innerHTML = '';
    stat.append(...chip(r).filter(Boolean));
    const when = r.sentAt ? new Date(r.sentAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '';
    $('#fbViewMeta').textContent = [r.kind === 'bug' ? 'Bug' : 'Feature', when && `sent ${when}`].filter(Boolean).join(' · ');
    const part = (id, head, text) => {
      const el = $(id);
      el.hidden = !text;
      if (head) el.querySelector('h5').textContent = head;
      el.querySelector('p').textContent = text || '';
    };
    part('#fbViewText', NAMES[r.kind === 'bug' ? 'bug' : 'feature'].text, r.text);
    part('#fbViewExpect', '', r.expected);
    const box = $('#fbViewPics');
    box.innerHTML = '';
    for (const [i, p] of (r.pics || []).entries()) box.append(h('span', { class: 'fbpic' }, h('img', { src: `data:image/${p.type};base64,${p.data}`, alt: `Picture ${i + 1}` })));
    box.hidden = !(r.pics || []).length;
    $('#fbViewOld').hidden = !!r.kept;
    paintKind();
    top();
  }
  async function loadReports(ask) {
    try { reports = (await (ask ? S.feedback.check() : S.feedback.reports())) || []; } catch { /* keep what shows */ }
    paintReports();
  }

  function paintKind() {
    $('#fbReports').hidden = !!kind || !!viewing || !reports.length;
    $('#fbPick').hidden = !!kind || !!viewing;
    $('#fbView').hidden = !viewing;
    $('#fbForm').hidden = !kind;
    $('#fbBack').hidden = !kind && !viewing;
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
    if (viewing) { viewing = null; paintKind(); top(); return; } // from a sent report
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
  // Feedback in the sidebar while it already shows: back to the choices too (a capture listener runs before showSection)
  // the section shows: ask about the reports (main keeps it to once every 10 minutes)
  const sec = $('.setsec[data-sec="feedback"]');
  let wasOn = false;
  new MutationObserver(() => {
    const on = sec.classList.contains('on');
    if (on && !wasOn) loadReports(true);
    wasOn = on;
  }).observe(sec, { attributes: true, attributeFilter: ['class'] });
  const nav = $('#setNav [data-sec="feedback"]');
  nav.addEventListener('click', () => { if (nav.classList.contains('on')) back(); }, true);
  for (const id of ['#fbTitle', '#fbText', '#fbExpect', '#fbEmail']) $(id).addEventListener('input', () => { paintLeft(); say(''); saveSoon(); });
  $('#fbWithDetails').addEventListener('change', saveSoon);
  $('#fbAddPic').addEventListener('click', async () => addFiles(((await S.feedback.pick()) || []).map((x) => new Blob([x.bytes], { type: x.type }))));
  $('#fbSend').addEventListener('click', send);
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
  paintKind();
})();
