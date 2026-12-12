'use strict';
// 1.4.34: Settings → Feedback: a feature request or a bug report, sent to the owner's relay
// (feedback-worker/: a Cloudflare Worker that opens an issue in a private GitHub repo). Rules (architecture.md →
// "Feedback"):
// - Only the list window may use feedback:*. Only main goes online, only on Send, only to RELAY. What is sent is what the form
//   shows: the words typed, the pictures added, the app details if ticked. Nothing from a note.
// - Pictures are made smaller here, never refused: the longest side at most 1600 px, then smaller until the file is at
//   most 600 KB. Re-encoding also drops what a photo carries besides its pixels (place, camera). A GIF up to 8 MB stays as
//   it is (it plays). Each picture is a file in feedback-pics/ from the moment it is added (a draft keeps only its id and a
//   small copy to show), and goes to the relay in its own upload after the report (PUT /picture).
// - The puzzle: the relay's challenge + the report's words, hashed with a counter until the hash starts with `bits` zero
//   bits (~0.3 s here, in small steps so main never stalls). The relay checks it with one hash.
// - Drafts: one per kind (a feature request and a bug report can both be half-written), on disk while typed (store.js
//   feedbackDraft: { feature, bug }) and kept after a Send that failed. A Send that worked clears its kind's draft.
// - After a Send, Submit rests (WAIT, or as long as the relay says).
// - 1.4.36, "Your reports": a report that went out is kept on this PC with the ticket the relay gave for it (store.js
//   feedbackSent). While Feedback shows, the list asks the relay for their status (POST /status), at most every CHECK_EVERY.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { app, ipcMain, net, nativeImage, dialog, BrowserWindow } = require('electron');
const { S } = require('./state');
const { newer } = require('./updater');

const RELAY = 'https://cosmonotes-feedback.v-kasirski.workers.dev';
const WAIT = 60; // seconds Send rests after a report went out
const MAX_BITS = 24; // a relay asking for more than this would keep the PC busy too long
// the same limits as the relay's (feedback-worker/worker.mjs LIMITS)
const LIMITS = { title: 120, text: 4000, expected: 2000, email: 200, details: 300, images: 3 };
const PIC = { side: 1600, bytes: 600e3, gif: 8e6, thumb: 320, thumbGif: 300e3 }; // gif: an animated GIF kept as it is up to 8 MB
const EXT = { png: 'png', jpeg: 'jpg', gif: 'gif' };
const picDir = () => path.join(S.store.root, 'feedback-pics');
const picFile = (p) => path.join(picDir(), `${p.id}.${EXT[p.type]}`);
const isId = (id) => typeof id === 'string' && /^[a-f0-9]{16}$/.test(id);
const KEEP = 50; // reports kept in "Your reports"
const CHECK_EVERY = 10 * 60e3;
// GitHub's issue states, as the relay passes them on (worker STATES), plus gone (the issue was deleted)
const STATUSES = ['backlog', 'todo', 'inprogress', 'inreview', 'done', 'notplanned', 'duplicate', 'gone'];
// the words reports were kept with before 1.4.48 (and an older relay still sends) → the state they meant
const OLD = { received: 'backlog', planned: 'todo', working: 'inprogress', ready: 'inreview', shipped: 'done', rejected: 'notplanned' };
const stateOf = (s) => (STATUSES.includes(s) ? s : OLD[s] || '');

let relay = RELAY; // a test points this at its own server
let restUntil = 0;
let sending = false;
let checkedAt = 0;
let checking = null;
let swept = false; // leftover picture files: cleared once, when the list first asks (feedback:info)
const fetcher = () => (process.versions.electron && net && net.fetch ? net.fetch.bind(net) : globalThis.fetch);
const fromList = (e) => !!(S.listWin && !S.listWin.isDestroyed() && e && e.sender === S.listWin.webContents);
const waitNow = () => Math.max(0, Math.ceil((restUntil - Date.now()) / 1000));

// Windows 11 still says 10.0 in os.release() ("10.0.22631"): only its build, 22000 and up, tells it from Windows 10
function windowsName(release) {
  const m = /^10\.0\.(\d+)/.exec(String(release || ''));
  if (!m) return `Windows ${release}`;
  return `Windows ${Number(m[1]) >= 22000 ? 11 : 10} (build ${m[1]})`;
}
function details() {
  const bits = [`CosmoNotes ${app.getVersion()}`, windowsName(os.release())];
  if (process.versions.electron) bits.push(`Electron ${process.versions.electron}`);
  bits.push(process.arch);
  return bits.join(' · ');
}

// ---------------------------------------------------------------- pictures
// bytes of a PNG or JPEG (nativeImage reads only those; the list draws a WebP / BMP / big GIF into a PNG first), or of a
// GIF of PIC.gif at most, kept as it is so it plays (its size from its header)
// → { type: 'png' | 'jpeg' | 'gif', data: base64, w, h } or null when it isn't one.
// PNG first (screenshots stay sharp), JPEG when PNG is too big, then smaller sizes until it fits.
function shrink(bytes) {
  const buf = Buffer.from(bytes);
  if (buf.length >= 10 && buf.toString('latin1', 0, 4) === 'GIF8') {
    return buf.length <= PIC.gif ? { type: 'gif', data: buf.toString('base64'), w: buf.readUInt16LE(6), h: buf.readUInt16LE(8), gif: buf } : null;
  }
  let img;
  try { img = nativeImage.createFromBuffer(Buffer.from(bytes)); } catch { return null; }
  if (!img || img.isEmpty()) return null;
  const { width: w, height: h } = img.getSize();
  if (!w || !h) return null;
  let side = Math.min(PIC.side, Math.max(w, h));
  let last = null;
  for (let step = 0; step < 10; step++) {
    const k = side / Math.max(w, h);
    const im = k < 1 ? img.resize({ width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)), quality: 'best' }) : img;
    const size = im.getSize();
    const png = im.toPNG();
    if (png.length <= PIC.bytes) return { type: 'png', data: png.toString('base64'), w: size.width, h: size.height };
    const jpg = im.toJPEG(step < 2 ? 85 : 70);
    last = { type: 'jpeg', data: jpg.toString('base64'), w: size.width, h: size.height };
    if (jpg.length <= PIC.bytes) return last;
    side = Math.max(64, Math.round(side * 0.75));
  }
  return last;
}

// a picture added to a form: made smaller (a GIF: as it is), saved as feedback-pics/<id>, and a small copy to show.
// preview: the list's small first frame of a big GIF (main can't read GIFs).
function addPicture(bytes, preview) {
  const s = shrink(bytes);
  if (!s) return null;
  const id = crypto.randomBytes(8).toString('hex');
  const buf = s.gif || Buffer.from(s.data, 'base64');
  try {
    fs.mkdirSync(picDir(), { recursive: true });
    const file = picFile({ id, type: s.type });
    fs.writeFileSync(file + '.tmp', buf);
    fs.renameSync(file + '.tmp', file);
  } catch (err) { console.error('Feedback picture:', err && err.message); return null; }
  const thumb = s.type === 'gif' && buf.length > PIC.thumbGif ? cleanThumb(preview) : thumbOf(s);
  return { id, type: s.type, w: s.w, h: s.h, thumb };
}
const cleanThumb = (t) => (t && ['jpeg', 'png', 'gif'].includes(t.type) && typeof t.data === 'string' && t.data.length <= 400e3 ? { type: t.type, data: t.data } : null);
// a draft's pictures dropped from it (removed, discarded, sent): their files go
function dropPictures(before, after) {
  const keep = new Set((after || []).map((p) => p.id));
  for (const p of before || []) if (!keep.has(p.id)) { try { fs.unlinkSync(picFile(p)); } catch { /* gone */ } }
}
// at start: files no draft points at (a picture added and the app closed before its draft was saved)
function sweepPictures() {
  const keep = new Set();
  const all = readDrafts();
  for (const k of KINDS) for (const p of (all[k] && all[k].images) || []) keep.add(picFile(p));
  let names = [];
  try { names = fs.readdirSync(picDir()); } catch { return; }
  for (const n of names) { const f = path.join(picDir(), n); if (!keep.has(f)) { try { fs.unlinkSync(f); } catch { /* busy */ } } }
}

// ---------------------------------------------------------------- the report
const str = (v, max) => String(v == null ? '' : v).replace(/\r\n?/g, '\n').slice(0, max);
function cleanDraft(d) {
  if (!d || typeof d !== 'object') return null;
  const out = {
    kind: d.kind === 'bug' ? 'bug' : 'feature',
    title: str(d.title, LIMITS.title), text: str(d.text, LIMITS.text), expected: str(d.expected, LIMITS.expected),
    email: str(d.email, LIMITS.email).trim(), withDetails: d.withDetails !== false,
    images: (Array.isArray(d.images) ? d.images : []).slice(0, LIMITS.images)
      .filter((p) => p && EXT[p.type] && isId(p.id) && fs.existsSync(picFile(p)))
      .map((p) => ({ id: p.id, type: p.type, w: Number(p.w) || 0, h: Number(p.h) || 0, thumb: cleanThumb(p.thumb) })),
  };
  const empty = !out.title && !out.text && !out.expected && !out.email && !out.images.length;
  return empty ? null : out;
}
const KINDS = ['feature', 'bug'];
function readDrafts() {
  const raw = S.store.feedbackDraft() || {};
  const out = { feature: null, bug: null };
  if (raw.kind) { const d = cleanDraft(raw); if (d) out[d.kind] = d; return out; } // a draft from before there was one per kind
  for (const k of KINDS) out[k] = raw[k] ? cleanDraft({ ...raw[k], kind: k }) : null;
  return out;
}
function saveDraft(kind, d) {
  if (!KINDS.includes(kind)) return;
  const all = readDrafts();
  const before = all[kind] && all[kind].images;
  all[kind] = d ? cleanDraft({ ...d, kind }) : null;
  S.store.saveFeedbackDraft(all.feature || all.bug ? all : null);
  dropPictures(before, all[kind] && all[kind].images);
}
// The words the puzzle is tied to: the relay builds the same string (worker.mjs wordsOf)
const wordsOf = (r) => JSON.stringify([r.kind, r.title, r.text, r.expected, r.email, r.details, r.version]);
function zeroBits(buf) {
  let n = 0;
  for (const b of buf) { if (b === 0) { n += 8; continue; } n += Math.clz32(b) - 24; break; }
  return n;
}
async function solve(challenge, words, bits) {
  const tail = ':' + crypto.createHash('sha256').update(words).digest('hex');
  for (let n = 0; ; ) {
    const stop = n + 5000;
    for (; n < stop; n++) if (zeroBits(crypto.createHash('sha256').update(`${challenge}:${n}${tail}`).digest()) >= bits) return n;
    await new Promise((r) => setImmediate(r));
  }
}

async function call(url, opts, ms) {
  const res = await fetcher()(url, { ...opts, signal: AbortSignal.timeout(ms) });
  let body = {};
  try { body = await res.json(); } catch { /* not JSON */ }
  return { status: res.status, body: body || {} };
}

// → { ok: true, wait } | { error: 'wait' | 'empty' | 'closed' | 'limit' | 'busy' | 'offline' | 'failed', wait? }
async function send(draft) {
  if (sending) return { error: 'wait', wait: waitNow() };
  if (waitNow() > 0) return { error: 'wait', wait: waitNow() };
  const d = cleanDraft(draft);
  if (!d || !d.title.trim() || (!d.text.trim() && !d.images.length)) return { error: 'empty' }; // a title, and words or a picture
  saveDraft(d.kind, d); // kept whatever happens next
  const report = { kind: d.kind, title: d.title.trim(), text: d.text.trim(), expected: d.kind === 'bug' ? d.expected.trim() : '',
    email: d.email, details: d.withDetails ? details() : '', version: app.getVersion() };
  sending = true;
  try {
    const ch = await call(`${relay}/challenge`, { headers: { 'cache-control': 'no-cache' } }, 15000);
    if (ch.status === 503) return { error: 'closed' };
    const bits = Number(ch.body.bits);
    if (ch.status !== 200 || typeof ch.body.challenge !== 'string' || !(bits >= 0 && bits <= MAX_BITS)) return { error: 'failed' };
    const nonce = await solve(ch.body.challenge, wordsOf(report), bits);
    const body = JSON.stringify({ challenge: ch.body.challenge, nonce, report, pics: d.images.map((p) => ({ type: p.type })) });
    const r = await call(`${relay}/report`, { method: 'POST', headers: { 'content-type': 'application/json' }, body }, 60000);
    if (r.status === 200 && r.body.ok) {
      const missed = await upload(d.images, r.body.uploads);
      remember(report, r.body, d.images);
      saveDraft(d.kind, null); // the report is in: its draft and its picture files go
      restUntil = Date.now() + WAIT * 1000;
      return { ok: true, wait: WAIT, missed };
    }
    if (r.status === 503) return { error: 'closed' };
    if (r.status === 429) {
      restUntil = Date.now() + Math.max(WAIT, Number(r.body.retryAfter) || 0) * 1000;
      return { error: r.body.error === 'busy' ? 'busy' : 'limit', wait: waitNow() };
    }
    return { error: 'failed' };
  } catch (err) {
    console.error('Feedback:', err && err.message);
    return { error: 'offline' };
  } finally {
    sending = false;
  }
}

// each picture in its own upload, as base64 text (the relay passes it on to GitHub without parsing it). → how many failed
async function upload(images, uploads) {
  let missed = 0;
  for (const [i, p] of images.entries()) {
    const u = Array.isArray(uploads) && uploads[i];
    try {
      if (!u) throw new Error('no upload token');
      const q = new URLSearchParams({ path: String(u.path), ts: String(u.ts), token: String(u.token) });
      const res = await call(`${relay}/picture?${q}`, { method: 'PUT', headers: { 'content-type': 'text/plain' }, body: fs.readFileSync(picFile(p)).toString('base64') }, 180000);
      if (res.status !== 200) throw new Error(`picture ${res.status}`);
    } catch (err) {
      console.error('Feedback picture:', err && err.message);
      missed++;
    }
  }
  return missed;
}

// ---------------------------------------------------------------- "Your reports" (1.4.36)
// a small copy of a picture, to show in the form and to look back at: a small JPEG (a GIF as it is, if it is small)
function thumbOf(p) {
  if (p.type === 'gif') return p.data.length <= (PIC.thumbGif * 4) / 3 ? { type: 'gif', data: p.data } : null;
  try {
    const img = nativeImage.createFromBuffer(Buffer.from(p.data, 'base64'));
    if (img.isEmpty()) return null;
    const { width: w, height: h } = img.getSize();
    const k = Math.min(1, PIC.thumb / Math.max(w, h));
    const im = k < 1 ? img.resize({ width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)), quality: 'best' }) : img;
    return { type: 'jpeg', data: im.toJPEG(75).toString('base64') };
  } catch { return null; }
}
// the report as sent, to look back at (1.4.36): its words and small copies of its pictures, never its ticket in the list
function remember(report, body, images = []) {
  const n = Number(body.number);
  if (!Number.isInteger(n) || n <= 0 || typeof body.ticket !== 'string') return;
  const list = S.store.feedbackSent().filter((x) => x.n !== n);
  list.unshift({ n, ticket: body.ticket, kind: report.kind, title: report.title, text: report.text, expected: report.expected,
    pics: images.map((p) => p.thumb).filter(Boolean), sentAt: Date.now(), status: 'backlog' });
  S.store.saveFeedbackSent(list.slice(0, KEEP));
}
// what the list shows: no tickets; `update` when it shipped in a version newer than this one
const reportsView = () => S.store.feedbackSent().map((x) => ({
  n: x.n, kind: x.kind === 'bug' ? 'bug' : 'feature', title: String(x.title || ''), sentAt: Number(x.sentAt) || 0,
  status: stateOf(x.status) || 'backlog', version: x.version || '',
  update: stateOf(x.status) === 'done' && !!x.version && newer(x.version, app.getVersion()),
}));
// asks the relay about every kept report (TRACK.perAsk at a time), keeps what it says; quiet when offline
async function check(force) {
  if (checking) return checking;
  const list = S.store.feedbackSent();
  if (!list.length || (!force && Date.now() - checkedAt < CHECK_EVERY)) return reportsView();
  checking = (async () => {
    try {
      const got = new Map();
      for (let i = 0; i < list.length; i += 20) {
        const r = await call(`${relay}/status`, { method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ tickets: list.slice(i, i + 20).map((x) => ({ n: x.n, t: x.ticket })) }) }, 15000);
        if (r.status !== 200 || !Array.isArray(r.body.reports)) throw new Error(`status ${r.status}`);
        for (const x of r.body.reports) if (stateOf(x.status)) got.set(Number(x.n), { ...x, status: stateOf(x.status) });
      }
      checkedAt = Date.now();
      const now = S.store.feedbackSent(); // sent meanwhile: kept
      S.store.saveFeedbackSent(now.map((x) => (got.has(x.n) ? { ...x, status: got.get(x.n).status, version: got.get(x.n).version || '' } : x)));
    } catch (err) {
      console.error('Feedback status:', err && err.message);
    } finally {
      checking = null;
    }
    return reportsView();
  })();
  return checking;
}

// ---------------------------------------------------------------- IPC (the list window only)
function registerFeedbackIpc() {
  ipcMain.handle('feedback:info', (e) => {
    if (!fromList(e)) return null;
    if (!swept) { swept = true; sweepPictures(); }
    return { details: details(), drafts: readDrafts(), wait: waitNow(), limits: LIMITS };
  });
  ipcMain.handle('feedback:draft', (e, kind, d) => { if (fromList(e)) saveDraft(kind, d); return true; });
  ipcMain.handle('feedback:image', (e, bytes, preview) => (fromList(e) && bytes && bytes.length ? addPicture(bytes, preview) : null));
  ipcMain.handle('feedback:pick', async (e) => {
    if (!fromList(e)) return [];
    const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), {
      title: 'Add pictures', properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp'] }],
    });
    if (r.canceled) return [];
    // the files as they are: the list draws a GIF / WebP / BMP into a PNG first (nativeImage reads only PNG and JPEG),
    // then hands each one to feedback:image
    const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp' };
    const out = [];
    for (const p of r.filePaths.slice(0, LIMITS.images)) {
      try {
        if (fs.statSync(p).size > 50e6) continue;
        out.push({ type: MIME[p.split('.').pop().toLowerCase()] || 'image/png', bytes: fs.readFileSync(p) });
      } catch { /* skip it */ }
    }
    return out;
  });
  ipcMain.handle('feedback:send', (e, d) => (fromList(e) ? send(d) : { error: 'failed' }));
  ipcMain.handle('feedback:reports', (e) => (fromList(e) ? reportsView() : []));
  ipcMain.handle('feedback:check', (e) => (fromList(e) ? check(false) : []));
  // one report as it was sent (its words and small pictures) and where it is now
  ipcMain.handle('feedback:report', (e, n) => {
    if (!fromList(e)) return null;
    const x = S.store.feedbackSent().find((r) => r.n === Number(n));
    const v = x && reportsView().find((r) => r.n === x.n);
    return v ? { ...v, text: String(x.text || ''), expected: String(x.expected || ''), pics: Array.isArray(x.pics) ? x.pics : [], kept: 'text' in x } : null;
  });
}

module.exports = { registerFeedbackIpc, fromList, setRelay: (u) => { relay = String(u).replace(/\/+$/, ''); restUntil = 0; checkedAt = 0; }, shrink, wordsOf, windowsName, LIMITS, RELAY, WAIT };
