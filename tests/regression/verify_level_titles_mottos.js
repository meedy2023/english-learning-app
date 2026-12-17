/**
 * TC-075：幽默学习等级体系（菜鸟→学神降临）与座右铭（BUG-SHOP-011）
 * 依据真实 frontend/index.html：
 *  1) SHOP_LEVEL_TITLES 为定稿 7 名，SHOP_LEVEL_MOTTOS 为定稿 7 句座右铭，顺序一一对应
 *  2) 阈值 0/100/300/700/1500/3000/6000 与 shopLevel 算法不变（消费不影响等级）
 *  3) vm 真实执行 shopLevelInfo()：各阈值点返回正确等级名+座右铭
 *  4) vm 真实执行 renderAvatarHtml()：默认态/已装备态头像卡都渲染当前等级座右铭
 *  5) renderShop 等级行走新名字；双份 index.html 逐字节一致、纯 LF、版本 v364
 * 无 CDP / 无网络 / 无本地存储依赖。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
function __idx(p) { return fs.readFileSync(p, 'utf8') + fs.readFileSync(String(p).replace(/index\.html$/, 'styles.css'), 'utf8') + fs.readFileSync(String(p).replace(/index\.html$/, 'app.js'), 'utf8') + '</script>'; }

const ROOT = path.join(__dirname, '..', '..');
const HTML = __idx(path.join(ROOT, 'frontend', 'index.html'));
const DOCS = __idx(path.join(ROOT, 'docs', 'index.html'));
const SW = fs.readFileSync(path.join(ROOT, 'frontend', 'sw.js'), 'utf8');
const VJ = fs.readFileSync(path.join(ROOT, 'frontend', 'version.json'), 'utf8');
let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) { pass++; console.log('  PASS ' + name); }
  else { fail++; console.log('  FAIL ' + name + (detail ? '  -> ' + detail : '')); }
}
function between(src, startMark, endMark) {
  const s = src.indexOf(startMark);
  if (s < 0) throw new Error('start mark not found: ' + startMark);
  const e = src.indexOf(endMark, s + startMark.length);
  if (e < 0) throw new Error('end mark not found: ' + endMark);
  return src.slice(s, e);
}

const TITLES = ['菜鸟', '有点东西', '小菜一碟', '显眼包', '泰裤辣', '深藏不露', '学神降临'];
const MOTTOS = [
  '菜就多练，练练就会',
  '低调，我有点东西',
  '洒洒水啦，小意思',
  '不是我想显眼，是实力不允许',
  '不是我吹，是真的泰裤辣',
  '高手在民间，说的就是我',
  '让一让，学神来了'
];
const THRESHOLDS = [0, 100, 300, 700, 1500, 3000, 6000];

console.log('\n=== 场景 1：定稿等级名与座右铭表 ===');
const constSrc = between(HTML, 'const SHOP_LEVEL_THRESHOLDS', 'const SHOP_RARITY');
TITLES.forEach(function (t, i) {
  check('等级名 Lv.' + (i + 1) + ' = ' + t, constSrc.indexOf("'" + t + "'") >= 0);
});
MOTTOS.forEach(function (m, i) {
  check('座右铭 Lv.' + (i + 1) + ' = ' + m, constSrc.indexOf("'" + m + "'") >= 0);
});
check('阈值数组不变', constSrc.indexOf('[0, 100, 300, 700, 1500, 3000, 6000]') >= 0);
check('旧等级名已清除', ['初心学徒','勤学新星','单词达人','记忆猎手','学习先锋','英语勇士','传奇学霸'].every(function (o) { return HTML.indexOf(o) < 0; }));
check('座右铭 CSS 存在', HTML.indexOf('.avatar-motto') >= 0);

console.log('\n=== 场景 2：vm 真实执行 shopLevel / shopLevelInfo ===');
const shopLevelSrc = between(HTML, 'function shopLevel(total)', 'function shopEarnPlan()');
const infoAvatarSrc = between(HTML, 'function shopLevelInfo()', 'function updateTopAvatar()');
let currentTotal = 0;
const sandbox = {
  console: console,
  SHOP_RARITY: { common: { label: '普通', color: '#8c8c8c' } },
  SHOP_SERIES: undefined,
  getEquippedAvatar: function () { return null; }
};
sandbox.window = sandbox;
sandbox.PointsShop = {
  getState: function () { return { total: currentTotal }; },
  isReady: function () { return true; },
  Inventory: { equipped: function () { return null; } },
  Catalog: { get: function () { return null; } }
};
vm.createContext(sandbox);
vm.runInContext(constSrc + '\n' + shopLevelSrc + '\n' + infoAvatarSrc + '\nglobalThis.__api = { shopLevel: shopLevel, shopLevelInfo: shopLevelInfo, renderAvatarHtml: renderAvatarHtml };', sandbox);
const api = sandbox.__api;
[0, 100, 300, 700, 1500, 3000, 6000, 99, 6999].forEach(function (total) {
  currentTotal = total;
  const info = api.shopLevelInfo();
  const expectLv = api.shopLevel(total);
  const idx = expectLv - 1;
  check('total=' + total + ' → Lv.' + expectLv + ' ' + TITLES[idx], info.lv === expectLv && info.title === TITLES[idx]);
  check('total=' + total + ' 座右铭正确', info.motto === MOTTOS[idx]);
});
currentTotal = 0;
check('shopLevel(0)=1 且 shopLevel(6000)=7', api.shopLevel(0) === 1 && (currentTotal = 6000, api.shopLevel(6000)) === 7);

console.log('\n=== 场景 3：头像卡渲染座右铭 ===');
currentTotal = 0;
const h0 = api.renderAvatarHtml();
check('默认态含菜鸟座右铭', h0.indexOf('“' + MOTTOS[0] + '”') >= 0, h0);
check('默认态仍有默认形象', h0.indexOf('我的形象 · 默认') >= 0);
currentTotal = 6000;
const h7 = api.renderAvatarHtml();
check('满级态含学神座右铭', h7.indexOf('“' + MOTTOS[6] + '”') >= 0, h7);
check('满级态不再含菜鸟座右铭', h7.indexOf('“' + MOTTOS[0] + '”') < 0);

console.log('\n=== 场景 4：余额卡等级行与双份一致、版本 v364 ===');
const s = HTML.indexOf('function renderShop()');
const e = HTML.indexOf('function setShopType(', s);
const body = HTML.slice(s, e);
check('等级行仍用 SHOP_LEVEL_TITLES', body.indexOf('SHOP_LEVEL_TITLES[lv - 1]') >= 0);
check('余额卡顺序仍为头像→等级→进度条', body.indexOf('${renderAvatarHtml()}') < body.indexOf('class="shop-level-line"') && body.indexOf('class="shop-level-line"') < body.indexOf('class="shop-level-bar"'));
check('frontend 与 docs index.html 逐字节一致', HTML === DOCS);
check('内嵌版本 v364', /<meta name="app-version" content="v364">/.test(HTML));
check('SW 缓存版本 v364', /english-app-v364/.test(SW));
check('version.json 版本 v364', /"version"\s*:\s*"v364"/.test(VJ));
check('双份均为纯 LF', HTML.indexOf('\r') < 0 && DOCS.indexOf('\r') < 0);

console.log('\n==== 结果：' + pass + ' PASS / ' + fail + ' FAIL ====');
process.exit(fail ? 1 : 0);
