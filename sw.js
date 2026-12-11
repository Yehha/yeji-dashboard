/* 자두 비서실 — 홈 화면 웹앱(PWA) 서비스 워커
 *
 * 원칙: 새 내용이 올라오면 바로 보여야 한다.
 *  - 화면(HTML)은 항상 네트워크를 먼저 시도하고, 실패했을 때만 캐시로 연다.
 *    (아침마다 갱신되는 대시보드라 오래된 사본이 먼저 뜨면 안 된다.)
 *  - 아이콘·매니페스트 같은 정적 파일은 캐시를 먼저 쓰고 뒤에서 조용히 갱신한다.
 *  - 캐시 키는 항상 URL 문자열로 저장한다(주소 뒤 ?쿼리는 화면 키에서 뺀다).
 */
const CACHE = 'jadu-office-v23';
const PRECACHE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => Promise.all(
        PRECACHE.map((url) => cache.add(url).catch(() => undefined))
      ))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const accept = request.headers.get('accept') || '';
  const isHTML = request.mode === 'navigate'
    || accept.indexOf('text/html') !== -1
    || url.pathname.endsWith('/')
    || url.pathname.endsWith('.html');

  if (isHTML) {
    // 화면: network-first (쿼리스트링은 키에서 뺀다)
    const key = url.origin + url.pathname;
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE)
              .then((cache) => cache.put(key, copy))
              .catch(() => undefined);
          }
          return response;
        })
        .catch(() => caches.match(key).then((hit) =>
          hit || caches.match('./index.html') || caches.match('./')
        ))
    );
    return;
  }

  // 그 밖의 파일: stale-while-revalidate
  const key = url.href;
  event.respondWith(
    caches.match(key).then((hit) => {
      const fresh = fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE)
              .then((cache) => cache.put(key, copy))
              .catch(() => undefined);
          }
          return response;
        })
        .catch(() => hit);
      return hit || fresh;
    })
  );
});
