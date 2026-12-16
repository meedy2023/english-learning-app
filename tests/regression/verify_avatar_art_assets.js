/*
 * TC-067：五系 20 款插画头像资源接入（BUG-AVATAR-003）
 * 校验：
 *   1. frontend/avatars 与 docs/avatars 均含 16 张 WebP，逐字节一致且非空
 *   2. points-shop.js 真实加载后，20 款商品 art 字段全部指向 avatars/<id>.webp
 *   3. avatarArtHtml / renderAvatarHtml 真实执行，渲染 <img class="art-img"> 且保留 glyph 兜底
 *   4. sw.js ASSETS 预缓存全部 16 张头像；index.html 顶栏/商城插画化路径存在
 *   5. 双份 index.html / points-shop.js / sw.js / version.json 一致、纯 LF、版本 v360
 * 纯 Node 逻辑，无 CDP / 服务依赖。
 */
'use strict';
const fs = require('fs');
const vm = require('vm');
const path = require('path');
function __idx(p) { return fs.readFileSync(p, 'utf8') + fs.readFileSync(String(p).replace(/index\.html$/, 'app.js'), 'utf8') + '</script>'; }

const ROOT = path.join(__dirname, '..', '..');
const FRONT = path.join(ROOT, 'frontend');
const DOCS = path.join(ROOT, 'docs');
const REG = path.join(ROOT, 'tests', 'regression');
const HTML = __idx(path.join(FRONT, 'index.html'));
const HTML_DOC = __idx(path.join(DOCS, 'index.html'));
const SHOP_SRC = fs.readFileSync(path.join(FRONT, 'points-shop.js'), 'utf8');
const SHOP_DOC = fs.readFileSync(path.join(DOCS, 'points-shop.js'), 'utf8');
const SW = fs.readFileSync(path.join(FRONT, 'sw.js'), 'utf8');
const VJ = fs.readFileSync(path.join(FRONT, 'version.json'), 'utf8');

let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) { pass++; console.log('  [PASS]', name); }
  else { fail++; console.log('  [FAIL]', name + (detail ? '  -> ' + detail : '')); }
}

const IDS = [
  'avatar_girl_1', 'avatar_girl_2', 'avatar_girl_3', 'avatar_girl_4',
  'avatar_dino', 'avatar_garden', 'avatar_bakery', 'avatar_cute_4',
  'avatar_pixel', 'avatar_ice', 'avatar_star', 'avatar_school_4',
  'avatar_ocean', 'avatar_space', 'avatar_racer', 'avatar_tech_4',
  'avatar_unicorn', 'avatar_hero', 'avatar_forest', 'avatar_hero_4'
];

console.log('\n=== 场景 1：20 张 WebP 资源双份一致 ===');
IDS.forEach(function (id) {
  const fp = path.join(FRONT, 'avatars', id + '.webp');
  const dp = path.join(DOCS, 'avatars', id + '.webp');
  const fOk = fs.existsSync(fp) && fs.statSync(fp).size > 10000;
  const dOk = fs.existsSync(dp) && fs.statSync(dp).size > 10000;
  check(id + ' frontend 资源存在且非空', fOk);
  check(id + ' docs 资源存在且非空', dOk);
  if (fOk && dOk) {
    check(id + ' 双份字节一致', fs.readFileSync(fp).equals(fs.readFileSync(dp)));
  }
});

console.log('\n=== 场景 2：真实 points-shop.js 的 art 字段 ===');
function createStorage() {
  const m = {};
  return {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; },
    setItem: function (k, v) { m[k] = String(v); },
    removeItem: function (k) { delete m[k]; }
  };
}
const sb = {
  module: { exports: {} }, exports: {}, window: null,
  console: console, Date: Date, JSON: JSON, Math: Math
};
sb.window = sb;
vm.createContext(sb);
vm.runInContext(SHOP_SRC, sb, { filename: 'points-shop.js' });
let PointsShop = sb.module.exports;
if (!PointsShop || !PointsShop.Catalog) PointsShop = sb.exports;
const all = PointsShop.Catalog.list('all');
check('目录共 20 款', all.length === 20, String(all.length));
IDS.forEach(function (id) {
  const item = PointsShop.Catalog.get(id);
  check(id + ' art 字段正确', !!item && item.art === 'avatars/' + id + '.webp', item && item.art);
});

console.log('\n=== 场景 3：avatarArtHtml / renderAvatarHtml 真实执行 ===');
(function () {
  const a = HTML.indexOf('  function avatarArtSrc(item) {');
  const b = HTML.indexOf('  function shopLevel(total) {', a);
  const fn = HTML.slice(a, b);
  const s = {
    SHOP_RARITY: {
      common: { label: '普通', color: '#8c8c8c' }, rare: { label: '稀有', color: '#4f9fff' },
      epic: { label: '史诗', color: '#6c63ff' }, legendary: { label: '传说', color: '#4a45b8' }
    },
    SHOP_SERIES: {
      cute: { label: '萌物', color: '#ffb02e', soft: '#fff7e6' },
      school: { label: '校园', color: '#4f9fff', soft: '#eaf4ff' },
      tech: { label: '科技', color: '#6c63ff', soft: '#efedff' },
      hero: { label: '竞技', color: '#ff6b6b', soft: '#ffeded' }
    },
    SHOP_STAGE_BADGE: { 1: '🌱', 2: '⭐', 3: '🎓', 4: '👑' }
  };
  vm.createContext(s);
  vm.runInContext(fn + '\nthis.__art = avatarArtHtml;', s);
  const item = PointsShop.Catalog.get('avatar_hero');
  const out = s.__art(item, 48);
  check('商城头像卡渲染插画 img', out.indexOf('class="art-img"') >= 0);
  check('商城头像卡引用正确资源', out.indexOf('src="avatars/avatar_hero.webp"') >= 0);
  check('商城头像卡保留 glyph 兜底', out.indexOf('🛡️') >= 0);
  check('商城头像卡保留稀有度描边', out.indexOf('border:3px solid #6c63ff') >= 0);
  check('商城头像卡保留阶段角标', out.indexOf('class="art-stage"') >= 0);
})();
(function () {
  const st = HTML.indexOf('  function getEquippedAvatar() {');
  const en = HTML.indexOf('  function getSpendablePoints()', st);
  const fn = HTML.slice(st, en);
  const item = PointsShop.Catalog.get('avatar_school_4');
  const s = {
    SHOP_RARITY: {
      common: { label: '普通', color: '#8c8c8c' }, rare: { label: '稀有', color: '#4f9fff' },
      epic: { label: '史诗', color: '#6c63ff' }, legendary: { label: '传说', color: '#4a45b8' }
    },
    PointsShop: { isReady: function () { return true; }, Inventory: { equipped: function () { return item.id; } }, Catalog: { get: function () { return item; } } }
  };
  s.window = s;
  vm.createContext(s);
  vm.runInContext(fn, s);
  const out = vm.runInContext('renderAvatarHtml()', s);
  check('商城余额卡头像预览渲染插画 img', out.indexOf('class="art-img"') >= 0);
  check('商城余额卡头像预览引用正确资源', out.indexOf('src="avatars/avatar_school_4.webp"') >= 0);
})();

console.log('\n=== 场景 4：SW 预缓存与顶栏插画化 ===');
IDS.forEach(function (id) {
  check('SW 预缓存 ' + id, SW.indexOf("'./avatars/" + id + ".webp'") >= 0);
});
check('顶栏头像读取 art 字段', HTML.indexOf("const art = item.art ||") >= 0);
check('顶栏头像使用 backgroundImage', /btn\.style\.backgroundImage = 'url\("' \+ art \+ '"\)'/.test(HTML));

console.log('\n=== 场景 5：双份一致、纯 LF、版本 v360 ===');
check('frontend/docs index.html 逐字节一致', HTML === HTML_DOC);
check('frontend/docs points-shop.js 逐字节一致', SHOP_SRC === SHOP_DOC);
check('index.html 纯 LF', HTML.indexOf('\r') < 0);
check('points-shop.js 纯 LF', SHOP_SRC.indexOf('\r') < 0);
check('内嵌 app-version v360', /<meta name="app-version" content="v360">/.test(HTML));
check('SW 缓存版本 v360', /english-app-v360/.test(SW));
check('version.json 版本 v360', /"version"\s*:\s*"v360"/.test(VJ));

console.log('\n==== 结果：' + pass + ' PASS / ' + fail + ' FAIL ====\n');
process.exit(fail === 0 ? 0 : 1);
