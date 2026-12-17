/**
 * TC-055：积分商城配色与应用风格一致性验证（BUG-UI-001）
 * 抽取 frontend/index.html 中商城 CSS 段 + JS 稀有度表 + 两处入口的内联色，
 * 断言全部收敛到应用的 #4f9fff -> #6c63ff 蓝紫渐变白底风，无橙/金跳色残留。
 * 无 CDP / 无网络 / 无本地绝对路径依赖，直接 node 运行。
 */
'use strict';
var fs = require('fs');
var path = require('path');
function __idx(p) { return fs.readFileSync(p, 'utf8') + fs.readFileSync(String(p).replace(/index\.html$/, 'styles.css'), 'utf8') + fs.readFileSync(String(p).replace(/index\.html$/, 'app.js'), 'utf8') + '</script>'; }

var ROOT = path.join(__dirname, '..', '..');
var html = __idx(path.join(ROOT, 'frontend', 'index.html'));
var sw = fs.readFileSync(path.join(ROOT, 'frontend', 'sw.js'), 'utf8');

var passed = 0, failed = 0;
function check(name, cond, detail) {
  if (cond) { passed++; console.log('  [PASS] ' + name); }
  else { failed++; console.log('  [FAIL] ' + name + (detail ? '  -> ' + detail : '')); }
}

// 商城 CSS 段：从注释头到 @keyframes 结束
var cssStart = html.indexOf('/* ========== 积分商城 P2');
var cssEnd = html.indexOf('/* ========== 单词卡片', cssStart);
if (cssStart < 0 || cssEnd < 0) throw new Error('未找到商城 CSS 段边界');
var css = html.slice(cssStart, cssEnd);

// 商城 JS 段：稀有度表 + 引导文案 + 入口卡
var jsStart = html.indexOf('  // ========== 积分商城 P2');
var jsEnd = html.indexOf('  // 显示积分提示', jsStart);
var shopJs = html.slice(jsStart, jsEnd);

console.log('=== 1. 无橙/金跳色残留 ===');
var badColors = ['#ff7a45', '#ffb020', '#ffd591', '#fff7e6', '#fff9e8',
  '#fffdf7', '#d48806', '#b57a08', '#8b4fc9', '#9b8cff', '#f4f5fb', '#e6e8f2', '#dfe3f5'];
badColors.forEach(function (c) {
  check(css.indexOf(c) < 0, '商城 CSS 不含 ' + c);
});

console.log('\n=== 2. 应用蓝紫主色到位 ===');
check(css.indexOf('background: linear-gradient(135deg, #4f9fff, #6c63ff);') >= 0,
  '余额卡用应用蓝紫渐变');
check(css.indexOf('.shop-tab.active { background:linear-gradient(135deg,#4f9fff,#6c63ff)') >= 0,
  '选中 tab 用应用蓝紫渐变');
check(css.indexOf('color:#fff; background:linear-gradient(135deg,#4f9fff,#6c63ff)') >= 0,
  '主按钮用应用蓝紫渐变');
check(css.indexOf('background:linear-gradient(90deg,#4f9fff,#6c63ff)') >= 0,
  '差额进度条用应用蓝紫渐变');
check(css.indexOf('background:rgba(79,159,255,0.28)') >= 0,
  '庆祝遮罩改为应用蓝光半透明');
check(css.indexOf('background:linear-gradient(135deg,#4f9fff,#6c63ff); color:#fff; font-size:10px') >= 0,
  '新角标用应用蓝紫渐变');

console.log('\n=== 3. 白底卡片与圆角统一 ===');
check(css.indexOf('border-radius: 16px; padding: 16px') >= 0, '余额卡圆角 16px');
check(css.indexOf('border:0.5px solid #e6ecff; border-left-width:4px; border-radius:16px') >= 0,
  '商品卡 16px 圆角 + 浅蓝边框');
check(css.indexOf('box-shadow:0 2px 8px rgba(0,0,0,0.06)') >= 0,
  '商品卡阴影与 module-card 一致');
check(css.indexOf('.shop-item.equipped { border-color:#c3cfff; background:#f5f7ff; }') >= 0,
  '装备态改浅蓝底');

console.log('\n=== 4. 稀有度四档蓝紫递进 ===');
check(css.indexOf('.shop-rarity-common { color:#8c8c8c') >= 0, '普通=灰');
check(css.indexOf('.shop-rarity-rare { color:#4f9fff') >= 0, '稀有=应用蓝');
check(css.indexOf('.shop-rarity-epic { color:#6c63ff') >= 0, '史诗=应用紫');
check(css.indexOf('.shop-rarity-legendary { color:#4a45b8') >= 0, '传说=深靛紫');
check(shopJs.indexOf("common: { label: '普通', color: '#8c8c8c' }") >= 0, 'JS 稀有度表普通=灰');
check(shopJs.indexOf("rare: { label: '稀有', color: '#4f9fff' }") >= 0, 'JS 稀有度表稀有=蓝');
check(shopJs.indexOf("epic: { label: '史诗', color: '#6c63ff' }") >= 0, 'JS 稀有度表史诗=紫');
check(shopJs.indexOf("legendary: { label: '传说', color: '#4a45b8' }") >= 0, 'JS 稀有度表传说=深靛紫');

console.log('\n=== 5. 入口与引导配色 ===');
check(shopJs.indexOf('color:#6c63ff;font-weight:700">再攒 ${need} 分就能解锁') >= 0,
  '差额引导文字用应用紫');
check(html.indexOf('background:linear-gradient(135deg,#4f9fff,#6c63ff);border:none;color:#fff') >= 0,
  '积分详情逛商城按钮用应用蓝紫渐变');
check(html.indexOf('shopCard.style.borderLeft = "4px solid #4f9fff"') >= 0,
  '首页商城卡左边框用应用蓝');
check(html.indexOf('color:#6c63ff;font-weight:700;font-size:18px">进入 →') >= 0,
  '首页商城卡进入箭头用应用紫');

console.log('\n=== 6. 版本与双份一致 ===');
check(/english-app-v363/.test(sw), 'SW 已升 v363');
check(html.indexOf('<meta name="app-version" content="v363">') >= 0, '内嵌版本 v363');
check(__idx(path.join(ROOT, 'docs', 'index.html')) === html, '双份 index.html 一致');
check(fs.readFileSync(path.join(ROOT, 'docs', 'sw.js'), 'utf8') === sw, '双份 sw.js 一致');
check(html.indexOf('\r') < 0 && sw.indexOf('\r') < 0, '双份纯 LF');

console.log('\n=== 汇总 ===');
console.log('PASS=' + passed + '  FAIL=' + failed);
if (failed > 0) process.exitCode = 1;
