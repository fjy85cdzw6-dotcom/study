'use strict';
/* 페이지 이동, 다시 그리기, 1초 시계, 머리글·꼬리말, 이벤트 연결 */
const App = (() => {
  const NAME = document.title || 'Study K'; // 이름은 index.html의 <title>을 따른다
  const HOME = 'home';
  const pages = Object.create(null);
  let cur = null;
  let curId = '';
  let lastDay = '';
  const view = () => document.getElementById('view');
  const darkQuery = matchMedia('(prefers-color-scheme: dark)');

  function page(id, def) { pages[id] = def; }
  function routeId() {
    const m = location.hash.match(/^#\/([a-z]+)/);
    return m && pages[m[1]] ? m[1] : HOME;
  }

  function go() {
    const id = routeId();
    if (cur && cur.unmount) cur.unmount();
    UI.closeAll();
    setMenu(false);
    Comp.resetDrafts();
    cur = pages[id];
    curId = id;
    window.scrollTo(0, 0);
    render(true);
    if (cur.mount) cur.mount();
  }

  /* 상태가 바뀌면 지금 페이지를 다시 그린다.
     입력 중이던 글(data-k)과 커서 위치는 그대로 둔다. */
  function render(fresh) {
    if (!cur) return;
    const root = view();
    const drafts = {};
    let focusKey = null, s0 = null, s1 = null;
    if (!fresh) {
      root.querySelectorAll('[data-k]').forEach((el) => {
        if (typeof el.value === 'string' && el.type !== 'checkbox') drafts[el.dataset.k] = el.value;
      });
      const ae = document.activeElement;
      if (ae && root.contains(ae) && ae.dataset && ae.dataset.k) {
        focusKey = ae.dataset.k;
        try { s0 = ae.selectionStart; s1 = ae.selectionEnd; } catch (_) { /* 선택 범위가 없는 요소 */ }
      }
    }
    root.innerHTML = cur.render();
    if (!fresh) {
      root.querySelectorAll('[data-k]').forEach((el) => {
        const k = el.dataset.k;
        if (k in drafts && el.value !== drafts[k] && el.tagName !== 'BUTTON') el.value = drafts[k];
      });
      if (focusKey) {
        const el = root.querySelector(`[data-k="${CSS.escape(focusKey)}"]`);
        if (el) {
          el.focus({ preventScroll: true });
          if (s0 != null) { try { el.setSelectionRange(s0, s1); } catch (_) { /* 무시 */ } }
        }
      }
    }
    if (cur.after) cur.after();
    Comp.focusRefresh();
    watchAnchor();
    chrome();
  }

  /* 머리글 메뉴, 복습 배지, 꼬리말의 백업 안내 */
  function chrome() {
    document.querySelectorAll('[data-route]').forEach((a) => {
      const on = a.dataset.route === curId;
      a.classList.toggle('on', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    const due = Store.dueCards().length;
    document.querySelectorAll('[data-badge]').forEach((b) => { b.textContent = due > 0 ? String(due) : ''; });
    const foot = document.getElementById('foot-backup');
    if (foot) {
      const html = backupLine();
      if (foot.dataset.v !== html) { foot.innerHTML = html; foot.dataset.v = html; }
    }
    live();
  }

  function backupLine() {
    const s = Store.get();
    const st = s.settings;
    const amount = s.sessions.length + s.tasks.length + s.cards.length;
    if (!amount && !st.lastBackup) return '';
    let text;
    if (st.lastBackup) {
      const days = Math.floor((Date.now() - st.lastBackup) / U.DAY);
      text = `마지막 백업 ${U.dot(U.keyOf(new Date(st.lastBackup)))} ${days ? `(${days}일 전)` : '(오늘)'}`;
    } else {
      text = '아직 백업 파일을 만든 적이 없습니다';
    }
    const old = amount >= 20 && Date.now() - (st.lastBackup || st.since || Date.now()) >= 14 * U.DAY;
    return `<span${old ? ' class="warn"' : ''}>${text}</span><button type="button" class="link-btn" data-act="backup-export">백업 파일 저장</button>`;
  }

  /* 타이머가 화면에 보이지 않을 때만 머리글에 작은 타이머를 띄운다 */
  let anchorObs = null;
  let anchorVisible = false;
  function watchAnchor() {
    if (anchorObs) { anchorObs.disconnect(); anchorObs = null; }
    const el = view().querySelector('[data-timer-anchor]');
    if (!el) { anchorVisible = false; return; }
    const r = el.getBoundingClientRect();
    anchorVisible = r.bottom > 64 && r.top < innerHeight;
    if (!('IntersectionObserver' in window)) return;
    anchorObs = new IntersectionObserver((entries) => {
      anchorVisible = entries.some((x) => x.isIntersecting);
      live();
    }, { rootMargin: '-64px 0px 0px 0px' });
    anchorObs.observe(el);
  }

  function live(now = Date.now()) {
    const tm = Store.get().timer;
    const active = tm.status !== 'idle';
    const name = active ? Store.subjectName(tm.subjectId) : '';
    const clock = active ? U.clock(Timer.shown(now)) : '';
    if (active) document.title = tm.status === 'running' ? `● ${clock} ${name}` : `일시정지 · ${name}`;
    else document.title = cur && curId !== HOME ? `${cur.title} · ${NAME}` : NAME;

    const el = document.getElementById('head-timer');
    if (!el) return;
    const show = active && !anchorVisible;
    el.hidden = !show;
    if (!show) return;
    const inner = `${tm.status === 'running' ? '<i class="rec" aria-hidden="true"></i>' : ''}<span class="ht-name">${tm.status === 'paused' ? '일시정지 · ' : ''}${U.esc(name)}</span><b>${clock}</b>`;
    if (el.dataset.v !== inner) {
      el.innerHTML = inner;
      el.dataset.v = inner;
      el.setAttribute('aria-label', `${tm.status === 'paused' ? '일시정지' : '기록 중'} ${name} ${clock}, 타이머로 가기`);
    }
  }

  /* 좁은 화면의 메뉴 펼치기 */
  let menuItem = null;
  function setMenu(open) {
    const head = document.getElementById('site-head');
    const btn = document.getElementById('menu-btn');
    if (!head || !btn) return;
    if (open === head.classList.contains('menu-open')) return;
    head.classList.toggle('menu-open', open);
    btn.setAttribute('aria-expanded', String(open));
    if (open) {
      menuItem = { dismiss: () => setMenu(false) };
      UI.push(menuItem);
    } else if (menuItem) {
      UI.pop(menuItem);
      menuItem = null;
    }
  }

  function tick() {
    const now = Date.now();
    const done = Timer.check(now);
    if (done) {
      UI.toast(done.late
        ? `${U.time(done.endAt)}에 집중 시간이 끝나 그때까지 기록했습니다.`
        : '집중 시간이 끝났습니다. 공부 시간을 기록했습니다.');
    }
    live(now);
    Comp.liveTick(now);
    if (cur && cur.tick) cur.tick(now);
    const day = Store.todayKey();
    if (lastDay && day !== lastDay) render();
    lastDay = day;
  }
  function loop() {
    try { tick(); } catch (e) { console.error(e); }
    setTimeout(loop, 1000 - (Date.now() % 1000) + 10);
  }

  function applyTheme() {
    const pref = Store.get().settings.theme;
    const theme = pref === 'light' || pref === 'dark' ? pref : (darkQuery.matches ? 'dark' : 'light');
    document.documentElement.setAttribute('data-theme', theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#1b1a17' : '#f6f3ec');
  }

  /* data-act(클릭), data-form(제출), data-change, data-input, data-keydown, data-blur */
  function onClick(e) {
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    const fn = Act.get(el.dataset.act);
    if (!fn) return;
    e.preventDefault();
    fn(el, e);
  }
  function onSubmit(e) {
    const form = e.target.closest('form[data-form]');
    if (!form) return;
    e.preventDefault();
    const fn = Act.get(form.dataset.form);
    if (fn) fn(form, e);
  }
  function delegate(attr) {
    return (e) => {
      const el = e.target.closest && e.target.closest(`[data-${attr}]`);
      if (!el) return;
      const fn = Act.get(el.dataset[attr]);
      if (fn) fn(el, e);
    };
  }
  function onKey(e) {
    const t = e.target;
    const el = t.closest && t.closest('[data-keydown]');
    if (el) {
      const fn = Act.get(el.dataset.keydown);
      if (fn && fn(el, e) === true) return;
      if (e.defaultPrevented) return;
    }
    if (e.key === 'Escape' && UI.closeTop()) { e.preventDefault(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    if (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
    if ((e.key === ' ' || e.key === 'Enter') && /^(BUTTON|A|LABEL|SUMMARY)$/.test(t.tagName)) return;
    if (cur && cur.key) cur.key(e);
  }

  Act.on({
    'site-menu': () => setMenu(!document.getElementById('site-head').classList.contains('menu-open')),
    'skip-main': () => { const v = view(); v.focus(); v.scrollIntoView(); },
  });

  function start() {
    applyTheme();
    darkQuery.addEventListener('change', applyTheme);
    Store.setOnError(() => UI.toast('저장 공간이 가득 차서 저장하지 못했습니다. 백업 파일을 만든 뒤 오래된 기록을 정리하세요.'));
    Store.subscribe(() => { applyTheme(); render(); });

    window.addEventListener('hashchange', go);
    document.addEventListener('click', onClick);
    document.addEventListener('submit', onSubmit);
    document.addEventListener('change', delegate('change'));
    document.addEventListener('input', delegate('input'));
    document.addEventListener('focusout', delegate('blur'));
    document.addEventListener('keydown', onKey);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });

    // 펼친 메뉴: 메뉴를 누르거나 바깥을 누르면 닫는다
    const gnb = document.getElementById('gnb');
    if (gnb) gnb.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
    document.addEventListener('pointerdown', (e) => {
      const head = document.getElementById('site-head');
      if (head && head.classList.contains('menu-open') && !head.contains(e.target)) setMenu(false);
    });
    matchMedia('(min-width: 860px)').addEventListener('change', (e) => { if (e.matches) setMenu(false); });

    if (!location.hash || /^#\/today\b/.test(location.hash)) history.replaceState(null, '', '#/' + HOME);
    go();
    lastDay = Store.todayKey();
    loop();
    if (Store.get().timer.status === 'running') Timer.keepAwake();

    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
      navigator.serviceWorker.register('sw.js').catch(() => { /* 오프라인 기능 없이도 동작한다 */ });
    }
  }
  document.addEventListener('DOMContentLoaded', start);

  return { NAME, page, render, applyTheme, current: () => curId };
})();
