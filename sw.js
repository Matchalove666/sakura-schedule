/* 樱花课程表 · 离线缓存（只在 http/https 下注册）
   策略：先给缓存，后台再更新（stale-while-revalidate）
   VERSION 在发布时由 npm run build:pwa 注入为 package.json 的版本号，
   保证每次升级都会生成新缓存名，避免旧资源残留。 */
const VERSION = '1.63.3';
const CACHE = 'sakura-schedule-v' + VERSION;
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './assets/css/tokens.css',
  './assets/css/day-font.css',
  './assets/css/base.css',
  './assets/css/views.css',
  './assets/css/components.css',
  './assets/css/timetable.css',
  './assets/css/profile.css',
  './assets/css/features.css',
  './assets/css/import.css',
  './assets/css/polish.css',
  './assets/js/domain.js',
  './assets/js/store.js',
  './assets/js/sync-crypto.js',
  './assets/js/sync.js',
  './assets/js/webdav.js',
  './assets/js/secret.js',
  './assets/js/holidays.js',
  './assets/js/native.js',
  './assets/js/i18n.js',
  './assets/js/ai.js',
  './assets/js/importer.js',
  './assets/js/memo-importer.js',
  './assets/js/edu.js',
  './assets/js/schools.js',
  './assets/js/context.js',
  './assets/js/feedback.js',
  './assets/js/release-notes.js',
  './assets/js/ui.js',
  './assets/js/ui-import.js',
  './assets/js/ui-settings.js',
  './assets/js/ui-ai.js',
  './assets/js/ui-gestures.js',
  './assets/js/ui-actions.js',
  './assets/js/main.js',
  './assets/js/vendor/qrcode.js',
  './assets/js/vendor/pdf.min.js',
  './assets/js/vendor/pdf-worker-src.js',
  './assets/js/vendor/xlsx.full.min.js',
  './assets/js/vendor/mammoth.browser.min.js',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  const skipCachePut = req.mode === 'navigate' && url.search.indexOf('import=') >= 0;

  event.respondWith(
    caches.match(req).then(hit => {
      const fresh = fetch(req).then(res => {
        if (res && res.ok && !skipCachePut) {
          const copy = res.clone();
          caches.open(CACHE).then(cache => cache.put(req, copy)).catch(() => {});
        }
        return res;
      }).catch(() => {
        if (hit) return hit;
        /* 只有页面导航才兜底到 index.html；静态资源离线时不能拿 HTML 充数 */
        if (req.mode === 'navigate') return caches.match('./index.html');
        return new Response('', { status: 503, statusText: 'Offline' });
      });
      if (hit) {
        event.waitUntil(fresh.catch(() => {}));
        return hit;
      }
      return fresh;
    })
  );
});
