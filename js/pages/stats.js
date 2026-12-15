'use strict';
/* 기록: 최근 26주 잔디, 주/월 통계, 하루 기록 보기·고치기 */
(() => {
  const HOUR = 3600000;
  const WEEKS = 26;
  let period = 'week';  // 'week' | 'month'
  let anchor = null;    // 보고 있는 기간 안의 날짜 (null = 오늘)
  let sel = null;       // 하루 기록에서 보는 날 (null = 오늘)
  let form = null;      // 기록 추가·고치기 { id, subjectId, start, end }

  const totalOf = (k, tk) => (k === tk ? Store.dayStats(k).total : (Store.buckets().get(k) || { total: 0 }).total);

  function level(t, goal) {
    if (t < 60000) return 0;
    if (!goal) return t < HOUR ? 1 : t < 3 * HOUR ? 2 : t < 5 * HOUR ? 3 : 4;
    const f = t / goal;
    return f < 1 / 3 ? 1 : f < 2 / 3 ? 2 : f < 1 ? 3 : 4;
  }

  /* 최근 26주 잔디 */
  function overview(tk) {
    const goal = Store.get().settings.goalMin * 60000;
    const first = U.addDays(U.weekStart(tk), -(WEEKS - 1) * 7);
    const day = sel || tk;
    let cells = '';
    let months = '';
    let prevMonth = -1;
    for (let w = 0; w < WEEKS; w++) {
      const mon = U.addDays(first, w * 7);
      const m = U.parseKey(mon).getMonth();
      if (m !== prevMonth && w < WEEKS - 1) {
        months += `<span style="left:${(w / WEEKS * 100).toFixed(2)}%">${m + 1}월</span>`;
        prevMonth = m;
      }
      for (let i = 0; i < 7; i++) {
        const k = U.addDays(mon, i);
        if (k > tk) { cells += '<span class="hm-cell future" aria-hidden="true"></span>'; continue; }
        const t = totalOf(k, tk);
        const tip = `${U.md(k)} (${U.dow(k)})  ${t >= 60000 ? U.hm(t) : '기록 없음'}`;
        cells += `<button type="button" class="hm-cell l${level(t, goal)}${k === day ? ' sel' : ''}" data-act="stats-day" data-k="${k}" data-tip="${U.esc(tip)}" aria-label="${U.esc(tip)}"></button>`;
      }
    }
    const all = Store.rangeStats(null, null);
    const streak = Store.streak();
    const legendEnd = goal ? '목표 달성' : '5시간 이상';
    return `<section class="sec">
      <div class="sec-head">
        <h2 class="sec-title">최근 6개월</h2>
        <span class="sec-meta">연속 ${streak}일 · 지금까지 ${U.hm(all.total)}</span>
      </div>
      <div class="hm">
        <div class="hm-months" aria-hidden="true">${months}</div>
        <div class="hm-body">
          <div class="hm-dows" aria-hidden="true"><span>월</span><span></span><span>수</span><span></span><span>금</span><span></span><span></span></div>
          <div class="hm-grid">${cells}</div>
        </div>
        <div class="hm-legend" aria-hidden="true"><span>적음</span><i></i><i style="background:var(--h1)"></i><i style="background:var(--h2)"></i><i style="background:var(--h3)"></i><i style="background:var(--h4)"></i><span>${legendEnd}</span></div>
      </div>
    </section>`;
  }

  function range() {
    const k = anchor || Store.todayKey();
    if (period === 'week') { const a = U.weekStart(k); return [a, U.addDays(a, 6)]; }
    return [U.monthStart(k), U.monthEnd(k)];
  }

  const tile = (k, v) => `<div><div class="tile-k">${k}</div><div class="tile-v">${v}</div></div>`;

  /* 주·월 통계 */
  function periodSection(tk) {
    const [a, b] = range();
    const goal = Store.get().settings.goalMin * 60000;
    const vals = Comp.daysOf(a, b);
    const passed = vals.filter((v) => !v.future).length;
    const total = vals.reduce((n, v) => n + v.total, 0);
    const studied = vals.filter((v) => v.total >= 60000).length;
    const achieved = goal ? vals.filter((v) => v.total >= goal).length : 0;
    const isCurrent = a <= tk && tk <= b;
    const label = period === 'week'
      ? U.range(a, b)
      : `${U.parseKey(a).getFullYear()}년 ${U.parseKey(a).getMonth() + 1}월`;
    const by = Store.rangeStats(a, b).by;
    return `<section class="sec">
      <div class="sec-head period-head">
        <div class="seg" role="group" aria-label="기간 단위">
          <button type="button" class="${period === 'week' ? 'on' : ''}" data-act="stats-period" data-p="week" aria-pressed="${period === 'week'}">주</button>
          <button type="button" class="${period === 'month' ? 'on' : ''}" data-act="stats-period" data-p="month" aria-pressed="${period === 'month'}">월</button>
        </div>
        <div class="pager">
          <button type="button" class="icon-btn" data-act="stats-shift" data-d="-1" aria-label="이전 기간">${Icon.left}</button>
          <span class="pager-label">${label}</span>
          <button type="button" class="icon-btn" data-act="stats-shift" data-d="1" aria-label="다음 기간" ${isCurrent ? 'disabled' : ''}>${Icon.right}</button>
          ${isCurrent ? '' : `<button type="button" class="btn btn-sm" data-act="stats-shift" data-d="0">${period === 'week' ? '이번 주' : '이번 달'}</button>`}
        </div>
      </div>
      <div class="tiles">
        ${tile('합계', U.hmHTML(total))}
        ${tile('하루 평균', passed ? U.hmHTML(total / passed) : '-')}
        ${tile('공부한 날', `${studied}<small>/ ${passed}일</small>`)}
        ${tile('목표 달성', goal ? `${achieved}<small>일</small>` : '-')}
      </div>
      ${Comp.barChart(vals, { goal, sel: sel || tk, act: 'stats-day' })}
      <h3 class="sub-head">과목별</h3>
      ${Comp.subjectBars(by, { pct: true, empty: '이 기간에는 기록이 없습니다.' })}
    </section>`;
  }

  /* 하루 기록 */
  function daySection(tk) {
    const k = sel || tk;
    const st = Store.dayStats(k);
    const list = Store.sessionsOn(k, true);
    const tasks = Store.tasksOn(k);
    const routines = Store.routinesOn(k);
    const taskTotal = tasks.length + routines.length;
    const taskDone = tasks.filter((t) => t.done).length + routines.filter((r) => Store.routineDone(k, r.id)).length;
    return `<section class="sec" id="day-detail">
      <div class="sec-head">
        <div class="pager">
          <button type="button" class="icon-btn" data-act="stats-sel" data-d="-1" aria-label="전날">${Icon.left}</button>
          <h2 class="sec-title">${U.mdw(k)}</h2>
          <button type="button" class="icon-btn" data-act="stats-sel" data-d="1" aria-label="다음 날" ${k >= tk ? 'disabled' : ''}>${Icon.right}</button>
        </div>
        <span class="sec-meta">합계 ${U.hm(st.total)}${taskTotal ? ` · 할 일 ${taskDone}/${taskTotal}` : ''}</span>
      </div>
      <div class="day-detail">
        <div>${Comp.timetable(k)}</div>
        <div>
          ${list.length ? `<ul class="sessions">${list.map(sessionRow).join('')}</ul>` : '<p class="empty">이날은 공부 기록이 없습니다.</p>'}
          ${form ? sessionForm() : (Store.get().subjects.length ? '<button type="button" class="btn btn-sm" data-act="session-new">+ 기록 직접 넣기</button>' : '')}
        </div>
      </div>
    </section>`;
  }

  function sessionRow(x) {
    return `<li class="ss">
      ${Comp.sq(x.subjectId)}
      <span class="ss-name">${U.esc(Store.subjectName(x.subjectId))}</span>
      <span class="ss-time">${U.time(x.start)} ~ ${x.live ? '지금' : U.time(x.end)}</span>
      <span class="ss-dur">${U.dur(x.end - x.start)}</span>
      ${x.live
        ? '<span class="ss-live" title="기록 중"><i class="rec"></i></span>'
        : `<button type="button" class="icon-btn" data-act="session-menu" data-id="${x.id}" aria-label="기록 메뉴">${Icon.more}</button>`}
    </li>`;
  }

  function sessionForm() {
    const subs = Store.get().subjects.filter((s) => !s.hidden || s.id === form.subjectId);
    return `<form class="ss-form" data-form="session-save">
      <div class="ss-form-title">${form.id ? '기록 고치기' : '기록 직접 넣기'}</div>
      <div class="form-row">
        <select class="select" name="subject" aria-label="과목">${subs.map((s) => `<option value="${s.id}"${s.id === form.subjectId ? ' selected' : ''}>${U.esc(s.name)}</option>`).join('')}</select>
        <input class="input" type="time" name="start" value="${form.start}" required aria-label="시작 시각">
        <span>~</span>
        <input class="input" type="time" name="end" value="${form.end}" required aria-label="끝난 시각">
      </div>
      <div class="form-row">
        <button class="btn btn-ink btn-sm">저장</button>
        <button type="button" class="btn btn-sm" data-act="session-cancel">취소</button>
      </div>
    </form>`;
  }

  function render() {
    const tk = Store.todayKey();
    return `${Comp.pageHead('기록', '공부한 시간을 날짜와 과목별로 봅니다. 달력 칸이나 막대를 누르면 그날 기록이 아래에 나옵니다.')}
      ${overview(tk)}
      ${periodSection(tk)}
      ${daySection(tk)}`;
  }

  function showDay(k) {
    sel = k === Store.todayKey() ? null : k;
    form = null;
    App.render();
    const box = document.getElementById('day-detail');
    if (box) {
      const r = box.getBoundingClientRect();
      if (r.top > innerHeight - 120 || r.bottom < 0) box.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  Act.on({
    'stats-period': (el) => { period = el.dataset.p; anchor = null; App.render(); },
    'stats-shift': (el) => {
      const d = +el.dataset.d;
      if (d === 0) anchor = null;
      else if (period === 'week') anchor = U.addDays(U.weekStart(anchor || Store.todayKey()), d * 7);
      else {
        const x = U.parseKey(anchor || Store.todayKey());
        anchor = U.keyOf(new Date(x.getFullYear(), x.getMonth() + d, 1));
      }
      App.render();
    },
    'stats-day': (el) => showDay(el.dataset.k),
    'stats-sel': (el) => {
      const tk = Store.todayKey();
      const k = U.addDays(sel || tk, +el.dataset.d);
      if (k > tk) return;
      sel = k === tk ? null : k;
      form = null;
      App.render();
    },
    'session-new': () => {
      const tk = Store.todayKey();
      const k = sel || tk;
      const tm = Store.get().timer;
      const sid = Store.subject(tm.subjectId) ? tm.subjectId : (Store.visibleSubjects()[0] || Store.get().subjects[0]).id;
      let start = '09:00', end = '10:00';
      if (k === tk) {
        const now = new Date();
        const mins = Math.floor((now.getHours() * 60 + now.getMinutes()) / 5) * 5;
        const from = Math.max(0, mins - 60);
        end = U.pad(Math.floor(mins / 60)) + ':' + U.pad(mins % 60);
        start = U.pad(Math.floor(from / 60)) + ':' + U.pad(from % 60);
      }
      form = { id: null, subjectId: sid, start, end };
      App.render();
    },
    'session-cancel': () => { form = null; App.render(); },
    'session-save': (f) => {
      const k = sel || Store.todayKey();
      const h = Store.get().settings.dayStart;
      const sid = f.elements.subject.value;
      const a = f.elements.start.value, b = f.elements.end.value;
      if (!sid || !a || !b) return;
      const start = U.tsOnDay(k, a, h);
      let end = U.tsOnDay(k, b, h);
      if (end <= start) end += U.DAY;
      if (end - start > 16 * HOUR) { UI.toast('한 번에 16시간이 넘는 기록은 넣을 수 없습니다.'); return; }
      if (start > Date.now()) { UI.toast('아직 오지 않은 시간은 기록할 수 없습니다.'); return; }
      const id = form && form.id;
      form = null;
      Store.update((s) => {
        if (id) {
          const x = s.sessions.find((y) => y.id === id);
          if (x) Object.assign(x, { subjectId: sid, start, end: Math.min(end, Date.now()) });
        } else {
          s.sessions.push({ id: U.uid(), subjectId: sid, start, end: Math.min(end, Date.now()) });
        }
      });
    },
    'session-menu': (el) => {
      const x = Store.get().sessions.find((y) => y.id === el.dataset.id);
      if (!x) return;
      UI.menu(el, [
        { label: '고치기', fn: () => { form = { id: x.id, subjectId: x.subjectId, start: U.time(x.start), end: U.time(x.end) }; App.render(); } },
        '-',
        {
          label: '지우기', danger: true, fn: () => {
            const saved = x;
            Store.update((s) => { s.sessions = s.sessions.filter((y) => y.id !== x.id); });
            UI.undo('기록을 지웠습니다.', () => Store.update((s) => { if (!s.sessions.some((y) => y.id === saved.id)) s.sessions.push(saved); }));
          },
        },
      ]);
    },
  });

  App.page('stats', {
    title: '기록',
    render,
    unmount() { anchor = null; sel = null; form = null; },
  });
})();
