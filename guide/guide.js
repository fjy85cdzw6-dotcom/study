'use strict';
/* Study K 안내: 메뉴, 나타나기, 체험 조각들. 조각마다 따로 돌아서 하나가 멈춰도 나머지는 동작한다. */
{
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const DOW = ['일', '월', '화', '수', '목', '금', '토'];
  const SUBJ = ['수학', '영어', '국어', '한국사'];
  const pad = (n) => String(n).padStart(2, '0');
  const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const md = (d) => `${d.getMonth() + 1}월 ${d.getDate()}일`;
  const mdw = (d) => `${md(d)} ${DOW[d.getDay()]}요일`;
  const clock = (s) => `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
  const hm = (min) => (min >= 60 ? `${Math.floor(min / 60)}시간${min % 60 ? ` ${min % 60}분` : ''}` : `${min}분`);
  const dday = (n) => (n > 0 ? `D-${n}` : n === 0 ? 'D-day' : `D+${-n}`);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rng = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const INTERVALS = [0, 1, 3, 7, 14, 30, 60, 120];
  const later = (n) => (n === 0 ? '오늘 다시' : n === 1 ? '내일' : `${n}일 뒤`);
  const run = (name, fn) => { try { fn(); } catch (e) { console.error('[' + name + ']', e); } };

  /* 글자를 한 자씩 굴려서 바꾼다 */
  function roll(el, txt) {
    const old = el.dataset.v || '';
    el.dataset.v = txt;
    el.innerHTML = `<span class="sr">${esc(txt)}</span>` + [...txt].map((ch, i) =>
      `<span class="roll" aria-hidden="true"><span class="${ch !== old[i] && !reduce ? 'go' : ''}">${esc(ch)}</span></span>`).join('');
  }

  /* ── 메뉴 ── */
  run('nav', () => {
    const hd = $('#hd'), btn = $('#menu-btn'), nav = $('#nav');
    if (!hd || !btn || !nav) return;
    const set = (open) => { hd.classList.toggle('open', open); btn.setAttribute('aria-expanded', String(open)); };
    btn.addEventListener('click', () => set(!hd.classList.contains('open')));
    nav.addEventListener('click', (e) => { if (e.target.closest('a')) set(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') set(false); });
    document.addEventListener('pointerdown', (e) => { if (!hd.contains(e.target)) set(false); });
  });

  /* ── 그림 속 날짜와 시계 ── */
  run('dates', () => {
    const t = today();
    $$('[data-today]').forEach((el) => { el.textContent = el.dataset.today === 'long' ? `${t.getFullYear()}년 ${mdw(t)}` : mdw(t); });
    $$('[data-exam]').forEach((el) => { el.textContent = mdw(addDays(t, +el.dataset.exam)); });
  });
  run('clocks', () => {
    const els = $$('[data-clock]');
    if (!els.length) return;
    const t0 = Date.now();
    setInterval(() => {
      const s = Math.floor((Date.now() - t0) / 1000);
      els.forEach((el) => { el.textContent = clock(+el.dataset.clock + s); });
    }, 1000);
  });

  /* ── 흐르는 띠: 같은 내용을 한 번 더 이어 붙여 끊김 없이 돈다 ── */
  run('marquee', () => {
    if (reduce) return;
    $$('.mq-track').forEach((t) => {
      const n = t.children.length;
      t.insertAdjacentHTML('beforeend', t.innerHTML);
      [...t.children].slice(n).forEach((c) => c.setAttribute('aria-hidden', 'true'));
    });
  });

  /* ── 작은 잔디 그림 ── */
  run('miniHm', () => {
    $$('[data-mini-hm]').forEach((el) => {
      const r = rng(7);
      let h = '';
      for (let i = 0; i < 108; i++) {
        const v = r();
        const l = v < 0.16 ? 0 : v < 0.38 ? 1 : v < 0.6 ? 2 : v < 0.84 ? 3 : 4;
        h += `<i style="background:var(--h${l})"></i>`;
      }
      el.innerHTML = h;
    });
  });

  /* ── 예시 하루 타임테이블 ── */
  const DAY = [['s1', '08:10', '08:40'], ['s0', '08:40', '09:30'], ['s0', '10:00', '10:50'], ['s2', '11:10', '12:00'],
    ['s1', '14:00', '15:20'], ['s3', '15:30', '16:10'], ['s0', '20:00', '21:30'], ['s1', '22:00', '22:20']];
  run('tt', () => {
    const mins = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
    $$('[data-tt]').forEach((el) => {
      let rows = '', d = 0;
      for (let h = 7; h < 24; h++) {
        let bars = '';
        DAY.forEach(([c, a, b]) => {
          const s = Math.max(mins(a), h * 60), e = Math.min(mins(b), h * 60 + 60);
          if (e > s) bars += `<i style="--c:var(--${c});--l:${((s - h * 60) / 60 * 100).toFixed(2)}%;--w:${((e - s) / 60 * 100).toFixed(2)}%;--d:${d++}" title="${SUBJ[+c[1]]} ${pad(Math.floor(s / 60))}:${pad(s % 60)} ~ ${pad(Math.floor(e / 60))}:${pad(e % 60)}"></i>`;
        });
        if (h === 23) bars += '<span class="tt-now" style="left:16.67%"></span>';
        rows += `<div class="tt-row"><span class="tt-h">${h}</span><div class="tt-c">${bars}</div></div>`;
      }
      el.innerHTML = rows;
      el.setAttribute('role', 'img');
      el.setAttribute('aria-label', '예시 하루의 타임테이블: 아침 8시 10분 영어부터 밤 10시 20분 영어까지 여덟 번 공부했습니다.');
    });
  });

  /* ── 기록 페이지 예시: 26주 잔디 ── */
  run('heatmap', () => {
    const el = $('#hm');
    if (!el) return;
    const r = rng(42);
    const t = today();
    const mon = addDays(t, -((t.getDay() + 6) % 7));
    const first = addDays(mon, -25 * 7);
    let h = '', i = 0;
    for (let w = 0; w < 26; w++) {
      for (let d = 0; d < 7; d++) {
        const day = addDays(first, w * 7 + d);
        if (day > t) { h += '<i style="visibility:hidden"></i>'; continue; }
        const v = r();
        const min = v < 0.15 ? 0 : Math.round((60 + r() * 420) / 10) * 10;
        const l = min < 1 ? 0 : min < 120 ? 1 : min < 240 ? 2 : min < 360 ? 3 : 4;
        h += `<i class="l${l}" style="--d:${i++}" title="${md(day)} (${DOW[day.getDay()]}) ${min ? hm(min) : '기록 없음'}"></i>`;
      }
    }
    el.innerHTML = h;
    el.addEventListener('reveal', () => el.classList.add('pop'));
  });

  /* ── 기록 페이지 예시: 한 주 막대그래프 (이번 주 / 지난주) ── */
  run('bars', () => {
    const el = $('#bc'), xs = $('#bc-x');
    if (!el || !xs) return;
    const WEEKS = {
      now: [[120, 90, 60, 40], [150, 0, 90, 30], [100, 80, 70, 110], [200, 60, 0, 50], [80, 50, 40, 0], [0, 0, 0, 0], [0, 0, 0, 0]],
      last: [[90, 60, 30, 0], [60, 120, 0, 60], [180, 40, 60, 40], [30, 30, 30, 0], [120, 90, 80, 70], [240, 60, 60, 30], [60, 0, 90, 0]],
    };
    const GOAL = 360, TOP = 480;
    const days = ['월', '화', '수', '목', '금', '토', '일'];
    let grid = '';
    for (let h = 2; h <= 8; h += 2) grid += `<div class="bc-gl" style="bottom:${h * 60 / TOP * 100}%"><span>${h}시간</span></div>`;
    grid += `<div class="bc-goal" style="bottom:${GOAL / TOP * 100}%"><span>목표 6시간</span></div>`;
    const ti = (today().getDay() + 6) % 7;
    const draw = (key) => {
      const data = key === 'now' ? WEEKS.now.map((v, i) => (i > ti ? [0, 0, 0, 0] : v)) : WEEKS[key];
      const future = key === 'now' ? 6 - ti : 0;
      el.innerHTML = grid + `<div class="bc-cols">${data.map((v, i) => {
        const tot = v.reduce((a, b) => a + b, 0);
        const segs = v.map((m, s) => (m ? `<i style="--c:var(--s${s});flex-grow:${m}"></i>` : '')).reverse().join('');
        return `<div class="bc-col" title="${days[i]}요일 ${tot ? hm(tot) : '기록 없음'}"><span class="bc-stk" style="height:${tot / TOP * 100}%;--d:${i}">${segs}</span></div>`;
      }).join('')}</div>`;
      xs.innerHTML = data.map((v, i) => {
        const tot = v.reduce((a, b) => a + b, 0);
        const off = i >= 7 - future;
        return `<span>${days[i]}<small>${off ? '' : tot ? `${Math.floor(tot / 60)}:${pad(tot % 60)}` : '-'}</small></span>`;
      }).join('');
      el.setAttribute('role', 'img');
      el.setAttribute('aria-label', `${key === 'now' ? '이번 주' : '지난주'} 날짜별 공부 시간: ` + data.map((v, i) => `${days[i]} ${hm(v.reduce((a, b) => a + b, 0))}`).join(', '));
    };
    draw('now');
    $$('[data-week]').forEach((b) => b.addEventListener('click', () => {
      $$('[data-week]').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); });
      el.classList.add('pre');
      draw(b.dataset.week);
      requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove('pre')));
    }));
  });

  /* ── 나타나기와 숫자 올라가기 (그림을 만든 뒤에 돈다) ── */
  run('reveal', () => {
    const els = $$('.rv, [data-in]');
    const count = (el) => {
      $$('[data-to]', el).concat(el.matches('[data-to]') ? [el] : []).forEach((n) => {
        const to = +n.dataset.to, t0 = performance.now(), dur = 1200;
        const step = (now) => {
          const p = Math.min(1, (now - t0) / dur);
          n.textContent = Math.round(to * (1 - (1 - p) ** 3));
          if (p < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });
    };
    const show = (el, quiet) => {
      el.classList.remove('pre');
      el.dispatchEvent(new CustomEvent('reveal'));
      if (!quiet) count(el);
    };
    if (reduce || !('IntersectionObserver' in window)) { els.forEach((el) => show(el, true)); return; }
    const io = new IntersectionObserver((ents) => {
      ents.forEach((en) => { if (en.isIntersecting) { io.unobserve(en.target); show(en.target); } });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.06 });
    els.forEach((el) => {
      if (el.getBoundingClientRect().top < innerHeight * 0.94) { show(el, true); return; }
      el.classList.add('pre');
      $$('[data-to]', el).forEach((n) => { n.textContent = '0'; });
      io.observe(el);
    });
  });

  /* ── QR 코드: 이 안내가 놓인 곳의 Study K 주소 ── */
  run('qr', () => {
    const svgs = $$('svg[data-qr]');
    const url = new URL('../', location.href).href;
    $$('[data-app-url]').forEach((el) => { el.textContent = url.replace(/^https?:\/\//, '').replace(/\/$/, ''); });
    if (!svgs.length) return;
    const draw = () => {
      if (typeof window.qrcode !== 'function') return false;
      const q = window.qrcode(0, 'M');
      q.addData(url);
      q.make();
      const n = q.getModuleCount();
      let p = '';
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) p += `M${c} ${r}h1v1h-1z`;
      svgs.forEach((svg) => { svg.setAttribute('viewBox', `-2 -2 ${n + 4} ${n + 4}`); svg.innerHTML = `<path d="${p}" fill="currentColor"/>`; });
      return true;
    };
    if (!draw()) window.addEventListener('load', () => { if (!draw()) svgs.forEach((s) => { s.closest('.qr').hidden = true; }); });
  });

  /* ── 복사 버튼 ── */
  run('copy', () => {
    $$('.copy').forEach((b) => b.addEventListener('click', async () => {
      const pre = b.parentElement.querySelector('pre');
      try { await navigator.clipboard.writeText(pre.textContent); b.textContent = '복사했습니다'; } catch (_) { b.textContent = '직접 골라 복사하세요'; }
      setTimeout(() => { b.textContent = '복사'; }, 1600);
    }));
  });

  /* ── 기능: D-day 계산 ── */
  run('dday', () => {
    const date = $('#dd-date'), name = $('#dd-name'), big = $('#dd-big'), sub = $('#dd-sub');
    if (!date || !big) return;
    const t = today();
    const def = addDays(t, 24);
    date.value = `${def.getFullYear()}-${pad(def.getMonth() + 1)}-${pad(def.getDate())}`;
    const upd = () => {
      const [y, m, d] = (date.value || '').split('-').map(Number);
      if (!y || !m || !d) return;
      const target = new Date(y, m - 1, d);
      roll(big, dday(Math.round((target - t) / 86400000)));
      sub.textContent = `${(name.value || '').trim() || '시험'} · ${target.getFullYear()}년 ${mdw(target)}`;
    };
    date.addEventListener('input', upd);
    name.addEventListener('input', upd);
    upd();
  });

  /* ── 기능: 체험 타이머 ── */
  run('timer', () => {
    const root = $('#tm');
    if (!root) return;
    const st = { status: 'idle', mode: 'sw', target: 50 * 60, acc: 0, seg: 0, sub: 0, segs: [], note: '' };
    const elClock = $('#tm-clock', root), elBar = $('#tm-bar', root), elSt = $('#tm-st', root), elAct = $('#tm-act', root), elSegs = $('#tm-segs', root), elMode = $('#tm-mode', root);
    const elapsed = () => st.acc + (st.status === 'running' ? Date.now() - st.seg : 0);
    const shown = () => {
      const s = Math.floor(elapsed() / 1000);
      if (st.mode === 'cd') return st.status === 'idle' ? st.target : Math.max(0, st.target - s);
      return st.status === 'idle' ? 0 : s;
    };
    let lastTxt = '';
    const paint = () => {
      const txt = clock(shown());
      if (txt !== lastTxt) {
        const old = lastTxt;
        lastTxt = txt;
        elClock.innerHTML = [...txt].map((ch, i) => (ch === ':' ? '<span class="c">:</span>'
          : `<span class="d"><span class="${old && ch !== old[i] && !reduce ? 'roll-in' : ''}">${ch}</span></span>`)).join('');
        elClock.setAttribute('aria-label', txt);
      }
      elBar.hidden = st.mode !== 'cd';
      if (st.mode === 'cd') elBar.firstElementChild.style.width = (st.status === 'idle' ? 0 : Math.min(100, elapsed() / 1000 / st.target * 100)) + '%';
    };
    const close = (end) => {
      if (st.status !== 'running') return;
      const ms = end - st.seg;
      st.acc += ms;
      if (ms >= 10000) { st.segs.unshift({ sub: st.sub, ms, at: new Date(st.seg) }); st.note = ''; }
      else st.note = '10초가 안 된 구간은 기록하지 않습니다.';
    };
    const render = () => {
      const name = SUBJ[st.sub];
      elSt.innerHTML = st.status === 'running' ? `<i class="rec live"></i>기록 중 · ${name}`
        : st.status === 'paused' ? `일시정지 · ${name}`
          : `${st.mode === 'cd' ? `${st.target < 60 ? `${st.target}초` : `${st.target / 60}분`} 집중 타이머` : '스톱워치'} · ${name}`;
      elAct.innerHTML = st.status === 'idle' ? '<button type="button" class="btn" data-a="start">시작</button>'
        : st.status === 'running' ? '<button type="button" class="btn line" data-a="pause">일시정지</button><button type="button" class="btn line" data-a="finish">종료</button>'
          : '<button type="button" class="btn" data-a="resume">계속</button><button type="button" class="btn line" data-a="finish">종료</button>';
      $$('[data-s]', root).forEach((b) => { b.classList.toggle('on', +b.dataset.s === st.sub); b.setAttribute('aria-pressed', String(+b.dataset.s === st.sub)); });
      elMode.hidden = st.status !== 'idle';
      $$('[data-m]', root).forEach((b) => { b.classList.toggle('on', b.dataset.m === st.mode); b.setAttribute('aria-pressed', String(b.dataset.m === st.mode)); });
      $$('[data-t]', root).forEach((b) => { b.classList.toggle('on', +b.dataset.t === st.target); b.hidden = st.mode !== 'cd'; });
      const rows = st.segs.map((g, i) => `<li class="${i === 0 && st.fresh ? 'new' : ''}"><i class="sq" style="--c:var(--s${g.sub})"></i><span>${SUBJ[g.sub]} · ${pad(g.at.getHours())}:${pad(g.at.getMinutes())} 시작</span><span>${g.ms >= 60000 ? `${Math.floor(g.ms / 60000)}분 ${Math.floor(g.ms / 1000) % 60}초` : `${Math.floor(g.ms / 1000)}초`}</span></li>`).join('');
      elSegs.innerHTML = (st.note ? `<li class="empty">${st.note}</li>` : '') + (rows || (st.note ? '' : '<li class="empty">시작한 뒤 과목을 바꾸거나 멈추면 그때까지의 시간이 여기에 한 줄씩 쌓입니다.</li>'));
      st.fresh = false;
      paint();
    };
    root.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      const now = Date.now();
      if (b.dataset.a === 'start') { Object.assign(st, { status: 'running', acc: 0, seg: now, note: '' }); }
      else if (b.dataset.a === 'pause') { close(now); st.status = 'paused'; st.fresh = true; }
      else if (b.dataset.a === 'resume') { st.status = 'running'; st.seg = now; }
      else if (b.dataset.a === 'finish') { close(now); Object.assign(st, { status: 'idle', acc: 0 }); st.fresh = true; }
      else if (b.dataset.s != null) {
        const s = +b.dataset.s;
        if (s === st.sub) return;
        if (st.status === 'running') { close(now); st.seg = now; st.fresh = true; }
        st.sub = s;
      } else if (b.dataset.m && st.status === 'idle') st.mode = b.dataset.m;
      else if (b.dataset.t && st.status === 'idle') st.target = +b.dataset.t;
      else return;
      lastTxt = '';
      render();
    });
    setInterval(() => {
      if (st.status === 'running' && st.mode === 'cd' && elapsed() / 1000 >= st.target) {
        close(st.seg + (st.target * 1000 - (st.acc)));
        Object.assign(st, { status: 'idle', acc: 0, fresh: true, note: '' });
        render();
        elSt.innerHTML = '집중 시간이 끝났습니다. 끝난 시각에 맞춰 기록했습니다.';
        return;
      }
      paint();
    }, 250);
    render();
  });

  /* ── 기능: 한 주 판 (끌어서 옮기기, 키보드는 왼쪽·오른쪽 화살표) ── */
  run('week', () => {
    const el = $('#wk');
    if (!el) return;
    const t = today();
    const mon = addDays(t, -((t.getDay() + 6) % 7));
    const days = Array.from({ length: 7 }, (_, i) => addDays(mon, i));
    const tasks = [
      { id: 1, d: 0, s: 0, txt: '미적분 3단원 20문제' }, { id: 2, d: 0, s: 1, txt: '듣기 모의고사 1회' },
      { id: 3, d: 1, s: 2, txt: '비문학 지문 3개' }, { id: 4, d: 2, s: 3, txt: '근현대 정리' },
      { id: 5, d: 2, s: 0, txt: '모의고사 풀기' }, { id: 6, d: 3, s: 1, txt: '단어 시험 대비' },
      { id: 7, d: 4, s: 2, txt: '문학 작품 정리' }, { id: 8, d: 5, s: 0, txt: '오답노트' },
    ];
    const exam = 3;
    const ti = (t.getDay() + 6) % 7;
    const render = (focusId) => {
      el.innerHTML = days.map((d, i) => `<div class="wk-d${i === ti ? ' today' : ''}" data-day="${i}">
        <div class="wk-h"><b>${d.getDate()}</b>${DOW[d.getDay()]}</div>
        ${i === exam ? '<div class="wk-ex">● 모의고사</div>' : ''}
        ${tasks.filter((x) => x.d === i).map((x) => `<div class="wk-t" tabindex="0" data-id="${x.id}" aria-label="${DOW[d.getDay()]}요일 ${SUBJ[x.s]} ${esc(x.txt)}. 화살표로 옮기기"><i class="sq" style="--c:var(--s${x.s})"></i><span>${esc(x.txt)}</span></div>`).join('')}
      </div>`).join('');
      if (focusId) { const f = el.querySelector(`[data-id="${focusId}"]`); if (f) f.focus(); }
    };
    render();
    let drag = null;
    el.addEventListener('pointerdown', (e) => {
      const card = e.target.closest('.wk-t');
      if (!card || e.button > 0) return;
      e.preventDefault();
      const r = card.getBoundingClientRect();
      const ghost = card.cloneNode(true);
      ghost.classList.add('lift');
      ghost.style.width = r.width + 'px';
      document.body.appendChild(ghost);
      card.classList.add('ghost');
      drag = { id: +card.dataset.id, card, ghost, dx: e.clientX - r.left, dy: e.clientY - r.top, over: null };
      move(e);
    });
    const move = (e) => {
      if (!drag) return;
      drag.ghost.style.left = (e.clientX - drag.dx) + 'px';
      drag.ghost.style.top = (e.clientY - drag.dy) + 'px';
      const col = document.elementFromPoint(e.clientX, e.clientY);
      const day = col && col.closest && col.closest('.wk-d');
      if (drag.over !== day) { if (drag.over) drag.over.classList.remove('over'); drag.over = day; if (day) day.classList.add('over'); }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', () => {
      if (!drag) return;
      const { id, ghost, over } = drag;
      ghost.remove();
      drag = null;
      if (over) tasks.find((x) => x.id === id).d = +over.dataset.day;
      render();
    });
    el.addEventListener('keydown', (e) => {
      const card = e.target.closest('.wk-t');
      if (!card || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
      e.preventDefault();
      const x = tasks.find((y) => y.id === +card.dataset.id);
      x.d = Math.max(0, Math.min(6, x.d + (e.key === 'ArrowLeft' ? -1 : 1)));
      render(x.id);
    });
  });

  /* ── 기능·복습 원리: 카드 넘기기 ── */
  run('cards', () => {
    $$('[data-fc]').forEach((root) => {
      const CARDS = [
        { s: 1, f: 'abandon', b: '버리다, 포기하다', box: 0 },
        { s: 0, f: '미분계수의 정의는?', b: "f'(a) = lim(h→0) {f(a+h) − f(a)} / h", box: 2 },
        { s: 3, f: '갑오개혁이 일어난 해는?', b: '1894년', box: 3 },
        { s: 2, f: '광합성', b: '빛 에너지로 물과 이산화탄소에서 포도당을 만드는 과정', box: 1 },
      ];
      let i = 0;
      const fc = $('.fc', root), front = $('.fc-front', root), back = $('.fc-back', root), act = $('.fc-act', root), out = $('.fc-out', root);
      const next = (c, g) => (g === 0 ? 0 : g === 1 ? Math.max(1, c.box - 1) : c.box === 0 ? 2 : Math.min(7, c.box + 1));
      const show = () => {
        const c = CARDS[i % CARDS.length];
        fc.classList.remove('flip');
        front.innerHTML = `<small><i class="sq" style="--c:var(--s${c.s})"></i> ${SUBJ[c.s]} · 앞면</small><b>${esc(c.f)}</b>`;
        back.innerHTML = `<small>뒷면</small><b>${esc(c.b)}</b>`;
        act.innerHTML = '<button type="button" class="btn" data-a="flip" style="width:100%">답 보기 <kbd>Space</kbd></button>';
      };
      const reveal = () => {
        const c = CARDS[i % CARDS.length];
        fc.classList.add('flip');
        act.innerHTML = `<div class="grades">${['모름', '헷갈림', '앎'].map((l, g) => `<button type="button" class="grade${g === 2 ? ' ink' : ''}" data-g="${g}">${l}<small>${later(INTERVALS[next(c, g)])}</small></button>`).join('')}</div>`;
      };
      root.addEventListener('click', (e) => {
        const b = e.target.closest('button, .fc');
        if (!b) return;
        if (b.dataset.a === 'flip' || (b.classList.contains('fc') && !fc.classList.contains('flip'))) { reveal(); return; }
        if (b.dataset.g != null) {
          const c = CARDS[i % CARDS.length];
          const g = +b.dataset.g;
          const nb = next(c, g);
          const d = INTERVALS[nb];
          out.innerHTML = g === 0 ? `<b>${esc(c.f)}</b>는 이번 복습 맨 뒤로 가서 한 번 더 나옵니다.`
            : `<b>${esc(c.f)}</b>는 ${d === 1 ? '내일' : `${d}일 뒤`}(${md(addDays(today(), d))})에 다시 나옵니다.`;
          c.box = nb;
          i++;
          setTimeout(show, reduce ? 0 : 250);
        }
      });
      root.addEventListener('keydown', (e) => {
        if (e.target.closest('input, textarea')) return;
        if (e.key === ' ' && !fc.classList.contains('flip')) { e.preventDefault(); reveal(); }
        else if (['1', '2', '3'].includes(e.key) && fc.classList.contains('flip')) { const b = root.querySelector(`[data-g="${+e.key - 1}"]`); if (b) b.click(); }
      });
      show();
    });
  });

  /* ── 기능: 하루가 바뀌는 시각 ── */
  run('dayStart', () => {
    const range = $('#ds-range');
    if (!range) return;
    const a = $('#ds-a'), b = $('#ds-b'), lab = $('#ds-label'), out = $('#ds-out');
    const t = today(), d1 = md(t), d2 = md(addDays(t, 1));
    const upd = () => {
      const h = +range.value;
      const cut = (24 + h - 18) / 12 * 100;
      a.style.width = cut + '%';
      b.style.left = cut + '%';
      b.style.width = (100 - cut) + '%';
      lab.textContent = h === 0 ? '자정 (0시)' : `새벽 ${h}시`;
      const before = Math.max(0, Math.min(26, 24 + h) - 23), after = Math.max(0, 26 - Math.max(23, 24 + h));
      out.innerHTML = after === 0 ? `밤 11시부터 새벽 2시까지 3시간이 모두 <b>${d1}</b> 공부로 기록됩니다.`
        : `<b>${d1}</b>에 ${before}시간, <b>${d2}</b>에 ${after}시간으로 나뉘어 기록됩니다.`;
    };
    range.addEventListener('input', upd);
    upd();
  });

  /* ── 시작하기: 단계에 맞춰 휴대폰 화면 바꾸기 ── */
  run('story', () => {
    const steps = $$('.step[data-s]');
    const scrs = $$('.scr[data-s]');
    if (!steps.length || !scrs.length) return;
    // 좁은 화면에서는 단계마다 그 화면을 바로 아래에 붙인다
    steps.forEach((s) => {
      const src = scrs.find((x) => x.dataset.s === s.dataset.s);
      if (!src) return;
      const shot = document.createElement('div');
      shot.className = 'step-shot';
      shot.setAttribute('aria-hidden', 'true');
      shot.innerHTML = `<div class="ph-big"><div class="screen"></div></div>`;
      const c = src.cloneNode(true);
      c.classList.add('on');
      shot.querySelector('.screen').appendChild(c);
      s.appendChild(shot);
    });
    const set = (k) => {
      steps.forEach((s) => s.classList.toggle('on', s.dataset.s === k));
      scrs.forEach((s) => s.classList.toggle('on', s.dataset.s === k));
    };
    set(steps[0].dataset.s);
    if (!('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver((ents) => {
      ents.forEach((en) => { if (en.isIntersecting) set(en.target.dataset.s); });
    }, { rootMargin: '-45% 0px -50% 0px' });
    steps.forEach((s) => io.observe(s));
  });

  /* ── 복습 원리: 카드 한 장 옮겨 보기 ── */
  run('leitner', () => {
    const root = $('#sim');
    if (!root) return;
    const boxes = $('#sim-boxes', root), log = $('#sim-log', root), nextEl = $('#sim-next', root), dateEl = $('#sim-date', root);
    boxes.innerHTML = INTERVALS.map((d, i) => `<div class="bx" data-b="${i}"><b>${d === 0 ? '오늘' : `${d}일`}</b><small>${i}단계</small></div>`).join('');
    const card = document.createElement('div');
    card.className = 'bx-card';
    card.textContent = '카드';
    let st;
    const place = (anim) => {
      const target = boxes.children[st.box];
      const from = card.getBoundingClientRect();
      target.appendChild(card);
      [...boxes.children].forEach((b, i) => b.classList.toggle('on', i === st.box));
      if (anim && !reduce && card.animate && from.width) {
        const to = card.getBoundingClientRect();
        card.animate([{ transform: `translate(calc(-50% + ${from.left - to.left}px), ${from.top - to.top}px)` }, { transform: 'translate(-50%, 0)' }], { duration: 520, easing: 'cubic-bezier(.2,.7,.2,1)' });
      }
      const d = INTERVALS[st.box];
      nextEl.textContent = later(d);
      dateEl.textContent = d === 0 ? '이번 복습에서 한 번 더' : `${md(addDays(st.day, d))}`;
    };
    const reset = () => {
      st = { box: 0, day: today(), n: 0 };
      log.innerHTML = '<li><span>-</span><span>새 카드는 0단계에 들어가 오늘 바로 나옵니다.</span><span></span></li>';
      place(false);
    };
    root.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.id === 'sim-reset') { reset(); return; }
      if (b.dataset.g == null) return;
      const g = +b.dataset.g;
      const nb = g === 0 ? 0 : g === 1 ? Math.max(1, st.box - 1) : st.box === 0 ? 2 : Math.min(7, st.box + 1);
      st.n++;
      const when = md(st.day);
      st.box = nb;
      const d = INTERVALS[nb];
      log.insertAdjacentHTML('afterbegin', `<li><span>${st.n}회</span><span>${when} · <b>${['모름', '헷갈림', '앎'][g]}</b> → ${nb}단계</span><span>${d === 0 ? '바로 다시' : `${d}일 뒤 ${md(addDays(st.day, d))}`}</span></li>`);
      st.day = addDays(st.day, d);
      place(true);
    });
    reset();
  });

  /* ── 복습 원리: 기억이 흐려지는 곡선 (개념 그림) ── */
  run('curve', () => {
    const svg = $('#curve');
    if (!svg) return;
    const X = (t) => 44 + t / 30 * 536, Y = (r) => 26 + (1 - r) * 196;
    let a = '', b = '';
    for (let t = 0; t <= 30.001; t += 0.1) a += `${a ? 'L' : 'M'}${X(t).toFixed(1)} ${Y(Math.exp(-t / 2.2)).toFixed(1)}`;
    const R = [[0, 1.6], [1, 4], [3, 9], [7, 18], [14, 40]];
    R.forEach(([t0, s], i) => {
      const t1 = i < R.length - 1 ? R[i + 1][0] : 30;
      for (let t = t0; t <= t1 + 0.001; t += 0.1) b += `${b ? 'L' : 'M'}${X(t).toFixed(1)} ${Y(Math.exp(-(t - t0) / s)).toFixed(1)}`;
      if (i < R.length - 1) b += `L${X(t1).toFixed(1)} ${Y(1).toFixed(1)}`;
    });
    const ticks = [[0, '첫날'], [3, '3일'], [7, '7일'], [14, '14일'], [30, '30일']];
    svg.innerHTML = `
      <line x1="44" y1="222" x2="580" y2="222" style="stroke:var(--line-2)"/>
      <line x1="44" y1="26" x2="44" y2="222" style="stroke:var(--line-2)"/>
      <text x="36" y="34" text-anchor="end" style="fill:var(--ink-3);font-size:12px">많이</text>
      <text x="36" y="222" text-anchor="end" style="fill:var(--ink-3);font-size:12px">적게</text>
      ${ticks.map(([t, l]) => `<text x="${X(t)}" y="246" text-anchor="middle" style="fill:var(--ink-3);font-size:12px">${l}</text>`).join('')}
      ${R.slice(1).map(([t]) => `<line x1="${X(t)}" y1="26" x2="${X(t)}" y2="222" style="stroke:var(--line);stroke-dasharray:3 4"/>`).join('')}
      <path class="draw" d="${a}" pathLength="1" style="fill:none;stroke:var(--ink-4);stroke-width:2.5"/>
      <path class="draw" d="${b}" pathLength="1" style="fill:none;stroke:var(--s0);stroke-width:3"/>
      ${R.slice(1).map(([t]) => `<circle cx="${X(t)}" cy="${Y(1)}" r="5" style="fill:var(--s0);stroke:var(--sheet);stroke-width:2"/>`).join('')}
      <text x="${X(14) + 10}" y="${Y(1) + 4}" style="fill:var(--ink-2);font-size:12px;font-weight:600">다시 본 날</text>`;
  });

  /* ── 복습 원리: 계속 맞히면 1년에 몇 번 보나 ── */
  run('year', () => {
    const el = $('#year');
    if (!el) return;
    const pts = [0];
    let box = 0;
    while (true) {
      box = box === 0 ? 2 : Math.min(7, box + 1);
      const n = pts[pts.length - 1] + INTERVALS[box];
      if (n > 365) break;
      pts.push(n);
    }
    // 앞쪽 세 점은 너무 붙어 있어서 이름표를 하나로 묶는다
    const lab = (p, i) => (i === 0 ? '<span class="first">첫날 · 3일 · 10일째</span>' : i < 3 ? '' : `<span class="${i % 2 === 0 ? 'up' : ''}">${p}일째</span>`);
    el.innerHTML = '<div class="yr-line"></div>'
      + pts.map((p, i) => `<span class="yr-dot" style="left:${p / 365 * 100}%;--d:${i}">${lab(p, i)}</span>`).join('')
      + [[0, '오늘'], [91, '3개월'], [182, '6개월'], [274, '9개월'], [365, '1년']].map(([d, l]) => `<span class="yr-m" style="left:${d / 365 * 100}%">${l}</span>`).join('');
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', `한 번도 틀리지 않으면 1년 동안 ${pts.length}번 봅니다: ` + pts.map((p) => (p ? `${p}일째` : '첫날')).join(', '));
    const n = $('#year-n');
    if (n) n.textContent = pts.length;
  });

  /* ── 기록과 백업: 백업 파일로 옮겨 보기 ── */
  run('move', () => {
    const go = $('#mv-go');
    if (!go) return;
    const file = $('#mv-file'), wrap = $('#move'), a = $('#mv-a'), b = $('#mv-b'), msg = $('#mv-msg');
    const t = new Date();
    file.lastChild.nodeValue = `Study K-백업-${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}.json`;
    let done = false;
    go.addEventListener('click', () => {
      if (done) {
        done = false; b.textContent = '0'; msg.textContent = '휴대폰은 아직 비어 있습니다.'; go.textContent = '백업 파일로 옮겨 보기';
        return;
      }
      go.disabled = true;
      file.style.setProperty('--to', (wrap.clientWidth - file.offsetWidth) + 'px');
      file.classList.remove('go');
      void file.offsetWidth;
      file.classList.add('go');
      msg.textContent = '컴퓨터에서 백업 파일을 저장하고, 휴대폰에서 불러오는 중입니다.';
      setTimeout(() => {
        const to = +a.textContent, t0 = performance.now();
        const step = (now) => {
          const p = Math.min(1, (now - t0) / 900);
          b.textContent = Math.round(to * (1 - (1 - p) ** 3));
          if (p < 1) requestAnimationFrame(step);
          else { msg.textContent = '휴대폰에도 같은 기록이 생겼습니다. 이제 두 기기의 기록은 다시 따로 쌓입니다.'; go.disabled = false; go.textContent = '처음 상태로'; done = true; }
        };
        requestAnimationFrame(step);
      }, reduce ? 0 : 1300);
    });
  });

  /* ── 디자인: 글꼴 굵기 ── */
  run('weights', () => {
    const btns = $$('#wt [data-w]');
    const out = $('#wt-out'), meta = $('#wt-meta');
    if (!btns.length || !out) return;
    let i = 2, timer = null;
    const set = (k) => {
      i = k;
      const b = btns[k];
      btns.forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); });
      out.style.fontWeight = b.dataset.w;
      out.classList.remove('swap'); void out.offsetWidth; out.classList.add('swap');
      meta.textContent = b.dataset.use;
    };
    btns.forEach((b, k) => b.addEventListener('click', () => { clearInterval(timer); set(k); }));
    set(i);
    if (!reduce && 'IntersectionObserver' in window) {
      const io = new IntersectionObserver((ents) => {
        if (ents[0].isIntersecting && !timer) timer = setInterval(() => set((i + 1) % btns.length), 1700);
        else if (!ents[0].isIntersecting) { clearInterval(timer); timer = null; }
      });
      io.observe(out);
      out.addEventListener('pointerdown', () => { clearInterval(timer); });
    }
  });

  /* ── 디자인: 색약 시뮬레이션 ── */
  run('cvd', () => {
    const stage = $('#cvd-stage');
    if (!stage) return;
    $$('[data-cvd]').forEach((b) => b.addEventListener('click', () => {
      $$('[data-cvd]').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); });
      stage.classList.remove('p', 'd', 't');
      if (b.dataset.cvd) stage.classList.add(b.dataset.cvd);
    }));
  });

  /* ── 자주 묻는 질문: 찾기 ── */
  run('faq', () => {
    const q = $('#faq-q');
    if (!q) return;
    const items = $$('.qa');
    items.forEach((it) => { it.dataset.html = it.innerHTML; });
    const n = $('#faq-n'), none = $('#faq-none');
    const mark = (root, term) => {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      const hits = [];
      while (walker.nextNode()) if (walker.currentNode.nodeValue.toLowerCase().includes(term)) hits.push(walker.currentNode);
      hits.forEach((node) => {
        const frag = document.createDocumentFragment();
        const txt = node.nodeValue, low = txt.toLowerCase();
        let p = 0, k;
        while ((k = low.indexOf(term, p)) >= 0) {
          frag.append(txt.slice(p, k));
          const m = document.createElement('mark');
          m.textContent = txt.slice(k, k + term.length);
          frag.append(m);
          p = k + term.length;
        }
        frag.append(txt.slice(p));
        node.replaceWith(frag);
      });
    };
    const upd = () => {
      const term = q.value.trim().toLowerCase();
      let shown = 0;
      items.forEach((it) => {
        const open = it.open;
        it.innerHTML = it.dataset.html;
        const hit = !term || it.textContent.toLowerCase().includes(term);
        it.hidden = !hit;
        if (hit) shown++;
        if (term && hit) { mark(it, term); it.open = true; } else it.open = term ? false : open;
      });
      $$('.faq-cat').forEach((c) => { c.hidden = !c.querySelector('.qa:not([hidden])'); });
      n.textContent = term ? `${shown}개 찾음` : `질문 ${items.length}개`;
      none.hidden = shown > 0;
    };
    q.addEventListener('input', upd);
    upd();
  });
}
