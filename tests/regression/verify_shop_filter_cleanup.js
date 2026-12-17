/**
 * TC-077：商城筛选区整洁化（BUG-SHOP-013）
 * 依据真实 frontend/index.html：
 *  1) 筛选区只有一行 #shop-series-tabs（6 个系列 tab），类型/稀有度两行及其状态/函数彻底移除
 *  2) 卡片不再重复标注「XX系」（shop-series-tag 仅保留在灯箱大图详情里）
 *  3) 余额不足引导压成一行 shop-earn-head，去掉冗余的「连续学习 N 天」文案
 *  4) renderShop 只按系列过滤，列表只渲染 avatar 类（奖励券/主题不再混入）
 *  5) vm 真实执行 setShopSeries 过滤与卡片渲染；双份一致、纯 LF、版本 v364
 * 无 CDP / 无网络 / 无本地存储依赖。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..', '..');
function read(rel) { var __s = fs.readFileSync(path.join(ROOT, rel), 'utf8'); return /index\.html$/.test(rel) ? __s + fs.readFileSync(path.join(ROOT, rel.replace(/index\.html$/, 'styles.css')), 'utf8') + fs.readFileSync(path.join(ROOT, rel.replace(/index\.html$/, 'app.js')), 'utf8') : __s; }
const HTML = read('frontend/index.html');
const DOCS = read('docs/index.html');
const SW = read('frontend/sw.js');
const VJ = read('frontend/version.json');
let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) { pass++; console.log('  PASS ' + name); }
  else { fail++; console.log('  FAIL ' + name + (detail !== undefined ? '  -> ' + detail : '')); }
}

console.log('=== 1. 筛选区只有一行系列 tab ===');
check('系列 tab 容器存在', HTML.indexOf('id="shop-series-tabs"') >= 0);
check('6 个系列 tab（全部+5 系）', (HTML.match(/data-shop-series=/g) || []).length === 6,
  String((HTML.match(/data-shop-series=/g) || []).length));
check('类型 tab 行已移除', HTML.indexOf('shop-type-tabs') < 0 && HTML.indexOf('data-shop-type=') < 0);
check('稀有度 tab 行已移除', HTML.indexOf('shop-rarity-tabs') < 0 && HTML.indexOf('data-shop-rarity=') < 0);
check('「全部稀有度/全部系列」文案清除', HTML.indexOf('全部稀有度') < 0 && HTML.indexOf('全部系列') < 0);
check('_shopType/_shopRarity 状态移除', HTML.indexOf('_shopType') < 0 && HTML.indexOf('_shopRarity') < 0);
check('setShopType/setShopRarity 函数移除', HTML.indexOf('function setShopType') < 0 && HTML.indexOf('function setShopRarity') < 0);
check('setShopSeries 保留', HTML.indexOf('function setShopSeries') >= 0);
check('.shop-tabs 旧样式移除', HTML.indexOf('.shop-tabs') < 0);
check('系列 tab 首项名为「全部」', /data-shop-series="all"[^>]*>全部</.test(HTML));

console.log('\n=== 2. 卡片去重复系列角标 + 引导区压缩 ===');
const cardStart = HTML.indexOf('function shopCardHtml');
const cardEnd = HTML.indexOf('function renderShop', cardStart);
const cardSrc = HTML.slice(cardStart, cardEnd);
check('卡片渲染无 shop-series-tag', cardSrc.indexOf('shop-series-tag') < 0);
check('卡片仍有稀有度与价格', cardSrc.indexOf('shop-rarity-${item.rarity}') >= 0 && cardSrc.indexOf('item.price} 分') >= 0);
check('等级不足在 sub 行提示需要 Lv.X', cardSrc.indexOf('需要 Lv.${item.needLevel}') >= 0);
const earnStart = HTML.indexOf('function shopEarnGuideHtml');
const earnEnd = HTML.indexOf('function openAvatarPreview', earnStart);
const earnSrc = HTML.slice(earnStart, earnEnd);
check('引导压成 shop-earn-head 一行', earnSrc.indexOf('shop-earn-head') >= 0);
check('引导去掉「连续学习 N 天」冗余文案', earnSrc.indexOf('连续学习') < 0);
check('引导仍有差额与进度条', earnSrc.indexOf('再攒 ${need} 分') >= 0 && earnSrc.indexOf('shop-earn-bar') >= 0);
check('灯箱详情仍保留系列角标（合理位置）', HTML.indexOf('shop-series-tag') >= 0 && HTML.indexOf('.shop-series-tag') >= 0);

console.log('\n=== 3. renderShop 只按系列过滤、只渲染头像 ===');
const renderStart = HTML.indexOf('function renderShop');
const renderEnd = HTML.indexOf('function openShop', renderStart);
const renderSrc = HTML.slice(renderStart, renderEnd);
check('列表取 catalog avatar 类', renderSrc.indexOf("Catalog.list('avatar')") >= 0);
check('只按 _shopSeries 过滤', renderSrc.indexOf("if (_shopSeries !== 'all')") >= 0);
check('无 _shopType/_shopRarity 过滤', renderSrc.indexOf('_shopType') < 0 && renderSrc.indexOf('_shopRarity') < 0);
check('series tab 激活态切换保留', renderSrc.indexOf("querySelectorAll('#shop-series-tabs [data-shop-series]')") >= 0);

console.log('\n=== 4. vm 真实执行 setShopSeries 过滤与卡片渲染 ===');
const sandbox = {
  console: console,
  window: {},
  document: {
    getElementById: function () { return null; },
    querySelectorAll: function () { return []; },
    addEventListener: function () {},
    createElement: function () { return { style: {}, classList: { add: function () {} }, appendChild: function () {} }; },
    body: { appendChild: function () {} }
  },
  Points: { RULES: { quiz_perfect: 12, word_master: 10, spell_correct: 5 }, getData: function () { return { streak: 7, total: 500 }; } },
  PointsShop: {
    isReady: function () { return true; },
    getState: function () { return { total: 500, balance: 500, owned: [], equipped: {}, ledgerCount: 0 }; },
    Catalog: {
      list: function (category) {
        var all = [
          { id: 'avatar_pixel', name: '校园·铅笔', category: 'avatar', series: 'school', price: 200, rarity: 'common', needLevel: 2, slot: 'avatar', art: 'avatars/avatar_pixel.webp', glyph: '✏️', stage: 1 },
          { id: 'avatar_hero_4', name: '竞技·传说', category: 'avatar', series: 'hero', price: 400, rarity: 'legendary', needLevel: 7, slot: 'avatar', art: 'avatars/avatar_hero_4.webp', glyph: '🔥', stage: 4 }
        ];
        return category && category !== 'all' ? all.filter(function (i) { return i.category === category; }) : all;
      },
      get: function (id) { return this.list().filter(function (i) { return i.id === id; })[0] || null; }
    },
    Wallet: { balance: function () { return 500; } },
    Inventory: { equipped: function () { return null; } }
  }
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
const ctx = vm.createContext(sandbox);
const P2_START = HTML.indexOf('  // ========== 积分商城 P2');
const P2_END = HTML.indexOf('  // 显示积分提示', P2_START);
const p2src = HTML.slice(P2_START, P2_END);
const elements = {
  'shop-balance-slot': { innerHTML: '' },
  'shop-list': { innerHTML: '' }
};
sandbox.document.getElementById = function (id) { return elements[id] || null; };
const stub = 'function renderAvatarHtml(){ return ""; }\n';
vm.runInContext(stub + p2src + '\n globalThis.__f = { setShopSeries: setShopSeries, shopCardHtml: shopCardHtml };', ctx, { filename: 'filter.mock.js' });
ctx.__f.setShopSeries('hero');
check('vm 切到竞技系列只剩 1 张卡', (elements['shop-list'].innerHTML.match(/class="shop-item/g) || []).length === 1);
check('vm 竞技系列渲染竞技·传说', elements['shop-list'].innerHTML.indexOf('竞技·传说') >= 0);
check('vm 卡片无系列角标', elements['shop-list'].innerHTML.indexOf('shop-series-tag') < 0);
ctx.__f.setShopSeries('all');
check('vm 全部系列恢复 2 张卡', (elements['shop-list'].innerHTML.match(/class="shop-item/g) || []).length === 2);
const poorCard = ctx.__f.shopCardHtml(
  { id: 'avatar_pixel', name: '校园·铅笔', category: 'avatar', series: 'school', price: 200, rarity: 'common', needLevel: 2, art: 'avatars/avatar_pixel.webp', glyph: '✏️' },
  { level: 2, balance: 50, owned: [], equipped: {} }
);
check('vm 余额不足卡片含紧凑引导', poorCard.indexOf('shop-earn-head') >= 0 && poorCard.indexOf('连续学习') < 0);

console.log('\n=== 5. 双份/版本一致性 ===');
check('双份 index.html 逐字节一致', HTML === DOCS);
check('index.html 纯 LF', HTML.indexOf('\r') < 0);
check('sw.js 版本 v364', /english-app-v364/.test(SW));
check('version.json 版本 v364', /v364/.test(VJ));

console.log('\n==== TC-077 ' + (fail === 0 ? 'ALL PASS' : 'FAILED') + ' : ' + pass + ' pass / ' + fail + ' fail ====');
process.exit(fail === 0 ? 0 : 1);
