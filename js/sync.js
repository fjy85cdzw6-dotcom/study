'use strict';
/* 기록 맞추기: 이 기기의 사본(localStorage)과 계정(Firebase)의 기록을 같게 유지한다.
   - 고치면 1.5초 뒤 계정에 올린다. 인터넷이 없으면 연결되는 대로 올린다.
   - 다른 기기에서 올리면 바로 받아 화면을 바꾼다.
   - 두 기기에서 함께 고쳤다면 마지막으로 맞춘 기록(base)을 기준으로 항목마다 합친다. */
const Sync = (() => {
  const B = 'gongbu-ilji';
  const ARR = ['subjects', 'sessions', 'tasks', 'routines', 'exams', 'cards'];
  let uid = null, rev = 0, dirty = false, seq = 0, timer = 0, busy = false, unsub = null;
  let status = 'saved', lastSummary = 0;
  const listeners = new Set();

  const key = (name, u = uid) => `${B}:${name}:${u}`;
  const readJSON = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (_) { return null; } };
  const write = (k, text) => { try { localStorage.setItem(k, text); return true; } catch (_) { return false; } };
  const saveMeta = () => write(key('sync'), JSON.stringify({ rev, dirty }));
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const clone = (x) => JSON.parse(JSON.stringify(x));

  function setStatus(s) {
    if (status === s) return;
    status = s;
    listeners.forEach((f) => f(s));
  }
  const TEXT = {
    saved: '계정에 저장됨',
    pending: '저장 기다리는 중',
    saving: '계정에 저장하는 중',
    offline: '인터넷이 연결되면 저장합니다',
    error: '저장하지 못해 잠시 뒤 다시 시도합니다',
    denied: '이 계정에는 저장할 수 없습니다',
  };

  /* ── 합치기 ── */
  function merge3(base, local, remote) {
    const b0 = Store.normalize(base), l0 = Store.normalize(local), r0 = Store.normalize(remote);
    const out = clone(r0);
    for (const k of ARR) {
      const b = new Map(b0[k].map((x) => [x.id, x]));
      const r = new Map(out[k].map((x) => [x.id, x]));
      for (const x of l0[k]) if (!b.has(x.id) || !same(b.get(x.id), x)) r.set(x.id, x); // 이 기기에서 더하거나 고친 것
      const mine = new Set(l0[k].map((x) => x.id));
      for (const id of b.keys()) if (!mine.has(id)) r.delete(id);                       // 이 기기에서 지운 것
      out[k] = [...r.values()];
    }
    // 과목 순서를 이 기기에서만 바꿨다면 이 기기의 순서를 따른다
    const ids = (s) => s.subjects.map((x) => x.id).join();
    if (ids(l0) !== ids(b0) && ids(r0) === ids(b0)) {
      const order = l0.subjects.map((x) => x.id);
      const pos = (id) => { const i = order.indexOf(id); return i < 0 ? 1e9 : i; };
      out.subjects.sort((x, y) => pos(x.id) - pos(y.id));
    }
    // 반복 할 일 체크는 날짜마다 이 기기에서 더하고 뺀 것만 반영한다
    for (const day of new Set([...Object.keys(b0.routineDone), ...Object.keys(l0.routineDone)])) {
      const bs = new Set(b0.routineDone[day] || []), ls = new Set(l0.routineDone[day] || []);
      const rs = new Set(out.routineDone[day] || []);
      ls.forEach((id) => { if (!bs.has(id)) rs.add(id); });
      bs.forEach((id) => { if (!ls.has(id)) rs.delete(id); });
      if (rs.size) out.routineDone[day] = [...rs]; else delete out.routineDone[day];
    }
    // 복습 횟수는 이 기기에서 늘어난 만큼 더한다
    for (const day of Object.keys(l0.reviewLog)) {
      const add = (l0.reviewLog[day] || 0) - (b0.reviewLog[day] || 0);
      if (add > 0) out.reviewLog[day] = (out.reviewLog[day] || 0) + add;
    }
    // 설정은 이 기기에서 바꾼 항목만, 타이머는 이 기기에서 건드렸으면 통째로
    for (const f of Object.keys(l0.settings)) if (!same(l0.settings[f], b0.settings[f])) out.settings[f] = l0.settings[f];
    if (!same(l0.timer, b0.timer)) out.timer = l0.timer;
    return out;
  }

  /* 로그인 전에 이 기기에서 쓰던 기록을 계정 기록에 더한다. 이름이 같은 과목은 하나로 친다 */
  function union(primary, extra) {
    const out = clone(Store.normalize(primary));
    const e = clone(Store.normalize(extra));
    const byName = new Map(out.subjects.map((s) => [s.name, s.id]));
    const remap = new Map();
    e.subjects = e.subjects.filter((s) => {
      if (byName.has(s.name)) { remap.set(s.id, byName.get(s.name)); return false; }
      return true;
    });
    const fix = (x) => { if (x && remap.has(x.subjectId)) x.subjectId = remap.get(x.subjectId); return x; };
    ['sessions', 'tasks', 'routines', 'cards'].forEach((k) => e[k].forEach(fix));
    if (remap.has(e.timer.subjectId)) e.timer.subjectId = remap.get(e.timer.subjectId);
    for (const k of ARR) {
      const have = new Set(out[k].map((x) => x.id));
      e[k].forEach((x) => { if (!have.has(x.id)) out[k].push(x); });
    }
    for (const [day, list] of Object.entries(e.routineDone)) out.routineDone[day] = [...new Set([...(out.routineDone[day] || []), ...list])];
    for (const [day, n] of Object.entries(e.reviewLog)) out.reviewLog[day] = (out.reviewLog[day] || 0) + n;
    return out;
  }

  /* ── 로그인 직후: 무엇으로 시작할지 정한다 ── */
  async function prepare(u, askLegacy) {
    const local = Store.peek(key('u', u));
    const meta = readJSON(key('sync', u)) || { rev: 0, dirty: false };
    const base = Store.peek(key('base', u));
    const legacy = Store.peek(B);
    let remote = null, offline = false;
    try { remote = await Cloud.pull(u); } catch (e) {
      if (!local) throw e;   // 처음 쓰는 기기에서 계정에 닿지 못하면 시작할 수 없다
      offline = true;
    }

    let data, r = 0, needPush = false, newBase = null;
    if (offline) { data = local; r = meta.rev; needPush = meta.dirty; newBase = base; }
    else if (!remote) { data = local; needPush = !!local && !Store.isEmpty(local); }
    else if (local && meta.dirty) {
      data = remote.rev === meta.rev ? local : merge3(base || Store.defaults(), local, remote.data);
      r = remote.rev; needPush = true; newBase = remote.data;
    } else { data = remote.data; r = remote.rev; newBase = remote.data; }

    if (legacy && !Store.isEmpty(legacy) && !offline) {
      const cur = data ? Store.normalize(data) : null;
      const choice = Store.isEmpty(cur) ? 'device' : await askLegacy(legacy, cur);
      if (choice === 'device') data = legacy;
      else if (choice === 'merge') data = union(cur, legacy);
      if (choice !== 'account') needPush = true;
      try { localStorage.setItem(`${B}:before-login`, localStorage.getItem(B)); localStorage.removeItem(B); } catch (_) { /* 무시 */ }
    }
    return { data, rev: r, needPush, base: newBase, offline };
  }

  function start(u, startRev, needPush, base) {
    uid = u;
    rev = startRev || 0;
    dirty = !!needPush;
    saveMeta();
    if (base) write(key('base'), JSON.stringify(base));
    else if (!dirty) write(key('base'), JSON.stringify(Store.get()));
    Store.subscribe(onLocal);
    try { unsub = Cloud.watch(uid, onRemote, (e) => { if (e && e.code === 'permission-denied') setStatus('denied'); }); } catch (_) { /* 연결되면 다시 */ }
    // 올릴 것이 없을 때 인터넷이 끊기는 것은 '저장됨'에 영향이 없다
    window.addEventListener('online', () => { if (dirty) schedule(200); else setStatus('saved'); });
    window.addEventListener('offline', () => { if (dirty) setStatus('offline'); });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && dirty) flush(); });
    if (dirty) schedule(400); else setStatus('saved');
  }

  function onLocal(origin) {
    if (origin !== 'local' || !uid) return;
    seq++;
    dirty = true;
    saveMeta();
    schedule(1500);
  }
  function schedule(ms) {
    clearTimeout(timer);
    timer = setTimeout(flush, ms);
    setStatus(navigator.onLine === false ? 'offline' : 'pending');
  }

  /* 계정에 올린다. 다 올렸으면 true */
  async function flush() {
    if (!uid || !dirty) return true;
    if (busy) { schedule(700); return false; }
    if (navigator.onLine === false) { setStatus('offline'); return false; }
    busy = true;
    setStatus('saving');
    const seq0 = seq;
    const json = JSON.stringify(Store.get());
    try {
      const due = Date.now() - lastSummary > 10 * 60000;
      const next = await Cloud.push(uid, json, rev, due ? summary() : null);
      if (due) lastSummary = Date.now();
      rev = next;
      write(key('base'), json);
      dirty = seq !== seq0;   // 올리는 사이에 또 고쳤다면 한 번 더
      saveMeta();
      if (dirty) schedule(1500); else setStatus('saved');
      return !dirty;
    } catch (e) {
      if (e.code === 'stale') { busy = false; await reconcile(); return false; }
      if (e.code === 'permission-denied') { setStatus('denied'); return false; }
      schedule(20000);   // 먼저 다시 시도를 잡고, 상태는 '못 했음'으로 둔다
      setStatus(navigator.onLine === false ? 'offline' : 'error');
      return false;
    } finally {
      busy = false;
    }
  }

  /* 다른 기기가 먼저 올린 경우: 받아서 합친 뒤 다시 올린다 */
  async function reconcile() {
    try {
      const remote = await Cloud.pull(uid);
      if (!remote) { rev = 0; schedule(0); return; }
      const merged = merge3(Store.peek(key('base')) || Store.defaults(), Store.get(), remote.data);
      rev = remote.rev;
      write(key('base'), JSON.stringify(remote.data));
      Store.replace(merged, 'remote');
      dirty = true;
      seq++;
      saveMeta();
      schedule(300);
    } catch (_) {
      schedule(20000);
      setStatus('error');
    }
  }

  function onRemote(snap) {
    if (!snap.exists || snap.metadata.hasPendingWrites) return;
    const d = snap.data();
    if (!d || d.rev <= rev || busy) return;
    if (dirty) { reconcile(); return; }
    Cloud.pull(uid).then((r) => {
      if (!r || r.rev <= rev) return;
      if (dirty) { reconcile(); return; }
      rev = r.rev;
      write(key('base'), JSON.stringify(r.data));
      saveMeta();
      Store.replace(r.data, 'remote');
      setStatus('saved');
    }).catch(() => { /* 다음 알림 때 다시 */ });
  }

  /* 관리자 회원 목록에 보이는 공부 시간 요약 */
  function summary() {
    const s = Store.get();
    const tk = Store.todayKey();
    const ws = U.weekStart(tk);
    return {
      totalMin: Math.floor(Store.rangeStats(null, null).total / 60000),
      weekMin: Math.floor(Store.rangeStats(ws, U.addDays(ws, 6)).total / 60000),
      weekOf: ws,
      lastStudy: s.sessions.reduce((m, x) => Math.max(m, x.end), 0) || null,
      cards: s.cards.length,
    };
  }

  /* 로그아웃: 이 기기의 사본을 지운다 (계정에는 남아 있다) */
  function stop(clear) {
    clearTimeout(timer);
    if (unsub) { unsub(); unsub = null; }
    if (clear && uid) ['u', 'base', 'sync'].forEach((n) => { try { localStorage.removeItem(key(n)); } catch (_) { /* 무시 */ } });
  }

  return {
    prepare, start, flush, stop, merge3, union,
    get status() { return status; },
    get dirty() { return dirty; },
    text: () => TEXT[status] || '',
    onStatus: (f) => { listeners.add(f); return () => listeners.delete(f); },
  };
})();
