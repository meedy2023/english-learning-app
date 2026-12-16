/*
 * TC-064：单入口归一——所有入口统一跳到 WorkBuddy 官方地址（BUG-ENTRY-001）
 * 抽取 frontend/index.html 顶部自愈块里的「单入口归一」真实代码，用 vm 最小桩执行，验证：
 *   1. 静态：代码位于自愈脚本块内、用 location.hostname 判断（vm 桩无 hostname 时自动跳过）
 *   2. github.io 访问 → location.replace 到官方地址、固定带 sharecode、透传业务参数、随后 return
 *   3. 官方域名 / 127.0.0.1 / localhost / file: 放行，不跳转
 *   4. 音频 CDN（AUDIO_ORIGIN 指向 github.io 静态 mp3）保留，跳转只作用于 index.html
 *   5. 双份逐字节一致、纯 LF、内嵌/SW/version.json 均 v362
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
const OFFICIAL = 'https://english-learning-ket.app.workbuddy.host/';

console.log('=== 场景 1：单入口归一代码静态校验 ===');
const busterSrc = extractBetween(HTML, '<!-- 强制版本更新', '</script>');
check('单入口归一代码位于自愈脚本块内', busterSrc.indexOf('单入口归一') >= 0);
check('用 location.hostname 判断（不被 origin stub 误伤）', /location\.hostname/.test(busterSrc));
check('vm 桩无 hostname 时 typeof 保护自动跳过', /typeof _host === 'string'/.test(busterSrc));
check('官方域名白名单', /english-learning-ket\.app\.workbuddy\.host/.test(busterSrc));
check('本地开发 127.0.0.1 放行', /127\.0\.0\.1/.test(busterSrc));
check('localhost 放行', /localhost/.test(busterSrc));
check('file: 协议放行', /_proto !== 'file:'/.test(busterSrc));
check('跳转目标固定为官方地址', /new URL\('https:\/\/english-learning-ket\.app\.workbuddy\.host\/'\)/.test(busterSrc));
check('跳转固定带 sharecode=ECJMTYB3H4', /set\('sharecode', DEFAULT_SC\)/.test(busterSrc));
check('透传 grade/view/_v 业务参数', /\['grade', 'view', '_v'\]/.test(busterSrc));
check('location.replace 后立即 return（不与自愈重载竞争）', /location\.replace\(_dest\.toString\(\)\);\s*return;/.test(busterSrc));

// 抽取「单入口归一」这一段到 meta 行为止，vm 最小桩执行
const gateSrc = extractBetween(HTML, '// ===== 单入口归一', 'var meta = document.querySelector(\'meta[name="app-version"]\');');

function runGate(opt) {
  const state = { replaced: [] };
  const sb = {
    location: Object.assign({ replace(t) { state.replaced.push(t); } }, opt.location),
    URL: URL, URLSearchParams: URLSearchParams,
    DEFAULT_SC: 'ECJMTYB3H4',
    document: { querySelector() { return null; } },
    console: console
  };
  sb.window = sb;
  // gateSrc 含 IIFE 内的 return，需包进函数体执行
  vm.runInContext('(function () {\n' + gateSrc + '\n})()', vm.createContext(sb));
  return state;
}

console.log('\n=== 场景 2：github.io 访问 → 跳到官方地址 ===');
(function () {
  const st = runGate({ location: {
    hostname: 'meedy2023.github.io', protocol: 'https:',
    href: 'https://meedy2023.github.io/english-learning-app/?grade=%E4%B8%89%E5%B9%B4%E7%BA%A7&view=shop'
  } });
  check('github.io 触发跳转', st.replaced.length === 1);
  check('落到 WorkBuddy 官方域名', st.replaced[0] && st.replaced[0].indexOf(OFFICIAL) === 0);
  check('跳转带 sharecode=ECJMTYB3H4', st.replaced[0] && st.replaced[0].indexOf('sharecode=ECJMTYB3H4') >= 0);
  check('透传 grade=三年级', st.replaced[0] && st.replaced[0].indexOf('grade=%E4%B8%89%E5%B9%B4%E7%BA%A7') >= 0);
  check('透传 view=shop', st.replaced[0] && st.replaced[0].indexOf('view=shop') >= 0);
})();

console.log('\n=== 场景 3：官方域名 / 本地 / file: 放行 ===');
[
  { name: '官方域名不跳转', loc: { hostname: 'english-learning-ket.app.workbuddy.host', protocol: 'https:', href: OFFICIAL + '?sharecode=ECJMTYB3H4' } },
  { name: '127.0.0.1 本地不跳转', loc: { hostname: '127.0.0.1', protocol: 'http:', href: 'http://127.0.0.1:8765/index.html' } },
  { name: 'localhost 本地不跳转', loc: { hostname: 'localhost', protocol: 'http:', href: 'http://localhost:8765/index.html' } },
  { name: 'file: 本地打开不跳转', loc: { hostname: '', protocol: 'file:', href: 'file:///C:/app/index.html' } },
  { name: 'vm 桩无 hostname 不跳转', loc: {} }
].forEach(function (c) {
  const st = runGate({ location: c.loc });
  check(c.name, st.replaced.length === 0);
});

console.log('\n=== 场景 4：音频 CDN 与入口隔离 ===');
check('AUDIO_ORIGIN 仍指向 github.io 静态资源', /AUDIO_ORIGIN\s*=\s*\/github\\\.io\$\/i\.test\(location\.hostname\)\s*\?\s*''\s*:\s*'https:\/\/meedy2023\.github\.io\/english-learning-app\/'/.test(HTML));
check('openLogin 未恢复外跳（与单入口不冲突）', (function () {
  const s = HTML.indexOf('  function openLogin() {');
  const e = HTML.indexOf('\n  function ', s + 10);
  const b = HTML.slice(s, e > s ? e : HTML.length);
  return b.indexOf('window.location.href') < 0 && b.indexOf('autologin=1') < 0 && b.indexOf("switchView('login')") >= 0;
})());

setTimeout(function () {
  console.log('\n=== 场景 5：静态一致性 ===');
  check('index 双份一致', __idx('frontend/index.html') === __idx('docs/index.html'));
  check('内嵌版本 v362', /app-version" content="v362"/.test(HTML));
  check('SW 缓存版本 v362', /english-app-v362/.test(SWJS));
  check('version.json v362', /"version"\s*:\s*"v362"/.test(fs.readFileSync('frontend/version.json','utf8')));
  check('全部文件纯 LF', ['frontend/index.html','docs/index.html','frontend/sw.js','docs/sw.js','frontend/version.json','docs/version.json']
    .every(f => !fs.readFileSync(f).includes(Buffer.from('\r\n'))));

  console.log('\n=== 汇总 ===');
  console.log('PASS=' + pass + ' FAIL=' + fail);
  if (fail) process.exitCode = 1;
}, 30);
