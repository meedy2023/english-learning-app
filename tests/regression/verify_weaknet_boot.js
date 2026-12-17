/* TC-081 · v364 弱网首绘白屏治理（BUG-PERF-005）
 * 目标：把「开始下载 → 骨架屏首次绘制」所需字节压到最小：
 *   1) index.html 首绘前字节（到骨架标记结束为止）gzip < 6KB，且关键内联 CSS < 2KB
 *   2) head 无渲染阻塞的大 <style>/<script>；大 CSS 外置 styles.css（preload+onload 非阻塞），fflate 外置 defer
 *   3) 自愈脚本后置到骨架之后；全部 defer 脚本位于骨架之后
 *   4) 主脚本 app.min.js 压缩产物与源码 sha1 对齐，体积 < 450KB；官方站点不压缩 .js 也能少下 ~270KB
 *   5) SW：HTML 缓存优先+后台刷新（弱网/离线重复打开不等网络）；styles.css/fflate.js/app.min.js 预缓存
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const ROOT = path.join(__dirname, '..', '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const size = (p) => fs.statSync(path.join(ROOT, p)).size;

let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) { pass++; console.log('  [PASS] ' + name); }
  else { fail++; console.log('  [FAIL] ' + name + (detail === undefined ? '' : ' → ' + detail)); }
}

const html = read('frontend/index.html');
const css = read('frontend/styles.css');
const app = read('frontend/app.js');
const appMin = read('frontend/app.min.js');
const sw = read('frontend/sw.js');

console.log('=== 1. 首绘前关键路径预算（到骨架标记结束） ===');
const skEnd = html.indexOf('</div>\n<script>\n  window.__hideSkeleton');
check('骨架标记与隐藏脚本存在', skEnd > 0);
const critical = html.slice(0, skEnd);
const critGz = zlib.gzipSync(Buffer.from(critical, 'utf8')).length;
check('首绘前字节 gzip < 6KB', critGz < 6 * 1024, critGz);
check('首绘前不含 fflate 大内联脚本', critical.indexOf('内联 deflate') < 0);
check('首绘前不含自愈脚本（已后置）', critical.indexOf('BUG-CACHE-003') < 0);
check('首绘前不含 app.js/app.min.js', critical.indexOf('src="app.min.js"') < 0 && critical.indexOf('src="app.js"') < 0);
const styleMatch = critical.match(/<style>([\s\S]*?)<\/style>/);
check('首绘前内联关键 CSS 存在且 < 2KB', !!styleMatch && Buffer.byteLength(styleMatch[1], 'utf8') < 2048, styleMatch ? Buffer.byteLength(styleMatch[1], 'utf8') : -1);
check('关键 CSS 覆盖骨架布局与动画', !!styleMatch && /#app-skeleton\s*\{/.test(styleMatch[1]) && /@keyframes sk-shimmer/.test(styleMatch[1]));
check('首绘前无渲染阻塞 stylesheet（仅 noscript 兜底）', critical.replace(/<noscript><link rel="stylesheet" href="styles\.css"><\/noscript>/g, '').indexOf('<link rel="stylesheet"') < 0);
check('首绘前无同步 <script src=', !/<script src=/.test(critical));

console.log('=== 2. 外置资源与阻塞检查 ===');
check('完整样式表 styles.css 存在且体积合理', size('frontend/styles.css') > 40 * 1024);
check('styles.css 采用 preload+onload 非阻塞加载', html.indexOf('<link rel="preload" href="styles.css" as="style" onload="this.onload=null;this.rel=\'stylesheet\'">') >= 0);
check('styles.css 在 head 中无渲染阻塞引用（仅 noscript 兜底）', (html.match(/<link rel="stylesheet"/g) || []).length === 1 && html.indexOf('<noscript><link rel="stylesheet" href="styles.css"></noscript>') >= 0);
check('fflate.js 外置且以 defer 先于主脚本', /<script defer src="fflate\.js"><\/script>/.test(html) && html.indexOf('<script defer src="fflate.js">') < html.indexOf('<script defer src="app.min.js">'));
check('fflate.js 内容完整（含 fflate 模块导出）', size('frontend/fflate.js') > 25 * 1024 && /fflate=/.test(read('frontend/fflate.js')));
let maxInline = 0;
for (const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) maxInline = Math.max(maxInline, Buffer.byteLength(m[1], 'utf8'));
check('index 最大内联 <script> < 8KB（无 33KB fflate / 5.5KB 自愈前置）', maxInline < 8 * 1024, maxInline);
check('自愈脚本位于骨架与兜底脚本之间（解析阻塞不挡首绘）', html.indexOf('BUG-CACHE-003') > html.indexOf('id="app-skeleton"') && html.indexOf('BUG-CACHE-003') < html.indexOf('boot-fallback-tip'));

console.log('=== 3. 主脚本压缩产物 ===');
const sha = crypto.createHash('sha1').update(app, 'utf8').digest('hex');
check('app.min.js source-sha1 与源码一致（防漏压缩）', appMin.indexOf('source-sha1=' + sha) >= 0, sha);
check('app.min.js < 450KB 且 <= 源码 65%', size('frontend/app.min.js') < 450 * 1024 && size('frontend/app.min.js') <= size('frontend/app.js') * 0.65);
check('index 引用 app.min.js（不再请求 660KB 源码）', /<script defer src="app\.min\.js"><\/script>/.test(html) && html.indexOf('src="app.js"') < 0 && html.indexOf('href="app.js"') < 0);
check('app.min.js 顶层入口名保留（onclick 可用）', ['function loadGrades', 'function openGrade', 'function openLogin', 'function openSettings', 'function switchView'].every(k => appMin.indexOf(k) >= 0));

console.log('=== 4. SW 弱网策略 ===');
check('SW HTML stale-while-revalidate（缓存优先+后台刷新）', /function resolveNavigation/.test(sw) && /function backgroundRefresh/.test(sw) && /caches\.match\(request, \{ ignoreSearch: true \}\)/.test(sw) && /backgroundRefresh\(request\);[\s\S]*?return cached;/.test(sw));
check('SW 预缓存包含 styles.css/fflate.js/app.min.js', ["'./styles.css'", "'./fflate.js'", "'./app.min.js'"].every(x => sw.indexOf(x) >= 0));
check('SW 预缓存不含 data JSON / share-cover', !/'\.\/data\//.test(sw) && sw.indexOf('share-cover.png') < 0);
check('SW 缓存版本 v364', /const CACHE = 'english-app-v364';/.test(sw));

console.log('=== 5. 双份一致 ===');
for (const f of ['index.html', 'styles.css', 'fflate.js', 'app.min.js', 'app.js', 'sw.js', 'version.json']) {
  check('frontend/docs ' + f + ' 一致', read('frontend/' + f) === read('docs/' + f));
}

console.log('\n=== 汇总 ===\nPASS=' + pass + '  FAIL=' + fail);
process.exit(fail ? 1 : 0);
