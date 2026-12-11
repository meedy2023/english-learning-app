/*
 * TC-053：旧 SW 缓存导致清缓存后仍看到旧页面（BUG-CACHE-001）
 * 抽取 frontend/index.html 里真实的强制刷新脚本 + SW 注册脚本，最小 DOM/BOM 桩执行，验证：
 *   1. 首次进入（无标记）：注销全部 SW、只删 HTML 缓存条目（保留音频）、写标记、带 _v 重载
 *   2. 再次进入（标记已写）：直接跳过，不清缓存不重载（避免每次打开都清）
 *   3. SW 注册 URL 带当前查询串（sharecode/_v 透传），解决裸 sw.js 返回 HTML 的问题
 *   4. 双份文件一致 + SW 版本 v358
 *   5. HTML 含禁缓存 meta
 * 纯 Node 逻辑，无 CDP / 服务依赖。
 */
const fs = require('fs');
const vm = require('vm');
const assert = require('assert');

const html = fs.readFileSync('frontend/index.html', 'utf8');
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

console.log('=== 场景 1：首次进入（无标记）===');
(function () {
  const state = { unregistered: 0, deletedHtml: [], deletedAudio: [], flag: null, replaced: [], timer: null };
  const htmlReq = (p) => ({ url: 'https://x.app.workbuddy.host' + p });
  function makeSandbox() {
    const sandbox = {
      document: { querySelector(sel) { return sel === 'meta[name="app-version"]' ? { getAttribute() { return 'v358'; } } : null; } },
      localStorage: {
        getItem(k) { return k === '__app_ver' ? state.flag : null; },
        setItem(k, v) { if (k === '__app_ver') state.flag = v; }
      },
      navigator: {
        serviceWorker: {
          getRegistrations() {
            return Promise.resolve([{ unregister: () => { state.unregistered++; return Promise.resolve(true); } }]);
          }
        }
      },
      caches: {
        keys() { return Promise.resolve(['english-app-v329']); },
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
      fetch() { return Promise.resolve({ ok: true, json() { return Promise.resolve({ version: 'v358' }); } }); },
      Promise: Promise,
      setTimeout(fn, ms) { state.timer = { fn, ms }; },
      console: console
    };
    sandbox.location = { href: 'https://x.app.workbuddy.host/?sharecode=ECJMTYB3H4', search: '?sharecode=ECJMTYB3H4', replace(t) { state.replaced.push(t); } };
    sandbox.window = sandbox;
    return sandbox;
  }
  const ctx = vm.createContext(makeSandbox());
  vm.runInContext(busterCode, ctx);
  // 等微任务 + 触发定时器兜底
  setTimeout(() => {
    check('注销全部 SW（>=1）', state.unregistered >= 1);
    check('标记写入 v358', state.flag === 'v358');
    check('删除 HTML 缓存条目（index.html + / + 带sharecode根）', state.deletedHtml.length >= 2);
    check('保留音频缓存（未删 mp3）', state.deletedAudio.length === 0);
    check('重载带 _v=v358 且保留 sharecode', state.replaced.length >= 1 && /_v=v358/.test(state.replaced[0]) && /sharecode=ECJMTYB3H4/.test(state.replaced[0]));
    check('兜底定时器 800ms 存在', state.timer && state.timer.ms === 800);

    console.log('=== 场景 2：再次进入（标记已写）===');
    (function () {
      const st2 = { unregistered: 0, deleted: 0, replaced: [] };
      const sb = {
        localStorage: { getItem(k) { return k === '__app_ver' ? 'v358' : null; }, setItem() { throw new Error('不应重写标记'); } },
        document: { querySelector(sel) { return sel === 'meta[name="app-version"]' ? { getAttribute() { return 'v358'; } } : null; } },
        navigator: { serviceWorker: { getRegistrations() { st2.unregistered++; return Promise.resolve([]); } } },
        caches: { keys() { st2.deleted++; return Promise.resolve([]); } },
        URL: URL, URLSearchParams: URLSearchParams, Promise: Promise, setTimeout(fn, ms) {}, console: console,
        sessionStorage: { getItem() { return null; }, setItem() {} },
        fetch() { return Promise.resolve({ ok: true, json() { return Promise.resolve({ version: 'v358' }); } }); }
      };
      sb.location = { href: 'https://x/?sharecode=X', search: '?sharecode=X', replace(t) { st2.replaced.push(t); } };
      sb.window = sb;
      vm.runInContext(busterCode, vm.createContext(sb));
      check('不注销 SW', st2.unregistered === 0);
      check('不触碰缓存', st2.deleted === 0);
      check('不重载', st2.replaced.length === 0);
    })();

    console.log('=== 场景 3：SW 注册 URL 透传查询串 ===');
    (function () {
      const st3 = { urls: [] };
      const sb = {
        navigator: { serviceWorker: { register(u) { st3.urls.push(u); return Promise.resolve({ update: () => Promise.resolve() }); } } },
        location: { search: '?sharecode=ECJMTYB3H4&_v=v358', href: 'https://x/?sharecode=ECJMTYB3H4', replace() {} },
        URLSearchParams: URLSearchParams, URL: URL,
        addEventListener(ev, fn) { if (ev === 'load') sb.__load = fn; },
        console: { warn() {} }, Promise: Promise
      };
      sb.window = sb;
      vm.runInContext(swSrc, vm.createContext(sb));
      sb.__load();
      check('SW URL 带 sharecode + _v', st3.urls.length === 1 && /sw\.js\?sharecode=ECJMTYB3H4&_v=v358/.test(st3.urls[0]));
    })();

    console.log('=== 场景 4：静态一致性 ===');
    check('index 双份一致', fs.readFileSync('frontend/index.html','utf8') === fs.readFileSync('docs/index.html','utf8'));
    check('sw 双份一致', fs.readFileSync('frontend/sw.js','utf8') === fs.readFileSync('docs/sw.js','utf8'));
    check('SW 版本 v358', /english-app-v358/.test(fs.readFileSync('frontend/sw.js','utf8')));
    check('HTML 含禁缓存 meta', /Cache-Control.*no-store/.test(html));
    check('全部文件纯 LF', ['frontend/index.html','docs/index.html','frontend/sw.js','docs/sw.js'].every(f => !fs.readFileSync(f).includes(Buffer.from('\r\n'))));

    console.log('\n=== 汇总 ===');
    console.log('PASS=' + pass + ' FAIL=' + fail);
    if (fail) process.exitCode = 1;
  }, 50);
})();
