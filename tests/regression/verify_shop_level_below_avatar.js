/**
 * TC-074：商城余额卡「等级说明」移到「我的形象」头像下方（BUG-SHOP-010）
 * 依据真实 frontend/index.html：
 *  1) renderShop() 模板内 avatar-preview 在前、shop-level-line 在中、shop-level-bar 在后
 *  2) vm 真实执行 renderShop()，落地 innerHTML 顺序与截图一致（默认 0 分：Lv.1 菜鸟 · 距下一级还差 100 分 · 累计 0 分）
 *  3) 头像卡 CSS 改为首元素布局（margin-top:0），等级文案/进度条/累计分均保留
 *  4) 双份 index.html 逐字节一致、纯 LF、内嵌/SW/version.json 版本 v362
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

console.log('\n=== 场景 1：renderShop 模板顺序（静态） ===');
const s = HTML.indexOf('function renderShop()');
const e = HTML.indexOf('function setShopSeries(', s);
check('找到 renderShop 函数体', s >= 0 && e > s);
const body = HTML.slice(s, e > s ? e : HTML.length);
const aPos = body.indexOf('${renderAvatarHtml()}');
const lPos = body.indexOf('class="shop-level-line"');
const bPos = body.indexOf('class="shop-level-bar"');
check('头像卡在前、等级说明在后', aPos >= 0 && lPos > aPos);
check('等级说明在前、进度条在后', lPos >= 0 && bPos > lPos);
check('BUG-SHOP-010 注释已登记', body.indexOf('BUG-SHOP-010') >= 0);
check('等级文案保留（距下一级还差）', body.indexOf('距下一级还差') >= 0);
check('累计分保留', body.indexOf('累计 ${state.total} 分') >= 0);
check('头像卡调用仍只有 1 处', (HTML.match(/\$\{renderAvatarHtml\(\)\}/g) || []).length === 1);
const cssStart = HTML.indexOf('.avatar-preview {');
const cssBlock = HTML.slice(cssStart, HTML.indexOf('}', cssStart));
check('头像卡作为首元素 margin-top:0', cssStart >= 0 && /margin-top:\s*0\s*;/.test(cssBlock));

console.log('\n=== 场景 2：vm 真实执行 renderShop（默认 0 分） ===');
const ps = HTML.indexOf('  // ========== 积分商城 P2');
const pe = HTML.indexOf('  // 显示积分提示', ps);
check('找到 P2 商城代码块', ps >= 0 && pe > ps);
const elements = {
  'shop-balance-slot': { innerHTML: '', classList: { toggle: function () {} }, getAttribute: function () { return null; } },
  'shop-list': { innerHTML: '', classList: { toggle: function () {} }, getAttribute: function () { return null; } }
};
const sandbox = {
  console: console,
  localStorage: { getItem: function () { return null; }, setItem: function () {} },
  USER_ID: 'u1',
  setTimeout: function () { return 0; },
  Points: { getData: function () { return { total: 0, streak: 0 }; } },
  PointsShop: {
    isReady: function () { return true; },
    getState: function () { return { uid: 'u1', total: 0, spent: 0, balance: 0, owned: [], equipped: {}, ledgerCount: 0 }; },
    Catalog: { list: function () { return []; } }
  },
  renderAvatarHtml: function () { return '<div class="avatar-preview">mock-avatar</div>'; },
  document: {
    addEventListener: function () {},
    getElementById: function (id) { return elements[id] || null; },
    querySelectorAll: function () { return []; }
  }
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
const ctx = vm.createContext(sandbox);
vm.runInContext(HTML.slice(ps, pe) + '\nglobalThis.__renderShop = renderShop;', ctx, { filename: 'ShopP2.level-below.mock.js' });
ctx.__renderShop();
const out = elements['shop-balance-slot'].innerHTML;
const outA = out.indexOf('avatar-preview');
const outL = out.indexOf('shop-level-line');
const outB = out.indexOf('shop-level-bar');
check('落地 innerHTML 含头像卡', outA >= 0, out);
check('落地顺序：头像卡 → 等级说明 → 进度条', outA >= 0 && outL > outA && outB > outL, out);
check('默认 0 分文案与截图一致', out.indexOf('Lv.1 菜鸟 · 距下一级还差 100 分 · 累计 0 分') >= 0, out);
check('进度条 fill 存在', out.indexOf('shop-level-fill') >= 0);
check('无标题/积分大字残留', out.indexOf('shop-balance-top') < 0 && out.indexOf('积分商城') < 0);

console.log('\n=== 场景 3：双份一致、纯 LF、版本 v362 ===');
check('frontend 与 docs index.html 逐字节一致', HTML === DOCS);
check('内嵌版本 v362', /<meta name="app-version" content="v362">/.test(HTML));
check('SW 缓存版本 v362', /english-app-v362/.test(SW));
check('version.json 版本 v362', /"version"\s*:\s*"v362"/.test(VJ));
check('双份均为纯 LF', HTML.indexOf('\r') < 0 && DOCS.indexOf('\r') < 0);

console.log('\n==== 结果：' + pass + ' PASS / ' + fail + ' FAIL ====');
process.exit(fail ? 1 : 0);
