// CosmoNotes Feedback relay: a Cloudflare Worker (free plan). The app (main/feedback.js) sends a feature request or
// a bug report here; the relay turns it into an issue in a private GitHub repo, pictures included. Setup: README.md here.
// It is not part of the app: package.json's `build.files` leaves this folder out.
//
//   GET  /challenge  → { challenge, bits }        a puzzle for one report (signed, good for 15 minutes)
//   POST /report     → { ok, number, ticket, uploads } | { error, retryAfter? }   the words, and which pictures will follow
//   PUT  /picture?path&ts&token   body: one picture's base64 → { ok }   (one per picture, with the report's upload tokens)
//   POST /status     { tickets: [{ n, t }] } → { reports: [{ n, status, version? }] }   (1.4.36: "Your reports"; status: STATES)
//
// Tracking: a ticket is the relay's signature of an issue number, so the app can ask about its own reports and nobody can
// ask about anyone else's (no ticket, no answer). The status is the issue's status in GitHub (statusOf below).
// Changing PUZZLE_SECRET makes every ticket stop working: set it once.
//
// Guards, cheapest first: the off switch (OPEN), the body size, the puzzle (the app hashes until it finds a nonce; the relay
// checks it with one hash), the fields' limits, one use per challenge, then a count per IP for the hour and a count for the
// whole day.
// Settings (Worker → Settings → Variables): GITHUB_TOKEN and PUZZLE_SECRET (secrets), REPO ("owner/name"), OPEN ("yes" /
// "no"), PER_IP_HOUR (10), PER_DAY (50), BITS (18); the KV namespace bound as LIMITS.
//
// Free plan: 10 ms of CPU per request. So each picture comes in its own request, as plain base64 text (no JSON to parse),
// and goes on to GitHub as it came: never decoded, only checked (its kind's first bytes, its size, no quote or backslash).

export const TRACK = { perAsk: 20 }; // tickets per /status call
export const LIMITS = { title: 120, text: 4000, expected: 2000, email: 200, details: 300, version: 40, images: 3, body: 100_000 };
// a picture's kind → its file, its first bytes in base64, its size in base64 (a GIF of 8 MB = 10.7 M; PNG / JPEG: the app
// keeps them under 600 KB)
export const PICS = {
  png: { ext: 'png', magic: 'iVBORw0KGgo', max: 1_000_000 },
  jpeg: { ext: 'jpg', magic: '/9j/', max: 1_000_000 },
  gif: { ext: 'gif', magic: 'R0lGOD', max: 10_700_000 },
};
const PIC_AGE = 30 * 60e3; // an upload token is good for 30 minutes
const PIC_PATH = /^reports\/\d{4}-\d\d\/[\w-]+-[1-3]\.(png|jpg|gif)$/;
const KINDS = { feature: 'enhancement', bug: 'bug' };
const AGE = 15 * 60e3;

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const sha256 = (s) => crypto.subtle.digest('SHA-256', enc.encode(s));
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });
const num = (v, d) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d);
const today = (now) => new Date(now).toISOString().slice(0, 10);
const untilMidnight = (now) => Math.ceil((Date.parse(today(now) + 'T00:00:00Z') + 864e5 - now) / 1000);
const thisHour = (now) => new Date(now).toISOString().slice(0, 13); // 2026-12-07T13 (UTC)
const untilNextHour = (now) => Math.ceil((3600e3 - (now % 3600e3)) / 1000);

// The words the puzzle is tied to: every text field, in this order. The app builds the same string (main/feedback.js).
export const wordsOf = (r) => JSON.stringify([r.kind, r.title, r.text, r.expected, r.email, r.details, r.version]);
export function zeroBits(buf) {
  let n = 0;
  for (const b of new Uint8Array(buf)) { if (b === 0) { n += 8; continue; } n += Math.clz32(b) - 24; break; }
  return n;
}

async function sign(secret, s) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(await crypto.subtle.sign('HMAC', key, enc.encode(s))).slice(0, 22);
}

// Plain text only: @names and #numbers would ping people or link other issues, so they get a zero-width space.
const tame = (s) => String(s).replace(/@/g, '@​').replace(/#(\d)/g, '#​$1');
const clean = (s, max) => (typeof s === 'string' && s.length <= max ? s.replace(/\r\n?/g, '\n').trim() : null);

function readReport(r) {
  if (!r || typeof r !== 'object' || !KINDS[r.kind]) return null;
  const out = { kind: r.kind };
  for (const k of ['title', 'text', 'expected', 'email', 'details', 'version']) {
    const v = clean(r[k] ?? '', LIMITS[k]);
    if (v === null) return null;
    out[k] = v;
  }
  return out.title ? out : null; // the words or a picture: checked with the pictures (report)
}
// the pictures that will follow the report: [{ type }] → [{ type, ext }]
function readPics(list) {
  if (list == null) return [];
  if (!Array.isArray(list) || list.length > LIMITS.images) return null;
  const out = [];
  for (const p of list) {
    const spec = p && PICS[p.type];
    if (!spec) return null;
    out.push({ type: p.type, ext: spec.ext });
  }
  return out;
}

const ticketFor = (env, n) => sign(env.PUZZLE_SECRET, `ticket:${n}`);

async function github(env, method, path, body) {
  const res = await fetch(`https://api.github.com/repos/${env.REPO}${path}`, {
    method,
    headers: { authorization: `Bearer ${env.GITHUB_TOKEN}`, accept: 'application/vnd.github+json', 'user-agent': 'cosmonotes-feedback', 'x-github-api-version': '2022-11-28', 'content-type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body), // a string: already JSON (a picture, put together cheaply)
  });
  if (!res.ok) { const err = new Error(`GitHub ${method} ${path}: ${res.status}`); err.status = res.status; throw err; }
  return res.json();
}

function issueBody(r, pics) {
  const part = (head, s) => (s ? `### ${head}\n\n${tame(s)}\n\n` : '');
  return [
    part(r.kind === 'bug' ? 'What happened' : 'The idea', r.text),
    part('What they expected', r.expected),
    pics.map((p, i) => `![Picture ${i + 1}](${p})`).join('\n') + (pics.length ? '\n\n' : ''),
    '---\n',
    r.details ? `${tame(r.details)}  \n` : '',
    r.email ? `Reply to: ${tame(r.email)}  \n` : 'No email given.  \n',
    `Sent from CosmoNotes ${tame(r.version || '?')}`,
  ].join('');
}

async function challenge(env, now) {
  const head = `${now}.${b64url(crypto.getRandomValues(new Uint8Array(9)))}`;
  return json({ challenge: `${head}.${await sign(env.PUZZLE_SECRET, head)}`, bits: num(env.BITS, 18) });
}

async function report(request, env, now) {
  if (Number(request.headers.get('content-length') || 0) > LIMITS.body) return json({ error: 'toobig' }, 413);
  const raw = await request.text();
  if (raw.length > LIMITS.body) return json({ error: 'toobig' }, 413);
  let msg;
  try { msg = JSON.parse(raw); } catch { return json({ error: 'bad' }, 400); }
  // the puzzle: a challenge this relay signed, not too old, and a nonce that gives enough zero bits with these words
  const c = String(msg.challenge || '');
  const [ts, rand, sig] = c.split('.');
  if (!ts || !rand || !sig || sig !== await sign(env.PUZZLE_SECRET, `${ts}.${rand}`)) return json({ error: 'puzzle' }, 400);
  if (!(now - Number(ts) >= -60e3 && now - Number(ts) <= AGE)) return json({ error: 'expired' }, 400);
  const r = readReport(msg.report);
  const pics = readPics(msg.pics);
  if (!r || !pics || (!r.text && !pics.length)) return json({ error: 'bad' }, 400); // a title, and words or a picture
  const proof = await sha256(`${c}:${String(msg.nonce)}:${hex(await sha256(wordsOf(msg.report)))}`);
  if (zeroBits(proof) < num(env.BITS, 18)) return json({ error: 'puzzle' }, 400);
  // one report per challenge; then the counts (KV is eventually consistent: the puzzle slows a burst down)
  const used = `used:${c}`;
  if (await env.LIMITS.get(used)) return json({ error: 'used' }, 409);
  await env.LIMITS.put(used, '1', { expirationTtl: 3600 });
  const day = today(now);
  const ip = hex(await sha256(`${env.PUZZLE_SECRET}:${request.headers.get('cf-connecting-ip') || '?'}`)).slice(0, 24);
  const ipKey = `ip:${thisHour(now)}:${ip}`, dayKey = `day:${day}`;
  const [ipN, dayN] = (await Promise.all([env.LIMITS.get(ipKey), env.LIMITS.get(dayKey)])).map((v) => Number(v) || 0);
  if (ipN >= num(env.PER_IP_HOUR, 10)) return json({ error: 'limit', retryAfter: untilNextHour(now) }, 429);
  if (dayN >= num(env.PER_DAY, 50)) return json({ error: 'busy', retryAfter: untilMidnight(now) }, 429);
  // GitHub: the issue, already showing where its pictures will be; the app sends them next (PUT /picture)
  const id = `${day}-${rand.slice(0, 6).replace(/[^A-Za-z0-9]/g, 'x')}`;
  const paths = pics.map((p, i) => `reports/${day.slice(0, 7)}/${id}-${i + 1}.${p.ext}`);
  try {
    const links = paths.map((path) => `https://github.com/${env.REPO}/blob/main/${path}?raw=true`);
    const issue = await github(env, 'POST', '/issues', { title: tame(r.title), body: issueBody(r, links), labels: [KINDS[r.kind]] });
    await Promise.all([
      env.LIMITS.put(ipKey, String(ipN + 1), { expirationTtl: 7200 }),
      env.LIMITS.put(dayKey, String(dayN + 1), { expirationTtl: 172800 }),
    ]);
    const uploads = await Promise.all(paths.map(async (path) => ({ path, ts: now, token: await sign(env.PUZZLE_SECRET, `pic:${path}:${now}`) })));
    return json({ ok: true, number: issue.number, ticket: await ticketFor(env, issue.number), uploads });
  } catch (err) {
    console.error(String(err));
    return json({ error: 'github' }, 502);
  }
}

// One picture of a report: the token from /report says where it goes. Each path takes one picture (GitHub refuses a
// second one there), so a token can't be used to fill the repo.
async function picture(request, url, env, now) {
  const path = url.searchParams.get('path') || '';
  const ts = Number(url.searchParams.get('ts'));
  const token = url.searchParams.get('token') || '';
  if (!PIC_PATH.test(path) || token !== await sign(env.PUZZLE_SECRET, `pic:${path}:${ts}`)) return json({ error: 'token' }, 403);
  if (!(now - ts >= -60e3 && now - ts <= PIC_AGE)) return json({ error: 'expired' }, 400);
  const spec = Object.values(PICS).find((x) => path.endsWith(`.${x.ext}`));
  if (Number(request.headers.get('content-length') || 0) > spec.max) return json({ error: 'toobig' }, 413);
  const data = await request.text();
  if (!data || data.length > spec.max || !data.startsWith(spec.magic) || data.includes('"') || data.includes('\\')) return json({ error: 'bad' }, 400);
  try {
    await github(env, 'PUT', `/contents/${path}`, `{"message":"Picture for a report","content":"${data}"}`);
    return json({ ok: true });
  } catch (err) {
    console.error(String(err));
    return json({ error: 'github' }, 502);
  }
}

// The issue's GitHub status, passed on as it is: the app has one state for each (in its own words). Matched by its
// category as GitHub asks (names can change), "In review" by its id. An issue without a status (or with a category this
// relay doesn't know yet) counts by its state. A milestone named like a version (1.4.40) goes along with In review and
// Done. Labels say only what a report is (bug / enhancement), never where it is. (gone / unknown: see status below.)
// The app's dev mode (main/feedback-dev.js) has a copy of statusOf: change both (feedback.test.js checks they agree).
export const STATES = ['backlog', 'todo', 'inprogress', 'inreview', 'done', 'notplanned', 'duplicate'];
export const IN_REVIEW = 8; // GitHub's id of "In review" (the other "started" status is In progress)
const CATEGORIES = ['backlog', 'planned', 'started', 'completed', 'not_planned', 'duplicate'];
const categoryOfState = (issue) => (issue.state !== 'closed' ? 'backlog'
  : issue.state_reason === 'not_planned' || issue.state_reason === 'duplicate' ? issue.state_reason : 'completed');
export function statusOf(issue) {
  const m = issue.milestone && String(issue.milestone.title || '').trim();
  const v = m && /^\d+\.\d+\.\d+$/.test(m) ? { version: m } : {};
  const s = issue.status && typeof issue.status === 'object' ? issue.status : null;
  const category = s && CATEGORIES.includes(s.category) ? s.category : categoryOfState(issue);
  if (category === 'planned') return { status: 'todo' };
  if (category === 'started') return Number(s && s.id) === IN_REVIEW ? { status: 'inreview', ...v } : { status: 'inprogress' };
  if (category === 'completed') return { status: 'done', ...v };
  if (category === 'not_planned') return { status: 'notplanned' };
  if (category === 'duplicate') return { status: 'duplicate' };
  return { status: 'backlog' };
}

async function status(request, env) {
  const raw = await request.text();
  if (raw.length > 20000) return json({ error: 'toobig' }, 413);
  let msg;
  try { msg = JSON.parse(raw); } catch { return json({ error: 'bad' }, 400); }
  const list = Array.isArray(msg && msg.tickets) ? msg.tickets.slice(0, TRACK.perAsk) : null;
  if (!list) return json({ error: 'bad' }, 400);
  const reports = await Promise.all(list.map(async (x) => {
    const n = Number(x && x.n);
    if (!Number.isInteger(n) || n <= 0 || typeof x.t !== 'string' || x.t !== await ticketFor(env, n)) return { n: x && x.n, status: 'unknown' };
    try {
      const issue = await github(env, 'GET', `/issues/${n}`);
      return { n, ...statusOf(issue) };
    } catch (err) {
      return { n, status: err.status === 404 || err.status === 410 ? 'gone' : 'unknown' };
    }
  }));
  return json({ reports });
}

export default {
  async fetch(request, env) {
    const now = Date.now();
    const { pathname } = new URL(request.url);
    // a closed relay still answers about reports already sent
    if (request.method === 'POST' && pathname === '/status') return status(request, env);
    if (String(env.OPEN || 'yes').toLowerCase() !== 'yes') return json({ error: 'closed' }, 503);
    if (request.method === 'GET' && pathname === '/challenge') return challenge(env, now);
    if (request.method === 'POST' && pathname === '/report') return report(request, env, now);
    if (request.method === 'PUT' && pathname === '/picture') return picture(request, new URL(request.url), env, now);
    return json({ error: 'notfound' }, 404);
  },
};
