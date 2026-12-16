/*
 * TC-053 / TC-079：清缓存后仍显示旧页面自愈（BUG-CACHE-001）+ 首次进入不二次重载
 * 抽取 frontend/index.html 里真实的强制刷新脚本 + SW 注册脚本，最小 DOM/BOM 桩执行，验证：
 *   1a. 首次进入（无标记、无旧 SW 接管）：不注销、不清缓存、不重载，直接写标记 v360（修复首次打开白屏）
 *   1b. 旧版升级（标记 v329 != 内嵌 v360）：注销全部 SW、只删 HTML 缓存条目（保留音频）、写标记、带 _v 重载
 *   1c. localStorage 被清但旧 SW 仍在接管（controller 存在）：仍走清理 + 重载
 *   2. 再次进入（标记已写）：直接跳过，不清缓存不重载（避免每次打开都清）
 *   3. SW 注册 URL 带当前查询串（sharecode/_v 透传），解决裸 sw.js 返回 HTML 的问题
 *   4. 双份文件一致 + SW 版本 v360
 *   5. HTML 含禁缓存 meta
 * 纯 Node 逻辑，无 CDP / 服务依赖。
 */
const fs = require('fs');
const vm = require('vm');
const assert = require('assert');
function __idx(p) { return fs.readFileSync(p, 'utf8') + fs.readFileSync(String(p).replace(/index\.html$/, 'app.js'), 'utf8') + '</script>'; }

const html = __idx('frontend/index.html');
let pass = 0, fail = 0;
function check(name, cond) {
  if (cond) { pass++; console.log('  [PASS]', name); }
  else { fail++; console.log('  [FAIL]', name); }
}

// ---- 抽取真实脚本 ----
function extractBetween(s, startMark, endMark) {
  const s0 = s.indexOf(startMark);
  if (s0 < 0) throw new Error('start not found: ' + startMark);
  const s1 = s.indexOf(endMark, s0);
  if (s1 < 0) throw new Error('end not found: ' + endMark);
  return s.slice(s0, s1 + endMark.length);
}
const busterSrc = extractBetween(html, '<!-- 强制版本更新', '</script>');
const busterCode = busterSrc.slice(busterSrc.indexOf('<script>') + 8, busterSrc.lastIndexOf('</script>'));
const swSrcRaw = extractBetween(html, "// 注册 Service Worker", "  }\n</script>");
const swSrc = swSrcRaw.slice(0, swSrcRaw.lastIndexOf('</script>'));

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

function runBuster(opt) {
  const state = {
    unregistered: 0, cacheKeys: 0, deletedHtml: [], deletedAudio: [], deletedCaches: [],
    flag: opt.flag === undefined ? null : opt.flag, replaced: [], timer: null, fetched: 0,
    fetchedUrl: null,
  };
  const htmlReq = (p) => ({ url: 'https://x.app.workbuddy.host' + p });
  const sandbox = {
    document: { querySelector(sel) { return sel === 'meta[name="app-version"]' ? { getAttribute() { return opt.meta || 'v360'; } } : null; } },
    localStorage: {
      getItem(k) { return k === '__app_ver' ? state.flag : null; },
      setItem(k, v) { if (k === '__app_ver') state.flag = v; }
    },
    navigator: {
      serviceWorker: {
        controller: opt.controller ? {} : null,
        getRegistrations() {
          return Promise.resolve([{ unregister: () => { state.unregistered++; return Promise.resolve(true); } }]);
        }
      }
    },
    caches: {
      keys() { state.cacheKeys++; return Promise.resolve(['english-app-v329']); },
      delete(k) { state.deletedCaches.push(k); return Promise.resolve(true); },
      open(k) {
        return Promise.resolve({
          keys() {
            return Promise.resolve([
              htmlReq('/'), htmlReq('/index.html'), htmlReq('/?sharecode=X'),
              htmlReq('/points-shop.js'), htmlReq('/data/words.json'), htmlReq('/audio/abc.mp3')
            ]);
          },
          delete(req) {
            const p = new URL(req.url).pathname;
            if (p.endsWith('.mp3')) state.deletedAudio.push(p); else state.deletedHtml.push(p);
            return Promise.resolve(true);
          }
        });
      }
    },
    URL: URL,
    URLSearchParams: URLSearchParams,
    sessionStorage: { getItem() { return null; }, setItem() {} },
    fetch(u) { state.fetched++; state.fetchedUrl = u; return Promise.resolve({ ok: true, json() { return Promise.resolve({ version: 'v360' }); } }); },
    Promise: Promise,
    setTimeout(fn, ms) { state.timer = { fn, ms }; },
    console: console
  };
  sandbox.location = { href: 'https://x.app.workbuddy.host/?sharecode=ECJMTYB3H4', search: '?sharecode=ECJMTYB3H4', replace(t) { state.replaced.push(t); } };
  sandbox.window = sandbox;
  vm.runInContext(busterCode, vm.createContext(sandbox));
  return state;
}

(async function main() {
  console.log('=== 场景 1a：首次进入（无标记、无旧 SW 接管）→ 不清理不重载 ===');
  {
    const st = runBuster({ flag: null, controller: false });
    await sleep(40);
    check('首次进入不注销 SW', st.unregistered === 0);
    check('首次进入不触碰缓存', st.cacheKeys === 0);
    check('首次进入不重载（整页只加载一次）', st.replaced.length === 0 && st.timer === null);
    check('首次进入直接写标记 v360', st.flag === 'v360');
    check('首次进入不发 version.json 探针', st.fetched === 0);
  }

  console.log('=== 场景 1b：旧版升级（标记 v329 != 内嵌 v360）→ 清理 + 重载 ===');
  {
    const st = runBuster({ flag: 'v329', controller: false });
    await sleep(40);
    check('注销全部 SW（>=1）', st.unregistered >= 1);
    check('标记写入 v360', st.flag === 'v360');
    check('删除 HTML 缓存条目（index.html + / + 带sharecode根）', st.deletedHtml.length >= 2);
    check('保留音频缓存（未删 mp3）', st.deletedAudio.length === 0);
    check('重载带 _v=v360 且保留 sharecode', st.replaced.length >= 1 && /_v=v360/.test(st.replaced[0]) && /sharecode=ECJMTYB3H4/.test(st.replaced[0]));
    check('兜底定时器 800ms 存在', st.timer && st.timer.ms === 800);
  }

  console.log('=== 场景 1c：localStorage 被清但旧 SW 仍接管（controller 存在）→ 清理 + 重载 ===');
  {
    const st = runBuster({ flag: null, controller: true });
    await sleep(40);
    check('旧 SW 残留时仍清理旧缓存', st.unregistered >= 1 && st.replaced.length >= 1);
    check('旧 SW 残留时重载带 _v=v360', st.replaced.some(r => /_v=v360/.test(r)));
  }

  console.log('=== 场景 2：再次进入（标记已写）===');
  {
    const state = { unregistered: 0, deleted: 0, replaced: [] };
    const sb = {
      localStorage: { getItem(k) { return k === '__app_ver' ? 'v360' : null; }, setItem() { throw new Error('不应重写标记'); } },
      document: { querySelector(sel) { return sel === 'meta[name="app-version"]' ? { getAttribute() { return 'v360'; } } : null; } },
      navigator: { serviceWorker: { controller: {}, getRegistrations() { state.unregistered++; return Promise.resolve([]); } } },
      caches: { keys() { state.deleted++; return Promise.resolve([]); } },
      URL: URL, URLSearchParams: URLSearchParams, Promise: Promise, setTimeout(fn, ms) {}, console: console,
      sessionStorage: { getItem() { return null; }, setItem() {} },
      fetch() { return Promise.resolve({ ok: true, json() { return Promise.resolve({ version: 'v360' }); } }); }
    };
    sb.location = { href: 'https://x/?sharecode=X', search: '?sharecode=X', replace(t) { state.replaced.push(t); } };
    sb.window = sb;
    vm.runInContext(busterCode, vm.createContext(sb));
    await sleep(40);
    check('不注销 SW', state.unregistered === 0);
    check('不触碰缓存', state.deleted === 0);
    check('不重载', state.replaced.length === 0);
  }

  console.log('=== 场景 3：SW 注册 URL 透传查询串 ===');
  {
    const st = { urls: [] };
    const sb = {
      navigator: { serviceWorker: { register(u) { st.urls.push(u); return Promise.resolve({ update: () => Promise.resolve() }); } } },
      location: { search: '?sharecode=ECJMTYB3H4&_v=v360', href: 'https://x/?sharecode=ECJMTYB3H4', replace() {} },
      URLSearchParams: URLSearchParams, URL: URL,
      addEventListener(ev, fn) { if (ev === 'load') sb.__load = fn; },
      console: { warn() {} }, Promise: Promise
    };
    sb.window = sb;
    vm.runInContext(swSrc, vm.createContext(sb));
    sb.__load();
    check('SW URL 带 sharecode + _v', st.urls.length === 1 && /sw\.js\?sharecode=ECJMTYB3H4&_v=v360/.test(st.urls[0]));
  }

  console.log('=== 场景 4：静态一致性 ===');
  check('index 双份一致', __idx('frontend/index.html') === __idx('docs/index.html'));
  check('sw 双份一致', fs.readFileSync('frontend/sw.js', 'utf8') === fs.readFileSync('docs/sw.js', 'utf8'));
  check('SW 版本 v360', /english-app-v360/.test(fs.readFileSync('frontend/sw.js', 'utf8')));
  check('HTML 含禁缓存 meta', /Cache-Control.*no-store/.test(html));
  check('全部文件纯 LF', ['frontend/index.html', 'docs/index.html', 'frontend/sw.js', 'docs/sw.js'].every(f => !fs.readFileSync(f).includes(Buffer.from('\r\n'))));

  console.log('\n=== 汇总 ===');
  console.log('PASS=' + pass + ' FAIL=' + fail);
  if (fail) process.exitCode = 1;
})();
