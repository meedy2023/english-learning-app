# 全站 Bug 修复记录 & 统一回归用例列表

> 适用范围：`frontend/index.html`、`docs/index.html`、`sw.js`、WorkBuddy 云服务配置与双站点发布。
> 当前缓存版本：`english-app-v364`。
> 云登录正式入口：`https://english-learning-ket.app.workbuddy.host/?sharecode=ECJMTYB3H4`
> 本文件是**唯一回归入口**：每次修改后按第四节「发布前必须执行」逐项勾选，第二节每个 Bug 都必须有对应用例。

---

## 〇、Bug ↔ 用例对照索引（修改后按此回查）

| 分类 | Bug ID 范围 | 用例 ID 范围 | 改动时必须回归 |
|---|---|---|---|
| 登录失败 / 跨域 / 错误提示 | LOGIN-001~006、013~014 | TC-001~008、TC-014~015 | ✅ 登录页任何改动 |
| 登录页布局 / 视觉精简 | LOGIN-020~021 | TC-027~028、TC-072 | ✅ 登录页按钮对齐、返回按钮样式、装饰登录头像移除，顶栏头像入口保留 |
| 登录入口 / 跳转 | LOGIN-015~017、PWA-002 | TC-016~020、TC-063 | ✅ 顶栏 👤、登录页、设置页改动、PWA 点击头像跳转 |
| 单入口归一 | ENTRY-001 | TC-064 | ✅ 顶部自愈脚本、`location.hostname` 域名判断、跳转白名单、音频 CDN 分流改动 |
| 验证码生命周期 | LOGIN-018~019 | TC-021~026 | ✅ OTP / 限流 / 按钮相关改动 |
| 登录页布局 | LOGIN-007~009、020 | TC-009、TC-010、TC-027、TC-028 | ✅ 登录页 CSS / 按钮改动 |
| 自动同步 | LOGIN-011~012 | TC-012 | ✅ 云同步 / localStorage 键改动 |
| 换设备首次登录同步 | SYNC-001 | TC-045 | ✅ `USER_ID`、`cloudsync_meta`、同步判向逻辑改动 |
| 缓存更新 | LOGIN-010 | TC-011 | ✅ 每次发布 |
| 首屏性能 | PERF-001~008 | TC-029~033、TC-039、TC-079~081、TC-084~086 | ✅ head/body 脚本、骨架、api-shim 数据加载、主脚本外置/压缩、弱网首绘、SW 导航响应相关改动 |
| 底部导航 | NAV-001 | TC-082~083 | ✅ 主脚本 defer 化、导航注入方式、样式固定定位、四个入口与点击切换改动 |
| 发布与目录绑定 | PUBLISH-001 | TC-013、TC-034、TC-036~037 | ✅ 每次发布 |
| 音频分流 | AUDIO-001 | TC-035 | ✅ 发布路径 / AUDIO_ORIGIN 改动 |
| 回归脚本维护 | TEST-001 | TC-038、TC-044 | ✅ 新增/修改回归脚本、脚本入库时 |
| 积分消费 P0/P1/P2 | SHOP-001~003 | TC-040~TC-052 | ✅ `points-shop.js`、商城视图/入口、消费四键白名单、导入合并、等级/余额相关改动 |
| 积分显示口径 | SHOP-004~005 | TC-056~057 | ✅ 顶栏徽章 `updatePointsDisplay`、`showPointsDetail` 金色卡片、`getSpendablePoints`、兑换后刷新、逛商城按钮/商城页标题图标相关改动 |
| 头像换装 P3 | SHOP-006、008 | TC-058、TC-060 | ✅ `getEquippedAvatar`、`renderAvatarHtml`、`updateTopAvatar`、商城余额卡头像预览、积分页预览移除、顶栏头像渲染相关改动 |
| 商城余额卡视觉精简 | SHOP-009 | TC-073 | ✅ 余额卡仅保留等级进度/形象预览，标题与可用积分行移除，顶栏标题与积分徽章保留 |
| 商城余额卡信息层级调整 | SHOP-010 | TC-074 | ✅ 「我的形象」头像卡置顶，等级说明与进度条移到头像下方，文案与累计分保留 |
| 幽默等级体系与座右铭 | SHOP-011 | TC-075 | ✅ 7 级菜鸟→学神降临 + 对应座右铭，阈值与算法不变，头像卡显示座右铭 |
| 头像按等级分档 / 菜鸟专属 | SHOP-012 | TC-076 | ✅ 20 款头像 needLevel 按价格/稀有度分到 Lv.1~7，180 分 5 款为菜鸟专属，等级不足需 Lv.X 才能兑换 |
| 商城筛选区整洁化 | SHOP-013 | TC-077 | ✅ 三行筛选压成一行系列 tab（一个系列一个 tab），类型/稀有度行移除，卡片去重复系列角标、引导区压缩 |
| 头像区域放大 / 点击放大查看保持 | AVATAR-012 | TC-078 | ✅ 商城缩略图 48→72px、按钮 54→76px、灯箱大图 210→280px、我的形象卡 54→72px、角标 18→22px，点击放大功能保持 |
| 五系头像体系 / Q版头像框 / 插画资源 / 色系统一 / 同系列同角色成长 / 女孩系 | AVATAR-001~011 | TC-065~TC-071 | ✅ 五系20款目录（含第5系女孩系4款）、旧id无感迁移、插画资源、系列色系一致性、同系列同一角色成长递进、等级差异、Q版头像框、系列筛选、稀有度描边相关改动 |
| 云同步后头像刷新 | AVATAR-001 | TC-065 | ✅ `doApply` 落地、`shopEquip` 上云、`updateTopAvatar` 刷新时机改动 |
| 积分页备份/导入移除 | SHOP-007 | TC-059 | ✅ `showPointsDetail` 区块、`exportPoints`/`importPoints`、首次提示文案相关改动 |
| 设置页备份/恢复移除 | SETTINGS-001 | TC-062 | ✅ 设置页「💾 数据备份」分组、`exportAllData`/`importAllData` 按钮、「建议定期备份」文案、关于分组相关改动 |
| 缓存/版本更新 | CACHE-001~003 | TC-053~054、TC-061 | ✅ `index.html` 自检脚本、`sw.js`、SW 注册、版本标记、`app-version` meta、`loadAppVersion`、`clearAppCache`、`version.json` 线上探针相关改动 |
| 商城视觉风格 | UI-001 | TC-055 | ✅ 商城 CSS、`SHOP_RARITY` 稀有度色、余额卡/按钮/引导/庆祝动画、商城入口卡配色相关改动 |

---

## 一、登录 Load failed 根因结论

`Load failed` 不是短信服务或验证码接口本身的问题，而是**域名不匹配**：

- WorkBuddy 云服务端要求请求的 `Origin` 与应用发布域名**精确匹配**。
- 在 WorkBuddy 站点 `english-learning-ket.app.workbuddy.host` 下，登录请求是同源请求，预检和接口均正常。
- 在 GitHub Pages `meedy2023.github.io` 下，浏览器会先发 `OPTIONS` 预检，云端网关返回 `403`，浏览器把预检失败包装成 `Failed to fetch` / `Load failed`。
- 旧版代码直接把 SDK 抛出的英文错误显示在界面上，因此用户看到 `Load failed`。

修复策略：

1. 识别不支持的发布域名，不再发起注定失败的跨域请求。
2. 云端调用统一封装：网络类错误自动重试 1 次，失败后显示中文提示，不再暴露原始英文错误。
3. `sendOtp`、`verifyOtp`、`getSession`、`signOut` 以及数据库读写全部走统一封装。
4. **无感知跳转**：不支持云登录的域名点击头像时，自动带 `?autologin=1` 跳到 WorkBuddy 站点，落地后自动打开登录页并清理参数，用户不再看到「前往云同步入口」中间引导。
5. Service Worker 缓存版本递增，确保用户拿到新逻辑。

---

## 二、已修复 Bug 清单

| Bug ID | 现象 | 根因 | 修复方式 | 对应回归用例 |
|---|---|---|---|---|
| BUG-LOGIN-001 | 登录提示 `Load failed` / `Failed to fetch` | GitHub Pages 跨域预检 `OPTIONS` 返回 403 | 非支持域名拦截云登录，引导至 WorkBuddy 站点 | TC-002、TC-003 |
| BUG-LOGIN-002 | 网络抖动时验证码发送失败无重试 | `sendOtp` 直接调用，无异常捕获 | 网络类错误自动重试 1 次 | TC-004、TC-005 |
| BUG-LOGIN-003 | 验证码校验阶段网络失败无友好提示 | `verifyOtp` 未做异常/错误归一化 | 统一封装 + 中文错误提示 | TC-006、TC-007 |
| BUG-LOGIN-004 | 旧云应用 ID 从网站域名请求失败 | 小程序应用 key 与网站域名 Origin 不匹配 | 改用网站应用 key 并重建表 | TC-001、TC-014 |
| BUG-LOGIN-005 | 发布包超过限制（413） | `docs/audio` 4.5 万 mp3 被打进发布包 | `sync_publish.py` 生成不含音频的 `publish/`，官方应用改绑 `publish/`，不再搬移音频 | TC-013、TC-035 |
| BUG-LOGIN-006 | 子资源 403 | 链接缺少 `sharecode` | 正式入口固定带 `sharecode=ECJMTYB3H4` | TC-014 |
| BUG-LOGIN-007 | 登录按钮挤压验证码输入框 | 全局 `.btn-primary { width:100% }` 冲突 | 登录页按钮改为独立 inline 样式 | TC-010 |
| BUG-LOGIN-008 | 验证码框和登录按钮默认隐藏 | 样式设置为 `display:none` | 改为默认显示 | TC-009 |
| BUG-LOGIN-009 | 登录页按钮风格不一致 | 不同按钮套用不同全局类 | 统一高度、圆角、字号、flex 布局 | TC-010 |
| BUG-LOGIN-010 | 用户停留在旧版本 | Service Worker cache-first | 每次发布递增 `english-app-vN` | TC-011 |
| BUG-LOGIN-011 | 自动同步误把同步指纹上传 | `cloudsync_meta_<uid>` 进入同步键集合 | 指纹键排除在 `_syncKeys` 之外 | TC-012 |
| BUG-LOGIN-012 | 云同步方向误判导致旧数据覆盖新进度 | 未比较本地/云端指纹 | 本机变化优先；仅云端变化时下载 | TC-012 |
| BUG-LOGIN-013 | 误判手机号 Provider 未开启 | 用无效号码探测，得到黑名单业务错误 | 明确区分业务错误与 Provider 开关状态 | TC-008 |
| BUG-LOGIN-014 | 本地 mock 测试被真实 SDK 覆盖 | CDN 脚本异步加载后覆盖 mock | 测试时拦截 CDN 或使用独立 user-data-dir | TC-015 |
| BUG-LOGIN-015 | GitHub Pages 首次登录需多点一次「前往云同步入口」 | 非云域名只显示静态引导按钮，跳转需用户手动点击 | 早期 `openLogin()` 检测非云域名带 `autologin=1` 自动跳转；v339 起改为当前页打开登录页（见 BUG-PWA-002），「前往云同步入口」保留为用户主动链接 | TC-016、TC-017、TC-018 |
| BUG-LOGIN-016 | 登录成功后停留在登录页的「已登录」状态，需手动返回 | `login()` 成功后只 `render()` 重渲染登录页，未切换视图 | 同步完成后重置 `loginReturnView='home'` 并 `switchView('home')`，自动回首页 | TC-019 |
| BUG-LOGIN-017 | 设置页仍保留登录入口，与顶栏 👤 入口重复 | 设置页有独立的「☁️ 账号与云同步」分组 | 删除设置页整个「账号与云同步」分组，保留顶栏 👤 登录入口 | TC-020 |
| BUG-LOGIN-018 | 验证码无有效期限制，过期验证码仍可登录 | `pendingOtp` 不记录发送时间，`login()` 不校验时效 | `sendCode` 记录 `sentAt`；`login` 校验超过 5 分钟则清除并提示重新获取；验证码框下实时显示剩余有效期 | TC-021、TC-022、TC-023 |
| BUG-LOGIN-019 | 短信限流提示为英文原文；按钮可连点触发服务端限流 | `_friendlyCloudError` 只翻译网络类错误，业务错误原样透传；获取验证码无重发冷却 | 限流英文错误映射为中文「操作太频繁：同一手机号 1 分钟只能发送 1 条验证码，请稍后再试」；发送成功或被限流后按钮进入 60 秒重发冷却（render 重绘保持、重复点击拦截） | TC-024、TC-025、TC-026 |
| BUG-LOGIN-020 | 登录页两行输入框/按钮不对齐；返回按钮为大块边框样式抢视觉 | 两个按钮均为自适应宽度，「获取验证码」比「登录」宽，导致两行输入框宽度不同；返回按钮为实心边框按钮 | 两个按钮统一固定 96px 宽（输入框 flex:1 自然等宽、按钮左右对齐）；返回按钮改为轻量文字链接，保留 `closeLogin()` 返回功能 | TC-027、TC-028 |
| BUG-LOGIN-021 | 账号与云同步页顶部有一个紫色圆形 👤 + ☁️ 云角标的装饰登录头像，与顶栏真实头像重复且无功能，用户要求「这个页面把登录头像去掉」 | 登录页早期按引导页样式设计了大号装饰头像（76px 紫圆 👤 + 云角标），实际登录状态由 `#cloud-sync-panel` 展示，顶部装饰头像既不可点也不反映真实装备形象，造成重复和视觉噪音 | 删除 `view-login` 内 76px 圆形头像容器（紫渐变底 👤 + ☁️ 角标），保留「登录后可在不同设备间同步积分、头像和学习进度」说明文案与云同步面板、返回按钮；顶栏 `#login-btn` 真实头像入口不动；SW v351→v352 | TC-072 |
| BUG-PERF-001 | 首次打开白屏时间长，冷启动 FCP 约 388ms | `head` 内同步加载 `api-shim.js`、97KB 内联 fflate、725KB HTML 与 1.64MB 主脚本，阻塞首次绘制 | body 开头加骨架屏；`api-shim.js` 与内联 fflate 移到文档末尾主脚本前；`window.__hideSkeleton()` + 5s 兜底；SW v326 | TC-029~TC-033 |
| BUG-PERF-002 | 手机浏览器打开首页仍有 2-3s 白屏（骨架期过长） | `api-shim.js` 的 `handleApi()` 对**所有**接口先 `await loadData()`，而 `loadData()` 要等 6 个 JSON（含 toefl.json 1.1MB、words.json 434KB，合计约 2MB）全部下载并 `JSON.parse` 完；首屏 `/api/grades` 只需年级列表却被大文件解析拖住，骨架屏一直显示到数据就绪 | 新增轻量 `_gradesReady`（只等 textbook.json 230KB，失败回退固定 6 年级）；`handleApi()` 内把 `api==='grades'` 提到 `await loadData()` 之前，直接返回 `_gradesReady`；`loadData()` 复用 `_gradesReady` 解析结果避免重复；SW v327 | TC-039 |
| BUG-PERF-003 | 首次打开仍然很慢、会白屏；杀掉进程再启动（有缓存）秒开 | 首次访问 `localStorage.__app_ver` 为空时，头部自愈脚本走 `purgeAndReload` 清缓存并 `location.replace`，整页下载两遍；首次注册的 SW `activate` 也 `postMessage('app-reload')` 再刷一遍；SW `install` 预缓存 2MB 数据 JSON + 326KB 分享图抢带宽；骨架 5s 兜底在慢网时过早隐藏；api-shim 加载即拉全量数据约 2MB | ① 首次访问（无标记且无旧 SW controller）直接写标记继续渲染，不再清缓存重载；旧版升级/旧 SW 残留仍清理重载；② SW `activate` 仅检测到旧缓存（升级）才通知 `app-reload`，页面侧再加「版本一致不重载」守卫；③ SW 预缓存瘦身：去掉 `data/*.json` 与 `share-cover.png`（运行时按需缓存）；④ 骨架兜底 5s→15s，年级卡渲染完成后再撤骨架；⑤ head 预载 `api-shim.js`/`points-shop.js`；api-shim 的 `grades` 同步返回 6 个固定年级、全量数据改为 `load` 后 `requestIdleCallback` 预载；SW v364 | TC-079 |
| BUG-PERF-004 | v359 弱网首屏仍白屏约 2s，且 api-shim.js 挂起时骨架 15s 后只剩转圈空白 | ① 主应用 660KB JS 内联在 index.html（整页 786KB / gzip 219KB），需下载且 inline 解析执行后才首绘：4x CPU+1.5Mbps 下 FCP≈2.0s；② api-shim/points-shop 为 parser 阻塞脚本，挂起时后续主脚本无法解析；③ 骨架 15s 兜底直接隐藏，挂起场景无内容、无重试 | ① 抽取主脚本到 `frontend/app.js`（660KB，gzip 185KB），index 缩至 127KB（gzip 35KB）；② app.js/api-shim.js/points-shop.js 统一 `defer`，head 预载 app.js，保留骨架内联与文档顺序；③ 关键脚本前注入 8s 启动兜底脚本：无年级卡时撤骨架并渲染 6 个可点击兜底年级卡（点击重载），主应用恢复后自动覆盖；④ SW 预缓存加 `./app.js`，缓存/版本升 v361；⑤ 静态测试统一合并读取 app.js，新增 TC-080 | TC-080 |
| BUG-PERF-005 | v360 在弱网（Slow 3G / 0.5Mbps）首次打开仍白屏数秒，且骨架等待久；官方站点 JS 不压缩，660KB 主脚本原样下发 | ① v360 `index.html` gzip 34.8KB（内联 50KB CSS + 33KB fflate + head 5.5KB 自愈脚本），弱网下载/解析期间纯白屏；② 自愈脚本在 head、解析阻塞；③ 官方托管仅压缩 html/css/txt，`.js` 不压缩（实测 app.js Content-Length 660509、无 content-encoding；`.gz` 兄弟文件 gzip_static 未启用），660KB app.js 在 0.5Mbps 需 >10s；④ SW 对 HTML 网络优先，弱网重复打开每次等网络往返 | ① 提取完整 CSS 到 `frontend/styles.css`（preload+onload 非阻塞），head 仅内联 ~1KB 骨架关键 CSS；② fflate 外置 `frontend/fflate.js`（defer，先于主脚本）；③ 自愈脚本（含强制版本说明注释）后置到骨架之后、defer 脚本之前；④ `minify_app.py` 生成 `frontend/app.min.js`（392KB，头部带 source-sha1），index/SW/build_static 改用 app.min.js，构建副本 docs/app.js 保留供测试；⑤ SW v361：HTML 缓存优先+后台刷新（ignoreSearch 命中预缓存 index），预缓存 styles.css/fflate.js/app.min.js；⑥ 修测试 helper：CSS 断言读取 styles.css，版本 v361；新增 TC-081 | TC-081 |
| BUG-NAV-001 | 首页底部「年级/KET/小托福/拼读」导航条消失 | v360 把主脚本外置为 defer 后，底部导航仍用 `document.write` 在文档解析完成后写入，浏览器不再执行插入；v361 精简首屏时未发现 | 主脚本 app.js/app.min.js 改用 `document.body.insertAdjacentHTML('beforeend', ...)` 追加底部导航；新增 TC-082 静态断言 + TC-083 端到端运行时守卫（自启浏览器真实加载，断言导航 DOM/固定定位/4 入口/点击切换/无静默异常；反向验证删掉导航即 7 项 FAIL 非零退出） | TC-082~083 |
| BUG-PERF-006 | 全场景白屏卡点复测：需确认 v364 在各类异常下首绘后无白屏空窗，杜绝回归 | 历史白屏根因分散（二次重载、大 JS 阻塞、脚本挂起/失败、极弱网、缓存升级、隐私模式 localStorage 禁用），单点回归无法覆盖组合场景；且挂起类失败是静默的（无控制台报错），肉眼/静态断言易漏 | 新增 TC-084 全场景运行时矩阵（自启 Chrome + 内置服务 + 每场景独立进程），注入采样器判定首绘后连续空白>1s 或最终无年级卡即 FAIL；覆盖 10 场景全部 PASS，固化基线 | TC-084 |
| BUG-PERF-007 | 主屏冷启动 / 长时间不用后再打开，永久卡在纯白启动图进不去；杀进程后热启动秒开。此前「前置启动画面/外置脚本/改底色」全部无效 | iOS 会清理 SW 的 Cache Storage 并冻结 SW：`caches.match()` 返回空，HTML 分支的 `respondWith()` 只剩一个永不 settle 的 Promise（`fetch` / `e.preloadResponse`），且无超时兜底 → SW 永不交出 HTML，系统一直显示白启动图，页面代码（骨架/兜底卡/自愈脚本）根本没有机会执行。根因在页面之上一层（SW 导航层），故页面层修复全部无效 | 重写 SW 导航逻辑：① `resolveNavigation()` 把缓存查询、网络、`e.preloadResponse` 全部纳入 `NAV_TIMEOUT_MS=2500ms` 硬超时竞速，`firstValid()` 忽略 null 空值防止抢跑；② 任一分支超时/失败均回落到 `inlineShell()`——完全自包含的内联 HTML（内联样式 + 6 个可点年级卡 + retry 重载，连续失败 2 次自动注销 SW/清缓存后重载）；③ 缓存命中仍走 stale-while-revalidate 秒开；④ SW v364 保证升级生效；⑤ 新增 TC-085 静态 + vm 运行时双校验；⑥ 七版发布包字节一致 | TC-085 |
| BUG-PERF-008 | BUG-PERF-007 修复后仍残留：iOS 主屏冷启动「白屏后一直出不来内容 / 只看到重试页」，杀进程热启动正常 | BUG-PERF-007 的 `resolveNavigation()` 缓存阶段与网络阶段**共用同一个** `NAV_TIMEOUT_MS=2500ms` 计时器。iOS 长时间不用后 Cache Storage 被清理/冻结，`caches.match()` 从「瞬时」变成「很慢（近 2.5s）」才返回空，把整个预算吃掉；网络阶段几乎没有剩余时间 → 真实 HTML 永远来不及返回，只能回落到兜底壳（表现为白屏后内容长时间不出） | 拆分为两阶段独立硬超时：① 缓存阶段用独立短超时 `CACHE_TIMEOUT_MS=800ms`，超时/挂起视作未命中立即转入网络；② 网络阶段用全新计时器 `netTimer = deadline(NAV_TIMEOUT_MS)`，拿满 2.5s 预算；③ 缓存超时不再直接 `return inlineShell()` 而是继续走网络；④ SW v364 保证升级生效；⑤ 新增 TC-086 静态 + vm 运行时守卫，实测「慢缓存(200ms)+快网络(40ms)」能拿到真实 HTML，旧共享 timer 代码必 FAIL | TC-086 |
| BUG-PUBLISH-001 | 从 `publish/` 部署生成新站点（新链接），原官方站点仍是旧版 | WorkBuddy 应用按本地目录绑定，`publish/` 无绑定记录 | 把官方应用 `wbapp_pzQ50aHYMA23knTYBxYXG7` 绑定目录改为 `publish/`；下线误建站点；重新部署验证链接不变 | TC-034 |
| BUG-PUBLISH-002 | 双份文件漏改 / Python 写文件把 LF 变 CRLF 导致整文件 diff | 手工同步 `frontend`/`docs` 易遗漏；默认换行转换 | 以 `frontend/index.html` 为源、`sync_publish.py` 字节级同步；校验 LF 与逐字节一致 | TC-036、TC-037 |
| BUG-AUDIO-001 | 若把音频改为本地相对路径，WorkBuddy 站点需重新打包 620MB 音频且 SW 无法跨源缓存 | `AUDIO_ORIGIN` 分流被误改 | 保持 `AUDIO_ORIGIN` 分流：非 github.io 域名指向 GitHub Pages 音频；发布包不含音频 | TC-013、TC-035 |
| BUG-TEST-001 | 核心回归脚本散落在临时工作区，清理工作区或换机器后丢失；`verify_login_regression.py` 的 TC-002/003 断言写反导致误报 FAIL | 脚本未入库；断言用捕获跳转请求判定，但落地后 `autologin` 参数被清理故捕获不到 | 17 个核心脚本入库到 `tests/regression/`；`verify_publish_sync.py` 路径改为基于 `__file__` 推导；TC-002/003 断言改为观察落地 URL 与 toast；新增 `tests/regression/README.md` | TC-038 |
| BUG-SHOP-001 | 若消费直接扣 `points_<UID>.total`，会导致等级/`player_profile.xp` 回退；若消费数据用 `points_` 前缀，离线导入「取大值合并」会把已扣积分回滚；写流水/背包中途失败会「扣了钱没发货」 | `total` 同时承担等级依据与可花费余额两种角色；导入逻辑对 `points_` 取大值；三步写入无事务 | 新增 `frontend/points-shop.js` 独立领域层：只读 `total`、只写 `wallet_<UID>.spent`，余额 `total−spent` 现算；新前缀 `wallet_/inv_/ledger_/voucher_`；`checkout` 三步写入内存快照 + 异常回滚；`orderId=UID:itemId` 幂等；依赖注入不引用任何全局 | TC-040~TC-043 |
| BUG-SYNC-001 | 换设备手机号登录成功后，云端积分/进度被新设备的空本机数据覆盖 | `USER_ID` 每台设备随机生成，`META_KEY = 'cloudsync_meta_' + USER_ID` 也随之不同；新设备无指纹时 `meta.hash` 为 `undefined`，`localChanged = meta.hash !== localHash` 恒为 `true`，`syncNow()` 走 push 分支 | 方案 A：`syncNow()` 在云端非空且 `!meta.hash` 时直接 `doApply(r.data.data)` 拉云端快照并写指纹，后续同步恢复常规判向；双份 `index.html`，SW v327→v328 | TC-045 |
| BUG-SHOP-002 | 消费四键不进同步白名单会换设备丢失；离线导入若沿用 `points_` 取大值或整块覆盖，会回滚已扣积分、丢失已购装扮/券 | `_syncKeys()` 只白名单老前缀；`importAllData()` 对 `points_` 取大值、其余整块覆盖，且备份 UID 与当前 UID 不同 | P1：`_syncKeys()` 增加 `wallet_/inv_/ledger_/voucher_`（不含 `shop_device_id`）；导入时四键走专用合并——ledger 按 orderId 并集、spent 由流水重算、inv owned 并集/equipped 取新、voucher 核销态优先；points_ 保持原取大值逻辑 | TC-046~TC-048 |
| BUG-SHOP-003 | 若复用积分详情的脆弱子视图机制做商城，返回会串台；余额不足只写“积分不足”会打击学习动机；兑换后无反馈/不同步会以为没生效 | 原积分详情借用 learn 视图靠 `_pointsPrevSub` 恢复；无独立商城视图、无购买反馈链路 | P2：新建独立 `view-shop`（与 login/settings 平级）；积分详情与首页各加入口；风格 B 游戏化徽章卡（稀有度双通道、等级条、四种商品状态）；余额不足只显示“再攒 N 分就能解锁”+进度+按得分排序的直达学习入口；兑换走 `Store.checkout` → 庆祝动效 → 静默云同步 → 重绘；装备走 `Inventory.equip` | TC-049~TC-052 |
| BUG-CACHE-001 | 用户清除浏览器缓存后刷新，仍看到旧版页面（无商城入口），积分显示旧值 | WorkBuddy 站点裸请求 `sw.js` 不带 sharecode 返回「链接不完整」HTML，SW 注册失败；旧 SW 缓存持续喂旧 HTML，普通清缓存清不到 SW 层 | HTML head 启动自检：localStorage `__app_ver` 标记保证每版只清一次，注销全部 SW + 只删 HTML 缓存条目（保留音频），带 `_v` 重载走网络；SW 注册 URL 透传 sharecode/_v；加禁缓存 meta；SW v329→v330。修脚本时发现 Promise 链里 `c` 作用域错误导致缓存未删，一并修正 | TC-053 |
| BUG-CACHE-002 | 桌面 PWA 图标打开的应用，设置页「应用版本」一直显示 v328，看不到商城；用户已清缓存、服务端已是 v330 仍不变 | ① 版本号靠 `fetch('sw.js?_v=时间戳')` 读取，裸 sw.js 在官方站点返回 403、带 sharecode 又可能被旧 SW 缓存命中，始终读到旧值；② 自愈脚本只比 `localStorage.__app_ver` 标记，标记被写成 v330 后旧 PWA 窗口不执行新脚本、旧 SW 继续喂 v328 页面 → 死锁；③ 官方站点根路径/裸 sw.js 不带 sharecode 均 403，旧 SW 更新检查失败无法升级 | 版本号改为 head 内嵌 `<meta name="app-version">`，设置页直接读它、不 fetch（fetch 仅作老页面兜底且透传 sharecode）；自愈脚本改为「内嵌版本 != 标记就强制清理」，消除死锁，清完把标记写成内嵌版本；`clearAppCache` 改为注销全部 SW + 删 english-app 缓存 + 清标记 + 带 `_v` 重载；SW 缓存 HTML 判断补 `.html` 后缀；SW v330→v331 | TC-054 |
| BUG-CACHE-003 | v336 已上线且服务端 HTML 正确，但设备仍显示改动前界面（顶栏 👤、积分页装备预览卡），顶栏头像换装始终不生效 | ① 旧 SW 喂回旧 HTML（内嵌 `app-version` 仍是旧值），本地 `__app_ver` 标记恰好等于该旧值 → 自愈脚本 `if (标记===内嵌) return` 直接跳过，永远感知不到线上已更新；② 桌面 PWA 从图标打开 URL 不带 sharecode，裸请求 `sw.js`/`version.json` 返回 403 HTML，SW 注册/更新失败，无法升级到新 SW | 新增 `version.json` 线上版本探针：标记==内嵌时异步 `fetch('version.json?sharecode=...&_t=', {cache:'no-store'})` 读线上真实版本，落后则注销 SW + 清 HTML 缓存 + 带线上版本号重载（按版本记探针键、限 3 次防循环）；SW 注册 URL 强制补默认 sharecode=ECJMTYB3H4（无 sharecode 时），保证能注册/更新；SW `activate` 后 `clients.matchAll` 通知受控页面 `app-reload` 重载，页面监听后带 `_v`+sharecode 重载；build_static 的 PWA 白名单加 `version.json`；SW v336→v337 | TC-061 |
| BUG-UI-001 | 积分商城用紫橙游戏化配色（橙渐变按钮/差额条、金棕传说稀有度、橙底提示），与应用蓝紫渐变白底清爽风不一致，视觉突兀 | P2 商城 UI 独立设计了游戏化徽章配色，未复用应用主色板 `#4f9fff→#6c63ff`；稀有度传说用金棕、引导/角标/庆祝用橙色 | 商城 CSS 全量收敛到应用主色：余额卡/选中 tab/主按钮/差额条/新角标/庆祝徽章统一 `#4f9fff→#6c63ff` 渐变；卡片 16px 圆角白底 + `0 2px 8px rgba(0,0,0,0.06)` 阴影与 module-card 一致；稀有度四档改蓝紫递进（灰→蓝→紫→深靛紫）且 CSS 与 JS 表同步；积分详情入口按钮、首页商城卡左边框/箭头改应用蓝紫；SW v331→v332 保证拿到新样式 | TC-055 |
| BUG-SHOP-004 | 顶栏徽章/积分详情显示「总积分 1786」，可用余额却是 826，两个数值不一致，用户误以为 1786 分都能花 | 徽章 `updatePointsDisplay` 与金色卡片一直读 `data.total`（只增的累计值），而商城消费读的是 `total−spent` 余额；兑换成功后也没有刷新徽章 | 新增 `getSpendablePoints()` 统一取余额（商城就绪用 `Wallet.balance()`，否则回退 total）；顶栏徽章与金色卡片主数字都改显可用余额，金色卡片小字标注「总积分 X · 已兑换 Y」；余额行文案改「当前可用余额 X 分，可在商城兑换」并保留等级说明；`shopBuy` 兑换成功后调用 `updatePointsDisplay()` 刷新徽章；SW v332→v333 | TC-056 |
| BUG-SHOP-005 | 商城相关图标 `🏬`（商店）在手机上显示成彩色礼盒样，与页面顶部金杯图示不一致，视觉突兀 | `🏬` emoji 各系统渲染不一致（部分手机显示成彩盒），与金杯主题不统一 | 全部商城图标由 `🏬` 改为 `🏆` 与金杯主题一致：积分详情逛商城按钮、商城页余额卡标题、商城视图标题、首页商城卡共 4 处；P2 测试桩与显示脚本图标断言同步，全页无残留 🏬 | TC-057 |
| BUG-SHOP-010 | 商城余额卡里等级说明（Lv.1 初心学徒 · 距下一级还差 100 分 · 累计 0 分）排在「我的形象」头像卡片上方，用户框选说明要求「把这个说明，放在个人头像下面」 | 早期余额卡按「标题→等级条→形象卡」纵向设计，等级说明与进度条在形象预览之前，视觉重心与用户期望的「头像为主、等级为辅」相反 | `renderShop()` 模板改为 `renderAvatarHtml()` 置顶，`shop-level-line`/`shop-level-bar` 依次跟随；`.avatar-preview` margin-top 由 12px 改 0 作为卡片首元素；等级文案与累计分原样保留；新增 TC-074 静态+vm 双校验；SW v353→v354 | TC-074 |
| BUG-SHOP-011 | 学习等级名（初心学徒/勤学新星/单词达人…）偏正式、缺童趣，用户要求「叫法搞笑幽默一点」并给出定稿名单，且「菜就多练」作为菜鸟座右铭 | 原等级名为正式学习向命名，与三年级小学生审美和商城游戏化风格不匹配；座右铭此前无承载位置 | 定稿 7 名：菜鸟/有点东西/小菜一碟/显眼包/泰裤辣/深藏不露/学神降临（成语用字按用户确认修正）；新增 `SHOP_LEVEL_MOTTOS` 7 句座右铭，新增 `shopLevelInfo()` 只读当前等级名+座右铭，`renderAvatarHtml()` 头像卡内渲染座右铭；阈值 `[0,100,300,700,1500,3000,6000]` 与 `shopLevel()` 算法完全不动，兑换消费不影响等级；新增 TC-075 静态+vm 双校验；SW v354→v355 | TC-075 |
| BUG-SHOP-012 | 头像与等级无关联：任意等级都能兑换任意头像，用户要求「积分最低的头像设置为菜鸟头像，头像和等级挂钩」 | 20 款头像 needLevel 长期停在 1~2，最低 180 分 5 款与其他头像一样无等级身份，等级体系（菜鸟→学神降临）与商城装扮割裂 | 确认采用「商城头像按等级分档 + 最低分这批整体归菜鸟」：20 款 needLevel 按价格/稀有度重设为 Lv.1~7（180→1 共5款菜鸟专属、200→2、220→3、240→4、400 传说 2/2/1 分到 Lv.5/6/7），价格/id/系列/stage/稀有度全部保留；等级不足卡片显示「需要 Lv.X」且 checkout 返回 low_level、达标放行；更新 `verify_avatar_series.js`/`verify_avatar_girl_series.js`/`verify_points_shop_p0.js` 基线，新增 TC-076 全量分档+门槛校验；SW v355→v356 | TC-076 |
| BUG-SHOP-013 | 积分商城页面 UI 凌乱：三行筛选（类型/稀有度/系列）共 15 个 pill 堆叠、「全部/全部稀有度/全部系列」三个「全部」语义重复、卡片重复标注「XX系」、余额不足引导区三个按钮挤压重叠；用户要求「页面整洁、分类明确不重复、一个系列在一个 tab」 | 商城 P2 起按「类型→稀有度→系列」三个维度各自渲染一行 tab，维度间语义重叠且移动端纵向占屏过多；系列这一主分类反而排在最后且平铺成 pill，未突出；卡片在 tab 已表达系列的情况下又标一次系列名 | 确认方案：筛选区只保留一行 `#shop-series-tabs`（全部/萌物/校园/科技/竞技/女孩，一个系列一个 tab），删除 `shop-type-tabs`/`shop-rarity-tabs` 两行 DOM、移除 `_shopType`/`_shopRarity` 状态与 `setShopType`/`setShopRarity` 函数及对应过滤；列表固定取 `Catalog.list('avatar')` 只按系列过滤；卡片删 `shop-series-tag` 系列角标（灯箱大图详情仍保留），等级不足在 sub 行提示；`shopEarnGuideHtml` 压成 `shop-earn-head` 一行（差额+赚取按钮），去掉「连续学习 N 天」冗余文案；同步 `verify_shop_ui_p2.js`/`verify_shop_balance_noheader.js`/`verify_shop_level_below_avatar.js` 旧断言，新增 TC-077；SW v356→v357 | TC-077 |
| BUG-SHOP-006 | 商城兑换的头像装扮只在列表显示「装备中」，没有任何可见的头像呈现，用户反馈「兑换的内容无法使用」 | 规格已标注「当前无真实头像/装扮渲染点，顶栏为 emoji 👤」；只写了 `inv_<UID>` 的 equipped 数据，缺渲染层 | P3：新增 `getEquippedAvatar()`（从 `Inventory.equipped('avatar')` 读已装扮，数据存 inv_<UID> 故刷新后保持）+ `renderAvatarHtml()`（稀有度渐变边框 + glyph + 装扮名，未装备回退默认 👤）；商城余额卡与积分详情两处挂载头像预览；新增头像框 CSS；P2 测试桩补 `renderAvatarHtml` 桩；SW v333→v334 | TC-058 |
| BUG-SHOP-007 | 积分详情页堆积「导出积分/导入积分/数据云备份」入口，页面冗长且与已启用的云同步功能重复，用户要求移除 | 积分页早期设计了本地 JSON 备份/恢复兜底；云登录同步上线后仍保留提示条 + 两组按钮 + 云备份卡，占篇幅且误导用户以为主力备份方式是导出文件 | 删除 `showPointsDetail()` 中备份提示条、导出/导入积分按钮、数据云备份卡共 3 块；删除仅此处引用的 `exportPoints`/`importPoints` 函数；首次访问提示文案「查看详情和导出备份」改为「查看详情和兑换徽章」；设置页「💾 数据备份」的 `exportAllData`/`importAllData` 完整保留；SW v334→v335 | TC-059 |
| BUG-SHOP-008 | P3 换装后装扮只在商城/积分页的独立卡片里显示，顶栏个人头像仍是默认 👤，用户要求「点击装备后把头像改成装备形象、积分页不再展示装备预览」 | P3 初始实现把装扮渲染到商城余额卡与积分详情页的 `avatar-preview` 卡片，顶栏 `#login-btn` 头像未接入换装数据 | 新增 `updateTopAvatar()`：从 `getEquippedAvatar()` 读装备，把顶栏 `#login-btn` 的 👤 换成装扮 glyph + 稀有度渐变背景/描边，title 标注装扮名与稀有度且保留「点击进入账号与云同步」；`shopBuy`/`shopEquip`/切页/启动初始化均调用以立即刷新与保持；删除积分详情页 `renderAvatarHtml()` 预览块，商城余额卡保留 1 处；SW v335→v336 | TC-060 |
| BUG-SHOP-009 | 商城余额卡顶部仍有「🏆 积分商城」标题与 `${state.balance} 分` 可用积分行，用户框选该区域要求「把积分商城四个字和积分都去掉」 | 余额卡早期按卡片头设计渲染标题与余额大字，与顶栏已显示的「🏆 积分商城」视图标题和 🏆 积分徽章重复，信息冗余 | 删除 `renderShop()` 内 `shop-balance-top` 整行（标题 + 分数），保留等级进度行/进度条/`renderAvatarHtml()` 形象预览；顶栏视图标题与积分徽章不动；`verify_shop_ui_p2.js` 余额条断言改为校验标题与分数不存在；SW v352→v353 | TC-073 |
| BUG-SETTINGS-001 | 设置页仍保留「💾 数据备份」分组（备份/恢复按钮）与「建议定期备份」提示，用户已启用手机号云同步且此前移除积分页备份入口，设置页该入口显得多余且误导 | 设置页早期设计了本地 JSON 全量备份/恢复兜底；云登录自动同步上线后未清理，与「换设备自动同步」心智冲突 | 删除设置页整个「💾 数据备份」分组（分组标题 + 「☁️ 全部数据」卡片 + 备份/恢复按钮）与「关于」卡片里的「建议定期备份」提示行；保留底层 `exportAllData`/`importAllData`/`_syncKeys` 函数供云同步回归（TC-045~048）抽取；SW v337→v338 | TC-062 |
| BUG-PWA-002 | 主屏 PWA / 非云域名点击顶栏头像后，被系统 Safari 接管、地址栏透出，且登录信息变成另一份缓存数据（头像变默认、积分从 386 变 4） | `openLogin()` 在 `!canLogin()` 时用 `location.href` 跳到云站点并带 `autologin=1`；PWA 从主屏打开时 origin 不带 sharecode 被判为非云域名 → 触发外跳；两个域名（github.io / PWA origin 与 workbuddy.host）各自维护独立 localStorage，跳过去读到另一份数据 | `openLogin()` 删除所有 `location.href`/`autologin=1` 外跳逻辑，无论域名一律在当前页 `switchView('login')` + `CloudSync.render()`；不支持云登录的域名在登录页内显示「前往云同步入口」用户主动链接（`target=_blank`），不再强制跳出；保留 `?autologin=1` URL 参数自动开登录页的历史兼容入口；SW v338→v339 | TC-002、TC-016、TC-063 |
| BUG-ENTRY-001 | 两个入口（GitHub Pages / WorkBuddy 官方站点）各自维护独立 `localStorage`，同一用户在其中一处登录、兑换装扮或同步积分，到另一处读不到，表现为「登录账号和云同步异常」、头像/积分显示成另一份缓存数据 | App 同时发布到 github.io 与 workbuddy.host 两个域名，浏览器按 origin 隔离存储；此前只在点击头像时取消了外跳（BUG-PWA-002），但两个入口本身仍各自可用、各存一份数据，未从根上统一 | 顶部自愈脚本 IIFE 开头加入「单入口归一」：用 `location.hostname` 判断，非官方域名（含 github.io）一律 `location.replace` 到 `https://english-learning-ket.app.workbuddy.host/` 并固定带 `sharecode=ECJMTYB3H4`、透传 `grade`/`view`/`_v`，随后 `return` 不与自愈重载竞争；`127.0.0.1`/`localhost`/`file:` 放行以保留本地开发与 CDP 自动化；判断用 hostname（vm 桩无该值自动跳过，兼容静态回归）；GitHub Pages 仅保留 mp3 静态资源作音频 CDN（`AUDIO_ORIGIN` 不变），index.html 不再是第二入口；SW v339→v340 | TC-064 |
| BUG-AVATAR-001 | 统一到 WorkBuddy 站点登录后，商城点击装备，顶栏登录头像未变成装备形象（仍是默认 👤） | 云同步 `doApply()` 从云端拉取数据落地（`inv_<UID>` 装备随 `applyRemote` 写入）后只调 `updatePointsDisplay()`，没有刷新顶栏头像；`shopEquip()` 装备成功后也未像 `shopBuy()` 那样立即 `syncNow` 上云，刷新/换设备后易被云端旧数据覆盖回默认头像 | `doApply()` 在 `applyRemote` 后补 `updateTopAvatar()`（try/catch 保护），云端装备落地即刷新顶栏头像；`shopEquip()` 装备成功后补 `CloudSync.syncNow(true)` 立即上云（try/catch），避免刷新后被旧数据覆盖；SW v340→v341 | TC-065 |
| BUG-AVATAR-002 | 头像均为散落 emoji（🟩🚀🦕🦸🐳🦄…），无角色/成长体系，不符合三年级小学生审美，升级没有「变强」的可见反馈 | 早期 12 款头像只是主题 emoji + 稀有度描边，彼此无关联、无系列归属与成长梯度 | 重构为四系16款（萌物/校园/科技/竞技 × 普通/稀有/史诗/传说）：保留全部 12 个旧 id 且价格/needLevel 零变化（无感迁移，已装备不掉回默认），新增 4 个传说 id（price 400→legendary，avatar_cute_4/school_4/tech_4/hero_4）；新增 Q 版头像框（圆形渐变底 + 放大 glyph + 稀有度描边 + 阶段角标 🌱⭐🎓👑 + 系列标签）、商城「系列」筛选页签；顶栏头像链路保持不变；SW v341→v342 | TC-066 |
| TC-067 | 16 款头像替换为豆包风插画（角色插画 + 稀有度框） | 商城已上线四系16款头像；已装备旧头像用户可无感迁移 | `node tests/regression/verify_avatar_art_assets.js` | ① 16 张 WebP 在 `frontend/avatars/` 与 `docs/avatars/` 均存在且逐字节一致；② vm 加载真实 `points-shop.js`：16 款商品均带 `art=avatars/<id>.webp`；③ vm 执行 `avatarArtHtml`：商城卡渲染 `class="art-img"`、引用正确资源、保留 glyph 兜底与稀有度描边/阶段角标；④ vm 执行 `renderAvatarHtml`：商城余额卡预览引用正确资源；⑤ `sw.js` 预缓存 16 个 WebP，顶栏头像 `backgroundImage` 读取 art 字段；⑥ 双份 index/points-shop 逐字节一致、纯 LF、内嵌/SW/version.json 均 v364；97 断言全 PASS | P1 |
| TC-068 | 四系头像内部色系统一 | 商城已上线 16 款插画头像；用户在同一系列内浏览多款装扮 | `py -3 tests/regression/verify_avatar_series_palette.py` | ① 真实读取 `frontend/avatars/` 与 `docs/avatars/` 的 16 张 WebP，双份逐字节一致；② 采样每张图左上角背景色转 HSV：萌物色相 190~210°（浅天蓝背景，蓝蛋仔学生角色）、校园 160~215°、科技 210~260°、竞技 345~360°/0~15°；③ 同系列四款最大色相差 < 45°；④ SW 预缓存 16 张头像；⑤ 双份代码纯 LF、内嵌/SW/version.json 均 v364；76 断言全 PASS | P1 |
| TC-069 | 同系列四款为同一角色的成长递进（身份一致 + 等级差异明显） | 商城已上线 16 款插画头像；用户在同一系列内浏览普通→传说四款装扮 | `py -3 tests/regression/verify_avatar_series_character.py` | ① 真实读取 16 张 WebP，双份逐字节一致、512x512 且非空；② 脸部区（185,175)-(330,300) 转 64x64 数组，同系列四款与首款 MAD < 0.22（萌物 0.102/0.115/0.119、校园 0.136/0.092/0.153、科技 0.027/0.121/0.091、竞技 0.183/0.112/0.117）确保同一角色；③ 全图 96x96 数组两两 MAD > 0.04（萌物 min 0.062、校园 0.093、科技 0.117、竞技 0.065），且普通款与传说款差异 > 0.04（0.080/0.125/0.148/0.124）确保等级差异可见、四款不雷同；④ 双份代码纯 LF、内嵌/SW/version.json 均 v364、SW 预缓存 16 张；100 断言全 PASS | P1 |
| TC-070 | 兑换头像点击缩略图可查看大图（灯箱预览） | 商城头像列表，用户想兑换前先看清头像细节 | `node tests/regression/verify_avatar_preview.js` | ① 静态校验缩略图按钮 CSS/灯箱 CSS/`openAvatarPreview`/`closeAvatarPreview`、onclick 绑定、点遮罩与 Esc 关闭、双份一致与版本 v364；② vm 抽取 `shopCardHtml`/`avatarArtHtml` 执行：头像卡含 `.avatar-thumb-btn` 且 onclick 指向该 id、保留 art-img 与兑换按钮，非头像商品不套预览；③ vm 抽取 `openAvatarPreview`/`closeAvatarPreview` 执行：灯箱含大图 img/名称/稀有度/系列角标/关闭按钮，可兑换显示价格+兑换按钮、装备中禁用、已拥有显示装备、等级不足显示需要 Lv 且无兑换按钮；④ `closeAvatarPreview` 从父节点移除灯箱。39 断言全绿 |
| TC-071 | 新增第5系「女孩系」完整性（目录/页签/基线/预缓存） | 商城上线女孩系 4 款；用户按「🎀 女孩」筛选浏览 | `node tests/regression/verify_avatar_girl_series.js` | ① vm 加载真实 points-shop.js：目录共 20 款、五系各 4 款、女孩 4 个 id 价格/等级/稀有度基线（180/180/240/400，common/common/epic/legendary）、art 字段、audience=girl、stage 1-4 齐全；② 静态校验 SHOP_SERIES girl 配色、女孩筛选页签、SW 预缓存 4 张；③ 双份 index.html/points-shop.js 逐字节一致、纯 LF、版本 v364。30 断言全绿 |
| TC-072 | 账号与云同步页无装饰登录头像 | 用户点击顶栏头像进入登录页 | `node tests/regression/verify_login_avatar_removed.js` | ① `view-login` 区块无 76px 圆形头像容器/紫渐变底/36px 👤/☁️ 云角标/头像阴影；② 保留页面标题、同步说明、`cloud-sync-panel`、返回按钮与 settings-card，div 开闭平衡；③ 顶栏 `#login-btn`/`openLogin()`/`updateTopAvatar()` 均保留；④ 双份一致、纯 LF、版本 v364。21 断言全绿 |
| TC-073 | 商城余额卡无标题与可用积分行 | 用户进入积分商城，顶栏已有标题与积分徽章 | `node tests/regression/verify_shop_balance_noheader.js` + `verify_shop_ui_p2.js` | ① 静态校验 `renderShop()` 无 `shop-balance-top/title/num`、无「🏆 积分商城」与 `${state.balance} 分`；② 保留等级进度/进度条/形象预览；③ 顶栏标题与积分徽章仍在；④ vm 真实渲染余额条不含标题与分数类；⑤ 双份一致、纯 LF、版本 v364。19 断言全绿 |
| TC-074 | 商城余额卡等级说明移到头像下方 | 用户进入积分商城，截图框选等级说明要求放到个人头像下面 | `node tests/regression/verify_shop_level_below_avatar.js` | ① 静态校验 `renderShop()` 模板顺序为头像卡 → 等级说明 → 进度条；② vm 真实执行 `renderShop()` 落地 innerHTML 顺序一致，默认 0 分显示「Lv.1 菜鸟 · 距下一级还差 100 分 · 累计 0 分」；③ `.avatar-preview` margin-top:0 且文案/累计分/进度条保留、头像调用仅 1 处；④ 双份一致、纯 LF、版本 v364。19 断言全绿 |
| TC-075 | 幽默等级体系与座右铭 | 用户要求等级叫法搞笑幽默，给出定稿名单并指定「菜就多练」为菜鸟座右铭 | `node tests/regression/verify_level_titles_mottos.js` | ① 7 名菜鸟/有点东西/小菜一碟/显眼包/泰裤辣/深藏不露/学神降临与 7 句座右铭一一对应，旧名清除；② 阈值 `[0,100,300,700,1500,3000,6000]` 与 `shopLevel()` 算法不变（消费不影响等级）；③ vm 真实执行 `shopLevelInfo()`：0/100/300/700/1500/3000/6000 及边界值均返回正确等级名+座右铭；④ vm 执行 `renderAvatarHtml()`：默认态与满级态头像卡都渲染对应座右铭且不串台；⑤ 余额卡等级行仍用新名字、顺序不变；⑥ 双份一致、纯 LF、版本 v364。47 断言全绿 |
| TC-076 | 头像按等级分档 / 菜鸟专属 | 用户要求「积分最低的头像设置为菜鸟头像，头像和等级挂钩」，确认采用商城头像按等级分档 + 最低分这批整体归菜鸟 | `node tests/regression/verify_avatar_level_gate.js` | ① 20 款头像 id→价格/needLevel 与分档表逐项一致；② 180 分 5 款（蛋仔初心/小花/学士、女孩初心/徽章）全部 Lv.1 菜鸟专属，最低价恰好这 5 款；③ 180→1/200→2/220→3/240→4，400 传说 5 款分档 5/6/7=2/2/1，等级覆盖 1~7 无空档；④ 真实 checkout：Lv.1 可买菜鸟头像、买 Lv.5/7 被拒 low_level，Lv.4 可买 Lv.4、买 Lv.6 被拒；⑤ 页面有「需要 Lv.」提示且 checkout 用 calcLevel 判门槛；⑥ 双份 points-shop.js/index.html 一致、纯 LF、版本 v364。84 断言全绿 |
| TC-077 | 商城筛选区整洁化 / 一个系列一个 tab | 用户截图反馈积分商城页面 UI 凌乱，要求整洁、分类明确不重复、一个系列在一个 tab | `node tests/regression/verify_shop_filter_cleanup.js` | ① 筛选区只有一行 `#shop-series-tabs`（6 个系列 tab），无 `data-shop-type`/`data-shop-rarity`、无「全部稀有度/全部系列」文案；② `_shopType`/`_shopRarity`/`setShopType`/`setShopRarity` 彻底移除，列表固定 `Catalog.list('avatar')` 只按系列过滤；③ 卡片不再标「XX系」（灯箱详情仍保留），等级不足在 sub 行提示；④ 引导压成 `shop-earn-head` 一行、去「连续学习 N 天」；⑤ vm 真实执行 setShopSeries：竞技系列只剩 1 张卡、全部恢复 2 张、卡片无系列角标、余额不足含紧凑引导；⑥ 双份一致、纯 LF、版本 v364。30 断言全绿 |
| TC-078 | 头像区域放大 / 点击放大查看保持 | 用户要求头像可点击放大查看、头像区域做大一点 | `node tests/regression/verify_avatar_enlarge.js` | ① 商城缩略图 `avatarArtHtml(item,72)`、按钮 76px，旧 48px 不再出现；② 灯箱大图 280px、卡片 min(380px,94vw)，旧 210px 不再出现；③ 我的形象卡 `.avatar-frame` 72px、内联 72px、默认字号 40px；④ 角标 22px；⑤ 点击放大功能保持：onclick=openAvatarPreview、title 提示、遮罩/Esc 关闭、兑换/装备入口；⑥ vm 真实执行 shopCardHtml 确认传入 72px、卡片仍含点击放大按钮；⑦ 双份一致、纯 LF、版本 v364。30 断言全绿 |
| BUG-AVATAR-003 | 四系16款头像仍是 emoji/纯 SVG 字形，视觉简陋、不符合三年级小学生审美；用户对比豆包生成的插画风后要求全量替换 | v342 的 Q 版头像框只放大 glyph，缺少角色插画、表情、职业道具与马卡龙渐变背景，收藏感和成长反馈弱 | 按参考图生成 4 张 2×2 插画合图并切分为 16 张独立 WebP，落到 `frontend/avatars/` 与 `docs/avatars/`，SW 预缓存 16 个资源；商品目录新增 `art` 字段（`avatars/<id>.webp`），`avatarArtHtml`/`renderAvatarHtml` 改用 `<img class="art-img">`（glyph 退为 alt 无障碍兜底），顶栏头像用 `backgroundImage` 显示插画但保留 `textContent` glyph 兼容；保留 12 个旧 id、价格与 needLevel 零变化；SW v342→v343 | TC-067 |
| BUG-AVATAR-004 | 16 款插画头像每个系列内部背景色跨度过大（萌物蓝/粉/绿/紫、校园蓝/粉/绿/金等），同一系列看起来不像一套，收藏与成长体系感被削弱 | v343 生成时逐张按角色题材取色，没有按系列锁定统一色系，导致同系列四款之间色相跳跃明显 | 以 v343 合图为构图参考重绘 4 张系列合图，统一色系：萌物=奶油粉/蜜桃、校园=清新蓝/薄荷、科技=蓝紫/电光蓝、竞技=红金；保留角色、道具、2×2 构图与稀有度框细节，裁掉生成水印并替换 16 张 WebP；SW v343→v344 | TC-068 |
| BUG-AVATAR-005 | 同一系列的四款头像使用了四个不同角色（如萌物系探险蛋/兔耳蛋/博士蛋/女王蛋），升级时角色形象跳变，缺少「同一个角色变强」的成长连续感 | v344 统一色系时只锁定背景色，未锁定角色本身，四款仍按稀有度各配一个独立角色，导致同系列不像同一角色的成长阶段 | 以 v344 合图重新生成 4 张系列合图，每张四个象限强制为同一角色（同脸/同服装/同道具/同姿势），仅稀有度框与装饰密度随阶段递增；萌物=奶黄蛋仔探险家、校园=红领巾小学生、科技=蓝白机器人、竞技=红披风小骑士；保留色系、稀有度框细节、16 个 id 与价格等级；cv2 inpaint 去除右下角生成水印后切分为 16 张 WebP；SW v344→v345 | TC-069 |
| BUG-AVATAR-006 | v345 虽做到同系列同一角色，但四个等级除稀有度框外几乎一模一样（同脸/同服装/同道具/同姿势），用户指出「不是每个等级的头像都一致，还是要有等级区别」，缺少升级的可见反馈 | v345 按「四象限强制完全同角色」重绘时，把服装、道具、姿势也锁死一致，只靠框区分等级，导致普通到传说看不出成长 | 以 v345 合图为角色身份基准重绘 4 张合图：脸部/眼型/发型/体型/主色与标志道具保持一致（能认出同一角色），但装备随等级递增——普通基础装、稀有徽章/披风/肩甲、史诗发光护甲/学位星、传说金皇冠+奖杯+满屏光效；四系分别：蓝蛋仔探险家、红领巾小学生、蓝白机器人、红披风小骑士；保留色系、16 个 id 与价格等级；cv2 inpaint 去水印后切分 16 张 WebP；SW v345→v346 | TC-069 |
| BUG-AVATAR-007 | 萌物（蛋仔）系头像仍是奶油粉/蜜桃色，用户要求「第一组蛋仔系列改成蛋黄色」，角色与背景色调不符合蛋仔主题 | v344 统一色系时把萌物系定为奶油粉，蛋仔形象是蓝色身体配粉背景，与「蛋黄色」的直觉联想不符 | 以 v346 蛋仔合图为角色身份与等级递进基准，只重绘萌物系：蛋仔身体改奶黄色、头盔浅奶黄、背景改蛋黄/卡仕达黄渐变、金币改蜜金黄、暖金光效，框改暖琥珀/金色；保留四等级装备递进（普通→徽章披风→护甲宝石→皇冠奖杯）与 avatar_dino/garden/bakery/cute_4 四个 id 及价格等级；TC-068 萌物色相区间由 0~40° 收紧为 28~45° 以锁定蛋黄色、防止退回粉色；SW v346→v347 | TC-068/TC-069 |
| BUG-AVATAR-008 | v347 蛋仔系角色与背景同为黄色，糊在一起、主体不突出；用户要求「背景不要和头像一致，参照浅蓝背景示例改」 | v347 把蛋仔身体和背景都改成蛋黄/奶黄色，暖色叠暖色导致角色轮廓与背景对比不足 | 以 v347 蛋仔合图为角色身份与等级递进基准，只把背景改为浅天蓝渐变（中心浅、四角略深），暖黄蛋仔与冷蓝背景形成明暗/冷暖对比；角色、装备递进、四个 id 与价格等级全部保留；TC-068 萌物色相区间由 28~45° 改为 190~210° 以锁定浅蓝背景；SW v347→v348 | TC-068/TC-069 |
| BUG-AVATAR-009 | 商城兑换头像缩略图只有小图，用户想看清细节必须先兑换/装备才能看到大图，兑换前无法预览；用户要求「兑换头像改成点击可查看大图」 | v348 商城头像卡仅渲染 48px 静态缩略图（`avatarArtHtml` 生成无点击事件的 span），没有大图预览入口 | 给商城头像缩略图包一层 `.avatar-thumb-btn`（onclick=`openAvatarPreview(id)`，title=点击查看大图），新增灯箱预览：`openAvatarPreview(id)` 显示 210px 大图 + 名称/系列/稀有度/价格 + 兑换或装备按钮（四种状态文案），点遮罩/Esc/关闭按钮由 `closeAvatarPreview()` 关闭；兑换/装备按钮点击后关闭灯箱，原卡片兑换入口不变；SW v348→v349 | TC-070 |
| BUG-AVATAR-010 | 用户给参考图（蓝蛋仔学生：水滴蛋身+波浪肚皮线+黄色星星眼镜+手持铅笔+红书包+绿书本+白鞋，浅蓝背景+金铜圆框），要求蛋仔系改成这个形象；v349 的奶黄探险家蛋与之不符 | v349 蛋仔系为奶黄探险家（放大镜+头盔+皇冠奖杯），角色身份与参考图的蓝蛋仔学生不一致 | 以参考图为形象基准重绘萌物系一张 2×2 合图，四格统一蓝蛋仔学生身份（星星眼镜/铅笔/红书包/绿书/波浪肚皮始终保留），四等级靠装备递进：普通基础金铜框→稀有银框蓝披风星徽章→史诗学位披风光效多书→传说宝石金框皇冠奖杯彩带；cv2 inpaint 去右下角生成水印后切分 4 张 WebP；SW v349→v350；TC-068/TC-069 复用（新形象脸部 MAD 0.118~0.159、色相 205° 均在阈值内） | TC-069 |
| BUG-AVATAR-011 | 商城四系（萌物/校园/科技/竞技）缺少女孩形象，用户给参考图（粉蝴蝶结黑发女孩：紫粉裙+花朵铅笔+粉书包+绿书，粉背景+金圆框）要求「用这个设计一套女孩形象」，并确认新增为第 5 系 | v350 商城仅四系 16 款，无专门女孩角色体系，女孩用户缺少代入感强的形象 | 以参考图为形象基准重绘一张 2×2 合图，四格统一黑发粉蝴蝶结女孩身份，四等级靠装备递进：普通金框→稀有银框披风徽章→史诗金框学位书堆→传说宝石框皇冠奖杯；新增 4 个 id（avatar_girl_1~4，价格 180/180/240/400、needLevel 1/1/2/2、audience=girl）；SHOP_SERIES 加 girl 配色、加「🎀 女孩」筛选页签、SW 预缓存 4 张；cv2 inpaint 去水印；五系共 20 款；SW v350→v351 | TC-071 |
| BUG-AVATAR-012 | 头像显示区域偏小：商城卡片缩略图 48px、灯箱大图 210px、「我的形象」卡头像 54px，用户要求「头像可点击放大查看，头像区域做大一点」 | 早期头像按小尺寸缩略图设计（48/54px）以适配紧凑卡片，但学生用户看不清形象细节；点击放大灯箱虽已实现（v349），大图 210px 在手机上仍偏小 | 保持点击放大查看（onclick=openAvatarPreview、遮罩/Esc 关闭、兑换装备入口不变），仅放大尺寸：商城卡片 `avatarArtHtml(item, 48→72)`、`.avatar-thumb-btn` 54→76px；灯箱 `.avatar-preview-big` 210→280px、卡片宽度 min(340px,92vw)→min(380px,94vw)；「我的形象」卡 `.avatar-frame` 54→72px、默认 emoji 字号 30→40px、`renderAvatarHtml` 内联 54→72px；`.art-stage` 角标 18→22px、字号 12→14px；新增 TC-078 静态+vm 双校验；SW v357→v360 | TC-078 |

---

## 三、回归测试用例

> 测试手机号统一使用测试号或已授权号码，不在用例中暴露真实手机号。

| 用例 ID | 场景 | 前置条件 | 操作步骤 | 预期结果 | 优先级 |
|---|---|---|---|---|---|
| TC-001 | WorkBuddy 站点验证码发送成功 | 打开正式入口 `?sharecode=ECJMTYB3H4`，SDK 已加载 | 输入测试手机号 → 点击「获取验证码」 | 请求路径为 `/.cloud/auth/v1/verification`，返回成功，提示「验证码已发送」，页面不出现 `Load failed` | P0 |
| TC-002 | GitHub Pages / PWA 点头像在当前页打开登录页，不外跳浏览器 | 打开 `https://meedy2023.github.io/english-learning-app/` 或主屏 PWA | 点击顶栏 👤 | URL 不变（无 `autologin=1`、无外跳导航）；当前页 `view-login` 变为 active；不出现系统 Safari 接管/地址栏透出；网络面板无 `OPTIONS /verification` 请求（v339 起不再自动跳转，见 BUG-PWA-002） | P0 |
| TC-003 | GitHub Pages 点击获取验证码 | 同 TC-002 | 在当前页登录页点击「获取验证码」（或调用 `sendCode`） | 不发起云端请求；提示「云登录请前往 WorkBuddy 站点」；登录页内「前往云同步入口」链接由用户自主点击（`target=_blank`）才跳转 | P0 |
| TC-004 | 验证码发送首次网络失败 | Mock `sendOtp` 第 1 次 reject `Load failed`，第 2 次成功 | 点击「获取验证码」 | `sendOtp` 被调用 2 次；最终提示「验证码已发送」 | P0 |
| TC-005 | 验证码发送连续两次网络失败 | Mock `sendOtp` 两次均 reject | 点击「获取验证码」 | `sendOtp` 被调用 2 次；提示「网络不稳定，请检查网络后重试」，无英文原文 | P0 |
| TC-006 | 验证码校验首次网络失败 | 已成功获取验证码；Mock `verifyOtp` 第 1 次 reject `Failed to fetch` | 输入验证码 → 点击「登录」 | `verifyOtp` 被调用 2 次；登录成功并自动同步 | P0 |
| TC-007 | 验证码校验业务错误 | 输入错误验证码 | 点击「登录」 | 显示云端返回的中文业务错误（如「无效的验证码」），不自动重试 | P0 |
| TC-008 | 黑名单号码业务错误 | 使用被短信黑名单拦截的测试号 | 点击「获取验证码」 | 显示服务端错误描述，不显示 `Load failed`，不重试 | P1 |
| TC-009 | 验证码输入框和登录按钮默认可见 | 进入登录页 | 目视检查 | 验证码输入框、登录按钮均默认显示，无隐藏/折叠 | P1 |
| TC-010 | 登录页控件布局一致 | 进入登录页 | 检查手机号行、验证码行、返回按钮 | 高度 42px、圆角 10px、字号 14px 风格一致；按钮不挤压输入框 | P1 |
| TC-011 | Service Worker 版本更新 | 发布新版本后首次打开 | 查看 `sw.js` 与页面资源 | `CACHE` 为 `english-app-v327`；页面为最新代码 | P0 |
| TC-012 | 自动同步方向正确 | 已登录，本地与云端均有数据 | 修改本地数据 → 等待自动同步；再只改云端 → 刷新页面 | 本地变化上传；仅云端变化时下载；`cloudsync_meta_<uid>` 不出现在上传数据中 | P0 |
| TC-013 | 发布包体积检查 | 准备发布 WorkBuddy 站点 | 运行 `python sync_publish.py`，把 WorkBuddy 发布目录指向 `publish/` | `publish/` 与 `docs/`（排除 `audio/`）逐字节一致，约 4.5MB 无 413；无需搬移音频 | P0 |
| TC-014 | 正式入口链接完整 | 任意入口 | 检查链接 | 链接包含 `?sharecode=ECJMTYB3H4`；资源无 403；使用正确网站应用 key | P0 |
| TC-015 | mock 测试隔离 | 本地 CDP 验证 | 拦截 CDN 脚本或使用独立 user-data-dir | mock SDK 未被真实 SDK 覆盖；断言通过 | P2 |
| TC-016 | 非云域名点头像在当前页打开登录页（不外跳） | 本地 CDP，`CloudSync.canLogin()` 返回 false | 调用 `openLogin()` | 无外跳导航请求（无 `autologin=1`、`location.href` 未变化）；当前页 `view-login` active；`openLogin` 源码不含 `autologin`/`location.href`，含 `switchView('login')`（v339 起，见 BUG-PWA-002） | P0 |
| TC-017 | autologin 参数自动打开登录页 | 云站点打开 `?autologin=1&sharecode=...` | 页面加载完成 | 自动进入登录视图；`autologin` 参数被清理，`sharecode` 保留 | P0 |
| TC-018 | 本地开发域名不受影响 | `http://127.0.0.1:8765/index.html` | 点击头像 | `canLogin()` 为 true，正常打开登录页，不触发跳转 | P1 |
| TC-019 | 登录成功后自动回首页 | 已进入登录页并选好年级；mock SDK 使 `verifyOtp`/数据库操作成功 | 获取验证码 → 输入验证码 → 点击「登录」 | 同步完成后 `currentView==='home'`，首页 active、登录页不再 active，顶栏标题恢复「📚 英语学习」；不展示「已登录」停留页；`loginReturnView` 重置为 `home` | P0 |
| TC-020 | 设置页无登录内容，顶栏入口保留 | 打开应用 | 点击设置齿轮进入设置页；检查顶栏 👤 | 设置页不含「账号与云同步」「登录 / 云同步」文字，`[onclick*="openLogin"]` 入口数为 0（「数据备份」分组已按 TC-062 移除）；顶栏 👤 可见、`onclick=openLogin()`，点击可正常进入登录页 | P1 |
| TC-021 | 验证码有效期内可正常登录 | 登录页，已获取验证码 | 获取验证码后立即输入正确验证码点击「登录」 | 验证码框下显示「N 秒内有效」（≤300 且递减）；登录成功并自动跳首页 | P0 |
| TC-022 | 验证码超过 5 分钟被拒绝 | 已获取验证码；mock `Date.now()` 前进 6 分钟 | 输入验证码点击「登录」 | 停留登录页，`pendingOtp` 被清除；提示元素显示「验证码已过期，请重新获取」；toast 同文案；需重新获取验证码 | P0 |
| TC-023 | 手机号与验证码不匹配被拒绝 | 已用手机号 A 获取验证码 | 换成手机号 B 点击「登录」 | 停留登录页，提示「请先获取验证码」，不发起云端校验 | P1 |
| TC-024 | 短信限流错误显示中文提示 | mock `sendOtp` 返回 `Your phone can receive up to 1 text message per minute.` | 点击「获取验证码」 | toast 显示「操作太频繁：同一手机号 1 分钟只能发送 1 条验证码，请稍后再试」，不出现英文原文 | P0 |
| TC-025 | 发送成功后 60 秒重发冷却 | 登录页未登录 | 点击「获取验证码」后连续点击按钮 | 按钮显示「N s 后重发」且禁用；冷却期间重复点击不再调用 `sendOtp`；期间 `render()` 重绘后倒计时状态保持 | P0 |
| TC-026 | 冷却结束后恢复可点 | 已处于 60 秒冷却中 | mock `Date.now()` 前进 61 秒或直接等待 | 按钮恢复「获取验证码」且可点击，可再次发送 | P1 |
| TC-027 | 登录页输入框与按钮左右对齐 | 顶栏 👤 进入登录页（未登录） | 用 CDP 读取 `#cloud-phone`/`#cloud-code`/两个按钮的 `getBoundingClientRect()` | 两个输入框 left/right/width 完全一致；「获取验证码」与「登录」按钮 left/right/width 完全一致（均 96px） | P1 |
| TC-028 | 返回按钮为轻量样式且功能正常 | 登录页 | 检查返回按钮计算样式；点击「← 返回」 | 按钮无边框、透明背景、13px 文字，不占主视觉；点击后调用 `closeLogin()` 回到进入前视图 | P1 |

### 首屏秒开（v326）

| 用例 ID | 场景 | 前置条件 | 操作 | 预期结果 | 优先级 |
|---|---|---|---|---|---|
| TC-029 | 首屏骨架先于脚本绘制 | 清缓存冷启动，禁用 HTTP 缓存 | CDP 注入 MutationObserver 记录 `#app-skeleton` 出现/消失时刻，读取 FCP | 骨架在 50ms 内出现且早于 FCP；骨架消失时年级列表已渲染完成；无白屏 | P0 |
| TC-030 | 阻塞脚本已延后 | 查看 `index.html` | 检查 `<head>` 与文档末尾脚本顺序 | `head` 内只有 async 云 SDK；`api-shim.js` 与内联 fflate 位于主脚本之前、文档末尾，不阻塞首屏绘制 | P0 |
| TC-031 | 冷启动首屏指标达标 | 同环境对比 v325 与 v326 | CDP 读取 `performance.getEntriesByType('paint')` | FCP 由约 388ms 降至约 100ms 以内；DCL 由约 367ms 降至约 150ms 以内 | P0 |
| TC-032 | 延后后功能无回归 | 新版页面加载完成 | 调用 `pkEncode`/`pkDecode`、`openLogin()`、`openGrade('三年级')` | PK 挑战码可正常编解码；登录页正常打开且面板非「正在加载」；首页渲染出 13 个模块卡片 | P0 |
| TC-033 | 骨架屏异常兜底 | 主脚本被拦截不执行 | 等待 15 秒 | 骨架自动隐藏，不出现永久遮罩 | P1 |
| TC-039 | 首屏年级列表不被大文件解析拖累 | 新版 api-shim，禁缓存 | CDP 覆盖 fetch 令 `toefl.json`（1.1MB）永不 resolve，加载首页 | `#grade-grid` 6 个年级卡在约 1s 内渲染、骨架屏随之消失，视图为 `view-grade`；v360 起 `/api/grades` 同步返回 6 个固定年级，首屏不等待任何 JSON，全量数据改为 `load` 后空闲预载 | P0 |
| TC-079 | 首次打开免二次重载、秒开 | 全新浏览器 profile（无 localStorage、无 SW、无 HTTP 缓存）；CDP 4x CPU + 1.5Mbps/100ms 节流 | `node tests/regression/verify_first_open_no_reload.js` + CDP `cdp_flow.mjs`（本地 gzip+多线程静态服） | ① 首次导航只有 1 个 Document 请求（修复前为 2 个：首次 FCP≈4.6s 且有二次整页下载；修复后 FCP≈0.7s、年级卡≈2.1s，二次打开 FCP≈0.12s）；升级旧标记时仅额外重载 1 次；② SW 首次安装 activate 不通知重载、有旧缓存才通知；③ 页面收到同版本 app-reload 不重载；④ SW 预缓存不含 6 个 data JSON 与 share-cover；⑤ 预载 2 个脚本、骨架兜底 15s、grades 同步零 fetch、api-shim 求值阶段 0 个数据请求；27 断言全 PASS | P0 |
| TC-080 | 弱网首屏白屏窗口压缩 + 启动脚本挂起兜底 | 全新 profile；CDP 4x CPU + 1.5Mbps/100ms（另测 20Mbps/30ms、线上站、api-shim 挂起/加载失败/断网） | `node tests/regression/verify_external_app_boot.js` + `perf/cdp_resilience.mjs` | ① index.html 无内联主脚本，主脚本外置为 app.min.js（392KB、source-sha1 对齐 660KB 源码）、index gzip<13KB；② app.min.js/api-shim/points-shop/fflate 四条 defer 顺序正确，大 CSS 外置 styles.css 非阻塞 preload；③ 8s 兜底脚本位于 api-shim 前，含撤骨架/6 年级卡/点击重载/已渲染直接返回；④ SW v364 预缓存 app.min.js/styles.css/fflate.js、HTML stale-while-revalidate 缓存优先、不含 data JSON；⑤ 69 断言全 PASS；实测 1.5Mbps FCP≈0.9s（v359≈2.0s）、年级卡≈2.0s（v359≈3.2s）；api-shim 挂起 8s 出兜底年级卡不再空转 | P0 |
| TC-081 | 弱网首屏仍白屏：首绘前字节过重（大 CSS/fflate/自愈脚本阻塞 + 未压缩 app.js） | 全新 profile；CDP 4x CPU + 0.5Mbps/300ms（另测 1.5Mbps/100ms、20Mbps/30ms、线上站、重复打开/断网） | `node tests/regression/verify_weaknet_boot.js` + `perf/cdp_resilience.mjs` | ① 首绘前（到骨架结束）字节 gzip < 6KB，关键内联 CSS < 2KB 且覆盖骨架布局/动画，首绘前无渲染阻塞 stylesheet/同步脚本；② 50KB 大 CSS 外置 styles.css（preload+onload 非阻塞、noscript 兜底），33KB fflate 外置 fflate.js（defer 先于主脚本），最大内联 script < 8KB；③ 自愈脚本后置到骨架之后；④ app.min.js 392KB（源码 sha1 校验、< 450KB、顶层入口名保留），index 不再请求 660KB 源码；⑤ SW HTML stale-while-revalidate（缓存优先+后台刷新、ignoreSearch）+ 预缓存 styles.css/fflate.js/app.min.js；31 断言全 PASS；线上 index gzip 38.6KB→11.7KB、首绘前关键字节再降；重复打开走 SW 缓存零网络等待 | P0 |
| TC-082 | 底部导航在 defer 主脚本下正常渲染 | 全新 profile；线上/本地首页 | `node tests/regression/verify_external_app_boot.js` + CDP `cdp_nav.mjs` | ① app.js/app.min.js 用 insertAdjacentHTML 写入 `.bottom-nav`，无 document.write；② 年级/KET/小托福/拼读 4 个入口齐全且 `position:fixed`；③ CDP 实测首页 `.bottom-nav` 存在、4 入口可见、年级卡 6 个正常 | P0 |
| TC-083 | 底部导航运行时端到端守卫（防静默丢失） | 自启 headless Chrome + 内置静态服务指向 `publish/`；TC-082 静态断言之外的运行期校验 | `node tests/regression/verify_bottom_nav_runtime.mjs` | ① 6 个年级卡渲染完成；② `.bottom-nav` 存在、`position:fixed` 且贴视口底部、可见且高度>0；③ 4 入口齐全；④ 点击 KET 入口导航高亮同步且导航仍在；⑤ 全程无 console error/未捕获异常。已做反向验证：删掉导航注入时 7 项 FAIL、非零退出；恢复后 8 项全 PASS | P0 |
| TC-084 | 白屏卡点全场景运行时矩阵（防各种静默白屏回归） | 自启 headless Chrome + 内置静态服务指向 `publish/`；每场景独立进程，100ms 采样，判定首绘(FCP)后连续空白>1s 或终态无年级卡/兜底卡即 FAIL | `node tests/regression/verify_whitescreen_matrix.mjs` | 覆盖 10 场景：stall_appmin/fail_appmin/stall_shim/stall_fflate/fail_styles/stall_all3/js_error/extreme_slow(0.3Mbps/400ms/6xCPU)/upgrade_cycle/no_storage(隐私模式)。实测全部 PASS：FCP 0.6~1.3s，骨架与年级卡间隙最大 228ms，首绘后白屏窗口一律 0ms；脚本挂起/失败均由 8s 兜底出 6 年级卡 | P0 |
| TC-085 | SW 导航硬超时 + 内联兜底壳（防 iOS 冷启动缓存清空/冻结 SW 永久白屏） | 静态校验 + vm 内真实执行 sw.js 的 fetch 监听器，注入「缓存清空 + fetch 永久挂起 + preloadResponse 永久挂起」等分支；测试把 2500ms 超时压缩为 80ms 加速 | `node tests/regression/verify_nav_hard_timeout.js` | ① 存在 NAV_TIMEOUT_MS/NAV_DEADLINE/firstValid/inlineShell/resolveNavigation，HTML 分支用 `respondWith(resolveNavigation(...))`，缓存查询/网络/preload 全部纳入竞速且 firstValid 忽略 null 防抢跑；② 兜底壳内联样式+6 年级卡+retry，双份 sw.js 字节一致纯 LF；③ 运行时 6 分支：缓存清空+fetch/preload 双挂起、缓存查询挂起、网络 reject 均在硬超时内交出自包含 HTML；缓存命中毫秒级返回真实缓存、网络成功返回真实 HTML、preload 空值不抢跑；④ 32 断言全 PASS，任何分支 `respondWith` 都不会无期限挂起 | P0 |
| TC-086 | SW 冷启动慢缓存查询不饿死网络阶段（防「白屏后内容长时间不出 / 只出重试页」） | 静态校验两阶段独立超时 + vm 内真实执行 sw.js 的 fetch 监听器，注入「缓存查询很慢(200ms)最终返回空 + 网络很快(40ms)返回真实 HTML」；测试压缩计时（缓存 20ms/网络 80ms）加速 | `node tests/regression/verify_coldstart_cache_starvation.js` | ① 存在 CACHE_TIMEOUT_MS 且小于 NAV_TIMEOUT_MS、缓存阶段用 `deadline(CACHE_TIMEOUT_MS)`、网络阶段用全新 `netTimer` 并传给 `firstValid(racers, netTimer)`、不再 `cached===NAV_DEADLINE→inlineShell`；② 运行时 4 分支：慢缓存+快网络拿到真实 HTML 而非兜底壳、缓存挂起网络仍拿满预算、慢缓存+网络挂起仍在硬超时内出壳、正常缓存命中仍返回缓存（不破坏秒开）；③ 已用旧共享 timer 代码反向验证核心场景必 FAIL；④ 14 断言全 PASS | P0 |

### 积分消费 P0（纯逻辑层，无 UI）

| 用例 | 场景 | 前置 | 操作 | 预期 | 优先级 |
|---|---|---|---|---|---|
| TC-040 | earn 与 checkout 链路隔离 | `verify_points_shop_p0.js` | 先 `mockEarn(total+10)`，再 `checkout('avatar_pixel')` | earn 前后 `wallet_<UID>` 键不存在；checkout 前后 `points_<UID>` 原始字符串完全不变；余额随 total 增加而增加但不写 spent | P0 |
| TC-041 | 余额公式与成功购买 | total=500，spent=0 | `checkout('avatar_pixel')`（价 200） | 返回 `ok/reason:'ok'`；spent=200、balance=300；orderId=`UID:itemId`；背包拥有且自动装备 avatar 槽；流水 1 条；回调触发 1 次 | P0 |
| TC-042 | 异常分支零写入 | total=100 / 不存在的商品 / 等级不足 / 重复购买 | 分别 checkout | 依次返回 `insufficient` / `not_found` / `low_level` / `owned`；余额不足时 wallet/inv/ledger/points 四键快照完全不变、无回调；重复购买不重复扣减与记流水 | P0 |
| TC-043 | 事务回滚与损坏数据容错 | 注入 `setItem` 在第 3 步抛错；wallet/inv/ledger 写入非法 JSON | 执行 checkout | 失败返回 `reason:'error'` 且三键全部回滚到购买前、余额不变、未拥有、无流水、无回调；损坏数据视为空态后可正常购买 | P0 |
| TC-044 | 脚本入库且无浏览器依赖 | 换机器 / 清理临时工作区后 | `node --check` + `node tests/regression/verify_points_shop_p0.js` | 43 个断言全 PASS；脚本位于仓库内、不依赖 CDP/本地服务/临时绝对路径 | P1 |

### 云同步方向（换设备首次登录，mock 纯逻辑）

| 用例 | 场景 | 前置 | 操作 | 预期 | 优先级 |
|---|---|---|---|---|---|
| TC-045 | 新设备首次登录必须先拉云端，不得覆盖进度 | mock `localStorage` 无 `cloudsync_meta_<新UID>`、本机积分 0；云端 `player_state.data.points.total=1200` | `node tests/regression/verify_new_device_first_login.js`（直接抽取 `frontend/index.html` 的 `_syncKeys` / `CloudSync` 源码，mock SDK 走完整 `sendCode → login → syncNow`） | 同步方向为 PULL；本机 `points_<新UID>` 恢复为 `total:1200`；云端数据未被覆盖；push 次数为 0。老设备「本地未变→pull」「本地有变→push」、新设备「云端为空→push」均 PASS；9 断言全绿 | P0 |

### 积分商城 P1（同步白名单 + 导入合并）

| 用例 | 场景 | 前置 | 操作 | 预期 | 优先级 |
|---|---|---|---|---|---|
| TC-046 | 消费四键进入同步白名单 | mock localStorage 含 `points_/wallet_/inv_/ledger_/voucher_<UID>`、`shop_device_id`、无关键 | `node tests/regression/verify_shop_sync_p1.js`（抽取真实 `_syncKeys`） | 四键全部被收集并纳入 `player_state` 快照；`shop_device_id` 与无关键不收集 | P0 |
| TC-047 | 跨设备导入合并，余额不被回滚 | 本机 total=800/spent=200/流水 1 条；备份 UID 不同、total=500/spent=999/流水 2 条（含重复 orderId） | 运行 `verify_shop_sync_p1.js` 场景 2 | ledger 按 orderId 去重剩 2 条；`wallet.spent=420`（流水重算，不是 999）；`points.total=800` 不被回滚；`inv.owned` 并集、`equipped` 取 updatedAt 新者；voucher 已核销态优先且新券按 id 并入；备份键迁移到当前 UID | P0 |
| TC-048 | 老备份与损坏数据容错 | 双方都无流水但 `wallet.spent=200`；或 wallet/ledger/inv/voucher 为非法 JSON | 运行 `verify_shop_sync_p1.js` 场景 3/4 | 无流水时保留 spent=200 而不是清零；非法 JSON 按空态处理，导入整体不抛异常；16 断言全 PASS | P1 |

### 积分商城 P2（独立视图 + 风格 B）

| 用例 | 场景 | 前置 | 操作 | 预期 | 优先级 |
|---|---|---|---|---|---|
| TC-049 | 商城独立视图与入口挂载 | 新版 `index.html` | 检查 `view-shop`、`points-shop.js` 加载、积分详情「🏬 逛商城」、首页商城卡、`sw.js` 预缓存 | 商城为独立视图，不与积分弹窗共用 `_pointsPrevSub`；积分详情显示「可用余额」与逛商城按钮；首页模块网格末位是商城卡；SW v329 且预缓存 `points-shop.js` | P0 |
| TC-050 | 等级条与商品四状态 | mock 余额 500、含 common/epic/legendary 商品 | `node tests/regression/verify_shop_ui_p2.js` 场景 3/4 | 等级阈值 0/100/6000 对应 Lv.1/2/7；余额条显示 Lv 与「距下一级还差 N 分」；商品卡有普通/史诗文字标签 + 左边框色；可兑换/余额不足半透明/已装备禁用/已拥有可装备/等级不足禁用均正确 | P0 |
| TC-051 | 余额不足引导不写“积分不足” | 商品 200 分、余额 50 分、连续学习 7 天 | 运行 `verify_shop_ui_p2.js` 引导与卡片断言 | 显示「再攒 150 分就能解锁」+ 差额进度条 + streak；入口按单次得分降序取前三条（测验满分 +10 在首位）；点击「测验满分」直达 quiz 视图；全页面与 P2 代码无「积分不足」字样 | P0 |
| TC-052 | 兑换/装备/庆祝/静默同步闭环 | mock `Store.checkout` 成功与 `insufficient` 分支 | 运行 `verify_shop_ui_p2.js` 场景 6 | 成功：调用 checkout 一次、触发静默 `syncNow` 一次、出现全屏徽章庆祝、toast 含「解锁成功」、列表重绘；余额不足：不调用云同步、toast 用「再攒 N 分」；装备调用 `Inventory.equip` 且 toast 含「已装备」；42 断言全 PASS | P0 |

### 缓存强制更新（v330）

| 用例 | 场景 | 前置 | 操作 | 预期 | 优先级 |
|---|---|---|---|---|---|
| TC-053 | 清缓存后仍显示旧页面，强制刷新自愈 + 首次进入不重载 | 设备残留旧 SW + 旧 HTML 缓存（`__app_ver`=旧版本）；另测全新设备无标记无 controller | `node tests/regression/verify_cache_buster.js` | ① 首次进入（无标记且无旧 SW controller）：不注销/不清缓存/不重载，直接写标记 v364、不发 version 探针；② 旧版升级（标记 v329）：注销全部 SW、写标记 v364、只删 HTML 缓存条目（音频保留）、带 `_v=v364` 且保留 sharecode 重载；③ localStorage 被清但旧 SW 仍 controller：仍清理 + 重载；④ 再次进入：不注销/不清/不重载；⑤ SW 注册 URL 透传查询串；双份一致、纯 LF、禁缓存 meta 存在；22 断言全 PASS | P0 |

### 桌面 PWA 版本卡旧修复（v331）

| 用例 | 场景 | 前置 | 操作 | 预期 | 优先级 |
|---|---|---|---|---|---|
| TC-054 | 桌面 PWA 图标版本号卡旧、死锁自愈 | 旧 SW + 旧 HTML 缓存，版本号靠 fetch sw.js 读到旧值，`__app_ver` 标记可能被污染为 v330 | `node tests/regression/verify_pwa_version_fix.js` | ① head 含 `app-version=v364` meta，版本号直接读内嵌值、不发 fetch；② 无 meta 的老页面兜底 fetch 透传 sharecode + no-store；③ 标记为 v330（旧）时强制注销 SW、只删 HTML 缓存（音频保留）、写标记 v364、带 `_v=v364` 且保留 sharecode 重载；④ 标记已 v364 时不清理不重载；⑤ `clearAppCache` 注销 SW + 删 english-app 缓存 + 清标记 + 带 `_v=v364` 重载；⑥ SW 注册透传查询串并触发 update；19 断言全 PASS | P0 |

| TC-061 | 缓存死锁：旧 HTML 内嵌版本==本地标记时仍能自愈到最新版 | 设备旧 SW 喂回旧 HTML（内嵌版本=旧值），`__app_ver` 标记恰好等于该旧值，服务端已上线新版本 | `node tests/regression/verify_version_probe.js` | ① `version.json` 存在、双份一致、版本=v364；② 快路径：标记≠内嵌时注销 SW + 重载到线上版本；③ 死锁兜底：标记==内嵌旧版 v336 但线上 v364 时，`fetch version.json`（透传 sharecode + no-store）→ 注销旧 SW + 重载到 v364；④ 桌面 PWA 无 sharecode 时自愈重载与 SW 注册都补默认 sharecode=ECJMTYB3H4；⑤ SW `activate` 清理旧缓存并 `clients.matchAll` 通知 `app-reload`，页面监听后重载；⑥ sw.js 不预缓存 version.json（探针须走网络）；⑦ 双份一致、内嵌/SW 均 v364、纯 LF；22 断言全 PASS | P0 |

### 设置页备份/恢复移除（v339）

| 用例 | 场景 | 前置 | 操作 | 预期 | 优先级 |
|---|---|---|---|---|---|
| TC-062 | 设置页无备份/恢复数据入口 | 设置页早期含「💾 数据备份」分组与云同步已启用 | `node tests/regression/verify_settings_backup_removed.js` | ① `view-settings` 区块无「💾 数据备份」「☁️ 全部数据」「打包成一个文件」文案，无 `exportAllData()`/`importAllData()` 按钮、无「建议定期备份」提示；② 全页无「💾 数据备份」残留；③「ℹ️ 关于」分组的教材版本/应用版本/清除缓存完整保留；④ `view-settings` div 开闭标签平衡；⑤ 底层 `_syncKeys`/`exportAllData`/`importAllData` 函数保留供 TC-045~048 抽取；⑥ 双份逐字节一致、纯 LF、内嵌/SW/version.json 均 v364；21 断言全 PASS | P2 |

### 点击头像留在当前 App（v339）

| 用例 | 场景 | 前置 | 操作 | 预期 | 优先级 |
|---|---|---|---|---|---|
| TC-063 | 点击头像在当前 App 打开登录页，不外跳浏览器 | 主屏 PWA / 非云域名，顶栏头像已显示装扮 | `node tests/regression/verify_avatar_stay_in_app.js` + CDP `cdp_autologin_nav_verify.py` / `cdp_autologin_verify.py` | ① `openLogin()` 函数体内无 `window.location.href`/`autologin`/`CloudSync.home`/`location.replace`/`_blank`；② 保留 `switchView('login')` + `CloudSync.render()` + `loginReturnView`；③ 保留 `?autologin=1` URL 参数自动开登录页历史入口；④ 登录页保留「前往云同步入口」用户主动 `target=_blank` 链接；⑤ CDP 场景：非云域名点击头像 URL 不变、`view-login` active、无外跳导航请求；⑥ 双份逐字节一致、纯 LF、内嵌/SW/version.json 均 v364；18 断言全 PASS | P0 |
| TC-064 | 单入口归一：所有入口跳到 WorkBuddy 官方地址 | 从 GitHub Pages 或任意非官方域名打开 App | `node tests/regression/verify_single_entry.js` | ① 单入口归一位于顶部自愈脚本块内，用 `location.hostname` 判断（vm 桩无该值自动跳过）、`typeof _host === 'string'` 保护；② github.io 访问 → `location.replace` 到 `https://english-learning-ket.app.workbuddy.host/`、固定带 `sharecode=ECJMTYB3H4`、透传 `grade`/`view`/`_v`、随后 `return` 不与自愈重载竞争；③ 官方域名 / `127.0.0.1` / `localhost` / `file:` / vm 桩无 hostname 均不跳转；④ `AUDIO_ORIGIN` 仍指向 github.io 静态 mp3（音频 CDN 保留，跳转只作用于 index.html）；⑤ `openLogin()` 未恢复外跳，与单入口不冲突；⑥ 双份逐字节一致、纯 LF、内嵌/SW/version.json 均 v364；28 断言全 PASS | P0 |
| TC-065 | 云同步落地后顶栏头像刷新、装备立即上云 | 登录态，商城已装备头像装扮；云同步从云端拉取含装备数据 | `node tests/regression/verify_cloud_avatar_sync.js` | ① vm 桩真实执行 `doApply`：`applyRemote` 落地后调用 `updateTopAvatar()`（核心修复）；② 保留原行为：`updatePointsDisplay`/`writeMeta` 同步指纹/`updateSyncStatus`；③ 静态校验 `shopEquip` 装备成功后 `updateTopAvatar()` + `CloudSync.syncNow(true)` 立即上云且 try/catch 包裹；④ 双份逐字节一致、纯 LF、内嵌/SW 均 v364；12 断言全 PASS | P0 |
| TC-066 | 四系16款头像体系 + Q版头像框 + 旧id无感迁移 | 商城已上线头像装扮；用户可能已装备旧头像 | `node tests/regression/verify_avatar_series.js` | ① vm 加载真实 `points-shop.js`：目录16款、四系(cute/school/tech/hero)各4款、每系 stage1-4 齐全；② 12 个旧 id 全部保留且价格/needLevel 零变化（无感迁移基线逐项比对）；③ 4 个新增传说 id price400→legendary、四档稀有度齐全；④ 静态：`SHOP_SERIES`/`SHOP_STAGE_BADGE`/`avatarArtHtml`、Q版框 CSS、系列筛选页签 `data-shop-series`(5)、`setShopSeries`、`i.series===_shopSeries`、商城卡系列标签；⑤ vm 真实执行 `avatarArtHtml`：圆形框+放大 glyph+稀有度描边+阶段角标+系列渐变底，缺字段兜底不抛错；⑥ 顶栏 `updateTopAvatar` 链路保留、双份 index/points-shop 逐字节一致、纯 LF、内嵌/SW/version.json 均 v364；78 断言全 PASS | P1 |

### 商城视觉风格（v332）

| 用例 | 场景 | 前置 | 操作 | 预期 | 优先级 |
|---|---|---|---|---|---|
| TC-055 | 商城配色与应用蓝紫渐变白底风一致 | 商城 CSS/JS 已被改为橙紫游戏化配色 | `node tests/regression/verify_shop_theme.js` | ① 商城 CSS 不含 `#ff7a45/#ffb020/#ffd591/#d48806/#b57a08/#8b4fc9/#9b8cff` 等跳色；② 余额卡/选中 tab/主按钮/差额条/新角标/庆祝徽章用 `#4f9fff→#6c63ff`；③ 卡片 16px 圆角白底 + 统一阴影，装备态浅蓝底；④ 稀有度四档灰→蓝→紫→深靛紫且 CSS 与 JS 表同步；⑤ 差额引导/积分详情入口/首页商城卡用应用蓝紫；⑥ SW v364 + 内嵌 v364 + 双份一致纯 LF；40 断言全 PASS | P1 |

### 积分显示口径统一（v334）

| 用例 | 场景 | 前置 | 操作 | 预期 | 优先级 |
|---|---|---|---|---|---|
| TC-056 | 顶栏徽章与积分详情统一显示可用余额 | 总积分 1786、已兑换 960，可用余额 826；商城已就绪 | `node tests/regression/verify_points_display.js` | ① 顶栏徽章显示「🏆 826分」而非总积分 1786；② 余额变化后徽章实时刷新；③ 商城未就绪时回退显示总积分；④ 积分详情金色卡片主数字为可用积分 826，小字标注「总积分 1786 · 已兑换 960」；⑤ 余额行文案为「当前可用余额 826 分，可在商城兑换」且保留「总积分用于等级，不影响兑换」；⑥ 兑换成功后调用 `updatePointsDisplay` 同步刷新徽章，同时仍渲染商城并静默云同步；⑦ 双份一致、内嵌 v364、SW v364；19 断言全 PASS | P0 |
| TC-057 | 商城图标全部与金杯图示一致 | 积分详情按钮/商城页标题/首页商城卡使用 `🏬` 图标，手机渲染成彩色礼盒 | `node tests/regression/verify_points_display.js` + `node tests/regression/verify_shop_ui_p2.js` | ① 逛商城按钮文案为「🏆 逛商城 · 用积分兑换徽章」；② 商城余额卡标题/视图标题/首页商城卡共 3 处为「🏆 积分商城」，全页无残留 `🏬`；③ P2 测试桩图标断言同步为 `🏆`，43 断言全 PASS；④ 双份 index.html 逐字节一致、纯 LF；verify_points_display 21 断言全 PASS | P1 |

### 头像换装 P3（v334）

| 用例 | 场景 | 前置 | 操作 | 预期 | 优先级 |
|---|---|---|---|---|---|
| TC-058 | 兑换的头像装扮真实可见且刷新保持 | 已装备 avatar 类装扮（如 avatar_hero 史诗 / avatar_unicorn 传说） | `node tests/regression/verify_avatar_p3.js` | ① 未装备显示默认 👤 + 引导文案；② 装备后渲染 glyph + 稀有度渐变边框 + 装扮名 + 稀有度标签；③ 数据取自 `Inventory.equipped('avatar')`（inv_<UID>），模拟刷新后仍渲染已装备装扮；④ 非 avatar 类/无效 id 回退默认且不抛错；⑤ 商城余额卡与积分详情两处挂载 `renderAvatarHtml()`；⑥ 双份一致纯 LF、内嵌 v364、SW v364；21 断言全 PASS | P0 |

### 积分页备份/导入移除（v335）

| 用例 | 场景 | 前置 | 操作 | 预期 | 优先级 |
|---|---|---|---|---|---|
| TC-059 | 积分页无备份/导入入口，底层同步函数保留 | 积分详情页已移除备份区块 | `node tests/regression/verify_points_backup_removed.js` | ① `showPointsDetail()` 函数体内无 `exportPoints`/`importPoints`/`exportAllData`/`importAllData` 调用，无「导出积分/导入积分/数据云备份/备份全部数据/恢复数据/建议定期导出备份/导出备份」文案，无 `#fff7e6`/`#ffd591` 提示色；② 保留逛商城入口、可用余额说明、学习统计（头像预览已移到顶栏头像，积分页不再展示）；③ 无 `function exportPoints`/`function importPoints` 定义；④ 底层 `_syncKeys`/`exportAllData`/`importAllData` 函数保留供同步回归抽取（设置页 UI 移除见 TC-062）；⑤ 首次提示改为「查看详情和兑换徽章」且无「导出备份」；⑥ 双份逐字节一致、纯 LF、内嵌 v364、SW v364；30 断言全 PASS | P2 |

### 顶栏头像换装（v336）

| 用例 | 场景 | 前置 | 操作 | 预期 | 优先级 |
|---|---|---|---|---|---|
| TC-060 | 顶栏个人头像显示装备形象，积分页不展示预览 | 已装备 avatar 类装扮（如 avatar_hero 史诗 🦸） | `node tests/regression/verify_top_avatar.js` | ① 未装备时顶栏 `#login-btn` 为 👤、title「账号与云同步」、默认背景；② 装备后顶栏头像变装扮 glyph，title 含装扮名+稀有度且保留登录入口提示，背景稀有度渐变+描边；③ 无效 id/非 avatar 类回退默认不抛错；④ `shopBuy`/`shopEquip`/切页/启动均调用 `updateTopAvatar` 即时刷新与刷新后保持，`#login-btn` 点击仍是 `openLogin()`；⑤ 积分详情页无 `renderAvatarHtml`/`avatar-preview`，商城余额卡保留 1 处；⑥ 双份一致、纯 LF、内嵌 v364、SW v364；24 断言全 PASS | P1 |

### 发布与目录绑定（v326）

| 用例 ID | 场景 | 前置条件 | 操作 | 预期结果 | 优先级 |
|---|---|---|---|---|---|
| TC-034 | 官方站点部署后链接与登录不变 | 已改 `sync_publish.py` 生成的 `publish/` 内容 | 部署 `C:\Users\omap\english_app\publish`，打开返回的分享链接 | 分享链接仍为 `https://english-learning-ket.app.workbuddy.host/?sharecode=ECJMTYB3H4`；不出现新分享链接；页面为最新版本；点击 👤 走原云登录链路；误建站点 `english-learning-ket-10819...` 返回 404 | P0 |
| TC-035 | 音频分流未被破坏 | 官方站点与 GitHub Pages 均已发布 | 两站点分别打开需要发音的页面，抓音频请求 URL 与状态码 | WorkBuddy 站点音频请求指向 `https://meedy2023.github.io/english-learning-app/audio/...` 且返回 `200 audio/mp3`；GitHub Pages 站点走同源 `audio/...` 且 200；`AUDIO_ORIGIN` 不得改为空串或相对路径 | P0 |
| TC-036 | 双份文件一致且 LF 换行 | 修改 `index.html` / `sw.js` 后 | `git diff --numstat` 查看改动行数；`verify_publish_sync.py` 全量校验 | `frontend` 与 `docs` 的 `index.html`/`sw.js` 同步改动；diff 为个位数行而非整文件（CRLF 计数为 0）；`publish/` 与 `docs/`（排除 audio）逐字节一致 | P0 |
| TC-037 | 构建脚本不重复注入 api-shim | 运行 `python build_static.py` 后 | 检查 `docs/index.html` 中 `api-shim.js` 出现次数与位置 | 恰好出现 1 次，且位于文档末尾主脚本之前；`<head>` 内无同步 `api-shim.js` 脚本；FCP 不回退 | P1 |
| TC-038 | 回归脚本入库且可运行 | 换机器 / 清理临时工作区后 | 检查 `tests/regression/` 文件齐全；按 README 起前置服务后逐个运行 | 核心脚本与 README 均在仓库内、无 `D:\workbuddy` 临时路径依赖；`py -3 -m py_compile *.py` 全通过；`verify_publish_sync.py` 无外部路径仍 PASS；`verify_login_regression.py` 的 TC-002/003 均 PASS | P1 |

---

## 四、自动化验证参考

核心 CDP 脚本已入库到 `tests/regression/`（与用例一一对应，换机器/清理工作区不丢失）。运行前置条件、完整清单与用例映射见 `tests/regression/README.md`。主要脚本：

- `cdp_login_fix_verify.py`：验证网络重试、业务错误与中文提示。
- `cdp_login_loadfailed_probe.py`：抓取线上登录请求、响应体与控制台错误。
- `cdp_ghpages_cloud_probe.py`：验证 GitHub Pages 域名跨域预检失败链路。
- `cdp_autosync_test2.py`：验证自动同步方向与指纹。
- `cdp_autologin_verify.py` / `cdp_autologin_nav_verify.py`：验证非云域名点头像自动跳转。
- `cdp_e2e_autologin.py`：验证 GitHub Pages → 云站点自动打开登录页端到端链路。
- `cdp_login_home_verify.py`：验证登录成功后自动跳首页（TC-019）。
- `cdp_settings_login_removed_verify.py`：验证设置页无登录内容、顶栏入口保留（TC-020）。
- `cdp_otp_ttl_verify2.py`：验证验证码 5 分钟有效期（TC-021/022/023，覆盖 Date.now 模拟过期）。
- `cdp_rate_limit_cooldown_verify.py`：验证限流中文提示与 60 秒重发冷却（TC-024/025/026）。
- `cdp_login_align_verify.py`：验证登录页输入框/按钮对齐与轻量返回按钮（TC-027/028，CDP 读取几何位置）。
- `verify_firstpaint_opt.py`：对比首屏 FCP/DCL（TC-031）。
- `verify_skeleton_timing.py`：记录骨架出现/消失时刻与 FCP 关系（TC-029）。
- `verify_firstpaint_function.py`：延后脚本后的功能回归（TC-032）。
- `verify_grades_fastpath.py`：挂起 toefl.json 验证首屏年级列表不被大文件拖累（TC-039），参数 1 为 CDP 端口、默认 9222。
- `verify_shim_function.py`：api-shim 改造后 grades/modules/words/search/progress 全接口功能回归（TC-039）。
- `verify_points_shop_p0.js`：P0 领域层 Node 单测（TC-040~TC-044），无 CDP/服务依赖，直接 `node tests/regression/verify_points_shop_p0.js`。
- `verify_new_device_first_login.js`：换设备首次登录同步方向 Node 单测（TC-045），抽取真实源码 + mock SDK，BUG-SYNC-001 已修复，9 断言全绿。
- `verify_shop_sync_p1.js`：P1 白名单与导入合并 Node 单测（TC-046~048），抽取真实 `_syncKeys`/合并代码，16 断言全绿。
- `verify_shop_ui_p2.js`：P2 商城 UI Node 单测（TC-049~052），抽取真实商城代码块 + 最小 DOM 桩，44 断言全绿。
- `verify_cache_buster.js`：缓存强制更新 Node 单测（TC-053），抽取真实自检/SW 注册脚本 + BOM 桩，覆盖首次进入不重载/升级重载/旧 SW 残留重载，22 断言全绿。
- `verify_first_open_no_reload.js`：首次打开免二次重载 Node 单测（TC-079），校验预载/骨架兜底、api-shim 加载零 fetch 与空闲预载、grades 同步返回、SW 仅升级通知重载、同版本消息守卫、预缓存瘦身与版本 v364，27 断言全绿（BUG-PERF-003）。
- `verify_external_app_boot.js`：v364 外置/压缩与启动兜底 Node 单测（TC-080），校验 index 去内联主脚本与大 CSS/fflate、styles.css 非阻塞 preload、四条 defer 顺序（api-shim→points-shop→fflate→app.min）、8s 挂起兜底、app.min.js 源码 sha1 一致与体积、SW 预缓存与 HTML 缓存优先、双份一致与纯 LF，69 断言全绿（BUG-PERF-004/005）。
- `verify_weaknet_boot.js`：v364 弱网首绘白屏治理 Node 单测（TC-081），校验首绘前字节 gzip<6KB、关键内联 CSS<2KB、最大内联 script<8KB、自愈脚本后置、app.min.js 压缩与 sha1、SW stale-while-revalidate 与预缓存、双份一致，31 断言全绿（BUG-PERF-005）。
- `verify_bottom_nav_runtime.mjs`：底部导航端到端运行时守卫（TC-083），自启 headless Chrome + 内置静态服务真实加载 `publish/`，断言 6 年级卡、导航 DOM/`position:fixed` 贴底/可见、4 入口、点击 KET 高亮同步且无 console error；8 断言全绿，反向验证删掉导航即 7 项 FAIL 非零退出（BUG-NAV-001）。
- `verify_nav_hard_timeout.js`：SW 导航硬超时 + 内联兜底壳守卫（TC-085），静态校验竞速结构与双份字节一致，vm 内真实执行 sw.js 的 fetch 监听器注入「缓存清空 + fetch/preload 双挂起、缓存查询挂起、网络 reject」验证 respondWith 有限时间交出自包含 HTML，缓存命中/网络成功/preload 空值不抢跑；32 断言全绿（BUG-PERF-007）。
- `verify_coldstart_cache_starvation.js`：SW 冷启动慢缓存查询不饿死网络守卫（TC-086），静态校验两阶段独立超时结构，vm 内真实执行 sw.js 注入「慢缓存 + 快网络」验证真实 HTML 能返回而非兜底壳；反向用旧共享 timer 代码验证核心场景必 FAIL；14 断言全绿（BUG-PERF-008）。
- `verify_pwa_version_fix.js`：桌面 PWA 版本卡旧修复 Node 单测（TC-054），抽取真实 `loadAppVersion`/自愈/`clearAppCache`/SW 注册脚本，23 断言全绿（新增死锁场景 4b）。
- `verify_shop_theme.js`：商城配色一致性 Node 单测（TC-055），抽取真实商城 CSS/稀有度表/入口内联色，校验无跳色、蓝紫统一、双份一致，40 断言全绿。
- `verify_points_display.js`：积分显示口径统一 Node 单测（TC-056~057），抽取真实 `getSpendablePoints`/`updatePointsDisplay`/`shopBuy` 片段 + 最小 DOM 桩，校验徽章与卡片显示可用余额、标注总积分/已兑换、兑换后刷新、逛商城按钮/商城页标题金杯图标且无残留 🏬，22 断言全绿（并补 updateTopAvatar 桩）。
- `verify_avatar_p3.js`：头像换装 P3 Node 单测（TC-058），抽取真实 `getEquippedAvatar`/`renderAvatarHtml` 函数 + 最小 PointsShop 桩，校验默认态/装扮渲染/稀有度取色/刷新保持/异常回退/商城卡插画 img 且积分页移除，24 断言全绿。
- `verify_points_backup_removed.js`：积分页备份/导入移除 Node 单测（TC-059），静态校验真实 `showPointsDetail` 函数体无备份入口与文案、`exportPoints`/`importPoints` 已删除、底层同步函数保留供抽取、首次提示文案更新、双份一致与版本，30 断言全绿。
- `verify_settings_backup_removed.js`：设置页备份/恢复移除 Node 单测（TC-062），静态校验 `view-settings` 无备份/恢复入口与误导文案、关于分组完整、div 平衡、底层函数保留、双份一致与版本 v364，21 断言全绿。
- `verify_avatar_stay_in_app.js`：头像点击留在当前 App Node 单测（TC-063），静态校验 `openLogin` 无外跳、保留 `switchView('login')`、历史入口兼容、双份一致与版本 v364，18 断言全绿。
- `verify_single_entry.js`：单入口归一 Node 单测（TC-064），vm 桩真实执行顶部跳转逻辑，校验 github.io→官方地址+sharecode+参数透传、官方/本地/file 放行、音频 CDN 保留、双份一致与版本 v364，28 断言全绿。
- `verify_cloud_avatar_sync.js`：云同步头像刷新 Node 单测（TC-065），vm 桩执行 `doApply` 验证落地后刷新顶栏头像、静态校验 `shopEquip` 立即上云、双份一致与版本 v364，12 断言全绿。
- `verify_avatar_series.js`：四系16款头像体系 Node 单测（TC-066），vm 加载真实 `points-shop.js` 验证四系各4款/stage齐全、12旧id价格等级零变化、4传说id、稀有度派生；静态+vm 验证 Q版头像框与系列筛选；vm 验证 Q版头像框与系列筛选、插画 img 与 art 字段；双份一致与版本 v364，98 断言全绿。
- `verify_top_avatar.js`：顶栏头像换装 Node 单测（TC-060），抽取真实 `getEquippedAvatar`/`renderAvatarHtml`/`updateTopAvatar` 函数 + 最小 DOM 桩，校验默认态/装备 glyph/插画背景图/稀有度描边/异常回退/换装兑换切页启动刷新/积分页无预览商城卡保留，26 断言全绿。
- `verify_avatar_art_assets.js`：16 款插画头像资源 Node 单测（TC-067），vm 加载真实 `points-shop.js`/`avatarArtHtml`/`renderAvatarHtml`，校验 16 张 WebP 双份一致、art 字段、SW 预缓存、顶栏背景图、双份一致与版本 v364，97 断言全绿（BUG-AVATAR-003）。
- `verify_avatar_series_palette.py`：四系色系统一 Python 单测（TC-068），PIL 采样 16 张 WebP 背景色并转 HSV，校验同系列色相区间与最大色相差、双份资源一致、SW 预缓存与版本 v364，76 断言全绿（BUG-AVATAR-004）。
- `verify_avatar_series_character.py`：同系列同角色成长递进 Python 单测（TC-069），读取 16 张真实 WebP，脸部区 MAD<0.22 校验同一角色、全图两两 MAD>0.04 校验等级差异可见，并校验双份资源一致、SW 预缓存与版本 v364，100 断言全绿（BUG-AVATAR-005/006）。
- `verify_avatar_preview.js`：兑换头像点击看大图 Node 单测（TC-070），静态校验灯箱挂载/绑定/关闭与双份一致版本 v364，vm 抽取 `shopCardHtml`/`openAvatarPreview`/`closeAvatarPreview` 真实执行，覆盖四种商品状态与关闭逻辑，39 断言全绿（BUG-AVATAR-009）。
- `verify_avatar_girl_series.js`：第5系女孩系完整性 Node 单测（TC-071），vm 加载真实 points-shop.js 校验五系20款、女孩4 id 基线/受众/stage、静态校验页签/配色/SW 预缓存、双份一致与版本 v364，30 断言全绿（BUG-AVATAR-011）。
- `verify_login_avatar_removed.js`：登录页装饰头像移除 Node 单测（TC-072），静态校验 `view-login` 无头像容器/云角标、其余内容完整、顶栏头像入口未受影响、双份一致与版本 v364，21 断言全绿（BUG-LOGIN-021）。
- `verify_shop_balance_noheader.js`：商城余额卡标题与积分移除 Node 单测（TC-073），静态校验 `renderShop()` 无标题/分数渲染、其余内容保留、顶栏入口未受影响、双份一致与版本 v364，19 断言全绿（BUG-SHOP-009）。
- `verify_shop_level_below_avatar.js`：商城等级说明移到头像下方 Node 单测（TC-074），静态+vm 双校验头像卡→等级说明→进度条顺序、默认 0 分文案、CSS 首元素布局、双份一致与版本 v364，19 断言全绿（BUG-SHOP-010）。
- `verify_level_titles_mottos.js`：幽默等级体系与座右铭 Node 单测（TC-075），静态+vm 双校验 7 名/7 座右铭对应、阈值与算法不变、各阈值点返回值、头像卡渲染座右铭、双份一致与版本 v364，47 断言全绿（BUG-SHOP-011）。
- `verify_avatar_level_gate.js`：头像按等级分档/菜鸟专属 Node 单测（TC-076），加载真实 points-shop.js 校验 20 款 needLevel 分档映射、180 分 5 款菜鸟专属、等级覆盖 1~7、真实 checkout low_level 门槛、页面「需要 Lv.」提示、双份一致与版本 v364，84 断言全绿（BUG-SHOP-012）。
- `verify_shop_filter_cleanup.js`：商城筛选区整洁化 Node 单测（TC-077），静态校验只留一行系列 tab、类型/稀有度 DOM 与状态函数移除、卡片去系列角标、引导压成一行；vm 真实执行 setShopSeries 过滤与卡片渲染；双份一致与版本 v364，30 断言全绿（BUG-SHOP-013）。
- `verify_avatar_enlarge.js`：头像区域放大 Node 单测（TC-078），静态校验商城缩略图 72px/按钮 76px、灯箱 280px、我的形象卡 72px、角标 22px、点击放大功能保持；vm 真实执行 shopCardHtml 确认传入 72px；双份一致与版本 v364，30 断言全绿（BUG-AVATAR-012）。
- `verify_version_probe.js`：缓存死锁修复 Node 单测（TC-061），抽取真实自愈脚本/SW 注册/SW activate + 最小桩，校验 version.json 探针、死锁兜底、无 sharecode 补默认值、SW activate 通知重载，22 断言全绿。
- `verify_publish_sync.py`：`publish/` 与 `docs/`（排除 audio）逐字节校验（TC-036）。
- `sync_publish.py`：生成发布目录，排除 `docs/audio`（TC-013、TC-034）。

发布前必须执行（每项勾选后才可发布）：

1. ☐ 改 `frontend/index.html` 与 `docs/index.html` 双份，保持 LF 换行 → 过 TC-036。
2. ☐ 递增 `frontend/sw.js` 与 `docs/sw.js` 的 `CACHE` 版本 → 过 TC-011。
3. ☐ 本地 CDP / mock 验证通过 → 过 TC-001~TC-033、TC-038~TC-065 中本次改动涉及的用例（按第〇节索引）；涉及积分消费改动时必跑 `node tests/regression/verify_points_shop_p0.js`；涉及同步/指纹/USER_ID 改动时必跑 `node tests/regression/verify_new_device_first_login.js`（TC-045 必须为 PASS）；涉及消费四键/导入时必跑 `node tests/regression/verify_shop_sync_p1.js`（TC-046~048 必须为 PASS）；涉及商城 UI/入口/兑换时必跑 `node tests/regression/verify_shop_ui_p2.js`（TC-049~052 必须为 PASS）；涉及商城余额卡信息层级/头像卡与等级说明顺序时必跑 `node tests/regression/verify_shop_level_below_avatar.js`（TC-074 必须为 PASS）；涉及等级名/座右铭/阈值/等级算法时必跑 `node tests/regression/verify_level_titles_mottos.js`（TC-075 必须为 PASS）；涉及头像 needLevel/等级分档/菜鸟专属时必跑 `node tests/regression/verify_avatar_level_gate.js`（TC-076 必须为 PASS）；涉及商城筛选区/系列 tab/商品卡布局时必跑 `node tests/regression/verify_shop_filter_cleanup.js`（TC-077 必须为 PASS）；涉及头像显示尺寸/点击放大灯箱时必跑 `node tests/regression/verify_avatar_enlarge.js`（TC-078 必须为 PASS）与 `node tests/regression/verify_avatar_preview.js`（TC-070 灯箱功能保持）；涉及缓存/版本更新时必跑 `node tests/regression/verify_cache_buster.js`（TC-053 必须为 PASS）。 涉及桌面 PWA 版本/版本号显示时必跑 `node tests/regression/verify_pwa_version_fix.js`（TC-054 必须为 PASS）。 涉及商城配色/视觉风格时必跑 `node tests/regression/verify_shop_theme.js`（TC-055 必须为 PASS）。 涉及积分徽章/详情显示口径/逛商城图标时必跑 `node tests/regression/verify_points_display.js`（TC-056~057 必须为 PASS）。 涉及头像换装/装扮渲染时必跑 `node tests/regression/verify_avatar_p3.js`（TC-058 必须为 PASS）。 涉及积分页备份/导入入口时必跑 `node tests/regression/verify_points_backup_removed.js`（TC-059 必须为 PASS）。 涉及顶栏头像换装时必跑 `node tests/regression/verify_top_avatar.js`（TC-060 必须为 PASS）。 涉及缓存死锁/版本探针/SW 注册时必跑 `node tests/regression/verify_version_probe.js`（TC-061 必须为 PASS）。 涉及设置页备份/恢复入口时必跑 `node tests/regression/verify_settings_backup_removed.js`（TC-062 必须为 PASS）。 涉及点击头像跳转/登录入口时必跑 `node tests/regression/verify_avatar_stay_in_app.js`（TC-063 必须为 PASS）+ CDP `cdp_autologin_nav_verify.py` / `cdp_autologin_verify.py` / `verify_login_tc002_003b.py`。 涉及单入口归一/域名判断/跳转白名单/音频分流时必跑 `node tests/regression/verify_single_entry.js`（TC-064 必须为 PASS）。 涉及云同步落地/顶栏头像刷新/装备上云时必跑 `node tests/regression/verify_cloud_avatar_sync.js`（TC-065 必须为 PASS）。 涉及头像目录/系列/Q版头像框/商品数量改动时必跑 `node tests/regression/verify_points_shop_p0.js`（目录 16 款断言）与 `node tests/regression/verify_avatar_series.js`（TC-066 必须为 PASS）。 涉及插画头像资源/商城头像卡/顶栏头像视觉改动时必跑 `node tests/regression/verify_avatar_art_assets.js`（TC-067 必须为 PASS）。 涉及头像系列配色/替换插画时必跑 `py -3 tests/regression/verify_avatar_series_palette.py`（TC-068 必须为 PASS）。涉及主脚本/导航改动时必跑 `node tests/regression/verify_bottom_nav_runtime.mjs`（TC-083）。涉及首屏/白屏/性能改动时必跑 `node tests/regression/verify_whitescreen_matrix.mjs`（TC-084）。涉及 SW/缓存/导航响应改动时必跑 `node tests/regression/verify_nav_hard_timeout.js`（TC-085 必须为 PASS）与 `node tests/regression/verify_coldstart_cache_starvation.js`（TC-086 必须为 PASS）
4. ☐ 运行 `python build_static.py`（如需重建）→ 过 TC-037；再运行 `python sync_publish.py` 生成 `publish/`。
5. ☐ 部署 `C:\Users\omap\english_app\publish`（**不要部署 `docs/`**），确认分享链接不变 → 过 TC-034。
6. ☐ 确认 `docs/audio` 45407 个 mp3 完整保留、线上音频请求 200 → 过 TC-035。
7. ☐ git commit + push → 等待 GitHub Pages 生效 → 过 TC-002、TC-011。
8. ☐ 线上复测 TC-001、TC-002、TC-003、TC-011、TC-029~TC-035、TC-039。

禁止事项（历史踩坑）：

- ❌ 不要把 WorkBuddy 发布目录改回 `docs/`：会重新打包 620MB 音频导致 413，且需搬移音频。
- ❌ 不要用新目录直接部署：会新建应用、产生新链接，官方站点仍停留在旧版。
- ❌ 不要恢复 `head` 内的同步 `api-shim.js` / 内联 fflate：FCP 会从约 100ms 退回约 388ms。
- ❌ 不要把 `AUDIO_ORIGIN` 改成相对路径：WorkBuddy 站点会丢失音频。
- ❌ 不要在主脚本用 `document.write()` 写底部导航：app.js 以 `defer` 加载，解析完成时 `document.write` 静默失效（无报错）导致整条导航消失（BUG-NAV-001）；必须用 `document.body.insertAdjacentHTML('beforeend', ...)`，并跑 TC-083 验证。
- ❌ 不要让 `/api/grades` 走 `await loadData()` 全量路径：会被 toefl.json(1.1MB)/words.json(434KB) 解析拖住，手机端首页白屏 2-3s；必须用 `_gradesReady` 快速路径。
- ❌ 不要在 SW 的 HTML 导航分支用「无超时的 `respondWith(caches.match().then(...))`」：iOS 主屏冷启动会清空 Cache Storage 并冻结 SW，`caches.match()` 返回空、`fetch`/`e.preloadResponse` 可能永不 settle → SW 永不交出 HTML，系统白启动图、页面代码无法执行（BUG-PERF-007 / TC-085）；必须走 `resolveNavigation()` 把缓存/网络/preload 全部纳入 `NAV_TIMEOUT_MS` 硬超时竞速，超时回落 `inlineShell()` 自包含兜底壳，并用 `firstValid()` 忽略 null 防止空值抢跑。
- ❌ 不要让缓存阶段和网络阶段共用同一个超时计时器：iOS 冷启动慢速 `caches.match()` 会吃掉整个 2.5s 预算，使网络阶段几乎立刻超时，真实 HTML 永远返回不了、只能出兜底壳（BUG-PERF-008 / TC-086）；缓存必须用独立短超时 `CACHE_TIMEOUT_MS` 且超时后**继续走网络**（不要直接 `return inlineShell()`），网络阶段必须用全新 `netTimer` 拿满 `NAV_TIMEOUT_MS` 预算。
- ❌ 不要在 `openLogin()` 里恢复 `location.href`/`autologin=1` 外跳：PWA 会被系统浏览器接管、地址栏透出，且跨域名 localStorage 不共享导致头像/积分显示成另一份缓存数据（BUG-PWA-002 / TC-063）；点击头像只能 `switchView('login')` 在当前页打开，云同步引导必须用户主动点击。
- ❌ 不要删除或放宽顶部「单入口归一」跳转：github.io 与 workbuddy.host 各自独立 localStorage，一旦允许两个入口共存就会出现账号/积分/装扮/云同步数据分裂（BUG-ENTRY-001 / TC-064）；判断必须用 `location.hostname`（非 `origin`），白名单只放官方域名 + 本地/文件协议。
- ❌ 不要在 `doApply()` 里只刷新积分而漏掉 `updateTopAvatar()`：云端装备随 `applyRemote` 落地后顶栏头像必须同步刷新，否则登录/换设备后头像停在默认 👤（BUG-AVATAR-001 / TC-065）；`shopEquip()` 装备成功后也必须 `syncNow(true)` 立即上云，防止刷新被云端旧数据覆盖。
- ❌ 不要改动已存在的 12 个旧头像 id（avatar_pixel/space/dino/hero/ocean/racer/unicorn/ice/garden/bakery/star/forest）的价格与 needLevel：老用户 inv 里存的是这些 id，价格/等级一变就破坏无感迁移（BUG-AVATAR-002 / TC-066 逐项比对基线）；换形象只改 name/glyph/desc/series/stage/art。新增头像用独立新 id，勿复用旧 id。
- ❌ 不要把头像退回纯 emoji/Q 版字形：v343 起已全量替换为豆包风格插画 WebP（BUG-AVATAR-003 / TC-067）；新增或替换插画必须同时更新 `frontend/avatars/`、`docs/avatars/`、SW 预缓存清单和 `points-shop.js` 的 `art` 字段，保持旧 id 不变。
- ❌ 不要给同一系列的四款头像使用跨度过大的背景色：v355 已锁定萌物=蛋仔配浅天蓝背景（背景色相 190~210°、角色暖黄，二者必须冷暖对比）、校园=清新蓝、科技=蓝紫、竞技=红金（BUG-AVATAR-004 / TC-068）；换图必须保持同系列色相区间，稀有度只靠框细节和角标区分。
- ❌ 不要让同一系列的四款头像变成不同角色，也不要让四个等级看起来一样：v356 起每系锁定同一个角色身份（萌物=蓝蛋仔学生：星星眼镜+铅笔+红书包+绿书+波浪肚皮，校园=红领巾小学生、科技=蓝白机器人、竞技=红披风小骑士），脸部/眼型/体型/主色保持一致（BUG-AVATAR-005 / TC-069 脸部 MAD<0.22），但装备必须随等级递增——普通基础装→稀有徽章披风→史诗发光护甲/学位→传说金皇冠+奖杯+满屏光效（BUG-AVATAR-006 / TC-069 全图两两 MAD>0.04）；换图两条都必须满足。
- ❌ 不要让商城兑换头像只能看到 48px 小图：兑换前必须能点击缩略图看大图（`.avatar-thumb-btn` → `openAvatarPreview` 灯箱，TC-070 / BUG-AVATAR-009）；灯箱内必须保留兑换/装备入口且兑换/装备后自动关闭，点遮罩/Esc/关闭按钮都要能关闭，双份 index.html 必须同步。
- ❌ 不要让消费逻辑写 `points_<UID>.total`：等级与云端 XP 都读该字段，回退会造成不可逆回归；消费只写 `wallet_<UID>.spent`。
- ❌ 不要在商城余额卡重新加回「🏆 积分商城」标题或 `${state.balance} 分` 积分大字：顶栏已显示视图标题与积分徽章，余额卡只保留等级进度与形象预览（BUG-SHOP-009 / TC-073）。
- ❌ 不要把等级说明与进度条恢复到「我的形象」头像卡上方：v354 起模板顺序固定为 `renderAvatarHtml()` → `shop-level-line` → `shop-level-bar`，头像卡 `margin-top:0`（BUG-SHOP-010 / TC-074）；等级文案与累计分必须原样保留。
- ❌ 不要给商城加回「类型」或「稀有度」筛选行、也不要让一个系列拆成多个 tab：v357 起筛选区固定只有一行 `#shop-series-tabs`（全部/萌物/校园/科技/竞技/女孩，一个系列一个 tab），类型/稀有度状态与函数已删；卡片不重复标「XX系」（仅灯箱详情保留），余额不足引导压成 `shop-earn-head` 一行、不放「连续学习 N 天」（BUG-SHOP-013 / TC-077）。
- ❌ 不要把头像显示尺寸缩回旧值（商城缩略图 48px / 按钮 54px / 灯箱大图 210px / 我的形象卡 54px / 角标 18px）：v358 起固定为 72/76/280/72/22px；点击放大查看（onclick=openAvatarPreview + 遮罩/Esc 关闭 + 兑换装备入口）必须保持，禁止移除（BUG-AVATAR-012 / TC-078）。
- ❌ 不要把头像 needLevel 改回 1~2 或让任意等级兑换任意头像：v356 起 20 款头像按价格/稀有度分档 Lv.1~7（180 分 5 款菜鸟专属、200→2、220→3、240→4、400 传说 2/2/1 到 Lv.5/6/7），价格/id/系列/stage 全部保留；等级不足显示「需要 Lv.X」且 checkout 返回 low_level（BUG-SHOP-012 / TC-076）。
- ❌ 不要把幽默等级名改回正式命名或改动等级阈值/算法：v355 起固定 7 名菜鸟/有点东西/小菜一碟/显眼包/泰裤辣/深藏不露/学神降临 + 对应 7 句座右铭，阈值 `[0,100,300,700,1500,3000,6000]` 与 `shopLevel()` 一律不动，兑换消费只写 `wallet_` 不影响等级（BUG-SHOP-011 / TC-075）；座右铭只作显示，须经 `shopLevelInfo()` 跟随当前等级、默认态与已装备态头像卡都要渲染。
- ❌ 不要在账号与云同步页重新加回装饰性登录头像（76px 紫圆 👤 + ☁️ 角标）：该页只保留同步说明文案与 `#cloud-sync-panel`，真实头像入口在顶栏 `#login-btn`（BUG-LOGIN-021 / TC-072）。
- ❌ 不要用 `points_` 前缀存消费数据：离线导入对该前缀取大值合并，会把已扣积分回滚；必须用 `wallet_/inv_/ledger_/voucher_` 新前缀。
- ❌ 不要把「无 `cloudsync_meta_<UID>` 指纹」判为「本机有变化」：新设备 `USER_ID` 与旧机不同、必然无指纹，直接 push 会覆盖云端进度（BUG-SYNC-001 / TC-045）；首次登录须先确认云端快照再决定方向。
