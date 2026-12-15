'use strict';
/* 계획: 한 주 단위 할 일, 밀린 할 일, 반복 할 일 */
(() => {
  let week = null;      // 보고 있는 주의 월요일 (null이면 이번 주)
  let dragId = null;
  const ORDER = [1, 2, 3, 4, 5, 6, 0]; // 월요일부터

  function dayCol(k, tk, exams) {
    const d = U.parseKey(k);
    const tasks = Store.tasksOn(k);
    const routines = Store.routinesOn(k);
    const cls = ['day'];
    if (k === tk) cls.push('is-today');
    if (k < tk) cls.push('is-past');
    return `<div class="${cls.join(' ')}" data-drop="${k}">
      <div class="day-head">
        <span class="day-num">${d.getDate()}</span>
        <span class="day-dow">${U.DOW[d.getDay()]}</span>
        ${k === tk ? '<span class="day-mark">오늘</span>' : ''}
      </div>
      <div class="day-body">
        ${exams.filter((e) => e.date === k).map((e) => `<div class="exam-tag">${U.esc(e.name)}</div>`).join('')}
        ${tasks.length + routines.length ? `<ul class="tasks">${routines.map((r) => Comp.routineItem(r, k)).join('')}${tasks.map((t) => Comp.taskItem(t, { drag: true })).join('')}</ul>` : ''}
        ${Comp.addInput(k, '+ 추가')}
      </div>
    </div>`;
  }

  function routines() {
    const list = Store.get().routines;
    return `<section class="sec">
      <div class="sec-head">
        <h2 class="sec-title">반복 할 일</h2>
        <span class="sec-meta">고른 요일마다 할 일 목록에 저절로 들어갑니다</span>
      </div>
      ${list.length ? `<ul class="rt-list">${list.map((r) => `
        <li class="rt-row">
          <span class="rt-title">${Store.subject(r.subjectId) ? Comp.sq(r.subjectId) : ''}${U.esc(r.title)}</span>
          <span class="dows" role="group" aria-label="${U.esc(r.title)} 요일">${ORDER.map((d) => `<button type="button" class="dow${r.days.includes(d) ? ' on' : ''}" data-act="routine-day" data-id="${r.id}" data-d="${d}" aria-pressed="${r.days.includes(d)}">${U.DOW[d]}</button>`).join('')}</span>
          <button type="button" class="icon-btn" data-act="routine-menu" data-id="${r.id}" aria-label="반복 할 일 메뉴">${Icon.more}</button>
        </li>`).join('')}</ul>` : ''}
      <form class="rt-form" data-form="routine-add">
        <input class="input" name="title" placeholder="예: 영단어 50개 외우기" maxlength="100" autocomplete="off" data-k="routine-new" required aria-label="반복할 일">
        <span class="dows" role="group" aria-label="요일">${ORDER.map((d) => `<label class="dow"><input type="checkbox" name="d" value="${d}" checked><span>${U.DOW[d]}</span></label>`).join('')}</span>
        <button class="btn btn-ink">추가</button>
      </form>
    </section>`;
  }

  function render() {
    const tk = Store.todayKey();
    const thisWeek = U.weekStart(tk);
    const ws = week || thisWeek;
    const days = Array.from({ length: 7 }, (_, i) => U.addDays(ws, i));
    const exams = Store.get().exams;
    const od = Store.overdue();
    const year = U.parseKey(ws).getFullYear();
    const yearLabel = year !== U.parseKey(tk).getFullYear() ? `${year}년 ` : '';
    const pager = `<div class="pager">
        <button type="button" class="icon-btn" data-act="plan-week" data-d="-7" aria-label="지난주">${Icon.left}</button>
        <span class="pager-label">${yearLabel}${U.range(days[0], days[6])}</span>
        <button type="button" class="icon-btn" data-act="plan-week" data-d="7" aria-label="다음 주">${Icon.right}</button>
        ${ws !== thisWeek ? '<button type="button" class="btn btn-sm" data-act="plan-week" data-d="0">이번 주</button>' : ''}
      </div>`;
    return `${Comp.pageHead('계획', '한 주 할 일과 요일마다 반복할 일을 정리합니다. 할 일은 끌어서 다른 날로 옮길 수 있습니다.', pager)}
      ${od.length ? Comp.overdueBox(od, 30) : ''}
      <div class="week">${days.map((k) => dayCol(k, tk, exams)).join('')}</div>
      ${routines()}`;
  }

  /* 끌어서 다른 날로 옮기기 (마우스) */
  function mark(col) {
    document.querySelectorAll('.day.drop-on').forEach((x) => { if (x !== col) x.classList.remove('drop-on'); });
    if (col) col.classList.add('drop-on');
  }
  function onDragStart(e) {
    const li = e.target.closest && e.target.closest('[data-drag]');
    if (!li) return;
    dragId = li.dataset.drag;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', dragId);
    li.classList.add('dragging');
  }
  function onDragOver(e) {
    if (!dragId) return;
    const col = e.target.closest('[data-drop]');
    if (!col) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    mark(col);
  }
  function onDrop(e) {
    if (!dragId) return;
    const col = e.target.closest('[data-drop]');
    if (!col) return;
    e.preventDefault();
    const id = dragId;
    dragId = null;
    mark(null);
    const t = Store.task(id);
    if (t && t.date !== col.dataset.drop) Comp.moveTask(id, col.dataset.drop);
  }
  function onDragEnd() {
    dragId = null;
    mark(null);
    document.querySelectorAll('.task.dragging').forEach((x) => x.classList.remove('dragging'));
  }

  Act.on({
    'plan-week': (el) => {
      const d = +el.dataset.d;
      week = d === 0 ? null : U.addDays(week || U.weekStart(Store.todayKey()), d);
      if (week === U.weekStart(Store.todayKey())) week = null;
      App.render();
    },
    'routine-add': (form) => {
      const input = form.elements.title;
      const title = input.value.trim().slice(0, 100);
      if (!title) return;
      const days = [...form.querySelectorAll('input[name="d"]:checked')].map((x) => +x.value);
      if (!days.length) { UI.toast('요일을 하나 이상 고르세요.'); return; }
      input.value = '';
      Store.update((s) => s.routines.push({
        id: U.uid(), title, subjectId: Store.guessSubject(title), days, from: Store.todayKey(), createdAt: Date.now(),
      }));
    },
    'routine-day': (el) => {
      const r = Store.get().routines.find((x) => x.id === el.dataset.id);
      if (!r) return;
      const d = +el.dataset.d;
      if (r.days.length === 1 && r.days[0] === d) { UI.toast('요일이 하나는 있어야 합니다.'); return; }
      Store.update((s) => {
        const x = s.routines.find((y) => y.id === r.id);
        const i = x.days.indexOf(d);
        if (i >= 0) x.days.splice(i, 1); else x.days.push(d);
      });
    },
    'routine-menu': (el) => {
      const r = Store.get().routines.find((x) => x.id === el.dataset.id);
      if (!r) return;
      const edit = (fn) => Store.update((s) => { const x = s.routines.find((y) => y.id === r.id); if (x) fn(x); });
      UI.menu(el, [
        {
          label: '이름 바꾸기', fn: async () => {
            const v = await UI.prompt({ title: '이름 바꾸기', value: r.title, max: 100, ok: '바꾸기' });
            if (v) edit((x) => { x.title = v.slice(0, 100); });
          },
        },
        { label: '과목 지정', fn: () => Comp.pickSubject(el, r.subjectId, (sid) => edit((x) => { x.subjectId = sid; })) },
        '-',
        {
          label: '지우기', danger: true, fn: () => {
            const saved = r;
            Store.update((s) => { s.routines = s.routines.filter((x) => x.id !== r.id); });
            UI.undo('반복 할 일을 지웠습니다.', () => Store.update((s) => { if (!s.routines.some((x) => x.id === saved.id)) s.routines.push(saved); }));
          },
        },
      ]);
    },
  });

  App.page('plan', {
    title: '계획',
    render,
    mount() {
      const v = document.getElementById('view');
      v.addEventListener('dragstart', onDragStart);
      v.addEventListener('dragover', onDragOver);
      v.addEventListener('drop', onDrop);
      v.addEventListener('dragend', onDragEnd);
    },
    unmount() {
      const v = document.getElementById('view');
      v.removeEventListener('dragstart', onDragStart);
      v.removeEventListener('dragover', onDragOver);
      v.removeEventListener('drop', onDrop);
      v.removeEventListener('dragend', onDragEnd);
      week = null;
    },
  });
})();
