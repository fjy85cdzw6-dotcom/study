'use strict';
/* 공부 타이머
   시간은 '언제 시작했는지'로 계산하므로 탭이 잠들거나 새로고침해도 어긋나지 않는다.
   일시정지·종료·과목 변경 때마다 그때까지의 구간이 공부 기록으로 저장된다. */
const Timer = (() => {
  let audio = null;
  let wake = null;

  const t = () => Store.get().timer;

  function elapsed(now = Date.now()) {
    const x = t();
    return x.acc + (x.status === 'running' && x.segStart ? Math.max(0, now - x.segStart) : 0);
  }
  function remaining(now = Date.now()) { return Math.max(0, t().target - elapsed(now)); }
  /* 화면에 보여 줄 시간: 스톱워치는 흐른 시간, 집중 타이머는 남은 시간 */
  function shown(now = Date.now()) {
    const x = t();
    if (x.mode === 'countdown') return x.status === 'idle' ? x.target : remaining(now);
    return x.status === 'idle' ? 0 : elapsed(now);
  }
  function progress(now = Date.now()) {
    const x = t();
    if (x.status === 'idle' || !x.target) return 0;
    return U.clamp(elapsed(now) / x.target * 100, 0, 100);
  }

  /* 지금 구간을 기록으로 남기고 구간을 닫는다 (Store.update 안에서 호출) */
  function closeSegment(s, end) {
    const x = s.timer;
    if (x.status !== 'running' || !x.segStart) return;
    const e = Math.max(x.segStart, end);
    if (e - x.segStart >= Store.MIN_SESSION && x.subjectId) {
      // 같은 구간이면 어느 기기에서 저장해도 번호가 같도록 시작 시각으로 번호를 만든다 (합칠 때 두 번 세지 않게)
      s.sessions.push({ id: 't' + x.segStart.toString(36), subjectId: x.subjectId, start: x.segStart, end: e });
    }
    x.acc += e - x.segStart;
    x.segStart = null;
  }

  function pickSubject(s) {
    const x = s.timer;
    if (x.subjectId && s.subjects.some((v) => v.id === x.subjectId)) return x.subjectId;
    const v = s.subjects.find((v) => !v.hidden);
    return v ? v.id : null;
  }

  function start() {
    unlockAudio();
    let ok = false;
    Store.update((s) => {
      const id = pickSubject(s);
      if (!id) return;
      closeSegment(s, Date.now());
      Object.assign(s.timer, { status: 'running', subjectId: id, acc: 0, segStart: Date.now() });
      ok = true;
    });
    if (ok) keepAwake();
  }
  function pause() {
    Store.update((s) => {
      if (s.timer.status !== 'running') return;
      closeSegment(s, Date.now());
      s.timer.status = 'paused';
    });
    letSleep();
  }
  function resume() {
    unlockAudio();
    Store.update((s) => {
      if (s.timer.status !== 'paused') return;
      s.timer.status = 'running';
      s.timer.segStart = Date.now();
    });
    keepAwake();
  }
  function finish() {
    Store.update((s) => {
      closeSegment(s, Date.now());
      Object.assign(s.timer, { status: 'idle', acc: 0, segStart: null });
    });
    letSleep();
  }
  function toggle() {
    const x = t();
    if (x.status === 'running') pause();
    else if (x.status === 'paused') resume();
    else start();
  }

  /* 도는 중에 과목을 바꾸면 지금까지를 이전 과목으로 저장하고 이어서 잰다 */
  function setSubject(id) {
    if (t().subjectId === id) return;
    Store.update((s) => {
      const x = s.timer;
      if (x.status === 'running') {
        closeSegment(s, Date.now());
        x.subjectId = id;
        x.segStart = Date.now();
      } else {
        x.subjectId = id;
      }
    });
  }
  function setMode(mode) {
    if (t().status !== 'idle' || t().mode === mode) return;
    Store.update((s) => { s.timer.mode = mode; });
  }
  function setTarget(min) {
    const m = U.clamp(Math.round(+min) || 1, 1, 600);
    if (t().status !== 'idle') return;
    Store.update((s) => { s.timer.target = m * 60000; });
  }

  /* 매초 불린다: 집중 타이머가 끝났으면 정확히 끝난 시각으로 저장한다 */
  function check(now = Date.now()) {
    const x = t();
    if (x.status !== 'running' || x.mode !== 'countdown' || !x.segStart) return null;
    if (elapsed(now) < x.target) return null;
    const endAt = x.segStart + Math.max(0, x.target - x.acc);
    const name = Store.subjectName(x.subjectId);
    const mins = Math.round(x.target / 60000);
    Store.update((s) => {
      closeSegment(s, endAt);
      Object.assign(s.timer, { status: 'idle', acc: 0, segStart: null });
    });
    letSleep();
    const late = now - endAt > 60000;
    if (!late) beep();
    if (document.hidden) notify(`${mins}분 집중 끝`, `${name} 공부 시간을 기록했습니다.`);
    return { late, endAt };
  }

  /* 알림음: 파일 없이 짧은 소리를 만든다 */
  function unlockAudio() {
    try {
      if (!audio) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        audio = new AC();
      }
      if (audio.state === 'suspended') audio.resume();
    } catch (_) { /* 소리를 못 내도 타이머는 동작한다 */ }
  }
  function beep(short) {
    if (!Store.get().settings.sound) return;
    unlockAudio();
    if (!audio) return;
    const t0 = audio.currentTime + 0.03;
    const pattern = short ? [0] : [0, 0.3, 0.6, 1.4, 1.7, 2.0];
    pattern.forEach((dt) => {
      const o = audio.createOscillator();
      const g = audio.createGain();
      o.type = 'sine';
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, t0 + dt);
      g.gain.exponentialRampToValueAtTime(0.22, t0 + dt + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dt + 0.22);
      o.connect(g);
      g.connect(audio.destination);
      o.start(t0 + dt);
      o.stop(t0 + dt + 0.25);
    });
  }

  function notify(title, body) {
    const st = Store.get().settings;
    if (!st.notify || !('Notification' in window) || Notification.permission !== 'granted') return;
    const opts = { body, icon: 'icons/icon-192.png', tag: 'gongbu-timer' };
    if (navigator.serviceWorker && navigator.serviceWorker.controller) {
      navigator.serviceWorker.ready.then((r) => r.showNotification(title, opts)).catch(() => {});
    } else {
      try { new Notification(title, opts); } catch (_) { /* 모바일 일부 브라우저는 지원하지 않음 */ }
    }
  }

  /* 타이머가 도는 동안 화면이 꺼지지 않게 한다 */
  async function keepAwake() {
    if (!Store.get().settings.wakeLock || !('wakeLock' in navigator) || wake || document.visibilityState !== 'visible') return;
    try {
      wake = await navigator.wakeLock.request('screen');
      wake.addEventListener('release', () => { wake = null; });
    } catch (_) { wake = null; }
  }
  function letSleep() {
    if (wake) { wake.release().catch(() => {}); wake = null; }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && t().status === 'running') keepAwake();
  });

  return { elapsed, remaining, shown, progress, start, pause, resume, finish, toggle, setSubject, setMode, setTarget, check, beep, keepAwake, letSleep };
})();
