/**
 * TC-071 新增第5系「女孩系」完整性验证（Node 运行）
 *
 * 运行： node tests/regression/verify_avatar_girl_series.js
 *
 * 校验：
 *   - 目录新增 4 款女孩头像（girl 系，stage 1-4），共 20 款、五系齐全
 *   - 女孩 id 价格/等级基线、art 字段、audience=girl
 *   - index.html 含女孩 SHOP_SERIES 配色、筛选页签、SW 预缓存 4 张
 *   - 双份一致、纯 LF、版本 v360
 */
'use strict';

var fs = require('fs');
var path = require('path');
var vm = require('vm');
function __idx(p) { return fs.readFileSync(p, 'utf8') + fs.readFileSync(String(p).replace(/index\.html$/, 'app.js'), 'utf8') + '</script>'; }

var ROOT = path.join(__dirname, '..', '..');
var FRONT = path.join(ROOT, 'frontend');
var DOCS = path.join(ROOT, 'docs');
var html = __idx(path.join(FRONT, 'index.html'));
var htmlDoc = __idx(path.join(DOCS, 'index.html'));
var shopSrc = fs.readFileSync(path.join(FRONT, 'points-shop.js'), 'utf8');
var shopDoc = fs.readFileSync(path.join(DOCS, 'points-shop.js'), 'utf8');
var sw = fs.readFileSync(path.join(FRONT, 'sw.js'), 'utf8');
var vj = fs.readFileSync(path.join(FRONT, 'version.json'), 'utf8');

var passed = 0, failed = 0;
function check(name, cond, detail) {
  if (cond) { passed++; console.log('  [PASS] ' + name); }
  else { failed++; console.log('  [FAIL] ' + name + (detail ? '  -> ' + detail : '')); }
}

console.log('=== 1. 商品目录：五系 20 款 ===');
var sb = { module: { exports: {} }, exports: {}, console: console };
vm.createContext(sb);
vm.runInContext(shopSrc, sb, { filename: 'points-shop.js' });
var PointsShop = sb.module.exports;
if (!PointsShop || !PointsShop.Catalog) PointsShop = sb.exports;
var all = PointsShop.Catalog.list('all');
check('目录共 20 款', all.length === 20, String(all.length));
check('avatar 分类共 20 款', PointsShop.Catalog.list('avatar').length === 20);
var seriesSet = {};
all.forEach(function (i) { seriesSet[i.series] = (seriesSet[i.series] || 0) + 1; });
check('五系各 4 款', ['cute', 'school', 'tech', 'hero', 'girl'].every(function (s) { return seriesSet[s] === 4; }), JSON.stringify(seriesSet));

console.log('\n=== 2. 女孩 4 款基线 ===');
var GIRL = {
  avatar_girl_1: [180, 1, 'common'],
  avatar_girl_2: [180, 1, 'common'],
  avatar_girl_3: [240, 4, 'epic'],
  avatar_girl_4: [400, 6, 'legendary']
};
Object.keys(GIRL).forEach(function (id) {
  var it = PointsShop.Catalog.get(id);
  var exp = GIRL[id];
  check(id + ' 存在且属 girl 系', !!it && it.series === 'girl');
  check(id + ' 价格/等级/稀有度基线', !!it && it.price === exp[0] && it.needLevel === exp[1] && it.rarity === exp[2], it && [it.price, it.needLevel, it.rarity].join('/'));
  check(id + ' art 字段指向资源', !!it && it.art === 'avatars/' + id + '.webp');
  check(id + ' audience=girl', !!it && it.meta && it.meta.audience === 'girl');
});
var girlItems = all.filter(function (i) { return i.series === 'girl'; }).sort(function (a, b) { return a.stage - b.stage; });
check('女孩 stage 1-4 齐全', JSON.stringify(girlItems.map(function (i) { return i.stage; })) === '[1,2,3,4]');

console.log('\n=== 3. 页面挂载与 SW 预缓存 ===');
check('SHOP_SERIES 含 girl 配色', /girl:\s*\{\s*label:\s*'女孩'/.test(html));
check('女孩筛选页签存在', html.indexOf('data-shop-series="girl"') >= 0 && html.indexOf('🎀 女孩') >= 0);
check('SW 预缓存 4 张女孩头像', ['avatar_girl_1', 'avatar_girl_2', 'avatar_girl_3', 'avatar_girl_4'].every(function (id) {
  return sw.indexOf("'./avatars/" + id + ".webp'") >= 0;
}));

console.log('\n=== 4. 双份一致、纯 LF、版本 ===');
check('index.html 双份逐字节一致', html === htmlDoc);
check('points-shop.js 双份逐字节一致', shopSrc === shopDoc);
check('index.html 纯 LF', !/\r\n/.test(html));
check('points-shop.js 纯 LF', !/\r\n/.test(shopSrc));
check('内嵌版本 v360', /<meta name="app-version" content="v360">/.test(html));
check('SW 缓存版本 v360', /english-app-v360/.test(sw));
check('version.json 版本 v360', /"version"\s*:\s*"v360"/.test(vj));

console.log('\n结果：' + passed + ' PASS, ' + failed + ' FAIL');
if (failed > 0) process.exit(1);
