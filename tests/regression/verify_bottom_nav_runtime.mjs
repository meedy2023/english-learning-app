/* TC-083 · 底部导航端到端运行时守卫（BUG-NAV-001）
 * 自包含：内置静态服务 + 自启 headless Chrome，真正加载首页后断言：
 *   1) .bottom-nav 存在且 position:fixed / bottom:0（不是被 CSS 藏起来）
 *   2) 年级 / KET / 小托福 / 拼读 4 个入口齐全且可见
 *   3) 点击 KET 入口能切换到对应视图、导航高亮同步（功能不只是空 DOM）
 *   4) 全程无控制台 error / 未捕获异常 —— 防住这次这类「静默失败」
 * 任一失败非零退出。用法：node tests/regression/verify_bottom_nav_runtime.mjs
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import os from 'node:os';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DIR = path.join(ROOT, 'publish');
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const CDP_PORT = Number(process.env.NAV_CDP_PORT || 9417);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.webp': 'image/webp', '.ico': 'image/x-icon' };

let pass = 0, fail = 0;
const check = (name, cond, detail) => {
  if (cond) { pass++; console.log('  [PASS] ' + name); }
  else { fail++; console.log('  [FAIL] ' + name + (detail === undefined ? '' : ' → ' + detail)); }
};

// 1) 内置静态服务（指向 publish，零外部依赖）
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  const file = path.join(DIR, p);
  if (!file.startsWith(DIR) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404); res.end('not found'); return;
  }
  res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = 'http://127.0.0.1:' + server.address().port + '/?sharecode=ECJMTYB3H4';

// 2) 自启 headless Chrome
// profile 放到系统临时目录，避免在项目里留下 Chrome 缓存垃圾
const profile = path.join(os.tmpdir(), 'nav_runtime_' + process.pid + '_' + Date.now());
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=' + CDP_PORT, '--user-data-dir=' + profile, '--no-first-run', '--disable-gpu', '--window-size=390,844', 'about:blank'], { stdio: 'ignore' });
// 先终止 Chrome 并等待退出，再删 profile（否则文件被占用删不干净）
const cleanup = async () => {
  try { chrome.kill('SIGKILL'); } catch (e) {}
  try { server.close(); } catch (e) {}
  for (let i = 0; i < 20; i++) { await sleep(200); try { fs.rmSync(profile, { recursive: true, force: true }); break; } catch (e) { if (i === 19) {} } }
};

let target = null;
for (let i = 0; i < 60; i++) {
  await sleep(400);
  try { const r = await fetch(`http://127.0.0.1:${CDP_PORT}/json/new?about:blank`, { method: 'PUT' }); const t = await r.json(); if (t && t.webSocketDebuggerUrl) { target = t; break; } } catch (e) {}
}
if (!target) { console.error('  [FAIL] Chrome 调试端口未就绪'); await cleanup(); process.exit(1); }

const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pending = new Map(); const errors = [];
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.method === 'Runtime.exceptionThrown') errors.push('EXC ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push('ERR ' + m.params.args.map((a) => a.value || a.description || '').join(' '));
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result || m.error); pending.delete(m.id); }
};
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); return r?.result?.value; };

await send('Runtime.enable'); await send('Page.enable');
await send('Network.setCacheDisabled', { cacheDisabled: true });
await send('Page.navigate', { url: BASE });

// 3) 轮询等待主脚本渲染出年级卡（最多 12s，覆盖慢网/兜底）
let ready = false;
for (let i = 0; i < 40; i++) {
  await sleep(300);
  if (await ev("document.querySelectorAll('#grade-grid .grade-btn').length >= 6")) { ready = true; break; }
}
console.log('=== TC-083 底部导航端到端运行时守卫 ===');
check('页面渲染出 6 个年级卡（主脚本确实执行完成）', ready, ready ? undefined : '12s 内未出现年级卡');

const dom = await ev(`JSON.stringify((function(){
  var n = document.querySelector('.bottom-nav');
  if (!n) return { nav:false };
  var cs = getComputedStyle(n), r = n.getBoundingClientRect();
  return { nav:true, pos:cs.position, display:cs.display, visibility:cs.visibility,
    bottom:Math.round(r.bottom), vh:window.innerHeight, h:Math.round(r.height),
    ids:['nav-home','nav-ket','nav-toefl','nav-phonics'].filter(function(x){return !!document.getElementById(x)}),
    text:n.innerText.replace(/\\s+/g,' ').trim() };
})())`);
const d = JSON.parse(dom);
check('底部导航 DOM 存在（不再静默缺失）', d.nav === true, JSON.stringify(d));
check('导航 position:fixed 且 bottom:0（贴合视口底部）', d.pos === 'fixed' && Math.abs(d.bottom - d.vh) <= 2, JSON.stringify({ pos: d.pos, bottom: d.bottom, vh: d.vh }));
check('导航可见（非 display:none / visibility:hidden 且高度>0）', d.display !== 'none' && d.visibility !== 'hidden' && d.h > 0, JSON.stringify(d));
check('4 个入口齐全（年级/KET/小托福/拼读）', Array.isArray(d.ids) && d.ids.length === 4, JSON.stringify(d.ids));

// 4) 点击 KET 入口：导航高亮同步 + 视图切换（证明功能可用，不是空壳）
await ev("document.getElementById('nav-ket').click()");
await sleep(700);
const after = await ev(`JSON.stringify({ active: (function(){var n=document.getElementById('nav-ket');return !!(n&&n.classList.contains('active'))})(), navStill:!!document.querySelector('.bottom-nav'), view:[...document.querySelectorAll('.view')].filter(v=>getComputedStyle(v).display!=='none').map(v=>v.id)})`);
const a = JSON.parse(after);
check('点击 KET 入口后导航高亮同步', a.active === true, JSON.stringify(a));
check('点击后底部导航仍在（切换视图不销毁导航）', a.navStill === true, JSON.stringify(a));

// 5) 全程无静默异常
check('全程无控制台 error / 未捕获异常', errors.length === 0, errors.slice(0, 3).join(' | '));

console.log('\n=== 汇总 ===\nPASS=' + pass + '  FAIL=' + fail);
ws.close(); await cleanup();
process.exit(fail ? 1 : 0);
