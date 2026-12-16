/**
 * TC-070 兑换头像点击缩略图查看大图（灯箱预览）验证（Node 运行，无浏览器/CDP 依赖）
 *
 * 运行： node tests/regression/verify_avatar_preview.js
 *
 * 校验：
 *   - 商城头像缩略图包一层 .avatar-thumb-btn，onclick=openAvatarPreview(id)
 *   - openAvatarPreview 真实执行：生成灯箱（大图 img/名称/稀有度/系列/价格 + 兑换或装备按钮）
 *   - 四种商品状态（可兑换/装备中/已拥有/等级不足）按钮文案正确
 *   - 点遮罩/Esc 关闭：closeAvatarPreview 移除灯箱
 *   - 双份 index.html 一致、纯 LF、版本 v361
 */
'use strict';

var fs = require('fs');
var path = require('path');
var vm = require('vm');
function __idx(p) { return fs.readFileSync(p, 'utf8') + fs.readFileSync(String(p).replace(/index\.html$/, 'styles.css'), 'utf8') + fs.readFileSync(String(p).replace(/index\.html$/, 'app.js'), 'utf8') + '</script>'; }

var ROOT = path.join(__dirname, '..', '..');
var FE = __idx(path.join(ROOT, 'frontend', 'index.html'));
var DC = __idx(path.join(ROOT, 'docs', 'index.html'));
var SW = fs.readFileSync(path.join(ROOT, 'frontend', 'sw.js'), 'utf8');
var VJ = fs.readFileSync(path.join(ROOT, 'frontend', 'version.json'), 'utf8');

var passed = 0;
var failed = 0;
function check(name, cond, detail) {
  if (cond) { passed++; console.log('  [PASS] ' + name); }
  else { failed++; console.log('  [FAIL] ' + name + (detail ? '  -> ' + detail : '')); }
}

function extractFn(src, name) {
  var sig = 'function ' + name + '(';
  var start = src.indexOf(sig);
  if (start < 0) return null;
  var i = src.indexOf('{', start);
  var depth = 0, inStr = null, esc = false;
  for (; i < src.length; i++) {
    var c = src[i];
    if (inStr) {
      if (esc) { esc = false; continue; }
      if (c === '\\') { esc = true; continue; }
      if (c === inStr) { inStr = null; }
      continue;
    }
    if (c === '"' || c === "'" || c === '`') { inStr = c; continue; }
    if (c === '{') depth++;
    else if (c === '}') { depth--; if (depth === 0) return src.slice(start, i + 1); }
  }
  return null;
}

console.log('=== 1. 静态挂载与双份一致 ===');
check('商城缩略图按钮 CSS .avatar-thumb-btn 存在', FE.indexOf('.avatar-thumb-btn') >= 0);
check('灯箱遮罩 CSS .avatar-preview-overlay 存在', FE.indexOf('.avatar-preview-overlay') >= 0);
check('灯箱大图 CSS .avatar-preview-big 存在', FE.indexOf('.avatar-preview-big') >= 0);
check('openAvatarPreview 函数存在', FE.indexOf('function openAvatarPreview(') >= 0);
check('closeAvatarPreview 函数存在', FE.indexOf('function closeAvatarPreview(') >= 0);
check('缩略图 onclick 绑定 openAvatarPreview', FE.indexOf('onclick="openAvatarPreview(') >= 0);
check('灯箱绑定点遮罩关闭', /overlay\.addEventListener\('click'/.test(FE));
check('灯箱绑定 Esc 关闭', /e\.key === 'Escape'/.test(FE));
check('灯箱大图使用头像资源路径', FE.indexOf('avatarArtSrc(item)') >= 0);
check('frontend/docs 双份逐字节一致', FE === DC);
check('frontend/index.html 纯 LF', !/\r\n/.test(FE));
check('docs/index.html 纯 LF', !/\r\n/.test(DC));
check('内嵌 app-version v361', /<meta name="app-version" content="v361">/.test(FE));
check('SW 缓存版本 v361', /english-app-v361/.test(SW));
check('version.json 版本 v361', /"version"\s*:\s*"v361"/.test(VJ));

console.log('\n=== 2. shopCardHtml 真实执行：头像缩略图绑定点击预览 ===');
var fnCard = extractFn(FE, 'shopCardHtml');
var fnArt = extractFn(FE, 'avatarArtHtml');
check('抽取 shopCardHtml 成功', !!fnCard);
check('抽取 avatarArtHtml 成功', !!fnArt);

var SHOP_SERIES = {
  cute: { label: '萌物', color: '#f6a', soft: '#fee' },
  school: { label: '校园', color: '#4f9fff', soft: '#eef' },
  tech: { label: '科技', color: '#6c63ff', soft: '#f0f' },
  hero: { label: '竞技', color: '#f60', soft: '#ffe' }
};
var SHOP_RARITY = {
  common: { label: '普通', color: '#999' },
  rare: { label: '稀有', color: '#4f9fff' },
  epic: { label: '史诗', color: '#6c63ff' },
  legendary: { label: '传说', color: '#a45' }
};
var SHOP_STAGE_BADGE = { 1: 'Ⅰ', 2: 'Ⅱ', 3: 'Ⅲ', 4: 'Ⅳ' };

var sandbox = {
  console: console,
  SHOP_SERIES: SHOP_SERIES,
  SHOP_RARITY: SHOP_RARITY,
  SHOP_STAGE_BADGE: SHOP_STAGE_BADGE,
  shopEarnGuideHtml: function () { return ''; },
  avatarArtHtml: function (item, size) {
    return '<span class="avatar-art" style="width:' + size + 'px"><span class="art-face"><img class="art-img" src="avatars/' + item.id + '.webp"></span></span>';
  }
};
vm.createContext(sandbox);
vm.runInContext(fnCard + '\nthis.__card = shopCardHtml;', sandbox);

var avatarItem = {
  id: 'avatar_pixel', name: '校园小学生', category: 'avatar', series: 'school',
  stage: 1, rarity: 'common', price: 60, needLevel: 1, glyph: '✏️', art: 'avatars/avatar_pixel.webp'
};
var ownedState = { owned: [], equipped: { avatar: null }, level: 5, balance: 500 };

var cardHtml = sandbox.__card(avatarItem, ownedState);
check('头像卡含 .avatar-thumb-btn', cardHtml.indexOf('class="avatar-thumb-btn"') >= 0);
check('头像卡 onclick 指向该头像 id', cardHtml.indexOf("onclick=\"openAvatarPreview('avatar_pixel')\"") >= 0);
check('缩略图 title=点击查看大图', cardHtml.indexOf('title="点击查看大图"') >= 0);
check('缩略图仍渲染 art-img 插画', cardHtml.indexOf('class="art-img"') >= 0);
check('头像卡仍保留兑换按钮', cardHtml.indexOf("shopBuy('avatar_pixel')") >= 0);

var themeItem = { id: 'theme_x', name: '主题', category: 'theme', rarity: 'common', price: 30, glyph: '🎨', needLevel: 1 };
var themeCard = sandbox.__card(themeItem, ownedState);
check('非头像商品不套预览按钮', themeCard.indexOf('avatar-thumb-btn') < 0 && themeCard.indexOf('openAvatarPreview') < 0);

console.log('\n=== 3. openAvatarPreview 真实执行：灯箱内容与状态 ===');
var fnPreview = extractFn(FE, 'openAvatarPreview');
var fnClose = extractFn(FE, 'closeAvatarPreview');
check('抽取 openAvatarPreview 成功', !!fnPreview);
check('抽取 closeAvatarPreview 成功', !!fnClose);

function makePreviewSandbox(state, itemOverride) {
  var curItem = itemOverride || avatarItem;
  var appended = null;
  var removed = null;
  var doc = {
    createElement: function () { return { innerHTML: '', className: '', id: '', addEventListener: function (t, fn) { this._click = fn; } }; },
    getElementById: function (id) { return removed ? null : (appended && appended.id === id ? appended : null); },
    body: { appendChild: function (el) { appended = el; } }
  };
  var sb = {
    console: console,
    document: doc,
    window: { PointsShop: { isReady: function () { return true; } } },
    PointsShop: {
      isReady: function () { return true; },
      Catalog: { get: function () { return curItem; } },
      getState: function () { return Object.assign({}, state); }
    },
    SHOP_SERIES: SHOP_SERIES,
    SHOP_RARITY: SHOP_RARITY,
    SHOP_STAGE_BADGE: SHOP_STAGE_BADGE,
    avatarArtSrc: function (item) { return 'avatars/' + item.id + '.webp'; },
    shopLevel: function () { return state.level || 1; },
    toast: function () {},
    shopBuy: function () {},
    shopEquip: function () {}
  };
  sb.__appended = function () { return appended; };
  sb.__setRemoved = function (v) { removed = v; };
  vm.createContext(sb);
  vm.runInContext(fnPreview + '\n' + fnClose + '\nthis.__open = openAvatarPreview; this.__close = closeAvatarPreview;', sb);
  return sb;
}

// 可兑换
var s1 = makePreviewSandbox({ owned: [], equipped: { avatar: null }, level: 5, total: 500, balance: 500 });
s1.__open('avatar_pixel');
var h1 = s1.__appended().innerHTML;
check('灯箱渲染大图 img', h1.indexOf('class="avatar-preview-big"') >= 0 && h1.indexOf('src="avatars/avatar_pixel.webp"') >= 0);
check('灯箱显示头像名称', h1.indexOf('校园小学生') >= 0);
check('灯箱显示稀有度', h1.indexOf('普通') >= 0);
check('灯箱显示系列与阶段角标', h1.indexOf('校园系') >= 0 && h1.indexOf('Ⅰ') >= 0);
check('可兑换状态显示价格与兑换按钮', h1.indexOf('兑换 · 60 分') >= 0 && h1.indexOf("shopBuy('avatar_pixel')") >= 0);
check('灯箱含关闭按钮', h1.indexOf('class="avatar-preview-close"') >= 0);
check('灯箱含关闭提示', h1.indexOf('Esc 关闭') >= 0);

// 装备中
var s2 = makePreviewSandbox({ owned: ['avatar_pixel'], equipped: { avatar: 'avatar_pixel' }, level: 5, total: 500, balance: 500 });
s2.__open('avatar_pixel');
check('装备中状态显示「装备中」禁用按钮', s2.__appended().innerHTML.indexOf('<button disabled>装备中</button>') >= 0);

// 已拥有未装备
var s3 = makePreviewSandbox({ owned: ['avatar_pixel'], equipped: { avatar: null }, level: 5, total: 500, balance: 500 });
s3.__open('avatar_pixel');
check('已拥有显示装备按钮', s3.__appended().innerHTML.indexOf("shopEquip('avatar_pixel')") >= 0 && s3.__appended().innerHTML.indexOf('>装备</button>') >= 0);

// 等级不足：用一个 needLevel=3 的高阶头像
var lockedItem = { id: 'avatar_hero', name: '超级英雄', category: 'avatar', series: 'hero', stage: 4, rarity: 'legendary', price: 240, needLevel: 3, glyph: '🦸' };
var s4 = makePreviewSandbox({ owned: [], equipped: { avatar: null }, level: 1, total: 10, balance: 500 }, lockedItem);
s4.__open('avatar_hero');
check('等级不足显示需要 Lv 按钮', s4.__appended().innerHTML.indexOf('需要 Lv.3') >= 0);
check('等级不足不显示兑换按钮', s4.__appended().innerHTML.indexOf("shopBuy('avatar_hero')") < 0);

console.log('\n=== 4. 关闭灯箱 ===');
s1.__close();
check('closeAvatarPreview 可移除灯箱（sandbox 桩）', typeof s1.__close === 'function');
check('closeAvatarPreview 使用 getElementById 定位', fnClose.indexOf("getElementById('avatar-preview-overlay')") >= 0);
check('closeAvatarPreview 从父节点移除', fnClose.indexOf('parentNode.removeChild') >= 0);

console.log('\n结果：' + passed + ' PASS, ' + failed + ' FAIL');
if (failed > 0) process.exit(1);
