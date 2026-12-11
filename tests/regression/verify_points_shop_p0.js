/**
 * P0 积分消费领域层单测（Node 运行，无浏览器/CDP 依赖）
 *
 * 运行： node tests/regression/verify_points_shop_p0.js
 *
 * 覆盖 POINTS_SHOP_SPEC.md 第九节 P0 验收点：
 *   - earn 不写 spent / checkout 不写 total（两条链路物理隔离）
 *   - 余额公式 balance = total - spent
 *   - 一次性商品幂等、各 reason 分支、事务回滚、损坏数据容错
 */
'use strict';

var path = require('path');
var PointsShop = require(path.join(__dirname, '..', '..', 'frontend', 'points-shop.js'));

var passed = 0;
var failed = 0;

function check(name, cond, detail) {
  if (cond) {
    passed++;
    console.log('  [PASS] ' + name);
  } else {
    failed++;
    console.log('  [FAIL] ' + name + (detail ? '  -> ' + detail : ''));
  }
}

function createStorage(initial) {
  var map = Object.assign({}, initial || {});
  return {
    _map: map,
    _failOnKey: null,
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(map, k) ? map[k] : null; },
    setItem: function (k, v) {
      if (this._failOnKey === k) throw new Error('injected setItem failure: ' + k);
      map[k] = String(v);
    },
    removeItem: function (k) { delete map[k]; },
    keys: function () { return Object.keys(map).sort(); }
  };
}

function mockEarn(storage, uid, amount) {
  var key = 'points_' + uid;
  var d;
  try { d = JSON.parse(storage.getItem(key) || '{}'); } catch (e) { d = {}; }
  d.total = (Number(d.total) || 0) + amount;
  storage.setItem(key, JSON.stringify(d));
}

function setup(opts) {
  opts = opts || {};
  var uid = opts.uid || 'u1';
  var storage = createStorage(opts.initial);
  storage.setItem('points_' + uid, JSON.stringify({
    total: opts.total == null ? 500 : opts.total,
    today: 0, streak: 0, stats: {}, records: {}
  }));
  var purchases = [];
  PointsShop.init({
    storage: storage,
    getUid: function () { return uid; },
    getTotal: function () {
      try { return JSON.parse(storage.getItem('points_' + uid) || '{}').total || 0; }
      catch (e) { return 0; }
    },
    // BUG-SHOP-012：头像 needLevel 已按等级分档到 1~7，默认给满级以专注消费逻辑；等级门槛由 low_level 用例显式传 level 覆盖
    calcLevel: function () { return opts.level == null ? 7 : opts.level; },
    onPurchase: function (r) { purchases.push(r); },
    now: function () { return new Date('2026-12-10T10:00:00.000Z'); }
  });
  return { storage: storage, uid: uid, purchases: purchases };
}

function snapshot(storage, keys) {
  var out = {};
  keys.forEach(function (k) { out[k] = storage.getItem(k); });
  return out;
}

function sameSnapshot(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

console.log('\n=== P0 领域层单测 ===\n');

// 1. 初始化校验
try {
  PointsShop.init({ storage: createStorage(), getUid: function () { return 'x'; } });
  check('init 缺少 getTotal 时抛错', false, '未抛错');
} catch (e) {
  check('init 缺少 getTotal 时抛错', /getTotal/.test(e.message));
}

// 2. 余额公式 + earn 不写 spent
(function () {
  var s = setup({ total: 500 });
  check('初始余额 = total', PointsShop.Wallet.balance() === 500, String(PointsShop.Wallet.balance()));
  var walletBefore = s.storage.getItem('wallet_u1');
  mockEarn(s.storage, 'u1', 10);
  check('earn 不写 wallet_<UID>.spent', s.storage.getItem('wallet_u1') === walletBefore);
  check('earn 后余额随 total 增加而增加', PointsShop.Wallet.balance() === 510, String(PointsShop.Wallet.balance()));
  check('earn 后 spent 仍为 0', PointsShop.Wallet.getSpent() === 0);
})();

// 3. checkout 成功 + 不写 total
(function () {
  var s = setup({ total: 500 });
  var totalBefore = s.storage.getItem('points_u1');
  var r = PointsShop.Store.checkout('avatar_pixel');
  check('checkout 成功返回 ok', r.ok === true && r.reason === 'ok', JSON.stringify(r));
  check('checkout 不写 points_<UID>.total', s.storage.getItem('points_u1') === totalBefore);
  check('spent 累加价格 200', PointsShop.Wallet.getSpent() === 200, String(PointsShop.Wallet.getSpent()));
  check('余额 = 500 - 200 = 300', r.balance === 300, String(r.balance));
  check('订单号幂等格式 UID:itemId', r.orderId === 'u1:avatar_pixel', r.orderId);
  check('背包已拥有该商品', PointsShop.Inventory.owns('avatar_pixel') === true);
  check('槽位为空时自动装备', PointsShop.Inventory.equipped('avatar') === 'avatar_pixel');
  check('流水写入 1 条', PointsShop.Ledger.all().length === 1);
  check('onPurchase 回调触发一次', s.purchases.length === 1);
})();

// 4. reason 分支
(function () {
  var s = setup({ total: 100 });
  var keys = ['wallet_u1', 'inv_u1', 'ledger_u1', 'points_u1'];
  var before = snapshot(s.storage, keys);
  var r = PointsShop.Store.checkout('avatar_pixel');
  check('余额不足返回 insufficient', r.reason === 'insufficient' && r.ok === false, JSON.stringify(r));
  check('余额不足不写任何数据', sameSnapshot(before, snapshot(s.storage, keys)));
  check('余额不足不触发回调', s.purchases.length === 0);
  check('不存在的商品返回 not_found', PointsShop.Store.checkout('no_such_item').reason === 'not_found');
})();

(function () {
  var s = setup({ total: 500, level: 1 });
  var r = PointsShop.Store.checkout('avatar_hero'); // needLevel 4（BUG-SHOP-012 分档）
  check('等级不足返回 low_level', r.reason === 'low_level' && r.ok === false, JSON.stringify(r));
  check('等级不足不写数据', s.storage.getItem('wallet_u1') === null);
})();

// 5. 幂等：重复购买同一件商品
(function () {
  var s = setup({ total: 900 });
  var first = PointsShop.Store.checkout('avatar_dino');
  var spentAfterFirst = PointsShop.Wallet.getSpent();
  var ledgerAfterFirst = PointsShop.Ledger.all().length;
  var second = PointsShop.Store.checkout('avatar_dino');
  check('重复购买返回 owned', second.reason === 'owned' && second.ok === false, JSON.stringify(second));
  check('重复购买不重复扣减', PointsShop.Wallet.getSpent() === spentAfterFirst, String(PointsShop.Wallet.getSpent()));
  check('重复购买不重复记流水', PointsShop.Ledger.all().length === ledgerAfterFirst);
  check('重复购买不触发回调', s.purchases.length === 1);
  check('首次购买成功', first.ok === true);
})();

// 6. 事务回滚：第三步写入失败时全部恢复
(function () {
  var s = setup({ total: 500 });
  var keys = ['wallet_u1', 'inv_u1', 'ledger_u1'];
  var before = snapshot(s.storage, keys);
  s.storage._failOnKey = 'ledger_u1';
  var r = PointsShop.Store.checkout('avatar_space');
  check('写入失败返回 error', r.ok === false && r.reason === 'error', JSON.stringify(r));
  check('写入失败后三个键全部回滚', sameSnapshot(before, snapshot(s.storage, keys)),
    JSON.stringify(snapshot(s.storage, keys)));
  check('回滚后余额不变', PointsShop.Wallet.balance() === 500, String(PointsShop.Wallet.balance()));
  check('回滚后未拥有商品', PointsShop.Inventory.owns('avatar_space') === false);
  check('回滚后无流水', PointsShop.Ledger.all().length === 0);
  check('回滚不触发回调', s.purchases.length === 0);
})();

// 7. 损坏数据容错
(function () {
  var s = setup({ total: 300 });
  s.storage.setItem('wallet_u1', '{broken json');
  s.storage.setItem('inv_u1', '[]');
  s.storage.setItem('ledger_u1', 'null');
  check('损坏 wallet 视为 spent=0', PointsShop.Wallet.getSpent() === 0);
  check('损坏 inv 视为空背包', PointsShop.Inventory.owns('avatar_pixel') === false);
  check('损坏 ledger 视为空流水', PointsShop.Ledger.all().length === 0);
  var r = PointsShop.Store.checkout('avatar_dino');
  check('损坏数据下仍可正常购买', r.ok === true, JSON.stringify(r));
})();

// 8. Catalog 与稀有度
(function () {
  var all = PointsShop.Catalog.list('all');
  check('catalog 共 20 款数字装扮（五系×四阶）', all.length === 20, String(all.length));
  check('avatar 分类返回 20 款', PointsShop.Catalog.list('avatar').length === 20);
  check('稀有度 180 → common', PointsShop.Catalog.rarityOfPrice(180, 'avatar') === 'common');
  check('稀有度 200 → rare', PointsShop.Catalog.rarityOfPrice(200, 'avatar') === 'rare');
  check('稀有度 240 → epic', PointsShop.Catalog.rarityOfPrice(240, 'avatar') === 'epic');
  check('稀有度现实券 → legendary', PointsShop.Catalog.rarityOfPrice(500, 'voucher') === 'legendary');
  check('像素方块探险稀有度为 rare', PointsShop.Catalog.get('avatar_pixel').rarity === 'rare');
  check('不存在商品查询返回 null', PointsShop.Catalog.get('nope') === null);
})();

console.log('\n=== 结果：' + passed + ' PASS / ' + failed + ' FAIL ===\n');
process.exit(failed === 0 ? 0 : 1);
