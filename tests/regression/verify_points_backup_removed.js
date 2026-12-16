/**
 * TC-059：积分页移除备份/导入功能；设置页数据备份/恢复 UI 亦已移除（TC-062）
 * 依据真实 frontend/index.html 静态校验：
 *  1) showPointsDetail() 函数体内无任何备份/导入入口与提示
 *  2) exportPoints / importPoints 函数定义已移除
 *  3) 设置页「💾 数据备份」UI 与 exportAllData / importAllData 按钮已移除；底层函数保留供同步回归抽取
 *  4) 首次访问提示文案不再引导「导出备份」
 *  5) 双份逐字节一致、纯 LF、版本 v362
 * 无 CDP / 无网络 / 无本地绝对路径依赖。
 */
'use strict';
const fs = require('fs');
const path = require('path');
function __idx(p) { return fs.readFileSync(p, 'utf8') + fs.readFileSync(String(p).replace(/index\.html$/, 'app.js'), 'utf8') + '</script>'; }

const ROOT = path.join(__dirname, '..', '..');
const HTML = __idx(path.join(ROOT, 'frontend', 'index.html'));
const DOCS = __idx(path.join(ROOT, 'docs', 'index.html'));
let pass = 0, fail = 0;
function check(name, cond) {
  if (cond) { pass++; console.log('  PASS ' + name); }
  else { fail++; console.log('  FAIL ' + name); }
}

// 抽取积分详情页函数体（到下一个顶层函数为止）
const s = HTML.indexOf('  function showPointsDetail() {');
check('找到 showPointsDetail 函数', s >= 0);
const e = HTML.indexOf('\n  function ', s + 10);
check('找到 showPointsDetail 函数结束边界', e > s);
const body = HTML.slice(s, e > s ? e : HTML.length);

console.log('\n=== 场景 1：积分详情页无备份/导入入口 ===');
const removedCalls = ['exportPoints()', 'importPoints()', 'exportAllData()', 'importAllData()'];
removedCalls.forEach(function (t) { check('积分页无 ' + t, body.indexOf(t) < 0); });
const removedText = ['导出积分', '导入积分', '数据云备份', '备份全部数据', '恢复数据', '建议定期导出备份', '导出备份'];
removedText.forEach(function (t) { check('积分页无文案「' + t + '」', body.indexOf(t) < 0); });
const removedColor = ['#fff7e6', '#ffd591'];
removedColor.forEach(function (t) { check('积分页无备份提示色 ' + t, body.indexOf(t) < 0); });

console.log('\n=== 场景 2：积分详情页核心功能不受影响 ===');
check('保留「逛商城」入口', body.indexOf('🏆 逛商城 · 用积分兑换徽章') >= 0);
check('积分页已移除头像换装预览 renderAvatarHtml()（改在顶栏头像显示）', body.indexOf('renderAvatarHtml()') < 0);
check('保留可用余额说明', body.indexOf('当前可用余额') >= 0 && body.indexOf('总积分用于等级，不影响兑换') >= 0);
check('保留学习统计区块', body.indexOf('学习统计') >= 0);

console.log('\n=== 场景 3：积分专用备份函数已移除 ===');
check('无 function exportPoints', HTML.indexOf('function exportPoints') < 0);
check('无 function importPoints', HTML.indexOf('function importPoints') < 0);

console.log('\n=== 场景 4：底层同步函数保留供 TC-045~048 抽取（UI 移除见 TC-062）===');
check('保留 function _syncKeys 定义', HTML.indexOf('function _syncKeys') >= 0);
check('保留 function exportAllData 定义（同步回归抽取用）', HTML.indexOf('function exportAllData') >= 0);
check('保留 function importAllData 定义（同步回归抽取用）', HTML.indexOf('function importAllData') >= 0);

console.log('\n=== 场景 5：首次访问提示文案 ===');
check('首次提示改为「查看详情和兑换徽章」', HTML.indexOf('查看详情和兑换徽章') >= 0);
check('首次提示不再出现「导出备份」', HTML.indexOf('查看详情和导出备份') < 0);

console.log('\n=== 场景 6：双份一致与版本 ===');
check('frontend 与 docs index.html 逐字节一致', HTML === DOCS);
check('内嵌版本 v362', /<meta name="app-version" content="v362">/.test(HTML));
check('SW 缓存版本 v362', /english-app-v362/.test(fs.readFileSync(path.join(ROOT, 'frontend', 'sw.js'), 'utf8')));
check('双份均为纯 LF', HTML.indexOf('\r') < 0 && DOCS.indexOf('\r') < 0);

console.log('\n==== 结果：' + pass + ' PASS / ' + fail + ' FAIL ====');
process.exit(fail ? 1 : 0);
