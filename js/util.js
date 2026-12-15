'use strict';
/* 날짜·시간·문자열 도우미 */
const U = (() => {
  const DAY = 86400000;
  const DOW = ['일', '월', '화', '수', '목', '금', '토'];
  const pad = (n) => String(n).padStart(2, '0');

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ESC[c]);

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  /* 날짜 키 'YYYY-MM-DD' (기기 시간대 기준) */
  const keyOf = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const parseKey = (k) => {
    const [y, m, d] = k.split('-').map(Number);
    return new Date(y, m - 1, d);
  };
  const isKey = (k) => typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k);
  const addDays = (k, n) => {
    const d = parseKey(k);
    d.setDate(d.getDate() + n);
    return keyOf(d);
  };
  const diffDays = (a, b) => {
    const [y1, m1, d1] = a.split('-').map(Number);
    const [y2, m2, d2] = b.split('-').map(Number);
    return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / DAY);
  };
  const weekStart = (k) => { // 월요일
    const d = parseKey(k);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return keyOf(d);
  };
  const monthStart = (k) => { const d = parseKey(k); return keyOf(new Date(d.getFullYear(), d.getMonth(), 1)); };
  const monthEnd = (k) => { const d = parseKey(k); return keyOf(new Date(d.getFullYear(), d.getMonth() + 1, 0)); };

  /* 공부하는 하루: startHour 시부터 다음 날 startHour 시 전까지 */
  const dayKeyAt = (ts, startHour) => {
    const d = new Date(ts);
    if (d.getHours() < startHour) d.setDate(d.getDate() - 1);
    return keyOf(d);
  };
  const dayStartTs = (k, startHour) => {
    const d = parseKey(k);
    d.setHours(startHour, 0, 0, 0);
    return d.getTime();
  };
  const dayEndTs = (k, startHour) => dayStartTs(addDays(k, 1), startHour);
  /* 그날의 'HH:MM' → 타임스탬프. 하루 시작 시각보다 이른 시각은 다음 날짜로 본다 */
  const tsOnDay = (k, hhmm, startHour) => {
    const [h, m] = hhmm.split(':').map(Number);
    const d = parseKey(k);
    if (h < startHour) d.setDate(d.getDate() + 1);
    d.setHours(h, m, 0, 0);
    return d.getTime();
  };

  /* 표시 형식 */
  const clock = (ms) => {
    const t = Math.max(0, Math.floor(ms / 1000));
    return pad(Math.floor(t / 3600)) + ':' + pad(Math.floor((t % 3600) / 60)) + ':' + pad(t % 60);
  };
  const minutes = (ms) => Math.floor(Math.max(0, ms) / 60000);
  const hm = (ms) => {
    const m = minutes(ms), h = Math.floor(m / 60), r = m % 60;
    if (h) return r ? `${h}시간 ${r}분` : `${h}시간`;
    return `${r}분`;
  };
  /* 기록 한 건의 길이: 1분이 안 되면 초로 보여 준다 */
  const dur = (ms) => (ms < 60000 ? `${Math.max(0, Math.floor(ms / 1000))}초` : hm(ms));
  const hmShort = (ms) => { const m = minutes(ms); return Math.floor(m / 60) + ':' + pad(m % 60); };
  const hmHTML = (ms) => {
    const m = minutes(ms), h = Math.floor(m / 60), r = m % 60;
    if (h) return `${h}<small>시간</small>${r ? `${r}<small>분</small>` : ''}`;
    return `${r}<small>분</small>`;
  };
  const time = (ts) => { const d = new Date(ts); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  const md = (k) => { const d = parseKey(k); return `${d.getMonth() + 1}월 ${d.getDate()}일`; };
  const mdw = (k) => { const d = parseKey(k); return `${d.getMonth() + 1}월 ${d.getDate()}일 ${DOW[d.getDay()]}요일`; };
  const dot = (k) => { const d = parseKey(k); return `${d.getMonth() + 1}.${d.getDate()}`; };
  const ymd = (k) => { const d = parseKey(k); return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`; };
  const dow = (k) => DOW[parseKey(k).getDay()];
  const dday = (n) => (n > 0 ? 'D-' + n : n === 0 ? 'D-day' : 'D+' + -n);
  const inDays = (n) => (n <= 0 ? '오늘' : n === 1 ? '내일' : n + '일 후');
  const range = (a, b) => {
    const x = parseKey(a), y = parseKey(b);
    const left = `${x.getMonth() + 1}월 ${x.getDate()}일`;
    const right = x.getMonth() === y.getMonth() ? `${y.getDate()}일` : `${y.getMonth() + 1}월 ${y.getDate()}일`;
    return `${left} ~ ${right}`;
  };

  function download(name, text, type = 'application/json') {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  return {
    DAY, DOW, pad, uid, esc, clamp,
    keyOf, parseKey, isKey, addDays, diffDays, weekStart, monthStart, monthEnd,
    dayKeyAt, dayStartTs, dayEndTs, tsOnDay,
    clock, minutes, hm, dur, hmShort, hmHTML, time, md, mdw, dot, ymd, dow, dday, inDays, range,
    download, shuffle,
  };
})();
