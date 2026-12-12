'use strict';
// Dev mode (the owner's PC only): Settings → Feedback also shows "All reports", every issue in the private feedback repo,
// read straight from GitHub. Rules (architecture.md → "Feedback", "Dev mode"):
// - Dev mode is on while a dev-secret.json with a GitHub token is found: in the data folder (the installed app and
//   npm start both use it), or in the app's own folder when it runs from source. That file is in .gitignore and not in
//   package.json's build.files, so it never ships and never reaches GitHub. Without it nothing here goes online.
//       { "githubToken": "github_pat_…", "repo": "vkashirski/CosmoNotesFeedback" }   (repo is optional)
// - The token stays in main: it is sent only to api.github.com, never to a window. Only the list window may ask.
// - Reads the list of issues, one issue's words, its pictures. Writes one thing only: an issue's status (setStatus), by
//   GitHub's name for it (GET planning-statuses, matched by category as GitHub asks; In review by IN_REVIEW). The token
//   needs Issues: write for that; without it the list still reads.
// - An issue's status = the relay's statusOf (feedback-worker/worker.mjs), the same states "Your reports" shows.
const fs = require('fs');
const path = require('path');
const { app, ipcMain, net } = require('electron');
const { S } = require('./state');
const { fromList } = require('./feedback');

const SECRET_FILE = 'dev-secret.json';
const REPO = 'vkashirski/CosmoNotesFeedback';
const FRESH = 2 * 60e3; // the list is asked again after this (Refresh: now)
const PAGES = 10; // 100 issues a page
const PIC_MAX = 12e6; // a picture's bytes (the relay takes GIFs up to 8 MB)
const PIC_TYPES = { png: 'png', jpg: 'jpeg', gif: 'gif' };

let api = 'https://api.github.com'; // a test points this at its own server
let files = null; // where dev-secret.json is looked for (null: the usual places; a test sets its own)
let cache = null; // { at, repo, issues: [raw GitHub issue] }
let asking = null;
let names = null; // { repo, byState: { backlog: 'Backlog', … } }: GitHub's status names, for this run
const pics = new Map(); // issue number -> [{ type, data }], for this run
const fetcher = () => (process.versions.electron && net && net.fetch ? net.fetch.bind(net) : globalThis.fetch);

// ---------------------------------------------------------------- the secret
function places() {
  if (files) return files;
  const out = [path.join(S.store.root, SECRET_FILE)];
  if (!app.isPackaged) out.push(path.join(__dirname, '..', SECRET_FILE));
  return out;
}
// → { token, repo } or null (no file, or no usable token in it). Read on every ask: adding the file needs no restart.
function secret() {
  for (const f of places()) {
    let o;
    try { o = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { continue; }
    const token = o && typeof o.githubToken === 'string' ? o.githubToken.trim() : '';
    if (!/^[\w-]{20,255}$/.test(token)) continue;
    const repo = typeof o.repo === 'string' && /^[\w.-]+\/[\w.-]+$/.test(o.repo) ? o.repo : REPO;
    return { token, repo };
  }
  return null;
}

// ---------------------------------------------------------------- an issue's status (= worker.mjs statusOf)
const IN_REVIEW = 8;
const CATEGORIES = ['backlog', 'planned', 'started', 'completed', 'not_planned', 'duplicate'];
const categoryOfState = (issue) => (issue.state !== 'closed' ? 'backlog'
  : issue.state_reason === 'not_planned' || issue.state_reason === 'duplicate' ? issue.state_reason : 'completed');
function statusOf(issue) {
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

// ---------------------------------------------------------------- GitHub
async function github(sec, p, accept = 'application/vnd.github+json', send = null) {
  const res = await fetcher()(`${api}${p}`, {
    method: send ? 'PATCH' : 'GET',
    headers: { authorization: `Bearer ${sec.token}`, accept, 'user-agent': 'cosmonotes-dev', 'x-github-api-version': '2022-11-28',
      ...(send ? { 'content-type': 'application/json' } : {}) },
    body: send ? JSON.stringify(send) : undefined,
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) { const err = new Error(`GitHub ${p}: ${res.status}`); err.status = res.status; throw err; }
  return res;
}
const why = (err) => (err && (err.status === 401 || err.status === 403) ? 'token'
  : err && err.status === 404 ? 'repo' : err && err.status ? 'failed' : 'offline');

// every issue (pull requests left out), newest first
async function fetchAll(sec) {
  const all = [];
  for (let page = 1; page <= PAGES; page++) {
    const res = await github(sec, `/repos/${sec.repo}/issues?state=all&sort=created&direction=desc&per_page=100&page=${page}`);
    const got = await res.json();
    if (!Array.isArray(got)) break;
    all.push(...got.filter((i) => i && !i.pull_request && Number.isInteger(i.number)));
    if (got.length < 100) break;
  }
  return all;
}

// what the list shows of an issue (no body, no token)
const kindOf = (i) => ((i.labels || []).some((l) => (l && l.name) === 'bug') ? 'bug' : 'feature');
const rowOf = (i) => ({
  n: i.number, title: String(i.title || ''), kind: kindOf(i), open: i.state !== 'closed', ...statusOf(i),
  createdAt: Date.parse(i.created_at) || 0, comments: Number(i.comments) || 0,
  url: `https://github.com/${cache.repo}/issues/${i.number}`,
});

// → { on: false } | { on: true, issues: [row] } | { on: true, error: 'token' | 'repo' | 'offline' | 'failed', issues }
async function list(force) {
  const sec = secret();
  if (!sec) { cache = null; return { on: false }; }
  if (cache && cache.repo === sec.repo && !force && Date.now() - cache.at < FRESH) return { on: true, issues: cache.issues.map(rowOf) };
  if (!asking) {
    asking = (async () => {
      try {
        const issues = await fetchAll(sec);
        if (!cache || cache.repo !== sec.repo) pics.clear();
        cache = { at: Date.now(), repo: sec.repo, issues };
        return { on: true, issues: issues.map(rowOf) };
      } catch (err) {
        console.error('Dev reports:', err && err.message);
        return { on: true, error: why(err), issues: cache && cache.repo === sec.repo ? cache.issues.map(rowOf) : [] };
      } finally {
        asking = null;
      }
    })();
  }
  return asking;
}

// The issue's words as the relay wrote them (worker.mjs issueBody): "### Head" parts, the picture lines, then "---" and
// the details. → { parts: [{ head, text }], foot, links: [picture paths in the repo] }
function readBody(body, repo) {
  const text = String(body || '').replace(/\r\n?/g, '\n');
  const cut = text.lastIndexOf('\n---\n');
  const main = cut >= 0 ? text.slice(0, cut) : text;
  const foot = cut >= 0 ? text.slice(cut + 5).replace(/ {2}$/gm, '').trim() : '';
  const links = [];
  const pic = /^!\[[^\]]*\]\(https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/blob\/main\/(reports\/[\w/-]+\.(png|jpg|gif))\?raw=true\)$/;
  const kept = [];
  for (const line of main.split('\n')) {
    const m = line.trim().match(pic);
    if (m && m[1] === repo) { if (links.length < 3) links.push(m[2]); } else kept.push(line);
  }
  const parts = [];
  let cur = null;
  for (const line of kept) {
    const h = line.match(/^###\s+(.+)$/);
    if (h) { cur = { head: h[1].trim(), text: '' }; parts.push(cur); continue; }
    if (!cur) { cur = { head: '', text: '' }; parts.push(cur); }
    cur.text += line + '\n';
  }
  for (const p of parts) p.text = p.text.trim();
  return { parts: parts.filter((p) => p.text), foot, links };
}

async function picturesOf(sec, n, links) {
  if (pics.has(n)) return pics.get(n);
  const out = [];
  for (const p of links) {
    try {
      const res = await github(sec, `/repos/${sec.repo}/contents/${p}?ref=main`, 'application/vnd.github.raw');
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length && buf.length <= PIC_MAX) out.push({ type: PIC_TYPES[p.split('.').pop()], data: buf.toString('base64') });
    } catch (err) { console.error('Dev reports picture:', err && err.message); }
  }
  pics.set(n, out);
  return out;
}

// one issue: its row, its words in parts, its details line, its pictures
async function issue(n) {
  const sec = secret();
  if (!sec || !cache || cache.repo !== sec.repo) return null;
  const raw = cache.issues.find((i) => i.number === Number(n));
  if (!raw) return null;
  const b = readBody(raw.body, sec.repo);
  return { ...rowOf(raw), parts: b.parts, foot: b.foot, pics: await picturesOf(sec, raw.number, b.links) };
}

// ---------------------------------------------------------------- setting a status
// The app's states → GitHub's status names in this repo (asked once per run). A category with two statuses ("started":
// In progress and In review) is told apart by IN_REVIEW. → { backlog: 'Backlog', … } or null (this repo has none).
const CATEGORY_OF = { backlog: 'backlog', todo: 'planned', inprogress: 'started', inreview: 'started', done: 'completed',
  notplanned: 'not_planned', duplicate: 'duplicate' };
async function statusNames(sec) {
  if (names && names.repo === sec.repo) return names.byState;
  let got;
  try { got = await (await github(sec, `/repos/${sec.repo}/planning-statuses`)).json(); } catch (err) {
    if (err.status === 404) return null;
    throw err;
  }
  const byState = {};
  for (const [state, cat] of Object.entries(CATEGORY_OF)) {
    const fits = (Array.isArray(got) ? got : []).filter((x) => x && x.category === cat && typeof x.name === 'string');
    const one = cat !== 'started' ? fits[0] : fits.find((x) => (Number(x.id) === IN_REVIEW) === (state === 'inreview'));
    if (one) byState[state] = one.name;
  }
  names = { repo: sec.repo, byState };
  return byState;
}

// Sets issue n to `state` (one of CATEGORY_OF; Duplicate also needs `of`, the number of the issue it repeats). GitHub
// opens or closes the issue to match. The answer is GitHub's issue, kept in the cache, so the list shows what GitHub
// now says. → { ok: true, row } | { error: 'write' (refused: the token can't change issues) | 'repo' | 'offline' |
// 'failed' | 'nostatus' (the repo has no issue statuses) | 'dupof' (no such issue to point to) | 'kept' (GitHub left it) }
async function setStatus(n, state, of) {
  const sec = secret();
  if (!sec || !cache || cache.repo !== sec.repo || !CATEGORY_OF[state]) return { error: 'failed' };
  const raw = cache.issues.find((i) => i.number === Number(n));
  if (!raw) return { error: 'failed' };
  const body = {};
  if (state === 'duplicate') {
    const orig = cache.issues.find((i) => i.number === Number(of));
    if (!orig || orig.number === raw.number) return { error: 'dupof' };
    body.duplicate_issue_id = orig.id;
  }
  try {
    const byState = await statusNames(sec);
    if (!byState || !byState[state]) return { error: 'nostatus' };
    body.status = byState[state];
    const res = await github(sec, `/repos/${sec.repo}/issues/${raw.number}`, 'application/vnd.github+json', body);
    const now = await res.json();
    if (!now || now.number !== raw.number) return { error: 'failed' };
    if (cache && cache.repo === sec.repo) cache.issues = cache.issues.map((i) => (i.number === now.number ? now : i));
    if (statusOf(now).status !== state) return { error: 'kept', row: rowOf(now) }; // GitHub left it as it was
    return { ok: true, row: rowOf(now) };
  } catch (err) {
    console.error('Dev reports status:', err && err.message);
    const e = why(err);
    return { error: e === 'token' ? 'write' : err && err.status === 422 && state === 'duplicate' ? 'dupof' : e };
  }
}

// ---------------------------------------------------------------- IPC (the list window only)
function registerFeedbackDevIpc() {
  ipcMain.handle('feedback:dev-on', (e) => fromList(e) && !!secret()); // Settings → Dev shows: reads the file, never goes online
  ipcMain.handle('feedback:dev-list', (e, force) => (fromList(e) ? list(!!force) : { on: false }));
  ipcMain.handle('feedback:dev-issue', (e, n) => (fromList(e) ? issue(n) : null));
  ipcMain.handle('feedback:dev-status', (e, n, state, of) => (fromList(e) ? setStatus(n, state, of) : { error: 'failed' }));
}

module.exports = {
  registerFeedbackDevIpc, statusOf, readBody, SECRET_FILE,
  // tests: GitHub at a local server, dev-secret.json at their own paths
  setApi: (u) => { api = String(u).replace(/\/+$/, ''); },
  setSecretFiles: (list) => { files = list; cache = null; names = null; pics.clear(); },
};
