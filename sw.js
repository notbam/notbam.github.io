/* 낮저밤이 · NOTBAM — 홈 화면 설치(PWA)용 최소 서비스 워커
 * 캐시를 두지 않는다. 모든 요청은 그대로 네트워크로 통과시키므로
 * 사이트를 고치면 설치한 앱에도 바로 반영된다.
 */
self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    // 이전 버전이 남긴 캐시가 있으면 정리
    try {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    } catch (e) {}
    await self.clients.claim();
  })());
});

// pass-through: 가로채지 않고 브라우저 기본 동작에 맡긴다.
self.addEventListener('fetch', () => {});
