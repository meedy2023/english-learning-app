/* TC-085 · SW 导航硬超时 + 内联兜底壳回归守卫（BUG-PERF-007）
 *
 * 复现的致命缺陷：iOS 主屏冷启动 / 长时间不用后，Cache Storage 被清理且 SW 冻结，
 * caches.match() 返回空，只剩永不 settle 的 Promise（fetch / e.preloadResponse），
 * respondWith() 永远不交出 HTML → 系统白色启动图，页面代码根本没机会执行。
 *
 * 本脚本两段校验：
 *   A. 静态守卫：sw.js 必须存在硬超时常量、firstValid 过滤空值、内联兜底壳、
 *      HTML 分支必须以 resolveNavigation 竞速 respondWith；双份字节一致。
 *   B. 运行时守卫：在 vm 中真实执行 sw.js 的 fetch 监听器，注入「缓存清空 + fetch 挂起 +
 *      preloadResponse 挂起」，验证 respondWith 在硬超时内交出自包含 HTML；
 *      另测缓存命中、网络成功、preload 空值不抢跑、缓存查询挂起等分支。
 *
 * 用法：node tests/regression/verify_nav_hard_timeout.js
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..', '..');
const SW_PATH = path.join(ROOT, 'frontend', 'sw.js');
const SW = fs.readFileSync(SW_PATH, 'utf8');

let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) { pass++; console.log('  [PASS] ' + name); }
  else { fail++; console.log('  [FAIL] ' + name + (detail === undefined ? '' : ' → ' + detail)); }
}

console.log('=== A. 静态守卫 ===');
check('SW 缓存版本 v363', /const CACHE = 'english-app-v363';/.test(SW));
check('存在导航硬超时常量 NAV_TIMEOUT_MS', /const NAV_TIMEOUT_MS = \d+;/.test(SW));
check('存在超时信号 NAV_DEADLINE', /const NAV_DEADLINE = Symbol/.test(SW));
check('存在 firstValid 竞速助手', /function firstValid\(promises, timer\)/.test(SW));
check('firstValid 忽略 null 等非 Response 值', /v === NAV_DEADLINE \|\| \(isResponse\(v\) && v\.ok\)/.test(SW));
check('存在内联兜底壳 inlineShell()', /function inlineShell\(\)/.test(SW));
check('兜底壳 Content-Type 为 text/html', /'Content-Type': 'text\/html; charset=utf-8'/.test(SW));
check('兜底壳内联样式（不依赖 styles.css）', /<style>[\s\S]*?<\/style>/.test(SW));
check('兜底壳内联脚本（含 retry 重载逻辑）', /<script>[\s\S]*?function retry\(\)[\s\S]*?<\/script>/.test(SW));
check('兜底壳含可点击年级卡', (SW.match(/class="g" onclick="retry\(\)"/g) || []).length >= 6);
check('存在 resolveNavigation 竞速函数', /async function resolveNavigation\(request, event\)/.test(SW));
check('缓存查询参与硬超时竞速', /caches\.match\(request, \{ ignoreSearch: true \}\)/.test(SW) && /Promise\.race\(\[\s*\n\s*caches\.match/.test(SW));
check('网络参与竞速', /fetch\(request\)\.then/.test(SW));
check('preloadResponse 参与竞速（非唯一依赖）', /event\.preloadResponse/.test(SW));
check('HTML 分支用 resolveNavigation 交出响应', /e\.respondWith\(resolveNavigation\(e\.request, e\)\)/.test(SW));
const htmlBranch = (SW.match(/if \(isHtml\) \{[\s\S]*?\n  \}/) || [''])[0];
check('HTML 分支不再裸用 caches.match().then', !/caches\.match\(e\.request/.test(htmlBranch));

const docsSW = fs.readFileSync(path.join(ROOT, 'docs', 'sw.js'), 'utf8');
const pubSW = fs.readFileSync(path.join(ROOT, 'publish', 'sw.js'), 'utf8');
check('docs/sw.js 与 frontend/sw.js 字节一致', docsSW === SW);
check('publish/sw.js 与 frontend/sw.js 字节一致', pubSW === SW);
check('sw.js 纯 LF', !SW.includes('\r'));

console.log('\n=== B. 运行时守卫（vm 内执行真实 sw.js） ===');

// 把超时缩短到 80ms，避免测试等待 2.5s；其余逻辑与线上完全一致。
const testSrc = SW.replace(/const NAV_TIMEOUT_MS = \d+;/, 'const NAV_TIMEOUT_MS = 80;');

class FakeResponse {
  constructor(body, opts) {
    opts = opts || {};
    this.status = opts.status || 200;
    this.ok = this.status >= 200 && this.status < 300;
    this._body = body || '';
    this.headers = opts.headers || {};
  }
  text() { return Promise.resolve(this._body); }
  clone() { return new FakeResponse(this._body, { status: this.status, headers: this.headers }); }
}
const hang = () => new Promise(() => {});
const delay = (ms, v) => new Promise((r) => setTimeout(() => r(v), ms));

function makeEnv() {
  const handlers = {};
  const env = {
    handlers,
    matchImpl: () => Promise.resolve(null),
    fetchImpl: hang,
    preloadImpl: null,
  };
  const sandbox = {
    console: { log() {}, warn() {}, error() {} },
    setTimeout, clearTimeout, Symbol, URL, Promise, Date, Error,
    Response: FakeResponse,
    location: { origin: 'https://x.test' },
    caches: {
      match: (req, opt) => env.matchImpl(req, opt),
      open: () => Promise.resolve({ addAll: () => Promise.resolve(), put: () => Promise.resolve() }),
      keys: () => Promise.resolve([]),
      delete: () => Promise.resolve(true),
    },
    fetch: (req) => env.fetchImpl(req),
    self: {
      addEventListener: (type, fn) => { handlers[type] = fn; },
      skipWaiting: () => Promise.resolve(),
      clients: { claim: () => Promise.resolve(), matchAll: () => Promise.resolve([]) },
    },
  };
  vm.createContext(sandbox);
  vm.runInContext(testSrc, sandbox);
  env.sandbox = sandbox;
  return env;
}

async function navigate(env) {
  let result = null;
  const event = {
    request: { method: 'GET', url: 'https://x.test/?sharecode=ECJMTYB3H4' },
    respondWith(p) { result = p; },
  };
  if (env.preloadImpl) event.preloadResponse = env.preloadImpl();
  env.handlers.fetch(event);
  if (!result) throw new Error('respondWith 未被调用');
  return await Promise.race([
    result,
    delay(3000, 'TIMEOUT'), // 超过 3s 说明 respondWith 仍未 settle（即致命缺陷复现）
  ]);
}

(async () => {
  // 场景1：最致命——缓存清空 + fetch 永久挂起 + preloadResponse 永久挂起
  {
    const env = makeEnv();
    env.matchImpl = () => Promise.resolve(null);
    env.fetchImpl = hang;
    env.preloadImpl = hang;
    const t0 = Date.now();
    const resp = await navigate(env);
    const ms = Date.now() - t0;
    const body = resp && typeof resp.text === 'function' ? await resp.text() : '';
    check('缓存清空+fetch挂起+preload挂起：respondWith 有限时间内 settle', resp !== 'TIMEOUT' && !!resp, '耗时 ' + ms + 'ms');
    check('  交出的是有效 HTML Response', resp !== 'TIMEOUT' && resp.status === 200);
    check('  兜底壳自包含（内联 <style> 与 <script>）', /<style>/.test(body) && /<script>/.test(body));
    check('  兜底壳含 6 个可点击年级卡', (body.match(/class="g" onclick="retry\(\)"/g) || []).length >= 6);
    check('  兜底壳 2.5s 硬超时量级内返回（测试已压缩为 80ms）', ms < 1500, ms + 'ms');
  }

  // 场景2：缓存命中时立即返回缓存，不等挂起的网络（stale-while-revalidate）
  {
    const env = makeEnv();
    const cached = new FakeResponse('CACHED-INDEX');
    env.matchImpl = () => Promise.resolve(cached);
    env.fetchImpl = hang;
    const t0 = Date.now();
    const resp = await navigate(env);
    check('缓存命中：返回缓存而非等待网络', resp !== 'TIMEOUT' && (await resp.text()) === 'CACHED-INDEX');
    check('缓存命中：毫秒级返回', Date.now() - t0 < 200);
  }

  // 场景3：缓存清空但网络成功 → 返回真实页面
  {
    const env = makeEnv();
    env.matchImpl = () => Promise.resolve(null);
    env.fetchImpl = () => delay(20, new FakeResponse('REAL-INDEX'));
    const resp = await navigate(env);
    check('缓存清空+网络成功：返回真实 HTML', resp !== 'TIMEOUT' && (await resp.text()) === 'REAL-INDEX');
  }

  // 场景4：preloadResponse 先解析为 null（未启用 preload 的正常情形）不得抢跑网络
  {
    const env = makeEnv();
    env.matchImpl = () => Promise.resolve(null);
    env.fetchImpl = () => delay(30, new FakeResponse('NET-WINS'));
    env.preloadImpl = () => Promise.resolve(null);
    const resp = await navigate(env);
    check('preload 空值不抢跑：仍返回网络响应', resp !== 'TIMEOUT' && (await resp.text()) === 'NET-WINS');
  }

  // 场景5：缓存查询本身挂起（Cache Storage 冻结）→ 仍需在硬超时内交出壳
  {
    const env = makeEnv();
    env.matchImpl = hang;
    env.fetchImpl = hang;
    const t0 = Date.now();
    const resp = await navigate(env);
    const body = resp && typeof resp.text === 'function' ? await resp.text() : '';
    check('缓存查询挂起：respondWith 仍有限时间 settle', resp !== 'TIMEOUT' && !!resp);
    check('  回落到内联兜底壳', /<style>/.test(body) && /function retry\(\)/.test(body));
    check('  耗时在硬超时量级内', Date.now() - t0 < 1500);
  }

  // 场景6：网络 reject → 回落兜底壳而非异常
  {
    const env = makeEnv();
    env.matchImpl = () => Promise.resolve(null);
    env.fetchImpl = () => Promise.reject(new Error('offline'));
    const resp = await navigate(env);
    const body = resp && typeof resp.text === 'function' ? await resp.text() : '';
    check('网络 reject：回落到内联兜底壳', resp !== 'TIMEOUT' && resp.status === 200 && /<style>/.test(body));
  }

  console.log('\n=== 汇总 ===');
  console.log('PASS=' + pass + ' FAIL=' + fail);
  process.exit(fail ? 1 : 0);
})().catch((e) => {
  console.error('[ERROR] ' + (e && e.stack ? e.stack : e));
  process.exit(1);
});
