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
    if (m && m[1] === 'admin' && !Cloud.isAdmin()) return HOME;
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
    account();
    syncText();
    live();
  }

  /* 머리글의 계정 단추: 이름 첫 글자 */
  function account() {
    const btn = document.getElementById('acct-btn');
    const u = Cloud.user();
    if (!btn) return;
    btn.hidden = !u;
    if (!u) return;
    const name = (Cloud.profile && Cloud.profile.name) || u.displayName || u.email || '?';
    const v = name.trim().charAt(0).toUpperCase();
    if (btn.dataset.v !== v) { btn.textContent = v; btn.dataset.v = v; }
    btn.setAttribute('aria-label', `계정: ${name}`);
  }
  function syncText() {
    const t = Sync.text();
    document.querySelectorAll('[data-sync]').forEach((el) => {
      if (el.textContent !== t) el.textContent = t;
      el.dataset.state = Sync.status;
    });
  }

  /* 로그아웃: 계정에 다 올린 뒤 이 기기의 사본을 지운다 */
  async function logout() {
    if (Sync.dirty && !(await Sync.flush())) {
      const ok = await UI.confirm({
        title: '아직 계정에 저장하지 못한 기록이 있습니다',
        body: '인터넷이 연결되지 않아 이 기기에서 고친 내용 일부가 계정에 올라가지 않았습니다. 지금 로그아웃하면 그 내용은 사라집니다.',
        ok: '그래도 로그아웃', danger: true,
      });
      if (!ok) return;
    }
    Timer.letSleep();
    Sync.stop(true);
    await Cloud.signOut();
  }

  /* 기록은 계정에 있으므로 백업은 파일로 따로 갖고 싶을 때만 쓴다 (재촉하지 않는다) */
  function backupLine() {
    const s = Store.get();
    const st = s.settings;
    if (!(s.sessions.length + s.tasks.length + s.cards.length) && !st.lastBackup) return '';
    let text = '';
    if (st.lastBackup) {
      const days = Math.floor((Date.now() - st.lastBackup) / U.DAY);
      text = `<span>마지막 백업 ${U.dot(U.keyOf(new Date(st.lastBackup)))} ${days ? `(${days}일 전)` : '(오늘)'}</span>`;
    }
    return `${text}<button type="button" class="link-btn" data-act="backup-export">백업 파일 저장</button>`;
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

  const THEME_KEY = 'gongbu-ilji:theme'; // 로그인 전 화면도 같은 밝기로 보이도록 기기에 따로 둔다
  const legacyTheme = () => { const s = Store.peek(Store.BASE); return s && s.settings.theme; };
  function applyTheme() {
    let pref = 'system';
    try { pref = Store.ready ? Store.get().settings.theme : (localStorage.getItem(THEME_KEY) || legacyTheme() || 'system'); } catch (_) { /* 무시 */ }
    try { localStorage.setItem(THEME_KEY, pref); } catch (_) { /* 무시 */ }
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
    'acct-menu': (el) => {
      const u = Cloud.user();
      if (!u) return;
      const name = (Cloud.profile && Cloud.profile.name) || u.displayName || '';
      UI.menu(el, [
        { info: `<b>${U.esc(name || '이름 없음')}</b><small>${U.esc(u.email || '')}</small>` },
        '-',
        { label: '계정 설정', fn: () => { location.hash = '#/settings'; } },
        ...(Cloud.isAdmin() ? [{ label: '관리자 페이지', fn: () => { location.hash = '#/admin'; } }] : []),
        '-',
        { label: '로그아웃', fn: logout },
      ]);
    },
  });

  function start() {
    // 고친 파일을 올린 직후, 브라우저가 기억해 둔 옛 index.html과 새 파일이 섞여 열린 경우: 한 번만 새로 받아 다시 연다
    if (typeof Cloud === 'undefined' || !document.getElementById('gate')) {
      let tried = false;
      try { tried = sessionStorage.getItem('studyk-fresh') === '1'; sessionStorage.setItem('studyk-fresh', '1'); } catch (_) { /* 무시 */ }
      if (!tried) location.replace(location.pathname + '?fresh=' + Date.now() + location.hash);
      return;
    }
    try { sessionStorage.removeItem('studyk-fresh'); } catch (_) { /* 무시 */ }
    if (/[?&]fresh=/.test(location.search)) history.replaceState(null, '', location.pathname + location.hash);
    applyTheme();
    darkQuery.addEventListener('change', applyTheme);
    Store.setOnError(() => UI.toast('저장 공간이 가득 차서 저장하지 못했습니다. 백업 파일을 만든 뒤 오래된 기록을 정리하세요.'));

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

    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
      navigator.serviceWorker.register('sw.js').catch(() => { /* 오프라인 기능 없이도 동작한다 */ });
    }

    if (!Cloud.ready) { Gate.setup(); return; }
    Gate.loading('여는 중');
    Cloud.onAuth(onUser);
  }

  /* 로그인 상태가 바뀔 때: 로그인했으면 계정 기록을 맞춘 뒤 홈페이지를 연다 */
  let booted = false, entering = false;
  function onUser(u) {
    if (u && (booted || entering)) return;   // 이미 여는 중이면 한 번만
    if (!u) { signedOut(); return; }
    entering = true;
    enter(u).finally(() => { entering = false; });
  }
  function signedOut() {
    if (booted) {                                // 로그아웃: 처음 화면으로 (다음 사람은 홈에서 시작)
      history.replaceState(null, '', location.pathname + location.search);
      location.reload();
      return;
    }
    Gate.show();
  }
  async function enter(u) {
    Gate.loading('기록을 불러오는 중');
    try {
      await Cloud.enter(u, Gate.pendingName);
    } catch (e) {
      if (e.code === 'signup-closed' && !Cloud.user()) { Gate.show({ kind: 'error', text: Cloud.message(e) }); return; }
      if (e.code === 'blocked' || e.code === 'signup-closed') { Gate.stop(Cloud.message(e)); return; }
      // 인터넷이 없을 때: 이 기기에 사본이 있으면 그것으로 연다
      if (!Store.peek(`${Store.BASE}:u:${u.uid}`)) { Gate.stop(Cloud.message(e), true); return; }
    }
    let prep;
    try { prep = await Sync.prepare(u.uid, Gate.askLegacy); } catch (e) { Gate.stop(Cloud.message(e), true); return; }
    Store.init(u.uid, prep.data);
    Sync.start(u.uid, prep.rev, prep.needPush, prep.base);
    Sync.onStatus(syncText);
    Gate.hide();
    boot();
  }

  function boot() {
    booted = true;
    applyTheme();
    Store.subscribe(() => { applyTheme(); render(); });
    window.addEventListener('hashchange', go);
    if (!location.hash || /^#\/today\b/.test(location.hash)) history.replaceState(null, '', '#/' + HOME);
    go();
    lastDay = Store.todayKey();
    loop();
    if (Store.get().timer.status === 'running') Timer.keepAwake();
  }
  document.addEventListener('DOMContentLoaded', start);

  return { NAME, page, render, applyTheme, logout, current: () => curId };
})();
