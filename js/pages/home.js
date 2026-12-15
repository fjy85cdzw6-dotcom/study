'use strict';
/* 홈(첫 화면): D-day, 오늘 공부, 오늘 할 일, 복습, 이번 주 */
(() => {
  let lastWeek = 0;

  const tile = (k, v) => `<div><div class="tile-k">${k}</div><div class="tile-v">${v}</div></div>`;

  function hero(tk) {
    const d = U.parseKey(tk);
    const exams = Store.upcomingExams();
    const first = exams[0];
    let main;
    if (first) {
      const rest = exams.slice(1, 4);
      main = `<p class="eyebrow">${d.getFullYear()}년 ${U.mdw(tk)}</p>
        <h1 class="hero-dday"><span class="sr">${U.esc(first.name)}까지 </span>${U.dday(U.diffDays(tk, first.date))}</h1>
        <p class="hero-exam">${U.esc(first.name)}<span>${U.mdw(first.date)}</span></p>
        ${rest.length ? `<ul class="hero-more">${rest.map((e) => `<li><b>${U.dday(U.diffDays(tk, e.date))}</b>${U.esc(e.name)}</li>`).join('')}</ul>` : ''}`;
    } else {
      main = `<h1 class="hero-date">${d.getMonth() + 1}월 ${d.getDate()}일 <span>${U.DOW[d.getDay()]}요일</span></h1>
        <p class="hero-hint">시험 일정을 넣으면 이 자리에 D-day가 크게 나옵니다. <a class="text-link" href="#/settings">시험 일정 넣기</a></p>`;
    }
    return `<section class="hero">
      <div class="hero-main">${main}</div>
      <div class="hero-side" data-timer-anchor>${studyBox(tk)}</div>
    </section>`;
  }

  /* 오른쪽 상자: 오늘 공부한 시간과 바로 시작하는 타이머 */
  function studyBox(tk) {
    const s = Store.get();
    if (!s.subjects.length) {
      return `<div class="box-head"><h2 class="box-title">오늘 공부</h2></div>${Comp.firstSubjectForm()}`;
    }
    const st = Store.dayStats(tk);
    const goal = Comp.goalMs();
    return `<div class="box-head">
        <h2 class="box-title">오늘 공부</h2>
        <span class="sec-meta" data-live="goal-meta">${Comp.goalMeta(st.total, goal)}</span>
      </div>
      <div class="stat-big" data-live="total">${U.hmHTML(st.total)}</div>
      ${goal ? `<div class="meter" role="presentation"><i data-live="goal-bar" style="width:${Comp.goalPct(st.total, goal)}%"></i></div>` : '<div style="height:16px"></div>'}
      ${Comp.subjectChips()}
      ${Comp.timerCore({ compact: true })}
      <p class="box-foot">집중 타이머와 타임테이블은 <a class="text-link" href="#/timer">타이머</a> 페이지에 있습니다.</p>`;
  }

  function reviewSec(tk) {
    const s = Store.get();
    const due = Store.dueCards().length;
    const done = s.reviewLog[tk] || 0;
    const body = s.cards.length
      ? `<div class="rv-box">
          <div>
            <div class="stat-label">오늘 볼 카드</div>
            <div class="stat-big">${due}<small>장</small></div>
            ${done ? `<div class="sec-meta">오늘 ${done}번 복습했습니다</div>` : ''}
          </div>
          <a class="btn${due ? ' btn-ink' : ''}" href="#/review">${due ? '복습하러 가기' : '카드 보기'}</a>
        </div>`
      : `<p class="lead">외울 것이나 자주 틀리는 문제를 카드로 만들어 두면, 잊어버릴 때쯤 다시 보여 줍니다.</p>
        <a class="btn" href="#/review">카드 만들기</a>`;
    return `<section class="sec">
      <div class="sec-head"><h2 class="sec-title">복습</h2>${Comp.more('#/review', '카드 전체')}</div>
      ${body}
    </section>`;
  }

  function bySec(tk) {
    if (!Store.get().subjects.length) return '';
    const st = Store.dayStats(tk);
    return `<section class="sec">
      <div class="sec-head"><h2 class="sec-title">오늘 과목별</h2>${Comp.more('#/stats', '기록 전체')}</div>
      <div data-live="by">${Comp.subjectBars(st.by, { empty: Comp.byEmpty })}</div>
    </section>`;
  }

  function weekBody(tk) {
    const a = U.weekStart(tk);
    const vals = Comp.daysOf(a, U.addDays(a, 6));
    const passed = vals.filter((v) => !v.future);
    const total = passed.reduce((n, v) => n + v.total, 0);
    const studied = passed.filter((v) => v.total >= 60000).length;
    return `<div class="tiles">
        ${tile('합계', U.hmHTML(total))}
        ${tile('하루 평균', U.hmHTML(passed.length ? total / passed.length : 0))}
        ${tile('공부한 날', `${studied}<small>/ ${passed.length}일</small>`)}
        ${tile('연속 공부', `${Store.streak()}<small>일</small>`)}
      </div>
      ${Comp.barChart(vals, { goal: Comp.goalMs() })}`;
  }

  function weekSec(tk) {
    const a = U.weekStart(tk);
    return `<section class="sec">
      <div class="sec-head">
        <h2 class="sec-title">이번 주 공부 <span class="week-range">${U.range(a, U.addDays(a, 6))}</span></h2>
        ${Comp.more('#/stats', '기록 자세히')}
      </div>
      <div data-region="week">${weekBody(tk)}</div>
    </section>`;
  }

  function render() {
    const tk = Store.todayKey();
    return `${hero(tk)}
      <div class="home-cols">
        <div><section class="sec s-tasks">${Comp.taskBlock(tk)}</section></div>
        <div>${reviewSec(tk)}${bySec(tk)}</div>
      </div>
      ${weekSec(tk)}`;
  }

  App.page('home', {
    title: '홈',
    render,
    after() { lastWeek = Date.now(); },
    tick(now) {
      // 타이머가 도는 동안 이번 주 그래프를 1분마다 새로 그린다
      if (Store.get().timer.status !== 'running' || now - lastWeek < 60000) return;
      lastWeek = now;
      const r = document.querySelector('[data-region="week"]');
      if (r) r.innerHTML = weekBody(Store.todayKey());
    },
  });
})();
