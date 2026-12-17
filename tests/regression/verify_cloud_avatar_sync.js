/**
 * TC-065：云同步落地后顶栏头像刷新 + 装备立即上云（BUG-AVATAR-001）
 * 抽取 frontend/index.html 真实 doApply 源码，在最小桩里执行，验证：
 *  1) doApply 调 applyRemote 后调用 updateTopAvatar（云端装备落地即刷新顶栏头像）
 *  2) doApply 仍调用 updatePointsDisplay / writeMeta / updateSyncStatus（不破坏原行为）
 *  3) shopEquip 装备成功后立即 CloudSync.syncNow(true)（换设备/刷新不被云端旧数据覆盖）
 *  4) 静态一致性：双份一致、纯 LF、版本 v364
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
function extract(s, startMark, endMark) {
  const a = s.indexOf(startMark);
  if (a < 0) throw new Error('start not found: ' + startMark);
  const b = s.indexOf(endMark, a);
  if (b < 0) throw new Error('end not found: ' + endMark);
  return s.slice(a, b + endMark.length);
}

console.log('=== 场景 1：doApply 落地后刷新顶栏头像 ===');
const doApplySrc = extract(HTML, '    function doApply(cloudData, quiet) {', '\n    }');
const calls = [];
const sb = {
  applyRemote: function (d) { calls.push('applyRemote'); return 3; },
  updatePointsDisplay: function () { calls.push('updatePointsDisplay'); },
  updateTopAvatar: function () { calls.push('updateTopAvatar'); },
  readMeta: function () { return { lastPullAt: 'old' }; },
  writeMeta: function (m) { calls.push('writeMeta:' + m.lastPushAt); },
  updateSyncStatus: function () { calls.push('updateSyncStatus'); },
  hashOf: function () { return 'stub-hash'; },
  Date: Date
};
sb.window = sb;
let doApply;
try {
  doApply = vm.runInContext('(function () {\n' + doApplySrc + '\nreturn doApply;\n})()', vm.createContext(sb));
  doApply({ inv_x: '{}' }, true);
  check('doApply 可执行且不抛错', true);
} catch (e) {
  check('doApply 可执行且不抛错', false);
  console.log('    错误：' + e.message);
}
check('调用 applyRemote 落地云端数据', calls.indexOf('applyRemote') >= 0);
check('落地后刷新积分显示（原行为保留）', calls.indexOf('updatePointsDisplay') >= 0);
check('落地后刷新顶栏头像（核心修复）', calls.indexOf('updateTopAvatar') >= 0);
check('仍写入同步指纹 / 状态（原行为保留）', calls.some(function (c) { return c.indexOf('writeMeta') === 0; }) && calls.indexOf('updateSyncStatus') >= 0);

console.log('\n=== 场景 2：装备后立即上云（静态校验真实源码）===');
const eqSrc = extract(HTML, '  function shopEquip(id) {', '\n  }');
check('shopEquip 装备成功后调用 updateTopAvatar', /updateTopAvatar\(\)/.test(eqSrc));
check('shopEquip 装备成功后调用 CloudSync.syncNow(true)', /CloudSync\.syncNow\(true\)/.test(eqSrc));
check('syncNow 用 try/catch 包裹避免云组件异常影响装备', /try\s*\{[^}]*syncNow[\s\S]*\}\s*catch/.test(eqSrc));

console.log('\n=== 场景 3：静态一致性 ===');
check('index 双份一致', __idx(path.join(ROOT, 'frontend', 'index.html')) === __idx(path.join(ROOT, 'docs', 'index.html')));
check('内嵌版本 v364', /app-version" content="v364"/.test(HTML));
check('SW 缓存版本 v364', /english-app-v364/.test(fs.readFileSync(path.join(ROOT, 'frontend', 'sw.js'), 'utf8')));
check('全部文件纯 LF', ['frontend/index.html', 'docs/index.html', 'frontend/sw.js', 'docs/sw.js', 'frontend/version.json', 'docs/version.json']
  .every(function (f) { return !fs.readFileSync(path.join(ROOT, f)).includes(Buffer.from('\r\n')); }));

console.log('\n=== 汇总 ===');
console.log('PASS=' + pass + ' FAIL=' + fail);
if (fail) process.exitCode = 1;
