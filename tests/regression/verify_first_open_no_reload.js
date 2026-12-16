/*
 * TC-079：首次打开免二次重载 + 首屏秒开（BUG-PERF-003）
 * 纯 Node 逻辑校验（无 CDP / 无网络）：
 *   1. head 预载 api-shim.js / points-shop.js，骨架兜底 15s
 *   2. api-shim：脚本加载时不拉全量数据；grades 同步返回 6 个年级（不 await 网络）
 *   3. sw.js：首次安装（无旧缓存）activate 不发 app-reload；升级（有旧缓存）才通知重载
 *   4. 页面收到 app-reload 时若版本已一致则不重载（防首次打开被通知再刷一遍）
 *   5. SW 预缓存清单瘦身：不再预缓存 2MB 数据 JSON 与 share-cover.png
 *   6. 双份一致 / 纯 LF / 版本 v360
 */
const fs = require('fs');
const vm = require('vm');
function __idx(p) { return fs.readFileSync(p, 'utf8') + fs.readFileSync(String(p).replace(/index\.html$/, 'app.js'), 'utf8') + '</script>'; }

let pass = 0, fail = 0;
function check(name, cond) {
  if (cond) { pass++; console.log('  [PASS]', name); }
  else { fail++; console.log('  [FAIL]', name); }
}
const html = __idx('frontend/index.html');
const swjs = fs.readFileSync('frontend/sw.js', 'utf8');
const shim = fs.readFileSync('docs/api-shim.js', 'utf8');

console.log('=== 场景 1：HTML 首屏结构 ===');
{
  check('head 预载 api-shim.js（as=script）', /<link rel="preload" href="api-shim\.js" as="script">/.test(html));
  check('head 预载 points-shop.js（as=script）', /<link rel="preload" href="points-shop\.js" as="script">/.test(html));
  check('骨架兜底 15s（不再 5s 过早隐藏）', /setTimeout\(window\.__hideSkeleton, 15000\)/.test(html) && !/setTimeout\(window\.__hideSkeleton, 5000\)/.test(html));
  check('loadGrades 在年级卡渲染后才撤骨架', /grid\.appendChild\(btn\);\s*\n\s*\}\s*\n\s*\/\/[^\n]*\n\s*if \(window\.__hideSkeleton\) window\.__hideSkeleton\(\);\s*\n\s*\} catch/.test(html));
  check('首次访问快路径直接 return 不重载', /_flag === null && !\(navigator\.serviceWorker && navigator\.serviceWorker\.controller\)/.test(html));
}

console.log('=== 场景 2：api-shim 首屏不抢带宽 ===');
{
  check('脚本加载时无顶层 loadData() 立即调用', !/^\s*loadData\(\);\s*$/m.test(shim));
  check('改为 load 后空闲预载（requestIdleCallback + 2s 超时）', /requestIdleCallback\(function \(\) \{ loadData\(\); \}, \{ timeout: 2000 \}\)/.test(shim));
  check('grades 同步返回 ALL_GRADES', /if \(api === "grades"\) \{\s*\n\s*return json\(\{ grades: ALL_GRADES\.slice\(\) \}\);/.test(shim));
  check('grades 分支不再 await _gradesReady', !/const grades = await _gradesReady/.test(shim));

  // 实际执行 api-shim：加载时不发任何 fetch；load 触发后 idle 才拉数据
  const fetches = [];
  const listeners = {};
  let idleCb = null;
  const mkResp = (data) => Promise.resolve({ json: () => Promise.resolve(data) });
  const sandbox = {
    console: console, Promise: Promise, setTimeout: setTimeout, URL: URL, URLSearchParams: URLSearchParams, Response: Response,
    location: { href: 'http://127.0.0.1:8765/index.html' },
    document: { readyState: 'loading' },
    fetch(u) { fetches.push(String(u)); return mkResp(u.indexOf('textbook') >= 0 ? { '外研社': { '三年级': {} } } : (u.indexOf('words') >= 0 ? [] : {})); },
    requestIdleCallback(cb) { idleCb = cb; return 1; },
    addEventListener(ev, fn) { listeners[ev] = fn; },
  };
  sandbox.window = sandbox;
  vm.runInContext(shim, vm.createContext(sandbox));
  check('api-shim 求值阶段 0 个数据 fetch', fetches.length === 0);
  check('注册了 load 事件回调', typeof listeners.load === 'function');
  // 立即调用 grades 接口：同步返回 6 个年级，不触发网络
  sandbox.fetch('/api/grades').then((resp) => resp.json()).then((d) => {
    check('grades 接口同步返回 6 个年级且零 fetch', d.grades.length === 6 && d.grades[0] === '三年级' && fetches.length === 0);
    listeners.load && listeners.load();
    check('load 后等待空闲（未立即拉数据）', fetches.length === 0 && typeof idleCb === 'function');
    idleCb && idleCb();
    setTimeout(() => {
      check('空闲预载触发 6 个数据请求', fetches.length === 6);
      runSwTests();
    }, 30);
  }).catch((e) => { check('grades 调用不抛错: ' + e.message, false); runSwTests(); });
}

console.log('=== 场景 3：SW activate 仅升级才通知重载 ===');
function runSwTests() {
  function runActivate(oldKeys) {
    return new Promise((resolve) => {
      const st = { deleted: [], posted: [], claimed: 0 };
      const self = {
        addEventListener(ev, fn) { if (ev === 'activate') self.__act = fn; },
        clients: {
          claim() { st.claimed++; return Promise.resolve(); },
          matchAll() { return Promise.resolve([{ url: 'https://x/?sharecode=ECJMTYB3H4', postMessage(m) { st.posted.push(m); } }]); },
        },
      };
      const sandbox = {
        self, console: console, Promise: Promise, URL: URL, URLSearchParams: URLSearchParams,
        caches: {
          keys: () => Promise.resolve(oldKeys),
          delete: (k) => { st.deleted.push(k); return Promise.resolve(true); },
        },
        fetch: () => Promise.resolve({ ok: true }),
      };
      sandbox.window = sandbox;
      vm.runInContext(swjs, vm.createContext(sandbox));
      self.__act({ waitUntil(p) { p.then(() => resolve(st)); } });
    });
  }
  runActivate([]).then((st) => {
    check('首次安装（无旧缓存）：不发 app-reload', st.posted.length === 0);
    check('首次安装：不删除任何缓存', st.deleted.length === 0);
    return runActivate(['english-app-v358']);
  }).then((st2) => {
    check('升级（有旧缓存）：删除旧缓存', st2.deleted.indexOf('english-app-v358') >= 0);
    check('升级：向旧页面发 app-reload', st2.posted.some(m => m.type === 'app-reload'));

    console.log('=== 场景 4：预缓存清单与版本一致性 ===');
    check('SW 不再预缓存 6 个 data/*.json（约 2MB）', !/['"]\.\/data\/(words|textbook|ket|phonics|toefl|toefl-plan)\.json['"]/.test(swjs));
    check('SW 不再预缓存 share-cover.png（326KB）', swjs.indexOf('./share-cover.png') < 0);
    check('SW 仍预缓存核心壳与头像', ['./index.html', './api-shim.js', './points-shop.js', './data/textbook.json'.replace('data/textbook.json', 'icons/icon-192.png'), './avatars/avatar_dino.webp'].every(p => swjs.indexOf("'" + p + "'") >= 0));
    check('页面 app-reload 监听带同版本守卫', /_curVer && e\.data\.version && _curVer === e\.data\.version/.test(html));
    check('内嵌版本 v360', /name="app-version" content="v360"/.test(html));
    check('SW 缓存版本 v360', /english-app-v360/.test(swjs));
    check('version.json v360', /"version"\s*:\s*"v360"/.test(fs.readFileSync('docs/version.json', 'utf8')));
    check('双份 index/sw/version 一致', ['index.html', 'sw.js', 'version.json'].every(f => fs.readFileSync('frontend/' + f, 'utf8') === fs.readFileSync('docs/' + f, 'utf8')));
    check('全部文件纯 LF', ['frontend/index.html', 'docs/index.html', 'frontend/sw.js', 'docs/sw.js', 'docs/api-shim.js', 'publish/api-shim.js'].every(f => !fs.readFileSync(f).includes(Buffer.from('\r\n'))));

    console.log('\n=== 汇总 ===');
    console.log('PASS=' + pass + ' FAIL=' + fail);
    if (fail) process.exitCode = 1;
  });
}
