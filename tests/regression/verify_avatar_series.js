/*
 * TC-066：五系20款头像体系 + Q版头像框 + 旧id无感迁移（BUG-AVATAR-002）
 * 加载真实 frontend/points-shop.js（vm 最小 storage 桩），并静态校验 frontend/index.html：
 *   1. 目录共 16 款，五系（cute/school/tech/hero/girl）各 4 款，每系 stage 1-4 齐全
 *   2. 保留全部 12 个旧 id 与价格（已装备用户不掉回默认）；needLevel 自 BUG-SHOP-012 起按等级分档
 *   3. 新增 4 个传说 id（price 400 → legendary），稀有度派生正确
 *   4. index.html 含 SHOP_SERIES/SHOP_STAGE_BADGE/avatarArtHtml、Q版框 CSS、系列筛选页签
 *   5. avatarArtHtml 真实执行：插画 img + 稀有度描边 + 阶段角标 + 系列标签
 *   6. 顶栏 updateTopAvatar 未被破坏（仍在 getEquippedAvatar 后）
 *   7. 双份 index.html / points-shop.js 逐字节一致、纯 LF、内嵌/SW/version.json 均 v362
 * 纯 Node 逻辑，无 CDP / 服务依赖。
 */
'use strict';
const fs = require('fs');
const vm = require('vm');
const path = require('path');
function __idx(p) { return fs.readFileSync(p, 'utf8') + fs.readFileSync(String(p).replace(/index\.html$/, 'styles.css'), 'utf8') + fs.readFileSync(String(p).replace(/index\.html$/, 'app.js'), 'utf8') + '</script>'; }

const ROOT = path.join(__dirname, '..', '..');
const HTML = __idx(path.join(ROOT, 'frontend', 'index.html'));
const HTML_DOC = __idx(path.join(ROOT, 'docs', 'index.html'));
const SHOP_SRC = fs.readFileSync(path.join(ROOT, 'frontend', 'points-shop.js'), 'utf8');
const SHOP_DOC = fs.readFileSync(path.join(ROOT, 'docs', 'points-shop.js'), 'utf8');
const SW = fs.readFileSync(path.join(ROOT, 'frontend', 'sw.js'), 'utf8');
const VJ = fs.readFileSync(path.join(ROOT, 'frontend', 'version.json'), 'utf8');

let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) { pass++; console.log('  [PASS]', name); }
  else { fail++; console.log('  [FAIL]', name + (detail ? '  -> ' + detail : '')); }
}

// ---------- 加载真实 points-shop.js ----------
function createStorage() {
  const m = {};
  return {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; },
    setItem: function (k, v) { m[k] = String(v); },
    removeItem: function (k) { delete m[k]; }
  };
}
const shopSandbox = {
  module: { exports: {} },
  exports: {},
  window: null,
  console: console,
  Date: Date,
  JSON: JSON,
  Math: Math
};
shopSandbox.window = shopSandbox;
vm.createContext(shopSandbox);
vm.runInContext(SHOP_SRC, shopSandbox, { filename: 'points-shop.js' });
let PointsShop = shopSandbox.module.exports;
if (!PointsShop || !PointsShop.Catalog) PointsShop = shopSandbox.exports;
check('points-shop.js 可加载且暴露 Catalog', !!(PointsShop && PointsShop.Catalog));

console.log('\n=== 场景 1：目录 20 款、五系各 4 款、stage 齐全 ===');
const all = PointsShop.Catalog.list('all');
check('目录共 20 款', all.length === 20, String(all.length));
check('avatar 分类共 20 款', PointsShop.Catalog.list('avatar').length === 20);
const SERIES_KEY = ['cute', 'school', 'tech', 'hero', 'girl'];
SERIES_KEY.forEach(function (sk) {
  const items = all.filter(function (i) { return i.series === sk; });
  check('系列 ' + sk + ' 共 4 款', items.length === 4, String(items.length));
  const stages = items.map(function (i) { return i.stage; }).sort();
  check('系列 ' + sk + ' stage 1-4 齐全', JSON.stringify(stages) === '[1,2,3,4]', JSON.stringify(stages));
});

console.log('\n=== 场景 2：12 个旧 id 保留（价格不变，needLevel 按 BUG-SHOP-012 分档）===');
// id -> [price, needLevel]（价格保持历史基线；needLevel 已按等级挂钩重设）
const LEGACY = {
  avatar_pixel: [200, 2], avatar_space: [220, 3], avatar_dino: [180, 1],
  avatar_hero: [240, 4], avatar_ocean: [200, 2], avatar_racer: [220, 3],
  avatar_unicorn: [220, 3], avatar_ice: [200, 2], avatar_garden: [180, 1],
  avatar_bakery: [180, 1], avatar_star: [240, 4], avatar_forest: [200, 2]
};
Object.keys(LEGACY).forEach(function (id) {
  const it = PointsShop.Catalog.get(id);
  check('旧 id ' + id + ' 仍存在', !!it);
  if (it) {
    check('旧 id ' + id + ' 价格不变/等级按分档', it.price === LEGACY[id][0] && it.needLevel === LEGACY[id][1],
      it.price + '/' + it.needLevel + ' 期望 ' + LEGACY[id].join('/'));
    check('旧 id ' + id + ' 归入五系之一', SERIES_KEY.indexOf(it.series) >= 0);
  }
});

console.log('\n=== 场景 3：4 个新增传说 id（price 400 → legendary）===');
const NEW_LEGEND = ['avatar_cute_4', 'avatar_school_4', 'avatar_tech_4', 'avatar_hero_4'];
NEW_LEGEND.forEach(function (id) {
  const it = PointsShop.Catalog.get(id);
  check('新 id ' + id + ' 存在且 price 400', !!it && it.price === 400);
  check('新 id ' + id + ' 稀有度派生 legendary', !!it && it.rarity === 'legendary', it && it.rarity);
});

console.log('\n=== 场景 4：稀有度派生梯度（common/rare/epic/legendary）===');
const rarities = {};
all.forEach(function (i) { rarities[i.rarity] = (rarities[i.rarity] || 0) + 1; });
check('四档稀有度均出现', ['common', 'rare', 'epic', 'legendary'].every(function (r) { return rarities[r] > 0; }), JSON.stringify(rarities));

console.log('\n=== 场景 5：Q版头像框 + 系列筛选静态校验 ===');
check('SHOP_SERIES 五系配色表存在', HTML.indexOf('const SHOP_SERIES') >= 0 && (HTML.match(/cute:|school:|tech:|hero:|girl:/g) || []).length >= 5);
check('SHOP_STAGE_BADGE 阶段角标存在', HTML.indexOf('SHOP_STAGE_BADGE') >= 0 && HTML.indexOf('👑') >= 0);
check('avatarArtHtml 函数存在', HTML.indexOf('function avatarArtHtml') >= 0);
check('Q版框 CSS .avatar-art 存在', HTML.indexOf('.avatar-art') >= 0 && HTML.indexOf('.art-stage') >= 0);
check('系列筛选页签 data-shop-series 存在', HTML.indexOf('id="shop-series-tabs"') >= 0 && (HTML.match(/data-shop-series=/g) || []).length === 6);
check('setShopSeries 函数存在', HTML.indexOf('function setShopSeries') >= 0);
check('renderShop 含系列筛选分支', HTML.indexOf("i.series === _shopSeries") >= 0);
check('商城卡含系列标签 shop-series-tag', HTML.indexOf('shop-series-tag') >= 0);
check('插画头像 CSS .art-img 存在', HTML.indexOf('.art-img') >= 0);
check('插画路径函数 avatarArtSrc 存在', HTML.indexOf('function avatarArtSrc') >= 0);

console.log('\n=== 场景 6：avatarArtHtml 真实执行（Q版框结构）===');
(function () {
  const a = HTML.indexOf('  function avatarArtSrc(item) {');
  const b = HTML.indexOf('  function shopLevel(total) {', a);
  const fnSrc = HTML.slice(a, b);
  const RARITY = {
    common: { label: '普通', color: '#8c8c8c' }, rare: { label: '稀有', color: '#4f9fff' },
    epic: { label: '史诗', color: '#6c63ff' }, legendary: { label: '传说', color: '#4a45b8' }
  };
  const SERIES = {
    cute: { label: '萌物', color: '#ffb02e', soft: '#fff7e6' },
    school: { label: '校园', color: '#4f9fff', soft: '#eaf4ff' },
    tech: { label: '科技', color: '#6c63ff', soft: '#efedff' },
    hero: { label: '竞技', color: '#ff6b6b', soft: '#ffeded' }
  };
  const sb = { SHOP_RARITY: RARITY, SHOP_SERIES: SERIES, SHOP_STAGE_BADGE: { 1: '🌱', 2: '⭐', 3: '🎓', 4: '👑' } };
  vm.createContext(sb);
  vm.runInContext(fnSrc + '\nthis.__art = avatarArtHtml;', sb);
  const out = sb.__art({ series: 'cute', rarity: 'legendary', stage: 4, glyph: '👑' }, 54);
  check('Q版框含圆形框 class avatar-art', out.indexOf('class="avatar-art"') >= 0);
  check('Q版框放大主形象 glyph 👑', out.indexOf('👑') >= 0 && out.indexOf('art-face') >= 0);
  check('Q版框使用插画 img', out.indexOf('class="art-img"') >= 0);
  check('插画 img 带兜底资源路径', /src="avatars\/[^"]+\.webp"/.test(out));
  check('Q版框稀有度描边 legendary #4a45b8', out.indexOf('border:3px solid #4a45b8') >= 0);
  check('Q版框阶段角标 art-stage 👑', out.indexOf('art-stage') >= 0);
  check('Q版框系列渐变底', out.indexOf('linear-gradient(135deg,#fff,') >= 0);
  // 缺字段兜底不抛错
  let safe = true;
  try { sb.__art({ rarity: 'common', glyph: '🥚' }, 40); } catch (e) { safe = false; }
  check('Q版框缺 series/stage 字段不抛错（兼容旧桩）', safe);
})();

console.log('\n=== 场景 6.5：20 款插画资源路径随商品目录下发 ===');
all.forEach(function (i) {
  check(i.id + ' 含插画 art 字段', i.art === 'avatars/' + i.id + '.webp', i.art);
});

console.log('\n=== 场景 7：顶栏头像链路与双份一致 ===');
const ue = HTML.indexOf('function getEquippedAvatar()');
const us = HTML.indexOf('function updateTopAvatar()');
const usp = HTML.indexOf('function getSpendablePoints()');
check('updateTopAvatar 在 getEquippedAvatar 之后保留', ue >= 0 && us > ue && us < usp);
check('frontend/docs index.html 逐字节一致', HTML === HTML_DOC);
check('frontend/docs points-shop.js 逐字节一致', SHOP_SRC === SHOP_DOC);
check('index.html 纯 LF', HTML.indexOf('\r') < 0);
check('points-shop.js 纯 LF', SHOP_SRC.indexOf('\r') < 0);
check('内嵌 app-version v362', /<meta name="app-version" content="v362">/.test(HTML));
check('SW 缓存版本 v362', /english-app-v362/.test(SW));
check('version.json 版本 v362', /"version"\s*:\s*"v362"/.test(VJ));

console.log('\n==== 结果：' + pass + ' PASS / ' + fail + ' FAIL ====\n');
process.exit(fail === 0 ? 0 : 1);
