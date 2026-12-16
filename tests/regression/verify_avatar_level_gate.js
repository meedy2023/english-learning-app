/**
 * TC-076：头像与等级挂钩（BUG-SHOP-012）
 * 依据真实 frontend/points-shop.js 与 index.html：
 *  1) 20 款头像按价格/稀有度分到 Lv.1~7，最低 180 分 5 款为 Lv.1 菜鸟专属
 *  2) needLevel 单调递增映射：180→1、200→2、220→3、240→4、400 传说→5/6/7
 *  3) 等级不足时 checkout 返回 low_level，达标后放行（用真实 CATALOG + mock calcLevel）
 *  4) 等级覆盖 1~7 无空档，双份 points-shop.js 逐字节一致、纯 LF、版本 v362
 * 无 CDP / 无网络 / 无本地存储依赖。
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
function read(rel) { var __s = fs.readFileSync(path.join(ROOT, rel), 'utf8'); return /index\.html$/.test(rel) ? __s + fs.readFileSync(path.join(ROOT, rel.replace(/index\.html$/, 'app.js')), 'utf8') : __s; }
const SHOP_F = read('frontend/points-shop.js');
const SHOP_D = read('docs/points-shop.js');
const INDEX_F = read('frontend/index.html');
const INDEX_D = read('docs/index.html');
const SW = read('frontend/sw.js');
const VJ = read('frontend/version.json');
const PointsShop = require(path.join(ROOT, 'frontend', 'points-shop.js'));

let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) { pass++; console.log('  PASS ' + name); }
  else { fail++; console.log('  FAIL ' + name + (detail !== undefined ? '  -> ' + detail : '')); }
}

console.log('=== 1. 20 款头像等级分档映射 ===');
// id -> [price, needLevel]（BUG-SHOP-012 定稿分档）
const GATE = {
  avatar_dino: [180, 1], avatar_garden: [180, 1], avatar_bakery: [180, 1], avatar_cute_4: [400, 5],
  avatar_pixel: [200, 2], avatar_ice: [200, 2], avatar_star: [240, 4], avatar_school_4: [400, 5],
  avatar_ocean: [200, 2], avatar_space: [220, 3], avatar_racer: [220, 3], avatar_tech_4: [400, 6],
  avatar_unicorn: [220, 3], avatar_hero: [240, 4], avatar_forest: [200, 2], avatar_hero_4: [400, 7],
  avatar_girl_1: [180, 1], avatar_girl_2: [180, 1], avatar_girl_3: [240, 4], avatar_girl_4: [400, 6]
};
check('分档映射表覆盖 20 款', Object.keys(GATE).length === 20, String(Object.keys(GATE).length));
Object.keys(GATE).forEach(function (id) {
  const it = PointsShop.Catalog.get(id);
  check(id + ' 存在', !!it);
  if (!it) return;
  check(id + ' 价格/等级分档正确',
    it.price === GATE[id][0] && it.needLevel === GATE[id][1],
    it.price + '/' + it.needLevel + ' 期望 ' + GATE[id].join('/'));
});

console.log('\n=== 2. 菜鸟专属：最低 180 分 5 款都是 Lv.1 ===');
const rookies = ['avatar_dino', 'avatar_garden', 'avatar_bakery', 'avatar_girl_1', 'avatar_girl_2'];
rookies.forEach(function (id) {
  const it = PointsShop.Catalog.get(id);
  check(id + ' 为 180 分 Lv.1 菜鸟专属', !!it && it.price === 180 && it.needLevel === 1,
    it && (it.price + '/' + it.needLevel));
});
const avatars = PointsShop.Catalog.list('avatar');
check('头像总数 20 款', avatars.length === 20, String(avatars.length));
const minPrice = Math.min.apply(null, avatars.map(function (i) { return i.price; }));
check('最低价为 180', minPrice === 180, String(minPrice));
const minPriceItems = avatars.filter(function (i) { return i.price === 180; });
check('180 分恰好 5 款', minPriceItems.length === 5, String(minPriceItems.length));
check('全部 180 分头像 needLevel=1', minPriceItems.every(function (i) { return i.needLevel === 1; }));

console.log('\n=== 3. 等级随价格/稀有度单调，覆盖 1~7 无空档 ===');
const PRICE_LEVEL = { 180: 1, 200: 2, 220: 3, 240: 4 };
avatars.forEach(function (it) {
  if (PRICE_LEVEL[it.price]) {
    check(it.id + ' 价格' + it.price + '→Lv.' + PRICE_LEVEL[it.price],
      it.needLevel === PRICE_LEVEL[it.price], String(it.needLevel));
  }
});
const legends = avatars.filter(function (it) { return it.price >= 400; });
check('400 分传说共 5 款', legends.length === 5, String(legends.length));
check('传说款 needLevel 落在 5~7', legends.every(function (it) { return it.needLevel >= 5 && it.needLevel <= 7; }));
const lv5 = legends.filter(function (it) { return it.needLevel === 5; }).length;
const lv6 = legends.filter(function (it) { return it.needLevel === 6; }).length;
const lv7 = legends.filter(function (it) { return it.needLevel === 7; }).length;
check('传说分档 5/6/7 = 2/2/1', lv5 === 2 && lv6 === 2 && lv7 === 1, [lv5, lv6, lv7].join('/'));
const allLv = Array.from(new Set(avatars.map(function (it) { return it.needLevel; }))).sort(function (a, b) { return a - b; });
check('等级覆盖 1~7 无空档', JSON.stringify(allLv) === '[1,2,3,4,5,6,7]', JSON.stringify(allLv));

console.log('\n=== 4. checkout 真实等级门槛（low_level 分支）===');
function memStore() {
  const m = {};
  return {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; },
    setItem: function (k, v) { m[k] = String(v); },
    removeItem: function (k) { delete m[k]; }
  };
}
function initShop(level) {
  PointsShop.init({
    storage: memStore(),
    getUid: function () { return 'tc076'; },
    getTotal: function () { return 99999; },
    calcLevel: function () { return level; }
  });
}
initShop(1);
check('Lv.1 买菜鸟头像 avatar_dino 放行', PointsShop.Store.checkout('avatar_dino').reason === 'ok');
check('Lv.1 买 Lv.7 头像 avatar_hero_4 被拒 low_level', PointsShop.Store.checkout('avatar_hero_4').reason === 'low_level');
check('Lv.1 买 Lv.5 头像 avatar_cute_4 被拒 low_level', PointsShop.Store.checkout('avatar_cute_4').reason === 'low_level');
initShop(7);
check('Lv.7 买 avatar_hero_4 放行', PointsShop.Store.checkout('avatar_hero_4').reason === 'ok');
initShop(4);
check('Lv.4 买 avatar_girl_3(Lv.4) 放行', PointsShop.Store.checkout('avatar_girl_3').reason === 'ok');
check('Lv.4 买 avatar_girl_4(Lv.6) 被拒', PointsShop.Store.checkout('avatar_girl_4').reason === 'low_level');

console.log('\n=== 5. 页面/双份/版本一致性 ===');
check('商城卡片展示「需要 Lv.」提示', INDEX_F.indexOf('需要 Lv.') >= 0);
check('checkout 使用 calcLevel 判定等级门槛', /cfg\.calcLevel\s*\?\s*cfg\.calcLevel\(getTotal\(\)\)/.test(SHOP_F));
check('双份 points-shop.js 逐字节一致', SHOP_F === SHOP_D);
check('frontend points-shop.js 纯 LF', SHOP_F.indexOf('\r') < 0);
check('docs points-shop.js 纯 LF', SHOP_D.indexOf('\r') < 0);
check('双份 index.html 逐字节一致', INDEX_F === INDEX_D);
check('index.html 纯 LF', INDEX_F.indexOf('\r') < 0);
check('sw.js 版本 v362', /english-app-v362/.test(SW));
check('version.json 版本 v362', /v362/.test(VJ));

console.log('\n==== TC-076 ' + (fail === 0 ? 'ALL PASS' : 'FAILED') + ' : ' + pass + ' pass / ' + fail + ' fail ====');
process.exit(fail === 0 ? 0 : 1);
