/*
 * TC-061：缓存死锁——设备卡在旧 HTML，内嵌版本==本地标记导致自愈跳过（BUG-CACHE-003）
 * 抽取 frontend/index.html 真实自愈脚本 + SW 注册脚本 + sw.js activate，最小桩执行，验证：
 *   1. version.json 存在、双份一致、版本=v363
 *   2. 自愈快路径：标记 != 内嵌 → 清理重载
 *   3. 死锁兜底：标记 == 内嵌旧版但线上 version.json 更高 → 探针触发清理重载（核心）
 *   4. 桌面 PWA：location 无 sharecode 时，自愈重载与 SW 注册都补默认 sharecode
 *   5. SW activate：新 SW 接管后通知受控页面 reload
 *   6. 双份一致 + 纯 LF
 * 纯 Node 逻辑，无 CDP / 服务依赖。
 */
const fs = require('fs');
const vm = require('vm');
function __idx(p) { return fs.readFileSync(p, 'utf8') + fs.readFileSync(String(p).replace(/index\.html$/, 'app.js'), 'utf8') + '</script>'; }

let pass = 0, fail = 0;
function check(name, cond) {
  if (cond) { pass++; console.log('  [PASS]', name); }
  else { fail++; console.log('  [FAIL]', name); }
}
function extractBetween(s, startMark, endMark) {
  const s0 = s.indexOf(startMark);
  if (s0 < 0) throw new Error('start not found: ' + startMark);
  const s1 = s.indexOf(endMark, s0);
  if (s1 < 0) throw new Error('end not found: ' + endMark);
  return s.slice(s0, s1 + endMark.length);
}

const HTML = __idx('frontend/index.html');
const SWJS = fs.readFileSync('frontend/sw.js', 'utf8');

console.log('=== 场景 1：version.json 探针文件 ===');
{
  const vj = fs.readFileSync('frontend/version.json', 'utf8');
  check('version.json 存在且为 JSON', /^\s*\{.*"version".*\}\s*$/.test(vj));
  check('version.json 版本=v363', /"version"\s*:\s*"v363"/.test(vj));
  check('version.json 双份一致', fs.readFileSync('frontend/version.json','utf8') === fs.readFileSync('docs/version.json','utf8'));
  check('sw.js 不预缓存 version.json（探针须走网络 no-store）', !/['"]\.\/version\.json['"]/.test(SWJS));
}

const busterSrc = extractBetween(HTML, '<!-- 强制版本更新', '</script>');
const busterCode = busterSrc.slice(busterSrc.indexOf('<script>') + 8, busterSrc.lastIndexOf('</script>'));

function runSelfHeal(opt) {
  const state = { unregister: 0, deleted: [], replaced: [], fetched: null, mark: opt.mark, session: {} };
  const sb = {
    document: { querySelector(sel) { return sel === 'meta[name="app-version"]' ? { getAttribute() { return opt.meta || 'v363'; } } : null; } },
    localStorage: {
      getItem(k) { return k === '__app_ver' ? state.mark : null; },
      setItem(k, v) { if (k === '__app_ver') state.mark = v; }
    },
    sessionStorage: { getItem(k) { return state.session[k] || null; }, setItem(k, v) { state.session[k] = v; } },
    navigator: { serviceWorker: { getRegistrations() {
      return Promise.resolve([{ unregister() { state.unregister++; return Promise.resolve(true); } }]);
    } } },
    caches: { keys() { return Promise.resolve(['english-app-v330']); },
      open(k) { return Promise.resolve({ keys() { return Promise.resolve([{ url: 'https://x/index.html' }, { url: 'https://x/a.mp3' }]); },
        delete(req) { state.deleted.push(req.url); return Promise.resolve(true); } }); } },
    fetch(u, o) { state.fetched = { u, o }; return Promise.resolve({ ok: true, json() { return Promise.resolve({ version: opt.online || 'v363' }); } }); },
    URL: URL, URLSearchParams: URLSearchParams, Promise: Promise, console: console,
    setTimeout(fn, ms) { state.timer = { fn, ms }; }
  };
  sb.location = { href: opt.href || 'https://x.app.workbuddy.host/?sharecode=ECJMTYB3H4',
    search: opt.search || '?sharecode=ECJMTYB3H4', replace(t) { state.replaced.push(t); } };
  sb.window = sb;
  vm.runInContext(busterCode, vm.createContext(sb));
  return state;
}

console.log('\n=== 场景 2：快路径（标记 != 内嵌版本）===');
(function () {
  const st = runSelfHeal({ mark: 'v330', online: 'v363' });
  setTimeout(function () {
    check('注销旧 SW', st.unregister === 1);
    check('重载到 v363', st.replaced.some(r => /_v=v363/.test(r)));
  }, 30);
})();

console.log('\n=== 场景 3：死锁兜底（标记==内嵌旧版，线上更高）===');
(function () {
  const st = runSelfHeal({ mark: 'v336', meta: 'v336', online: 'v363' });
  setTimeout(function () {
    check('发起 version.json 探针', st.fetched && st.fetched.u.indexOf('version.json') >= 0);
    check('探针透传 sharecode', st.fetched && st.fetched.u.indexOf('sharecode=ECJMTYB3H4') >= 0);
    check('探针用 no-store', st.fetched && st.fetched.o && st.fetched.o.cache === 'no-store');
    check('死锁被破解：注销旧 SW', st.unregister === 1);
    check('死锁被破解：重载到线上 v363', st.replaced.some(r => /_v=v363/.test(r)));
  }, 30);
})();

console.log('\n=== 场景 4：桌面 PWA 无 sharecode 补默认值 ===');
(function () {
  const st = runSelfHeal({ mark: 'v336', meta: 'v363', online: 'v363',
    href: 'https://x.app.workbuddy.host/', search: '' });
  setTimeout(function () {
    check('重载 URL 补默认 sharecode=ECJMTYB3H4', st.replaced.some(r => /sharecode=ECJMTYB3H4/.test(r)));
    // 快路径直接重载，探针在重载后的页面才执行；这里另造一个「标记==内嵌+无sharecode」场景验证探针补码
    const st2 = runSelfHeal({ mark: 'v336', meta: 'v336', online: 'v363',
      href: 'https://x.app.workbuddy.host/', search: '' });
    setTimeout(function () {
      check('探针 URL 在无 sharecode 时补默认值', st2.fetched && st2.fetched.u.indexOf('sharecode=ECJMTYB3H4') >= 0);
    }, 20);
  }, 30);
})();

console.log('\n=== 场景 5：SW 注册无 sharecode 补默认值 + activate 通知 reload ===');
(function () {
  const swRegSrc = extractBetween(HTML, '// 注册 Service Worker', "console.warn('SW 注册失败', e);\n      });\n    });\n  }");
  const urls = [];
  const sb = {
    navigator: { serviceWorker: {
      register(u) { urls.push(u); return Promise.resolve({ update: () => Promise.resolve() }); }
    } },
    location: { search: '', href: 'https://x/', replace() {} },
    URLSearchParams: URLSearchParams, URL: URL,
    console: { warn() {} }, Promise: Promise
  };
  sb.window = sb;
  sb.addEventListener = function (ev, fn) { if (ev === 'load') sb.__load = fn; };
  vm.runInContext(swRegSrc, vm.createContext(sb));
  sb.__load();
  check('SW 注册无 sharecode 时补默认值', urls.length === 1 && /sharecode=ECJMTYB3H4/.test(urls[0]));

  check('SW activate 通知页面 reload', /clients\.matchAll/.test(SWJS) && /app-reload/.test(SWJS));
  check('SW activate 清理旧缓存', /k !== CACHE/.test(SWJS) && /caches\.delete\(k\)/.test(SWJS));
  check('页面监听 app-reload 消息', /data\.type === 'app-reload'/.test(HTML));
})();

setTimeout(function () {
  console.log('\n=== 场景 6：静态一致性 ===');
  check('index 双份一致', __idx('frontend/index.html') === __idx('docs/index.html'));
  check('sw 双份一致', fs.readFileSync('frontend/sw.js','utf8') === fs.readFileSync('docs/sw.js','utf8'));
  check('内嵌版本 v363', /app-version" content="v363"/.test(HTML));
  check('SW 缓存版本 v363', /english-app-v363/.test(SWJS));
  check('全部文件纯 LF', ['frontend/index.html','docs/index.html','frontend/sw.js','docs/sw.js','frontend/version.json','docs/version.json']
    .every(f => !fs.readFileSync(f).includes(Buffer.from('\r\n'))));

  console.log('\n=== 汇总 ===');
  console.log('PASS=' + pass + ' FAIL=' + fail);
  if (fail) process.exitCode = 1;
}, 80);
