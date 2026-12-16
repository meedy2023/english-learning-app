/**
 * TC-058：P3 头像换装生效且刷新后保持
 * 抽取 frontend/index.html 真实 getEquippedAvatar / renderAvatarHtml 函数片段，
 * 在最小 PointsShop 桩里执行：
 *  1) 未装备 → 默认头像（👤 + 引导文案）
 *  2) 装备 avatar → 渲染 glyph + 稀有度渐变边框 + 装扮名称
 *  3) 装备数据来自 Inventory.equipped('avatar')（即 inv_<UID>），刷新后仍保持
 *  4) 非 avatar 类 / 无效 id → 回退默认，不报错
 *  5) 商城余额卡与积分详情页两处均挂载 renderAvatarHtml()
 *  6) 双份一致、纯 LF、版本 v362
 * 无 CDP / 无网络 / 无本地绝对路径依赖。
 */
'use strict';
const fs = require('fs');
const vm = require('vm');
const path = require('path');
function __idx(p) { return fs.readFileSync(p, 'utf8') + fs.readFileSync(String(p).replace(/index\.html$/, 'styles.css'), 'utf8') + fs.readFileSync(String(p).replace(/index\.html$/, 'app.js'), 'utf8') + '</script>'; }

const HTML = __idx(path.join(__dirname, '..', '..', 'frontend', 'index.html'));
let pass = 0, fail = 0;
function check(name, cond) {
  if (cond) { pass++; console.log('  [PASS] ' + name); }
  else { fail++; console.log('  [FAIL] ' + name); }
}
function extractBetween(src, startMark, endMark) {
  const s = src.indexOf(startMark);
  if (s < 0) throw new Error('start mark not found: ' + startMark);
  const e = src.indexOf(endMark, s + startMark.length);
  if (e < 0) throw new Error('end mark not found: ' + endMark);
  return src.slice(s, e);
}

// 抽取真实函数（getEquippedAvatar 起，到 getSpendablePoints 前）
const FN_SRC = extractBetween(HTML,
  'function getEquippedAvatar()',
  'function getSpendablePoints()');

function makeSandbox(inv, catalog) {
  const pointsShop = {
    isReady: function () { return true; },
    Inventory: { equipped: function (slot) { return inv[slot] || null; } },
    Catalog: { get: function (id) { return catalog[id] || null; } }
  };
  const sb = {
    PointsShop: pointsShop,
    SHOP_RARITY: {
      common: { label: '普通', color: '#8c8c8c' },
      rare: { label: '稀有', color: '#4f9fff' },
      epic: { label: '史诗', color: '#6c63ff' },
      legendary: { label: '传说', color: '#4a45b8' }
    }
  };
  sb.window = sb;
  vm.createContext(sb);
  vm.runInContext(FN_SRC, sb);
  return sb;
}

const CATALOG = {
  avatar_hero: { id: 'avatar_hero', name: '超级英雄训练营', category: 'avatar', rarity: 'epic', glyph: '🦸' },
  avatar_unicorn: { id: 'avatar_unicorn', name: '彩虹独角兽魔法', category: 'avatar', rarity: 'legendary', glyph: '🦄' },
  voucher_x: { id: 'voucher_x', name: '奖励券', category: 'voucher', rarity: 'legendary', glyph: '🎫' }
};

console.log('\n=== 场景 1：未装备 → 默认头像 ===');
{
  const sb = makeSandbox({}, CATALOG);
  const html = vm.runInContext('renderAvatarHtml()', sb);
  check('未装备显示默认 emoji', html.indexOf('avatar-frame is-default') >= 0 && html.indexOf('👤') >= 0);
  check('未装备有引导文案', html.indexOf('去商城兑换头像装扮') >= 0);
  check('默认态无装扮名称', html.indexOf('我的形象 · 默认') >= 0);
}

console.log('\n=== 场景 2：装备 avatar → 渲染装扮 ===');
{
  const sb = makeSandbox({ avatar: 'avatar_hero' }, CATALOG);
  const html = vm.runInContext('renderAvatarHtml()', sb);
  check('显示装扮名称', html.indexOf('我的形象 · 超级英雄训练营') >= 0);
  check('显示 glyph 🦸', html.indexOf('🦸') >= 0);
  check('商城预览使用插画 img', html.indexOf('class="art-img"') >= 0);
  check('商城预览引用正确资源', html.indexOf('avatars/avatar_hero.webp') >= 0);
  check('史诗稀有度取色 #6c63ff', html.indexOf('#6c63ff') >= 0);
  check('稀有度渐变边框', html.indexOf('linear-gradient(135deg,#fff,') >= 0);
  check('显示稀有度标签「史诗」', html.indexOf('史诗 · 已装备') >= 0);
  check('已装备不再显示默认态', html.indexOf('is-default') < 0);
}

console.log('\n=== 场景 3：刷新保持（数据来自 inventory） ===');
{
  // 模拟「刷新」：新建沙箱，仅从持久化 inventory 恢复 equipped
  const sbFresh = makeSandbox({ avatar: 'avatar_unicorn' }, CATALOG);
  const html = vm.runInContext('renderAvatarHtml()', sbFresh);
  check('刷新后仍渲染已装备的装扮', html.indexOf('彩虹独角兽魔法') >= 0 && html.indexOf('🦄') >= 0);
  check('传说稀有度取色 #4a45b8', html.indexOf('#4a45b8') >= 0);
  check('equipped 取自 Inventory.equipped(avatar)', FN_SRC.indexOf("Inventory.equipped('avatar')") >= 0);
}

console.log('\n=== 场景 4：异常输入回退默认 ===');
{
  const sb1 = makeSandbox({ avatar: 'voucher_x' }, CATALOG);
  const h1 = vm.runInContext('renderAvatarHtml()', sb1);
  check('非 avatar 类装扮回退默认', h1.indexOf('is-default') >= 0);
  const sb2 = makeSandbox({ avatar: 'not_exist' }, CATALOG);
  const h2 = vm.runInContext('renderAvatarHtml()', sb2);
  check('无效 id 回退默认且不抛错', h2.indexOf('is-default') >= 0);
}

console.log('\n=== 场景 5：商城卡保留预览、积分页移除、顶栏头像渲染 ===');
{
  check('商城余额卡挂载 renderAvatarHtml', /\$\{renderAvatarHtml\(\)\}/.test(HTML));
  check('renderAvatarHtml 仅剩商城 1 处调用', (HTML.match(/\$\{renderAvatarHtml\(\)\}/g) || []).length === 1);
  const pdStart = HTML.indexOf('  function showPointsDetail() {');
  const pdEnd = HTML.indexOf('\n  function ', pdStart + 10);
  check('积分详情页不再挂载 renderAvatarHtml', HTML.slice(pdStart, pdEnd).indexOf('renderAvatarHtml()') < 0);
  check('存在 updateTopAvatar 渲染顶栏头像', HTML.indexOf('function updateTopAvatar()') >= 0);
  check('存在头像框 CSS', /\.avatar-frame\s*\{/.test(HTML));
}

console.log('\n=== 场景 6：双份一致与版本 ===');
{
  const DOCS = __idx(path.join(__dirname, '..', '..', 'docs', 'index.html'));
  check('frontend 与 docs index.html 逐字节一致', HTML === DOCS);
  check('内嵌版本 v362', /<meta name="app-version" content="v362">/.test(HTML));
  check('SW 缓存版本 v362', /english-app-v362/.test(fs.readFileSync(path.join(__dirname,'..','..','frontend','sw.js'),'utf8')));
}

console.log('\n==== 结果：' + pass + ' PASS / ' + fail + ' FAIL ====');
process.exit(fail ? 1 : 0);
