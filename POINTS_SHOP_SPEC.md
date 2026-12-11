# 积分消费系统 · 实施规格 v1.0

> 状态：**规格已确认**（UI 风格 B · 游戏化徽章，配色已于 v332 改为与应用一致的蓝紫渐变白底风）；**P0 已实现**（43 断言）；**P1 已实现**（白名单 + 导入合并，16 断言）；**P2 已实现**（商城 UI，44 断言）；**视觉风格对齐已实现**（v332，40 断言）；**P3 头像换装已实现**（v336，顶栏头像换装 + 商城卡预览，24+26 断言）；**头像插画化已实现**（v355，四系16款豆包风 WebP 插画 + 系列色系统一 + 同系列同一角色成长递进（等级差异）+ SW 预缓存，97+76+100 断言）；P4 待实施。主题清单、定价、UI 风格均已锁定。**头像等级分档（v358 / BUG-SHOP-012 / TC-076）**：20 款头像 `needLevel` 按价格/稀有度分到 Lv.1~7，180 分 5 款为菜鸟专属、200→2、220→3、240→4、400 传说 2/2/1 到 Lv.5/6/7；等级不足显示「需要 Lv.X」且 checkout 返回 low_level，价格/id/系列/stage 全部保留。**筛选区整洁化（v358 / BUG-SHOP-013 / TC-077）**：筛选只保留一行系列 tab（全部/萌物/校园/科技/竞技/女孩，一个系列一个 tab），类型/稀有度两行及其状态函数移除，列表固定取 `avatar` 类只按系列过滤；卡片不重复标系列、引导区压成一行。
> 目标：在不影响任何现有功能的前提下，新增「一次性解锁商城 + 余额不足学习引导」。
> 关联：回归入口 `LOGIN_CLOUDSYNC_TEST_CASES.md`、回归脚本 `tests/regression/`。

---

## 一、现状核查结论（架构硬约束）

以下均来自对 `frontend/index.html` 的实际代码核查，是设计的不可违背前提：

| 现状 | 约束 |
|---|---|
| `Points.earn()` 只增 `points_<UID>.total` | 消费**不得**修改 `total`，否则等级/XP 回退 |
| `calcLevel(total)` 与云端 `player_profile.xp = total` | 等级与 XP 必须继续读 `total` |
| 云同步 `_syncKeys()` 是**前缀白名单**，`collectLocal()` 全量快照、`syncNow()` 指纹判向（本机变化优先） | 新键必须用新前缀并纳入白名单，走同一快照管道 |
| 离线导入 `importAllData()` 对 `points_` 前缀**取大值合并** | 新键**禁止**用 `points_` 前缀，且必须有独立合并策略 |
| 云同步 `applyRemote()` 是按 logical key 直接覆盖 | 消费记录必须可合并去重，不能被整块覆盖丢失 |
| 装扮渲染点收敛到顶栏头像 `#login-btn`（点击仍进登录页），积分页不再单独展示 | 通过 `updateTopAvatar()` 把装备形象渲染到顶栏，商城余额卡保留预览 |
| 积分详情是"借用 learn 视图"的弹窗，靠 `_pointsPrevSub` 恢复子视图 | 商城应做**独立 view**，禁止复用该脆弱机制 |

---

## 二、核心设计：累计积分与可消费余额分离

```
累计积分 total  = points_<UID>.total     （现有字段，只增不减，等级/XP/展示照旧）
累计已花 spent  = wallet_<UID>.spent     （新字段，只增不减）
可用余额 balance = total − spent         （消费唯一扣减对象，现算不落库）
```

**不变式**：`earn` 从不写 `spent`，`checkout` 从不写 `total`。两条链路物理隔离，从机制上保证零回归。

- 老用户首次进入：`wallet.spent` 不存在 → 视为 0，余额 = 全部累计积分（历史积分可正常消费）。
- 余额展示：积分详情页新增"可用余额"一行；顶栏 🏆 仍显示 `total`（累计值，不变）。

---

## 三、数据模型

### 3.1 新增 localStorage 键（全部带 `<UID>` 后缀，走现有同步管道）

| 键 | 结构 | 说明 |
|---|---|---|
| `wallet_<UID>` | `{ spent: 0, updatedAt: ISO }` | 累计已花；平衡由 total−spent 现算 |
| `inv_<UID>` | `{ owned: {itemId: ts}, equipped: {avatar:itemId, theme:itemId} }` | 已购与已装备 |
| `ledger_<UID>` | `[{ orderId, itemId, amount, ts, deviceId }]` | 消费流水，幂等去重依据 |
| `voucher_<UID>` | `{ list: [{id, state, ts, usedAt}] }` | 现实券（P4），state 待核销/已核销 |

### 3.2 商品目录 catalog（静态常量，随版本发布，不同步）

```js
{
  id: 'avatar_pixel',
  name: '像素方块探险',
  category: 'avatar' | 'theme' | 'voucher',   // 头像框 / 主题皮肤 / 现实奖励券
  price: 200,
  glyph: 'CSS/SVG 图形标识',                   // 无障碍/回归兜底，不使用受版权保护的形象
  art: 'avatars/<id>.webp',                    // v343 起头像类商品使用豆包风插画资源
  needLevel: 1,                                // 等级门槛（默认 1）
  desc: '像素边框头像 + 草地主题',
  rarity: 'common' | 'rare' | 'epic' | 'legendary',  // 风格B：稀有度，按价格映射见 3.3
  meta: { audience: 'boy' | 'girl' | 'all' }   // 仅作展示分组，不限制购买
}
```

**稀有度映射规则**（由价格派生，无需手工维护）：`180 → common`、`200~220 → rare`、`240 → epic`、现实券 `≥400 → legendary`。普通(灰)/稀有(蓝)/史诗(紫)/传说(琥珀)，卡片用左边框色 + 文字标签双通道呈现。

### 3.3 商品清单（已锁定）

**数字装扮 · 头像框/主题（一次性解锁）**

| id | 名称 | 价格 | 灵感（致敬不照搬） | 分组 |
|---|---|---|---|---|
| avatar_pixel | 像素方块探险 | 200 | 方块世界 | boy |
| avatar_space | 星际探险家 | 220 | 火箭星球 | boy |
| avatar_dino | 恐龙考古队 | 180 | 恐龙化石 | boy |
| avatar_hero | 超级英雄训练营 | 240 | 原创英雄 | boy |
| avatar_ocean | 深海探险号 | 200 | 潜鲸藏宝 | boy |
| avatar_racer | 极速赛车场 | 220 | 原创赛车 | boy |
| avatar_unicorn | 彩虹独角兽魔法 | 220 | 彩虹鬃毛 | girl |
| avatar_ice | 冰雪城堡 | 200 | 冰晶王冠 | girl |
| avatar_garden | 花园精灵 | 180 | 花环蝴蝶 | girl |
| avatar_bakery | 甜点烘焙屋 | 180 | 奶油甜点 | girl |
| avatar_star | 星光舞会 | 240 | 星光礼服 | girl |
| avatar_forest | 森林小动物 | 200 | 小鹿蘑菇 | girl |

**现实奖励券（P4，一次性解锁 + 家长核销）**

| 类别 | 券种 | 价格 |
|---|---|---|
| 外出集会 | 公园野餐券 / 动物园探索券 / 科技馆之旅券 / 好友聚会券 | 500 / 600 / 700 / 800 |
| 买书机会 | 自选英文绘本券 / 书店寻宝券 | 400 / 600 |
| 爸妈陪着做 | 搭积木券 / 烘焙券 / 电影夜券 / 骑车探险券 / 睡前故事加时券 | 300 / 300 / 400 / 500 / 300 |

---

## 四、模块与 API（纯逻辑，可脚本单测）

| 模块 | API | 职责 |
|---|---|---|
| Wallet | `balance()`, `getSpent()`, `canAfford(price)` | 余额计算；**不提供 charge 写 total** |
| Catalog | `get(id)`, `list(category)` | 商品查询、门槛校验 |
| Ledger | `all()`, `has(orderId)`, `append(entry)` | 流水；orderId 唯一 |
| Inventory | `owns(id)`, `grant(id)`, `equip(slot,id)`, `equipped(slot)` | 拥有/装备 |
| Store | `checkout(id)` → `{ok, reason, balance}` | 唯一写接口，事务封装 |

`checkout.reason` 枚举：`ok` / `not_found` / `low_level` / `owned` / `insufficient` / `error`。

---

## 五、消费事务 `checkout(itemId)`

1. `catalog.get(id)` → 不存在 `not_found`；`calcLevel(total) < needLevel` → `low_level`。
2. 一次性商品：`inv.owns(id)` → `owned`（不重复扣）。
3. `wallet.balance() < price` → `insufficient`（触发引导 UI，不写任何数据）。
4. 生成 `orderId = USER_ID + ':' + itemId`（一次性，确定性 → 天然幂等）。
5. 内存快照 → 依次写：`spent += price` → `inv.owned[id] = ts` → `ledger.append(entry)` → 自动装备（若槽位空）。
6. 写回 localStorage（异常时回滚内存快照）→ `syncNow(true)` → 广播 `purchase` 事件刷新 UI → 解锁动画。

**原子性**：三步写入在同一同步代码块完成；`ledger.has(orderId)` 在任何入口二次防重。

---

## 六、同步与离线导入合并（最高风险区）

### 6.1 云同步
- `_syncKeys()` 增加前缀 `wallet_`、`inv_`、`ledger_`、`voucher_`。
- 复用 `player_state` 全量快照与指纹判向，**不改云端表结构**。
- 消费属本机变化 → `localHash ≠ meta.hash` → 走 push，符合"本机优先"。

### 6.2 离线导入（`importAllData`）
- 新前缀**禁止**进入 `points_` 取大值分支。
- 专用合并：
  - `ledger`：按 `orderId` 并集去重；
  - `wallet.spent`：**由合并后的 ledger 重算**（`Σamount`），不取大值；
  - `inv.owned`：并集；`inv.equipped`：取 `updatedAt` 新者；
  - `voucher`：按 id 并集，state 取"已核销"优先。

### 6.3 跨设备最终一致
- 两台设备离线各自购买同款一次性商品 → 以 `inv.owned` 去重，可能产生重复扣减；
- 缓解：`checkout` 前强制一次静默 `syncNow(true)`，压缩并发窗口；前端方案无法做到强一致，文档如实说明。

---

## 七、余额不足引导（已锁定）

- 文案："再攒 N 分就能解锁" + 进度条 `balance/price`，**禁用**"积分不足"字样。
- 路径来自 `Points.RULES`，按差额性价比动态排序，点击直达对应学习模块。
- 露出 streak 强化坚持感；解锁时全屏庆祝动画 + 即时换装。
- 该组件不写任何新数据，零架构负担。

---

## 八、UI 设计（已确认：风格 B · 游戏化徽章）

> 用户于 2026-12-10 确认采用风格 B。视觉语言：等级 · 稀有度 · 进度感；目标是最强收集欲与成就感。

### 8.1 视觉规范

| 元素 | 规格 |
|---|---|
| 整体基调 | 游戏背包/成就墙质感；卡片 10px 圆角、0.5px 边框；稀有度靠左边框色 + 标签区分（不只靠颜色） |
| 余额条 | 顶部卡片：左「积分商城」标题，右「N 分」；下方一行 `Lv.N 称号 · 距下一级还差 X 分` + 等级进度条 |
| 稀有度体系 | 普通(灰) / 稀有(蓝) / 史诗(紫) / 传说(琥珀)；每商品在 catalog 增 `rarity` 字段，卡片左边框色 + 文字标签双通道呈现 |
| 分类 tab | `全部 / 稀有 / 史诗 / 传说`（按稀有度筛选），另设 `头像 / 主题 / 奖励券` 类型切换 |
| 商品卡 | 横向行卡：左方形图标(40px) + 中(名称 + `稀有度 · 价格`) + 右操作区；不可购买时整卡半透明 |
| 商品状态 | 未解锁(价格+「兑换」) / 余额不足(差额进度条+「去赚取」) / 已拥有(「装备」/「切换」) / 装备中(高亮标记) |
| 解锁反馈 | 徽章翻转动效 + 全屏庆祝 + 即时换装；等级达标解锁的商品打「新」角标 |

### 8.2 信息架构

```
顶栏 🏆 total（累计，不变） · 商城入口（积分详情内 + 首页模块卡）
商城页：等级/余额条(balance) → 类型 tab + 稀有度筛选 → 商品行卡 → 商品卡(图标/名称/稀有度/价格/状态)
商品卡状态：未解锁(价格+兑换) / 余额不足(差额进度+引导) / 已拥有(装备/切换) / 装备中
积分详情页：新增「可用余额 balance」一行 + 「去商城」按钮
```

### 挂载点（不碰现有脆弱机制）
- 新建独立 `view-shop` 视图，与 `view-login`/`view-settings` 平级；不复用积分弹窗的子视图恢复逻辑。
- 入口一：积分详情 `area.innerHTML` 中导出/导入按钮行上方加「🏬 逛商城」。
- 入口二（可选）：首页模块网格加一张商城卡，复用 `.module-card` 样式。
- 返回：独立视图用现有 `switchView(_pointsPrevView)` 语义回到来源。

---

## 九、分阶段实施（每阶段独立可验证）

| 阶段 | 范围 | 验收 |
|---|---|---|
| ✅ P0（已实现） | 数据层 + 四模块 API（纯逻辑，无 UI）→ `frontend/points-shop.js` | 脚本单测 43 断言全 PASS：earn 不写 spent、checkout 不写 total、幂等、余额公式、回滚（TC-040~044） |
| ✅ P1（已实现） | 同步白名单 + 导入合并策略 → `index.html` 双份 | `tests/regression/verify_shop_sync_p1.js` 16 断言全 PASS：四键入白名单、`shop_device_id` 不同步、ledger 去重、spent 由流水重算、points 不回滚、inv/voucher 合并、损坏数据容错（TC-046~048） |
| ✅ P2（已实现） | 商城 UI + 商品卡 + 余额引导 → `index.html` 双份 | `tests/regression/verify_shop_ui_p2.js` 43 断言全 PASS：独立 view-shop、两处入口、等级/余额条、稀有度双通道、四种商品状态、再攒 N 分引导（禁用“积分不足”）、兑换/装备/庆祝/静默同步闭环（TC-049~052） |
| ✅ 缓存强制更新（v330，已实现） | 启动自检 + 注销旧 SW + 清 HTML 缓存 + 带版本号重载 → `index.html` 双份 | `tests/regression/verify_cache_buster.js` 15 断言全 PASS：BUG-CACHE-001（清缓存后仍看旧页面），每版只清一次、保留音频缓存、SW 注册透传 sharecode（TC-053） |
| ✅ 桌面 PWA 版本修复（v331，已实现） | 版本号内嵌 meta + 自愈消除死锁 + 清除缓存真注销 SW → `index.html` 双份 | `tests/regression/verify_pwa_version_fix.js` 19 断言全 PASS：BUG-CACHE-002（桌面图标版本号卡 v328），版本号不依赖 sw.js fetch、内嵌版本!=标记即清理、clearAppCache 强制更新、保留音频（TC-054） |
| ✅ 商城视觉风格对齐（v332，已实现） | 商城配色统一到应用蓝紫渐变白底 → `index.html` 双份 | `tests/regression/verify_shop_theme.js` 40 断言全 PASS：BUG-UI-001（紫橙游戏化配色突兀），无橙金跳色、余额卡/tab/按钮/差额条/角标/庆祝统一 `#4f9fff→#6c63ff`、16px 白底卡、稀有度蓝紫递进且 CSS/JS 同步、入口卡应用蓝紫（TC-055） |
| P2 | 商城 UI + 商品卡 + 余额引导 | CDP：购买流程、装备切换、引导跳转、无 JS 报错 |
| ✅ P3（已实现，v336；插画化 v358；色系统一 v344） | 头像换装：`getEquippedAvatar()`/`renderAvatarHtml()`/`updateTopAvatar()` 抽象 → `index.html` 双份；顶栏头像显示装备形象，商城余额卡保留预览、积分页移除预览；v343 全量替换为豆包风插画 WebP | `tests/regression/verify_avatar_p3.js` 24 + `verify_top_avatar.js` 26 + `verify_avatar_art_assets.js` 97 断言全 PASS：BUG-SHOP-006/008、BUG-AVATAR-003，默认态/装扮渲染/插画 img/稀有度渐变边框/glyph 兜底/刷新保持/异常回退/顶栏换装即时刷新（TC-058、TC-060、TC-067） |
| P4 | 现实券 + 家长 PIN 核销 | CDP：券状态流转、PIN 校验 |

---

## 十、测试与回归沉淀（用户强制约定）

- 每阶段实现后，把本阶段修复/改动的问题补入 `LOGIN_CLOUDSYNC_TEST_CASES.md`：
  - 新增 Bug 分类索引项（如 `SHOP-001`）；
  - 新增 `BUG-SHOP-***` 行映射到用例；
  - 用例从 `TC-040` 起顺延，保持编号连续无缺口；
  - 发布前清单增加"消费/同步/导入/换装"勾选项与禁止事项（禁止改 total、禁止用 points_ 前缀）。
- 核心脚本入 `tests/regression/`，参照现有 README 约定。

---

## 十一、待确认

1. ~~UI 风格~~ ✅ 已确认风格 B（游戏化徽章），见第八节。
2. 现实券家长核销的 PIN 形式（数字 PIN / 简单算术题）在 P4 前确定。
3. ~~是否立即进入 P0 实施~~ ✅ 已完成（2026-12-10，43 断言通过，见 TC-040~044）。
