'use strict';
/* 여러 페이지가 함께 쓰는 조각(머리, 타이머, 할 일, 타임테이블, 막대그래프)과 그 동작 */
const Comp = (() => {
  let editingTask = null;
  let addingSubject = false;
  let focusView = null;   // 타이머 크게 보기

  const sq = (id) => `<i class="sq" style="--c:${Store.color(id)}"></i>`;
  const sqc = (c) => `<i class="sq" style="--c:var(--s${c})"></i>`;
  const digits = (s) => s.split('').map((ch) => (ch === ':' ? '<span class="c">:</span>' : `<span class="d">${ch}</span>`)).join('');

  /* ── 페이지 머리와 구역 머리 ── */
  function pageHead(title, desc, side = '') {
    return `<header class="page-head">
      <div>
        <h1 class="page-title">${title}</h1>
        ${desc ? `<p class="page-desc">${desc}</p>` : ''}
      </div>
      ${side ? `<div class="page-side">${side}</div>` : ''}
    </header>`;
  }
  const more = (href, label) => `<a class="more" href="${href}">${label}${Icon.right}</a>`;

  /* ── 오늘 공부량과 목표 ── */
  const goalPct = (total, goal) => (goal ? Math.min(100, Math.floor(total / goal * 100)) : 0);
  const goalMeta = (total, goal) => (goal ? (total >= goal ? `목표 ${U.hm(goal)} 달성` : `목표 ${U.hm(goal)} · ${goalPct(total, goal)}%`) : '');
  const goalMs = () => Store.get().settings.goalMin * 60000;
  const byEmpty = '타이머를 시작하면 과목별 시간이 여기에 쌓입니다.';

  /* ── 타이머 (홈, 타이머 페이지, 크게 보기가 같이 쓴다) ── */
  function firstSubjectForm() {
    return `<p class="lead">공부할 과목을 먼저 추가하세요. 공부 시간이 과목별로 기록됩니다.</p>
      <form class="row-form" data-form="subject-add">
        <input class="input" name="name" placeholder="과목 이름 (예: 수학)" maxlength="20" autocomplete="off" data-k="subject-first" required aria-label="과목 이름">
        <button class="btn btn-ink">추가</button>
      </form>`;
  }

  function subjectChips() {
    const tm = Store.get().timer;
    const list = Store.visibleSubjects().slice();
    const cur = Store.subject(tm.subjectId);
    if (cur && cur.hidden) list.unshift(cur);
    const selId = cur ? cur.id : (list[0] && list[0].id);
    return `<div class="chips" role="group" aria-label="공부할 과목">
      ${list.map((v) => `<button type="button" class="chip${v.id === selId ? ' on' : ''}" data-act="timer-subject" data-id="${v.id}" aria-pressed="${v.id === selId}">${sqc(v.color)}${U.esc(v.name)}</button>`).join('')}
      ${addingSubject
        ? `<form class="chip-form" data-form="subject-chip-add"><input class="input" name="name" placeholder="과목 이름" maxlength="20" autocomplete="off" data-k="subject-chip" data-keydown="subject-chip-key" data-blur="subject-chip-blur" aria-label="새 과목 이름"></form>`
        : '<button type="button" class="chip chip-add" data-act="subject-chip-open">+ 과목</button>'}
    </div>`;
  }

  /* 숫자·상태·버튼. compact: 멈춰 있을 때 숫자를 빼고 시작 버튼만 보인다 */
  function timerCore(opt = {}) {
    const tm = Store.get().timer;
    const isCd = tm.mode === 'countdown';
    const idle = tm.status === 'idle';
    const sub = Store.subject(tm.subjectId);
    let status;
    if (tm.status === 'running') status = '<i class="rec" aria-hidden="true"></i>기록 중';
    else if (tm.status === 'paused') status = '일시정지';
    else status = isCd ? `${Math.round(tm.target / 60000)}분 집중 타이머` : '스톱워치';
    const showClock = !(opt.compact && idle);
    return `
      ${showClock ? `<div class="timer-display" data-live="clock" aria-hidden="true">${digits(U.clock(Timer.shown()))}</div>` : ''}
      ${showClock && isCd ? `<div class="timer-progress"><i data-live="cd" style="width:${Timer.progress().toFixed(2)}%"></i></div>` : ''}
      <div class="timer-status">${status}${sub ? ` · ${U.esc(sub.name)}` : ''}</div>
      <div class="timer-actions">
        ${idle ? '<button type="button" class="btn btn-ink btn-lg" data-act="timer-start">시작</button>' : ''}
        ${tm.status === 'running' ? '<button type="button" class="btn btn-lg" data-act="timer-pause">일시정지</button>' : ''}
        ${tm.status === 'paused' ? '<button type="button" class="btn btn-ink btn-lg" data-act="timer-resume">계속</button>' : ''}
        ${!idle ? '<button type="button" class="btn btn-lg" data-act="timer-finish">종료</button>' : ''}
      </div>
      ${opt.mode && idle ? modeControls(tm) : ''}`;
  }

  function modeControls(tm) {
    const isCd = tm.mode === 'countdown';
    const min = Math.round(tm.target / 60000);
    return `<div class="timer-mode">
      <div class="seg" role="group" aria-label="타이머 방식">
        <button type="button" class="${isCd ? '' : 'on'}" data-act="timer-mode" data-mode="stopwatch" aria-pressed="${!isCd}">스톱워치</button>
        <button type="button" class="${isCd ? 'on' : ''}" data-act="timer-mode" data-mode="countdown" aria-pressed="${isCd}">집중 타이머</button>
      </div>
      ${isCd ? `<div class="mins">
        ${[25, 50, 90].map((m) => `<button type="button" class="btn btn-sm${m === min ? ' on' : ''}" data-act="timer-target" data-min="${m}">${m}분</button>`).join('')}
        <label class="min-field"><input class="input input-sm" type="number" inputmode="numeric" min="1" max="600" value="${min}" data-change="timer-target-input" aria-label="집중 시간(분)">분</label>
      </div>` : ''}
    </div>`;
  }

  /* 크게 보기 */
  function openFocus() {
    if (focusView || !Store.get().subjects.length) return;
    const el = document.createElement('div');
    el.className = 'focus';
    el.tabIndex = -1;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', '타이머 크게 보기');
    document.getElementById('layer').appendChild(el);
    focusView = { el, dismiss: closeFocus, fs: false };
    UI.push(focusView);
    renderFocus();
    el.focus();
    const root = document.documentElement;
    if (root.requestFullscreen && !document.fullscreenElement) {
      root.requestFullscreen().then(() => { if (focusView) focusView.fs = true; }).catch(() => {});
    }
  }
  function closeFocus() {
    if (!focusView) return;
    const v = focusView;
    focusView = null;
    UI.pop(v);
    v.el.remove();
    if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
  }
  function renderFocus() {
    const tm = Store.get().timer;
    const sub = Store.subject(tm.subjectId);
    const total = Store.dayStats(Store.todayKey()).total;
    focusView.el.innerHTML = `
      <button type="button" class="btn btn-text focus-close" data-act="focus-close">${Icon.close}닫기</button>
      <div class="focus-inner">
        <div class="focus-sub">${sub ? `${sqc(sub.color)}${U.esc(sub.name)}` : ''}</div>
        ${timerCore({ mode: true })}
        <div class="focus-total">오늘 합계 <span data-live="focus-total">${U.hm(total)}</span></div>
      </div>
      <div class="focus-hint">Space 시작 · 일시정지 &nbsp;/&nbsp; Esc 닫기</div>`;
  }
  const focusRefresh = () => { if (focusView) renderFocus(); };
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && focusView && focusView.fs) closeFocus();
  });
  /* 크게 보기 중에는 어느 페이지에서든 Space로 시작·일시정지 */
  document.addEventListener('keydown', (e) => {
    if (!focusView || e.key !== ' ' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^(BUTTON|INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
    e.preventDefault();
    e.stopPropagation();
    Timer.toggle();
  }, true);

  /* 매초: 화면에 있는 숫자들만 바꾼다 */
  function setLive(name, v, fn) {
    document.querySelectorAll(`[data-live="${name}"]`).forEach((el) => {
      if (el.dataset.v !== v) { el.dataset.v = v; fn(el); }
    });
  }
  function liveTick(now) {
    const shown = U.clock(Timer.shown(now));
    setLive('clock', shown, (el) => { el.innerHTML = digits(shown); });
    const p = Timer.progress(now).toFixed(2) + '%';
    document.querySelectorAll('[data-live="cd"]').forEach((el) => { el.style.width = p; });
    if (!document.querySelector('[data-live="total"], [data-live="by"], [data-live="goal-meta"], [data-live="focus-total"]')) return;
    const st = Store.dayStats(Store.todayKey(), now);
    const goal = goalMs();
    const minute = String(Math.floor(st.total / 60000));
    setLive('total', minute, (el) => { el.innerHTML = U.hmHTML(st.total); });
    setLive('goal-meta', minute + '/' + goal, (el) => { el.textContent = goalMeta(st.total, goal); });
    setLive('goal-bar', minute + '/' + goal, (el) => { el.style.width = goalPct(st.total, goal) + '%'; });
    setLive('focus-total', minute, (el) => { el.textContent = U.hm(st.total); });
    const byKey = Object.entries(st.by).map(([id, ms]) => id + ':' + Math.floor(ms / 60000)).join(',');
    setLive('by', byKey, (el) => { el.innerHTML = subjectBars(st.by, { empty: byEmpty }); });
  }

  /* ── 할 일 ── */
  function taskItem(t, opt = {}) {
    if (editingTask === t.id) {
      return `<li class="task editing">
        <input type="checkbox" class="check" ${t.done ? 'checked' : ''} disabled tabindex="-1" aria-hidden="true">
        <input class="line-input task-edit" value="${U.esc(t.title)}" maxlength="200" autocomplete="off"
          data-k="task-edit" data-id="${t.id}" data-keydown="task-edit-key" data-blur="task-edit-save" aria-label="할 일 고치기">
      </li>`;
    }
    const sub = Store.subject(t.subjectId);
    const meta = [];
    if (sub) meta.push(`<span class="tm-sub">${sqc(sub.color)}${U.esc(sub.name)}</span>`);
    if (opt.showDate) meta.push(`<span>${U.dot(t.date)} (${U.dow(t.date)})</span>`);
    return `<li class="task${t.done ? ' done' : ''}"${opt.drag ? ` draggable="true" data-drag="${t.id}"` : ''}>
      <input type="checkbox" class="check" ${t.done ? 'checked' : ''} data-change="task-toggle" data-id="${t.id}" aria-label="${U.esc(t.title)} 완료">
      <div class="task-body">
        <div class="task-title">${U.esc(t.title)}</div>
        ${meta.length ? `<div class="task-meta">${meta.join('')}</div>` : ''}
      </div>
      ${opt.moveToday ? `<button type="button" class="btn btn-sm" data-act="task-today" data-id="${t.id}">오늘로</button>` : ''}
      <button type="button" class="icon-btn" data-act="task-menu" data-id="${t.id}" aria-label="할 일 메뉴">${Icon.more}</button>
    </li>`;
  }

  function routineItem(r, k) {
    const done = Store.routineDone(k, r.id);
    const sub = Store.subject(r.subjectId);
    return `<li class="task routine${done ? ' done' : ''}">
      <input type="checkbox" class="check" ${done ? 'checked' : ''} data-change="routine-toggle" data-id="${r.id}" data-date="${k}" aria-label="${U.esc(r.title)} 완료">
      <div class="task-body">
        <div class="task-title">${U.esc(r.title)}</div>
        <div class="task-meta"><span class="tag">반복</span>${sub ? `<span class="tm-sub">${sqc(sub.color)}${U.esc(sub.name)}</span>` : ''}</div>
      </div>
    </li>`;
  }

  function addInput(k, placeholder) {
    return `<form class="task-add" data-form="task-add" data-date="${k}">
      <input class="line-input" name="title" placeholder="${U.esc(placeholder)}" maxlength="200" autocomplete="off" enterkeyhint="done"
        data-k="task-new-${k}" aria-label="${U.md(k)} 할 일 추가">
    </form>`;
  }

  /* 홈의 오늘 할 일 구역 */
  function taskBlock(k) {
    const tasks = Store.tasksOn(k);
    const routines = Store.routinesOn(k);
    const total = tasks.length + routines.length;
    const done = tasks.filter((t) => t.done).length + routines.filter((r) => Store.routineDone(k, r.id)).length;
    const first = Store.visibleSubjects()[0];
    const od = Store.overdue();
    return `
      <div class="sec-head">
        <h2 class="sec-title">오늘 할 일</h2>
        <div class="sec-head-r">
          <span class="sec-meta task-progress">${total ? `${done} / ${total} 완료` : ''}</span>
          ${more('#/plan', '한 주 계획')}
        </div>
      </div>
      ${total ? `<ul class="tasks">${routines.map((r) => routineItem(r, k)).join('')}${tasks.map((t) => taskItem(t)).join('')}</ul>` : ''}
      ${addInput(k, first ? `할 일 추가 · 예) ${first.name} 3단원 문제 풀기` : '할 일 추가')}
      ${od.length ? overdueBox(od, 5) : ''}`;
  }

  function overdueBox(od, max) {
    const list = od.slice(0, max);
    return `<div class="overdue">
      <div class="overdue-head"><b>밀린 할 일 ${od.length}개</b><button type="button" class="btn btn-sm" data-act="overdue-all">모두 오늘로</button></div>
      <ul class="tasks">${list.map((t) => taskItem(t, { showDate: true, moveToday: true })).join('')}</ul>
      ${od.length > list.length ? `<p class="note">나머지 ${od.length - list.length}개는 계획 페이지에 있습니다.</p>` : ''}
    </div>`;
  }

  function moveTask(id, date) {
    Store.update((s) => { const t = s.tasks.find((x) => x.id === id); if (t) t.date = date; });
  }
  function deleteTask(id) {
    const saved = Store.task(id);
    if (!saved) return;
    Store.update((s) => { s.tasks = s.tasks.filter((x) => x.id !== id); });
    UI.undo('할 일을 지웠습니다.', () => Store.update((s) => { if (!s.tasks.some((x) => x.id === id)) s.tasks.push(saved); }));
  }
  function startEdit(id) {
    editingTask = id;
    App.render();
    const input = document.querySelector('.task-edit');
    if (input) { input.focus(); input.setSelectionRange(input.value.length, input.value.length); }
  }
  function saveEdit(el) {
    const id = el.dataset.id;
    if (editingTask !== id) return;
    editingTask = null;
    const title = el.value.trim().slice(0, 200);
    const t = Store.task(id);
    if (title && t && t.title !== title) Store.update((s) => { const x = s.tasks.find((y) => y.id === id); if (x) x.title = title; });
    else App.render();
  }

  /* 과목 고르기 메뉴 */
  function pickSubject(anchor, current, cb) {
    UI.menu(anchor, [
      { html: '<i class="sq" style="--c:var(--s-none)"></i>과목 없음', on: !current, fn: () => cb(null) },
      ...Store.visibleSubjects().map((s) => ({ html: `${sqc(s.color)}${U.esc(s.name)}`, on: s.id === current, fn: () => cb(s.id) })),
    ]);
  }

  /* ── 과목 ── */
  let persistAsked = false;
  function addSubject(raw) {
    const name = String(raw || '').trim().slice(0, 20);
    if (!name) return null;
    const s = Store.get();
    if (s.subjects.some((x) => x.name === name)) { UI.toast('같은 이름의 과목이 이미 있습니다.'); return null; }
    // 아직 안 쓴 색을 정해진 순서대로 쓴다
    const used = new Set(s.subjects.map((x) => x.color));
    let color = s.subjects.length % 8;
    for (let i = 0; i < 8; i++) if (!used.has(i)) { color = i; break; }
    const id = U.uid();
    Store.update((st) => {
      st.subjects.push({ id, name, color, hidden: false });
      if (!st.subjects.some((x) => x.id === st.timer.subjectId)) st.timer.subjectId = id;
    });
    // 브라우저가 저장 공간이 부족할 때 기록을 임의로 지우지 않도록 요청한다
    if (!persistAsked && navigator.storage && navigator.storage.persist) {
      persistAsked = true;
      navigator.storage.persisted().then((p) => p || navigator.storage.persist()).catch(() => {});
    }
    return id;
  }

  /* ── 타임테이블 (10분 칸) ── */
  function timetable(k) {
    const h0 = Store.get().settings.dayStart;
    const base = U.parseKey(k);
    const now = Date.now();
    const list = Store.sessionsOn(k, true);
    let rows = '';
    for (let i = 0; i < 24; i++) {
      const rs = new Date(base.getFullYear(), base.getMonth(), base.getDate(), h0 + i).getTime();
      const re = new Date(base.getFullYear(), base.getMonth(), base.getDate(), h0 + i + 1).getTime();
      const span = re - rs;
      let bars = '';
      for (const s of list) {
        const a = Math.max(s.start, rs), b = Math.min(s.end, re);
        if (b <= a) continue;
        const tip = `${Store.subjectName(s.subjectId)}  ${U.time(s.start)} ~ ${s.live ? '지금' : U.time(s.end)} (${U.dur(s.end - s.start)})`;
        bars += `<i class="tt-bar" style="left:${((a - rs) / span * 100).toFixed(3)}%;--w:${((b - a) / span * 100).toFixed(3)}%;--c:${Store.color(s.subjectId)}" data-tip="${U.esc(tip)}"></i>`;
      }
      if (now >= rs && now < re) bars += `<i class="tt-now" style="left:${((now - rs) / span * 100).toFixed(3)}%"></i>`;
      rows += `<div class="tt-row"><span class="tt-h">${(h0 + i) % 24}</span><div class="tt-cells">${bars}</div></div>`;
    }
    return `<div class="tt" role="img" aria-label="${U.esc(U.md(k))} 공부한 시간대">${rows}</div>`;
  }

  /* ── 과목별 막대 ── */
  function subjectBars(by, opt = {}) {
    const order = Store.get().subjects.map((s) => s.id);
    const rows = Object.entries(by).filter(([, v]) => v > 0)
      .sort((a, b) => b[1] - a[1] || order.indexOf(a[0]) - order.indexOf(b[0]));
    if (!rows.length) return `<p class="empty">${opt.empty || '아직 기록이 없습니다.'}</p>`;
    const max = rows[0][1];
    const total = rows.reduce((n, [, v]) => n + v, 0);
    return `<div class="hbars">${rows.map(([id, v]) => `
      <div class="hbar">
        <span class="hbar-name">${sq(id)}<span>${U.esc(Store.subjectName(id))}</span></span>
        <span class="hbar-track"><i style="width:${(v / max * 100).toFixed(2)}%;--c:${Store.color(id)}"></i></span>
        <span class="hbar-val">${U.hmShort(v)}${opt.pct ? `<small>${Math.round(v / total * 100)}%</small>` : ''}</span>
      </div>`).join('')}</div>`;
  }

  /* ── 날짜별 공부 시간 막대 (과목별로 쌓음) ──
     opt.sel: 강조할 날, opt.act: 막대를 눌렀을 때 동작 (없으면 누를 수 없는 막대) */
  function barChart(vals, opt = {}) {
    const HOUR = 3600000;
    const goal = opt.goal || 0;
    const tk = Store.todayKey();
    const max = Math.max(goal, HOUR, ...vals.map((v) => v.total));
    const maxH = max / HOUR;
    const step = maxH <= 4 ? 1 : maxH <= 8 ? 2 : maxH <= 16 ? 4 : 6;
    const top = Math.ceil(maxH / step) * step * HOUR;
    const order = Store.get().subjects.map((s) => s.id);
    const idx = (id) => { const i = order.indexOf(id); return i < 0 ? 999 : i; };

    let grid = '';
    for (let h = step; h * HOUR <= top; h += step) {
      grid += `<div class="bc-gl" style="bottom:${(h * HOUR / top * 100).toFixed(2)}%"><span>${h}시간</span></div>`;
    }
    const goalLine = goal ? `<div class="bc-goal" style="bottom:${(goal / top * 100).toFixed(2)}%"><span>목표 ${U.hm(goal)}</span></div>` : '';

    const present = new Set();
    const cols = vals.map((v) => {
      const segs = Object.entries(v.by).filter(([, t]) => t > 0).sort((x, y) => idx(x[0]) - idx(y[0]));
      segs.forEach(([id]) => present.add(id));
      const tip = `${U.md(v.k)} (${U.dow(v.k)})  ${v.total >= 60000 ? U.hm(v.total) : '기록 없음'}`
        + segs.map(([id, t]) => `\n${Store.subjectName(id)}  ${U.hm(t)}`).join('');
      const stack = segs.slice().reverse().map(([id, t]) => `<i style="flex-grow:${t};--c:${Store.color(id)}"></i>`).join('');
      const bar = `<span class="bc-stack" style="height:${(v.total / top * 100).toFixed(2)}%">${stack}</span>`;
      const cls = `bc-col${v.k === opt.sel ? ' sel' : ''}`;
      if (opt.act) {
        return `<button type="button" class="${cls}" data-act="${opt.act}" data-k="${v.k}" ${v.future ? 'disabled' : `data-tip="${U.esc(tip)}"`} aria-label="${U.esc(tip)}">${bar}</button>`;
      }
      return `<span class="${cls}" ${v.future ? '' : `data-tip="${U.esc(tip)}"`}>${bar}</span>`;
    }).join('');

    const legendIds = [...present].sort((x, y) => idx(x) - idx(y));
    const legend = legendIds.length >= 2
      ? `<div class="bc-legend">${legendIds.map((id) => `<span>${sq(id)}${U.esc(Store.subjectName(id))}</span>`).join('')}</div>`
      : '';
    const isWeek = vals.length <= 7;
    const xs = vals.map((v) => {
      const d = U.parseKey(v.k);
      const minor = !isWeek && d.getDate() !== 1 && d.getDate() % 5 !== 0;
      const cls = [minor ? 'minor' : '', v.k === tk ? 'today' : ''].filter(Boolean).join(' ');
      const lab = isWeek ? U.DOW[d.getDay()] : d.getDate();
      const sub = isWeek ? `<small>${v.future ? '' : v.total >= 60000 ? U.hmShort(v.total) : '-'}</small>` : '';
      return `<span${cls ? ` class="${cls}"` : ''}>${lab}${sub}</span>`;
    }).join('');
    const summary = vals.filter((v) => !v.future).map((v) => `${U.md(v.k)} ${v.total >= 60000 ? U.hm(v.total) : '기록 없음'}`).join(', ');

    return `<div class="bc" style="--n:${vals.length}"${opt.act ? '' : ` role="img" aria-label="${U.esc(summary)}"`}>
      ${legend}
      <div class="bc-plot">
        ${grid}
        ${goalLine}
        <div class="bc-cols">${cols}</div>
      </div>
      <div class="bc-x${isWeek ? '' : ' month'}" aria-hidden="true">${xs}</div>
    </div>`;
  }

  /* 기간 안의 날짜별 공부량 (오늘 이후는 future) */
  function daysOf(a, b) {
    const tk = Store.todayKey();
    const out = [];
    for (let k = a; k <= b; k = U.addDays(k, 1)) out.push(k > tk ? { k, total: 0, by: {}, future: true } : { k, ...Store.dayStats(k) });
    return out;
  }

  /* ── 동작 ── */
  Act.on({
    'subject-add': (form) => {
      const input = form.elements.name;
      const id = addSubject(input.value);
      if (id) input.value = '';
    },

    'task-add': (form) => {
      const input = form.elements.title;
      const title = input.value.trim().slice(0, 200);
      if (!title) return;
      input.value = '';
      Store.update((s) => s.tasks.push({
        id: U.uid(), date: form.dataset.date, title, subjectId: Store.guessSubject(title), done: false, createdAt: Date.now(),
      }));
    },
    'task-toggle': (el) => Store.update((s) => {
      const t = s.tasks.find((x) => x.id === el.dataset.id);
      if (t) t.done = el.checked;
    }),
    'task-today': (el) => moveTask(el.dataset.id, Store.todayKey()),
    'overdue-all': () => {
      const tk = Store.todayKey();
      Store.update((s) => s.tasks.forEach((t) => { if (!t.done && t.date < tk) t.date = tk; }));
    },
    'task-menu': (el) => {
      const t = Store.task(el.dataset.id);
      if (!t) return;
      const tk = Store.todayKey();
      const items = [
        { label: '고치기', fn: () => startEdit(t.id) },
        { label: '과목 지정', fn: () => pickSubject(el, t.subjectId, (sid) => Store.update((s) => { const x = s.tasks.find((y) => y.id === t.id); if (x) x.subjectId = sid; })) },
        '-',
      ];
      if (t.date !== tk) items.push({ label: '오늘로 옮기기', fn: () => moveTask(t.id, tk) });
      items.push({ label: '다음 날로 미루기', fn: () => moveTask(t.id, U.addDays(t.date, 1)) });
      items.push({
        label: '날짜 바꾸기', fn: async () => {
          const d = await UI.prompt({ title: '날짜 바꾸기', type: 'date', value: t.date, ok: '옮기기' });
          if (d) moveTask(t.id, d);
        },
      });
      items.push('-', { label: '지우기', danger: true, fn: () => deleteTask(t.id) });
      UI.menu(el, items);
    },
    'task-edit-key': (el, e) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Enter') { e.preventDefault(); saveEdit(el); return true; }
      if (e.key === 'Escape') { e.preventDefault(); editingTask = null; App.render(); return true; }
    },
    'task-edit-save': (el) => saveEdit(el),

    'routine-toggle': (el) => Store.update((s) => {
      const k = el.dataset.date, id = el.dataset.id;
      const arr = s.routineDone[k] || (s.routineDone[k] = []);
      const i = arr.indexOf(id);
      if (el.checked && i < 0) arr.push(id);
      if (!el.checked && i >= 0) arr.splice(i, 1);
      if (!arr.length) delete s.routineDone[k];
    }),

    'timer-start': () => Timer.start(),
    'timer-pause': () => Timer.pause(),
    'timer-resume': () => Timer.resume(),
    'timer-finish': () => Timer.finish(),
    'timer-subject': (el) => Timer.setSubject(el.dataset.id),
    'timer-mode': (el) => Timer.setMode(el.dataset.mode),
    'timer-target': (el) => Timer.setTarget(+el.dataset.min),
    'timer-target-input': (el) => Timer.setTarget(+el.value),

    'focus-open': openFocus,
    'focus-close': closeFocus,

    /* 타이머 옆에서 바로 과목 추가 */
    'subject-chip-open': () => {
      addingSubject = true;
      App.render();
      const input = document.querySelector('[data-k="subject-chip"]');
      if (input) input.focus();
    },
    'subject-chip-add': (form) => {
      const input = form.elements.name;
      addingSubject = false;
      if (!input.value.trim()) { App.render(); return; }
      const id = addSubject(input.value);
      if (id && Store.get().timer.status === 'idle') Timer.setSubject(id);
      if (!id) App.render();
    },
    'subject-chip-key': (el, e) => {
      if (e.key === 'Escape') { e.preventDefault(); addingSubject = false; App.render(); return true; }
    },
    'subject-chip-blur': (el) => {
      // 비워 둔 채 다른 곳을 누르면 입력칸만 조용히 접는다 (다른 버튼 클릭을 방해하지 않게 그 부분만 바꾼다)
      if (el.value.trim() || !addingSubject) return;
      addingSubject = false;
      const form = el.closest('form');
      if (form) form.outerHTML = '<button type="button" class="chip chip-add" data-act="subject-chip-open">+ 과목</button>';
    },
  });

  return {
    sq, sqc, digits, pageHead, more,
    goalPct, goalMeta, goalMs, byEmpty,
    firstSubjectForm, subjectChips, timerCore, focusRefresh, liveTick,
    taskItem, routineItem, addInput, taskBlock, overdueBox, moveTask, deleteTask, pickSubject, addSubject,
    timetable, subjectBars, barChart, daysOf,
    resetDrafts: () => { addingSubject = false; },
  };
})();
