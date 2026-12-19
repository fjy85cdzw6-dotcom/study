'use strict';
/* 데이터 저장소: 로그인한 계정의 기록을 이 기기의 localStorage에 JSON 하나로 둔다.
   계정 서버(Firebase)와 맞추는 일은 sync.js가 맡는다. */
const Store = (() => {
  const BASE = 'gongbu-ilji';
  let KEY = BASE;        // init(uid) 뒤에는 계정마다 따로: gongbu-ilji:u:<uid>
  const VERSION = 1;
  const MIN_SESSION = 10 * 1000;              // 10초보다 짧은 구간은 기록하지 않음
  const INTERVALS = [0, 1, 3, 7, 14, 30, 60, 120]; // 복습 카드 단계별 간격(일)

  function defaults() {
    return {
      version: VERSION,
      subjects: [],     // { id, name, color(0~7), hidden }
      sessions: [],     // { id, subjectId, start, end }
      tasks: [],        // { id, date, title, subjectId, done, createdAt }
      routines: [],     // { id, title, subjectId, days[0~6], from }
      routineDone: {},  // { 'YYYY-MM-DD': [routineId] }
      exams: [],        // { id, name, date }
      cards: [],        // { id, subjectId, front, back, box, due, created, reviews, lapses }
      reviewLog: {},    // { 'YYYY-MM-DD': 복습 횟수 }
      timer: { status: 'idle', subjectId: null, mode: 'stopwatch', target: 50 * 60000, acc: 0, segStart: null },
      settings: { goalMin: 360, dayStart: 0, sound: true, notify: false, wakeLock: true, theme: 'system', lastBackup: null, since: Date.now() },
    };
  }

  const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
  const str = (v, max) => String(v == null ? '' : v).slice(0, max);

  /* 불러온 데이터(이전 버전, 백업 파일 포함)를 안전한 모양으로 맞춘다 */
  function normalize(raw) {
    const base = defaults();
    if (!isObj(raw)) return base;
    const s = { ...base, ...raw };
    s.settings = { ...base.settings, ...(isObj(raw.settings) ? raw.settings : {}) };
    s.timer = { ...base.timer, ...(isObj(raw.timer) ? raw.timer : {}) };
    for (const k of ['subjects', 'sessions', 'tasks', 'routines', 'exams', 'cards']) if (!Array.isArray(s[k])) s[k] = [];
    for (const k of ['routineDone', 'reviewLog']) if (!isObj(s[k])) s[k] = {};

    s.subjects = s.subjects.filter((x) => isObj(x) && x.id && x.name).map((x) => ({
      id: String(x.id), name: str(x.name, 20),
      color: Number.isInteger(x.color) ? ((x.color % 8) + 8) % 8 : 0,
      hidden: !!x.hidden,
    }));
    s.sessions = s.sessions.filter((x) => isObj(x) && Number.isFinite(x.start) && Number.isFinite(x.end) && x.end > x.start)
      .map((x) => (x.id ? x : { ...x, id: U.uid() }));
    s.tasks = s.tasks.filter((x) => isObj(x) && x.id && U.isKey(x.date) && typeof x.title === 'string')
      .map((x) => ({ ...x, done: !!x.done, createdAt: Number.isFinite(x.createdAt) ? x.createdAt : 0 }));
    s.routines = s.routines.filter((x) => isObj(x) && x.id && typeof x.title === 'string')
      .map((x) => ({ ...x, days: Array.isArray(x.days) ? x.days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6) : [0, 1, 2, 3, 4, 5, 6] }));
    s.exams = s.exams.filter((x) => isObj(x) && x.id && U.isKey(x.date)).map((x) => ({ ...x, name: str(x.name, 30) }));
    s.cards = s.cards.filter((x) => isObj(x) && x.id && typeof x.front === 'string').map((x) => ({
      ...x,
      back: typeof x.back === 'string' ? x.back : '',
      box: Number.isInteger(x.box) ? U.clamp(x.box, 0, INTERVALS.length - 1) : 0,
      due: U.isKey(x.due) ? x.due : '1970-01-01',
      created: Number.isFinite(x.created) ? x.created : 0,
      reviews: x.reviews | 0,
      lapses: x.lapses | 0,
    }));

    const st = s.settings;
    st.goalMin = U.clamp(Math.round(+st.goalMin) || 0, 0, 24 * 60);
    st.dayStart = U.clamp(Math.round(+st.dayStart) || 0, 0, 6);
    if (!['system', 'light', 'dark'].includes(st.theme)) st.theme = 'system';

    const t = s.timer;
    if (!['idle', 'running', 'paused'].includes(t.status)) t.status = 'idle';
    if (!['stopwatch', 'countdown'].includes(t.mode)) t.mode = 'stopwatch';
    t.target = U.clamp(+t.target || 50 * 60000, 60000, 600 * 60000);
    t.acc = Math.max(0, +t.acc || 0);
    if (t.status === 'running' && !Number.isFinite(t.segStart)) t.status = 'paused';
    if (t.status !== 'running') t.segStart = null;

    s.version = VERSION;
    return s;
  }

  function load(key = KEY) {
    let raw = null;
    try { raw = localStorage.getItem(key); } catch (e) { return defaults(); }
    if (raw == null) return defaults();
    try {
      return normalize(JSON.parse(raw));
    } catch (e) {
      // 망가진 데이터는 지우지 않고 따로 보관해 둔다
      try { localStorage.setItem(key + ':broken:' + Date.now(), raw); } catch (_) { /* 무시 */ }
      return defaults();
    }
  }

  let state = defaults();
  let ready = false;
  let rev = 0;
  const subs = new Set();
  let onError = null;

  function persist() {
    if (!ready) return false;
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      if (onError) onError(e);
      return false;
    }
  }
  /* origin: 'local' 이 탭에서 고침 · 'tab' 다른 탭에서 고침 · 'remote' 계정 서버에서 받아옴 */
  function changed(origin = 'local') {
    rev++;
    subs.forEach((f) => f(origin));
  }
  /* 로그인한 계정의 기록으로 시작한다. data가 있으면 그것으로, 없으면 이 기기의 사본으로 */
  function init(uid, data) {
    KEY = `${BASE}:u:${uid}`;
    state = data ? normalize(data) : load();
    ready = true;
    persist();
    rev++;
  }
  /* 다른 칸(예전 로그인 전 기록, 이 기기의 사본)을 바꾸지 않고 읽기만 한다 */
  function peek(key) {
    try { const raw = localStorage.getItem(key); return raw == null ? null : normalize(JSON.parse(raw)); } catch (_) { return null; }
  }
  const isEmpty = (s) => !s || !(s.subjects.length || s.sessions.length || s.tasks.length || s.cards.length || s.routines.length || s.exams.length);
  function update(fn) {
    fn(state);
    persist();
    changed('local');
  }
  function replace(data, origin = 'local') {
    state = normalize(data);
    persist();
    changed(origin);
  }
  function reset() {
    const theme = state.settings.theme;
    state = defaults();
    state.settings.theme = theme;
    persist();
    changed('local');
  }

  // 다른 탭에서 바꾼 내용을 바로 반영한다 (계정 서버로는 그 탭이 보낸다)
  window.addEventListener('storage', (e) => {
    if (!ready || e.key !== KEY) return;
    try {
      state = e.newValue == null ? defaults() : normalize(JSON.parse(e.newValue));
    } catch (_) { return; }
    changed('tab');
  });

  /* 조회 */
  const get = () => state;
  const todayKey = () => U.dayKeyAt(Date.now(), state.settings.dayStart);
  const subject = (id) => (id ? state.subjects.find((s) => s.id === id) || null : null);
  const visibleSubjects = () => state.subjects.filter((s) => !s.hidden);
  const color = (id) => { const s = subject(id); return s ? `var(--s${s.color})` : 'var(--s-none)'; };
  const subjectName = (id) => { const s = subject(id); return s ? s.name : '삭제된 과목'; };

  /* 날짜별 공부 시간: 자정(또는 하루 시작 시각)을 넘는 기록은 나눠서 센다 */
  let cache = { rev: -1, map: null };
  function addSpan(map, sid, start, end, h) {
    let k = U.dayKeyAt(start, h);
    for (let i = 0; i < 400; i++) {
      const a = U.dayStartTs(k, h);
      if (a >= end) break;
      const ov = Math.min(end, U.dayEndTs(k, h)) - Math.max(start, a);
      if (ov > 0) {
        let b = map.get(k);
        if (!b) map.set(k, (b = { total: 0, by: {} }));
        b.total += ov;
        b.by[sid] = (b.by[sid] || 0) + ov;
      }
      k = U.addDays(k, 1);
    }
  }
  function buckets() {
    if (cache.rev === rev) return cache.map;
    const map = new Map();
    const h = state.settings.dayStart;
    for (const s of state.sessions) addSpan(map, s.subjectId, s.start, s.end, h);
    cache = { rev, map };
    return map;
  }

  /* 지금 재고 있는 구간 */
  function live(now = Date.now()) {
    const t = state.timer;
    if (t.status !== 'running' || !t.segStart) return null;
    let end = now;
    if (t.mode === 'countdown') end = Math.min(end, t.segStart + Math.max(0, t.target - t.acc));
    return end > t.segStart ? { id: 'live', subjectId: t.subjectId, start: t.segStart, end, live: true } : null;
  }
  function clipLive(from, to, now) { // from, to: 타임스탬프
    const l = live(now);
    if (!l) return null;
    const ov = Math.min(l.end, to) - Math.max(l.start, from);
    return ov > 0 ? { sid: l.subjectId, ms: ov } : null;
  }

  function dayStats(k, now) {
    const b = buckets().get(k);
    const out = { total: b ? b.total : 0, by: b ? { ...b.by } : {} };
    const h = state.settings.dayStart;
    const c = clipLive(U.dayStartTs(k, h), U.dayEndTs(k, h), now);
    if (c) { out.total += c.ms; out.by[c.sid] = (out.by[c.sid] || 0) + c.ms; }
    return out;
  }

  function rangeStats(from, to, now) { // from, to: 날짜 키(포함), null이면 끝없음
    const by = {};
    let total = 0;
    for (const [k, b] of buckets()) {
      if ((from && k < from) || (to && k > to)) continue;
      total += b.total;
      for (const id in b.by) by[id] = (by[id] || 0) + b.by[id];
    }
    const h = state.settings.dayStart;
    const c = clipLive(from ? U.dayStartTs(from, h) : -Infinity, to ? U.dayEndTs(to, h) : Infinity, now);
    if (c) { total += c.ms; by[c.sid] = (by[c.sid] || 0) + c.ms; }
    return { total, by };
  }

  function sessionsOn(k, withLive = true) {
    const h = state.settings.dayStart;
    const a = U.dayStartTs(k, h), z = U.dayEndTs(k, h);
    const list = state.sessions.filter((s) => s.end > a && s.start < z).sort((x, y) => x.start - y.start);
    const l = withLive ? live() : null;
    if (l && l.end > a && l.start < z) list.push(l);
    return list;
  }

  /* 연속 공부일: 1분 이상 공부한 날이 끊기지 않고 이어진 수. 오늘 아직 안 했으면 어제부터 센다 */
  function streak() {
    const tk = todayKey();
    const map = buckets();
    const total = (k) => (k === tk ? dayStats(k).total : (map.get(k) || { total: 0 }).total);
    let k = total(tk) >= 60000 ? tk : U.addDays(tk, -1);
    let n = 0;
    while (n < 10000 && total(k) >= 60000) { n++; k = U.addDays(k, -1); }
    return n;
  }

  /* 할 일 */
  const byCreated = (a, b) => a.createdAt - b.createdAt;
  const task = (id) => state.tasks.find((t) => t.id === id) || null;
  const tasksOn = (k) => state.tasks.filter((t) => t.date === k).sort(byCreated);
  const overdue = () => {
    const tk = todayKey();
    return state.tasks.filter((t) => !t.done && t.date < tk)
      .sort((a, b) => (a.date === b.date ? byCreated(a, b) : a.date < b.date ? -1 : 1));
  };
  const routinesOn = (k) => {
    const d = U.parseKey(k).getDay();
    return state.routines.filter((r) => r.days.includes(d) && (!r.from || r.from <= k));
  };
  const routineDone = (k, id) => (state.routineDone[k] || []).includes(id);
  /* '수학 3단원 풀기'처럼 과목 이름으로 시작하면 그 과목으로 분류한다 */
  function guessSubject(title) {
    const list = visibleSubjects().slice().sort((a, b) => b.name.length - a.name.length);
    const hit = list.find((s) => title === s.name || title.startsWith(s.name + ' ') || title.startsWith(s.name + ':'));
    return hit ? hit.id : null;
  }

  /* 시험 일정 */
  const upcomingExams = () => {
    const tk = todayKey();
    return state.exams.filter((e) => e.date >= tk).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  };

  /* 복습 카드 */
  const dueCards = (sid) => {
    const tk = todayKey();
    return state.cards.filter((c) => c.due <= tk && (!sid || c.subjectId === sid));
  };
  // grade 0 모름 · 1 헷갈림 · 2 앎
  function schedule(card, grade) {
    const box = card.box || 0;
    let next;
    if (grade === 0) next = 0;
    else if (grade === 1) next = Math.max(1, box - 1);
    else next = box === 0 ? 2 : Math.min(INTERVALS.length - 1, box + 1);
    return { box: next, days: INTERVALS[next] };
  }

  function exportJSON() {
    return JSON.stringify({ app: 'gongbu-ilji', version: VERSION, exportedAt: new Date().toISOString(), data: state }, null, 2);
  }

  return {
    BASE, MIN_SESSION, INTERVALS,
    get, update, replace, reset, defaults, normalize, init, peek, isEmpty,
    get ready() { return ready; },
    get key() { return KEY; },
    subscribe: (f) => { subs.add(f); return () => subs.delete(f); },
    setOnError: (f) => { onError = f; },
    todayKey, subject, visibleSubjects, color, subjectName,
    buckets, live, dayStats, rangeStats, sessionsOn, streak,
    task, tasksOn, overdue, routinesOn, routineDone, guessSubject,
    upcomingExams, dueCards, schedule, exportJSON,
  };
})();
