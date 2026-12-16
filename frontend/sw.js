/* 英语学习小助手 Service Worker */
const CACHE = 'english-app-v362';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './fflate.js',
  './app.min.js',
  './api-shim.js',
  './points-shop.js',
  './manifest.json',
  './share.html',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './avatars/avatar_dino.webp',
  './avatars/avatar_garden.webp',
  './avatars/avatar_bakery.webp',
  './avatars/avatar_cute_4.webp',
  './avatars/avatar_pixel.webp',
  './avatars/avatar_ice.webp',
  './avatars/avatar_star.webp',
  './avatars/avatar_school_4.webp',
  './avatars/avatar_ocean.webp',
  './avatars/avatar_space.webp',
  './avatars/avatar_racer.webp',
  './avatars/avatar_tech_4.webp',
  './avatars/avatar_unicorn.webp',
  './avatars/avatar_hero.webp',
  './avatars/avatar_forest.webp',
  './avatars/avatar_hero_4.webp',
  './avatars/avatar_girl_1.webp',
  './avatars/avatar_girl_2.webp',
  './avatars/avatar_girl_3.webp',
  './avatars/avatar_girl_4.webp',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => {
        const oldKeys = keys.filter((k) => k !== CACHE);
        return Promise.all(oldKeys.map((k) => caches.delete(k))).then(() => oldKeys.length > 0);
      })
      .then((hadOld) => self.clients.claim().then(() => hadOld))
      .then((hadOld) => {
        // 仅「升级」（存在旧版缓存）才通知已打开页面重载；
        // 首次安装没有旧页面需要替换，通知会让首次打开再重载一次（白屏主因）。
        if (!hadOld) return null;
        return (self.clients.matchAll ? self.clients.matchAll({ type: 'window', includeUncontrolled: true }) : Promise.resolve([]))
          .then((clients) => Promise.all(clients.map((c) => {
            try {
              const u = new URL(c.url);
              // 版本不同才通知重载，避免同版本反复 reload
              if (u.searchParams.get('_v') === CACHE.replace('english-app-', '')) return null;
              return c.postMessage({ type: 'app-reload', version: CACHE.replace('english-app-', '') });
            } catch (err) { return null; }
          })));
      })
      .catch(() => {})
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;

  const path = url.pathname;

  // index.html 走网络优先（保证拿到最新版本，避免缓存旧页面）
  const isHtml = path.endsWith('/') || path.endsWith('/index.html') || path.endsWith('.html');
  // 音频走缓存优先：文件名带内容哈希，命中缓存即秒开，弱网/离线不受网络波动影响
  const isAudio = /\.(wav|mp3|ogg|m4a|aac)$/i.test(path);

  if (isAudio) {
    e.respondWith(
      caches.match(e.request).then((cached) => {
        if (cached) return cached;
        return fetch(e.request).then((resp) => {
          if (resp && resp.status === 200) {
            const clone = resp.clone();
            caches.open(CACHE).then((c) => c.put(e.request, clone));
          }
          return resp;
        });
      })
    );
    return;
  }

  if (isHtml) {
    // HTML：缓存优先 + 后台刷新（stale-while-revalidate）
    // 弱网/移动网络下直接从本地缓存秒开，不再每次等网络往返；后台拉新版更新缓存。
    // 若线上已发新版，页面内 version.json 探针会触发清理重载，旧缓存不会长期滞留。
    e.respondWith(
      caches.match(e.request, { ignoreSearch: true }).then((cached) => {
        const network = fetch(e.request)
          .then((resp) => {
            if (resp && resp.status === 200) {
              const clone = resp.clone();
              caches.open(CACHE).then((c) => c.put(e.request, clone));
            }
            return resp;
          })
          .catch(() => cached);
        return cached || network;
      })
    );
    return;
  }

  // 其他静态资源（js/json/图标等）缓存优先，离线可用
  e.respondWith(
    caches.match(e.request).then((cached) => {
      const network = fetch(e.request).then((resp) => {
        if (resp && resp.status === 200) {
          const clone = resp.clone();
          caches.open(CACHE).then((c) => c.put(e.request, clone));
        }
        return resp;
      }).catch(() => cached);
      return cached || network;
    })
  );
});
