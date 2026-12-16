/**
 * TC-062：设置页移除「💾 数据备份」分组（备份/恢复数据入口）
 * 依据真实 frontend/index.html 静态校验：
 *  1) 设置页无「💾 数据备份」分组标题与「☁️ 全部数据」卡片
 *  2) 无 exportAllData()/importAllData() 按钮入口，无「建议定期备份」文案
 *  3) 「关于」分组完整保留（教材版本/应用版本/清除缓存）
 *  4) 底层 exportAllData/importAllData 函数保留（云同步回归 TC-045~048 抽取用）
 *  5) 双份逐字节一致、纯 LF、内嵌/SW/version.json 版本 v361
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

// 抽取 view-settings 区块（到登录页注释前）
const s = HTML.indexOf('<div id="view-settings"');
const e = HTML.indexOf('<!-- ======= 账号与云同步', s);
check('找到 view-settings 区块', s >= 0 && e > s);
const settings = HTML.slice(s, e > s ? e : HTML.length);

console.log('\n=== 场景 1：设置页无备份/恢复数据入口 ===');
check('无「💾 数据备份」分组标题', settings.indexOf('💾 数据备份') < 0);
check('无「☁️ 全部数据」卡片标题', settings.indexOf('☁️ 全部数据') < 0);
check('无「打包成一个文件」恢复说明', settings.indexOf('打包成一个文件') < 0);
check('无 exportAllData() 按钮入口', settings.indexOf('onclick="exportAllData()"') < 0);
check('无 importAllData() 按钮入口', settings.indexOf('onclick="importAllData()"') < 0);
check('无「建议定期备份」误导文案', settings.indexOf('建议定期备份') < 0);
check('全页无「💾 数据备份」残留', (HTML.match(/💾 数据备份/g) || []).length === 0);

console.log('\n=== 场景 2：「关于」分组完整保留 ===');
check('保留「ℹ️ 关于」分组', settings.indexOf('ℹ️ 关于') >= 0);
check('保留「📖 教材版本」', settings.indexOf('📖 教材版本') >= 0);
check('保留「📱 应用版本」', settings.indexOf('📱 应用版本') >= 0);
check('保留「清除缓存」入口', settings.indexOf('clearAppCache()') >= 0);

console.log('\n=== 场景 3：div 嵌套平衡 ===');
const opens = (settings.match(/<div\b/g) || []).length;
const closes = (settings.match(/<\/div>/g) || []).length;
check('view-settings div 开闭标签平衡 (' + opens + '/' + closes + ')', opens === closes);

console.log('\n=== 场景 4：底层同步函数保留供回归抽取 ===');
check('保留 function _syncKeys', HTML.indexOf('function _syncKeys') >= 0);
check('保留 function exportAllData', HTML.indexOf('function exportAllData') >= 0);
check('保留 function importAllData', HTML.indexOf('function importAllData') >= 0);

console.log('\n=== 场景 5：双份一致、纯 LF、版本 v361 ===');
check('frontend 与 docs index.html 逐字节一致', HTML === DOCS);
check('内嵌版本 v361', /<meta name="app-version" content="v361">/.test(HTML));
check('SW 缓存版本 v361', /english-app-v361/.test(SW));
check('version.json 版本 v361', /"version"\s*:\s*"v361"/.test(VJ));
check('双份均为纯 LF', HTML.indexOf('\r') < 0 && DOCS.indexOf('\r') < 0);

console.log('\n==== 结果：' + pass + ' PASS / ' + fail + ' FAIL ====');
process.exit(fail ? 1 : 0);
