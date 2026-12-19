'use strict';
/* 로그인 화면: 로그인, 회원가입, 비밀번호 찾기. 로그인하기 전에는 홈페이지 대신 이 화면만 보인다 */
const Gate = (() => {
  let mode = 'login';          // login | signup | reset
  let busy = false;
  let note = null;             // { kind: 'error' | 'ok', text }
  let pendingName = '';        // 가입할 때 적은 이름 (회원 정보를 만들 때 쓴다)
  const root = () => document.getElementById('gate');

  const G_LOGO = '<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';

  function open() {
    document.body.classList.add('gated');
    root().hidden = false;
  }
  function hide() {
    document.body.classList.remove('gated');
    root().hidden = true;
    root().innerHTML = '';
  }
  function frame(card) {
    // 좁은 화면에서는 소개 → 로그인 상자 → 자세한 설명 순서로 쌓인다
    return `<div class="gate-in">
      <header class="gate-top">
        <div class="gate-logo">${U.esc(App.NAME)}</div>
        <h1 class="gate-h">공부 시간을 재고,<br>계획하고, 돌아보는 곳</h1>
        <p class="gate-p">과목별 타이머와 한 주 계획, 공부 기록, 복습 카드를 한곳에 모았습니다. 가입하면 기록이 내 계정에 저장되어 컴퓨터와 휴대폰에서 이어서 봅니다.</p>
      </header>
      <section class="gate-card">${card}</section>
      <footer class="gate-more">
        <ul class="gate-points">
          <li><b>기기를 바꿔도 그대로</b><span>같은 계정으로 로그인하면 어느 기기에서든 같은 기록을 봅니다</span></li>
          <li><b>내 기록은 나만</b><span>다른 회원은 내 기록을 볼 수 없습니다</span></li>
          <li><b>인터넷이 끊겨도</b><span>로그인해 둔 기기는 그대로 쓰고, 연결되면 저장합니다</span></li>
        </ul>
        <a class="text-link" href="guide/">사용 안내 보기</a>
      </footer>
    </div>`;
  }

  /* 로그인·가입·비밀번호 찾기 화면 */
  function show(msg) {
    if (msg) note = msg;
    busy = false;
    open();
    const tabs = mode === 'reset' ? '' : `<div class="seg gate-tabs" role="group" aria-label="로그인 또는 회원가입">
      <button type="button" class="${mode === 'login' ? 'on' : ''}" data-g="mode" data-m="login" aria-pressed="${mode === 'login'}">로그인</button>
      <button type="button" class="${mode === 'signup' ? 'on' : ''}" data-g="mode" data-m="signup" aria-pressed="${mode === 'signup'}">회원가입</button>
    </div>`;
    let body;
    if (mode === 'reset') {
      body = `<h2 class="gate-title">비밀번호 찾기</h2>
        <p class="gate-sub">가입한 이메일을 적으면 새 비밀번호를 정하는 메일을 보내 드립니다.</p>
        <form class="gate-form" data-g-form="reset" novalidate>
          <label class="field"><span class="field-label">이메일</span><input class="input" id="g-email" name="email" type="email" autocomplete="email" inputmode="email" required></label>
          <button class="btn btn-ink btn-lg gate-submit">메일 보내기</button>
        </form>
        <div class="gate-links"><button type="button" class="link-btn" data-g="mode" data-m="login">로그인으로 돌아가기</button></div>`;
    } else {
      const signup = mode === 'signup';
      body = `${tabs}
        <h2 class="sr">${signup ? '회원가입' : '로그인'}</h2>
        <button type="button" class="g-btn" data-g="google">${G_LOGO}Google로 ${signup ? '가입하기' : '로그인'}</button>
        <div class="gate-or"><span>또는 이메일로</span></div>
        <form class="gate-form" data-g-form="${mode}" novalidate>
          ${signup ? '<label class="field"><span class="field-label">이름</span><input class="input" id="g-name" name="name" autocomplete="nickname" maxlength="20" required placeholder="회원 목록에 보이는 이름"></label>' : ''}
          <label class="field"><span class="field-label">이메일</span><input class="input" id="g-email" name="email" type="email" autocomplete="email" inputmode="email" required></label>
          <label class="field"><span class="field-label">비밀번호${signup ? ' <small>6자 이상</small>' : ''}</span>
            <span class="pw"><input class="input" id="g-pw" name="pw" type="password" autocomplete="${signup ? 'new-password' : 'current-password'}" required ${signup ? 'minlength="6"' : ''}><button type="button" class="pw-eye" data-g="eye" aria-label="비밀번호 보기" aria-pressed="false">보기</button></span></label>
          ${signup ? '<label class="field"><span class="field-label">비밀번호 확인</span><input class="input" id="g-pw2" name="pw2" type="password" autocomplete="new-password" required></label>' : ''}
          <button class="btn btn-ink btn-lg gate-submit">${signup ? '가입하기' : '로그인'}</button>
        </form>
        ${signup ? '' : '<div class="gate-links"><button type="button" class="link-btn" data-g="mode" data-m="reset">비밀번호를 잊었어요</button></div>'}`;
    }
    const keep = keepValues();
    root().innerHTML = frame(`${body}<p class="gate-msg ${note ? note.kind : ''}" role="${note && note.kind === 'error' ? 'alert' : 'status'}">${note ? U.esc(note.text) : ''}</p>`);
    restoreValues(keep);
  }

  /* 화면을 다시 그려도 적던 글은 남긴다 (비밀번호는 남기지 않는다) */
  function keepValues() {
    const v = {};
    ['g-name', 'g-email'].forEach((id) => { const el = document.getElementById(id); if (el) v[id] = el.value; });
    return v;
  }
  function restoreValues(v) {
    Object.entries(v).forEach(([id, val]) => { const el = document.getElementById(id); if (el && val) el.value = val; });
  }

  function loading(text) {
    open();
    root().innerHTML = `<div class="gate-load"><div class="gate-logo">${U.esc(App.NAME)}</div><p><i class="spin" aria-hidden="true"></i>${U.esc(text)}</p></div>`;
  }

  /* 더 나아갈 수 없을 때: 막힌 계정, 가입이 닫힘, 계정 서버에 닿지 못함 */
  function stop(text, retry) {
    open();
    root().innerHTML = frame(`<h2 class="gate-title">들어갈 수 없습니다</h2>
      <p class="gate-sub">${U.esc(text)}</p>
      <div class="btn-row">
        ${retry ? '<button type="button" class="btn btn-ink" data-g="retry">다시 시도</button>' : ''}
        <button type="button" class="btn" data-g="signout">다른 계정으로 로그인</button>
      </div>`);
  }

  /* Firebase 설정이 아직 없을 때 (관리자에게만 의미 있는 안내) */
  function setup() {
    open();
    root().innerHTML = frame(`<h2 class="gate-title">준비 중입니다</h2>
      <p class="gate-sub">로그인 기능을 켜려면 관리자가 <code>js/firebase-config.js</code>에 Firebase 설정을 넣어야 합니다. 자세한 순서는 README에 있습니다.</p>`);
  }

  /* 로그인 전에 이 기기에서 쓰던 기록이 있을 때 어떻게 할지 묻는다 */
  function askLegacy(legacy, account) {
    return new Promise((resolve) => {
      open();
      const n = (s) => `과목 ${s.subjects.length}개, 공부 기록 ${s.sessions.length}개, 할 일 ${s.tasks.length}개, 카드 ${s.cards.length}장`;
      root().innerHTML = frame(`<h2 class="gate-title">이 기기에 로그인 전 기록이 있습니다</h2>
        <p class="gate-sub">이 기기: ${n(legacy)}<br>내 계정: ${n(account)}</p>
        <div class="gate-choices">
          <button type="button" class="choice" data-choice="merge"><b>둘 다 합치기</b><span>계정 기록에 이 기기의 기록을 더합니다. 이름이 같은 과목은 하나로 합칩니다.</span></button>
          <button type="button" class="choice" data-choice="account"><b>계정 기록만 쓰기</b><span>이 기기의 기록은 계정에 넣지 않습니다. 이 기기에 따로 보관해 둡니다.</span></button>
          <button type="button" class="choice" data-choice="device"><b>이 기기 기록으로 바꾸기</b><span>계정에 있던 기록을 이 기기의 기록으로 바꿉니다.</span></button>
        </div>`);
      root().addEventListener('click', function pick(e) {
        const b = e.target.closest('[data-choice]');
        if (!b) return;
        root().removeEventListener('click', pick);
        loading('기록을 맞추는 중');
        resolve(b.dataset.choice);
      });
    });
  }

  /* 안내 줄만 바꾼다 (적던 글은 그대로 둔다) */
  function say(kind, text, field) {
    note = text ? { kind, text } : null;
    const el = root().querySelector('.gate-msg');
    if (el) {
      el.className = `gate-msg ${text ? kind : ''}`;
      el.setAttribute('role', kind === 'error' ? 'alert' : 'status');
      el.textContent = text || '';
    }
    if (field) { const f = document.getElementById(field); if (f) f.focus(); }
  }
  function setBusy(on) {
    busy = on;
    root().querySelectorAll('.gate-card button, .gate-card input').forEach((el) => { if (!el.classList.contains('pw-eye')) el.disabled = on; });
    const sub = root().querySelector('.gate-submit');
    if (!sub) return;
    if (on) { sub.dataset.label = sub.textContent; sub.textContent = '잠시만요'; }
    else if (sub.dataset.label) sub.textContent = sub.dataset.label;
  }

  /* 로그인에 성공하면 로그인 상태가 바뀌어 app.js가 다음 화면으로 넘긴다 */
  async function run(job) {
    setBusy(true);
    say();
    try { await job(); } catch (e) {
      setBusy(false);
      if (!Cloud.quiet(e)) say('error', Cloud.message(e));
    }
  }

  function submit(form) {
    const f = form.elements;
    const email = (f.email.value || '').trim();
    if (form.dataset.gForm === 'reset') {
      if (!email) { say('error', '이메일을 입력하세요.', 'g-email'); return; }
      run(async () => {
        await Cloud.resetPassword(email);
        busy = false;
        mode = 'login';
        note = { kind: 'ok', text: `${email}로 메일을 보냈습니다. 메일의 링크에서 새 비밀번호를 정한 뒤 로그인하세요. 메일이 안 보이면 스팸함도 확인하세요.` };
        show();
      });
      return;
    }
    const pw = f.pw.value || '';
    const signup = form.dataset.gForm === 'signup';
    const name = signup ? (f.name.value || '').trim() : '';
    if (signup && !name) { say('error', '이름을 입력하세요.', 'g-name'); return; }
    if (!email) { say('error', '이메일을 입력하세요.', 'g-email'); return; }
    if (!pw) { say('error', '비밀번호를 입력하세요.', 'g-pw'); return; }
    if (signup) {
      if (pw.length < 6) { say('error', '비밀번호는 6자 이상으로 정해 주세요.', 'g-pw'); return; }
      if (pw !== f.pw2.value) { say('error', '비밀번호 확인이 맞지 않습니다.', 'g-pw2'); return; }
      pendingName = name;
      run(() => Cloud.signUp(name, email, pw));
      return;
    }
    run(() => Cloud.signIn(email, pw));
  }

  document.addEventListener('DOMContentLoaded', () => {
    const el = root();
    if (!el) return;
    el.addEventListener('submit', (e) => {
      const form = e.target.closest('form[data-g-form]');
      if (!form) return;
      e.preventDefault();
      if (!busy) submit(form);
    });
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-g]');
      if (!b) return;
      const g = b.dataset.g;
      if (g === 'mode') { mode = b.dataset.m; note = null; show(); const first = el.querySelector('.gate-form input'); if (first) first.focus(); }
      else if (g === 'google' && !busy) run(() => Cloud.google());
      else if (g === 'eye') {
        const input = b.previousElementSibling;
        const on = input.type === 'password';
        input.type = on ? 'text' : 'password';
        b.textContent = on ? '숨기기' : '보기';
        b.setAttribute('aria-pressed', String(on));
      } else if (g === 'retry') location.reload();
      else if (g === 'signout') Cloud.signOut().then(() => location.reload());
    });
  });

  return {
    show, hide, loading, stop, setup, askLegacy,
    get pendingName() { return pendingName; },
  };
})();
