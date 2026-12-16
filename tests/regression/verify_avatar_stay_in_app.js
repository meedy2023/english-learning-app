/**
 * TC-063：点击头像在当前 App 内打开登录页，不再外跳浏览器（BUG-PWA-002）
 * 依据真实 frontend/index.html 静态校验：
 *  1) openLogin() 函数体内无 window.location.href / autologin=1 外跳逻辑
 *  2) openLogin() 保留 switchView('login') 当前页切换与 CloudSync.render()
 *  3) 保留 autologin URL 参数自动开登录页（历史入口兼容）
 *  4) 登录页「前往云同步入口」仍为 user 主动链接（target=_blank），非自动
 *  5) 双份逐字节一致、纯 LF、内嵌/SW/version.json 版本 v362
 * 无 CDP / 无网络 / 无本地绝对路径依赖。
 */
'use strict';
const fs = require('fs');
const path = require('path');
function __idx(p) { return fs.readFileSync(p, 'utf8') + fs.readFileSync(String(p).replace(/index\.html$/, 'app.js'), 'utf8') + '</script>'; }

const ROOT = path.join(__dirname, '..', '..');
const HTML = __idx(path.join(ROOT, 'frontend', 'index.html'));
const DOCS = __idx(path.join(ROOT, 'docs', 'index.html'));
const SW = fs.readFileSync(path.join(ROOT, 'frontend', 'sw.js'), 'utf8');
const VJ = fs.readFileSync(path.join(ROOT, 'frontend', 'version.json'), 'utf8');
let pass = 0, fail = 0;
function check(name, cond) {
  if (cond) { pass++; console.log('  PASS ' + name); }
  else { fail++; console.log('  FAIL ' + name); }
}

// 抽取 openLogin 函数体
const s = HTML.indexOf('  function openLogin() {');
check('找到 openLogin 函数', s >= 0);
const e = HTML.indexOf('\n  function ', s + 10);
check('找到 openLogin 函数结束边界', e > s);
const body = HTML.slice(s, e > s ? e : HTML.length);

console.log('\n=== 场景 1：openLogin 无外跳浏览器逻辑 ===');
check('无 window.location.href 导航', body.indexOf('window.location.href') < 0);
check('无 autologin=1 拼接跳转', body.indexOf('autologin') < 0);
check('无 CloudSync.home 读取跳转', body.indexOf('CloudSync.home') < 0);
check('无 location.replace 跳转', body.indexOf('location.replace') < 0);
check('无 target=_blank 自动跳转', body.indexOf('_blank') < 0);

console.log('\n=== 场景 2：openLogin 当前页打开登录页 ===');
check('保留 switchView(\'login\')', body.indexOf("switchView('login')") >= 0);
check('保留 CloudSync.render()', body.indexOf('CloudSync.render()') >= 0);
check('保留 loginReturnView 返回上下文', body.indexOf('loginReturnView = currentView') >= 0);

console.log('\n=== 场景 3：兼容历史入口 ===');
check('保留 autologin URL 参数自动开登录页入口', HTML.indexOf('autoOpenLoginFromUrl') >= 0);
check('登录页保留「前往云同步入口」用户主动链接', HTML.indexOf('前往云同步入口') >= 0);
check('该链接 target=_blank 由用户主动点击', HTML.indexOf('target="_blank" rel="noopener"') >= 0);

console.log('\n=== 场景 4：双份一致、纯 LF、版本 v362 ===');
check('frontend 与 docs index.html 逐字节一致', HTML === DOCS);
check('内嵌版本 v362', /<meta name="app-version" content="v362">/.test(HTML));
check('SW 缓存版本 v362', /english-app-v362/.test(SW));
check('version.json 版本 v362', /"version"\s*:\s*"v362"/.test(VJ));
check('双份均为纯 LF', HTML.indexOf('\r') < 0 && DOCS.indexOf('\r') < 0);

console.log('\n==== 结果：' + pass + ' PASS / ' + fail + ' FAIL ====');
process.exit(fail ? 1 : 0);
