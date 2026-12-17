/* TC-086 · iOS 冷启动「慢缓存查询饿死网络阶段」回归守卫（BUG-PERF-008）
 *
 * 复现的缺陷：resolveNavigation 的缓存阶段与网络阶段共用同一 NAV_TIMEOUT_MS 计时器。
 * iOS 长时间不用后 Cache Storage 被清理/冻结，caches.match() 从「瞬时」变成「 slow 」：
 * 它吃掉几乎整个 2.5s 预算后才返回空，于是网络阶段只剩几十毫秒，
 * 真实 HTML 永远来不及返回 → 只能出兜底壳（表现为白屏后一直出不来内容 / 只看到重试页）。
 *
 * 修复：缓存阶段用独立短超时（CACHE_TIMEOUT_MS），超时即视作未命中并立即转入网络；
 *       网络阶段用全新计时器（netTimer），拿满 2.5s 预算。
 *
 * 本脚本在 vm 中真实执行 sw.js 的 fetch 监听器，注入「缓存查询很慢(200ms)但网络很快(40ms)」：
 *   - 旧代码：共享 timer 在缓存阶段即耗尽 → 出兜底壳 → 断言失败
 *   - 新代码：缓存阶段 20ms 超时转入网络 → 网络 40ms 返回真实 HTML → 断言通过
 *
 * 用法：node tests/regression/verify_coldstart_cache_starvation.js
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
check('SW 缓存版本 v364', /const CACHE = 'english-app-v364';/.test(SW));
check('存在独立缓存超时 CACHE_TIMEOUT_MS', /const CACHE_TIMEOUT_MS = \d+;/.test(SW));
check('缓存超时小于网络超时（量级保证）', (() => {
  const c = +(SW.match(/CACHE_TIMEOUT_MS = (\d+)/) || [])[1];
  const n = +(SW.match(/NAV_TIMEOUT_MS\s*= (\d+)/) || [])[1];
  return c > 0 && n > c;
})());
check('缓存阶段使用独立 deadline(CACHE_TIMEOUT_MS)', /Promise\.race\(\[\s*\n\s*caches\.match[\s\S]*?deadline\(CACHE_TIMEOUT_MS\)/.test(SW));
check('网络阶段使用全新 netTimer', /const netTimer = deadline\(NAV_TIMEOUT_MS\)/.test(SW));
check('网络竞速使用 netTimer 而非共享 timer', /firstValid\(racers, netTimer\)/.test(SW));
check('缓存超时不再直接返回兜底壳（而是转入网络）', (() => {
  const body = (SW.match(/async function resolveNavigation[\s\S]*?\n\}/) || [''])[0];
  return !/cached === NAV_DEADLINE\) return inlineShell\(\)/.test(body);
})());

console.log('\n=== B. 运行时守卫（vm 内执行真实 sw.js） ===');
// 压缩计时以便测试快速运行：缓存 20ms，网络 80ms。
const testSrc = SW
  .replace(/const NAV_TIMEOUT_MS\s*= \d+;/, 'const NAV_TIMEOUT_MS = 80;')
  .replace(/const CACHE_TIMEOUT_MS = \d+;/, 'const CACHE_TIMEOUT_MS = 20;');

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
    delay(3000, 'TIMEOUT'),
  ]);
}

(async () => {
  // 场景1（核心 BUG-PERF-008）：缓存查询很慢(200ms)但最终返回空，网络 40ms 返回真实 HTML。
  // 旧共享 timer 代码：缓存阶段耗尽 80ms → 出壳；新代码：20ms 转网络 → 拿到真实 HTML。
  {
    const env = makeEnv();
    env.matchImpl = () => delay(200, null);          // 冷设备慢速 Cache Storage，最终未命中
    env.fetchImpl = () => delay(40, new FakeResponse('REAL-HTML'));
    const resp = await navigate(env);
    const body = resp && typeof resp.text === 'function' ? await resp.text() : '';
    check('慢缓存查询不再饿死网络：返回真实 HTML 而非兜底壳', resp !== 'TIMEOUT' && body === 'REAL-HTML', '实际=' + (resp === 'TIMEOUT' ? 'TIMEOUT' : body.slice(0, 40)));
    check('  未回落到内联兜底壳', !/<style>/.test(body));
  }

  // 场景2：缓存查询彻底挂起 + 网络成功 → 仍应拿到真实 HTML（独立缓存超时转入网络）。
  {
    const env = makeEnv();
    env.matchImpl = hang;
    env.fetchImpl = () => delay(40, new FakeResponse('REAL-HTML-2'));
    const resp = await navigate(env);
    const body = resp && typeof resp.text === 'function' ? await resp.text() : '';
    check('缓存查询挂起：网络仍拿满预算返回真实 HTML', resp !== 'TIMEOUT' && body === 'REAL-HTML-2');
  }

  // 场景3：缓存查询慢 + 网络也挂起 → 仍必须在硬超时内交出兜底壳（不能无期限挂起）。
  {
    const env = makeEnv();
    env.matchImpl = () => delay(200, null);
    env.fetchImpl = hang;
    const t0 = Date.now();
    const resp = await navigate(env);
    const body = resp && typeof resp.text === 'function' ? await resp.text() : '';
    check('慢缓存+网络挂起：respondWith 仍有限时间 settle', resp !== 'TIMEOUT' && !!resp);
    check('  回落到自包含兜底壳', /<style>/.test(body) && /function retry\(\)/.test(body));
    check('  耗时在硬超时量级内（<1500ms）', Date.now() - t0 < 1500, (Date.now() - t0) + 'ms');
  }

  // 场景4：正常缓存命中仍走缓存（stale-while-revalidate 未被破坏）。
  {
    const env = makeEnv();
    const cached = new FakeResponse('CACHED-HTML');
    env.matchImpl = () => Promise.resolve(cached);
    env.fetchImpl = hang;
    const resp = await navigate(env);
    const body = resp && typeof resp.text === 'function' ? await resp.text() : '';
    check('缓存命中仍返回缓存（未破坏秒开）', resp !== 'TIMEOUT' && body === 'CACHED-HTML');
  }

  console.log('\n=== 汇总 ===');
  console.log('PASS=' + pass + ' FAIL=' + fail);
  process.exit(fail ? 1 : 0);
})().catch((e) => {
  console.error('[ERROR] ' + (e && e.stack ? e.stack : e));
  process.exit(1);
});
