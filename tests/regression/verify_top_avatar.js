/**
 * TC-060：顶栏个人头像显示装备形象，积分页不再展示装备预览
 * 抽取 frontend/index.html 真实 getEquippedAvatar / renderAvatarHtml / updateTopAvatar 函数，
 * 在最小 DOM + PointsShop 桩里执行：
 *  1) 未装备 → 顶栏头像为 👤、title「账号与云同步」、背景恢复默认
 *  2) 装备 avatar → 顶栏头像 glyph、title 含装扮名+稀有度、渐变背景+稀有度描边
 *  3) 无效 id / 非 avatar 类 → 回退默认，不抛错
 *  4) 兑换/装备/切页/启动均调用 updateTopAvatar（静态校验真实源码）
 *  5) 积分详情页无 renderAvatarHtml 预览，商城余额卡保留 1 处
 *  6) 双份一致、纯 LF、版本 v361
 * 无 CDP / 无网络 / 无本地绝对路径依赖。
 */
'use strict';
const fs = require('fs');
const vm = require('vm');
const path = require('path');
function __idx(p) { return fs.readFileSync(p, 'utf8') + fs.readFileSync(String(p).replace(/index\.html$/, 'app.js'), 'utf8') + '</script>'; }

const ROOT = path.join(__dirname, '..', '..');
const HTML = __idx(path.join(ROOT, 'frontend', 'index.html'));
let pass = 0, fail = 0;
function check(name, cond) {
  if (cond) { pass++; console.log('  PASS ' + name); }
  else { fail++; console.log('  FAIL ' + name); }
}

// 抽取三个连续函数（getEquippedAvatar → getSpendablePoints 之前）
const s = HTML.indexOf('  function getEquippedAvatar() {');
const e = HTML.indexOf('  function getSpendablePoints()', s);
const FN_SRC = HTML.slice(s, e);

const RARITY = {
  common: { label: '普通', color: '#8c8c8c' },
  rare: { label: '稀有', color: '#4f9fff' },
  epic: { label: '史诗', color: '#6c63ff' },
  legendary: { label: '传说', color: '#4a45b8' }
};

function makeSandbox(equippedId, catalog) {
  const btn = { textContent: '', title: '', style: { background: '', boxShadow: '' } };
  const pointsShop = {
    isReady: function () { return true; },
    Inventory: { equipped: function (slot) { return slot === 'avatar' ? (equippedId || null) : null; } },
    Catalog: { get: function (id) { return catalog[id] || null; } }
  };
  const sb = {
    window: { PointsShop: pointsShop },
    PointsShop: pointsShop,
    SHOP_RARITY: RARITY,
    document: { getElementById: function (id) { return id === 'login-btn' ? btn : null; } }
  };
  vm.createContext(sb);
  vm.runInContext(FN_SRC, sb);
  return { sb: sb, btn: btn };
}

console.log('\n=== 场景 1：未装备 → 顶栏头像默认 👤 ===');
{
  const c = makeSandbox(null, {});
  vm.runInContext('updateTopAvatar()', c.sb);
  check('顶栏头像默认显示 👤', c.btn.textContent === '👤');
  check('默认 title 为账号与云同步', c.btn.title === '账号与云同步');
  check('默认背景恢复半透明白', /rgba\(255,255,255,0\.2\)/.test(c.btn.style.background));
  check('默认无稀有度描边', c.btn.style.boxShadow === '');
  check('默认清除插画背景图', c.btn.style.backgroundImage === 'none');
}

console.log('\n=== 场景 2：装备 avatar → 顶栏头像显示装备形象 ===');
{
  const catalog = { avatar_hero: { id: 'avatar_hero', name: '超级英雄训练营', category: 'avatar', rarity: 'epic', glyph: '🦸' } };
  const c = makeSandbox('avatar_hero', catalog);
  vm.runInContext('updateTopAvatar()', c.sb);
  check('顶栏头像显示装备 glyph 🦸', c.btn.textContent === '🦸');
  check('title 含装扮名', c.btn.title.indexOf('超级英雄训练营') >= 0);
  check('title 含稀有度标签', c.btn.title.indexOf('史诗') >= 0);
  check('title 保留登录入口提示', c.btn.title.indexOf('账号与云同步') >= 0);
  check('背景为稀有度渐变', /linear-gradient\(135deg,#fff,#6c63ff33\)/.test(c.btn.style.background));
  check('描边为稀有度色 #6c63ff', c.btn.style.boxShadow.indexOf('#6c63ff') >= 0);
  check('顶栏头像使用插画背景图', /avatars\/avatar_hero\.webp/.test(c.btn.style.backgroundImage));
}

console.log('\n=== 场景 3：无效 id / 非 avatar 类 → 回退默认 ===');
{
  const c1 = makeSandbox('not_exist', {});
  vm.runInContext('updateTopAvatar()', c1.sb);
  check('无效 id 回退 👤', c1.btn.textContent === '👤');
  const c2 = makeSandbox('theme_x', { theme_x: { id: 'theme_x', name: '主题', category: 'theme', rarity: 'rare', glyph: '🎨' } });
  vm.runInContext('updateTopAvatar()', c2.sb);
  check('非 avatar 类回退 👤', c2.btn.textContent === '👤');
}

console.log('\n=== 场景 4：换装/兑换/切页/启动均刷新头像（静态校验真实源码）===');
function funcBody(name) {
  const st = HTML.indexOf('function ' + name + '(');
  const en = HTML.indexOf('\n  }', st);
  return HTML.slice(st, en >= 0 ? en : HTML.length);
}
const shopEquipBody = funcBody('shopEquip');
const shopBuyBody = funcBody('shopBuy');
check('shopEquip 装备后调用 updateTopAvatar', /updateTopAvatar\(\)/.test(shopEquipBody));
check('shopBuy 兑换后调用 updateTopAvatar', /updateTopAvatar\(\)/.test(shopBuyBody));
check('启动时调用 updateTopAvatar', /初始化积分显示与顶栏头像[\s\S]{0,80}updateTopAvatar\(\);/.test(HTML));
check('切页时调用 updateTopAvatar', /切页时同步顶栏头像/.test(HTML) && /updateTopAvatar\(\); \/\/ 切页时同步顶栏头像/.test(HTML));
check('顶栏头像元素仍是 login-btn 且保留点击登录', /id="login-btn"[^>]*onclick="openLogin\(\)"/.test(HTML));

console.log('\n=== 场景 5：积分页无预览，商城卡保留 ===');
const pdStart = HTML.indexOf('  function showPointsDetail() {');
const pdEnd = HTML.indexOf('\n  function ', pdStart + 10);
const pdBody = HTML.slice(pdStart, pdEnd > pdStart ? pdEnd : HTML.length);
check('积分详情页无 renderAvatarHtml 预览', pdBody.indexOf('renderAvatarHtml()') < 0);
check('积分详情页无 avatar-preview', pdBody.indexOf('avatar-preview') < 0);
check('商城余额卡保留 renderAvatarHtml（1 处）', (HTML.match(/\$\{renderAvatarHtml\(\)\}/g) || []).length === 1);

console.log('\n=== 场景 6：双份一致与版本 ===');
const DOCS = __idx(path.join(ROOT, 'docs', 'index.html'));
check('frontend 与 docs index.html 逐字节一致', HTML === DOCS);
check('内嵌版本 v361', /<meta name="app-version" content="v361">/.test(HTML));
check('SW 缓存版本 v361', /english-app-v361/.test(fs.readFileSync(path.join(ROOT, 'frontend', 'sw.js'), 'utf8')));
check('双份均为纯 LF', HTML.indexOf('\r') < 0 && DOCS.indexOf('\r') < 0);

console.log('\n==== 结果：' + pass + ' PASS / ' + fail + ' FAIL ====');
process.exit(fail ? 1 : 0);
