'use strict';
// CosmoNotes note window, part 4 of 16: links, picture descriptions, tables, photos (paste / drop), clicks inside the note
// (src/note.js until 1.1.44; the parts load in order from note.html. How they share names: ai-context/splitting-code.md)
(() => {
  const K = window.COSMO_NOTE_KIT;
  const { V, api, $, editor, esc, changed, closestIn, saveSel, caretAtEnd, restoreSel, insertHTML, insertNodes,
    closePop, openPop, FACE, domStep, COLOR, selLines } = K;
  // defined in a later part:
  const togglePlay = K.later('togglePlay'), openDraw = K.later('openDraw'), selectImage = K.later('selectImage'),
    toast = K.later('toast');
  // ================================================================ links
  let editingLink = null;
  let linkPic = null; // 1.4.11: a picture the link goes on (its <a> holds only it)
  function normUrl(u) {
    u = u.trim();
    if (!u) return '';
    if (/^(https?|mailto):/i.test(u)) return u;
    if (/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(u)) return 'mailto:' + u;
    return 'https://' + u.replace(/^\/+/, '');
  }
  // 1.4.11: a link on a picture: <a href><img></a> (the usual HTML, so it stays a link when copied out). picLink(img) = that
  // <a>, or null. A link that holds a picture keeps what is in it: the form has no "Text to show" then.
  const picLink = (img) => { const a = img && img.parentElement; return a && a.matches('a[href]') && a.childNodes.length === 1 ? a : null; };
  function openLinkForm(existing = null, pic = null) {
    editingLink = existing || picLink(pic);
    linkPic = pic;
    saveSel();
    const sel = getSelection().toString();
    const holdsPic = !!(pic || (existing && existing.querySelector('img')));
    $('#linkTitle').textContent = pic ? (editingLink ? 'Picture link' : 'Link this picture') : existing ? 'Edit link' : 'Add a link';
    $('#linkTextRow').hidden = holdsPic;
    $('#linkText').value = holdsPic ? '' : existing ? existing.textContent : sel;
    $('#linkUrl').value = editingLink ? editingLink.getAttribute('href') : '';
    openPop('#linkPop');
    setTimeout(() => (holdsPic || $('#linkText').value ? $('#linkUrl') : $('#linkText')).focus(), 20);
  }
  // right-click a linked picture → Remove link: the picture stays where it was
  function unlinkPic(img) {
    const a = picLink(img);
    if (!a) return;
    domStep(() => a.replaceWith(img));
    changed();
  }
  $('#linkCancel').addEventListener('click', () => { closePop('#linkPop'); linkPic = null; restoreSel(); });
  $('#linkPop').addEventListener('submit', (e) => {
    e.preventDefault();
    const url = normUrl($('#linkUrl').value);
    if (!url) { $('#linkUrl').focus(); return; }
    const text = $('#linkText').value.trim() || $('#linkUrl').value.trim();
    closePop('#linkPop');
    const pic = linkPic;
    linkPic = null;
    if (editingLink && editor.contains(editingLink)) {
      const a = editingLink;
      const keep = !!a.querySelector('img'); // its picture stays (1.4.11)
      domStep(() => { a.setAttribute('href', url); if (!keep) a.textContent = text; }); // one Undo step (1.3.32)
      changed();
    } else if (pic) {
      if (editor.contains(pic)) {
        domStep(() => { const a = document.createElement('a'); a.setAttribute('href', url); pic.replaceWith(a); a.append(pic); });
        changed();
      }
    } else {
      restoreSel();
      document.execCommand('insertHTML', false, `<a href="${esc(url)}">${esc(text)}</a>&nbsp;`);
      changed();
    }
    editingLink = null;
  });

  // 1.1.23: a picture's description (its alt text): never shown in the note, but Ctrl+F and the notes list's search find
  // the picture by it, and it shows as a tooltip when you point at the picture
  let descImg = null;
  function openDesc(img) {
    descImg = img;
    $('#descTitle').textContent = img.getAttribute('alt') ? 'Picture description' : 'Describe this picture';
    $('#descText').value = img.getAttribute('alt') || '';
    openPop('#descPop');
    setTimeout(() => { $('#descText').focus(); $('#descText').select(); }, 20);
  }
  $('#descCancel').addEventListener('click', () => { closePop('#descPop'); descImg = null; });
  $('#descText').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#descPop').requestSubmit(); } });
  $('#descPop').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = $('#descText').value.replace(/\s+/g, ' ').trim().slice(0, 500);
    closePop('#descPop');
    if (descImg && editor.contains(descImg)) {
      const had = !!descImg.getAttribute('alt');
      const img = descImg;
      domStep(() => { if (v) { img.setAttribute('alt', v); img.setAttribute('title', v); } else { img.removeAttribute('alt'); img.removeAttribute('title'); } });
      changed();
      if (v || had) toast(v ? 'Description saved' : 'Description removed');
    }
    descImg = null;
  });

  function autoLink() {
    const s = getSelection();
    if (!s.rangeCount || !s.isCollapsed) return;
    const node = s.anchorNode;
    if (!node || node.nodeType !== 3 || closestIn(node, 'a')) return;
    const off = s.anchorOffset;
    const m = node.data.slice(0, off).match(/(^|[\s( ])((?:https?:\/\/|www\.)[^\s<>" ]+)$/i);
    if (!m) return;
    const raw = m[2];
    const url = raw.replace(/[.,;:!?)\]'"]+$/, '');
    if (url.length < 6) return;
    const start = off - raw.length;
    const r = document.createRange();
    r.setStart(node, start);
    r.setEnd(node, start + url.length);
    const a = document.createElement('a');
    a.href = url.toLowerCase().startsWith('www.') ? 'https://' + url : url;
    // one Undo step (1.3.32): Undo gives back the same text, so the editor's Undo of the typing still works (it broke the text)
    const done = domStep(() => {
      try { r.surroundContents(a); } catch { return false; }
      const after = document.createRange();
      const trailing = raw.length - url.length;
      if (trailing && a.nextSibling && a.nextSibling.nodeType === 3) after.setStart(a.nextSibling, trailing);
      else after.setStartAfter(a);
      after.collapse(true);
      s.removeAllRanges();
      s.addRange(after);
      return true;
    });
    if (done) changed();
  }

  // ================================================================ tables
  function insertTable(cols, rows) {
    let h = '<table data-new="1"><tbody>';
    for (let r = 0; r < rows; r++) h += '<tr>' + '<td><br></td>'.repeat(cols) + '</tr>';
    h += '</tbody></table><div><br></div>';
    insertHTML(h);
    const t = editor.querySelector('table[data-new]');
    if (t) {
      t.removeAttribute('data-new');
      const first = t.querySelector('td');
      if (first) placeIn(first);
    }
  }
  function placeIn(cell) {
    const r = document.createRange();
    r.selectNodeContents(cell);
    r.collapse(false);
    const s = getSelection();
    s.removeAllRanges();
    s.addRange(r);
  }
  function tableOp(cell, op) { // one Undo step (1.3.32)
    domStep(() => tableChange(cell, op));
    changed();
  }
  function tableChange(cell, op) {
    const tr = cell.parentElement;
    const table = cell.closest('table');
    const idx = [...tr.children].indexOf(cell);
    const rows = [...table.rows];
    switch (op) {
      case 'rowAbove': case 'rowBelow': {
        const nr = tr.cloneNode(true);
        [...nr.children].forEach((c) => { c.innerHTML = '<br>'; });
        if (op === 'rowAbove') tr.before(nr); else tr.after(nr);
        placeIn(nr.children[Math.min(idx, nr.children.length - 1)]);
        break;
      }
      case 'colLeft': case 'colRight':
        rows.forEach((row) => {
          const ref = row.children[Math.min(idx, row.children.length - 1)];
          if (!ref) return;
          const c = document.createElement(ref.tagName);
          c.innerHTML = '<br>';
          if (op === 'colLeft') ref.before(c); else ref.after(c);
        });
        break;
      case 'delRow':
        tr.remove();
        if (!table.rows.length) table.remove();
        break;
      case 'delCol':
        rows.forEach((row) => row.children[idx] && row.children[idx].remove());
        if (!table.rows[0] || !table.rows[0].children.length) table.remove();
        break;
      case 'delTable': table.remove(); break;
      default: break;
    }
  }
  function moveCell(cell, dir) {
    const table = cell.closest('table');
    let cells = [...table.querySelectorAll('td,th')];
    const i = cells.indexOf(cell) + dir;
    if (i < 0) return;
    if (i >= cells.length) {
      tableOp(cell, 'rowBelow');
      cells = [...table.querySelectorAll('td,th')];
    }
    placeIn(cells[i]);
  }

  // ================================================================ photos (paste / drop)
  const IMG_EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'image/bmp': 'bmp' };
  async function insertImageFiles(files) {
    const urls = [];
    for (const f of files) {
      const ext = IMG_EXT[f.type];
      if (!ext) continue;
      try { urls.push(await api.saveAttachment(new Uint8Array(await f.arrayBuffer()), ext)); } catch { toast('Could not add that picture'); }
    }
    if (urls.length) insertNodes(urls.map((u) => `<img class="att-img" src="${esc(u)}">`).join(''));
  }

  const ALLOWED = {
    B: [], STRONG: [], I: [], EM: [], U: [], S: [], STRIKE: [], DEL: [], MARK: [], SUB: [], SUP: [], CODE: [], PRE: [],
    A: ['href'], UL: [], OL: [], LI: [], BR: [], P: [], DIV: [], SPAN: [], IMG: ['src', 'alt', 'title'], HR: [], BLOCKQUOTE: [],
    TABLE: [], TBODY: [], THEAD: [], TR: [], TD: ['colspan', 'rowspan'], TH: ['colspan', 'rowspan'], H1: [], H2: [], H3: [], H4: [],
  };
  const DROP = new Set(['SCRIPT', 'STYLE', 'META', 'LINK', 'TITLE', 'IFRAME', 'OBJECT', 'EMBED', 'SVG', 'TEMPLATE', 'NOSCRIPT', 'BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'FORM', 'VIDEO', 'AUDIO', 'CANVAS', 'HEAD']);
  // rich = text copied from a note (1.3.2, see "copy / cut" below): its formatting may come too, but only the kinds the
  // note itself makes: <font> face (the app's fonts) / colour / size, a highlight or colour style, checklist boxes.
  // COLOR (panels part): the colours a note can have.
  const RICH = { FONT: ['face', 'color', 'size'], SPAN: ['style'], UL: ['class'], LI: ['class'] };
  function richAttrs(ch, tag) {
    const face = ch.getAttribute('face');
    if (face !== null && !Object.values(FACE).includes(face)) ch.removeAttribute('face');
    if (ch.hasAttribute('color') && !COLOR.test(ch.getAttribute('color').trim())) ch.removeAttribute('color');
    if (ch.hasAttribute('size') && !/^[1-7]$/.test(ch.getAttribute('size').trim())) ch.removeAttribute('size');
    if (tag === 'SPAN' && ch.hasAttribute('style')) {
      const s = ch.style; const keep = [];
      for (const p of ['color', 'background-color']) { const v = s.getPropertyValue(p).trim(); if (v && COLOR.test(v)) keep.push(`${p}: ${v}`); }
      if (keep.length) ch.setAttribute('style', keep.join('; ')); else ch.removeAttribute('style');
    }
    if (tag === 'UL' || tag === 'LI') {
      const ok = tag === 'UL' ? 'checklist' : 'done';
      if (ch.classList.contains(ok)) ch.className = ok; else ch.removeAttribute('class');
    }
  }
  function cleanTree(el, rich) {
    for (const ch of [...el.childNodes]) {
      if (ch.nodeType === 3) continue;
      if (ch.nodeType !== 1) { ch.remove(); continue; }
      const tag = ch.tagName;
      if (DROP.has(tag)) { ch.remove(); continue; }
      const allow = rich && RICH[tag] ? [...(ALLOWED[tag] || []), ...RICH[tag]] : ALLOWED[tag];
      if (!allow) { cleanTree(ch, rich); ch.replaceWith(...ch.childNodes); continue; }
      for (const a of [...ch.attributes]) if (!allow.includes(a.name)) ch.removeAttribute(a.name);
      if (rich && RICH[tag]) richAttrs(ch, tag);
      if (tag === 'A' && !/^(https?:|mailto:)/i.test(ch.getAttribute('href') || '')) ch.removeAttribute('href');
      if (tag === 'IMG') {
        if (!/^(https?:|data:image\/|stickyfile:)/i.test(ch.getAttribute('src') || '')) { ch.remove(); continue; }
        ch.className = 'att-img';
      }
      cleanTree(ch, rich);
      if (tag === 'FONT' && !ch.attributes.length) ch.replaceWith(...ch.childNodes);
    }
  }
  function sanitize(html, rich) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    cleanTree(doc.body, rich);
    dropEmptyLines(doc.body, 'li');
    joinLists(doc.body);
    return doc.body.innerHTML;
  }
  // 1.3.15: a list line with nothing in it at all (no letters, line break, photo…) is zero lines high, so in a checklist
  // its box sat on top of the next line's box. Copying a whole line (triple-click) took the start of the next line along
  // as one. Copied and pasted HTML loses them; the note drops the checklist ones when it opens and after a paste (they
  // hold nothing). The line with the caret in it stays.
  function dropEmptyLines(root, sel) {
    const s = root === editor ? getSelection() : null;
    for (const li of [...root.querySelectorAll(sel)].reverse()) {
      if (/[^\n\r\t\u200b]/.test(li.textContent) || li.querySelector('br,img,hr,table,li,.voice,[contenteditable="false"]')) continue;
      if (s && s.rangeCount && li.contains(s.anchorNode)) continue;
      const list = li.parentElement;
      li.remove();
      if (list && /^(UL|OL)$/.test(list.nodeName) && !list.children.length && !/[^\s\u200b]/.test(list.textContent)) list.remove();
    }
  }

  // 1.3.25: two lists of the same kind that touch (the line between them deleted, or pasted next to each other) look
  // like one list, so they are one group: ticked lines to the bottom and dragging use listGroup (checklists part). The
  // note keeps them as the editor made them while it is open (the editor's own Undo / Redo remembers them that way);
  // what is saved has them joined (collect, base part), and so has a pasted piece and a note as it opens.
  const LIST_KIND = (x) => (x && x.nodeType === 1 && /^(UL|OL)$/.test(x.nodeName) ? x.nodeName + (x.classList.contains('checklist') ? '.c' : '') : null);
  // between two lists, nothing that shows: spaces, or a block with nothing in it at all (1.3.26: an empty <div> the
  // editor left behind is zero lines high, a 1 px line no one can see or click, and kept the lists apart)
  const NOTHING = /^(DIV|P|SPAN|FONT|B|I|U|S|STRIKE|EM|STRONG)$/;
  const blank = (x) => !!x && (x.nodeType === 3 ? !/[^\s\u200b]/.test(x.data)
    : x.nodeType === 1 && NOTHING.test(x.nodeName) && !/[^\s\u200b]/.test(x.textContent) && !x.querySelector('br,img,hr,table,li,video,audio,.voice,[contenteditable="false"]'));
  function touching(a, dir) { // the list right after (dir 'nextSibling') or before a, with only spaces between
    let b = a[dir];
    while (blank(b)) b = b[dir];
    return b && LIST_KIND(b) === LIST_KIND(a) ? b : null;
  }
  function listGroup(list) {
    let first = list;
    for (let p = touching(first, 'previousSibling'); p; p = touching(first, 'previousSibling')) first = p;
    const out = [first];
    for (let n = touching(first, 'nextSibling'); n; n = touching(n, 'nextSibling')) out.push(n);
    return out;
  }
  // join in place: the second list's lines go into the first (not for the note while it is open: see above)
  function joinLists(root) {
    for (const a of [...root.querySelectorAll('ul, ol')].reverse()) { // from the last: a list joined into is already whole
      const b = touching(a, 'nextSibling');
      if (!b) continue;
      while (blank(a.nextSibling)) a.nextSibling.remove();
      a.append(...b.childNodes);
      b.remove();
    }
  }


  // ================================================================ copy / cut (1.3.2)
  // The note writes the clipboard itself: the words keep their font, size, colour, highlight, bold… and a checklist line
  // stays a checklist line (ticked or not), even when only part of one line is selected. The note's own font goes with
  // the words when it isn't the pasting note's font. CLIP holds it for CosmoNotes; text/html is the same for other apps.
  const CLIP = 'application/x-cosmonotes';
  const INLINE = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'S', 'STRIKE', 'DEL', 'MARK', 'SUB', 'SUP', 'CODE', 'FONT', 'SPAN', 'A']);
  // a line nested in a checklist has a box (note-text.css: any ul.checklist around it), so its copied list is a checklist
  // too (it came out as bullets)
  const boxed = (copy, list) => { if (copy.nodeName === 'UL' && list.closest('ul.checklist')) copy.classList.add('checklist'); return copy; };
  function copiedHtml(r) {
    let box = document.createElement('div');
    box.append(r.cloneContents());
    const c = r.commonAncestorContainer;
    // the selection's own formatting and its list line sit above it (cloneContents only copies what is inside)
    for (let a = c.nodeType === 1 ? c : c.parentElement; a && a !== editor && editor.contains(a); a = a.parentElement) {
      const tag = a.tagName;
      if (tag === 'TD' || tag === 'TH') break;
      if (!INLINE.has(tag) && tag !== 'LI' && tag !== 'UL' && tag !== 'OL') continue;
      const w = a.cloneNode(false);
      w.append(...box.childNodes);
      box = document.createElement('div');
      box.append(w);
      if (tag === 'UL' || tag === 'OL') { boxed(w, a); break; } // the nearest list only
      if (tag === 'LI' && a.parentElement) { const l = boxed(a.parentElement.cloneNode(false), a.parentElement); l.append(...box.childNodes); box.append(l); break; }
    }
    return box.innerHTML;
  }
  // every piece of text without a font of its own gets the note's font
  function withFace(html, face) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const tw = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
    const bare = [];
    for (let n = tw.nextNode(); n; n = tw.nextNode()) if (n.data.trim() && !(n.parentElement && n.parentElement.closest('font[face]'))) bare.push(n);
    for (const n of bare) { const f = doc.createElement('font'); f.setAttribute('face', face); n.replaceWith(f); f.append(n); }
    return doc.body.innerHTML;
  }
  function onCopy(e, cut) {
    const s = getSelection();
    if (!e.clipboardData || !s.rangeCount || s.isCollapsed) return;
    const r = s.getRangeAt(0);
    if (!editor.contains(r.commonAncestorContainer)) return;
    const html = sanitize(copiedHtml(r), true);
    e.preventDefault();
    e.clipboardData.setData('text/plain', s.toString());
    e.clipboardData.setData('text/html', withFace(html, FACE[V.note.font] || 'Caveat'));
    e.clipboardData.setData(CLIP, JSON.stringify({ html, font: V.note.font }));
    if (!cut) return;
    const whole = wholeLines(r);
    if (whole) cutLines(whole); else document.execCommand('delete');
    changed();
  }
  // 1.4.54: Cut takes whole list lines away, boxes and all, as the copy has them (lines, 1.3.2). The editor's own delete
  // left their empty boxes behind, and a triple-clicked line (picked up to the start of the next one) took the next
  // line's tick off. Only part of a line, or words outside a list too: the editor's own delete, as before.
  const shows = (f) => /[^\s\u200b]/.test(f.textContent) || !!f.querySelector('img,hr,table,video,audio,.voice,[contenteditable="false"]');
  function wholeLines(r) {
    const { lines, loose } = selLines();
    if (!lines.length || loose) return null;
    const outer = lines.filter((li) => !lines.some((o) => o !== li && o.contains(li)));
    for (const li of outer) {
      const pre = document.createRange(); pre.selectNodeContents(li);
      const post = pre.cloneRange();
      if (li.contains(r.startContainer)) pre.setEnd(r.startContainer, r.startOffset); else pre.collapse(true);
      if (li.contains(r.endContainer)) post.setStart(r.endContainer, r.endOffset); else if (r.comparePoint(li, li.childNodes.length) === 0) post.collapse(false); else return null;
      // the words before or after the selection in the line, or a line nested in it that isn't picked: not whole
      if (shows(pre.cloneContents()) || shows(post.cloneContents())) return null;
    }
    return outer;
  }
  function cutLines(lines) {
    const next = lines[lines.length - 1].nextElementSibling;
    const list = lines[lines.length - 1].parentElement;
    domStep(() => {
      for (const li of lines) {
        const l = li.parentElement;
        li.remove();
        if (l && /^(UL|OL)$/.test(l.nodeName) && !l.querySelector(':scope > li') && !/[^\s\u200b]/.test(l.textContent)) l.remove();
      }
      // the caret: the start of the line that came after, else the end of the one before
      const at = next && next.isConnected ? next : list && list.isConnected ? list.lastElementChild : null;
      const c = document.createRange();
      if (at) { c.selectNodeContents(at); c.collapse(!!next && at === next); } else { c.setStart(editor, editor.childNodes.length); c.collapse(true); }
      getSelection().removeAllRanges(); getSelection().addRange(c);
    });
  }
  editor.addEventListener('copy', (e) => onCopy(e, false));
  editor.addEventListener('cut', (e) => onCopy(e, true));
  function richPaste(raw) {
    let c;
    try { c = JSON.parse(raw); } catch { return null; }
    if (!c || typeof c.html !== 'string') return null;
    const html = sanitize(c.html, true);
    return c.font && c.font !== V.note.font && FACE[c.font] ? sanitize(withFace(html, FACE[c.font]), true) : html;
  }

  // 1.4.4: another app's HTML pasted into a list line (a checklist too): each of its lines becomes a line of that list, at
  // that level. Pasted as it came, a list with a paragraph or a wrapper around it (a chat, a web page) went inside the line
  // as a list of its own: boxes inside a box. Its own nesting and numbering go (the lines join the list you paste into);
  // one line pastes into the line itself. A copy from a note (CLIP) keeps its lines as they were (ticks, nested lines).
  // 1.4.54: the note puts the lines in itself (pasteLines). The editor's own insert of a list into a list line put them
  // above the line when the caret was on a line break inside it (Shift+Enter), and inside it, as a second box, when the
  // line held a block.
  const LINE_BLOCK = /^(P|DIV|LI|UL|OL|H[1-4]|BLOCKQUOTE|PRE)$/;
  const isListEl = (x) => x && x.nodeType === 1 && /^(UL|OL)$/.test(x.nodeName);
  function inListLine() {
    const s = getSelection();
    const n = s.rangeCount ? s.getRangeAt(0).startContainer : null;
    const el = n && (n.nodeType === 1 ? n : n.parentElement);
    const li = el && el.closest('li');
    return !!li && editor.contains(li) && !el.closest('td,th');
  }
  // the pasted HTML as list lines (new <li>s). keep (a note's copy): a list's lines stay whole, with their ticks and the
  // lines nested in them; else (another app) every line is a line of its own. → { lines, list: a list was in it }
  function linesOf(html, keep) {
    const box = document.createElement('div');
    box.innerHTML = html;
    const lines = [];
    let cur = null;
    let list = false;
    const walk = (node) => {
      for (const ch of [...node.childNodes]) {
        if (keep && isListEl(ch)) {
          list = true; cur = null;
          for (const c of [...ch.childNodes]) { if (c.nodeName === 'LI') lines.push(c); else if (isListEl(c)) walk({ childNodes: [c] }); }
          continue;
        }
        if (ch.nodeType === 1 && LINE_BLOCK.test(ch.nodeName)) { if (isListEl(ch)) list = true; cur = null; walk(ch); cur = null; continue; }
        if (!cur) { cur = document.createElement('li'); lines.push(cur); }
        cur.append(ch);
      }
    };
    walk(box);
    const real = lines.filter((li) => /[^\s\u200b]/.test(li.textContent) || li.querySelector('br,img,hr,table'));
    for (const li of keep ? [] : real) { // spaces left at either end by the blocks it came out of
      if (li.firstChild && li.firstChild.nodeType === 3) li.firstChild.data = li.firstChild.data.replace(/^\s+/, '');
      if (li.lastChild && li.lastChild.nodeType === 3) li.lastChild.data = li.lastChild.data.replace(/\s+$/, '');
    }
    return { lines: real, list };
  }
  // the end of a line's own words (a list nested in it comes after them)
  const ownEnd = (li) => { let n = li.childNodes.length; while (n && isListEl(li.childNodes[n - 1])) n--; return n; };
  // put `lines` into the list line at the caret, as lines of its list: after the words before the caret, before the
  // words after it (the line splits in two, both keep its tick); into an empty line, instead of it. One Undo step.
  function pasteLines(lines) {
    const s = getSelection();
    if (!s.isCollapsed) document.execCommand('delete'); // the editor's own step
    const r = s.getRangeAt(0);
    const li = closestIn(r.startContainer, 'li');
    const last = lines[lines.length - 1];
    domStep(() => {
      const head = document.createRange(); head.setStart(li, 0); head.setEnd(r.startContainer, r.startOffset);
      const tail = document.createRange(); tail.setStart(r.startContainer, r.startOffset); tail.setEnd(li, ownEnd(li));
      const before = shows(head.cloneContents()), after = shows(tail.cloneContents());
      if (before && after) {
        const rest = li.cloneNode(false);
        tail.setEnd(li, li.childNodes.length); // the lines nested in it stay under its words
        rest.append(tail.extractContents());
        li.after(...lines, rest);
      } else if (before) {
        tail.deleteContents(); // a line break or an empty block the caret was on goes, with the line breaks before it
        for (let x = li.childNodes[ownEnd(li) - 1]; x && (x.nodeName === 'BR' || (x.nodeType === 1 ? !shows(x) && !x.querySelector('br') : !/[^\s\u200b]/.test(x.data))); x = li.childNodes[ownEnd(li) - 1]) x.remove();
        li.after(...lines);
        last.append(...[...li.childNodes].filter(isListEl)); // the lines nested in it now come under the pasted ones
      } else if (after) {
        head.deleteContents();
        li.before(...lines);
      } else {
        li.before(...lines);
        last.append(...[...li.childNodes].filter(isListEl));
        li.remove();
      }
      const c = document.createRange();
      c.setStart(last, ownEnd(last));
      s.removeAllRanges(); s.addRange(c);
    });
    (last.isConnected ? last : editor).scrollIntoView({ block: 'nearest' });
  }

  V.plainPaste = false;
  editor.addEventListener('paste', (e) => {
    const cd = e.clipboardData;
    if (!cd) return;
    const files = [...cd.items].filter((i) => i.kind === 'file' && IMG_EXT[i.type]).map((i) => i.getAsFile()).filter(Boolean);
    if (files.length) {
      e.preventDefault(); saveSel();
      // 1.4.54: a GIF copied with Copy image: the clipboard holds its still PNG, main holds the GIF (clip:gif)
      const one = files.length === 1 && files[0].type === 'image/png' && !cd.getData('text/html');
      (one ? api.clipGif().catch(() => null) : Promise.resolve(null)).then((gif) => insertImageFiles(gif ? [new File([gif], 'picture.gif', { type: 'image/gif' })] : files));
      return;
    }
    const html = cd.getData('text/html');
    const text = cd.getData('text/plain');
    const rich = !V.plainPaste && cd.getData(CLIP) ? richPaste(cd.getData(CLIP)) : null;
    e.preventDefault();
    const t = (text || '').trim();
    const into = inListLine();
    const piece = rich ? (into ? linesOf(rich, true) : null) : html && !V.plainPaste && into ? linesOf(sanitize(html), false) : null;
    if (piece && (piece.lines.length > 1 || (piece.lines.length && piece.list))) {
      pasteLines(piece.lines);
    } else if (rich) {
      document.execCommand('insertHTML', false, rich);
    } else if (/^(https?:\/\/|www\.)\S+$/i.test(t)) {
      const href = t.toLowerCase().startsWith('www.') ? 'https://' + t : t;
      document.execCommand('insertHTML', false, `<a href="${esc(href)}">${esc(t)}</a>&nbsp;`);
    } else if (html && !V.plainPaste) {
      // one line into a list line: its words go into the line itself
      document.execCommand('insertHTML', false, piece && piece.lines.length === 1 ? piece.lines[0].innerHTML : sanitize(html));
    } else if (text) {
      document.execCommand('insertText', false, text);
    }
    V.plainPaste = false;
    dropEmptyLines(editor, 'ul.checklist li');
    changed();
  });

  editor.addEventListener('dragover', (e) => { if ([...e.dataTransfer.types].includes('Files')) e.preventDefault(); });
  editor.addEventListener('drop', (e) => {
    const files = [...(e.dataTransfer.files || [])].filter((f) => IMG_EXT[f.type]);
    if (!files.length) return;
    e.preventDefault();
    const r = document.caretRangeFromPoint(e.clientX, e.clientY);
    if (r && editor.contains(r.startContainer)) { V.savedRange = r; }
    insertImageFiles(files);
  });
  // Never let a dropped file replace the whole note page.
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => e.preventDefault());

  // ================================================================ clicks inside the note
  // The left edge of a photo (its white frame, EDGE px) counts as "just before the photo": the caret goes
  // there instead of selecting the photo, so it's easy to type in front of it.
  const EDGE = 7;
  let edgeDown = false;
  function caretAt(node, after) {
    node = picLink(node) || node; // beside a linked picture, not inside its link (or the words typed there join the link)
    const r = document.createRange();
    if (after) r.setStartAfter(node); else r.setStartBefore(node);
    r.collapse(true);
    const s = getSelection();
    s.removeAllRanges();
    s.addRange(r);
  }
  editor.addEventListener('mousedown', (e) => {
    edgeDown = false;
    const pic = e.button === 0 && !e.shiftKey && ((e.target.closest && e.target.closest('img.att-img'))
      || [...editor.querySelectorAll('img.att-img.caret-near')].find((i) => { const r = i.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; }));
    if (pic && e.clientX < pic.getBoundingClientRect().left + EDGE) {
      e.preventDefault();
      edgeDown = true;
      editor.focus();
      caretAt(pic, false);
    }
    // a checklist line's box (click to tick, drag to move): the checklists part
  });
  editor.addEventListener('click', (e) => {
    const voice = e.target.closest('.voice');
    if (voice) { e.preventDefault(); togglePlay(voice); return; }
    const img = e.target.closest('img');
    if (img && edgeDown) return; // clicked the photo's left edge: the caret is already in front of it
    // 1.4.11: a linked picture opens its link, like a linked word (once for a double-click); Shift+click picks it
    if (img && picLink(img) && !e.shiftKey) { e.preventDefault(); if (e.detail < 2) api.openExternal(picLink(img).getAttribute('href')); return; }
    if (img) { selectImage(img); return; }
    const a = e.target.closest('a[href]');
    if (a && getSelection().isCollapsed && !e.shiftKey) {
      e.preventDefault();
      api.openExternal(a.getAttribute('href'));
    }
  });
  editor.addEventListener('dblclick', (e) => {
    const img = e.target.closest('img');
    if (!img || edgeDown || (picLink(img) && !e.shiftKey)) return; // a linked picture: the click opened its link
    if (img.classList.contains('att-drawing')) openDraw(img);
    else openPhoto(img);
  });
  // 1.1.22 (sixth round): right-click a photo → Copy image (as a PNG, so it pastes anywhere: chats, Paint, Word…)
  // 1.4.3: this page may not read a saved or web photo itself (another origin: fetch() fails, the canvas is locked), so
  // main reads it and puts the PNG on the clipboard (main/ipc-files.js att:image, clip:image).
  // 1.4.54: a GIF goes along with its PNG: main keeps it, and a note it is pasted into gets the GIF, moving (clip:gif)
  const isGifBytes = (b) => !!b && b.length > 4 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38; // "GIF8"
  async function picBytes(src) { // a data: picture is this page's own; any other, main reads
    const d = /^data:image\/[^,;]*(;base64)?,(.*)$/is.exec(src); // (fetch() of a data: address fails in a file:// page)
    if (d) return d[1] ? Uint8Array.from(atob(d[2]), (c) => c.charCodeAt(0)) : new TextEncoder().encode(decodeURIComponent(d[2]));
    const bytes = await api.photoBytes(src);
    return bytes ? new Uint8Array(bytes) : null;
  }
  async function copyPhoto(img) {
    const src = img.getAttribute('src') || '';
    try {
      const bytes = await picBytes(src);
      if (!bytes) throw new Error('no picture');
      const pic = await createImageBitmap(new Blob([bytes]));
      const c = document.createElement('canvas'); c.width = pic.width; c.height = pic.height;
      c.getContext('2d').drawImage(pic, 0, 0);
      const blob = await new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('no image'))), 'image/png'));
      if (!(await api.copyImage(new Uint8Array(await blob.arrayBuffer()), isGifBytes(bytes) ? bytes : undefined))) throw new Error('not copied');
      toast('Picture copied');
    } catch { toast('Couldn’t copy this picture'); }
  }
  // 1.4.54: right-click a GIF → Pause GIF / Play GIF (menus part). A paused GIF has the class gif-stop (saved with the
  // note, so it stays paused) and shows its first frame: made here from its bytes (picBytes: the page can't read a saved
  // picture), shown by CSS (#gifStills: content: url(…) on the img), so nothing else goes into the note's text.
  const isGif = (img) => /^data:image\/gif[;,]/i.test(img.getAttribute('src') || '') || /\.gif([?#]|$)/i.test(img.getAttribute('src') || '');
  const stills = new Map(); // src → its first frame (a blob: URL; '' while it is made or when it can't be)
  async function stillOf(src) {
    stills.set(src, '');
    try {
      const pic = await createImageBitmap(new Blob([await picBytes(src)]));
      const c = document.createElement('canvas'); c.width = pic.width; c.height = pic.height;
      c.getContext('2d').drawImage(pic, 0, 0);
      const blob = await new Promise((ok) => c.toBlob(ok, 'image/png'));
      if (blob) stills.set(src, URL.createObjectURL(blob));
    } catch { /* it keeps moving */ }
  }
  let stillsQueued = false;
  function paintStills() {
    if (stillsQueued) return;
    stillsQueued = true;
    queueMicrotask(async () => {
      stillsQueued = false;
      const todo = [...new Set([...editor.querySelectorAll('img.gif-stop')].map((i) => i.getAttribute('src') || ''))].filter((x) => x && !stills.has(x));
      await Promise.all(todo.map(stillOf));
      let css = '';
      for (const [src, url] of stills) if (url) css += `#editor img.gif-stop[src="${CSS.escape(src)}"] { content: url("${url}"); }\n`;
      let tag = document.getElementById('gifStills');
      if (!tag) { tag = document.createElement('style'); tag.id = 'gifStills'; document.head.append(tag); }
      if (tag.textContent !== css) tag.textContent = css;
    });
  }
  // a GIF paused, played, pasted, its note opened, Undo / Redo
  new MutationObserver((recs) => {
    if (recs.some((r) => (r.type === 'attributes' ? r.target.nodeName === 'IMG' : [...r.addedNodes].some((n) => n.nodeType === 1 && (n.nodeName === 'IMG' || n.querySelector('img')))))) paintStills();
  }).observe(editor, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'src'] });
  function toggleGif(img) {
    domStep(() => img.classList.toggle('gif-stop'));
    changed();
  }
  function openPhoto(img) {
    const src = img.getAttribute('src') || '';
    if (src.startsWith('stickyfile:')) api.openAttachment(src);
    else if (/^https?:/i.test(src)) api.openExternal(src);
  }
  // Clicking the note's margin left or right of a line puts the caret at the start / end of that line
  // (just before / after a photo). Clicking empty space below the text puts the caret at the end.
  $('#scroller').addEventListener('mousedown', (e) => {
    if (e.target.id !== 'scroller') return;
    e.preventDefault();
    editor.focus();
    const er = editor.getBoundingClientRect();
    const y = e.clientY;
    if (y >= er.top && y <= er.bottom && (e.clientX < er.left || e.clientX > er.right) && besideLine(e.clientX < er.left, y, er)) return;
    caretAtEnd();
  });
  function besideLine(left, y, er) {
    // a picture on that line: just before / after it
    let pick = null;
    for (const img of editor.querySelectorAll('img')) {
      const r = img.getBoundingClientRect();
      if (y < r.top || y > r.bottom) continue;
      if (!pick || (left ? r.left < pick.r.left : r.right > pick.r.right)) pick = { img, r };
    }
    if (pick) { caretAt(pick.img, !left); return true; }
    // text: where the line starts / ends
    const x = left ? er.left + 1 : Math.min(er.right, $('#scroller').getBoundingClientRect().right) - 1;
    const r = document.caretRangeFromPoint && document.caretRangeFromPoint(x, y);
    if (!r || !editor.contains(r.startContainer)) return false;
    const s = getSelection();
    s.removeAllRanges();
    s.addRange(r);
    return true;
  }

  // Photos are tilted a little, and a tilted photo is drawn on top of the blinking caret next to it.
  // While the caret is right before or after a photo, the photo goes one layer down (.caret-near,
  // note.css) so the caret shows on its edge. It comes back up as soon as the mouse is over it, so it
  // can still be clicked (a photo inside a paragraph can't be clicked while it's a layer down).
  let mouseX = -1;
  let mouseY = -1;
  // (the photo's left edge doesn't count: clicking there puts the caret in front of it anyway)
  const overImg = (img) => { const r = img.getBoundingClientRect(); return mouseX >= r.left + EDGE && mouseX <= r.right && mouseY >= r.top && mouseY <= r.bottom; };
  function imgsByCaret() {
    const s = getSelection();
    if (!s.rangeCount || !s.isCollapsed) return [];
    const { startContainer: n, startOffset: o } = s.getRangeAt(0);
    if (!editor.contains(n)) return [];
    const near = n.nodeType === 3
      ? [o === 0 ? n.previousSibling : null, o === n.length ? n.nextSibling : null]
      : [n.childNodes[o - 1], n.childNodes[o]];
    return near.filter((x) => x && x.nodeName === 'IMG' && !overImg(x));
  }
  document.addEventListener('selectionchange', () => {
    const near = imgsByCaret();
    editor.querySelectorAll('img.caret-near').forEach((i) => { if (!near.includes(i)) i.classList.remove('caret-near'); });
    near.forEach((i) => i.classList.add('caret-near'));
  });
  document.addEventListener('mousemove', (e) => {
    mouseX = e.clientX;
    mouseY = e.clientY;
    editor.querySelectorAll('img.caret-near').forEach((i) => { if (overImg(i)) i.classList.remove('caret-near'); });
  });

  Object.assign(K, { openLinkForm, picLink, unlinkPic, openDesc, autoLink, insertTable, tableOp, moveCell, copyPhoto, openPhoto, dropEmptyLines, joinLists, listGroup,
    isGif, toggleGif });
})();
