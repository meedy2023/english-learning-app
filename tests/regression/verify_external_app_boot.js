/* TC-080 · v360 首屏秒开：660KB 主脚本外置 app.js + 关键脚本 defer + 启动挂起兜底
 * 校验 frontend/index.html、frontend/app.js、sw.js 与双份一致性、纯 LF。
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const ROOT = path.join(__dirname, '..', '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const size = (p) => fs.statSync(path.join(ROOT, p)).size;

let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) { pass++; console.log('  [PASS] ' + name); }
  else { fail++; console.log('  [FAIL] ' + name + (detail === undefined ? '' : ' → ' + detail)); }
}

const html = read('frontend/index.html');
const app = read('frontend/app.js');
const sw = read('frontend/sw.js');
const vj = read('frontend/version.json');

console.log('=== 1. 主脚本外置与首屏体积 ===');
check('index.html 不再内联主脚本（无「全局状态」块）', html.indexOf('// ========== 全局状态 ==========') < 0);
check('app.js 含主脚本入口标记', app.indexOf('// ========== 全局状态 ==========') >= 0);
check('app.js 不含 </script> 结束标记（外置后语法安全）', !/<\/script>/i.test(app));
check('app.js 体积 > 600KB（确为原主脚本）', size('frontend/app.js') > 600 * 1024, size('frontend/app.js'));
check('index.html 体积 < 150KB', size('frontend/index.html') < 150 * 1024, size('frontend/index.html'));
const gz = zlib.gzipSync(Buffer.from(html, 'utf8')).length;
check('index.html gzip < 40KB（原 219KB）', gz < 40 * 1024, gz);

console.log('=== 2. 并行下载与不阻塞首绘 ===');
check('head 预载 app.js', html.indexOf('<link rel="preload" href="app.js" as="script">') >= 0);
check('app.js 使用 defer 加载', /<script defer src="app\.js"><\/script>/.test(html));
check('api-shim.js 使用 defer 加载', /<script defer src="api-shim\.js"><\/script>/.test(html));
check('points-shop.js 使用 defer 加载', /<script defer src="points-shop\.js"><\/script>/.test(html));
check('defer 脚本按 api-shim → points-shop → app.js 文档顺序', (() => {
  const a = html.indexOf('<script defer src="api-shim.js"></script>');
  const b = html.indexOf('<script defer src="points-shop.js"></script>');
  const c = html.indexOf('<script defer src="app.js"></script>');
  return a > 0 && b > a && c > b;
})());
check('三条 defer 脚本均无 parser 阻塞（html 不含无 defer 的这三条）', !/<script src="(?:app|api-shim|points-shop)\.js"><\/script>/.test(html));
check('骨架屏样式/标记仍在 HTML 中（先于脚本出现）', html.indexOf('id="app-skeleton"') > 0 && html.indexOf('id="app-skeleton"') < html.indexOf('<script defer src="app.js">'));

console.log('=== 3. 启动挂起兜底（脚本挂起不再只剩转圈） ===');
const shimPos = html.indexOf('<script defer src="api-shim.js"></script>');
const guardStart = html.lastIndexOf('<script>', shimPos);
const guard = guardStart >= 0 ? html.slice(guardStart, shimPos) : '';
check('兜底脚本位于 api-shim.js 之前（解析阻塞时定时器已注册）', guardStart > 0 && guardStart < shimPos);
check('兜底定时 8000ms', /setTimeout\(function \(\) \{[\s\S]*?\}, 8000\);/.test(guard));
check('已有年级卡时直接返回（不覆盖正常渲染）', guard.indexOf("grid.querySelector('.grade-btn')") >= 0 && /return;/.test(guard));
check('兜底撤除骨架屏', guard.indexOf('__hideSkeleton') >= 0);
check('兜底渲染 6 个年级卡（三~八年级，点击重载重试）', ['三年级', '四年级', '五年级', '六年级', '七年级', '八年级'].every(g => guard.indexOf(g) >= 0) && guard.indexOf('location.reload()') >= 0);
check('兜底提示文案存在', guard.indexOf('boot-fallback-tip') >= 0 && guard.indexOf('加载较慢') >= 0);

console.log('=== 4. SW 预缓存与版本 v360 ===');
check('SW 预缓存 app.js', sw.indexOf("'./app.js'") >= 0);
check('SW 缓存版本 v360', /const CACHE = 'english-app-v360';/.test(sw));
check('SW 不预缓存 data JSON 与 share-cover', !/'\\.\/data\//.test(sw) && sw.indexOf('share-cover.png') < 0);
check('index 内嵌版本 v360', html.indexOf('<meta name="app-version" content="v360">') >= 0);
check('app/app-version 与 sw/version.json 一致 v360', app.indexOf("u.searchParams.set('_v', 'v360');") >= 0 && /"version":"v360"/.test(vj));
check('app.js 不含旧版 v359', app.indexOf('v359') < 0 && html.indexOf('v359') < 0);

console.log('=== 5. 双份同步与 LF ===');
for (const f of ['index.html', 'app.js', 'sw.js', 'version.json']) {
  check('frontend/docs ' + f + ' 逐字节一致', read('frontend/' + f) === read('docs/' + f));
}
for (const f of ['index.html', 'app.js', 'sw.js', 'version.json', 'docs/index.html', 'docs/app.js']) {
  const buf = fs.readFileSync(path.join(ROOT, 'frontend', f.replace(/^docs\//, '')));
  check(f + ' 纯 LF（无 CR）', buf.indexOf(Buffer.from('\r\n')) < 0 && buf.indexOf(0x0d) < 0);
}
check('publish/app.js 与 docs 一致', (() => {
  try { return fs.readFileSync(path.join(ROOT, 'publish/app.js')).equals(fs.readFileSync(path.join(ROOT, 'docs/app.js'))); }
  catch (e) { return false; }
})());

console.log('\n=== 汇总 ===\nPASS=' + pass + '  FAIL=' + fail);
process.exit(fail ? 1 : 0);
