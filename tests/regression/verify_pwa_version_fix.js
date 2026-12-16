/**
 * TC-054：桌面 PWA 图标版本卡旧修复验证（BUG-CACHE-002）
 * 抽取 frontend/index.html 真实脚本片段，在最小 DOM/localStorage 桩里执行：
 *  1) 版本号内嵌 meta 优先，不 fetch sw.js（避免 403/缓存污染）
 *  2) 自愈脚本消除死锁：内嵌版本 != localStorage 标记就强制清理
 *  3) 标记已是内嵌版本时跳过清理（不重复刷新）
 *  4) fetch 兜底时透传 sharecode
 *  5) clearAppCache 注销 SW + 清缓存 + 清标记 + 带 _v 重载
 *  6) SW 注册透传查询串
 * 无 CDP / 无网络 / 无本地绝对路径依赖。
 */
'use strict';
const fs = require('fs');
const vm = require('vm');
const path = require('path');
function __idx(p) { return fs.readFileSync(p, 'utf8') + fs.readFileSync(String(p).replace(/index\.html$/, 'app.js'), 'utf8') + '</script>'; }

const HTML = __idx(path.join(__dirname, '..', '..', 'frontend', 'index.html'));
let pass = 0, fail = 0;
function check(name, cond) {
  if (cond) { pass++; console.log('  [PASS] ' + name); }
  else { fail++; console.log('  [FAIL] ' + name); }
}
function extractBetween(src, startMark, endMark, includeEnd) {
  const s = src.indexOf(startMark);
  if (s < 0) throw new Error('start mark not found: ' + startMark);
  const e = src.indexOf(endMark, s + startMark.length);
  if (e < 0) throw new Error('end mark not found: ' + endMark);
  return src.slice(s, includeEnd === false ? e : e + endMark.length);
}

// ---------- 场景 1：内嵌 meta 版本号 ----------
console.log('\n=== 场景 1：版本号内嵌 meta 优先 ===');
{
  check('head 含 app-version meta 且为 v361',
    /<meta name="app-version" content="v361">/.test(HTML));

  // loadAppVersion 片段（从函数定义到 applyAppVersion 之后）
  const src = extractBetween(HTML, 'function loadAppVersion()', 'function applyAppVersion()', false);
  const state = { fetched: null, text: 'v300' };
  const versionEl = { textContent: '' };
  const sb = {
    document: { querySelector: function (sel) {
      if (sel === 'meta[name="app-version"]') return { getAttribute: function () { return 'v361'; } };
      if (sel === '#settings-version') return versionEl;
      return null;
    } },
    location: { search: '?sharecode=ECJMTYB3H4' },
    URLSearchParams: URLSearchParams,
    fetch: function (u, opt) {
      state.fetched = { u: u, opt: opt };
      return Promise.resolve({ ok: true, text: function () { return Promise.resolve('english-app-v300'); } });
    },
    Date: Date,
    console: console
  };
  sb.window = sb;
  sb._cachedAppVersion = '';
  sb.applyAppVersion = function () { versionEl.textContent = sb._cachedAppVersion || '…'; };
  const ctx = vm.createContext(sb);
  vm.runInContext(src + '\nloadAppVersion();', ctx);
  check('内嵌版本存在时不发 fetch（不受 403/缓存影响）', state.fetched === null);
  check('设置页版本号取自内嵌 v361', versionEl.textContent === 'v361');
}

// ---------- 场景 2：fetch 兜底透传 sharecode ----------
console.log('\n=== 场景 2：无内嵌 meta 时 fetch 兜底透传 sharecode ===');
{
  const src = extractBetween(HTML, 'function loadAppVersion()', 'function applyAppVersion()', false);
  const state = { fetched: null };
  const versionEl = { textContent: '' };
  const sb = {
    document: { querySelector: function (sel) {
      if (sel === 'meta[name="app-version"]') return null; // 模拟老页面无内嵌 meta
      if (sel === '#settings-version') return versionEl;
      return null;
    } },
    location: { search: '?sharecode=ECJMTYB3H4' },
    URLSearchParams: URLSearchParams,
    fetch: function (u, opt) {
      state.fetched = { u: u, opt: opt };
      return Promise.resolve({ ok: true, text: function () { return Promise.resolve('english-app-v300'); } });
    },
    Date: Date, console: console
  };
  sb.window = sb;
  sb._cachedAppVersion = '';
  sb.applyAppVersion = function () { versionEl.textContent = sb._cachedAppVersion || '…'; };
  const ctx = vm.createContext(sb);
  vm.runInContext(src + '\nloadAppVersion();', ctx);
  check('兜底 fetch 调用发生', state.fetched !== null);
  check('兜底 fetch URL 透传 sharecode', state.fetched && state.fetched.u.indexOf('sharecode=ECJMTYB3H4') >= 0);
  check('兜底 fetch 用 no-store', state.fetched && state.fetched.opt && state.fetched.opt.cache === 'no-store');
}

// ---------- 场景 3/4：自愈脚本死锁消除 ----------
function runSelfHeal(markValue, onlineVersion, metaVersion) {
  const src = extractBetween(HTML, '(function () {\n    // BUG-CACHE-003', '  })();');
  const state = { unregister: 0, deletedCaches: [], deletedHtmlReqs: [], replaced: null, mark: markValue, fetched: null };
  const storage = {
    getItem: function (k) { return k === '__app_ver' ? state.mark : null; },
    setItem: function (k, v) { if (k === '__app_ver') { state.mark = v; state.markWritten = v; } },
    removeItem: function (k) { if (k === '__app_ver') state.mark = null; }
  };
  const htmlReq = { url: 'https://x.test/index.html' };
  const audioReq = { url: 'https://x.test/audio/a.mp3' };
  const cacheObj = { keys: function () { return Promise.resolve([htmlReq, audioReq]); },
    delete: function (req) { state.deletedHtmlReqs.push(req.url); return Promise.resolve(true); } };
  const sb = {
    document: { querySelector: function (sel) {
      if (sel === 'meta[name="app-version"]') return { getAttribute: function () { return metaVersion || 'v361'; } };
      return null;
    } },
    localStorage: storage,
    navigator: { serviceWorker: { getRegistrations: function () {
      return Promise.resolve([{ unregister: function () { state.unregister++; return Promise.resolve(true); } }]);
    } } },
    caches: { keys: function () { return Promise.resolve(['english-app-v330']); },
      open: function (k) { state.deletedCaches.push(k); return Promise.resolve(cacheObj); } },
    sessionStorage: { getItem: function () { return null; }, setItem: function () {} },
    URLSearchParams: URLSearchParams,
    fetch: function (u, opt) {
      state.fetched = { u: u, opt: opt };
      return Promise.resolve({ ok: true, json: function () {
        return Promise.resolve({ version: onlineVersion || 'v361' });
      } });
    },
    URL: URL, Promise: Promise, console: console,
    location: { href: 'https://x.test/?sharecode=ECJMTYB3H4', search: '?sharecode=ECJMTYB3H4' }
  };
  Object.defineProperty(sb, 'location', {
    value: {
      get href() { return 'https://x.test/?sharecode=ECJMTYB3H4'; },
      search: '?sharecode=ECJMTYB3H4',
      replace: function (t) { state.replaced = t; }
    }, configurable: true
  });
  // window 判定
  sb.window = { caches: sb.caches };
  const ctx = vm.createContext(sb);
  vm.runInContext(src, ctx);
  return state;
}

console.log('\n=== 场景 3：标记为旧版本 v330 → 必须强制清理（消除死锁）===');
{
  const st = runSelfHeal('v330');
  setTimeout(function () {
    check('注销旧 SW', st.unregister === 1);
    check('标记被更新为 v361', st.markWritten === 'v361');
    check('只删 HTML 缓存条目，音频保留', st.deletedHtmlReqs.length === 1 && st.deletedHtmlReqs[0].indexOf('index.html') >= 0);
    check('带 _v=v361 且保留 sharecode 重载', st.replaced && st.replaced.indexOf('_v=v361') >= 0 && st.replaced.indexOf('sharecode=ECJMTYB3H4') >= 0);

    console.log('\n=== 场景 4：标记已是 v361 → 跳过清理 ===');
    const st2 = runSelfHeal('v361');
    check('不注销 SW', st2.unregister === 0);
    check('不删缓存', st2.deletedHtmlReqs.length === 0);
    check('不重载', st2.replaced === null);

    console.log('\n=== 场景 4b：标记==内嵌旧版但线上已更新 → 探针破解死锁 ===');
    const st3 = runSelfHeal('v336', 'v361', 'v336');
    setTimeout(function () {
      check('死锁场景：探针 fetch 了 version.json', st3.fetched && st3.fetched.u.indexOf('version.json') >= 0);
      check('死锁场景：探针 URL 透传 sharecode', st3.fetched && st3.fetched.u.indexOf('sharecode=ECJMTYB3H4') >= 0);
      check('死锁场景：注销旧 SW', st3.unregister === 1);
      check('死锁场景：重载到线上版本 v361', st3.replaced && st3.replaced.indexOf('_v=v361') >= 0);
    }, 30);

    // ---------- 场景 5：clearAppCache ----------
    console.log('\n=== 场景 5：clearAppCache 强制更新 ===');
    const csrc = extractBetween(HTML, 'function clearAppCache()', '\n  }');
    const cstate = { unregister: 0, deleted: [], removed: false, replaced: null };
    const csb = {
      toast: function () {},
      navigator: { serviceWorker: { getRegistrations: function () {
        return Promise.resolve([{ unregister: function () { cstate.unregister++; return Promise.resolve(); } }]);
      } } },
      caches: { keys: function () { return Promise.resolve(['english-app-v330']); },
        delete: function (k) { cstate.deleted.push(k); return Promise.resolve(true); } },
      localStorage: { removeItem: function (k) { if (k === '__app_ver') cstate.removed = true; } },
      URL: URL, Promise: Promise, console: console,
      setTimeout: function (fn, ms) { return setTimeout(fn, 0); },
      location: { href: 'https://x.test/?sharecode=ECJMTYB3H4' }
    };
    csb.window = { caches: csb.caches, navigator: csb.navigator };
    Object.defineProperty(csb, 'location', {
      value: { get href() { return 'https://x.test/?sharecode=ECJMTYB3H4'; },
        replace: function (t) { cstate.replaced = t; } }, configurable: true
    });
    const cctx = vm.createContext(csb);
    vm.runInContext(csrc + '\nclearAppCache();', cctx);
    setTimeout(function () {
      check('clearAppCache 注销 SW', cstate.unregister === 1);
      check('clearAppCache 删 english-app 缓存', cstate.deleted.indexOf('english-app-v330') >= 0);
      check('clearAppCache 清 __app_ver 标记', cstate.removed === true);
      check('clearAppCache 带 _v=v361 重载', cstate.replaced && cstate.replaced.indexOf('_v=v361') >= 0);

      // ---------- 场景 6：SW 注册透传 ----------
      console.log('\n=== 场景 6：SW 注册透传查询串 ===');
      const swSrc = extractBetween(HTML, '// 注册 Service Worker', "console.warn('SW 注册失败', e);\n      });\n    });\n  }");
      const regState = { urls: [], updated: 0 };
      const ssb = {
        navigator: { serviceWorker: { register: function (u) {
          regState.urls.push(u);
          return Promise.resolve({ update: function () { regState.updated++; return Promise.resolve(); } });
        } } },
        location: { search: '?sharecode=ECJMTYB3H4&_v=v361', href: 'https://x.test/?sharecode=ECJMTYB3H4', replace: function () {} },
        URLSearchParams: URLSearchParams, URL: URL,
        console: { warn: function () {} }, Promise: Promise
      };
      ssb.window = ssb;
      ssb.addEventListener = function (ev, fn) { if (ev === 'load') ssb.__load = fn; };
      const sctx = vm.createContext(ssb);
      vm.runInContext(swSrc, sctx);
      ssb.__load();
      setTimeout(function () {
        check('SW 注册 URL 透传 sharecode', regState.urls[0] && regState.urls[0].indexOf('sharecode=ECJMTYB3H4') >= 0);
        check('主动触发 update()', regState.updated === 1);

        console.log('\n=== 汇总 ===');
        console.log('PASS=' + pass + ' FAIL=' + fail);
        if (fail > 0) process.exitCode = 1;
      }, 20);
    }, 20);
  }, 20);
}
