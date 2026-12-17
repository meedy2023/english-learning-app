/**
 * TC-072：账号与云同步页移除装饰登录头像（紫圆 👤 + 云角标）
 * 依据真实 frontend/index.html 静态校验：
 *  1) view-login 区块无装饰头像容器（76px 圆形 👤 / ☁️ 角标）
 *  2) 保留说明文案、cloud-sync-panel、返回按钮、页面标题
 *  3) 顶栏 #login-btn 仍保留（只删登录页装饰头像，不删入口）
 *  4) div 开闭平衡、view-login 结构完整
 *  5) 双份逐字节一致、纯 LF、内嵌/SW/version.json 版本 v364
 * 无 CDP / 无网络 / 无本地存储依赖。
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

const s = HTML.indexOf('<div id="view-login"');
const e = HTML.indexOf('<!-- ======= 积分商城', s);
check('找到 view-login 区块', s >= 0 && e > s);
const view = HTML.slice(s, e > s ? e : HTML.length);

console.log('\n=== 场景 1：登录页无装饰头像 ===');
check('无 76px 圆形头像容器', view.indexOf('width:76px;height:76px') < 0);
check('无头像容器定位样式', view.indexOf('position:relative;width:76px;height:76px;margin:0 auto') < 0);
check('无紫色渐变头像底', view.indexOf('linear-gradient(135deg,#6c63ff 0%,#9b8cff 100%)') < 0);
check('无 36px 👤 装饰字形', !/font-size:36px[^>]*>\s*\u{1F464}/u.test(view));
check('无右下角 ☁️ 角标', view.indexOf('right:-4px;bottom:-4px') < 0);
check('无登录页头像阴影样式', view.indexOf('box-shadow:0 6px 16px rgba(108,99,255,0.3)') < 0);

console.log('\n=== 场景 2：登录页其余内容完整 ===');
check('保留页面标题「账号与云同步」', view.indexOf('☁️ 账号与云同步') >= 0);
check('保留同步说明文案', view.indexOf('登录后可在不同设备间同步') >= 0 && view.indexOf('积分、头像和学习进度') >= 0);
check('保留 cloud-sync-panel', view.indexOf('id="cloud-sync-panel"') >= 0);
check('保留返回按钮 closeLogin()', view.indexOf('onclick="closeLogin()"') >= 0);
check('保留 settings-card 容器', view.indexOf('class="settings-card"') >= 0);

console.log('\n=== 场景 3：顶栏头像入口未受影响 ===');
check('顶栏仍保留 #login-btn', HTML.indexOf('id="login-btn"') >= 0);
check('顶栏仍有 openLogin() 入口', /id="login-btn"[^>]*onclick="openLogin\(\)"/.test(HTML));
check('updateTopAvatar() 仍存在', HTML.indexOf('function updateTopAvatar') >= 0);

console.log('\n=== 场景 4：view-login 结构完整 ===');
const opens = (view.match(/<div\b/g) || []).length;
const closes = (view.match(/<\/div>/g) || []).length;
check('div 开闭标签平衡 (' + opens + '/' + closes + ')', opens === closes);

console.log('\n=== 场景 5：双份一致、纯 LF、版本 v364 ===');
check('frontend 与 docs index.html 逐字节一致', HTML === DOCS);
check('内嵌版本 v364', /<meta name="app-version" content="v364">/.test(HTML));
check('SW 缓存版本 v364', /english-app-v364/.test(SW));
check('version.json 版本 v364', /"version"\s*:\s*"v364"/.test(VJ));
check('双份均为纯 LF', HTML.indexOf('\r') < 0 && DOCS.indexOf('\r') < 0);

console.log('\n==== 结果：' + pass + ' PASS / ' + fail + ' FAIL ====');
process.exit(fail ? 1 : 0);
