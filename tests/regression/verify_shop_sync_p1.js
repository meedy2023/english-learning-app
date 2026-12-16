/**
 * 积分商城 P1 验证（Node 运行，无浏览器/CDP 依赖）
 *
 * 运行： node tests/regression/verify_shop_sync_p1.js
 *
 * 直接抽取 frontend/index.html 中真实的 _syncKeys、P1 合并 helper 与合并写回代码，
 * 在 vm 沙盒中注入 mock localStorage，验证：
 *   - wallet_/inv_/ledger_/voucher_ 进入同步白名单，shop_device_id 不同步
 *   - ledger 按 orderId 并集去重，wallet.spent 由流水重算（不取大值）
 *   - points_ 仍走取大值，total 不被回滚
 *   - inv.owned 并集、equipped 取 updatedAt 新者；voucher 已核销优先
 *   - 无流水老备份不把余额清零；损坏 JSON 不抛异常
 */
'use strict';

var fs = require('fs');
var path = require('path');
var vm = require('vm');

var HTML = path.join(__dirname, '..', '..', 'frontend', 'index.html');
var html = fs.readFileSync(HTML, 'utf8') + fs.readFileSync(HTML.replace(/index\.html$/, 'app.js'), 'utf8');

function extract(text, startMarker, endMarker) {
  var s = text.indexOf(startMarker);
  if (s < 0) throw new Error('未找到起始标记: ' + startMarker);
  var e = text.indexOf(endMarker, s);
  if (e < 0) throw new Error('未找到结束标记: ' + endMarker);
  return text.slice(s, e + endMarker.length);
}

var syncKeysStart = html.indexOf('  function _syncKeys() {');
var syncKeysEnd = html.indexOf('\n  }\n  function exportAllData()', syncKeysStart);
if (syncKeysStart < 0 || syncKeysEnd < 0) throw new Error('未找到 _syncKeys 源码边界');
var syncKeysSrc = html.slice(syncKeysStart, syncKeysEnd + '\n  }'.length);
var helpersSrc = extract(html,
  '          // ===== P1 SHOP MERGE HELPERS START =====',
  '          // ===== P1 SHOP MERGE HELPERS END =====');
var applySrc = extract(html,
  '          // ===== P1 SHOP MERGE APPLY START =====',
  '          // ===== P1 SHOP MERGE APPLY END =====');

var passed = 0;
var failed = 0;
function check(name, cond, detail) {
  if (cond) { passed++; console.log('  [PASS] ' + name); }
  else { failed++; console.log('  [FAIL] ' + name + (detail ? '  -> ' + detail : '')); }
}
function makeStorage(initial) {
  var map = {};
  Object.keys(initial || {}).forEach(function (k) { map[k] = String(initial[k]); });
  return {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(map, k) ? map[k] : null; },
    setItem: function (k, v) { map[k] = String(v); },
    removeItem: function (k) { delete map[k]; },
    get length() { return Object.keys(map).length; },
    key: function (i) { return Object.keys(map)[i] || null; },
    snapshot: function () { return map; }
  };
}
function obj(raw) { try { return JSON.parse(raw); } catch (e) { return null; } }

console.log('=== 1. 同步白名单 ===');
var wlStorage = makeStorage({
  'points_u1': '{}', 'wallet_u1': '{}', 'inv_u1': '{}', 'ledger_u1': '[]', 'voucher_u1': '{}',
  'shop_device_id': 'd_abc', 'other_key': 'x'
});
var wlCtx = vm.createContext({
  console: console, localStorage: wlStorage, USER_ID: 'u1'
});
vm.runInContext(syncKeysSrc + '\n  globalThis.__keys = _syncKeys();', wlCtx, { filename: '_syncKeys.mock.js' });
var wlKeys = wlCtx.__keys;
['wallet_u1', 'inv_u1', 'ledger_u1', 'voucher_u1'].forEach(function (k) {
  check(k + ' 进入同步白名单', wlKeys.indexOf(k) >= 0);
});
check('shop_device_id 不被同步', wlKeys.indexOf('shop_device_id') < 0);
check('无关键不被同步', wlKeys.indexOf('other_key') < 0);

function runMerge(opt) {
  var storage = makeStorage(opt.local);
  var sandbox = {
    console: console,
    localStorage: storage,
    USER_ID: opt.uid,
    importData: opt.backup,
    keys: Object.keys(opt.backup.data),
    migrateKey: function (k) {
      return opt.backupUid && opt.backupUid !== opt.uid
        ? k.split(opt.backupUid).join(opt.uid) : k;
    },
    JSON: JSON, Object: Object, Number: Number, String: String, Math: Math,
    isFinite: isFinite
  };
  var ctx = vm.createContext(sandbox);
  vm.runInContext(helpersSrc + '\n' + applySrc, ctx, { filename: 'ShopMerge.mock.js' });
  return storage;
}

console.log('\n=== 2. 跨设备导入合并（备份 UID 不同）===');
var UID = 'u2';
var tsA = '2026-01-01T00:00:00Z';
var tsB = '2026-02-01T00:00:00Z';
var ledgerA = [{ orderId: 'u1:avatar_pixel', itemId: 'avatar_pixel', amount: 200, ts: tsA, deviceId: 'd1' }];
var ledgerB = [
  ledgerA[0],
  { orderId: 'u1:avatar_space', itemId: 'avatar_space', amount: 220, ts: tsB, deviceId: 'd2' }
];
var merged;
try {
  merged = runMerge({
    uid: UID,
    backupUid: 'u1',
    local: {
      ['points_' + UID]: JSON.stringify({ total: 800, today: 5, streak: 2 }),
      ['wallet_' + UID]: JSON.stringify({ spent: 200, updatedAt: tsA }),
      ['ledger_' + UID]: JSON.stringify(ledgerA),
      ['inv_' + UID]: JSON.stringify({ owned: { avatar_pixel: tsA }, equipped: { avatar: 'avatar_pixel' }, updatedAt: tsA }),
      ['voucher_' + UID]: JSON.stringify({ list: [{ id: 'v1', state: '待核销', ts: tsA }] })
    },
    backup: {
      userId: 'u1',
      data: {
        ['points_u1']: JSON.stringify({ total: 500, today: 9, streak: 1 }),
        ['wallet_u1']: JSON.stringify({ spent: 999, updatedAt: tsB }),
        ['ledger_u1']: JSON.stringify(ledgerB),
        ['inv_u1']: JSON.stringify({ owned: { avatar_pixel: tsB, avatar_space: tsB }, equipped: { avatar: 'avatar_space' }, updatedAt: tsB }),
        ['voucher_u1']: JSON.stringify({ list: [
          { id: 'v1', state: '已核销', usedAt: tsB, ts: tsB },
          { id: 'v2', state: '待核销', ts: '2026-02-02T00:00:00Z' }
        ] })
      }
    }
  });
} catch (e) {
  check('合并过程不抛异常', false, String(e && e.stack || e));
}
if (merged) {
  var snap = merged.snapshot();
  var ledger = obj(snap['ledger_' + UID]);
  var wallet = obj(snap['wallet_' + UID]);
  var inv = obj(snap['inv_' + UID]);
  var voucher = obj(snap['voucher_' + UID]);
  var points = obj(snap['points_' + UID]);
  check('ledger 按 orderId 去重后为 2 条', ledger && ledger.length === 2, JSON.stringify(ledger));
  check('wallet.spent 由流水重算为 420（不取 999）', wallet && wallet.spent === 420, JSON.stringify(wallet));
  check('points.total 仍取大值 800，未被 500 回滚', points && points.total === 800, JSON.stringify(points));
  check('inv.owned 为两件商品并集', inv && !!inv.owned.avatar_pixel && !!inv.owned.avatar_space, JSON.stringify(inv && inv.owned));
  check('inv.equipped 取 updatedAt 新者的 avatar_space', inv && inv.equipped.avatar === 'avatar_space', JSON.stringify(inv && inv.equipped));
  check('voucher 已核销态优先', voucher && voucher.list.length === 2 && voucher.list[0].state === '已核销', JSON.stringify(voucher));
  check('voucher 新券按 id 并入', voucher && voucher.list[1].id === 'v2', JSON.stringify(voucher));
  check('备份键未迁移到其他 UID', Object.keys(snap).filter(function (k) { return k.indexOf('_u1') > 0; }).length === 0, Object.keys(snap).join(','));
}

console.log('\n=== 3. 无流水老备份不把余额清零 ===');
var legacy = runMerge({
  uid: UID, backupUid: UID,
  local: { ['points_' + UID]: '{"total":700}', ['wallet_' + UID]: '{"spent":200}' },
  backup: { userId: UID, data: { ['wallet_' + UID]: '{"spent":0}' } }
});
var legacyWallet = obj(legacy.snapshot()['wallet_' + UID]);
check('双方都无流水时保留 spent=200', legacyWallet && legacyWallet.spent === 200, JSON.stringify(legacyWallet));

console.log('\n=== 4. 损坏 JSON 容错 ===');
var brokenOk = true;
try {
  runMerge({
    uid: UID, backupUid: UID,
    local: {
      ['wallet_' + UID]: '{broken',
      ['ledger_' + UID]: 'not-json',
      ['inv_' + UID]: '42'
    },
    backup: {
      userId: UID,
      data: { ['wallet_' + UID]: '{oops', ['ledger_' + UID]: '[1,2]', ['voucher_' + UID]: 'null' }
    }
  });
} catch (e) { brokenOk = false; console.log('  异常: ' + (e && e.message || e)); }
check('损坏 JSON 不导致导入整体失败', brokenOk);

console.log('\n=== 汇总 ===');
console.log('PASS=' + passed + '  FAIL=' + failed);
if (failed > 0) process.exitCode = 1;
