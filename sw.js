/* 오프라인에서도 열리게 하는 서비스 워커
   앱 파일은 늘 인터넷에서 확인하고(실패하면 저장해 둔 것 사용),
   글꼴과 Firebase 라이브러리(주소에 판 번호가 들어 있어 바뀌지 않는다)는 한 번 받은 것을 계속 쓴다. */
const CACHE = 'gongbu-ilji-v3';
const LIBS = ['app', 'auth', 'firestore'].map((n) => `https://www.gstatic.com/firebasejs/12.0.0/firebase-${n}-compat.js`);
const CORE = [
  './',
  './index.html',
  './css/style.css',
  './js/util.js',
  './js/store.js',
  './js/timer.js',
  './js/ui.js',
  './js/comp.js',
  './js/firebase-config.js',
  './js/cloud.js',
  './js/sync.js',
  './js/gate.js',
  './js/app.js',
  './js/pages/home.js',
  './js/pages/timer.js',
  './js/pages/plan.js',
  './js/pages/stats.js',
  './js/pages/review.js',
  './js/pages/settings.js',
  './js/pages/admin.js',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-192.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE)
    .then((c) => c.addAll(CORE).then(() => Promise.all(LIBS.map((u) => fetch(u, { mode: 'no-cors' }).then((res) => c.put(u, res)).catch(() => {})))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const isFont = url.hostname === 'cdn.jsdelivr.net' && url.pathname.endsWith('.woff2');
  const isLib = url.hostname === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/');
  if (url.origin !== self.location.origin && !isFont && !isLib) return;   // 로그인·기록 서버와 주고받는 것은 건드리지 않는다

  if (isFont || isLib) {
    e.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      }))
    );
    return;
  }

  /* 앱 파일은 매번 서버에 새 버전이 있는지 확인한다. 바뀌지 않았으면 짧은 확인만 하고 끝난다.
     이렇게 해야 파일을 고쳐 올렸을 때 옛 파일과 새 파일이 섞이지 않는다. */
  const net = req.mode === 'navigate' ? fetch(req) : fetch(req, { cache: 'no-cache' });
  e.respondWith(
    net
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true })
        .then((hit) => hit || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error())))
  );
});

/* 알림을 누르면 열려 있는 앱 창으로 간다 */
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const win = list.find((c) => 'focus' in c);
      return win ? win.focus() : self.clients.openWindow('./#/timer');
    })
  );
});
