'use strict';
/* 설정: 과목, 시험 일정, 목표, 타이머, 화면, 백업 */
(() => {
  const COLOR_NAMES = ['파랑', '주황', '청록', '노랑', '분홍', '초록', '보라', '빨강'];

  function subjectsSec(s) {
    const totals = {};
    for (const [, b] of Store.buckets()) for (const id in b.by) totals[id] = (totals[id] || 0) + b.by[id];
    const last = s.subjects.length - 1;
    return `<section class="sec">
      <div class="sec-head"><h2 class="sec-title">과목</h2><span class="sec-meta">이 순서대로 타이머와 목록에 나옵니다</span></div>
      ${s.subjects.length ? `<ul class="subj-list">${s.subjects.map((x, i) => `
        <li class="subj-row${x.hidden ? ' is-hidden' : ''}">
          <button type="button" class="swatch" style="--c:var(--s${x.color})" data-act="subj-color" data-id="${x.id}" aria-label="${U.esc(x.name)} 색 바꾸기 (지금 ${COLOR_NAMES[x.color]})"></button>
          <input class="input subj-name" value="${U.esc(x.name)}" maxlength="20" autocomplete="off" data-change="subj-rename" data-id="${x.id}" aria-label="과목 이름">
          <span class="subj-total">${totals[x.id] ? `누적 ${U.hm(totals[x.id])}` : ''}</span>
          <span class="subj-ctrl">
            <button type="button" class="icon-btn" data-act="subj-move" data-id="${x.id}" data-d="-1" data-k="mv-${x.id}-up" aria-label="위로" ${i === 0 ? 'disabled' : ''}>${Icon.up}</button>
            <button type="button" class="icon-btn" data-act="subj-move" data-id="${x.id}" data-d="1" data-k="mv-${x.id}-down" aria-label="아래로" ${i === last ? 'disabled' : ''}>${Icon.down}</button>
            <button type="button" class="btn btn-sm btn-text" data-act="subj-hide" data-id="${x.id}">${x.hidden ? '다시 보이기' : '숨기기'}</button>
            <button type="button" class="btn btn-sm btn-text danger" data-act="subj-del" data-id="${x.id}">지우기</button>
          </span>
        </li>`).join('')}</ul>` : ''}
      <form class="row-form" data-form="subject-add">
        <input class="input" name="name" placeholder="새 과목 이름" maxlength="20" autocomplete="off" data-k="subject-new" required aria-label="새 과목 이름">
        <button class="btn btn-ink">추가</button>
      </form>
      <p class="note">숨긴 과목은 타이머와 목록에서 빠지지만, 지난 기록은 그대로 남습니다.</p>
    </section>`;
  }

  function examsSec(s) {
    const tk = Store.todayKey();
    const list = s.exams.slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    return `<section class="sec">
      <div class="sec-head"><h2 class="sec-title">시험 일정</h2><span class="sec-meta">가장 가까운 시험이 홈 첫 화면에 D-day로 크게 나옵니다</span></div>
      ${list.length ? `<ul class="exam-list">${list.map((e) => {
        const n = U.diffDays(tk, e.date);
        return `<li class="exam-row${n < 0 ? ' past' : ''}">
          <b class="exam-d">${U.dday(n)}</b>
          <span>${U.esc(e.name)}</span>
          <span class="exam-date">${U.ymd(e.date)}</span>
          <button type="button" class="btn btn-sm btn-text danger" data-act="exam-del" data-id="${e.id}">지우기</button>
        </li>`;
      }).join('')}</ul>` : ''}
      <form class="row-form" data-form="exam-add">
        <input class="input" name="name" placeholder="시험 이름 (예: 기말고사)" maxlength="30" autocomplete="off" data-k="exam-name" required aria-label="시험 이름">
        <input class="input" type="date" name="date" data-k="exam-date" required aria-label="시험 날짜">
        <button class="btn btn-ink">추가</button>
      </form>
    </section>`;
  }

  function goalSec(st) {
    const h = Math.floor(st.goalMin / 60), m = st.goalMin % 60;
    return `<section class="sec">
      <div class="sec-head"><h2 class="sec-title">목표와 하루 기준</h2></div>
      <div class="set-row">
        <div class="set-label"><b>하루 목표 공부 시간</b><span>홈의 진행 막대와 기록 그래프의 목표선에 쓰입니다. 0으로 두면 목표 없이 씁니다</span></div>
        <div class="set-ctrl">
          <input class="input num" type="number" inputmode="numeric" min="0" max="20" value="${h}" data-change="goal" data-part="h" aria-label="목표 시간">시간
          <input class="input num" type="number" inputmode="numeric" min="0" max="59" step="10" value="${m}" data-change="goal" data-part="m" aria-label="목표 분">분
        </div>
      </div>
      <div class="set-row">
        <div class="set-label"><b>하루가 바뀌는 시각</b><span>새벽까지 공부하는 날이 많다면 늦게 잡으세요. 그 전까지는 전날로 기록됩니다</span></div>
        <div class="set-ctrl">
          <select class="select" data-change="day-start" aria-label="하루가 바뀌는 시각">
            ${[0, 1, 2, 3, 4, 5, 6].map((v) => `<option value="${v}"${st.dayStart === v ? ' selected' : ''}>${v === 0 ? '자정 (0시)' : `새벽 ${v}시`}</option>`).join('')}
          </select>
        </div>
      </div>
    </section>`;
  }

  function toggleRow(key, label, desc, on, disabled) {
    return `<label class="set-row">
      <span class="set-label"><b>${label}</b><span>${desc}</span></span>
      <input type="checkbox" class="switch" data-change="set-toggle" data-key="${key}" ${on ? 'checked' : ''} ${disabled ? 'disabled' : ''}>
    </label>`;
  }

  function timerSec(st) {
    const canNotify = 'Notification' in window;
    const perm = canNotify ? Notification.permission : 'unsupported';
    const canWake = 'wakeLock' in navigator;
    let notifyDesc = '이 브라우저는 알림을 지원하지 않습니다';
    if (canNotify) notifyDesc = perm === 'denied' ? '브라우저에서 알림이 막혀 있습니다. 주소창 왼쪽의 사이트 설정에서 허용하세요' : '다른 탭이나 앱을 보고 있을 때도 끝났다고 알려 줍니다';
    return `<section class="sec">
      <div class="sec-head"><h2 class="sec-title">타이머</h2></div>
      ${toggleRow('sound', '집중 타이머 종료음', '정해 둔 시간이 끝나면 짧게 소리를 냅니다', st.sound)}
      ${toggleRow('notify', '브라우저 알림', notifyDesc, st.notify && perm === 'granted', !canNotify || perm === 'denied')}
      ${toggleRow('wakeLock', '도는 동안 화면 켜 두기', canWake ? '휴대폰을 책상에 세워 두고 쓸 때 화면이 꺼지지 않습니다' : '이 브라우저는 지원하지 않습니다', st.wakeLock && canWake, !canWake)}
    </section>`;
  }

  function themeSec(st) {
    const opts = [['system', '기기 설정'], ['light', '밝게'], ['dark', '어둡게']];
    return `<section class="sec">
      <div class="sec-head"><h2 class="sec-title">화면</h2></div>
      <div class="set-row">
        <div class="set-label"><b>테마</b><span>기기 설정을 고르면 기기의 밝은·어두운 모드를 따라갑니다</span></div>
        <div class="set-ctrl"><div class="seg" role="group" aria-label="테마">${opts.map(([v, l]) => `<button type="button" class="${st.theme === v ? 'on' : ''}" data-act="set-theme" data-v="${v}" aria-pressed="${st.theme === v}">${l}</button>`).join('')}</div></div>
      </div>
    </section>`;
  }

  /* 계정: 이름, 로그인 방법, 로그아웃, 비밀번호 바꾸기, 계정 삭제 */
  function accountSec() {
    const u = Cloud.user();
    if (!u) return '';
    const name = (Cloud.profile && Cloud.profile.name) || u.displayName || '';
    const google = Cloud.provider() === 'google.com';
    return `<section class="sec">
      <div class="sec-head"><h2 class="sec-title">계정</h2><span class="sec-meta sync-state" data-sync></span></div>
      <div class="set-row acct-row">
        <div class="set-label"><b>이름</b><span>관리자의 회원 목록에 보이는 이름입니다</span></div>
        <div class="set-ctrl"><input class="input acct-name" value="${U.esc(name)}" maxlength="20" autocomplete="nickname" data-change="acct-name" aria-label="이름"></div>
      </div>
      <div class="set-row acct-row">
        <div class="set-label"><b>${google ? 'Google 계정으로 로그인' : '이메일로 로그인'}</b><span>${U.esc(u.email || '')}</span></div>
        <div class="set-ctrl">${google ? '' : '<button type="button" class="btn btn-sm" data-act="acct-reset">비밀번호 바꾸기</button>'}<button type="button" class="btn btn-sm" data-act="acct-logout">로그아웃</button></div>
      </div>
      ${Cloud.isAdmin() ? `<div class="set-row">
        <div class="set-label"><b>관리자</b><span>회원 목록과 새 가입 받기를 관리합니다</span></div>
        <div class="set-ctrl"><a class="btn btn-sm" href="#/admin">관리자 페이지</a></div>
      </div>` : ''}
      <div class="set-row">
        <div class="set-label"><b>계정 번호</b><span class="uid">${U.esc(u.uid)}</span></div>
        <div class="set-ctrl"><button type="button" class="btn btn-sm btn-text" data-act="acct-copy-uid">복사</button></div>
      </div>
      <div class="danger-zone"><button type="button" class="btn btn-text danger" data-act="acct-delete">계정 삭제</button></div>
    </section>`;
  }

  function dataSec(s) {
    const st = s.settings;
    let last = '없음';
    if (st.lastBackup) {
      const k = U.keyOf(new Date(st.lastBackup));
      const n = U.diffDays(k, U.keyOf(new Date()));
      last = `${U.dot(k)} ${n === 0 ? '(오늘)' : `(${n}일 전)`}`;
    }
    return `<section class="sec">
      <div class="sec-head"><h2 class="sec-title">데이터</h2></div>
      <p class="lead">모든 기록은 내 계정에 저장되고, 이 기기에도 사본을 두어 인터넷이 끊겨도 쓸 수 있습니다. 다른 회원은 내 기록을 볼 수 없습니다. 파일로 따로 보관하고 싶을 때는 백업 파일을 저장하세요.</p>
      <dl class="data-stats">
        <div><dt>과목</dt><dd>${s.subjects.length}</dd></div>
        <div><dt>공부 기록</dt><dd>${s.sessions.length}</dd></div>
        <div><dt>할 일</dt><dd>${s.tasks.length}</dd></div>
        <div><dt>카드</dt><dd>${s.cards.length}</dd></div>
        <div><dt>마지막 백업</dt><dd>${last}</dd></div>
      </dl>
      <div class="btn-row">
        <button type="button" class="btn btn-ink" data-act="backup-export">백업 파일 저장</button>
        <button type="button" class="btn" data-act="backup-pick">백업 불러오기</button>
        <input type="file" id="backup-file" accept=".json,application/json" data-change="backup-import" hidden>
      </div>
      <div class="danger-zone"><button type="button" class="btn btn-text danger" data-act="data-reset">모든 데이터 지우기</button></div>
    </section>`;
  }

  function render() {
    const s = Store.get();
    return `${Comp.pageHead('설정', '계정, 과목, 시험 일정, 하루 목표, 화면과 백업을 관리합니다.')}
      <div class="settings">
        ${accountSec()}
        ${subjectsSec(s)}
        ${examsSec(s)}
        ${goalSec(s.settings)}
        ${timerSec(s.settings)}
        ${themeSec(s.settings)}
        ${dataSec(s)}
      </div>`;
  }

  const editSubject = (id, fn) => Store.update((s) => { const x = s.subjects.find((y) => y.id === id); if (x) fn(x); });
  const count = (v) => (Array.isArray(v) ? v.length : 0);

  Act.on({
    'subj-color': (el) => {
      const sub = Store.subject(el.dataset.id);
      if (!sub) return;
      UI.menu(el, COLOR_NAMES.map((name, c) => ({
        html: `<i class="sq lg" style="--c:var(--s${c})"></i>${name}`,
        on: sub.color === c,
        fn: () => editSubject(sub.id, (x) => { x.color = c; }),
      })));
    },
    'subj-rename': (el) => {
      const id = el.dataset.id;
      const name = el.value.trim().slice(0, 20);
      if (!name) { App.render(); return; }
      if (Store.get().subjects.some((x) => x.id !== id && x.name === name)) {
        UI.toast('같은 이름의 과목이 이미 있습니다.');
        App.render();
        return;
      }
      editSubject(id, (x) => { x.name = name; });
    },
    'subj-move': (el) => Store.update((s) => {
      const i = s.subjects.findIndex((x) => x.id === el.dataset.id);
      const j = i + +el.dataset.d;
      if (i < 0 || j < 0 || j >= s.subjects.length) return;
      [s.subjects[i], s.subjects[j]] = [s.subjects[j], s.subjects[i]];
    }),
    'subj-hide': (el) => {
      const sub = Store.subject(el.dataset.id);
      if (!sub) return;
      const tm = Store.get().timer;
      if (!sub.hidden && tm.subjectId === sub.id && tm.status !== 'idle') {
        UI.toast('타이머가 이 과목으로 도는 중입니다. 먼저 종료하세요.');
        return;
      }
      editSubject(sub.id, (x) => { x.hidden = !x.hidden; });
    },
    'subj-del': async (el) => {
      const sub = Store.subject(el.dataset.id);
      if (!sub) return;
      const s = Store.get();
      const nSessions = s.sessions.filter((x) => x.subjectId === sub.id).length;
      const ok = await UI.confirm({
        title: `'${sub.name}' 과목을 지울까요?`,
        body: nSessions
          ? `이 과목의 공부 기록 ${nSessions}개는 지워지지 않고 '삭제된 과목'으로 남습니다. 할 일과 카드는 과목 없음으로 바뀝니다.\n기록을 과목 이름째로 남기려면 숨기기를 쓰세요.`
          : '이 과목으로 남긴 공부 기록은 없습니다.',
        ok: '지우기',
        danger: true,
      });
      if (!ok) return;
      const tm = Store.get().timer;
      if (tm.subjectId === sub.id && tm.status !== 'idle') Timer.finish();
      Store.update((st) => {
        st.subjects = st.subjects.filter((x) => x.id !== sub.id);
        if (st.timer.subjectId === sub.id) st.timer.subjectId = null;
        st.tasks.forEach((t) => { if (t.subjectId === sub.id) t.subjectId = null; });
        st.routines.forEach((r) => { if (r.subjectId === sub.id) r.subjectId = null; });
        st.cards.forEach((c) => { if (c.subjectId === sub.id) c.subjectId = null; });
      });
    },

    'exam-add': (form) => {
      const name = form.elements.name.value.trim().slice(0, 30);
      const date = form.elements.date.value;
      if (!name || !U.isKey(date)) return;
      form.elements.name.value = '';
      form.elements.date.value = '';
      Store.update((s) => s.exams.push({ id: U.uid(), name, date }));
    },
    'exam-del': (el) => {
      const saved = Store.get().exams.find((x) => x.id === el.dataset.id);
      if (!saved) return;
      Store.update((s) => { s.exams = s.exams.filter((x) => x.id !== saved.id); });
      UI.undo('시험 일정을 지웠습니다.', () => Store.update((s) => { if (!s.exams.some((x) => x.id === saved.id)) s.exams.push(saved); }));
    },

    'goal': (el) => {
      const row = el.closest('.set-ctrl');
      const h = U.clamp(Math.round(+row.querySelector('[data-part="h"]').value) || 0, 0, 20);
      const m = U.clamp(Math.round(+row.querySelector('[data-part="m"]').value) || 0, 0, 59);
      Store.update((s) => { s.settings.goalMin = h * 60 + m; });
    },
    'day-start': (el) => Store.update((s) => { s.settings.dayStart = U.clamp(+el.value || 0, 0, 6); }),
    'set-toggle': async (el) => {
      const key = el.dataset.key;
      const on = el.checked;
      if (key === 'notify' && on) {
        let perm = 'denied';
        try { perm = await Notification.requestPermission(); } catch (_) { /* 지원하지 않음 */ }
        if (perm !== 'granted') {
          Store.update((s) => { s.settings.notify = false; });
          UI.toast('알림이 허용되지 않았습니다.');
          return;
        }
      }
      Store.update((s) => { s.settings[key] = on; });
      if (key === 'wakeLock') {
        if (on && Store.get().timer.status === 'running') Timer.keepAwake();
        if (!on) Timer.letSleep();
      }
      if (key === 'sound' && on) Timer.beep(true);
    },
    'set-theme': (el) => Store.update((s) => { s.settings.theme = el.dataset.v; }),

    'backup-export': () => {
      Store.update((s) => { s.settings.lastBackup = Date.now(); });
      U.download(`${App.NAME}-백업-${Store.todayKey()}.json`, Store.exportJSON());
      UI.toast('백업 파일을 저장했습니다.');
    },
    'backup-pick': () => { const f = document.getElementById('backup-file'); if (f) f.click(); },
    'backup-import': async (el) => {
      const file = el.files && el.files[0];
      el.value = '';
      if (!file) return;
      let data = null;
      try {
        const json = JSON.parse(await file.text());
        data = json && json.app === 'gongbu-ilji' ? json.data : json;
      } catch (_) {
        UI.toast('파일을 읽지 못했습니다. 여기서 저장한 백업 파일인지 확인하세요.');
        return;
      }
      if (!data || typeof data !== 'object' || (!Array.isArray(data.subjects) && !Array.isArray(data.sessions))) {
        UI.toast(`${App.NAME} 백업 파일이 아닙니다.`);
        return;
      }
      const ok = await UI.confirm({
        title: '백업 파일로 바꿀까요?',
        body: `백업 파일: 과목 ${count(data.subjects)}개, 공부 기록 ${count(data.sessions)}개, 할 일 ${count(data.tasks)}개, 카드 ${count(data.cards)}장\n지금 계정에 있는 기록은 모두 백업 파일 내용으로 바뀌고, 로그인한 다른 기기에도 그대로 반영됩니다.`,
        ok: '바꾸기',
        danger: true,
      });
      if (!ok) return;
      Timer.letSleep();
      Store.replace(data);
      UI.toast('백업 파일을 불러왔습니다.');
    },
    'data-reset': async () => {
      const ok = await UI.confirm({
        title: '모든 데이터를 지울까요?',
        body: '계정에 저장된 과목, 공부 기록, 할 일, 카드, 시험 일정이 모두 지워지고, 로그인한 다른 기기에서도 사라집니다. 되돌릴 수 없으니 필요하면 먼저 백업 파일을 저장하세요.',
        ok: '모두 지우기',
        danger: true,
      });
      if (!ok) return;
      Timer.letSleep();
      Store.reset();
      UI.toast('모든 데이터를 지웠습니다.');
    },

    'acct-name': async (el) => {
      const name = el.value.trim().slice(0, 20);
      if (!name) { App.render(); return; }
      try { await Cloud.rename(name); UI.toast('이름을 바꿨습니다.'); App.render(); } catch (e) { UI.toast(Cloud.message(e)); }
    },
    'acct-reset': async () => {
      const u = Cloud.user();
      try { await Cloud.resetPassword(u.email); UI.toast(`${u.email}로 비밀번호를 바꾸는 메일을 보냈습니다.`); } catch (e) { UI.toast(Cloud.message(e)); }
    },
    'acct-logout': () => App.logout(),
    'acct-copy-uid': async () => {
      try { await navigator.clipboard.writeText(Cloud.user().uid); UI.toast('계정 번호를 복사했습니다.'); } catch (_) { UI.toast('계정 번호를 직접 골라 복사하세요.'); }
    },
    'acct-delete': async () => {
      const ok = await UI.confirm({
        title: '계정을 지울까요?',
        body: '이 계정과 계정에 저장된 모든 기록(과목, 공부 기록, 할 일, 카드)이 지워지고 되돌릴 수 없습니다. 필요하면 먼저 백업 파일을 저장하세요.',
        ok: '계정 지우기', danger: true,
      });
      if (!ok) return;
      try {
        if (Cloud.provider() === 'google.com') await Cloud.reauth();
        else {
          const pw = await UI.prompt({ title: '비밀번호 확인', type: 'password', placeholder: '지금 쓰는 비밀번호', ok: '확인' });
          if (!pw) return;
          await Cloud.reauth(pw);
        }
        Timer.letSleep();
        Sync.stop(true);
        await Cloud.deleteAccount();
        location.reload();
      } catch (e) {
        if (!Cloud.quiet(e)) UI.toast(Cloud.message(e));
      }
    },
  });

  App.page('settings', { title: '설정', render });
})();
