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

  // 五系 20 款头像（一次性解锁）。字形均为原创 emoji，不使用受版权保护的形象。
  // BUG-SHOP-012 / TC-076：头像与等级挂钩——needLevel 按价格/稀有度分到 Lv.1~7；最低 180 分 5 款为菜鸟专属，价格与 id 全部保留。
  // series: cute(萌物) / school(校园) / tech(科技) / hero(竞技)；stage: 1普通 2稀有 3史诗 4传说。
  var CATALOG_RAW = [
    // ---- 萌物升级系（蛋仔感，新手到高等级基础体系）----
    { id: 'avatar_dino',    name: '蛋仔·初心',     category: 'avatar', price: 180, glyph: '🥚', needLevel: 1, desc: '圆滚滚蛋仔，成长第一课',   series: 'cute',   stage: 1, meta: { audience: 'all' } },
    { id: 'avatar_garden',  name: '蛋仔·小花',     category: 'avatar', price: 180, glyph: '🐣', needLevel: 1, desc: '破壳小花蛋，元气满满',     series: 'cute',   stage: 2, meta: { audience: 'girl' } },
    { id: 'avatar_bakery',  name: '蛋仔·学士',     category: 'avatar', price: 180, glyph: '🎓', needLevel: 1, desc: '戴学士帽的蛋仔，毕业啦',   series: 'cute',   stage: 3, meta: { audience: 'all' } },
    { id: 'avatar_cute_4',  name: '蛋仔·皇冠',     category: 'avatar', price: 400, glyph: '👑', needLevel: 5, desc: '金冠蛋仔，萌物之王',       series: 'cute',   stage: 4, meta: { audience: 'all' } },
    // ---- 校园学习系（贴合学习软件，识别"学习成长"）----
    { id: 'avatar_pixel',   name: '校园·铅笔',     category: 'avatar', price: 200, glyph: '✏️', needLevel: 2, desc: '铅笔学徒，认真写字',       series: 'school', stage: 1, meta: { audience: 'boy' } },
    { id: 'avatar_ice',     name: '校园·书包',     category: 'avatar', price: 200, glyph: '🎒', needLevel: 2, desc: '背着书包上学堂',           series: 'school', stage: 2, meta: { audience: 'all' } },
    { id: 'avatar_star',    name: '校园·博士',     category: 'avatar', price: 240, glyph: '🎓', needLevel: 4, desc: '博士帽小状元，学识满满',   series: 'school', stage: 3, meta: { audience: 'all' } },
    { id: 'avatar_school_4',name: '校园·金牌',     category: 'avatar', price: 400, glyph: '🏅', needLevel: 5, desc: '金牌学霸，校园之星',       series: 'school', stage: 4, meta: { audience: 'all' } },
    // ---- 科技闯关系（游戏升级感，适合高等级/会员）----
    { id: 'avatar_ocean',   name: '科技·机器人',   category: 'avatar', price: 200, glyph: '🤖', needLevel: 2, desc: '机器人新兵，启动',         series: 'tech',   stage: 1, meta: { audience: 'boy' } },
    { id: 'avatar_space',   name: '科技·飞行员',   category: 'avatar', price: 220, glyph: '🚀', needLevel: 3, desc: '星际飞行员，冲出地球',     series: 'tech',   stage: 2, meta: { audience: 'boy' } },
    { id: 'avatar_racer',   name: '科技·机甲',     category: 'avatar', price: 220, glyph: '🛰️', needLevel: 3, desc: '机甲小队长，Mission Ready', series: 'tech', stage: 3, meta: { audience: 'boy' } },
    { id: 'avatar_tech_4',  name: '科技·银河',     category: 'avatar', price: 400, glyph: '🌌', needLevel: 6, desc: '银河舰长，探索宇宙',       series: 'tech',   stage: 4, meta: { audience: 'all' } },
    // ---- 竞技英雄系（热血成就，适合排行/挑战等级）----
    { id: 'avatar_unicorn', name: '竞技·见习',     category: 'avatar', price: 220, glyph: '⚔️', needLevel: 3, desc: '见习小勇士，初次上场',     series: 'hero',   stage: 1, meta: { audience: 'boy' } },
    { id: 'avatar_hero',    name: '竞技·卫士',     category: 'avatar', price: 240, glyph: '🛡️', needLevel: 4, desc: '盾牌小卫士，守护队友',     series: 'hero',   stage: 2, meta: { audience: 'boy' } },
    { id: 'avatar_forest',  name: '竞技·冠军',     category: 'avatar', price: 200, glyph: '🏆', needLevel: 2, desc: '竞技小冠军，勇夺第一',     series: 'hero',   stage: 3, meta: { audience: 'all' } },
    { id: 'avatar_hero_4',  name: '竞技·传说',     category: 'avatar', price: 400, glyph: '🔥', needLevel: 7, desc: '传说小勇者，热血不灭',     series: 'hero',   stage: 4, meta: { audience: 'boy' } },
    // ---- 女孩成长系（参考图女孩形象，四阶成长）----
    { id: 'avatar_girl_1',  name: '女孩·初心',     category: 'avatar', price: 180, glyph: '🎀', needLevel: 1, desc: '蝴蝶结女孩，元气上学',     series: 'girl',   stage: 1, meta: { audience: 'girl' } },
    { id: 'avatar_girl_2',  name: '女孩·徽章',     category: 'avatar', price: 180, glyph: '💗', needLevel: 1, desc: '戴上荣誉徽章，越来越棒',   series: 'girl',   stage: 2, meta: { audience: 'girl' } },
    { id: 'avatar_girl_3',  name: '女孩·学士',     category: 'avatar', price: 240, glyph: '📚', needLevel: 4, desc: '学位披风小才女，学识满满', series: 'girl',   stage: 3, meta: { audience: 'girl' } },
    { id: 'avatar_girl_4',  name: '女孩·皇冠',     category: 'avatar', price: 400, glyph: '👑', needLevel: 6, desc: '金冠奖杯女孩，闪亮之星',     series: 'girl',   stage: 4, meta: { audience: 'girl' } }
  ];
  var CATALOG = CATALOG_RAW.map(function (item) {
    var copy = {};
    for (var k in item) if (Object.prototype.hasOwnProperty.call(item, k)) copy[k] = item[k];
    copy.rarity = rarityOfPrice(copy.price, copy.category);
    copy.slot = 'avatar';
    if (copy.category === 'avatar') copy.art = 'avatars/' + copy.id + '.webp';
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
