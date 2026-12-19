'use strict';
/* 화면 공통 도구: 동작 연결, 아이콘, 알림 띠, 확인 창, 메뉴, 말풍선 */

/* data-act / data-form / data-change 등에 적힌 이름으로 동작을 찾는다 */
const Act = (() => {
  const map = Object.create(null);
  return {
    on(obj) { Object.assign(map, obj); },
    get(name) { return map[name]; },
  };
})();

const Icon = (() => {
  const line = (d, size = 16) => `<svg viewBox="0 0 16 16" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  return {
    more: '<svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true"><circle cx="3.2" cy="8" r="1.25"/><circle cx="8" cy="8" r="1.25"/><circle cx="12.8" cy="8" r="1.25"/></svg>',
    left: line('<path d="M10 3.5 5.5 8l4.5 4.5"/>'),
    right: line('<path d="M6 3.5 10.5 8 6 12.5"/>'),
    up: line('<path d="M4 9.5 8 5.5l4 4"/>'),
    down: line('<path d="M4 6.5 8 10.5l4-4"/>'),
    expand: line('<path d="M2.75 6.25v-3.5h3.5M9.75 2.75h3.5v3.5M13.25 9.75v3.5h-3.5M6.25 13.25h-3.5v-3.5"/>'),
    close: line('<path d="m4 4 8 8M12 4l-8 8"/>'),
  };
})();

const UI = (() => {
  const layer = () => document.getElementById('layer');
  const stack = []; // Esc로 닫을 수 있는 것들 (위에 뜬 순서)

  function push(item) { stack.push(item); }
  function pop(item) { const i = stack.indexOf(item); if (i >= 0) stack.splice(i, 1); }

  /* 알림 띠 */
  let toastEl = null;
  let toastTimer = 0;
  function toast(msg, action) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'toast';
      toastEl.setAttribute('role', 'status');
      toastEl.setAttribute('aria-live', 'polite');
      layer().appendChild(toastEl);
    }
    toastEl.textContent = '';
    const span = document.createElement('span');
    span.textContent = msg;
    toastEl.appendChild(span);
    if (action) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'toast-btn';
      b.textContent = action.label;
      b.addEventListener('click', () => { hideToast(); action.fn(); });
      toastEl.appendChild(b);
    }
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, action ? 6000 : 3000);
  }
  function hideToast() { if (toastEl) toastEl.classList.remove('show'); }
  /* 지운 뒤 '되돌리기'를 보여 준다 */
  function undo(msg, restore) { toast(msg, { label: '되돌리기', fn: restore }); }

  /* 가운데 창 */
  function modal(html) {
    const back = document.createElement('div');
    back.className = 'modal';
    back.innerHTML = `<div class="modal-card" role="dialog" aria-modal="true">${html}</div>`;
    layer().appendChild(back);
    const prev = document.activeElement;
    const api = {
      el: back,
      card: back.firstElementChild,
      dismiss: null,
      close() {
        pop(api);
        back.remove();
        if (prev && prev.focus && document.contains(prev)) prev.focus({ preventScroll: true });
      },
    };
    back.addEventListener('mousedown', (e) => { if (e.target === back) (api.dismiss || api.close)(); });
    // 창 안에서만 Tab이 돌게 한다
    back.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab') return;
      const f = [...back.querySelectorAll('button, input, select, textarea')].filter((x) => !x.disabled);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
    push(api);
    requestAnimationFrame(() => back.classList.add('show'));
    return api;
  }

  function confirm({ title, body = '', ok = '확인', cancel = '취소', danger = false }) {
    return new Promise((resolve) => {
      const m = modal(`
        <h2 class="modal-title">${U.esc(title)}</h2>
        ${body ? `<p class="modal-body">${U.esc(body)}</p>` : ''}
        <div class="modal-actions">
          <button type="button" class="btn" data-r="0">${U.esc(cancel)}</button>
          <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-ink'}" data-r="1">${U.esc(ok)}</button>
        </div>`);
      let done = false;
      const finish = (v) => { if (done) return; done = true; m.close(); resolve(v); };
      m.dismiss = () => finish(false);
      m.card.addEventListener('click', (e) => {
        const b = e.target.closest('[data-r]');
        if (b) finish(b.dataset.r === '1');
      });
      m.card.querySelector(danger ? '[data-r="0"]' : '[data-r="1"]').focus();
    });
  }

  /* 입력 하나를 받는 창 (type: 'text' 또는 'date') */
  function prompt({ title, value = '', type = 'text', placeholder = '', max = 100, ok = '확인' }) {
    return new Promise((resolve) => {
      const m = modal(`
        <form class="modal-form">
          <h2 class="modal-title">${U.esc(title)}</h2>
          <input class="input" type="${type}" name="v" value="${U.esc(value)}" placeholder="${U.esc(placeholder)}" ${type === 'text' ? `maxlength="${max}"` : ''} required autocomplete="${type === 'password' ? 'current-password' : 'off'}">
          <div class="modal-actions">
            <button type="button" class="btn" data-r="0">취소</button>
            <button class="btn btn-ink">${U.esc(ok)}</button>
          </div>
        </form>`);
      let done = false;
      const finish = (v) => { if (done) return; done = true; m.close(); resolve(v); };
      m.dismiss = () => finish(null);
      const form = m.card.querySelector('form');
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const raw = form.elements.v.value;
        const v = type === 'password' ? raw : raw.trim(); // 비밀번호는 앞뒤 빈칸도 그대로
        if (type === 'date' && !U.isKey(v)) return;
        if (v) finish(v);
      });
      m.card.querySelector('[data-r="0"]').addEventListener('click', () => finish(null));
      const input = form.elements.v;
      input.focus();
      if (type === 'text') input.select();
    });
  }

  /* 작은 메뉴 */
  let menuState = null;
  let lastClosed = { anchor: null, at: 0 };
  function menu(anchor, items) {
    // 같은 버튼을 다시 누르면 닫히기만 하도록
    if (lastClosed.anchor === anchor && Date.now() - lastClosed.at < 300) return;
    closeMenu();
    const el = document.createElement('div');
    el.className = 'menu';
    el.setAttribute('role', 'menu');
    el.innerHTML = items.map((it, i) => (it === '-'
      ? '<div class="menu-sep" role="separator"></div>'
      : it.info ? `<div class="menu-info">${it.info}</div>`
      : `<button type="button" role="menuitem" class="menu-item${it.danger ? ' danger' : ''}${it.on ? ' on' : ''}" data-i="${i}">${it.html || U.esc(it.label)}</button>`)).join('');
    layer().appendChild(el);
    place(el, anchor);
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-i]');
      if (!b) return;
      const it = items[+b.dataset.i];
      closeMenu(true);
      if (it.fn) it.fn();
    });
    el.addEventListener('keydown', (e) => {
      const btns = [...el.querySelectorAll('.menu-item')];
      const i = btns.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); btns[(i + 1) % btns.length].focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); btns[(i - 1 + btns.length) % btns.length].focus(); }
      else if (e.key === 'Tab') closeMenu();
    });
    anchor.setAttribute('aria-expanded', 'true');
    menuState = { el, anchor };
    document.addEventListener('pointerdown', onOutside, true);
    const first = el.querySelector('.menu-item');
    if (first) first.focus({ preventScroll: true });
  }
  function place(el, anchor) {
    const r = anchor.getBoundingClientRect();
    const w = el.offsetWidth, h = el.offsetHeight;
    let left = r.right - w;
    if (left < 8) left = r.left;
    left = Math.max(8, Math.min(left, innerWidth - w - 8));
    let top = r.bottom + 6;
    if (top + h > innerHeight - 8) top = Math.max(8, r.top - h - 6);
    el.style.left = left + 'px';
    el.style.top = top + 'px';
  }
  function onOutside(e) {
    if (!menuState || menuState.el.contains(e.target)) return;
    const a = menuState.anchor;
    closeMenu();
    if (a.contains(e.target)) lastClosed = { anchor: a, at: Date.now() };
  }
  function closeMenu(restoreFocus) {
    if (!menuState) return false;
    const { el, anchor } = menuState;
    menuState = null;
    el.remove();
    anchor.removeAttribute('aria-expanded');
    document.removeEventListener('pointerdown', onOutside, true);
    if (restoreFocus && document.contains(anchor)) anchor.focus({ preventScroll: true });
    return true;
  }
  window.addEventListener('resize', () => closeMenu());

  /* Esc: 가장 위에 뜬 것부터 닫는다 */
  function closeTop() {
    if (closeMenu(true)) return true;
    const top = stack[stack.length - 1];
    if (top) { (top.dismiss || top.close)(); return true; }
    return false;
  }
  function closeAll() {
    closeMenu();
    hideTip();
    while (stack.length) { const top = stack[stack.length - 1]; (top.dismiss || top.close)(); if (stack[stack.length - 1] === top) stack.pop(); }
  }

  /* 말풍선: data-tip이 있는 요소에 마우스나 키보드 초점이 가면 보인다 */
  let tipEl = null;
  let tipFor = null;
  function showTip(target) {
    if (!tipEl) {
      tipEl = document.createElement('div');
      tipEl.className = 'tip';
      tipEl.setAttribute('role', 'tooltip');
      layer().appendChild(tipEl);
    }
    tipFor = target;
    tipEl.textContent = target.dataset.tip;
    tipEl.classList.add('show');
    const r = target.getBoundingClientRect();
    const w = tipEl.offsetWidth, h = tipEl.offsetHeight;
    const left = Math.max(8, Math.min(r.left + r.width / 2 - w / 2, innerWidth - w - 8));
    let top = r.top - h - 8;
    if (top < 8) top = r.bottom + 8;
    tipEl.style.left = left + 'px';
    tipEl.style.top = top + 'px';
  }
  function hideTip() {
    if (tipEl) tipEl.classList.remove('show');
    tipFor = null;
  }
  document.addEventListener('pointerover', (e) => {
    const t = e.target.closest && e.target.closest('[data-tip]');
    if (t) { if (t !== tipFor) showTip(t); }
    else if (tipFor) hideTip();
  });
  document.addEventListener('focusin', (e) => {
    const t = e.target.closest && e.target.closest('[data-tip]');
    if (t) showTip(t);
    else if (tipFor) hideTip();
  });
  window.addEventListener('scroll', (e) => {
    hideTip();
    if (menuState && e.target instanceof Node && menuState.el.contains(e.target)) return;
    closeMenu();
  }, { passive: true, capture: true });

  return { toast, undo, modal, confirm, prompt, menu, closeMenu, closeTop, closeAll, push, pop, hideTip };
})();
