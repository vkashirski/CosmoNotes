'use strict';
// CosmoNotes: the pop-up of the reminders of their own (1.4.55, the owner's wish; main/ring-window.js opens it). One card
// per reminder that rings, the oldest first: "Reminder" or "Missed at …", its time and repeat, its message, Snooze 10 min
// (▾ more times) and Done. A locked one shows "Locked reminder" and a box for the PIN (main shows its message once it is
// typed here); Snooze and Done work without it. The ones that just went off play their sound and wobble. The window is as
// tall as the cards (ring:size).
(() => {
  const api = window.sticky.ring;
  const touch = window.sticky.touch;
  const R = window.COSMO_REMIND;
  const UI = window.COSMO_REMIND_UI;
  const $stack = document.getElementById('stack');
  const SVG = {
    bell: '<svg viewBox="0 0 24 24"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M5 3 2 6M19 3l3 3"/></svg>',
    lock: '<svg viewBox="0 0 24 24"><path d="M8 11V7a4 4 0 0 1 8 0v4"/><rect x="4" y="11" width="16" height="10" rx="2.5"/></svg>',
    down: '<svg viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>',
  };
  let data = { items: [], settings: {} };
  let menuFor = null; // the card whose more times show
  let pinBad = false;
  let busy = false;

  const el = (tag, attrs = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'html') e.innerHTML = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const k of kids.flat()) if (k !== null && k !== undefined && k !== false) e.append(k);
    return e;
  };

  async function act(id, what, mins) {
    if (busy) return;
    busy = true;
    menuFor = null;
    try { await api.act(id, what, mins); } finally { busy = false; } // main sends what is left (or the window goes)
  }
  async function unlock(form, input) {
    if (busy || !input.value) return;
    busy = true;
    try {
      const ok = await api.unlock(input.value);
      if (!ok) { pinBad = true; input.value = ''; paint(); }
    } finally { busy = false; }
  }

  function card(r) {
    const now = Date.now();
    const pin = data.settings.lockKind === 'pin';
    const when = r.late && r.firedAt ? R.missed(r.firedAt, now) : 'Reminder';
    const sub = [r.firedAt && !r.late ? R.when(r.firedAt, now) : '', R.repeatText(r.repeat, r.start)].filter(Boolean).join(' · '); // ("Missed …" says when)
    const c = el('section', { class: 'rg', 'data-id': r.id },
      el('div', { class: 'rg-hd' }, el('span', { class: 'rg-ic', html: SVG.bell }), el('span', { class: 't' }, el('b', {}, when), sub ? el('small', {}, sub) : null)));
    if (r.sealed) {
      c.append(el('div', { class: 'rg-lock' }, el('span', { html: SVG.lock }), 'Locked reminder'));
      const input = el('input', { type: 'password', placeholder: pin ? 'PIN to read it' : 'Password to read it', 'aria-label': pin ? 'PIN' : 'Password',
        inputmode: pin ? 'numeric' : null, autocomplete: 'off', spellcheck: 'false' });
      const form = el('form', { class: 'rg-pin' + (pinBad ? ' bad' : ''), onsubmit: (e) => { e.preventDefault(); unlock(form, input); } },
        input, el('button', { type: 'submit', class: 'rgb' }, 'Show'));
      input.addEventListener('input', () => { if (pinBad) { pinBad = false; form.classList.remove('bad'); const er = c.querySelector('.rg-err'); if (er) er.remove(); } });
      c.append(form);
      if (pinBad) c.append(el('div', { class: 'rg-err' }, `Wrong ${pin ? 'PIN' : 'password'}`));
    } else if (r.msg) c.append(el('p', { class: 'rg-msg' }, r.msg));
    const more = el('button', { type: 'button', class: 'rgb more', title: 'Snooze for…', 'aria-expanded': menuFor === r.id ? 'true' : 'false', html: SVG.down,
      onclick: () => { menuFor = menuFor === r.id ? null : r.id; paint(); } });
    c.append(el('div', { class: 'rg-btns' },
      el('button', { type: 'button', class: 'rgb snooze', onclick: () => act(r.id, 'snooze', 10) }, 'Snooze 10 min'), more,
      el('span', { class: 'sp' }),
      el('button', { type: 'button', class: 'rgb done', onclick: () => act(r.id, 'done') }, 'Done')));
    const menu = el('div', { class: 'rg-menu', hidden: menuFor !== r.id });
    for (const [m, label] of [[5, '5 min'], [30, '30 min'], [60, '1 hour'], ['tomorrow', 'Tomorrow 09:00']]) {
      menu.append(el('button', { type: 'button', 'data-m': String(m), onclick: () => act(r.id, 'snooze', m) }, label));
    }
    c.append(menu);
    return c;
  }
  function paint() {
    const focused = document.activeElement && document.activeElement.closest('.rg-pin') ? document.activeElement.closest('.rg').dataset.id : null;
    $stack.replaceChildren(...data.items.map(card));
    if (focused) { const i = $stack.querySelector(`.rg[data-id="${focused}"] .rg-pin input`); if (i) i.focus(); }
    fit();
  }
  const fit = () => api.size(Math.ceil($stack.getBoundingClientRect().height) + 2);
  if (typeof ResizeObserver === 'function') new ResizeObserver(fit).observe($stack);

  // a list from main: paint it; the ones that just went off wobble, and the first of them plays its sound
  function take(d) {
    if (!d) return;
    data = { items: Array.isArray(d.items) ? d.items : [], settings: d.settings || {} };
    if (menuFor && !data.items.some((r) => r.id === menuFor)) menuFor = null;
    if (!data.items.some((r) => r.sealed)) pinBad = false;
    paint();
    const play = Array.isArray(d.play) ? d.play : [];
    const first = data.items.find((r) => play.includes(r.id));
    if (first && UI) UI.play(UI.soundOf(first, data.settings), data.settings.remindVolume ?? 0.6);
    for (const id of play) {
      const c = $stack.querySelector(`.rg[data-id="${id}"]`);
      if (c) { c.classList.remove('wobble'); void c.offsetWidth; c.classList.add('wobble'); }
    }
  }
  api.onList(take);
  document.addEventListener('pointerdown', () => touch('ring'), true); // it comes up when pressed (main: win:touch)
  api.get().then(take);
})();
