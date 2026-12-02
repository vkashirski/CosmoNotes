'use strict';
// Dev mode (the owner's PC only): Settings → Feedback also shows "All reports", every issue in the private feedback repo,
// read straight from GitHub. Rules (architecture.md → "Feedback", "Dev mode"):
// - Dev mode is on while a dev-secret.json with a GitHub token is found: in the data folder (the installed app and
//   npm start both use it), or in the app's own folder when it runs from source. That file is in .gitignore and not in
//   package.json's build.files, so it never ships and never reaches GitHub. Without it nothing here goes online.
//       { "githubToken": "github_pat_…", "repo": "vkashirski/CosmoNotesFeedback" }   (repo is optional)
// - The token stays in main: it is sent only to api.github.com, never to a window. Only the list window may ask.
// - Read only: the list of issues, one issue's words, its pictures. Statuses are still set in GitHub.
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
async function github(sec, p, accept = 'application/vnd.github+json') {
  const res = await fetcher()(`${api}${p}`, {
    headers: { authorization: `Bearer ${sec.token}`, accept, 'user-agent': 'cosmonotes-dev', 'x-github-api-version': '2022-11-28' },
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

// ---------------------------------------------------------------- IPC (the list window only)
function registerFeedbackDevIpc() {
  ipcMain.handle('feedback:dev-list', (e, force) => (fromList(e) ? list(!!force) : { on: false }));
  ipcMain.handle('feedback:dev-issue', (e, n) => (fromList(e) ? issue(n) : null));
}

module.exports = {
  registerFeedbackDevIpc, statusOf, readBody, SECRET_FILE,
  // tests: GitHub at a local server, dev-secret.json at their own paths
  setApi: (u) => { api = String(u).replace(/\/+$/, ''); },
  setSecretFiles: (list) => { files = list; cache = null; pics.clear(); },
};
