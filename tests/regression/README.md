# 回归验证脚本库

本目录收录英语学习小助手的核心 CDP 回归验证脚本，与 `LOGIN_CLOUDSYNC_TEST_CASES.md` 中的用例一一对应。脚本从临时工作区迁入仓库，避免清理工作区后丢失。

## 运行前置条件

脚本通过 Chrome DevTools Protocol 驱动浏览器，需要准备三件事：

1. **Chrome 开启调试端口**：启动参数加 `--remote-debugging-port=9222`，并确认 `http://127.0.0.1:9222/json/version` 可访问。
2. **Python 依赖**：`py -3` 环境安装 `websocket-client`（`pip install websocket-client`）。
3. **本地静态服务器**（仅本地 URL 类脚本需要）：在仓库根目录执行：
   - `py -3 -m http.server 8765 --bind 127.0.0.1 --directory frontend`（登录类脚本用）
   - `py -3 -m http.server 8766 --bind 127.0.0.1 --directory docs`（首屏类脚本用；也可用命令行参数传入 URL）

线上 URL 类脚本无需本地服务器，直接访问 GitHub Pages 与 WorkBuddy 站点。

## 脚本清单与用例映射

| 脚本 | 覆盖用例 | 前置 | 说明 |
|---|---|---|---|
| `cdp_login_fix_verify.py` | TC-004~007 | CDP + 8765 | mock 网络失败重试、业务错误、域名拦截 |
| `verify_login_regression.py` | TC-001/002/003/008/014 | CDP + 网络 | 线上 GH Pages 拦截、云站点登录入口、黑名单错误 |
| `verify_login_tc002_003b.py` | TC-002/003 | CDP + 网络 | 点头像跳转云站点、获取验证码不请求云端 |
| `cdp_login_home_verify.py` | TC-019 | CDP + 8765 | 登录成功跳首页、`loginReturnView` 重置 |
| `cdp_settings_login_removed_verify.py` | TC-020 | CDP + 8765 | 设置页无登录内容、顶栏头像保留 |
| `cdp_otp_ttl_verify2.py` | TC-021~023 | CDP + 8765 | 验证码 5 分钟有效期、手机号匹配 |
| `cdp_rate_limit_cooldown_verify.py` | TC-024~026 | CDP + 8765 | 限流中文提示、60 秒冷却、render 重绘保持 |
| `cdp_login_align_verify.py` | TC-009/010/027/028 | CDP + 8765 | 输入框/按钮 96px 对齐、轻量返回按钮 |
| `cdp_autologin_verify.py` | TC-016~018 | CDP + 8765 | 无感知跳转、autologin 参数落地与清理 |
| `verify_avatar_girl_series.js` | TC-071 | 无（Node 纯逻辑） | 女孩系完整性验证，30 断言全绿（BUG-AVATAR-011） |
| `verify_login_avatar_removed.js` | TC-072 | 无（Node 纯逻辑） | 静态校验登录页无装饰头像、说明/面板完整、顶栏头像入口未受影响、双份一致与版本 v364；21 断言全绿（BUG-LOGIN-021） |
| `verify_shop_balance_noheader.js` | TC-073 | 无（Node 纯逻辑） | 静态校验商城余额卡无标题/积分行、等级进度与形象预览保留、顶栏标题徽章保留、双份一致与版本 v364；19 断言全绿（BUG-SHOP-009） |
| `verify_shop_level_below_avatar.js` | TC-074 | 无（Node 纯逻辑） | 静态+vm 真实执行 `renderShop()`，校验头像卡→等级说明→进度条顺序、默认 0 分文案与累计分、CSS 首元素布局、双份一致与版本 v364；19 断言全绿（BUG-SHOP-010） |
| `verify_level_titles_mottos.js` | TC-075 | 无（Node 纯逻辑） | 静态+vm 校验 7 名/7 座右铭一一对应、阈值与算法不变、各阈值点等级与座右铭、头像卡座右铭渲染、双份一致与版本 v364；47 断言全绿（BUG-SHOP-011） |
| `verify_avatar_level_gate.js` | TC-076 | 无（Node 纯逻辑） | 加载真实 points-shop.js 校验 20 款头像 needLevel 按价格/稀有度分档 Lv.1~7、180 分 5 款菜鸟专属、等级覆盖 1~7、真实 checkout low_level 门槛、页面「需要 Lv.」提示、双份一致与版本 v364；84 断言全绿（BUG-SHOP-012） |
| `verify_shop_filter_cleanup.js` | TC-077 | 无（Node 纯逻辑） | 静态校验商城筛选区只留一行系列 tab、类型/稀有度 DOM 与状态函数移除、卡片去系列角标、引导压成一行；vm 真实执行 setShopSeries 过滤与卡片渲染、双份一致与版本 v364；30 断言全绿（BUG-SHOP-013） |
| `verify_avatar_enlarge.js` | TC-078 | 无（Node 纯逻辑） | 静态校验商城缩略图 72px/按钮 76px、灯箱 280px、我的形象卡 72px、角标 22px、点击放大功能保持；vm 真实执行 shopCardHtml 确认传入 72px；双份一致与版本 v364；30 断言全绿（BUG-AVATAR-012） |
| `cdp_autologin_nav_verify.py` | TC-017 | CDP + 8765 | 落地自动打开登录页 |
| `cdp_autosync_test2.py` | TC-012 | CDP + 8765 | 自动同步方向正确 |
| `cdp_audio_origin_verify.py` / `cdp_audio_final_verify.py` | TC-035 | CDP + 网络 | 音频分流 AUDIO_ORIGIN 返回 200 |
| `verify_firstpaint_opt.py` | TC-029/030 | CDP + URL 参数 | FCP/DOMContentLoaded 首屏指标 |
| `verify_skeleton_timing.py` | TC-031 | CDP + URL 参数 | 骨架屏出现与消失时机 |
| `verify_firstpaint_function.py` | TC-032/033 | CDP + URL 参数 | 延后脚本后的功能回归 |
| `verify_grades_fastpath.py` | TC-039 | CDP + 8765 | 挂起 toefl.json 验证首屏年级列表不被大文件拖累；v360 起 grades 同步返回 6 个固定年级（参数 1 为 CDP 端口，默认 9222） |
| `verify_shim_function.py` | TC-039 | CDP + 8765 | api-shim 改造后全接口功能回归 |
| `verify_publish_sync.py` | TC-013/036/037 | 无（纯文件） | publish/ 与 docs/ 逐字节一致校验 |
| `verify_points_shop_p0.js` | TC-040~044 | 无（Node 纯逻辑） | 积分消费领域层 43 断言：链路隔离/幂等/余额/异常分支/回滚/损坏数据容错 |
| `verify_new_device_first_login.js` | TC-045 | 无（Node 纯逻辑） | 抽取 `index.html` 真实 `_syncKeys`/`CloudSync` 源码 + mock SDK，验证新设备首次登录 pull/push 方向；9 断言全绿（BUG-SYNC-001 已修复） |
| `verify_shop_sync_p1.js` | TC-046~048 | 无（Node 纯逻辑） | 抽取真实 `_syncKeys`/导入合并代码，验证消费四键白名单、ledger 去重、spent 流水重算、inv/voucher 合并与容错；16 断言全绿 |
| `verify_shop_ui_p2.js` | TC-049~052 | 无（Node 纯逻辑） | 抽取真实 P2 商城代码块 + 最小 DOM 桩，验证独立视图/入口、等级条、四状态、再攒引导、兑换/装备/庆祝/同步闭环；44 断言全绿 |
| `verify_cache_buster.js` | TC-053 | 无（Node 纯逻辑） | 抽取真实自检/SW 注册脚本 + BOM 桩，验证首次进入不清理不重载、旧版升级清理+重载、旧 SW 残留仍重载、每版只清一次、透传 sharecode、双份一致；22 断言全绿（BUG-CACHE-001/PERF-003） |
| `verify_first_open_no_reload.js` | TC-079 | 无（Node 纯逻辑） | 校验 head 预载与骨架 15s 兜底、api-shim 加载零 fetch + load 后空闲预载、grades 同步返回、SW 仅升级通知重载、同版本消息守卫、预缓存瘦身与版本 v364；27 断言全绿（BUG-PERF-003） |
| `verify_external_app_boot.js` | TC-080 | 无（Node 纯逻辑） | 校验主脚本外置并压缩为 app.min.js（392KB、sha1 对齐源码、index gzip<13KB）、styles.css preload 非阻塞、fflate.js defer 在 app.min 之前、四条 defer 顺序、8s 启动挂起兜底、SW 预缓存 app.min.js/styles.css/fflate.js 与 HTML 缓存优先、双份一致纯 LF；69 断言全绿（含 §8 底部导航断言，BUG-PERF-004/005） |
| `verify_weaknet_boot.js` | TC-081 | 无（Node 纯逻辑） | 校验首绘前字节 gzip<6KB、关键内联 CSS<2KB、大 CSS/fflate 外置、最大内联 script<8KB、自愈脚本后置、app.min.js 压缩与 sha1、SW HTML stale-while-revalidate 与预缓存；31 断言全绿（BUG-PERF-005） |
| `verify_external_app_boot.js` §8 | TC-082 | 无（Node 纯逻辑） | 校验底部导航不再用 document.write，app.js/app.min.js 均以 insertAdjacentHTML 追加，4 入口齐全、styles.css 固定定位；防止 defer 后导航消失（BUG-NAV-001） |
| `verify_bottom_nav_runtime.mjs` | TC-083 | 自启 headless Chrome + 内置静态服务（无外部依赖） | 端到端断言底部导航 DOM/固定定位/4 入口/点击高亮/无静默异常；8 断言全绿，反向验证删导航即失败（BUG-NAV-001） |
| `verify_whitescreen_matrix.mjs` | TC-084 | 自启 headless Chrome + 内置静态服务（每场景独立进程，无外部依赖） | 白屏卡点全场景运行时矩阵：10 场景（脚本挂起/失败、极弱网、升级、隐私模式）注入采样器判定首绘后连续空白>1s 即 FAIL；30 断言全绿，实测首绘后白屏窗口一律 0ms（BUG-PERF-006） |
| `verify_nav_hard_timeout.js` | TC-085 | 无（Node 静态 + vm 真实执行 sw.js） | SW 导航硬超时 + 内联兜底壳守卫：静态校验竞速结构与双份字节一致；vm 注入「缓存清空+fetch/preload 双挂起、缓存查询挂起、网络 reject」验证 respondWith 有限时间交出自包含 HTML，缓存命中/网络成功/preload 空值不抢跑；32 断言全绿（BUG-PERF-007） |
| `verify_coldstart_cache_starvation.js` | TC-086 | 无（Node 静态 + vm 真实执行 sw.js） | SW 冷启动慢缓存查询不饿死网络守卫：静态校验两阶段独立超时结构；vm 注入「慢缓存(200ms)+快网络(40ms)」验证返回真实 HTML 而非兜底壳，缓存挂起/网络挂起/缓存命中分支全覆盖；旧共享 timer 代码反向验证必 FAIL；14 断言全绿（BUG-PERF-008） |
| `verify_pwa_version_fix.js` | TC-054 | 无（Node 纯逻辑） | 抽取真实 `loadAppVersion`/自愈/`clearAppCache`/SW 注册脚本，验证版本号内嵌优先、死锁消除、sharecode 兜底、清标记重载；19 断言全绿（BUG-CACHE-002） |
| `verify_shop_theme.js` | TC-055 | 无（Node 纯逻辑） | 抽取真实商城 CSS/稀有度表/入口内联色，验证无橙金跳色、蓝紫渐变统一、稀有度递进、双份一致；40 断言全绿（BUG-UI-001） |
| `verify_points_display.js` | TC-056/057 | 无（Node 纯逻辑） | 徽章/积分详情显示可用余额、总积分/已兑换标注、兑换后刷新、金杯图标统一；22 断言全绿 |
| `verify_avatar_p3.js` | TC-058 | 无（Node 纯逻辑） | 抽取真实 `getEquippedAvatar`/`renderAvatarHtml`，验证默认态/装扮渲染/插画 img/稀有度取色/刷新保持；24 断言全绿 |
| `verify_points_backup_removed.js` | TC-059 | 无（Node 纯逻辑） | 积分页无备份/导入入口，底层同步函数保留供抽取，双份一致；30 断言全绿 |
| `verify_top_avatar.js` | TC-060 | 无（Node 纯逻辑） | 顶栏头像换装插画背景图/稀有度描边、兑换/切页/启动刷新、积分页无预览；26 断言全绿 |
| `verify_version_probe.js` | TC-061 | 无（Node 纯逻辑） | version.json 线上探针、死锁兜底、无 sharecode 补默认值、SW activate 通知重载；22 断言全绿（BUG-CACHE-003） |
| `verify_settings_backup_removed.js` | TC-062 | 无（Node 纯逻辑） | 设置页无「💾 数据备份」分组/备份恢复按钮/建议定期备份文案，关于分组完整、div 平衡、底层函数保留、双份一致与版本 v339；21 断言全绿（BUG-SETTINGS-001） |
| `verify_avatar_stay_in_app.js` | TC-063 | 无（Node 纯逻辑） | `openLogin` 无外跳（location.href/autologin/home）、保留当前页 switchView('login')、历史 autologin 入口兼容、双份一致与版本 v339；18 断言全绿（BUG-PWA-002） |
| `verify_single_entry.js` | TC-064 | 无（Node 纯逻辑） | vm 桩执行顶部跳转：github.io→官方地址+sharecode+参数透传、官方/本地/file 放行、音频 CDN 保留、双份一致与版本 v364；28 断言全绿（BUG-ENTRY-001） |
| `verify_cloud_avatar_sync.js` | TC-065 | 无（Node 纯逻辑） | vm 桩执行 `doApply` 验证落地后刷新顶栏头像、保留积分/指纹刷新，静态校验 `shopEquip` 立即上云、双份一致与版本 v364；12 断言全绿（BUG-AVATAR-001） |
| `verify_avatar_series.js` | TC-066 | 无（Node 纯逻辑） | vm 加载真实 points-shop.js 验证五系20款/旧id价格等级零变化/4传说id/插画 art 字段，静态+vm 验证插画头像框与系列筛选、双份一致与版本 v364；104 断言全绿（BUG-AVATAR-002） |
| `verify_avatar_art_assets.js` | TC-067 | 无（Node 纯逻辑） | 校验 20 张 WebP 资源双份一致、商品 art 字段、商城/顶栏插画渲染、SW 预缓存、双份纯 LF 与版本 v364；117 断言全绿（BUG-AVATAR-003） |
| `verify_avatar_series_palette.py` | TC-068 | 无（Python + PIL） | PIL 采样 20 张 WebP 背景色转 HSV，校验五系色系区间（含女孩粉 330~355°）（萌物浅天蓝 190~210°、暖黄角色配冷蓝背景）、同系列最大色相差<45°、双份资源一致、SW 预缓存与版本 v364；93 断言全绿（BUG-AVATAR-004） |
| `verify_avatar_series_character.py` | TC-069 | 无（Python + PIL + numpy） | 读取 20 张 WebP，脸部区 MAD<0.22 校验同系列同一角色、全图两两 MAD>0.04 校验等级差异可见，双份资源一致、SW 预缓存与版本 v364；123 断言全绿（BUG-AVATAR-005/006） |
| `cdp_autologin_nav_verify.py` / `cdp_autologin_verify.py` | TC-016/063 | CDP + 8765 | 非云域名点击头像不外跳、当前页打开登录页（v339 起） |
| `verify_login_tc002_003b.py` / `verify_login_regression.py` | TC-002/003 | CDP + 9222 | GH 域名点头像 URL 不变、登录页 active、无云端请求 |

## 运行方式

在仓库根目录执行（路径以仓库根为基准）：

```bash
cd tests/regression
py -3 cdp_login_fix_verify.py          # 本地 URL 类：需先起 8765 服务
py -3 verify_login_regression.py       # 线上类：直接访问线上
py -3 verify_firstpaint_opt.py http://127.0.0.1:8766/index.html  # 首屏类：URL 作参数
py -3 verify_publish_sync.py           # 文件校验：无外部依赖
node verify_points_shop_p0.js          # 积分消费 P0：Node 纯逻辑，无 CDP/服务依赖
node verify_new_device_first_login.js  # 换设备首次登录同步方向：Node 纯逻辑（TC-045）
node verify_shop_sync_p1.js            # P1 白名单与导入合并：Node 纯逻辑（TC-046~048）
node verify_shop_ui_p2.js              # P2 商城 UI：Node 纯逻辑（TC-049~052）
node verify_cache_buster.js            # 缓存强制更新：Node 纯逻辑（TC-053）
node verify_first_open_no_reload.js  # 首访免二次重载（TC-079）
node verify_external_app_boot.js     # 外置/压缩与启动兜底（TC-080）
node verify_weaknet_boot.js          # 弱网首绘治理（TC-081）
node verify_bottom_nav_runtime.mjs  # 底部导航端到端守卫（TC-083，自启 Chrome）
node verify_whitescreen_matrix.mjs  # 白屏卡点全场景矩阵（TC-084，自启 Chrome）
node verify_nav_hard_timeout.js     # SW 导航硬超时+内联兜底壳（TC-085，纯 Node）
node verify_coldstart_cache_starvation.js  # SW 冷启动慢缓存不饿死网络（TC-086，纯 Node）
node verify_pwa_version_fix.js         # 桌面 PWA 版本卡旧修复：Node 纯逻辑（TC-054）
node verify_shop_theme.js              # 商城配色一致性：Node 纯逻辑（TC-055）
```

脚本输出中带 `PASS` / `FAIL` 结论或关键指标，详细判定标准见 `LOGIN_CLOUDSYNC_TEST_CASES.md` 对应用例。

## 注意事项

- 部分脚本会操作同一个 CDP 标签页，连续运行前建议先导航到干净页面，避免残留 probe 页影响判定。
- mock 类脚本通过 `Page.addScriptToEvaluateOnNewDocument` 注入假的 `WorkBuddyCloud`，不产生真实短信或云写入。
- 修改 `index.html` / `sw.js` 后，须按 `LOGIN_CLOUDSYNC_TEST_CASES.md` 第四节发布清单逐项回归。

