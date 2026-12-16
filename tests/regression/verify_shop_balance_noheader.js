/**
 * TC-073：商城余额卡移除「🏆 积分商城」标题与可用积分行
 * 依据真实 frontend/index.html 静态校验：
 *  1) renderShop() 内不再渲染 shop-balance-top/title/num、标题文字与 `${state.balance} 分`
 *  2) 保留等级进度、进度条与「我的形象」预览（renderAvatarHtml）
 *  3) 顶栏标题与积分徽章不受影响（用户只要求去掉余额卡内这两处）
 *  4) 双份逐字节一致、纯 LF、内嵌/SW/version.json 版本 v362
 * 真实 vm 执行余额条渲染由 verify_shop_ui_p2.js 的断言覆盖。
 * 无 CDP / 无网络 / 无本地存储依赖。
 */
'use strict';
const fs = require('fs');
const path = require('path');
function __idx(p) { return fs.readFileSync(p, 'utf8') + fs.readFileSync(String(p).replace(/index\.html$/, 'app.js'), 'utf8') + '</script>'; }

const ROOT = path.join(__dirname, '..', '..');
const HTML = __idx(path.join(ROOT, 'frontend', 'index.html'));
const DOCS = __idx(path.join(ROOT, 'docs', 'index.html'));
const SW = fs.readFileSync(path.join(ROOT, 'frontend', 'sw.js'), 'utf8');
const VJ = fs.readFileSync(path.join(ROOT, 'frontend', 'version.json'), 'utf8');
let pass = 0, fail = 0;
function check(name, cond) {
  if (cond) { pass++; console.log('  PASS ' + name); }
  else { fail++; console.log('  FAIL ' + name); }
}

const s = HTML.indexOf('function renderShop()');
const e = HTML.indexOf('function setShopSeries(', s);
check('找到 renderShop 函数体', s >= 0 && e > s);
const body = HTML.slice(s, e > s ? e : HTML.length);

console.log('\n=== 场景 1：余额卡无标题与分数行 ===');
check('无 shop-balance-top 渲染', body.indexOf('shop-balance-top') < 0);
check('无 shop-balance-title 渲染', body.indexOf('shop-balance-title') < 0);
check('无 shop-balance-num 渲染', body.indexOf('shop-balance-num') < 0);
check('无「🏆 积分商城」标题文字', body.indexOf('🏆 积分商城') < 0);
check('无 `${state.balance} 分` 分数模板', body.indexOf('${state.balance} 分') < 0);
check('余额卡仍以 shop-balance-card 开头', body.indexOf('`<div class="shop-balance-card">') >= 0);

console.log('\n=== 场景 2：余额卡其余内容保留 ===');
check('保留等级进度行', body.indexOf('class="shop-level-line"') >= 0);
check('保留等级进度条', body.indexOf('class="shop-level-bar"') >= 0);
check('保留「我的形象」预览', body.indexOf('${renderAvatarHtml()}') >= 0);
check('等级进度文案仍在', body.indexOf('距下一级还差') >= 0);

console.log('\n=== 场景 3：顶栏标题与积分徽章不受影响 ===');
check('顶栏视图标题仍为「🏆 积分商城」', /shop:\s*"🏆 积分商城"/.test(HTML));
check('顶栏积分徽章仍在', HTML.indexOf('id="points-badge"') >= 0 || HTML.indexOf('🏆 ') >= 0);
check('updatePointsDisplay 仍存在', HTML.indexOf('function updatePointsDisplay') >= 0);

console.log('\n=== 场景 4：双份一致、纯 LF、版本 v362 ===');
check('frontend 与 docs index.html 逐字节一致', HTML === DOCS);
check('内嵌版本 v362', /<meta name="app-version" content="v362">/.test(HTML));
check('SW 缓存版本 v362', /english-app-v362/.test(SW));
check('version.json 版本 v362', /"version"\s*:\s*"v362"/.test(VJ));
check('双份均为纯 LF', HTML.indexOf('\r') < 0 && DOCS.indexOf('\r') < 0);

console.log('\n==== 结果：' + pass + ' PASS / ' + fail + ' FAIL ====');
process.exit(fail ? 1 : 0);
