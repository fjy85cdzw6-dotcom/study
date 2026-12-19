'use strict';
/* 계정 서버(Firebase): 로그인, 회원 정보, 기록 올리고 받기, 관리자 기능
   Firestore 구조
   users/{uid}            이름, 이메일, 가입일, 마지막 접속, 막힘 여부, 공부 시간 요약(관리자용)
   userdata/{uid}         기록 묶음의 판 번호(rev)와 조각 수(n)
   userdata/{uid}/chunks  기록 JSON을 나눈 조각 (문서 하나의 크기 한도 때문에)
   admins/{uid}           관리자 (Firebase 콘솔에서만 만든다)
   config/site            새 가입 받기 여부 */
const Cloud = (() => {
  const cfg = window.STUDYK_FIREBASE;
  const fb = window.firebase;
  const ready = !!(cfg && cfg.apiKey && cfg.projectId && fb && fb.initializeApp && fb.auth && fb.firestore);
  const CHUNK = 300000; // 한 조각의 글자 수. 한글은 3바이트라 1MiB 한도보다 넉넉히 작게 자른다
  let auth = null, db = null, admin = false, profile = null;

  if (ready) {
    fb.initializeApp(cfg);
    auth = fb.auth();
    auth.languageCode = 'ko';
    db = fb.firestore();
  }
  const ts = () => fb.firestore.FieldValue.serverTimestamp();
  const err = (code, message) => Object.assign(new Error(message || code), { code });

  /* 이 브라우저를 구분하는 번호: 내가 올린 기록인지 알아보는 데 쓴다 */
  const DEVICE = (() => {
    const k = 'gongbu-ilji:device';
    let v = null;
    try { v = localStorage.getItem(k); if (!v) { v = U.uid(); localStorage.setItem(k, v); } } catch (_) { v = U.uid(); }
    return v;
  })();

  /* ── 로그인 ── */
  const onAuth = (fn) => auth.onAuthStateChanged(fn);
  const user = () => (auth ? auth.currentUser : null);
  const signIn = (email, pw) => auth.signInWithEmailAndPassword(email, pw);
  async function signUp(name, email, pw) {
    const c = await auth.createUserWithEmailAndPassword(email, pw);
    if (name) { try { await c.user.updateProfile({ displayName: name }); } catch (_) { /* 이름은 회원 정보에도 따로 넣는다 */ } }
    return c;
  }
  function google() {
    const p = new fb.auth.GoogleAuthProvider();
    p.setCustomParameters({ prompt: 'select_account' });
    return auth.signInWithPopup(p);
  }
  const resetPassword = (email) => auth.sendPasswordResetEmail(email);
  const signOut = () => auth.signOut();
  const provider = (u = user()) => {
    const p = u && u.providerData && u.providerData[0];
    return p ? p.providerId : 'password';
  };

  /* 로그인 직후: 회원 정보를 만들거나 확인한다 (가입이 닫혔거나 막힌 계정이면 멈춘다) */
  async function enter(u, nameHint) {
    const ref = db.doc(`users/${u.uid}`);
    const snap = await ref.get();
    if (!snap.exists) {
      const data = { email: u.email || '', name: (u.displayName || nameHint || '').slice(0, 20), provider: provider(u), createdAt: ts(), lastSeen: ts(), blocked: false };
      try { await ref.set(data); } catch (e) {
        if (e.code === 'permission-denied') {
          // 가입을 받지 않는 중: 방금 만들어진 로그인 계정은 남기지 않는다
          const made = Date.parse(u.metadata && u.metadata.creationTime) || 0;
          if (Date.now() - made < 10 * 60000) { try { await u.delete(); } catch (_) { /* 무시 */ } }
          throw err('signup-closed');
        }
        throw e;
      }
      profile = { ...data, createdAt: null };
    } else {
      profile = snap.data();
      if (profile.blocked) throw err('blocked');
      const patch = { lastSeen: ts() };
      if (u.email && u.email !== profile.email) patch.email = u.email;
      if (!profile.name && u.displayName) patch.name = u.displayName;
      ref.set(patch, { merge: true }).catch(() => {});
    }
    try { admin = (await db.doc(`admins/${u.uid}`).get()).exists; } catch (_) { admin = false; }
    return { profile, admin };
  }

  /* ── 기록 ── */
  function split(s) {
    const out = [];
    for (let i = 0; i < s.length;) {
      let j = Math.min(s.length, i + CHUNK);
      const c = s.charCodeAt(j - 1);
      if (j < s.length && c >= 0xd800 && c <= 0xdbff) j--; // 이모지 같은 두 칸짜리 글자를 반으로 자르지 않는다
      out.push(s.slice(i, j));
      i = j;
    }
    return out.length ? out : [''];
  }

  /* 계정의 기록을 받는다. 없으면 null. 올리는 중에 읽혀 조각이 섞이면 다시 읽는다 */
  async function pull(uid) {
    for (let tries = 0; tries < 3; tries++) {
      const m = await db.doc(`userdata/${uid}`).get();
      if (!m.exists) return null;
      const { rev, n } = m.data();
      const qs = await db.collection(`userdata/${uid}/chunks`).get();
      const parts = new Array(n);
      qs.forEach((d) => { const i = +d.id; const v = d.data(); if (i < n && v.rev === rev) parts[i] = v.d; });
      if ([...parts].every((x) => typeof x === 'string')) {
        try { return { rev, data: JSON.parse(parts.join('')) }; } catch (_) { /* 다시 읽는다 */ }
      }
    }
    throw err('pull-failed', '기록을 받지 못했습니다');
  }

  /* 계정에 올린다. 그사이 다른 기기가 먼저 올렸다면(판 번호가 다르면) 'stale'로 멈춘다 */
  function push(uid, json, expectRev, summary) {
    const parts = split(json);
    const meta = db.doc(`userdata/${uid}`);
    return db.runTransaction(async (t) => {
      const m = await t.get(meta);
      const cur = m.exists ? (m.data().rev || 0) : 0;
      if (cur !== expectRev) throw err('stale');
      const oldN = m.exists ? (m.data().n || 0) : 0;
      const next = cur + 1;
      t.set(meta, { rev: next, n: parts.length, by: DEVICE, at: ts(), size: json.length });
      parts.forEach((d, i) => t.set(db.doc(`userdata/${uid}/chunks/${i}`), { rev: next, d }));
      for (let i = parts.length; i < oldN; i++) t.delete(db.doc(`userdata/${uid}/chunks/${i}`));
      if (summary) t.set(db.doc(`users/${uid}`), { summary, lastSeen: ts() }, { merge: true });
      return next;
    });
  }

  /* 다른 기기가 올리면 알려 준다 */
  const watch = (uid, fn, onError) => db.doc(`userdata/${uid}`).onSnapshot(fn, onError);

  /* ── 계정 관리 ── */
  async function rename(name) {
    const u = user();
    await u.updateProfile({ displayName: name });
    await db.doc(`users/${u.uid}`).set({ name }, { merge: true });
    if (profile) profile.name = name;
  }
  /* 계정을 지우기 전에 본인 확인을 다시 한다 (Firebase는 최근에 로그인한 경우에만 지울 수 있다) */
  async function reauth(password) {
    const u = user();
    if (provider(u) === 'google.com') {
      const p = new fb.auth.GoogleAuthProvider();
      return u.reauthenticateWithPopup(p);
    }
    return u.reauthenticateWithCredential(fb.auth.EmailAuthProvider.credential(u.email, password));
  }
  async function deleteAccount() {
    const u = user();
    const qs = await db.collection(`userdata/${u.uid}/chunks`).get();
    const b = db.batch();
    qs.forEach((d) => b.delete(d.ref));
    b.delete(db.doc(`userdata/${u.uid}`));
    b.delete(db.doc(`users/${u.uid}`));
    await b.commit();
    await u.delete();
  }

  /* ── 관리자 ── */
  async function listUsers() {
    const qs = await db.collection('users').get();
    return qs.docs.map((d) => ({ uid: d.id, ...d.data() }));
  }
  const setBlocked = (uid, v) => db.doc(`users/${uid}`).update({ blocked: !!v });
  async function site() {
    const s = await db.doc('config/site').get();
    return { signupOpen: true, ...(s.exists ? s.data() : {}) };
  }
  const setSignupOpen = (v) => db.doc('config/site').set({ signupOpen: !!v }, { merge: true });

  /* 오류를 사람이 읽을 수 있는 말로 */
  function message(e) {
    const c = (e && e.code) || '';
    const map = {
      'auth/invalid-email': '이메일 주소 형식이 맞지 않습니다.',
      'auth/missing-email': '이메일을 입력하세요.',
      'auth/missing-password': '비밀번호를 입력하세요.',
      'auth/invalid-credential': '이메일이나 비밀번호가 맞지 않습니다.',
      'auth/invalid-login-credentials': '이메일이나 비밀번호가 맞지 않습니다.',
      'auth/wrong-password': '이메일이나 비밀번호가 맞지 않습니다.',
      'auth/user-not-found': '이메일이나 비밀번호가 맞지 않습니다.',
      'auth/email-already-in-use': '이미 가입한 이메일입니다. 로그인해 주세요.',
      'auth/weak-password': '비밀번호는 6자 이상으로 정해 주세요.',
      'auth/too-many-requests': '시도가 너무 많습니다. 잠시 뒤 다시 해 주세요.',
      'auth/network-request-failed': '인터넷 연결을 확인해 주세요.',
      'auth/popup-blocked': '팝업이 막혔습니다. 브라우저에서 이 사이트의 팝업을 허용해 주세요.',
      'auth/unauthorized-domain': '이 주소에서는 아직 Google 로그인을 쓸 수 없습니다. 관리자가 Firebase의 승인된 도메인에 이 주소를 넣어야 합니다.',
      'auth/operation-not-allowed': '이 로그인 방법이 아직 켜져 있지 않습니다. 관리자가 Firebase Authentication에서 켜야 합니다.',
      'auth/account-exists-with-different-credential': '같은 이메일이 다른 방법으로 가입되어 있습니다. 처음 가입한 방법으로 로그인해 주세요.',
      'auth/requires-recent-login': '보안을 위해 다시 로그인한 뒤 해 주세요.',
      'auth/user-disabled': '이 계정은 사용이 중지되었습니다.',
      'signup-closed': '지금은 새 회원 가입을 받지 않습니다.',
      'blocked': '관리자가 이 계정의 사용을 막았습니다.',
      'permission-denied': '이 일을 할 권한이 없습니다.',
      'unavailable': '계정 서버에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요.',
      'pull-failed': '계정의 기록을 받지 못했습니다. 잠시 뒤 다시 열어 주세요.',
    };
    return map[c] || `문제가 생겼습니다.${c ? ` (${c})` : ''}`;
  }
  const quiet = (e) => ['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled'].includes(e && e.code);

  return {
    ready, DEVICE,
    onAuth, user, signIn, signUp, google, resetPassword, signOut, provider, enter,
    pull, push, watch,
    rename, reauth, deleteAccount,
    listUsers, setBlocked, site, setSignupOpen,
    message, quiet,
    get profile() { return profile; },
    isAdmin: () => admin,
  };
})();
