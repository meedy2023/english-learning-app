/**
 * TC-056：积分显示口径统一验证（BUG-SHOP-004）
 * 问题：顶栏徽章/积分详情金色卡片显示「总积分 1786」，可用余额却是 826，
 *       用户误以为 1786 分都能花。
 * 修复：徽章与金色卡片主数字统一显示「可用余额」（total − spent），
 *       并在小字标注「总积分 X · 已兑换 Y」；兑换成功后同步刷新徽章。
 * 抽取 frontend/index.html 真实函数片段，在最小 DOM/PointsShop 桩里执行，无网络无 CDP。
 */
'use strict';
const fs = require('fs');
const vm = require('vm');
const path = require('path');
function __idx(p) { return fs.readFileSync(p, 'utf8') + fs.readFileSync(String(p).replace(/index\.html$/, 'app.js'), 'utf8') + '</script>'; }

const HTML = __idx(path.join(__dirname, '..', '..', 'frontend', 'index.html'));
let pass = 0, fail = 0;
function check(name, cond) {
  if (cond) { pass++; console.log('  [PASS] ' + name); }
  else { fail++; console.log('  [FAIL] ' + name); }
}
function extractBetween(src, startMark, endMark, includeEnd) {
  const s = src.indexOf(startMark);
  if (s < 0) throw new Error('start mark not found: ' + startMark);
  const e = src.indexOf(endMark, s + startMark.length);
  if (e < 0) throw new Error('end mark not found: ' + endMark);
  return src.slice(s, includeEnd === false ? e : e + endMark.length);
}

// ========== 场景 1：getSpendablePoints + updatePointsDisplay ==========
console.log('\n=== 场景 1：徽章显示可用余额 ===');
{
  const src = extractBetween(HTML,
    'function getSpendablePoints()',
    '// 进入积分页前', false);
  const badge = { textContent: '' };
  let ready = true, balanceVal = 826, totalVal = 1786;
  const sandbox = {
    window: { PointsShop: {
      isReady: function(){ return ready; },
      Wallet: { balance: function(){ return balanceVal; } }
    } },
    PointsShop: {
      isReady: function(){ return ready; },
      Wallet: { balance: function(){ return balanceVal; } }
    },
    Points: { getData: function(){ return { total: totalVal }; } },
    updateTopAvatar: function(){},
    document: { getElementById: function(id){ return id === 'points-display' ? badge : null; } }
  };
  vm.createContext(sandbox);
  vm.runInContext(src, sandbox);

  vm.runInContext('updatePointsDisplay()', sandbox);
  check('商城就绪时徽章显示可用余额 826（非总积分 1786）', badge.textContent === '🏆 826分');
  check('徽章文本不含总积分数值', badge.textContent.indexOf('1786') < 0);

  balanceVal = 826 + 11; // 学习后余额 +11
  vm.runInContext('updatePointsDisplay()', sandbox);
  check('余额变化后徽章实时刷新为 837', badge.textContent === '🏆 837分');

  ready = false; // 商城未就绪，回退总积分
  vm.runInContext('updatePointsDisplay()', sandbox);
  check('商城未就绪时回退显示总积分', badge.textContent === '🏆 1786分');
}

// ========== 场景 2：积分详情金色卡片主数字与标注 ==========
console.log('\n=== 场景 2：金色卡片显示可用积分并标注 ===');
{
  check('金色卡片主数字用 spendable 变量', /\$\{spendable\}/.test(HTML));
  check('主数字下方文案为「可用积分」', /font-size:14px;opacity:0\.9">可用积分</.test(HTML));
  check('标注总积分与已兑换', /总积分 \$\{data\.total\} · 已兑换 \$\{data\.total - spendable\}/.test(HTML));
  check('余额行文案改为「当前可用余额」', /当前可用余额 <strong[^>]*>\$\{spendable\}<\/strong> 分，可在商城兑换/.test(HTML));
  check('保留「总积分用于等级，不影响兑换」说明', /总积分用于等级，不影响兑换/.test(HTML));
  check('逛商城按钮图标为金杯 🏆（与金色卡片一致）', HTML.indexOf('🏆 逛商城 · 用积分兑换徽章') >= 0);
  check('逛商城按钮不再用旧 🏬 图标', HTML.indexOf('🏬 逛商城') < 0);
  check('商城页两处标题图标为 🏆（视图标题/首页商城卡，余额卡标题已移除）', (HTML.match(/🏆 积分商城/g) || []).length === 2);
  check('全页无残留 🏬 图标', HTML.indexOf('🏬') < 0);
  check('showPointsDetail 中定义 spendable', /function showPointsDetail\(\) \{\s*const data = Points\.getData\(\);\s*const spendable = getSpendablePoints\(\);/.test(HTML));
  check('不再出现旧的「总积分」大字标签', /font-size:32px;font-weight:700">\$\{data\.total\}<\/div>\s*<div[^>]*>总积分</.test(HTML) === false);
}

// ========== 场景 3：兑换成功后刷新徽章 ==========
console.log('\n=== 场景 3：兑换成功后同步刷新徽章 ===');
{
  const src = extractBetween(HTML, 'function shopBuy(id) {', 'function shopEquip(id)', false);
  const fn = new Function('window','PointsShop','toast','shopCelebrate','CloudSync','renderShop','updatePointsDisplay','updateTopAvatar','item','r',
    src + '\nreturn shopBuy;');
  let shopReady = true, checkedOut = { ok:true }, refreshed = 0, rendered = 0, synced = 0, topAvatarRefreshed = 0;
  const ps = {
    isReady: function(){ return shopReady; },
    Catalog: { get: function(){ return { id:'badge_x', name:'星徽', glyph:'⭐' }; } },
    Store: { checkout: function(){ return checkedOut; } },
    Wallet: { balance: function(){ return 700; } }
  };
  const shopBuy = fn(
    { PointsShop: ps, CloudSync: { syncNow: function(){ synced++; } } },
    ps, function(){}, function(){}, { syncNow: function(){ synced++; } },
    function(){ rendered++; }, function(){ refreshed++; }, function(){ topAvatarRefreshed++; },
    null, checkedOut);
  shopBuy('badge_x');
  check('兑换成功后调用 updatePointsDisplay 刷新徽章', refreshed === 1);
  check('兑换成功后调用 updateTopAvatar 刷新顶栏头像', topAvatarRefreshed === 1);
  check('兑换成功后仍渲染商城', rendered === 1);
  check('兑换成功后仍触发云同步', synced === 1);
}

// ========== 场景 4：双份一致 + 版本 v363 ==========
console.log('\n=== 场景 4：双份一致与版本号 ===');
{
  const DOCS = __idx(path.join(__dirname, '..', '..', 'docs', 'index.html'));
  check('frontend 与 docs index.html 逐字节一致', HTML === DOCS);
  check('内嵌版本 v363', /<meta name="app-version" content="v363">/.test(HTML));
  check('SW 缓存版本 v363', /english-app-v363/.test(fs.readFileSync(path.join(__dirname,'..','..','frontend','sw.js'),'utf8')));
}

console.log('\n==== 结果：' + pass + ' PASS / ' + fail + ' FAIL ====');
process.exit(fail ? 1 : 0);
