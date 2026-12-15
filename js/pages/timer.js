'use strict';
/* 타이머 페이지: 과목별로 시간 재기, 오늘 공부량, 타임테이블 */
(() => {
  let lastTable = 0;

  function render() {
    const tk = Store.todayKey();
    const s = Store.get();
    const side = s.subjects.length ? `<button type="button" class="btn" data-act="focus-open">${Icon.expand}크게 보기</button>` : '';
    const head = Comp.pageHead('타이머', '과목을 고르고 시작을 누르세요. 멈추거나 과목을 바꿀 때마다 그때까지의 시간이 기록에 저장됩니다.', side);
    if (!s.subjects.length) {
      return `${head}<section class="sec"><div class="sec-head"><h2 class="sec-title">과목 추가</h2></div>${Comp.firstSubjectForm()}</section>`;
    }
    const st = Store.dayStats(tk);
    const goal = Comp.goalMs();
    return `${head}
      <div class="timer-page">
        <section class="sec" data-timer-anchor aria-label="타이머">
          <div class="sec-head"><h2 class="sec-title">공부할 과목</h2></div>
          ${Comp.subjectChips()}
          ${Comp.timerCore({ mode: true })}
        </section>
        <div>
          <section class="sec">
            <div class="sec-head">
              <h2 class="sec-title">오늘 공부</h2>
              <span class="sec-meta" data-live="goal-meta">${Comp.goalMeta(st.total, goal)}</span>
            </div>
            <div class="stat-big" data-live="total">${U.hmHTML(st.total)}</div>
            ${goal ? `<div class="meter" role="presentation"><i data-live="goal-bar" style="width:${Comp.goalPct(st.total, goal)}%"></i></div>` : '<div style="height:18px"></div>'}
            <div data-live="by">${Comp.subjectBars(st.by, { empty: Comp.byEmpty })}</div>
          </section>
          <section class="sec">
            <div class="sec-head"><h2 class="sec-title">타임테이블</h2><span class="sec-meta">한 칸 10분</span></div>
            <div data-region="tt">${Comp.timetable(tk)}</div>
          </section>
        </div>
      </div>`;
  }

  App.page('timer', {
    title: '타이머',
    render,
    after() { lastTable = Date.now(); },
    tick(now) {
      if (now - lastTable < 30000) return;
      lastTable = now;
      const r = document.querySelector('[data-region="tt"]');
      if (r) r.innerHTML = Comp.timetable(Store.todayKey());
    },
    key(e) {
      if (e.key === ' ' && Store.get().subjects.length) { e.preventDefault(); Timer.toggle(); }
    },
  });
})();
