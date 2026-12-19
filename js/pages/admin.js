'use strict';
/* 관리자: 회원 목록, 막기·풀기, 새 가입 받기. 관리자(Firestore admins/{uid})에게만 열린다 */
(() => {
  const st = { users: null, site: null, error: '', q: '', raw: '' };

  async function load() {
    st.error = '';
    App.render();
    try {
      const [users, site] = await Promise.all([Cloud.listUsers(), Cloud.site()]);
      st.users = users.sort((a, b) => time(b.createdAt) - time(a.createdAt));
      st.site = site;
    } catch (e) {
      st.error = Cloud.message(e);
    }
    App.render();
  }

  const time = (t) => (t && t.toDate ? t.toDate().getTime() : (typeof t === 'number' ? t : 0));
  function when(t) {
    const ms = time(t);
    if (!ms) return '-';
    const days = Math.floor((Date.now() - ms) / U.DAY);
    if (days <= 0) return `오늘 ${U.time(ms)}`;
    if (days < 7) return `${days}일 전`;
    const d = new Date(ms);
    return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`;
  }
  const weekMin = (s) => (s && s.weekOf === U.weekStart(Store.todayKey()) ? s.weekMin || 0 : 0);
  const hm = (min) => U.hm((min || 0) * 60000);
  const tile = (k, v) => `<div><div class="tile-k">${k}</div><div class="tile-v">${v}</div></div>`;

  function row(u, me) {
    const s = u.summary || {};
    return `<li class="mem${u.blocked ? ' is-blocked' : ''}">
      <div class="mem-who">
        <b>${U.esc(u.name || '이름 없음')}${u.uid === me ? ' <span class="tag">나</span>' : ''}${u.blocked ? ' <span class="tag danger">막힘</span>' : ''}</b>
        <span>${U.esc(u.email || '')} · ${u.provider === 'google.com' ? 'Google' : '이메일'}</span>
      </div>
      <dl class="mem-stats">
        <div><dt>가입</dt><dd>${when(u.createdAt)}</dd></div>
        <div><dt>마지막 접속</dt><dd>${when(u.lastSeen)}</dd></div>
        <div><dt>이번 주</dt><dd>${hm(weekMin(s))}</dd></div>
        <div><dt>전체</dt><dd>${hm(s.totalMin)}</dd></div>
      </dl>
      <div class="mem-act">${u.uid === me ? ''
        : `<button type="button" class="btn btn-sm${u.blocked ? '' : ' btn-text danger'}" data-act="admin-block" data-uid="${U.esc(u.uid)}" data-v="${u.blocked ? '0' : '1'}">${u.blocked ? '막힘 풀기' : '막기'}</button>`}</div>
    </li>`;
  }

  function listHTML() {
    const me = Cloud.user() ? Cloud.user().uid : '';
    const q = st.q;
    const list = st.users.filter((u) => !q || `${u.name || ''} ${u.email || ''}`.toLowerCase().includes(q));
    return list.length ? `<ul class="members">${list.map((u) => row(u, me)).join('')}</ul>` : '<p class="empty">찾는 회원이 없습니다.</p>';
  }

  function render() {
    const head = Comp.pageHead('관리자', '회원과 가입을 관리합니다. 이 페이지는 관리자에게만 보입니다.',
      '<button type="button" class="btn" data-act="admin-refresh">새로고침</button>');
    if (st.error) return `${head}<p class="lead">${U.esc(st.error)}</p>`;
    if (!st.users) return `${head}<p class="lead"><i class="spin" aria-hidden="true"></i> 회원 목록을 불러오는 중입니다.</p>`;
    const active = st.users.filter((u) => weekMin(u.summary) > 0).length;
    const blocked = st.users.filter((u) => u.blocked).length;
    return `${head}
      <section class="sec">
        <div class="tiles">
          ${tile('전체 회원', `${st.users.length}<small>명</small>`)}
          ${tile('이번 주 공부한 회원', `${active}<small>명</small>`)}
          ${tile('막힌 회원', `${blocked}<small>명</small>`)}
        </div>
      </section>
      <section class="sec">
        <div class="sec-head"><h2 class="sec-title">가입</h2></div>
        <label class="set-row">
          <span class="set-label"><b>새 회원 가입 받기</b><span>끄면 새로 가입한 사람은 들어오지 못합니다. 이미 가입한 회원은 그대로 씁니다.</span></span>
          <input type="checkbox" class="switch" data-change="admin-signup" ${st.site && st.site.signupOpen === false ? '' : 'checked'}>
        </label>
      </section>
      <section class="sec">
        <div class="sec-head">
          <h2 class="sec-title">회원 ${st.users.length}명</h2>
          <input class="input input-sm search" type="search" placeholder="이름이나 이메일로 찾기" value="${U.esc(st.raw)}" data-k="admin-q" data-input="admin-q" aria-label="회원 찾기">
        </div>
        <div data-region="members">${listHTML()}</div>
        <p class="note">막힌 회원은 로그인해도 기록을 보거나 쓸 수 없습니다. 계정을 완전히 지우려면 Firebase 콘솔의 Authentication → 사용자에서 지웁니다. 회원의 자세한 기록(할 일, 카드 내용 같은 것)은 이 페이지에서 볼 수 없습니다.</p>
      </section>`;
  }

  Act.on({
    'admin-refresh': () => { st.users = null; load(); },
    'admin-q': (el) => {
      st.raw = el.value;
      st.q = el.value.trim().toLowerCase();
      const r = document.querySelector('[data-region="members"]');
      if (r && st.users) r.innerHTML = listHTML(); // 목록만 바꿔서 한글 입력이 끊기지 않게
    },
    'admin-signup': async (el) => {
      const v = el.checked;
      try {
        await Cloud.setSignupOpen(v);
        st.site = { ...(st.site || {}), signupOpen: v };
        UI.toast(v ? '새 회원 가입을 받습니다.' : '새 회원 가입을 막았습니다.');
      } catch (e) {
        el.checked = !v;
        UI.toast(Cloud.message(e));
      }
    },
    'admin-block': async (el) => {
      const uid = el.dataset.uid;
      const v = el.dataset.v === '1';
      const u = st.users.find((x) => x.uid === uid);
      if (!u) return;
      if (v) {
        const ok = await UI.confirm({
          title: `'${u.name || u.email}' 회원을 막을까요?`,
          body: '막힌 회원은 로그인해도 기록을 보거나 쓸 수 없습니다. 기록은 지워지지 않고, 언제든 다시 풀 수 있습니다.',
          ok: '막기', danger: true,
        });
        if (!ok) return;
      }
      try {
        await Cloud.setBlocked(uid, v);
        u.blocked = v;
        App.render();
        UI.toast(v ? '회원을 막았습니다.' : '막힘을 풀었습니다.');
      } catch (e) {
        UI.toast(Cloud.message(e));
      }
    },
  });

  App.page('admin', {
    title: '관리자',
    render,
    mount: load,
    unmount() { st.q = ''; st.raw = ''; },
  });
})();
