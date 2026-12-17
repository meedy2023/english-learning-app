/* TC-084 · 白屏卡点全场景矩阵运行时守卫（BUG-PERF-006）
 * 自包含：内置静态服务 + 每场景独立重启 headless Chrome（避免挂起请求/注入脚本跨场景污染）。
 * 注入 100ms 采样器，判定「首绘(FCP)之后」是否出现白屏：
 *   空白帧 = 骨架不可见 && 年级卡=0 && 有效文字<8；连续空白 > 1s 判 FAIL；
 *   观察窗结束仍无年级卡且无兜底卡 判 FAIL。
 * 覆盖历史所有白屏根因：
 *   stall_appmin / fail_appmin / stall_shim / stall_fflate / fail_styles /
 *   stall_all3 / js_error / extreme_slow / upgrade_cycle / no_storage
 * 用法：node tests/regression/verify_whitescreen_matrix.mjs
 * 调试：SCEN_FILTER=js_error,no_storage node ...（只跑指定场景）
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
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.ico': 'image/x-icon' };

const SCENARIOS = {
  stall_appmin:  { rules: [['app.min.js', 'hang']], net: [8, 50] },
  fail_appmin:   { rules: [['app.min.js', 'fail']], net: [8, 50] },
  stall_shim:    { rules: [['api-shim.js', 'hang']], net: [8, 50] },
  stall_fflate:  { rules: [['fflate.js', 'hang']], net: [8, 50] },
  fail_styles:   { rules: [['styles.css', 'fail']], net: [8, 50] },
  stall_all3:    { rules: [['app.min.js', 'hang'], ['api-shim.js', 'hang'], ['fflate.js', 'hang']], net: [8, 50] },
  js_error:      { rules: [['app.min.js', 'crash']], net: [8, 50] },
  extreme_slow:  { rules: [], net: [0.3, 400], cpu: 6, observeMs: 20000 },
  upgrade_cycle: { rules: [], net: [8, 50], observeMs: 18000, init: `try{if(!sessionStorage.getItem('__t_init')){sessionStorage.setItem('__t_init','1');localStorage.setItem('__app_ver','english-app-v359');}}catch(e){}` },
  no_storage:    { rules: [], net: [8, 50], init: `try{Object.defineProperty(window,'localStorage',{get:function(){throw new Error('Storage disabled');}});Object.defineProperty(window,'sessionStorage',{get:function(){throw new Error('Storage disabled');}});}catch(e){}` },
};

const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  const file = path.join(DIR, p);
  if (!file.startsWith(DIR) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end('nf'); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = 'http://127.0.0.1:' + server.address().port + '/?sharecode=ECJMTYB3H4';

let pass = 0, fail = 0;
const check = (name, cond, detail) => {
  if (cond) { pass++; console.log('  [PASS] ' + name); }
  else { fail++; console.log('  [FAIL] ' + name + (detail === undefined ? '' : ' → ' + detail)); }
};

// 每场景独立 Chrome（profile 用系统临时目录，退出后清理）
async function runScenario(scen, cfg) {
  const port = 9500 + Math.floor(Math.random() * 100);
  const profile = path.join(os.tmpdir(), 'ws84_' + scen + '_' + process.pid + '_' + Date.now());
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=' + port, '--user-data-dir=' + profile, '--no-first-run', '--disable-gpu', '--window-size=390,844', 'about:blank'], { stdio: 'ignore' });
  let target = null;
  for (let i = 0; i < 60; i++) {
    await sleep(400);
    try { const r = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' }); const t = await r.json(); if (t && t.webSocketDebuggerUrl) { target = t; break; } } catch (e) {}
  }
  if (!target) { try { chrome.kill('SIGKILL'); } catch (e) {} return { err: 'chrome not ready' }; }

  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0; const pending = new Map(); const activeRules = cfg.rules || [];
  function send(method, params = {}) {
    return new Promise((res) => {
      const i = ++id; const timer = setTimeout(() => { if (pending.has(i)) { pending.delete(i); res(null); } }, 12000);
      pending.set(i, (v) => { clearTimeout(timer); res(v); });
      try { ws.send(JSON.stringify({ id: i, method, params })); } catch (e) { clearTimeout(timer); pending.delete(i); res(null); }
    });
  }
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.method === 'Fetch.requestPaused') {
      const url = (m.params.request && m.params.request.url) || '';
      const p = m.params;
      const rule = activeRules.find(([frag]) => url.includes(frag));
      if (rule && rule[1] === 'fail') {
        ws.send(JSON.stringify({ id: ++id, method: 'Fetch.failRequest', params: { requestId: p.requestId, errorReason: 'ConnectionRefused' } }));
      } else if (rule && rule[1] === 'crash') {
        const body = Buffer.from('throw new Error("simulated crash");').toString('base64');
        ws.send(JSON.stringify({ id: ++id, method: 'Fetch.fulfillRequest', params: { requestId: p.requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'application/javascript' }], body } }));
      }
    }
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result || m.error); pending.delete(m.id); }
  };
  const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true }); return r && r.result ? r.result.value : '{}'; };

  await send('Page.enable'); await send('Runtime.enable');
  if (activeRules.length) await send('Fetch.enable', { patterns: activeRules.map(([frag]) => ({ urlPattern: '*' + frag + '*', requestStage: 'Request' })) });
  await send('Network.emulateNetworkConditions', { offline: false, latency: cfg.net[1], downloadThroughput: cfg.net[0] * 1024 * 1024 / 8, uploadThroughput: cfg.net[0] * 1024 * 1024 / 8 });
  await send('Emulation.setCPUThrottlingRate', { rate: cfg.cpu || 4 });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `
    window.__samples = [];
    (function poll(){
      try {
        var sk = document.getElementById('app-skeleton');
        var skVis = !!(sk && sk.style.display !== 'none' && sk.getClientRects().length > 0);
        var btns = document.querySelectorAll('#grade-grid .grade-btn').length;
        var txt = document.body ? (document.body.innerText || '').replace(/\\s+/g, '').length : 0;
        window.__samples.push({ t: Math.round(performance.now()), sk: skVis?1:0, b: btns, x: txt });
      } catch (e) {}
      if (performance.now() < 32000) setTimeout(poll, 100);
    })();
    ${cfg.init || ''}
  ` });
  await send('Page.navigate', { url: BASE });
  await sleep(cfg.observeMs || 13500);

  const raw = await ev(`(function(){
    var s = window.__samples || [];
    if (!s.length) return JSON.stringify({n:0});
    var fcp = (performance.getEntriesByType('paint')||[]).filter(function(e){return /contentful/.test(e.name);})[0];
    var fcpT = fcp ? Math.round(fcp.startTime) : 0;
    var firstGrade = (s.find(x=>x.b>0)||{}).t;
    var blankMax=0, cur=0;
    s.forEach(x=>{ if(x.t>=fcpT && !x.sk && x.b===0 && x.x<8){cur++; if(cur>blankMax)blankMax=cur;} else cur=0; });
    var g = document.querySelectorAll('#grade-grid .grade-btn').length;
    var fb = !!document.querySelector('.boot-fallback-tip');
    return JSON.stringify({ n:s.length, fcpT:fcpT, firstGradeMs:firstGrade===undefined?null:firstGrade, blankMaxMs:blankMax*100, gradeBtns:g, fallback:fb });
  })()`);
  let d = {};
  try { d = JSON.parse(raw || '{}'); } catch (e) { d = {}; }

  try { ws.close(); } catch (e) {}
  for (let i = 0; i < 15; i++) { try { chrome.kill('SIGKILL'); } catch (e) {} await sleep(150); try { fs.rmSync(profile, { recursive: true, force: true }); break; } catch (e) {} }
  return d;
}

const filter = process.env.SCEN_FILTER ? process.env.SCEN_FILTER.split(',') : null;
const runList = filter ? Object.entries(SCENARIOS).filter(([s]) => filter.includes(s)) : Object.entries(SCENARIOS);
console.log('=== TC-084 白屏卡点全场景矩阵（' + runList.length + ' 场景）===');
for (const [scen, cfg] of runList) {
  let d = {};
  try { d = await runScenario(scen, cfg); } catch (e) { d = { err: String(e) }; }
  // 采样器偶发未注入（导航资源被拦截的竞态），重试一次以排除测试框架抖动
  if ((d.n || 0) <= 20 && !d.err) {
    await sleep(500);
    try { d = await runScenario(scen, cfg); } catch (e) { d = { err: String(e) }; }
  }
  check(scen + ' 采样有效', (d.n || 0) > 20, 'n=' + d.n + (d.err ? ' ' + d.err : ''));
  check(scen + ' 首绘后无白屏(连续<1s)', (d.blankMaxMs || 0) <= 1000, '空白=' + d.blankMaxMs + 'ms');
  check(scen + ' 年级卡/兜底渲染', (d.gradeBtns > 0) || d.fallback === true, 'cards=' + d.gradeBtns + ' fb=' + d.fallback);
}

console.log('\n=== 汇总 ===\nPASS=' + pass + ' FAIL=' + fail);
try { server.close(); } catch (e) {}
process.exit(fail > 0 ? 1 : 0);
