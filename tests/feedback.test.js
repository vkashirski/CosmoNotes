'use strict';
// Settings → Feedback (1.4.34): a feature request or a bug report. First the relay (feedback-worker/worker.mjs) under Node with
// a stand-in KV and GitHub: the challenge and the puzzle, the fields' limits, pictures, one use per challenge, the count
// per IP and per day, the off switch, a GitHub failure, @names tamed. Then main's side (main/feedback.js) against the
// real relay on a local server: only the list window, the draft on disk (kept after a failed Send, gone after one that
// worked), pictures made smaller and never refused, what is sent (the app details only when ticked), Send resting.
// 1.4.36, "Your reports": the relay's tickets and /status (the issue's GitHub status → what the user sees), main
// keeping sent reports and asking about them (not more than every 10 minutes, quiet when offline).
const assert = require('assert');
const crypto = require('crypto');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const app = require('./helpers/app'); // note: it puts a stand-in global Response; the relay's replies are read with body()

const body = async (r) => JSON.parse(typeof r.text === 'function' ? await r.text() : r.body);
const kv = () => { const m = new Map(); return { m, get: async (k) => (m.has(k) ? m.get(k) : null), put: async (k, v) => { m.set(k, v); } }; };
// GitHub, played: every call is kept; `fail` makes the next issue fail
const gh = { calls: [], fail: false, next: 1, issues: {} }; // issues: what GET /issues/<n> answers (none: 404)
const fetch0 = globalThis.fetch;
globalThis.fetch = async (url, o = {}) => {
  if (!String(url).startsWith('https://api.github.com/')) return fetch0(url, o);
  gh.calls.push({ url: String(url), method: o.method, body: o.body ? JSON.parse(o.body) : null, auth: o.headers.authorization });
  const asked = o.method === 'GET' && String(url).match(/\/issues\/(\d+)$/);
  if (asked) { const i = gh.issues[asked[1]]; return { ok: !!i, status: i ? 200 : 404, json: async () => i || {} }; }
  const ok = !(gh.fail && String(url).endsWith('/issues'));
  return { ok, status: ok ? 201 : 500, json: async () => (String(url).endsWith('/issues') ? { number: gh.next++ } : { content: {} }) };
};
const zeroBits = (buf) => { let n = 0; for (const b of buf) { if (b === 0) { n += 8; continue; } n += Math.clz32(b) - 24; break; } return n; };
const sha = (s) => crypto.createHash('sha256').update(s);
function solve(challenge, words, bits) {
  const tail = ':' + sha(words).digest('hex');
  for (let n = 0; ; n++) if (zeroBits(sha(`${challenge}:${n}${tail}`).digest()) >= bits) return n;
}
const png = (w, h) => { const b = Buffer.alloc(33); Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); return b; };

(async () => {
  const W = await import(pathToFileURL(path.join(app.ROOT, 'feedback-worker', 'worker.mjs')).href);
  const relay = W.default;
  const env = { GITHUB_TOKEN: 'tok', PUZZLE_SECRET: 'secret-for-tests', REPO: 'me/feedback', OPEN: 'yes', PER_IP_HOUR: '3', PER_DAY: '5', BITS: '8', LIMITS: kv() };
  const get = (p, e = env) => relay.fetch(new Request(`https://relay.test${p}`), e);
  const post = (msg, ip = '1.1.1.1', e = env) => relay.fetch(new Request('https://relay.test/report', { method: 'POST', body: typeof msg === 'string' ? msg : JSON.stringify(msg), headers: { 'cf-connecting-ip': ip } }), e);
  const R = (o = {}) => ({ kind: 'bug', title: 'Notes jump', text: 'They move by @someone #12', expected: 'Stay put', email: 'a@b.co', details: 'CosmoNotes 1.4.34', version: '1.4.34', ...o });
  async function signed(report, pics, e = env) {
    const c = await body(await get('/challenge', e));
    return { challenge: c.challenge, nonce: solve(c.challenge, W.wordsOf(report), Number(e.BITS)), report, pics: (pics || []).map((p) => ({ type: p.type })) };
  }
  // one picture, after its report: PUT /picture with the report's upload token, its base64 as the body
  const put = (u, data, e = env, q = {}) => relay.fetch(new Request(`https://relay.test/picture?${new URLSearchParams({ path: u.path, ts: String(u.ts), token: u.token, ...q })}`, { method: 'PUT', body: data }), e);

  // ---- the relay: the challenge
  const ch = await body(await get('/challenge'));
  assert.equal(ch.bits, 8, 'the puzzle size comes from BITS');
  assert.equal(ch.challenge.split('.').length, 3, 'time.random.signature');
  assert.equal((await get('/nothing')).status, 404);

  // ---- a report: the issue first (showing where its pictures go), then each picture in its own upload; @names tamed
  const pic = { type: 'png', data: png(10, 10).toString('base64') };
  const jpg = { type: 'jpeg', data: Buffer.from([0xff, 0xd8, 0xff, 0, 1]).toString('base64') };
  const GIF = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
  let r = await post(await signed(R(), [pic, jpg]));
  assert.equal(r.status, 200);
  const sent1 = await body(r);
  assert.equal(sent1.ok, true);
  assert.equal(sent1.number, 1);
  assert.match(sent1.ticket, /^[\w-]{22}$/, 'a ticket for "Your reports"');
  assert.deepEqual(gh.calls.map((c) => c.method), ['POST'], 'only the issue: the pictures come next, one by one');
  const issue = gh.calls[0].body;
  assert.deepEqual(issue.labels, ['bug']);
  assert.equal(issue.title, 'Notes jump');
  assert.ok(issue.body.includes('@​someone') && issue.body.includes('#​12') && !/@someone/.test(issue.body), 'a report can’t ping anyone or link an issue');
  assert.ok(issue.body.includes('Stay put') && issue.body.includes('Reply to: a@​b.co') && issue.body.includes('CosmoNotes 1.4.34'));
  assert.equal(sent1.uploads.length, 2, 'an upload token for each picture');
  assert.match(sent1.uploads[0].path, /^reports\/\d{4}-\d\d\/\d{4}-\d\d-\d\d-\w+-1\.png$/);
  assert.match(sent1.uploads[1].path, /-2\.jpg$/);
  for (const u of sent1.uploads) assert.ok(issue.body.includes(`https://github.com/me/feedback/blob/main/${u.path}?raw=true`), 'the issue shows where each picture goes');
  gh.calls.length = 0;
  assert.equal((await put(sent1.uploads[0], pic.data)).status, 200);
  assert.equal((await put(sent1.uploads[1], jpg.data)).status, 200);
  assert.deepEqual(gh.calls.map((c) => [c.method, c.url.split('/contents/')[1]]), [['PUT', sent1.uploads[0].path], ['PUT', sent1.uploads[1].path]]);
  assert.equal(gh.calls[0].body.content, pic.data, 'the picture goes on as the app sent it (never decoded)');
  assert.ok(gh.calls.every((c) => c.auth === 'Bearer tok' && c.url.startsWith('https://api.github.com/repos/me/feedback/')), 'the token goes only to GitHub, for REPO');
  // the uploads' guards
  const u0 = sent1.uploads[0];
  assert.equal((await put({ ...u0, token: 'forged-token-xxxxxxxxx' }, pic.data)).status, 403, 'only with the relay’s token');
  assert.equal((await put({ ...u0, path: u0.path.replace('-1.png', '-3.png') }, pic.data)).status, 403, 'only for its own path');
  assert.equal((await put(sent1.uploads[1], pic.data)).status, 400, 'a JPEG’s path takes only a JPEG');
  assert.equal((await put(u0, pic.data + '","branch":"x')).status, 400, 'no quotes: nothing slips into what goes to GitHub');
  assert.equal((await put(u0, 'iVBORw0KGgo' + 'A'.repeat(1e6))).status, 400, 'a PNG of 1 M of base64 at most');
  const now0 = Date.now;
  Date.now = () => now0() + 31 * 60e3;
  assert.equal((await put(u0, pic.data)).status, 400, 'an upload token is good for 30 minutes');
  Date.now = now0;
  gh.calls.length = 0;
  r = await post(await signed(R({ kind: 'feature', expected: '', email: '' }), []));
  assert.deepEqual(gh.calls[0].body.labels, ['enhancement'], 'a feature request');
  assert.ok(gh.calls[0].body.body.includes('No email given.'));
  assert.deepEqual((await body(r)).uploads, []);

  // ---- the puzzle: tied to the words, signed by the relay, not too old, used once
  let m = await signed(R({ title: 'one' }), []);
  assert.equal((await post({ ...m, report: R({ title: 'two' }) })).status, 400, 'a solved puzzle can’t carry other words');
  const [ts, rand] = m.challenge.split('.');
  assert.equal((await body(await post({ ...m, challenge: `${ts}.${rand}.forged` }))).error, 'puzzle', 'only the relay’s own challenges');
  assert.equal((await post(m)).status, 200);
  assert.equal((await body(await post(m))).error, 'used', 'one report per challenge');
  const old = await signed(R({ title: 'old' }), []);
  Date.now = () => now0() + 16 * 60e3;
  assert.equal((await body(await post(old))).error, 'expired', 'a challenge is good for 15 minutes');
  Date.now = now0;

  // ---- the fields' limits and the pictures
  const bad = async (report, pics) => (await post(await signed(report, pics))).status;
  assert.equal(await bad(R({ title: '' }), []), 400, 'a title is needed');
  assert.equal(await bad(R({ text: '  ' }), []), 400, 'and some words, or a picture');
  const picOnly = { ...env, LIMITS: kv() };
  assert.equal((await post(await signed(R({ title: 'see picture', text: '', expected: '' }), [pic], picOnly), '8.8.8.8', picOnly)).status, 200, 'a title and a picture are enough');
  // a GIF up to 8 MB (10.7 M of base64) goes as it is and plays in the issue
  const gifSent = await body(await post(await signed(R({ title: 'a gif' }), [{ type: 'gif' }], picOnly), '8.8.8.9', picOnly));
  assert.match(gifSent.uploads[0].path, /-1\.gif$/, 'into the repo as a .gif');
  const bigGif = 'R0lGODlh' + 'A'.repeat(10_600_000);
  gh.calls.length = 0;
  assert.equal((await put(gifSent.uploads[0], bigGif, picOnly)).status, 200, 'a GIF of nearly 8 MB');
  assert.equal(gh.calls[0].body.content.length, bigGif.length);
  assert.equal((await put(gifSent.uploads[0], bigGif + 'A'.repeat(200_000), picOnly)).status, 400, 'over 8 MB: no');
  assert.equal((await put(gifSent.uploads[0], pic.data, picOnly)).status, 400, 'a GIF’s path takes only a GIF');
  assert.equal(await bad(R({ text: 'x'.repeat(4001) }), []), 400, 'text: 4000 at most');
  assert.equal(await bad(R({ kind: 'rant' }), []), 400);
  assert.equal(await bad(R(), [pic, pic, pic, pic]), 400, '3 pictures at most');
  assert.equal(await bad(R(), [{ type: 'webp' }]), 400, 'only PNG / JPEG / GIF');
  assert.equal((await post('{nope')).status, 400);
  assert.equal((await relay.fetch(new Request('https://relay.test/report', { method: 'POST', body: 'x', headers: { 'content-length': '9000000' } }), env)).status, 413, 'too big');

  // ---- the counts: per IP an hour (PER_IP_HOUR = 3; 1.1.1.1 sent 3 already), and the whole day (PER_DAY = 5)
  r = await post(await signed(R({ title: 'four' }), []));
  assert.equal(r.status, 429);
  const lim = await body(r);
  assert.equal(lim.error, 'limit');
  assert.ok(lim.retryAfter > 0 && lim.retryAfter <= 3600, 'until the next hour');
  assert.equal((await post(await signed(R({ title: 'b1' }), []), '2.2.2.2')).status, 200);
  assert.equal((await post(await signed(R({ title: 'b2' }), []), '2.2.2.2')).status, 200);
  assert.equal((await body(await post(await signed(R({ title: 'c1' }), []), '3.3.3.3'))).error, 'busy', 'the day is full for everyone');
  assert.ok(![...env.LIMITS.m.keys()].some((k) => k.includes('1.1.1.1')), 'IPs are kept only as a hash');
  { // a new hour: the same IP may send again (10 an hour when PER_IP_HOUR isn't set)
    const realNow = Date.now;
    const envH = { ...env, LIMITS: kv(), PER_DAY: '50' };
    delete envH.PER_IP_HOUR;
    const t0 = Date.UTC(2026, 11, 7, 13, 50);
    try {
      Date.now = () => t0;
      for (let i = 0; i < 10; i++) assert.equal((await post(await signed(R({ title: `h${i}` }), [], envH), '7.7.7.7', envH)).status, 200, `report ${i + 1} of 10`);
      const full = await body(await post(await signed(R({ title: 'h10' }), [], envH), '7.7.7.7', envH));
      assert.equal(full.error, 'limit', 'the 11th in an hour waits');
      assert.equal(full.retryAfter, 600, 'until the next hour starts');
      Date.now = () => t0 + 10 * 60e3;
      assert.equal((await post(await signed(R({ title: 'next hour' }), [], envH), '7.7.7.7', envH)).status, 200, 'the next hour counts afresh');
    } finally { Date.now = realNow; }
  }

  // ---- GitHub failing: an error, and not counted
  const env2 = { ...env, LIMITS: kv() };
  gh.fail = true;
  assert.equal((await post(await signed(R(), [], env2), '4.4.4.4', env2)).status, 502);
  gh.fail = false;
  assert.ok(![...env2.LIMITS.m.keys()].some((k) => k.startsWith('ip:') || k.startsWith('day:')), 'a report GitHub refused isn’t counted');

  // ---- 1.4.36: /status: only with the relay's ticket; the issue's GitHub status (or its state) and milestone → a status
  const ask = async (tickets, e = env) => body(await relay.fetch(new Request('https://relay.test/status', { method: 'POST', body: JSON.stringify({ tickets }) }), e));
  const iss = (o) => ({ state: 'open', state_reason: null, labels: [], milestone: null, status: null, ...o });
  const ST = { backlog: { id: 2, name: 'Backlog', category: 'backlog' }, todo: { id: 3, name: 'Todo', category: 'planned' },
    progress: { id: 4, name: 'In progress', category: 'started' }, review: { id: W.IN_REVIEW, name: 'In review', category: 'started' },
    done: { id: 5, name: 'Done', category: 'completed' }, notplanned: { id: 6, name: 'Not planned', category: 'not_planned' },
    duplicate: { id: 7, name: 'Duplicate', category: 'duplicate' } };
  const closed = (status, reason, o) => iss({ state: 'closed', state_reason: reason, status, ...o });
  const cases = [
    [iss({}), { status: 'backlog' }],
    [iss({ status: ST.backlog }), { status: 'backlog' }],
    [iss({ status: ST.todo }), { status: 'todo' }],
    [iss({ status: { ...ST.todo, name: 'Ready' } }), { status: 'todo' }, 'matched by category, never by name'],
    [iss({ status: ST.progress, labels: [{ name: 'bug' }] }), { status: 'inprogress' }],
    [iss({ status: ST.review }), { status: 'inreview' }],
    [iss({ status: ST.review, milestone: { title: '1.4.40' } }), { status: 'inreview', version: '1.4.40' }],
    [iss({ status: ST.progress, milestone: { title: '1.4.40' } }), { status: 'inprogress' }],
    [closed(ST.done, 'completed', { milestone: { title: '1.4.40' } }), { status: 'done', version: '1.4.40' }],
    [closed(ST.done, 'completed', { milestone: { title: 'Someday' } }), { status: 'done' }],
    [closed(ST.done, 'completed'), { status: 'done' }],
    [closed(ST.notplanned, 'not_planned'), { status: 'notplanned' }],
    [closed(ST.duplicate, 'duplicate'), { status: 'duplicate' }],
    [iss({ labels: [{ name: 'planned' }, { name: 'in progress' }, { name: 'done' }, { name: 'rejected' }] }), { status: 'backlog' }, 'labels never say where it is'],
    // no status (GitHub left it out): the state says it
    [closed(null, 'completed', { milestone: { title: '1.4.40' } }), { status: 'done', version: '1.4.40' }],
    [closed(null, 'not_planned'), { status: 'notplanned' }],
    [closed(null, 'duplicate'), { status: 'duplicate' }],
    [closed(null, null), { status: 'done' }],
    [iss({ status: { id: 99, name: 'Blocked', category: 'waiting' } }), { status: 'backlog' }, 'a new category: by the state'],
    [closed({ id: 99, name: 'Shelved', category: 'archived' }, 'completed'), { status: 'done' }],
  ];
  for (const [i, want, why] of cases) assert.deepEqual(W.statusOf(i), want, why || JSON.stringify(i));
  for (const [, want] of cases) assert.ok(W.STATES.includes(want.status), 'only GitHub\'s seven states');
  const other = await body(await post(await signed(R({ title: 'second' }), []), '6.6.6.6', { ...env, LIMITS: kv() }));
  const [n1, t1, n2, t2] = [sent1.number, sent1.ticket, other.number, other.ticket];
  gh.issues = { [n1]: iss({ status: ST.todo }), [n2]: closed(ST.done, 'completed', { milestone: { title: '1.4.40' } }) };
  gh.calls.length = 0;
  let st = await ask([{ n: n1, t: t1 }, { n: n1, t: t2 }, { n: 999, t: t1 }, { n: 'x', t: 'y' }, { n: n2, t: t2 }]);
  assert.deepEqual(st.reports, [{ n: n1, status: 'todo' }, { n: n1, status: 'unknown' }, { n: 999, status: 'unknown' }, { n: 'x', status: 'unknown' }, { n: n2, status: 'done', version: '1.4.40' }], 'a ticket works only for its own report');
  assert.equal(gh.calls.length, 2, 'GitHub is asked only for valid tickets');
  delete gh.issues[n1];
  assert.equal((await ask([{ n: n1, t: t1 }])).reports[0].status, 'gone', 'a deleted issue');
  assert.equal((await ask(Array.from({ length: 30 }, () => ({ n: 1, t: 'x' })))).reports.length, 20, '20 tickets per ask at most');
  assert.equal((await relay.fetch(new Request('https://relay.test/status', { method: 'POST', body: '{"tickets": 5}' }), env)).status, 400);
  assert.equal((await ask([{ n: n2, t: t2 }], { ...env, OPEN: 'no' })).reports[0].status, 'done', 'a closed relay still answers about sent reports');

  // ---- the off switch
  const shut = { ...env, OPEN: 'no' };
  assert.equal((await get('/challenge', shut)).status, 503);
  assert.equal((await body(await post({}, '5.5.5.5', shut))).error, 'closed');

  // ---------------------------------------------------------------- main's side
  const relayEnv = { ...env, LIMITS: kv(), PER_IP_HOUR: '2', PER_DAY: '50' };
  let lastPost = null;
  let down = false;
  let statusAsks = 0;
  const uploads = []; // the pictures' bodies (PUT /picture)
  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    if (down) { res.writeHead(500); res.end('{}'); return; }
    const raw = Buffer.concat(chunks).toString();
    if (req.url === '/status') statusAsks++;
    else if (req.method === 'POST') lastPost = JSON.parse(raw);
    else if (req.method === 'PUT') uploads.push(raw);
    const out = await relay.fetch(new Request(`https://relay.test${req.url}`, { method: req.method, body: req.method === 'GET' ? undefined : raw, headers: { 'cf-connecting-ip': '9.9.9.9' } }), relayEnv);
    res.writeHead(out.status, { 'content-type': 'application/json' });
    res.end(typeof out.text === 'function' ? await out.text() : out.body);
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const fb = require('../main/feedback');
  fb.setRelay(`http://127.0.0.1:${server.address().port}/`);
  assert.match(fb.RELAY, /^https:\/\/[\w.-]+\.workers\.dev$/, 'the app sends only to its relay, over https');

  const { H, ev } = await app.start({ realTime: true });
  await H['list:show']();
  const L = ev(app.listWin());
  const note = ev(app.noteWins()[0]);
  assert.equal(await H['feedback:info'](note), null, 'a note window can’t use Feedback');
  assert.deepEqual(await H['feedback:send'](note, R()), { error: 'failed' });
  let info = await H['feedback:info'](L);
  assert.deepEqual(info.drafts, { feature: null, bug: null });
  assert.equal(info.wait, 0);
  assert.match(info.details, /^CosmoNotes 1\.0\.0 · Windows .+/, 'the details shown are the ones sent');
  // Windows 11 reports 10.0 as its release: the build names it
  assert.equal(fb.windowsName('10.0.22631'), 'Windows 11 (build 22631)');
  assert.equal(fb.windowsName('10.0.22000'), 'Windows 11 (build 22000)');
  assert.equal(fb.windowsName('10.0.19045'), 'Windows 10 (build 19045)');
  assert.equal(fb.windowsName('6.3.9600'), 'Windows 6.3.9600');

  // ---- pictures: made smaller, never refused (the fake: PNG = 1 byte a pixel, JPEG = quality / 400 a pixel); each one is a
  // file in feedback-pics/ from the start, and the list gets its id and a small copy to show
  const picsDir = path.join(app.DATA, 'feedback-pics');
  const fileOf = (p) => path.join(picsDir, `${p.id}.${{ png: 'png', jpeg: 'jpg', gif: 'gif' }[p.type]}`);
  const small = await H['feedback:image'](L, png(400, 300));
  assert.deepEqual([small.type, small.w, small.h], ['png', 400, 300], 'a small screenshot stays a PNG, its size');
  assert.match(small.id, /^[a-f0-9]{16}$/);
  assert.ok(fs.existsSync(fileOf(small)), 'kept as a file');
  assert.equal(small.thumb.type, 'jpeg', 'a small copy to show');
  assert.ok(!('data' in small), 'the picture itself stays in main');
  const big = await H['feedback:image'](L, png(4000, 3000));
  assert.ok(Math.max(big.w, big.h) <= 1600, 'the longest side: 1600 px at most');
  assert.ok(fs.statSync(fileOf(big)).size <= 600e3, 'and 600 KB at most');
  assert.equal(big.type, 'jpeg');
  assert.ok(fs.readFileSync(fileOf(big)).subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])));
  const huge = await H['feedback:image'](L, png(20000, 20000));
  assert.ok(huge && fs.statSync(fileOf(huge)).size <= 600e3, 'even a huge one fits');
  assert.equal(await H['feedback:image'](L, Buffer.from('not a picture at all, just words')), null, 'not a picture');
  const gifIn = await H['feedback:image'](L, GIF);
  assert.deepEqual([gifIn.type, gifIn.w, gifIn.h, gifIn.thumb.type], ['gif', 1, 1, 'gif'], 'a small GIF: its own small copy is itself (it plays)');
  assert.ok(fs.readFileSync(fileOf(gifIn)).equals(GIF), 'kept as it is');
  const gif5 = await H['feedback:image'](L, Buffer.concat([GIF, Buffer.alloc(5e6)]), { type: 'jpeg', data: '/9j/preview' });
  assert.deepEqual([gif5.type, gif5.thumb.data], ['gif', '/9j/preview'], 'a 5 MB GIF: kept as it is, shown by the list’s first frame');
  assert.equal(await H['feedback:image'](L, Buffer.concat([GIF, Buffer.alloc(8.1e6)])), null, 'over 8 MB: the list sends its first frame instead');
  assert.equal(await H['feedback:image'](note, png(10, 10)), null);

  // ---- drafts, one per kind: on disk while typed, cleaned, the other kind's kept
  const draft = { kind: 'bug', title: 'Tray icon gone', text: 'After sleep the icon is gone.', expected: 'Still there', email: 'me@x.org', withDetails: true, images: [small, { type: 'webp', id: 'aaaaaaaaaaaaaaaa' }, { type: 'png', id: '0123456789abcdef' }] };
  await H['feedback:draft'](L, 'bug', draft);
  const file = path.join(app.DATA, 'feedback-draft.json');
  const onDisk = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(onDisk.bug.title, 'Tray icon gone');
  assert.equal(onDisk.feature, null);
  assert.deepEqual(onDisk.bug.images.map((p) => p.id), [small.id], 'only pictures main has (PNG / JPEG / GIF) are kept');
  await H['feedback:draft'](L, 'bug', { ...draft, images: [small, big] });
  await H['feedback:draft'](L, 'bug', { ...draft, images: [small] });
  assert.ok(!fs.existsSync(fileOf(big)), 'a picture removed from a draft: its file goes');
  await H['feedback:draft'](L, 'feature', { title: 'Idea half-written', text: '' });
  let drafts = (await H['feedback:info'](L)).drafts;
  assert.deepEqual([drafts.feature.title, drafts.bug.title], ['Idea half-written', 'Tray icon gone'], 'both kinds can be half-written');
  assert.equal(drafts.feature.kind, 'feature');
  await H['feedback:draft'](L, 'bug', { ...draft, title: 'x'.repeat(500) });
  assert.equal((await H['feedback:info'](L)).drafts.bug.title.length, 120, 'cut to the limits');
  await H['feedback:draft'](note, 'bug', { title: 'from a note' });
  assert.equal((await H['feedback:info'](L)).drafts.bug.title.length, 120, 'a note window can’t write it');
  await H['feedback:draft'](L, 'nonsense', { title: 'no' });
  await H['feedback:draft'](L, 'feature', null);
  drafts = (await H['feedback:info'](L)).drafts;
  assert.equal(drafts.feature, null, 'one kind cleared');
  assert.ok(drafts.bug, 'the other kept');
  await H['feedback:draft'](L, 'bug', { title: '', text: '' });
  assert.ok(!fs.existsSync(file), 'no drafts left: no file');
  assert.ok(!fs.existsSync(fileOf(small)), 'and no picture files');
  draft.images = [await H['feedback:image'](L, png(400, 300))]; // a fresh one for the Send below
  fs.writeFileSync(file, JSON.stringify({ kind: 'bug', title: 'Old shape', text: 'x' }));
  assert.equal((await H['feedback:info'](L)).drafts.bug.title, 'Old shape', 'a draft from before one per kind still opens');
  fs.unlinkSync(file);

  // ---- Send: needs words; what goes is what the form shows
  assert.deepEqual(await H['feedback:send'](L, { ...draft, title: ' ' }), { error: 'empty' });
  assert.deepEqual(await H['feedback:send'](L, { ...draft, text: ' ', images: [] }), { error: 'empty' }, 'a title alone isn’t enough');
  gh.calls.length = 0;
  await H['feedback:draft'](L, 'feature', { title: 'Keep me', text: 'half an idea' });
  let s = await H['feedback:send'](L, draft);
  assert.deepEqual(s, { ok: true, wait: fb.WAIT, missed: 0 });
  assert.deepEqual(Object.keys(lastPost).sort(), ['challenge', 'nonce', 'pics', 'report']);
  assert.deepEqual(lastPost.report, { kind: 'bug', title: 'Tray icon gone', text: 'After sleep the icon is gone.', expected: 'Still there', email: 'me@x.org', details: info.details, version: '1.0.0' });
  assert.deepEqual(lastPost.pics, [{ type: 'png' }], 'the report says which pictures follow');
  assert.equal(uploads.length, 1, 'then the picture, in its own upload');
  assert.ok(uploads[0].startsWith('iVBORw0KGgo'), 'as base64');
  assert.ok(!fs.existsSync(fileOf(draft.images[0])), 'sent: its file goes');
  assert.equal(gh.calls.filter((c) => c.method === 'POST').length, 1, 'one issue');
  const left = (await H['feedback:info'](L)).drafts;
  assert.equal(left.bug, null, 'sent: its draft is gone');
  assert.equal(left.feature.title, 'Keep me', 'the other kind’s draft stays');
  await H['feedback:draft'](L, 'feature', null);
  assert.ok(!fs.existsSync(file));
  // Send rests
  info = await H['feedback:info'](L);
  assert.ok(info.wait > 50 && info.wait <= fb.WAIT, 'Send rests for a minute');
  assert.equal((await H['feedback:send'](L, draft)).error, 'wait');

  // ---- 1.4.36: "Your reports": the sent report is kept with its ticket; the list never sees tickets
  const sentFile = path.join(app.DATA, 'feedback-sent.json');
  const kept = JSON.parse(fs.readFileSync(sentFile, 'utf8'));
  assert.equal(kept.length, 1);
  assert.deepEqual([kept[0].kind, kept[0].title, kept[0].status, typeof kept[0].ticket], ['bug', 'Tray icon gone', 'backlog', 'string']);
  const num = kept[0].n;
  // ...with its words and small copies of its pictures, to look back at
  const one = await H['feedback:report'](L, num);
  assert.deepEqual([one.title, one.text, one.expected, one.kept], ['Tray icon gone', 'After sleep the icon is gone.', 'Still there', true]);
  assert.equal(one.pics.length, 1);
  assert.equal(one.pics[0].type, 'jpeg', 'a small JPEG copy');
  assert.ok(!('ticket' in one), 'no ticket');
  assert.equal(await H['feedback:report'](note, num), null);
  assert.equal(await H['feedback:report'](L, 12345), null);
  let rep = await H['feedback:reports'](L);
  assert.deepEqual(Object.keys(rep[0]).sort(), ['kind', 'n', 'sentAt', 'status', 'title', 'update', 'version'], 'no ticket in what the list gets');
  assert.deepEqual(await H['feedback:reports'](note), [], 'a note window gets nothing');
  // the owner sets it to "In review" with milestone 9.9.9 in GitHub; the list asks
  gh.issues = { [num]: { state: 'open', labels: [{ name: 'bug' }], milestone: { title: '9.9.9' }, status: { id: W.IN_REVIEW, name: 'In review', category: 'started' } } };
  rep = await H['feedback:check'](L);
  assert.deepEqual([rep[0].status, rep[0].version, rep[0].update], ['inreview', '9.9.9', false], 'in review, coming in 9.9.9');
  assert.equal(statusAsks, 1);
  gh.issues[num] = { state: 'closed', state_reason: 'completed', labels: [{ name: 'bug' }], milestone: { title: '9.9.9' }, status: { id: 5, name: 'Done', category: 'completed' } };
  rep = await H['feedback:check'](L);
  assert.equal(statusAsks, 1, 'asked again only after 10 minutes');
  assert.equal(rep[0].status, 'inreview');
  fb.setRelay(`http://127.0.0.1:${server.address().port}`); // (a test's way to skip the 10 minutes)
  rep = await H['feedback:check'](L);
  assert.deepEqual([rep[0].status, rep[0].version, rep[0].update], ['done', '9.9.9', true], 'done in a newer version: "Update to get it"');
  assert.equal(JSON.parse(fs.readFileSync(sentFile, 'utf8'))[0].status, 'done', 'kept on disk');
  fb.setRelay('http://127.0.0.1:1');
  rep = await H['feedback:check'](L);
  assert.equal(rep[0].status, 'done', 'offline: the last known status stays');
  // reports kept with the old words (before 1.4.48), or an older relay's answers → GitHub's states
  const oldWords = { received: 'backlog', planned: 'todo', working: 'inprogress', ready: 'inreview', shipped: 'done', done: 'done', rejected: 'notplanned', notplanned: 'notplanned', duplicate: 'duplicate', gone: 'gone' };
  const keptNow = JSON.parse(fs.readFileSync(sentFile, 'utf8'));
  for (const [old, now] of Object.entries(oldWords)) {
    fs.writeFileSync(sentFile, JSON.stringify([{ ...keptNow[0], status: old }]));
    assert.equal((await H['feedback:reports'](L))[0].status, now, `kept as "${old}"`);
  }
  fs.writeFileSync(sentFile, JSON.stringify(keptNow));
  fb.setRelay(`http://127.0.0.1:${server.address().port}`);

  // ---- a failed Send keeps the draft; the app details only when ticked; a feature request has no "expected"
  fb.setRelay(`http://127.0.0.1:${server.address().port}`); // (also ends the rest, for the test)
  down = true;
  const feat = { kind: 'feature', title: 'Dark paper', text: 'A black paper colour.', expected: 'leftover', email: '', withDetails: false, images: [] };
  assert.equal((await H['feedback:send'](L, feat)).error, 'failed');
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).feature.title, 'Dark paper', 'the words are kept');
  fb.setRelay('http://127.0.0.1:1');
  assert.equal((await H['feedback:send'](L, feat)).error, 'offline', 'no connection');
  assert.ok(fs.existsSync(file));
  down = false;
  fb.setRelay(`http://127.0.0.1:${server.address().port}`);
  s = await H['feedback:send'](L, feat);
  assert.equal(s.ok, true);
  assert.equal(lastPost.report.details, '', 'no app details when not ticked');
  assert.equal(lastPost.report.expected, '', 'a feature request sends no "expected"');

  // ---- the relay's limit: Send rests until it says, the words stay
  fb.setRelay(`http://127.0.0.1:${server.address().port}`);
  s = await H['feedback:send'](L, { ...feat, title: 'third' });
  assert.equal(s.error, 'limit');
  assert.ok(s.wait >= fb.WAIT, 'rests as long as the relay says');
  assert.ok(fs.existsSync(file));
  relayEnv.OPEN = 'no';
  fb.setRelay(`http://127.0.0.1:${server.address().port}`);
  assert.equal((await H['feedback:send'](L, feat)).error, 'closed');

  // ---------------------------------------------------------------- dev mode: All reports (main/feedback-dev.js)
  // On only with a dev-secret.json holding a GitHub token; then main reads every issue straight from GitHub, and sets a status.
  const dev = require('../main/feedback-dev');
  // the status of an issue = the relay's statusOf, for every kind of issue
  const looks = [{ state: 'open' }, { state: 'closed', state_reason: 'completed', milestone: { title: '1.4.50' } }, { state: 'closed', state_reason: 'not_planned' },
    { state: 'closed', state_reason: 'duplicate' }, { state: 'open', status: { category: 'planned' } }, { state: 'open', status: { category: 'started', id: 8 }, milestone: { title: '1.5.0' } },
    { state: 'open', status: { category: 'started', id: 3 } }, { state: 'open', status: { category: 'odd' } }, { state: 'open', milestone: { title: 'later' } }];
  for (const i of looks) assert.deepEqual(dev.statusOf(i), W.statusOf(i), `the same status as the relay: ${JSON.stringify(i)}`);
  // the words as the relay wrote them: its parts, the details line, the pictures (only from its own repo)
  const read1 = dev.readBody(issue.body, 'me/feedback');
  assert.deepEqual(read1.parts.map((x) => x.head), ['What happened', 'What they expected']);
  assert.ok(read1.parts[0].text.includes('They move by') && !read1.parts.some((x) => x.text.includes('![')), 'the picture lines are not words');
  assert.equal(read1.links.length, 2);
  assert.match(read1.links[0], /^reports\/\d{4}-\d\d\/.+-1\.png$/);
  assert.ok(read1.foot.includes('Reply to:') && read1.foot.includes('CosmoNotes 1.4.34'), 'the details line');
  assert.equal(dev.readBody(issue.body, 'someone/else').links.length, 0, 'a picture from another repo is never fetched');
  assert.deepEqual(dev.readBody('just words', 'me/feedback').parts, [{ head: '', text: 'just words' }], 'an issue made by hand: its words');

  // GitHub, played on a local server
  const devAsks = [];
  let devDown = 0;
  const ghIssues = Array.from({ length: 130 }, (_, k) => ({ number: 130 - k, title: `Report ${130 - k}`, state: 'open', labels: [{ name: k % 2 ? 'bug' : 'enhancement' }],
    created_at: '2026-11-30T10:00:00Z', comments: 0, body: k === 0 ? issue.body.replace(/me\/feedback/g, 'me/fb') : 'Hand made' }));
  ghIssues[1].state = 'closed'; ghIssues[1].state_reason = 'completed';
  ghIssues.splice(2, 0, { number: 999, title: 'a pull request', state: 'open', pull_request: {}, labels: [] });
  ghIssues.forEach((i) => { i.id = 5000 + i.number; });
  // its issue statuses (GET planning-statuses), and an issue's PATCH: GitHub sets the status by name and opens / closes it
  const PLANNING = [{ id: 1, name: 'Backlog', category: 'backlog' }, { id: 2, name: 'Todo', category: 'planned' }, { id: 3, name: 'In progress', category: 'started' },
    { id: 8, name: 'In review', category: 'started' }, { id: 5, name: 'Done', category: 'completed' }, { id: 6, name: 'Not planned', category: 'not_planned' },
    { id: 7, name: 'Duplicate', category: 'duplicate' }];
  const patches = [];
  let noStatuses = false; let readOnly = false; let ignoreStatus = false;
  const devServer = http.createServer(async (req, res) => {
    let raw = ''; for await (const c of req) raw += c;
    devAsks.push({ url: req.url, auth: req.headers.authorization, accept: req.headers.accept, method: req.method });
    if (devDown) { res.writeHead(devDown); res.end('{}'); return; }
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/repos/me/fb/planning-statuses') {
      res.writeHead(noStatuses ? 404 : 200, { 'content-type': 'application/json' });
      res.end(noStatuses ? '{}' : JSON.stringify(PLANNING));
      return;
    }
    const one = u.pathname.match(/^\/repos\/me\/fb\/issues\/(\d+)$/);
    if (one && req.method === 'PATCH') {
      if (readOnly) { res.writeHead(403); res.end('{}'); return; }
      const body = JSON.parse(raw);
      patches.push({ n: Number(one[1]), body });
      const i = ghIssues.find((x) => x.number === Number(one[1]));
      const st = PLANNING.find((x) => x.name === body.status);
      if (!i || !st || (st.category === 'duplicate' && !ghIssues.some((x) => x.id === body.duplicate_issue_id))) { res.writeHead(422); res.end('{}'); return; }
      if (!ignoreStatus) {
        i.status = { id: st.id, name: st.name, category: st.category };
        i.state = ['completed', 'not_planned', 'duplicate'].includes(st.category) ? 'closed' : 'open';
        i.state_reason = i.state === 'closed' ? st.category : null;
      }
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(i));
      return;
    }
    if (u.pathname === '/repos/me/fb/issues') {
      const page = Number(u.searchParams.get('page'));
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(ghIssues.slice((page - 1) * 100, page * 100)));
      return;
    }
    if (u.pathname.startsWith('/repos/me/fb/contents/reports/')) { res.writeHead(200); res.end(u.pathname.endsWith('.png') ? png(5, 5) : Buffer.from([0xff, 0xd8, 0xff, 1])); return; }
    res.writeHead(404); res.end('{}');
  });
  await new Promise((ok) => devServer.listen(0, '127.0.0.1', ok));
  const secretFile = path.join(app.DATA, 'dev-test', dev.SECRET_FILE);
  dev.setSecretFiles([secretFile]);
  dev.setApi(`http://127.0.0.1:${devServer.address().port}`);
  assert.deepEqual(await H['feedback:dev-list'](L), { on: false }, 'no dev-secret.json: no dev mode');
  fs.mkdirSync(path.dirname(secretFile), { recursive: true });
  fs.writeFileSync(secretFile, JSON.stringify({ githubToken: 'short' }));
  assert.deepEqual(await H['feedback:dev-list'](L), { on: false }, 'no usable token: no dev mode');
  assert.equal(await H['feedback:dev-on'](L), false, 'Settings → Dev stays hidden');
  assert.equal(devAsks.length, 0, 'and nothing went online');
  const TOKEN = 'github_pat_' + 'x'.repeat(40);
  fs.writeFileSync(secretFile, JSON.stringify({ githubToken: TOKEN, repo: 'me/fb' }));
  assert.equal(await H['feedback:dev-on'](L), true, 'a usable token: Settings shows Dev');
  assert.equal(await H['feedback:dev-on'](note), false, 'a note window can’t ask');
  assert.equal(devAsks.length, 0, 'asking that goes nowhere online');
  assert.deepEqual(await H['feedback:dev-list'](note), { on: false }, 'a note window can’t ask');
  let dl = await H['feedback:dev-list'](L);
  assert.equal(dl.on, true);
  assert.equal(dl.issues.length, 130, 'every issue, page after page; pull requests left out');
  assert.deepEqual(devAsks.map((a) => new URL(a.url, 'http://x').searchParams.get('page')), ['1', '2']);
  assert.ok(devAsks.every((a) => a.auth === `Bearer ${TOKEN}`), 'the token goes only to GitHub');
  assert.ok(!JSON.stringify(dl).includes(TOKEN), 'and never to the window');
  assert.deepEqual([dl.issues[0].n, dl.issues[0].kind, dl.issues[0].status, dl.issues[0].open, dl.issues[0].url], [130, 'feature', 'backlog', true, 'https://github.com/me/fb/issues/130']);
  assert.deepEqual([dl.issues[1].kind, dl.issues[1].status, dl.issues[1].open], ['bug', 'done', false]);
  const before = devAsks.length;
  await H['feedback:dev-list'](L);
  assert.equal(devAsks.length, before, 'asked again soon after: what main already has');
  await H['feedback:dev-list'](L, true);
  assert.equal(devAsks.length, before + 2, 'Refresh asks GitHub');
  // one issue: its parts, its details, its pictures (fetched once)
  const devOne = await H['feedback:dev-issue'](L, 130);
  assert.deepEqual(devOne.parts.map((x) => x.head), ['What happened', 'What they expected']);
  assert.deepEqual(devOne.pics.map((x) => x.type), ['png', 'jpeg'], 'its pictures, from the repo');
  assert.ok(devAsks.slice(-2).every((a) => a.accept === 'application/vnd.github.raw' && a.url.includes('?ref=main')));
  const afterPics = devAsks.length;
  await H['feedback:dev-issue'](L, 130);
  assert.equal(devAsks.length, afterPics, 'pictures are fetched once');
  assert.deepEqual((await H['feedback:dev-issue'](L, 129)).parts, [{ head: '', text: 'Hand made' }]);
  assert.equal(await H['feedback:dev-issue'](L, 4242), null);
  assert.equal(await H['feedback:dev-issue'](note, 130), null);
  // setting a status (1.4.61): by GitHub's name for it, from planning-statuses (asked once); the answer is GitHub's issue
  assert.deepEqual(await H['feedback:dev-status'](note, 130, 'todo'), { error: 'failed' }, 'a note window can’t set one');
  let ds = await H['feedback:dev-status'](L, 130, 'todo');
  assert.deepEqual([ds.ok, ds.row.n, ds.row.status, ds.row.open], [true, 130, 'todo', true], 'Planned = GitHub’s Todo');
  assert.deepEqual(patches.pop(), { n: 130, body: { status: 'Todo' } }, 'only the status goes to GitHub, by its name');
  assert.equal(devAsks.filter((a) => a.url.endsWith('/planning-statuses')).length, 1);
  assert.equal((await H['feedback:dev-status'](L, 130, 'inreview')).row.status, 'inreview');
  assert.equal(patches.pop().body.status, 'In review', 'In review by its id: In progress shares its category');
  assert.equal((await H['feedback:dev-status'](L, 130, 'inprogress')).row.status, 'inprogress');
  assert.equal(patches.pop().body.status, 'In progress');
  assert.equal(devAsks.filter((a) => a.url.endsWith('/planning-statuses')).length, 1, 'the names are asked once');
  ds = await H['feedback:dev-status'](L, 130, 'done');
  assert.deepEqual([ds.row.status, ds.row.open], ['done', false], 'Done closes it (GitHub does)');
  assert.equal((await H['feedback:dev-list'](L)).issues.find((r) => r.n === 130).status, 'done', 'and the list shows it');
  assert.equal((await H['feedback:dev-status'](L, 130, 'backlog')).row.open, true, 'Received opens it again');
  // Already reported needs the report it repeats: its GitHub id goes along
  patches.length = 0;
  assert.deepEqual(await H['feedback:dev-status'](L, 128, 'duplicate'), { error: 'dupof' }, 'no report given');
  assert.deepEqual(await H['feedback:dev-status'](L, 128, 'duplicate', 128), { error: 'dupof' }, 'not itself');
  assert.deepEqual(await H['feedback:dev-status'](L, 128, 'duplicate', 4242), { error: 'dupof' }, 'not one that isn’t there');
  assert.equal(patches.length, 0, 'none of those went to GitHub');
  ds = await H['feedback:dev-status'](L, 128, 'duplicate', 127);
  assert.deepEqual([ds.row.status, ds.row.open], ['duplicate', false]);
  assert.deepEqual(patches.pop().body, { status: 'Duplicate', duplicate_issue_id: 5127 }, 'the original by its GitHub id');
  assert.deepEqual(await H['feedback:dev-status'](L, 128, 'gone'), { error: 'failed' }, 'Removed is not a status to set');
  // GitHub says no, or leaves it as it was
  ignoreStatus = true;
  ds = await H['feedback:dev-status'](L, 127, 'todo');
  assert.deepEqual([ds.error, ds.row.status], ['kept', 'backlog'], 'GitHub kept the old status: says so, shows GitHub’s');
  ignoreStatus = false;
  readOnly = true;
  assert.deepEqual(await H['feedback:dev-status'](L, 127, 'todo'), { error: 'write' }, 'a read-only token');
  readOnly = false;
  noStatuses = true;
  dev.setSecretFiles([secretFile]); // a new start: the names are asked again
  await H['feedback:dev-list'](L);
  assert.deepEqual(await H['feedback:dev-status'](L, 127, 'todo'), { error: 'nostatus' }, 'a repo with no issue statuses');
  noStatuses = false;
  // GitHub says no: why, and what was known stays
  devDown = 401;
  dl = await H['feedback:dev-list'](L, true);
  assert.deepEqual([dl.on, dl.error, dl.issues.length], [true, 'token', 130], 'a bad token says so; the list stays');
  devDown = 404;
  assert.equal((await H['feedback:dev-list'](L, true)).error, 'repo');
  devDown = 0;
  dev.setApi('http://127.0.0.1:1');
  assert.equal((await H['feedback:dev-list'](L, true)).error, 'offline');
  fs.rmSync(secretFile);
  assert.deepEqual(await H['feedback:dev-list'](L, true), { on: false }, 'the file gone: dev mode off');
  devServer.close();
  // the secret never ships and never reaches GitHub
  const pkgFiles = require('../package.json').build.files;
  assert.ok(!pkgFiles.some((f) => f.includes('dev-secret')), 'not packed');
  assert.ok(fs.readFileSync(path.join(app.ROOT, '.gitignore'), 'utf8').split(/\r?\n/).includes(dev.SECRET_FILE), 'in .gitignore');

  server.close();
  console.log('ok');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
