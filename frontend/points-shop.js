/*!
 * 积分消费系统 · P0 领域层（纯逻辑，无 UI / 无 DOM 依赖）
 *
 * 设计约束（见 POINTS_SHOP_SPEC.md）：
 *   1. 累计积分 points_<UID>.total 只增不减，本模块只读不写；
 *   2. 消费只写 wallet_<UID>.spent，余额 balance = total − spent 现算；
 *   3. 依赖全部通过 PointsShop.init() 注入，不引用 localStorage / Points / USER_ID 等全局；
 *   4. orderId = UID + ':' + itemId，一次性商品天然幂等。
 *
 * 用法（浏览器，P2 接入时）：
 *   PointsShop.init({
 *     storage: localStorage,
 *     getUid: () => USER_ID,
 *     getTotal: () => Points.getData().total,
 *     calcLevel: (total) => calcLevel(total),
 *     onPurchase: (result) => { syncNow(true); renderShop(); }
 *   });
 *
 * 用法（Node 单测）：
 *   const PointsShop = require('./frontend/points-shop.js');
 *   PointsShop.init({ storage: memoryStorage, getUid: () => 'u1', getTotal: () => 500, ... });
 */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PointsShop = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  var PREFIX = {
    wallet: 'wallet_',
    inv: 'inv_',
    ledger: 'ledger_',
    voucher: 'voucher_'
  };

  var cfg = null;

  // 商品稀有度由价格派生，避免手工维护不一致（规格 3.2）
  function rarityOfPrice(price, category) {
    if (category === 'voucher' || price >= 400) return 'legendary';
    if (price >= 240) return 'epic';
    if (price >= 200) return 'rare';
    return 'common';
  }

  // 12 款数字装扮（一次性解锁）。字形均为原创几何/emoji，不使用受版权保护的形象。
  var CATALOG_RAW = [
    { id: 'avatar_pixel',   name: '像素方块探险',   category: 'avatar', price: 200, glyph: '🟩', needLevel: 1, desc: '像素边框头像 + 草地主题', meta: { audience: 'boy' } },
    { id: 'avatar_space',   name: '星际探险家',     category: 'avatar', price: 220, glyph: '🚀', needLevel: 1, desc: '星空动态头像框 + 深蓝主题', meta: { audience: 'boy' } },
    { id: 'avatar_dino',    name: '恐龙考古队',     category: 'avatar', price: 180, glyph: '🦕', needLevel: 1, desc: '恐龙脚印头像 + 琥珀主题', meta: { audience: 'boy' } },
    { id: 'avatar_hero',    name: '超级英雄训练营', category: 'avatar', price: 240, glyph: '🦸', needLevel: 2, desc: '徽章头像框 + 能量主题', meta: { audience: 'boy' } },
    { id: 'avatar_ocean',   name: '深海探险号',     category: 'avatar', price: 200, glyph: '🐳', needLevel: 1, desc: '气泡头像框 + 海洋主题', meta: { audience: 'boy' } },
    { id: 'avatar_racer',   name: '极速赛车场',     category: 'avatar', price: 220, glyph: '🏎️', needLevel: 2, desc: '赛车头盔头像 + 赛道主题', meta: { audience: 'boy' } },
    { id: 'avatar_unicorn', name: '彩虹独角兽魔法', category: 'avatar', price: 220, glyph: '🦄', needLevel: 2, desc: '彩虹鬃毛头像框 + 魔法主题', meta: { audience: 'girl' } },
    { id: 'avatar_ice',     name: '冰雪城堡',       category: 'avatar', price: 200, glyph: '❄️', needLevel: 1, desc: '冰晶头像框 + 冰雪主题', meta: { audience: 'girl' } },
    { id: 'avatar_garden',  name: '花园精灵',       category: 'avatar', price: 180, glyph: '🌸', needLevel: 1, desc: '花环头像框 + 花园主题', meta: { audience: 'girl' } },
    { id: 'avatar_bakery',  name: '甜点烘焙屋',     category: 'avatar', price: 180, glyph: '🧁', needLevel: 1, desc: '奶油头像框 + 甜点主题', meta: { audience: 'girl' } },
    { id: 'avatar_star',    name: '星光舞会',       category: 'avatar', price: 240, glyph: '🌟', needLevel: 2, desc: '星光头像框 + 舞会主题', meta: { audience: 'girl' } },
    { id: 'avatar_forest',  name: '森林小动物',     category: 'avatar', price: 200, glyph: '🦌', needLevel: 1, desc: '小鹿头像框 + 森林主题', meta: { audience: 'girl' } }
  ];
  var CATALOG = CATALOG_RAW.map(function (item) {
    var copy = {};
    for (var k in item) if (Object.prototype.hasOwnProperty.call(item, k)) copy[k] = item[k];
    copy.rarity = rarityOfPrice(copy.price, copy.category);
    copy.slot = 'avatar';
    return copy;
  });

  var deviceId = null;
  function getDeviceId() {
    if (deviceId) return deviceId;
    try {
      deviceId = cfg.storage.getItem('shop_device_id');
    } catch (e) {}
    if (!deviceId) {
      deviceId = 'd_' + Math.random().toString(36).slice(2, 10);
      try { cfg.storage.setItem('shop_device_id', deviceId); } catch (e) {}
    }
    return deviceId;
  }

  function assertReady() {
    if (!cfg) throw new Error('PointsShop: 请先调用 init()');
    if (!cfg.storage || typeof cfg.storage.getItem !== 'function' || typeof cfg.storage.setItem !== 'function') {
      throw new Error('PointsShop: storage 必须实现 getItem/setItem');
    }
    if (typeof cfg.getUid !== 'function') throw new Error('PointsShop: 缺少 getUid');
    if (typeof cfg.getTotal !== 'function') throw new Error('PointsShop: 缺少 getTotal');
  }

  function uid() { return String(cfg.getUid() || 'anonymous'); }
  function key(prefix) { return prefix + uid(); }

  function readJSON(k, fallback) {
    var raw;
    try { raw = cfg.storage.getItem(k); } catch (e) { return fallback; }
    if (raw == null || raw === '') return fallback;
    try {
      var v = JSON.parse(raw);
      return (v == null) ? fallback : v;
    } catch (e) {
      return fallback;
    }
  }

  function writeJSON(k, value) {
    cfg.storage.setItem(k, JSON.stringify(value));
  }

  function restoreRaw(k, raw) {
    try {
      if (raw == null) cfg.storage.removeItem(k);
      else cfg.storage.setItem(k, raw);
    } catch (e) {}
  }

  function nonNegativeNumber(v) {
    var n = Number(v);
    return (isFinite(n) && n > 0) ? n : 0;
  }

  function nowISO() {
    try { return cfg.now(); } catch (e) { return new Date(); }
  }

  // ---------- Wallet：只读 total，只写 spent ----------
  function getTotal() { return nonNegativeNumber(cfg.getTotal()); }

  function getSpent() {
    var w = readJSON(key(PREFIX.wallet), {});
    if (!w || typeof w !== 'object' || Array.isArray(w)) return 0;
    return nonNegativeNumber(w.spent);
  }

  function balance() {
    var b = getTotal() - getSpent();
    return b > 0 ? b : 0;
  }

  function canAfford(price) { return balance() >= nonNegativeNumber(price); }

  // ---------- Catalog ----------
  function catalogGet(id) {
    for (var i = 0; i < CATALOG.length; i++) {
      if (CATALOG[i].id === id) return CATALOG[i];
    }
    return null;
  }

  function catalogList(category) {
    if (!category || category === 'all') return CATALOG.slice();
    return CATALOG.filter(function (it) {
      return it.category === category || it.rarity === category;
    });
  }

  // ---------- Ledger ----------
  function ledgerAll() {
    var arr = readJSON(key(PREFIX.ledger), []);
    return Array.isArray(arr) ? arr : [];
  }

  function ledgerHas(orderId) {
    var arr = ledgerAll();
    for (var i = 0; i < arr.length; i++) {
      if (arr[i] && arr[i].orderId === orderId) return true;
    }
    return false;
  }

  function ledgerAppend(entry) {
    var arr = ledgerAll();
    arr.push(entry);
    writeJSON(key(PREFIX.ledger), arr);
  }

  // ---------- Inventory ----------
  function invGet() {
    var v = readJSON(key(PREFIX.inv), {});
    if (!v || typeof v !== 'object' || Array.isArray(v)) v = {};
    if (!v.owned || typeof v.owned !== 'object' || Array.isArray(v.owned)) v.owned = {};
    if (!v.equipped || typeof v.equipped !== 'object' || Array.isArray(v.equipped)) v.equipped = {};
    return v;
  }

  function invOwns(id) {
    return Object.prototype.hasOwnProperty.call(invGet().owned, id);
  }

  function invGrant(id, ts) {
    var inv = invGet();
    if (!Object.prototype.hasOwnProperty.call(inv.owned, id)) {
      inv.owned[id] = ts || nowISO();
      inv.updatedAt = inv.owned[id];
      writeJSON(key(PREFIX.inv), inv);
    }
    return inv;
  }

  function invEquip(slot, id) {
    var inv = invGet();
    if (!Object.prototype.hasOwnProperty.call(inv.owned, id)) return false;
    inv.equipped[slot] = id;
    inv.updatedAt = nowISO();
    writeJSON(key(PREFIX.inv), inv);
    return true;
  }

  function invEquipped(slot) { return invGet().equipped[slot] || null; }

  // ---------- Store：唯一写接口，事务封装 ----------
  function fail(reason) {
    return { ok: false, reason: reason, balance: balance() };
  }

  function checkout(itemId) {
    assertReady();
    var item = catalogGet(itemId);
    if (!item) return fail('not_found');

    var level = nonNegativeNumber(cfg.calcLevel ? cfg.calcLevel(getTotal()) : 1) || 1;
    if (level < nonNegativeNumber(item.needLevel)) return fail('low_level');

    var orderId = uid() + ':' + itemId;
    if (invOwns(itemId) || ledgerHas(orderId)) return fail('owned');
    if (!canAfford(item.price)) return fail('insufficient');

    var kWallet = key(PREFIX.wallet);
    var kInv = key(PREFIX.inv);
    var kLedger = key(PREFIX.ledger);
    var snap = {
      wallet: cfg.storage.getItem(kWallet),
      inv: cfg.storage.getItem(kInv),
      ledger: cfg.storage.getItem(kLedger)
    };

    var ts = (function () {
      var d = nowISO();
      return d instanceof Date ? d.toISOString() : String(d);
    })();
    var entry = {
      orderId: orderId,
      itemId: itemId,
      amount: item.price,
      ts: ts,
      deviceId: getDeviceId()
    };

    try {
      // 写 1：累计已花（绝不写 points_<UID>）
      var w = readJSON(kWallet, {});
      if (!w || typeof w !== 'object' || Array.isArray(w)) w = {};
      w.spent = getSpent() + item.price;
      w.updatedAt = ts;
      writeJSON(kWallet, w);

      // 写 2：背包（拥有 + 槽位为空时自动装备）
      var inv = invGet();
      inv.owned[itemId] = ts;
      inv.updatedAt = ts;
      if (item.slot && !inv.equipped[item.slot]) inv.equipped[item.slot] = itemId;
      writeJSON(kInv, inv);

      // 写 3：流水（orderId 幂等）
      ledgerAppend(entry);
    } catch (e) {
      restoreRaw(kWallet, snap.wallet);
      restoreRaw(kInv, snap.inv);
      restoreRaw(kLedger, snap.ledger);
      return { ok: false, reason: 'error', balance: balance(), error: String(e && e.message || e) };
    }

    var result = {
      ok: true,
      reason: 'ok',
      balance: balance(),
      orderId: orderId,
      itemId: itemId,
      entry: entry
    };
    // 同步/UI 由宿主注入；回调异常不影响已完成的事务
    if (typeof cfg.onPurchase === 'function') {
      try { cfg.onPurchase(result); } catch (e) { /* noop */ }
    }
    return result;
  }

  function getState() {
    if (!cfg) return null;
    var inv = invGet();
    return {
      uid: uid(),
      total: getTotal(),
      spent: getSpent(),
      balance: balance(),
      owned: Object.keys(inv.owned),
      equipped: inv.equipped,
      ledgerCount: ledgerAll().length
    };
  }

  return {
    init: function (options) {
      cfg = options || {};
      deviceId = null;
      assertReady();
      return this;
    },
    isReady: function () { return !!cfg; },
    Wallet: {
      balance: balance, getSpent: getSpent, getTotal: getTotal, canAfford: canAfford
    },
    Catalog: { get: catalogGet, list: catalogList, rarityOfPrice: rarityOfPrice },
    Ledger: { all: ledgerAll, has: ledgerHas, append: ledgerAppend },
    Inventory: {
      get: invGet, owns: invOwns, grant: invGrant,
      equip: invEquip, equipped: invEquipped
    },
    Store: { checkout: checkout },
    getState: getState,
    PREFIX: PREFIX
  };
});
