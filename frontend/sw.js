/* 英语学习小助手 Service Worker */
const CACHE = 'english-app-v364';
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

// BUG-PERF-007 · iOS 主屏冷启动致命白屏兜底：
// iOS 长时间不用会清理 Cache Storage 并冻结 SW。此时 caches.match() 返回空，
// 若只剩一个永不 settle 的 Promise（fetch / e.preloadResponse），respondWith()
// 就永远不交出 HTML，浏览器只会显示系统白色启动图，页面代码根本没有机会执行。
// 修复原则：导航请求必须「硬超时竞速 + 内联兜底壳」，任何情况下都在有限时间内交出 HTML。
const NAV_TIMEOUT_MS = 2500;  // 网络阶段硬上限：iOS 冷启动慢网需留足时间拿到真实 HTML
const CACHE_TIMEOUT_MS = 800; // 缓存查询硬上限：冷设备 Cache Storage 可能极慢或冻结，短超时即转入网络
const NAV_DEADLINE = Symbol('nav-deadline');

function deadline(ms) {
  return new Promise((resolve) => setTimeout(() => resolve(NAV_DEADLINE), ms));
}

function isResponse(v) {
  return !!(v && typeof v.status === 'number' && typeof v.text === 'function');
}

// 只接受「有效 Response」或「超时信号」作为竞速终点；
// null / 非 Response（例如未启用 preload 时 preloadResponse 解析为 null）会被忽略，
// 避免空值抢先赢得竞速、提前落到兜底壳而丢掉本可成功的网络响应。
function firstValid(promises, timer) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (v) => { if (!settled) { settled = true; resolve(v); } };
    promises.forEach((p) => {
      Promise.resolve(p).then((v) => {
        if (v === NAV_DEADLINE || (isResponse(v) && v.ok)) finish(v);
      }).catch(() => {});
    });
    timer.then(finish);
  });
}

// 完全自包含的兜底壳：内联样式 + 内联脚本，不依赖任何缓存或网络资源。
// 保证「SW 已交出 HTML」这一步一定成立，用户看到的是可点击的年级卡而非白屏。
function inlineShell() {
  const html = `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1,user-scalable=no">
<meta name="theme-color" content="#6c63ff">
<title>英语学习小助手</title>
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:-apple-system,'PingFang SC','Microsoft YaHei',sans-serif;background:#f0f4ff;color:#333;min-height:100vh}
.hd{height:60px;display:flex;align-items:center;padding:0 20px;background:linear-gradient(135deg,#4f9fff,#6c63ff);color:#fff;font-size:19px;font-weight:700;box-shadow:0 2px 12px rgba(79,159,255,.35)}
.wrap{max-width:480px;margin:0 auto;padding:26px 20px}
.tip{font-size:14px;color:#6c63ff;font-weight:600;margin:0 0 18px 4px}
.g{display:flex;align-items:center;gap:14px;background:#fff;border-radius:16px;padding:16px;margin-bottom:14px;box-shadow:0 2px 8px rgba(0,0,0,.06);font-size:16px;cursor:pointer}
.g span{width:34px;height:34px;border-radius:10px;flex:0 0 34px;background:linear-gradient(135deg,#4f9fff,#6c63ff);color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:17px}
.btn{display:block;width:100%;padding:14px;border:0;border-radius:12px;background:linear-gradient(135deg,#4f9fff,#6c63ff);color:#fff;font-size:16px;font-weight:700;cursor:pointer;margin-top:18px}
</style></head><body>
<div class="hd">📚 英语学习</div>
<div class="wrap">
<div class="tip" id="tip">正在重新连接，点年级可直接重试</div>
<div class="g" onclick="retry()"><span>📖</span>三年级（上）</div>
<div class="g" onclick="retry()"><span>📗</span>三年级（下）</div>
<div class="g" onclick="retry()"><span>📘</span>四年级（上）</div>
<div class="g" onclick="retry()"><span>📙</span>四年级（下）</div>
<div class="g" onclick="retry()"><span>📕</span>五年级（上）</div>
<div class="g" onclick="retry()"><span>📔</span>五年级（下）</div>
<button class="btn" onclick="retry()">🔄 重新加载</button>
</div>
<script>
function retry(){
  var n=0;try{n=parseInt(sessionStorage.getItem('__navRetry')||'0',10)||0}catch(e){}
  n++;try{sessionStorage.setItem('__navRetry',String(n))}catch(e){}
  if(n>=2){
    try{navigator.serviceWorker&&navigator.serviceWorker.getRegistrations&&navigator.serviceWorker.getRegistrations().then(function(rs){rs.forEach(function(r){r.unregister()})}).catch(function(){})}catch(e){}
    try{caches.keys&&caches.keys().then(function(ks){ks.filter(function(k){return k.indexOf('english-app-')===0}).forEach(function(k){caches.delete(k)})}).catch(function(){})}catch(e){}
  }
  try{document.getElementById('tip').textContent='正在重新加载，请稍候…'}catch(e){}
  var u=new URL(location.href);u.searchParams.set('_t',Date.now());location.replace(u.toString());
}
</script></body></html>`;
  return new Response(html, {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

function backgroundRefresh(request) {
  try {
    fetch(request)
      .then((resp) => {
        if (resp && resp.status === 200) {
          const clone = resp.clone();
          caches.open(CACHE).then((c) => c.put(request, clone)).catch(() => {});
        }
      })
      .catch(() => {});
  } catch (e) {}
}

// 导航请求解析：分两阶段、各自独立硬超时，绝不让 respondWith 无期限挂起。
// BUG-PERF-008：两阶段若共用同一 timer，iOS 冷启动时 caches.match() 变慢会吃掉
// 整个 2.5s 预算，网络阶段几乎立刻超时 → 真实 HTML 永远返回不了，只能出兜底壳
// （表现为「白屏后一直出不来内容 / 只看到重试页」）。因此缓存用短超时、网络用全新超时。
async function resolveNavigation(request, event) {
  // 1) 缓存命中：命中即返回，网络后台刷新（stale-while-revalidate）
  //    缓存查询单独限时 800ms；超时/挂起视作未命中，立即转入网络，不消耗网络预算。
  let cached = null;
  try {
    cached = await Promise.race([
      caches.match(request, { ignoreSearch: true }).catch(() => null),
      deadline(CACHE_TIMEOUT_MS),
    ]);
  } catch (e) { cached = null; }
  if (isResponse(cached) && cached.ok) {
    backgroundRefresh(request);
    return cached;
  }

  // 2) 缓存未命中（iOS 清理 Cache Storage 的典型场景）：网络与预载一起竞速。
  //    使用「全新」的 2.5s 计时器，确保慢缓存查询不会挤占网络等待时间。
  const netTimer = deadline(NAV_TIMEOUT_MS);
  const racers = [
    fetch(request).then((resp) => {
      if (resp && resp.status === 200) {
        const clone = resp.clone();
        caches.open(CACHE).then((c) => c.put(request, clone)).catch(() => {});
      }
      return resp.ok ? resp : null;
    }).catch(() => null),
    netTimer,
  ];
  if (event && event.preloadResponse) {
    racers.push(event.preloadResponse.then((resp) => (isResponse(resp) && resp.ok ? resp : null)).catch(() => null));
  }

  const winner = await firstValid(racers, netTimer);
  if (isResponse(winner) && winner.ok) return winner;
  return inlineShell();
}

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
    // BUG-PERF-007：导航响应必须有限时间内落地。
    // resolveNavigation 内部把「缓存查询 / 网络 / preloadResponse」全部与硬超时竞速，
    // 任一环节挂起或失败都会回落到内联兜底壳，respondWith 永远不会无期限挂起。
    e.respondWith(resolveNavigation(e.request, e));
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
