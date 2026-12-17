/* TC-080 · v364 弱网秒开：骨架关键 CSS 内联 + 大 CSS/fflate 外置 + 压缩主脚本 app.min.js + defer + 启动挂起兜底
 * 校验 frontend/index.html、styles.css、fflate.js、app.js / app.min.js、sw.js 与双份一致性、纯 LF。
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
const fflate = read('frontend/fflate.js');
const app = read('frontend/app.js');
const appMin = read('frontend/app.min.js');
const sw = read('frontend/sw.js');
const vj = read('frontend/version.json');

console.log('=== 1. 主脚本外置/压缩与首屏体积 ===');
check('index.html 不再内联主脚本（无「全局状态」块）', html.indexOf('// ========== 全局状态 ==========') < 0);
check('index.html 不再内联 50KB 大样式表（无「基础重置」块）', html.indexOf('/* ========== 基础重置 ========== */') < 0);
check('index.html 不再内联 fflate 压缩库', html.indexOf('内联 deflate 压缩库') < 0 && /fflate=/.test(fflate));
check('app.js 含主脚本入口标记', app.indexOf('// ========== 全局状态 ==========') >= 0);
check('app.js 不含 </script> 结束标记（外置后语法安全）', !/<\/script>/i.test(app));
check('app.js 体积 > 600KB（确为原主脚本）', size('frontend/app.js') > 600 * 1024, size('frontend/app.js'));
check('app.min.js 体积 300~450KB（压缩产物）', size('frontend/app.min.js') > 300 * 1024 && size('frontend/app.min.js') < 450 * 1024, size('frontend/app.min.js'));
check('app.min.js 比 app.js 小 35% 以上', size('frontend/app.min.js') < size('frontend/app.js') * 0.65, size('frontend/app.min.js'));
check('app.min.js 无 </script> 标记', !/<\/script>/i.test(appMin));
check('index.html 体积 < 50KB', size('frontend/index.html') < 50 * 1024, size('frontend/index.html'));
const gz = zlib.gzipSync(Buffer.from(html, 'utf8')).length;
check('index.html gzip < 13KB（v360 为 34.8KB）', gz < 13 * 1024, gz);
const cssGz = zlib.gzipSync(Buffer.from(css, 'utf8')).length;
check('styles.css 含完整样式且 gzip < 16KB', css.indexOf('.topbar') >= 0 && cssGz < 16 * 1024, cssGz);

console.log('=== 2. 首绘关键路径：内联关键 CSS + 非阻塞加载 ===');
check('head 含关键骨架样式（#app-skeleton 与 sk-shimmer）', /<style>[\s\S]*#app-skeleton[\s\S]*sk-shimmer[\s\S]*<\/style>/.test(html.slice(0, html.indexOf('</head>'))));
check('关键 <style> 位于 <head> 且先于大外链样式', html.indexOf('<style>') > 0 && html.indexOf('<style>') < html.indexOf('styles.css'));
check('styles.css 以 preload + onload 非阻塞加载', /<link rel="preload" href="styles\.css" as="style" onload="this\.onload=null;this\.rel='stylesheet'">/.test(html));
check('styles.css 无渲染阻塞 stylesheet 链接（noscript 除外）', (html.match(/<link rel="stylesheet" href="styles\.css">/g) || []).length === 1 && html.indexOf('<noscript><link rel="stylesheet" href="styles.css"></noscript>') >= 0);
check('noscript 兜底加载 styles.css', /<noscript><link rel="stylesheet" href="styles\.css"><\/noscript>/.test(html));
check('自愈脚本后置到骨架之后（骨架标记先于自愈脚本）', html.indexOf('id="app-skeleton"') > 0 && html.indexOf('BUG-CACHE-003') > html.indexOf('id="app-skeleton"'));
check('自愈脚本标记注释随脚本移动（测试可抽取）', html.indexOf('<!-- 强制版本更新') > html.indexOf('id="app-skeleton"'));

console.log('=== 3. 并行下载与不阻塞首绘 ===');
check('head 预载 app.min.js', html.indexOf('<link rel="preload" href="app.min.js" as="script">') >= 0);
check('head 预载 api-shim.js / points-shop.js', html.indexOf('<link rel="preload" href="api-shim.js" as="script">') >= 0 && html.indexOf('<link rel="preload" href="points-shop.js" as="script">') >= 0);
check('app.min.js 使用 defer 加载', /<script defer src="app\.min\.js"><\/script>/.test(html));
check('api-shim.js 使用 defer 加载', /<script defer src="api-shim\.js"><\/script>/.test(html));
check('points-shop.js 使用 defer 加载', /<script defer src="points-shop\.js"><\/script>/.test(html));
check('fflate.js 使用 defer 加载', /<script defer src="fflate\.js"><\/script>/.test(html));
check('defer 脚本按 api-shim → points-shop → fflate → app.min 文档顺序', (() => {
  const a = html.indexOf('<script defer src="api-shim.js"></script>');
  const b = html.indexOf('<script defer src="points-shop.js"></script>');
  const f = html.indexOf('<script defer src="fflate.js"></script>');
  const c = html.indexOf('<script defer src="app.min.js"></script>');
  return a > 0 && b > a && f > b && c > f;
})());
check('四条 defer 脚本均无 parser 阻塞（html 不含无 defer 的对应 script 标签）', !/<script src="(?:app\.min|app|api-shim|points-shop|fflate)\.js"><\/script>/.test(html));
check('骨架屏标记先于全部 defer 脚本', html.indexOf('id="app-skeleton"') > 0 && html.indexOf('id="app-skeleton"') < html.indexOf('<script defer src="api-shim.js">'));
check('index 不再引用未压缩 app.js', html.indexOf('src="app.js"') < 0 && html.indexOf('href="app.js"') < 0);

console.log('=== 4. 启动挂起兜底（脚本挂起不再只剩转圈） ===');
const shimPos = html.indexOf('<script defer src="api-shim.js"></script>');
const guardStart = html.lastIndexOf('<script>', shimPos);
const guard = guardStart >= 0 ? html.slice(guardStart, shimPos) : '';
check('兜底脚本位于 api-shim.js 之前（解析阻塞时定时器已注册）', guardStart > 0 && guardStart < shimPos);
check('兜底定时 8000ms', /setTimeout\(function \(\) \{[\s\S]*?\}, 8000\);/.test(guard));
check('已有年级卡时直接返回（不覆盖正常渲染）', guard.indexOf("grid.querySelector('.grade-btn')") >= 0 && /return;/.test(guard));
check('兜底撤除骨架屏', guard.indexOf('__hideSkeleton') >= 0);
check('兜底渲染 6 个年级卡（三~八年级，点击重载重试）', ['三年级', '四年级', '五年级', '六年级', '七年级', '八年级'].every(g => guard.indexOf(g) >= 0) && guard.indexOf('location.reload()') >= 0);
check('兜底提示文案存在', guard.indexOf('boot-fallback-tip') >= 0 && guard.indexOf('加载较慢') >= 0);
check('骨架 15s 兜底仍在', html.indexOf('setTimeout(window.__hideSkeleton, 15000)') >= 0);

console.log('=== 5. 压缩产物一致性（防改源码漏压缩） ===');
const sha = crypto.createHash('sha1').update(read('frontend/app.js'), 'utf8').digest('hex');
check('app.min.js 头部 source-sha1 与 app.js 一致', appMin.indexOf('source-sha1=' + sha) >= 0, sha);
check('app.min.js 含主脚本入口（压缩后顶层函数保留）', appMin.indexOf('function loadGrades') >= 0 && appMin.indexOf('function openGrade') >= 0 && appMin.indexOf('function speakWord') >= 0);
check('app.js 版本字面量 v364（clearAppCache 的 _v）', app.indexOf("u.searchParams.set('_v', 'v364');") >= 0 && app.indexOf('v360') < 0);

console.log('=== 6. SW 预缓存与版本 v364 ===');
check('SW 预缓存 app.min.js', sw.indexOf("'./app.min.js'") >= 0 && sw.indexOf("'./app.js'") < 0);
check('SW 预缓存 styles.css / fflate.js', sw.indexOf("'./styles.css'") >= 0 && sw.indexOf("'./fflate.js'") >= 0);
check('SW 缓存版本 v364', /const CACHE = 'english-app-v364';/.test(sw));
check('SW HTML 缓存优先 + 后台刷新（弱网重复打开秒开）', /e\.respondWith\(resolveNavigation\(e\.request, e\)\)/.test(sw) && /function backgroundRefresh/.test(sw) && /caches\.match\(request, \{ ignoreSearch: true \}\)/.test(sw) && /if \(isResponse\(cached\)(?: && cached\.ok)?\) \{[\s\S]*?backgroundRefresh\(request\);[\s\S]*?return cached;/.test(sw));
check('SW 不预缓存 data JSON 与 share-cover', !/'\.\/data\//.test(sw) && sw.indexOf('share-cover.png') < 0);
check('index 内嵌版本 v364', html.indexOf('<meta name="app-version" content="v364">') >= 0);
check('sw/version.json 一致 v364', /"version":"v364"/.test(vj));

console.log('=== 7. 双份同步与 LF ===');
for (const f of ['index.html', 'styles.css', 'fflate.js', 'app.min.js', 'app.js', 'sw.js', 'version.json']) {
  check('frontend/docs ' + f + ' 逐字节一致', read('frontend/' + f) === read('docs/' + f));
}
for (const f of ['frontend/index.html', 'frontend/styles.css', 'frontend/fflate.js', 'frontend/app.min.js', 'frontend/app.js', 'frontend/sw.js', 'frontend/version.json', 'docs/index.html']) {
  const buf = fs.readFileSync(path.join(ROOT, f));
  check(f + ' 纯 LF（无 CR）', buf.indexOf(Buffer.from('\r\n')) < 0 && buf.indexOf(0x0d) < 0);
}
check('publish/app.min.js 与 docs 一致', (() => {
  try { return fs.readFileSync(path.join(ROOT, 'publish/app.min.js')).equals(fs.readFileSync(path.join(ROOT, 'docs/app.min.js'))); }
  catch (e) { return false; }
})());
check('publish/styles.css 与 docs 一致', (() => {
  try { return fs.readFileSync(path.join(ROOT, 'publish/styles.css')).equals(fs.readFileSync(path.join(ROOT, 'docs/styles.css'))); }
  catch (e) { return false; }
})());
check('publish/fflate.js 与 docs 一致', (() => {
  try { return fs.readFileSync(path.join(ROOT, 'publish/fflate.js')).equals(fs.readFileSync(path.join(ROOT, 'docs/fflate.js'))); }
  catch (e) { return false; }
})());

console.log('=== 8. 底部导航（BUG-NAV-001 / TC-082） ===');
check('app.js 不再用 document.write 写底部导航', !/document\.write\([\s\S]{0,80}bottom-nav/.test(app));
check('app.js 用 insertAdjacentHTML 追加底部导航', /document\.body\.insertAdjacentHTML\('beforeend',\s*`\s*<div class="bottom-nav">/.test(app));
check('app.min.js 同样以 insertAdjacentHTML 写导航', /insertAdjacentHTML\("beforeend",['`][\s\S]{0,12}<div class="bottom-nav">/.test(appMin));
check('底部导航 4 个入口齐全（年级/KET/小托福/拼读）', ['nav-home', 'nav-ket', 'nav-toefl', 'nav-phonics'].every((id) => app.indexOf('id="' + id + '"') >= 0));
check('styles.css 定义固定底部导航', /\.bottom-nav\s*\{[^}]*position:\s*fixed[^}]*bottom:\s*0/.test(css));

console.log('\n=== 汇总 ===\nPASS=' + pass + '  FAIL=' + fail);
process.exit(fail ? 1 : 0);
