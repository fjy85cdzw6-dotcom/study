'use strict';
/* 복습: 외울 것·틀린 문제를 카드로 만들고, 잊을 때쯤 다시 보여 준다 */
(() => {
  let filter = '';      // 과목 거르기 ('' = 전체)
  let addMode = 'one';  // 'one' 한 장씩 | 'bulk' 여러 장
  let search = '';
  let limit = 50;
  let editing = null;   // 고치는 중인 카드 id
  let sess = null;      // 복습 진행 상태

  const newCard = (front, back, sid) => ({
    id: U.uid(), subjectId: sid || null,
    front: front.slice(0, 2000), back: back.slice(0, 4000),
    box: 0, due: Store.todayKey(), created: Date.now(), reviews: 0, lapses: 0,
  });

  function subjectSelect(k, current) {
    const subs = Store.get().subjects.filter((s) => !s.hidden || s.id === current);
    return `<select class="select" name="subject" ${k ? `data-k="${k}"` : ''} aria-label="과목">
      <option value="">과목 없음</option>
      ${subs.map((s) => `<option value="${s.id}"${s.id === current ? ' selected' : ''}>${U.esc(s.name)}</option>`).join('')}
    </select>`;
  }

  /* 한 줄에 한 장: '앞면 | 뒷면' 또는 엑셀에서 복사한 '앞면[탭]뒷면' */
  function parseBulk(text) {
    const cards = [];
    let skipped = 0;
    text.split(/\r?\n/).forEach((line) => {
      if (!line.trim()) return;
      const sep = line.includes('\t') ? '\t' : line.includes('|') ? '|' : null;
      if (!sep) { skipped++; return; }
      const i = line.indexOf(sep);
      const front = line.slice(0, i).trim();
      const back = line.slice(i + 1).replace(/\t/g, ' ').trim();
      if (!front) { skipped++; return; }
      cards.push([front, back]);
    });
    return { cards, skipped };
  }

  function addForm() {
    const tabs = `<div class="seg" role="group" aria-label="만드는 방법">
      <button type="button" class="${addMode === 'one' ? 'on' : ''}" data-act="card-mode" data-m="one" aria-pressed="${addMode === 'one'}">한 장씩</button>
      <button type="button" class="${addMode === 'bulk' ? 'on' : ''}" data-act="card-mode" data-m="bulk" aria-pressed="${addMode === 'bulk'}">여러 장 한꺼번에</button>
    </div>`;
    const head = `<div class="sec-head"><h2 class="sec-title">카드 만들기</h2>${tabs}</div>`;
    if (addMode === 'one') {
      return `${head}
        <form class="card-form" data-form="card-add">
          <div class="card-fields">
            <label class="field"><span class="field-label">앞면</span>
              <textarea class="textarea" name="front" rows="3" maxlength="2000" placeholder="문제, 단어, 개념" data-k="card-front" data-keydown="card-key" required></textarea></label>
            <label class="field"><span class="field-label">뒷면</span>
              <textarea class="textarea" name="back" rows="3" maxlength="4000" placeholder="답, 뜻, 풀이" data-k="card-back" data-keydown="card-key"></textarea></label>
          </div>
          <div class="form-row">${subjectSelect('card-subject', filter)}<button class="btn btn-ink">추가</button><span class="hint">Ctrl + Enter로도 추가</span></div>
        </form>`;
    }
    return `${head}
      <form class="card-form" data-form="card-bulk">
        <label class="field"><span class="field-label">한 줄에 한 장씩, 앞면과 뒷면 사이에 | 를 넣으세요. 엑셀·구글 시트에서 두 열을 복사해 붙여 넣어도 됩니다.</span>
          <textarea class="textarea" name="text" rows="8" placeholder="apple | 사과&#10;광합성 | 빛 에너지로 포도당을 만드는 과정" data-k="card-bulk" data-input="card-bulk-count"></textarea></label>
        <div class="form-row">${subjectSelect('card-bulk-subject', filter)}<button class="btn btn-ink">한꺼번에 추가</button><span class="hint" data-live="bulk-count"></span></div>
      </form>`;
  }

  function cardRow(c, tk) {
    const n = U.diffDays(tk, c.due);
    const sub = Store.subject(c.subjectId);
    return `<li class="card-row">
      <div class="cr-text">
        <div class="cr-front">${U.esc(c.front)}</div>
        ${c.back ? `<div class="cr-back">${U.esc(c.back)}</div>` : ''}
      </div>
      <div class="cr-meta">
        ${sub ? `<span class="tm-sub">${Comp.sqc(sub.color)}${U.esc(sub.name)}</span>` : ''}
        <span class="${n <= 0 ? 'due' : ''}">${n <= 0 ? '오늘 복습' : U.inDays(n)}</span>
      </div>
      <button type="button" class="icon-btn" data-act="card-menu" data-id="${c.id}" aria-label="카드 메뉴">${Icon.more}</button>
    </li>`;
  }

  function editRow(c) {
    return `<li class="card-row editing">
      <form class="card-form" data-form="card-save" data-id="${c.id}">
        <div class="card-fields">
          <label class="field"><span class="field-label">앞면</span><textarea class="textarea" name="front" rows="3" maxlength="2000" data-keydown="card-key" required>${U.esc(c.front)}</textarea></label>
          <label class="field"><span class="field-label">뒷면</span><textarea class="textarea" name="back" rows="3" maxlength="4000" data-keydown="card-key">${U.esc(c.back)}</textarea></label>
        </div>
        <div class="form-row">${subjectSelect('', c.subjectId)}<button class="btn btn-ink btn-sm">저장</button><button type="button" class="btn btn-sm" data-act="card-edit-cancel">취소</button></div>
      </form>
    </li>`;
  }

  function filteredCards() {
    const q = search.trim().toLowerCase();
    return Store.get().cards
      .filter((c) => (!filter || c.subjectId === filter) && (!q || (c.front + '\n' + c.back).toLowerCase().includes(q)))
      .sort((a, b) => (a.due === b.due ? b.created - a.created : a.due < b.due ? -1 : 1));
  }

  function listBody(list) {
    const tk = Store.todayKey();
    if (!list.length) {
      return Store.get().cards.length
        ? '<p class="empty">찾는 카드가 없습니다.</p>'
        : '<p class="empty">아직 카드가 없습니다. 외울 것이나 자주 틀리는 문제를 카드로 만들어 두면 잊어버릴 때쯤 다시 보여 줍니다.</p>';
    }
    return `<ul class="cards">${list.slice(0, limit).map((c) => (editing === c.id ? editRow(c) : cardRow(c, tk))).join('')}</ul>
      ${list.length > limit ? `<button type="button" class="btn btn-sm more-btn" data-act="card-more">더 보기 (${list.length - limit}장 남음)</button>` : ''}`;
  }

  function cardList() {
    const list = filteredCards();
    return `<div class="sec-head">
        <h2 class="sec-title" data-live="card-count">카드 ${list.length}장</h2>
        ${Store.get().cards.length ? `<input class="input input-sm search" type="search" placeholder="카드 찾기" value="${U.esc(search)}" data-k="card-search" data-input="card-search" aria-label="카드 찾기">` : ''}
      </div>
      <div data-region="card-list">${listBody(list)}</div>`;
  }

  /* 검색은 목록 부분만 바꾼다 (입력 중인 한글 조합이 끊기지 않게) */
  function refreshList() {
    const list = filteredCards();
    const region = document.querySelector('[data-region="card-list"]');
    const count = document.querySelector('[data-live="card-count"]');
    if (region) region.innerHTML = listBody(list);
    if (count) count.textContent = `카드 ${list.length}장`;
  }

  function renderList() {
    const s = Store.get();
    const tk = Store.todayKey();
    const due = Store.dueCards(filter).length;
    const done = s.reviewLog[tk] || 0;
    const withCards = s.subjects.filter((x) => s.cards.some((c) => c.subjectId === x.id));
    const count = (id) => s.cards.filter((c) => c.subjectId === id).length;
    const chips = withCards.length
      ? `<div class="chips filter-chips" role="group" aria-label="과목 거르기">
          <button type="button" class="chip${filter ? '' : ' on'}" data-act="card-filter" data-id="" aria-pressed="${!filter}">전체 <small>${s.cards.length}</small></button>
          ${withCards.map((x) => `<button type="button" class="chip${filter === x.id ? ' on' : ''}" data-act="card-filter" data-id="${x.id}" aria-pressed="${filter === x.id}">${Comp.sqc(x.color)}${U.esc(x.name)} <small>${count(x.id)}</small></button>`).join('')}
        </div>`
      : '';
    return `${Comp.pageHead('복습', '외울 것과 자주 틀리는 문제를 카드로 만들어 두면, 잊어버릴 때쯤 다시 보여 줍니다.')}
      <section class="review-top">
        <div>
          <div class="stat-label">${filter ? `${U.esc(Store.subjectName(filter))} · ` : ''}오늘 볼 카드</div>
          <div class="stat-big">${due}<small>장</small></div>
          <div class="sec-meta">${done ? `오늘 ${done}번 복습 · ` : ''}모르면 이번에 다시, 헷갈리면 내일, 알면 3일 · 7일 · 14일 뒤처럼 간격을 늘려 다시 나옵니다</div>
        </div>
        <button type="button" class="btn btn-ink btn-lg" data-act="review-start" ${due ? '' : 'disabled'}>복습 시작</button>
      </section>
      ${chips}
      <section class="sec">${addForm()}</section>
      <section class="sec">${cardList()}</section>`;
  }

  /* ── 복습 진행 ── */
  function current() {
    while (sess && sess.queue.length) {
      const c = Store.get().cards.find((x) => x.id === sess.queue[0]);
      if (c) return c;
      sess.queue.shift();
    }
    return null;
  }

  function renderSession() {
    const c = current();
    if (!c) {
      const [a, h, g] = sess.counts;
      return `<div class="rv rv-done">
        <h2 class="rv-done-title">오늘 복습을 마쳤습니다</h2>
        <p class="rv-done-sub">${sess.total}장 · 앎 ${g} · 헷갈림 ${h} · 모름 ${a}</p>
        <button type="button" class="btn btn-ink btn-lg" data-act="review-quit">카드 목록으로</button>
      </div>`;
    }
    const sub = Store.subject(c.subjectId);
    const next = [0, 1, 2].map((g) => Store.schedule(c, g).days);
    const pct = sess.total ? sess.done / sess.total * 100 : 0;
    const grades = [['모름', 0, '오늘 다시'], ['헷갈림', 1, U.inDays(next[1])], ['앎', 2, U.inDays(next[2])]];
    return `<div class="rv">
      <div class="rv-top">
        <span class="rv-count">${sess.done} / ${sess.total}</span>
        <div class="rv-bar"><i style="width:${pct.toFixed(1)}%"></i></div>
        <button type="button" class="btn btn-sm btn-text" data-act="review-quit">그만하기</button>
      </div>
      <article class="rv-card">
        ${sub ? `<div class="rv-sub">${Comp.sqc(sub.color)}${U.esc(sub.name)}</div>` : ''}
        <div class="rv-front">${U.esc(c.front)}</div>
        ${sess.revealed ? `<div class="rv-back">${c.back ? U.esc(c.back) : '<span class="muted">뒷면이 비어 있습니다</span>'}</div>` : ''}
      </article>
      <div class="rv-actions">
        ${sess.revealed
          ? grades.map(([label, g, when]) => `<button type="button" class="btn btn-lg rv-grade${g === 2 ? ' btn-ink' : ''}" data-act="review-grade" data-g="${g}"><span>${label}</span><small>${when}</small><kbd>${g + 1}</kbd></button>`).join('')
          : '<button type="button" class="btn btn-ink btn-lg" data-act="review-reveal">답 보기<kbd>Space</kbd></button>'}
      </div>
    </div>`;
  }

  function startSession() {
    const ids = U.shuffle(Store.dueCards(filter).map((c) => c.id));
    if (!ids.length) return;
    sess = { queue: ids, total: ids.length, done: 0, revealed: false, counts: [0, 0, 0] };
    App.render();
    window.scrollTo(0, 0);
  }

  function reveal() {
    if (!sess || sess.revealed || !current()) return;
    sess.revealed = true;
    App.render();
  }

  function grade(g) {
    if (!sess || !sess.revealed) return;
    const c = current();
    if (!c) return;
    const tk = Store.todayKey();
    const r = Store.schedule(c, g);
    sess.counts[g]++;
    sess.queue.shift();
    if (g === 0) sess.queue.push(c.id); else sess.done++;
    sess.revealed = false;
    Store.update((s) => {
      const x = s.cards.find((y) => y.id === c.id);
      if (x) {
        x.box = r.box;
        x.due = U.addDays(tk, r.days);
        x.reviews = (x.reviews || 0) + 1;
        if (g === 0) x.lapses = (x.lapses || 0) + 1;
        x.last = Date.now();
      }
      s.reviewLog[tk] = (s.reviewLog[tk] || 0) + 1;
    });
  }

  function quit() {
    sess = null;
    App.render();
    window.scrollTo(0, 0);
  }

  Act.on({
    'card-mode': (el) => { addMode = el.dataset.m; App.render(); },
    'card-filter': (el) => { filter = el.dataset.id; limit = 50; App.render(); },
    'card-search': (el) => { search = el.value; limit = 50; refreshList(); },
    'card-more': () => { limit += 100; refreshList(); },
    'card-key': (el, e) => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.isComposing) {
        e.preventDefault();
        el.form.requestSubmit();
        return true;
      }
    },
    'card-add': (form) => {
      const front = form.elements.front.value.trim();
      const back = form.elements.back.value.trim();
      if (!front) return;
      const sid = form.elements.subject.value;
      form.elements.front.value = '';
      form.elements.back.value = '';
      Store.update((s) => s.cards.push(newCard(front, back, sid)));
      const next = document.querySelector('[data-k="card-front"]');
      if (next) next.focus();
      UI.toast('카드를 추가했습니다. 오늘 복습에 들어갑니다.');
    },
    'card-bulk-count': (el) => {
      const { cards, skipped } = parseBulk(el.value);
      const hint = document.querySelector('[data-live="bulk-count"]');
      if (hint) hint.textContent = cards.length || skipped ? `${cards.length}장${skipped ? ` · 구분 기호가 없는 ${skipped}줄은 건너뜀` : ''}` : '';
    },
    'card-bulk': (form) => {
      const { cards, skipped } = parseBulk(form.elements.text.value);
      if (!cards.length) { UI.toast('앞면과 뒷면 사이에 | 를 넣어 주세요.'); return; }
      const sid = form.elements.subject.value;
      form.elements.text.value = '';
      Store.update((s) => cards.forEach(([f, b]) => s.cards.push(newCard(f, b, sid))));
      UI.toast(`카드 ${cards.length}장을 추가했습니다.${skipped ? ` (${skipped}줄은 건너뜀)` : ''}`);
    },
    'card-menu': (el) => {
      const c = Store.get().cards.find((x) => x.id === el.dataset.id);
      if (!c) return;
      UI.menu(el, [
        { label: '고치기', fn: () => { editing = c.id; App.render(); const t = document.querySelector('.card-row.editing textarea'); if (t) t.focus(); } },
        {
          label: '처음부터 다시 외우기', fn: () => {
            Store.update((s) => { const x = s.cards.find((y) => y.id === c.id); if (x) { x.box = 0; x.due = Store.todayKey(); } });
            UI.toast('오늘 복습에 다시 넣었습니다.');
          },
        },
        '-',
        {
          label: '지우기', danger: true, fn: () => {
            const saved = c;
            Store.update((s) => { s.cards = s.cards.filter((x) => x.id !== c.id); });
            UI.undo('카드를 지웠습니다.', () => Store.update((s) => { if (!s.cards.some((x) => x.id === saved.id)) s.cards.push(saved); }));
          },
        },
      ]);
    },
    'card-save': (form) => {
      const front = form.elements.front.value.trim();
      if (!front) return;
      const back = form.elements.back.value.trim();
      const sid = form.elements.subject.value || null;
      const id = form.dataset.id;
      editing = null;
      Store.update((s) => {
        const x = s.cards.find((y) => y.id === id);
        if (x) Object.assign(x, { front: front.slice(0, 2000), back: back.slice(0, 4000), subjectId: sid });
      });
    },
    'card-edit-cancel': () => { editing = null; App.render(); },
    'review-start': startSession,
    'review-reveal': reveal,
    'review-grade': (el) => grade(+el.dataset.g),
    'review-quit': quit,
  });

  App.page('review', {
    title: '복습',
    render: () => (sess ? renderSession() : renderList()),
    key(e) {
      if (!sess) return;
      if (e.key === 'Escape') { e.preventDefault(); quit(); return; }
      if (!current()) return;
      if (!sess.revealed && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); reveal(); }
      else if (sess.revealed && ['1', '2', '3'].includes(e.key)) { e.preventDefault(); grade(+e.key - 1); }
    },
    unmount() { sess = null; editing = null; search = ''; limit = 50; },
  });
})();
