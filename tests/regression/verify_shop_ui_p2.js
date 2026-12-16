/**
 * 积分商城 P2 UI 验证（Node 运行，无浏览器/CDP 依赖）
 *
 * 运行： node tests/regression/verify_shop_ui_p2.js
 *
 * 抽取 frontend/index.html 中真实的 P2 商城代码块，在 vm 沙盒中注入
 * 最小 DOM / Points / PointsShop / CloudSync 桩，验证：
 *   - 独立视图、入口、脚本加载、SW 预缓存
 *   - 等级/余额条、稀有度卡片、四种商品状态
 *   - 余额不足只显示“再攒 N 分就能解锁”，禁用“积分不足”
 *   - 兑换/装备/去赚取/庆祝反馈均走既有领域层与视图切换
 */
'use strict';

var fs = require('fs');
var path = require('path');
var vm = require('vm');
function __idx(p) { return fs.readFileSync(p, 'utf8') + fs.readFileSync(String(p).replace(/index\.html$/, 'app.js'), 'utf8') + '</script>'; }

var ROOT = path.join(__dirname, '..', '..');
var html = __idx(path.join(ROOT, 'frontend', 'index.html'));
var sw = fs.readFileSync(path.join(ROOT, 'frontend', 'sw.js'), 'utf8');

var passed = 0;
var failed = 0;
function check(name, cond, detail) {
  if (cond) { passed++; console.log('  [PASS] ' + name); }
  else { failed++; console.log('  [FAIL] ' + name + (detail ? '  -> ' + detail : '')); }
}

console.log('=== 1. 静态挂载点 ===');
check('独立视图 view-shop 存在', html.indexOf('id="view-shop"') >= 0);
check('points-shop.js 被页面加载', /<script\s+defer\s+src="points-shop\.js"><\/script>/.test(html));
check('积分详情有“逛商城”入口', html.indexOf('🏆 逛商城') >= 0);
check('积分详情有可用余额行', html.indexOf('可用余额') >= 0);
check('首页模块卡有商城入口', html.indexOf("openShop('home')") >= 0);
check('筛选区只留一行系列 tab（无类型/稀有度）', html.indexOf('data-shop-series=') >= 0 && html.indexOf('data-shop-type=') < 0 && html.indexOf('data-shop-rarity=') < 0 && html.indexOf('全部稀有度') < 0 && html.indexOf('全部系列') < 0);
check('SW 已升版（>= v329）', /english-app-v3(2[9]|[3-9]\d)/.test(sw));
check('SW 预缓存 points-shop.js', sw.indexOf("'./points-shop.js'") >= 0);

var start = html.indexOf('  // ========== 积分商城 P2');
var end = html.indexOf('  // 显示积分提示', start);
if (start < 0 || end < 0) throw new Error('未找到 P2 商城代码块边界');
var p2Src = html.slice(start, end);

console.log('\n=== 2. 禁用文案检查 ===');
check('P2 代码与页面不含“积分不足”', p2Src.indexOf('积分不足') < 0 && html.indexOf('积分不足') < 0);

function makeClassList(initialActive) {
  var active = !!initialActive;
  return {
    toggle: function (name, force) { if (name === 'active') active = !!force; },
    add: function () { active = true; },
    remove: function () { active = false; },
    contains: function () { return active; }
  };
}
function makeElement(htmlText) {
  return {
    innerHTML: htmlText || '',
    className: '',
    textContent: '',
    classList: makeClassList(false),
    style: {},
    appendChild: function () {},
    getAttribute: function () { return null; }
  };
}
function runP2(opt) {
  opt = opt || {};
  var state = Object.assign({
    uid: 'u1', total: 500, spent: 0, balance: 500,
    owned: [], equipped: {}, ledgerCount: 0
  }, opt.state || {});
  var toastLog = [];
  var viewLog = [];
  var checkoutResult = opt.checkoutResult || { ok: true, reason: 'ok' };
  var elements = {
    'shop-balance-slot': makeElement(''),
    'shop-list': makeElement('')
  };
  var bodyAppends = { count: 0 };
  var sandbox = {
    console: console,
    window: null,
    localStorage: { getItem: function () { return null; }, setItem: function () {} },
    USER_ID: 'u1',
    currentView: 'home',
    _pointsPrevView: null,
    setTimeout: function () { return 0; },
    clearTimeout: function () {},
    Points: {
      RULES: {
        word_view: 1, word_learned: 2, word_mastered: 5, quiz_correct: 3,
        quiz_perfect: 10, lesson_open: 1, lesson_record: 2, lesson_full_read: 5,
        match_round: 2, spell_correct: 2
      },
      getData: function () { return { total: state.total, streak: 7 }; }
    },
    PointsShop: {
      isReady: function () { return true; },
      init: function () { throw new Error('不应重复初始化'); },
      getState: function () { return JSON.parse(JSON.stringify(state)); },
      Catalog: {
        list: function (category) {
          var all = opt.catalog || [
            { id: 'avatar_pixel', name: '像素方块探险', glyph: '🟩', category: 'avatar', series: 'school', price: 200, rarity: 'common', needLevel: 1, slot: 'avatar' },
            { id: 'avatar_hero', name: '超级英雄训练营', glyph: '🦸', category: 'avatar', series: 'hero', price: 240, rarity: 'epic', needLevel: 2, slot: 'avatar' },
            { id: 'voucher_book', name: '买书券', glyph: '📚', category: 'voucher', price: 400, rarity: 'legendary', needLevel: 1, slot: 'avatar' }
          ];
          return category && category !== 'all' ? all.filter(function (i) { return i.category === category; }) : all;
        },
        get: function (id) {
          var all = this.list();
          for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
          return null;
        }
      },
      Wallet: { balance: function () { return state.balance; } },
      Inventory: {
        equip: function () { opt.equipCalled = (opt.equipCalled || 0) + 1; return true; }
      },
      Store: {
        checkout: function () { opt.checkoutCalled = (opt.checkoutCalled || 0) + 1; return checkoutResult; }
      }
    },
    CloudSync: { syncNow: function () { opt.syncCalled = (opt.syncCalled || 0) + 1; } },
    updatePointsDisplay: function () { opt.pointsDisplayRefreshed = (opt.pointsDisplayRefreshed || 0) + 1; },
    updateTopAvatar: function () { opt.topAvatarRefreshed = (opt.topAvatarRefreshed || 0) + 1; },
    renderAvatarHtml: function () { return '<div class="avatar-preview">mock-avatar</div>'; },
    toast: function (m) { toastLog.push(String(m)); },
    switchView: function (n) { viewLog.push(n); sandbox.currentView = n; },
    document: {
      addEventListener: function () {},
      getElementById: function (id) { return elements[id] || null; },
      querySelectorAll: function (sel) {
        var list = [];
        var count = sel.indexOf('shop-type') >= 0 ? 4 : 5;
        for (var i = 0; i < count; i++) {
          list.push({ classList: makeClassList(i === 0), getAttribute: function () { return null; } });
        }
        return list;
      },
      createElement: function () { return makeElement(''); },
      body: { appendChild: function () { bodyAppends.count++; } }
    }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  var ctx = vm.createContext(sandbox);
  vm.runInContext(p2Src + '\n  globalThis.__shop = { shopLevel: shopLevel, shopEarnPlan: shopEarnPlan, shopEarnGuideHtml: shopEarnGuideHtml, shopCardHtml: shopCardHtml, renderShop: renderShop, setShopSeries: setShopSeries, openShop: openShop, closeShop: closeShop, shopGoEarn: shopGoEarn, shopBuy: shopBuy, shopEquip: shopEquip, thresholds: SHOP_LEVEL_THRESHOLDS };', ctx, { filename: 'ShopP2.mock.js' });
  return { shop: ctx.__shop, elements: elements, toastLog: toastLog, viewLog: viewLog, bodyAppends: bodyAppends, sandbox: sandbox, opt: opt };
}

console.log('\n=== 3. 等级与赚取引导纯逻辑 ===');
var r = runP2();
check('shopLevel(0)=1', r.shop.shopLevel(0) === 1);
check('shopLevel(100)=2', r.shop.shopLevel(100) === 2);
check('shopLevel(6000)=7', r.shop.shopLevel(6000) === 7);
var plan = r.shop.shopEarnPlan();
check('引导按单次得分降序，首项 quiz_perfect', plan[0] && plan[0].action === 'quiz_perfect', JSON.stringify(plan));
check('引导只取前三条', plan.length === 3, JSON.stringify(plan));
var guide = r.shop.shopEarnGuideHtml(200, 50);
check('差额文案“再攒 150 分”', guide.indexOf('再攒 150 分') >= 0, guide);
check('引导压成一行（差额+赚取按钮）', guide.indexOf('shop-earn-head') >= 0 && guide.indexOf('shopGoEarn(\'quiz_perfect\')') >= 0 && guide.indexOf('连续学习') < 0, guide);
check('引导不含“积分不足”', guide.indexOf('积分不足') < 0);

console.log('\n=== 4. 商品卡四种状态 ===');
var baseItem = { id: 'avatar_pixel', name: '像素方块探险', glyph: '🟩', category: 'avatar', price: 200, rarity: 'common', needLevel: 1, slot: 'avatar' };
var s = { level: 1, balance: 500, owned: [], equipped: {} };
var cardOk = r.shop.shopCardHtml(baseItem, s);
check('可购买：显示兑换按钮', cardOk.indexOf("shopBuy('avatar_pixel')") >= 0);
check('可购买：无半透明 locked', cardOk.indexOf('shop-item locked') < 0);
check('普通稀有度有文字标签', cardOk.indexOf('shop-rarity-common') >= 0 && cardOk.indexOf('普通') >= 0);
var cardPoor = r.shop.shopCardHtml(baseItem, { level: 1, balance: 50, owned: [], equipped: {} });
check('余额不足：整卡半透明', cardPoor.indexOf('shop-item locked') >= 0);
check('余额不足：显示差额进度与去赚取', cardPoor.indexOf('再攒 150 分') >= 0 && cardPoor.indexOf("shopGoEarn('quiz_perfect')") >= 0);
var cardOwned = r.shop.shopCardHtml(baseItem, { level: 1, balance: 500, owned: ['avatar_pixel'], equipped: { avatar: 'avatar_pixel' } });
check('已装备：显示不可点“装备中”', cardOwned.indexOf('装备中') >= 0 && cardOwned.indexOf('disabled') >= 0);
var cardSwitch = r.shop.shopCardHtml(baseItem, { level: 1, balance: 500, owned: ['avatar_pixel'], equipped: {} });
check('已拥有未装备：显示“装备”', cardSwitch.indexOf("shopEquip('avatar_pixel')") >= 0);
var cardLevel = r.shop.shopCardHtml(baseItem, { level: 1, balance: 500, owned: [], equipped: {}, level: 1 });
cardLevel = r.shop.shopCardHtml({ id: 'avatar_hero', name: '超级英雄训练营', glyph: '🦸', category: 'avatar', price: 240, rarity: 'epic', needLevel: 2, slot: 'avatar' }, { level: 1, balance: 500, owned: [], equipped: {} });
check('等级不足：按钮禁用提示 Lv.2', cardLevel.indexOf('需要 Lv.2') >= 0 && cardLevel.indexOf('disabled') >= 0);
check('史诗稀有度有文字标签', cardLevel.indexOf('shop-rarity-epic') >= 0 && cardLevel.indexOf('史诗') >= 0);

console.log('\n=== 5. 视图渲染与交互 ===');
var r2 = runP2({ state: { total: 500, balance: 500 } });
r2.shop.renderShop();
check('余额条不再显示商城标题与分数', r2.elements['shop-balance-slot'].innerHTML.indexOf('shop-balance-top') < 0 && r2.elements['shop-balance-slot'].innerHTML.indexOf('🏆 积分商城') < 0 && r2.elements['shop-balance-slot'].innerHTML.indexOf('shop-balance-num') < 0);
check('余额条显示等级进度', r2.elements['shop-balance-slot'].innerHTML.indexOf('Lv.3') >= 0 && r2.elements['shop-balance-slot'].innerHTML.indexOf('距下一级还差 200 分') >= 0);
check('商品列表只渲染 avatar 类（2 张卡，奖励券已不显示）', (r2.elements['shop-list'].innerHTML.match(/class="shop-item/g) || []).length === 2 && r2.elements['shop-list'].innerHTML.indexOf('买书券') < 0);
r2.shop.setShopSeries('hero');
check('竞技系列筛选只剩 1 张卡', (r2.elements['shop-list'].innerHTML.match(/class="shop-item/g) || []).length === 1 && r2.elements['shop-list'].innerHTML.indexOf('超级英雄训练营') >= 0);
r2.shop.setShopSeries('all');
check('全部系列恢复 2 张卡', (r2.elements['shop-list'].innerHTML.match(/class="shop-item/g) || []).length === 2);
r2.shop.openShop('home');
check('打开商城切到 shop 视图', r2.viewLog[r2.viewLog.length - 1] === 'shop');
r2.shop.closeShop();
check('返回来源视图 home', r2.viewLog[r2.viewLog.length - 1] === 'home');
r2.shop.shopGoEarn('quiz_perfect');
check('去赚取直达测验页', r2.viewLog[r2.viewLog.length - 1] === 'quiz');

console.log('\n=== 6. 兑换/装备/反馈 ===');
var r3 = runP2({ state: { total: 500, balance: 500 } });
r3.shop.shopBuy('avatar_pixel');
check('兑换调用 Store.checkout', r3.opt.checkoutCalled === 1);
check('兑换后刷新积分徽章显示', r3.opt.pointsDisplayRefreshed === 1);
check('兑换后刷新顶栏头像（自动装备时换装）', r3.opt.topAvatarRefreshed === 1);
check('兑换后触发静默云同步', r3.opt.syncCalled === 1);
check('兑换后全屏庆祝', r3.bodyAppends.count >= 1);
check('兑换成功 toast 含解锁成功', r3.toastLog.some(function (t) { return t.indexOf('解锁成功') >= 0; }));
var r4 = runP2({ state: { total: 500, balance: 500 }, checkoutResult: { ok: false, reason: 'insufficient' } });
r4.shop.shopBuy('avatar_pixel');
check('余额不足不触发云同步', !r4.opt.syncCalled);
check('余额不足 toast 用“再攒 N 分”', r4.toastLog.some(function (t) { return t.indexOf('再攒') >= 0 && t.indexOf('积分不足') < 0; }));
var r5 = runP2({ state: { total: 500, balance: 500, owned: ['avatar_pixel'] } });
r5.shop.shopEquip('avatar_pixel');
check('装备调用 Inventory.equip', r5.opt.equipCalled === 1);
check('装备 toast 含已装备', r5.toastLog.some(function (t) { return t.indexOf('已装备') >= 0; }));

console.log('\n=== 汇总 ===');
console.log('PASS=' + passed + '  FAIL=' + failed);
if (failed > 0) process.exitCode = 1;
