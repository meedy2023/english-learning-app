/* 英语学习小助手主应用脚本（v364 自 index.html 外置，defer 加载不阻塞骨架首绘） */
  // ========== 全局状态 ==========
const API = ".";
  let USER_ID = localStorage.getItem("user_id") || ("user_" + Math.random().toString(36).substr(2, 8));
  localStorage.setItem("user_id", USER_ID);

  // ========== 积分奖励系统 ==========
  const Points = {
    RULES: {
      word_view: 1,        // 查看新单词
      word_learned: 2,     // 标记已学会
      word_mastered: 5,    // 标记已掌握
      word_record: 1,      // 单词跟读
      quiz_correct: 3,     // 测验答对
      quiz_perfect: 10,    // 测验满分
      lesson_open: 1,      // 打开课文
      lesson_record: 2,    // 课文跟读
      lesson_full_read: 5, // 朗读全文
      match_clear: 3,       // 消消乐消完整个单元
      match_round: 2,       // 消消乐每完成一局
      spell_correct: 2,     // 拼对一个单词
      spell_unit_clear: 5,  // 拼写完整个单元
      doodle_correct: 2,    // 随手拼写对一个单词
      doodle_clear: 6       // 随手拼过完一整套
    },

    getData() {
      const key = 'points_' + USER_ID;
      const data = localStorage.getItem(key);
      if (data) {
        try {
          const parsed = JSON.parse(data);
          if (parsed && typeof parsed === 'object') return parsed;
        } catch (e) {
          // 数据损坏：回退到初始数据，避免所有加分路径与积分页整体崩溃
          console.warn('积分数据解析失败，重置', e);
          try { localStorage.removeItem(key); } catch (e2) {}
        }
      }
      return this.initData();
    },

    initData() {
      const data = {
        total: 0,
        today: 0,
        lastDate: '',
        streak: 0,
        stats: {
          wordsLearned: 0,
          wordsMastered: 0,
          recordings: 0,
          quizzesPassed: 0,
          lessonsRead: 0
        },
        records: {
          word_viewed: [],
          lesson_opened: [],
          quiz_perfect_dates: []
        }
      };
      this.saveData(data);
      return data;
    },

    saveData(data) {
      const key = 'points_' + USER_ID;
      localStorage.setItem(key, JSON.stringify(data));
    },

    earn(action, itemId = null, pointOverride = null) {
      const data = this.getData();
      // pointOverride 用于「提示后答对给一半」等场景，让实际加分与提示一致
      const points = (pointOverride != null) ? pointOverride : (this.RULES[action] || 0);

      // 检查是否新的一天（用本地日期，避免 toISOString 的 UTC 日期在东八区凌晨判错）
      const now = new Date();
      const today = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
      if (data.lastDate !== today) {
        // 计算连续天数（Math.round 消除跨时区/DST 造成的小时偏差）
        if (data.lastDate) {
          const last = new Date(data.lastDate + 'T00:00:00');
          const diff = Math.round((new Date(today + 'T00:00:00') - last) / (1000 * 60 * 60 * 24));
          data.streak = diff === 1 ? data.streak + 1 : 1;
        } else {
          data.streak = 1;
        }
        data.today = 0;
        data.lastDate = today;
      }

      // 防重复（某些操作可以重复，如跟读）
      const canRepeat = ['word_record', 'lesson_record', 'lesson_full_read', 'quiz_correct'];
      if (itemId && !canRepeat.includes(action)) {
        const recordKey = action.startsWith('word_') ? 'word_viewed' : 'lesson_opened';
        if (data.records[recordKey].includes(itemId)) {
          return { success: false, reason: 'already_earned' };
        }
        data.records[recordKey].push(itemId);
      }

      // 更新积分
      data.total += points;
      data.today += points;

      // 更新统计
      this.updateStats(data, action);

      this.saveData(data);

      return {
        success: true,
        points: points,
        total: data.total,
        today: data.today,
        streak: data.streak
      };
    },

    updateStats(data, action) {
      switch(action) {
        case 'word_view':
          data.stats.wordsLearned++;
          break;
        case 'word_mastered':
          data.stats.wordsMastered++;
          break;
        case 'word_record':
        case 'lesson_record':
          data.stats.recordings++;
          break;
        case 'quiz_correct':
          data.stats.quizzesPassed++;
          break;
        case 'lesson_full_read':
          data.stats.lessonsRead++;
          break;
      }
    },

    getMessage(action) {
      const messages = {
        word_view: '查看新单词',
        word_learned: '标记已学会',
        word_mastered: '已掌握单词',
        word_record: '完成跟读',
        quiz_correct: '测验答对',
        quiz_perfect: '测验满分',
        lesson_open: '打开课文',
        lesson_record: '课文跟读',
        lesson_full_read: '朗读全文',
        match_clear: '消消乐通关本单元',
        match_round: '消消乐完成一局',
        spell_correct: '拼写正确',
        spell_unit_clear: '拼写通关本单元',
        doodle_correct: '随手拼正确',
        doodle_clear: '随手拼通关本节'
      };
      return messages[action] || '';
    }
  };

  // ========== 积分商城 P2：独立视图 + 风格 B 游戏化徽章 ==========
  const SHOP_LEVEL_THRESHOLDS = [0, 100, 300, 700, 1500, 3000, 6000];
  // BUG-SHOP-011 / TC-075：幽默等级名 + 座右铭（顺序与阈值一一对应，仅显示不影响等级算法）
  const SHOP_LEVEL_TITLES = ['菜鸟', '有点东西', '小菜一碟', '显眼包', '泰裤辣', '深藏不露', '学神降临'];
  const SHOP_LEVEL_MOTTOS = [
    '菜就多练，练练就会',
    '低调，我有点东西',
    '洒洒水啦，小意思',
    '不是我想显眼，是实力不允许',
    '不是我吹，是真的泰裤辣',
    '高手在民间，说的就是我',
    '让一让，学神来了'
  ];
  const SHOP_RARITY = {
    common: { label: '普通', color: '#8c8c8c' },
    rare: { label: '稀有', color: '#4f9fff' },
    epic: { label: '史诗', color: '#6c63ff' },
    legendary: { label: '传说', color: '#4a45b8' }
  };
  // 四系头像体系：萌物/校园/科技/竞技，每系四阶（1普通 2稀有 3史诗 4传说）
  const SHOP_SERIES = {
    cute:   { label: '萌物', color: '#ffb02e', soft: '#fff7e6' },
    school: { label: '校园', color: '#4f9fff', soft: '#eaf4ff' },
    tech:   { label: '科技', color: '#6c63ff', soft: '#efedff' },
    hero:   { label: '竞技', color: '#ff6b6b', soft: '#ffeded' },
    girl:   { label: '女孩', color: '#ff8fb1', soft: '#fff0f5' }
  };
  // 各阶配件角标（贴在每个头像框右下角，随成长升级）
  const SHOP_STAGE_BADGE = { 1: '🌱', 2: '⭐', 3: '🎓', 4: '👑' };
  const SHOP_EARN_ACTIONS = [
    { action: 'quiz_perfect', label: '测验满分', view: 'quiz' },
    { action: 'lesson_full_read', label: '朗读全文', view: 'learn' },
    { action: 'word_mastered', label: '掌握单词', view: 'learn' },
    { action: 'quiz_correct', label: '测验答对', view: 'quiz' },
    { action: 'word_learned', label: '学会单词', view: 'learn' },
    { action: 'match_round', label: '消消乐一局', view: 'learn' },
    { action: 'spell_correct', label: '拼写正确', view: 'learn' }
  ];

  let _shopReturnView = 'home';
  // BUG-SHOP-013 / TC-077：筛选只按系列（一个系列一个 tab），类型/稀有度状态已移除
  let _shopSeries = 'all';

  // BUG-AVATAR-003：插画头像资源路径。商品目录 art 字段优先，缺字段时按 id 兜底（兼容测试桩）。
  function avatarArtSrc(item) {
    if (item && item.art) return item.art;
    const id = item && item.id ? item.id : 'default';
    return 'avatars/' + id + '.webp';
  }

  // 四系 Q 版头像框：插画大图 + 稀有度描边 + 阶段配件角标 + 系列标签
  function avatarArtHtml(item, size) {
    const series = SHOP_SERIES[item.series] || SHOP_SERIES.cute;
    const rarity = SHOP_RARITY[item.rarity] || SHOP_RARITY.common;
    const badge = SHOP_STAGE_BADGE[item.stage] || SHOP_STAGE_BADGE[1];
    const sz = size || 54;
    const glyph = item.glyph || '🥚';
    const art = avatarArtSrc(item);
    return `<span class="avatar-art" style="width:${sz}px;height:${sz}px;border:3px solid ${rarity.color};background:linear-gradient(135deg,#fff,${series.soft})" title="${series.label}系 · ${rarity.label}">
      <span class="art-face" style="width:100%;height:100%"><img class="art-img" src="${art}" alt="${glyph} ${series.label}系${rarity.label}" onerror="this.style.display='none';this.parentNode.textContent='${glyph}'"></span>
      <span class="art-stage" style="color:${series.color}">${badge}</span>
    </span>`;
  }

  function shopLevel(total) {
    let lv = 1;
    for (let i = 0; i < SHOP_LEVEL_THRESHOLDS.length; i++) {
      if ((total || 0) >= SHOP_LEVEL_THRESHOLDS[i]) lv = i + 1;
    }
    return lv;
  }

  // 按差额性价比排序：单次得分越高排越前，取前三条直达入口
  function shopEarnPlan() {
    return SHOP_EARN_ACTIONS
      .filter(function (a) { return (Points.RULES[a.action] || 0) > 0; })
      .sort(function (a, b) { return (Points.RULES[b.action] || 0) - (Points.RULES[a.action] || 0); })
      .slice(0, 3);
  }

  function shopEarnGuideHtml(price, balance) {
    const need = Math.max(0, Math.ceil(price - balance));
    const pct = Math.max(0, Math.min(100, Math.round(balance / price * 100)));
    const links = shopEarnPlan().map(function (a) {
      return `<button type="button" onclick="shopGoEarn('${a.action}')">${a.label} +${Points.RULES[a.action]}</button>`;
    }).join('');
    return `<div class="shop-earn">
      <div class="shop-earn-head">再攒 ${need} 分 · <span class="shop-earn-links">${links}</span></div>
      <div class="shop-earn-bar"><div class="shop-earn-fill" style="width:${pct}%"></div></div>
    </div>`;
  }

  // 兑换头像缩略图点击查看大图：灯箱预览，保留兑换/装备入口，点遮罩或 Esc 关闭
  function openAvatarPreview(id) {
    if (!window.PointsShop || !PointsShop.isReady()) { toast('商城尚未就绪，请稍后重试'); return; }
    const item = PointsShop.Catalog.get(id);
    if (!item || item.category !== 'avatar') return;
    const state = PointsShop.getState();
    state.level = shopLevel(state.total);
    const rarity = SHOP_RARITY[item.rarity] || SHOP_RARITY.common;
    const series = (SHOP_SERIES && SHOP_SERIES[item.series]) || { label: '', color: '#6c63ff' };
    const badge = (SHOP_STAGE_BADGE && SHOP_STAGE_BADGE[item.stage]) || '';
    const owned = state.owned.indexOf(item.id) >= 0;
    const equipped = state.equipped && state.equipped.avatar === item.id;
    const levelOk = state.level >= (item.needLevel || 1);
    let actionHtml;
    if (equipped) {
      actionHtml = '<button disabled>装备中</button>';
    } else if (owned) {
      actionHtml = `<button class="ghost" onclick="shopEquip('${item.id}');closeAvatarPreview()">装备</button>`;
    } else if (!levelOk) {
      actionHtml = `<button disabled>需要 Lv.${item.needLevel}</button>`;
    } else {
      actionHtml = `<button onclick="shopBuy('${item.id}');closeAvatarPreview()">兑换 · ${item.price} 分</button>`;
    }
    const seriesTag = series.label
      ? `<span class="shop-series-tag" style="background:${series.color}">${series.label}系 ${badge}</span>`
      : '';
    const overlay = document.createElement('div');
    overlay.className = 'avatar-preview-overlay';
    overlay.id = 'avatar-preview-overlay';
    overlay.innerHTML = `<div class="avatar-preview-card" onclick="event.stopPropagation()">
      <button type="button" class="avatar-preview-close" onclick="closeAvatarPreview()" title="关闭">×</button>
      <img class="avatar-preview-big" src="${avatarArtSrc(item)}" alt="${item.name}" onerror="this.style.display='none'">
      <div class="avatar-preview-name">${item.name}</div>
      <div class="avatar-preview-tags">${seriesTag}<span class="shop-rarity shop-rarity-${item.rarity}">${rarity.label}</span></div>
      <div class="avatar-preview-price">${owned ? (equipped ? '已装备' : '已拥有') : item.price + ' 分'}${!levelOk ? ' · 需要 Lv.' + item.needLevel : ''}</div>
      <div class="avatar-preview-action">${actionHtml}</div>
      <div class="avatar-preview-hint">点击空白处或按 Esc 关闭</div>
    </div>`;
    overlay.addEventListener('click', function (e) { if (e.target === overlay) closeAvatarPreview(); });
    document.body.appendChild(overlay);
  }
  function closeAvatarPreview() {
    var el = document.getElementById('avatar-preview-overlay');
    if (el && el.parentNode) el.parentNode.removeChild(el);
  }
  document.addEventListener('keydown', function (e) {
    if (e && e.key === 'Escape') closeAvatarPreview();
  });

  // 商品行卡：余额不足整卡半透明，展示差额进度和去赚取入口（禁用负面余额文案）
  function shopCardHtml(item, state) {
    const rarity = SHOP_RARITY[item.rarity] || SHOP_RARITY.common;
    const owned = state.owned.indexOf(item.id) >= 0;
    const equipped = state.equipped && state.equipped.avatar === item.id;
    const levelOk = state.level >= (item.needLevel || 1);
    const affordable = state.balance >= item.price;
    const locked = !owned && (!affordable || !levelOk);
    const isNew = !owned && levelOk && (item.needLevel || 1) > 1;
    let actionHtml = '';
    if (equipped) {
      actionHtml = '<button class="ghost" disabled>装备中</button>';
    } else if (owned) {
      actionHtml = `<button class="ghost" onclick="shopEquip('${item.id}')">装备</button>`;
    } else if (!levelOk) {
      actionHtml = `<button disabled>需要 Lv.${item.needLevel}</button>`;
    } else {
      actionHtml = `<button onclick="shopBuy('${item.id}')">兑换</button>`;
    }
    const isAvatar = item.category === 'avatar' && item.series && SHOP_SERIES[item.series];
    const iconHtml = isAvatar
      ? `<button type="button" class="avatar-thumb-btn" onclick="openAvatarPreview('${item.id}')" title="点击查看大图">${avatarArtHtml(item, 72)}</button>`
      : `<div class="shop-icon">${item.glyph || '🏅'}</div>`;
    // BUG-SHOP-013 / TC-077：系列已由顶部 tab 表达，卡片不再重复标注「XX系」
    return `<div class="shop-item${locked ? ' locked' : ''}${equipped ? ' equipped' : ''}" style="border-left-color:${rarity.color}">
      ${iconHtml}
      <div class="shop-meta">
        <div class="shop-name">${item.name}${isNew ? '<span class="shop-badge-new">新</span>' : ''}</div>
        <div class="shop-sub"><span class="shop-rarity shop-rarity-${item.rarity}">${rarity.label}</span><span>${item.price} 分</span>${!levelOk ? `<span>需要 Lv.${item.needLevel}</span>` : ''}</div>
        ${(!owned && !affordable && levelOk) ? shopEarnGuideHtml(item.price, state.balance) : ''}
      </div>
      <div class="shop-action">${actionHtml}</div>
    </div>`;
  }

  function renderShop() {
    const balanceSlot = document.getElementById('shop-balance-slot');
    const list = document.getElementById('shop-list');
    if (!balanceSlot || !list) return;
    if (!window.PointsShop || !PointsShop.isReady()) {
      list.innerHTML = '<div class="shop-empty">商城组件加载中，请稍后再试</div>';
      return;
    }
    const state = PointsShop.getState();
    state.level = shopLevel(state.total);
    const lv = state.level;
    const next = SHOP_LEVEL_THRESHOLDS[lv] || null;
    const levelText = next
      ? `Lv.${lv} ${SHOP_LEVEL_TITLES[lv - 1]} · 距下一级还差 ${next - state.total} 分`
      : `Lv.${lv} ${SHOP_LEVEL_TITLES[lv - 1]} · 已满级`;
    const levelPct = next
      ? Math.round((state.total - SHOP_LEVEL_THRESHOLDS[lv - 1]) / (next - SHOP_LEVEL_THRESHOLDS[lv - 1]) * 100)
      : 100;
    // BUG-SHOP-010 / TC-074：「我的形象」卡片置顶，等级说明与进度条放到头像下方
    balanceSlot.innerHTML = `<div class="shop-balance-card">
      ${renderAvatarHtml()}
      <div class="shop-level-line">${levelText} · 累计 ${state.total} 分</div>
      <div class="shop-level-bar"><div class="shop-level-fill" style="width:${Math.max(0, Math.min(100, levelPct))}%"></div></div>
    </div>`;

    document.querySelectorAll('#shop-series-tabs [data-shop-series]').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-shop-series') === _shopSeries);
    });

    let items = PointsShop.Catalog.list('avatar');
    if (_shopSeries !== 'all') items = items.filter(function (i) { return i.series === _shopSeries; });
    list.innerHTML = items.length
      ? items.map(function (i) { return shopCardHtml(i, state); }).join('')
      : '<div class="shop-empty">这一类商品即将开放，先去学习攒积分吧 ✨</div>';
  }

  function setShopSeries(v) { _shopSeries = v || 'all'; renderShop(); }

  function openShop(from) {
    _shopReturnView = from || _pointsPrevView || currentView || 'home';
    switchView('shop');
  }
  function closeShop() { switchView(_shopReturnView || 'home'); }

  function shopGoEarn(action) {
    const plan = SHOP_EARN_ACTIONS.filter(function (a) { return a.action === action; })[0];
    if (!plan) return;
    if (plan.view === 'quiz') { switchView('quiz'); return; }
    if (!currentWords || currentWords.length === 0) {
      switchView('home');
      toast('先选一个学习模块，就能开始赚取积分');
    } else {
      switchView('learn');
    }
  }

  function shopCelebrate(glyph) {
    const overlay = document.createElement('div');
    overlay.className = 'celebrate-overlay';
    const badge = document.createElement('div');
    badge.className = 'celebrate-badge';
    badge.textContent = glyph || '🏅';
    overlay.appendChild(badge);
    document.body.appendChild(overlay);
    setTimeout(function () { if (overlay.parentNode) overlay.parentNode.removeChild(overlay); }, 1500);
  }

  function shopBuy(id) {
    if (!window.PointsShop || !PointsShop.isReady()) { toast('商城尚未就绪，请稍后重试'); return; }
    const item = PointsShop.Catalog.get(id);
    const r = PointsShop.Store.checkout(id);
    if (!r.ok) {
      if (r.reason === 'insufficient') {
        const need = item ? Math.max(0, item.price - PointsShop.Wallet.balance()) : 0;
        toast(`再攒 ${need} 分就能解锁`);
        renderShop();
      } else if (r.reason === 'owned') {
        toast('已经拥有啦');
      } else if (r.reason === 'low_level') {
        toast(`升到 Lv.${item.needLevel} 就能解锁`);
      } else {
        toast('兑换失败，请稍后重试');
      }
      return;
    }
    shopCelebrate(item && item.glyph);
    toast('🎉 解锁成功：' + (item ? item.name : '新徽章'));
    try { if (window.CloudSync) CloudSync.syncNow(true); } catch (e) {}
    updatePointsDisplay(); // 兑换后余额变化，徽章同步刷新
    updateTopAvatar(); // 兑换后如自动装备，顶栏头像同步换装
    renderShop();
  }

  function shopEquip(id) {
    if (!window.PointsShop || !PointsShop.isReady()) return;
    if (PointsShop.Inventory.equip('avatar', id)) {
      const item = PointsShop.Catalog.get(id);
      toast('已装备：' + (item ? item.name : id));
      updateTopAvatar(); // 顶栏头像立即变成装备形象
      // BUG-AVATAR-001：装备后立即同步到云端，避免刷新/换设备后被云端旧数据覆盖导致头像回退默认
      try { if (window.CloudSync) CloudSync.syncNow(true); } catch (e) {}
      renderShop();
    }
  }

  // 领域层初始化：依赖注入，不修改 points-shop.js 的任何全局假设
  (function initPointsShop() {
    try {
      if (!window.PointsShop || PointsShop.isReady()) return;
      PointsShop.init({
        storage: localStorage,
        getUid: function () { return USER_ID; },
        getTotal: function () { return (Points.getData().total) || 0; },
        calcLevel: shopLevel,
        now: function () { return new Date(); },
        onPurchase: function () { /* 购买反馈已在 shopBuy 中统一处理 */ }
      });
    } catch (e) { console.warn('积分商城初始化失败', e); }
  })();

  // 显示积分提示
  function showPointsToast(points, message) {
    const toast = document.createElement('div');
    toast.className = 'points-toast';
    toast.textContent = `✨ +${points} ${message}`;
    document.body.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      setTimeout(() => toast.remove(), 300);
    }, 2000);
  }

  // P3 换装：读取当前装备的头像装扮（从 inv_<UID> 取 equipped.avatar，刷新后仍保持）
  function getEquippedAvatar() {
    try {
      if (!window.PointsShop || !PointsShop.isReady()) return null;
      const id = PointsShop.Inventory.equipped('avatar');
      if (!id) return null;
      const item = PointsShop.Catalog.get(id);
      return item && item.category === 'avatar' ? item : null;
    } catch (e) { return null; }
  }

  // BUG-SHOP-011 / TC-075：按累计积分算等级，返回当前等级名与幽默座右铭（只读显示，不影响等级算法）
  function shopLevelInfo() {
    let total = 0;
    try {
      if (window.PointsShop && typeof PointsShop.getState === 'function') total = (PointsShop.getState().total || 0);
      else if (window.Points && typeof Points.getData === 'function') total = (Points.getData().total || 0);
    } catch (e) { total = 0; }
    const lv = typeof shopLevel === 'function' ? shopLevel(total) : 1;
    return {
      lv: lv,
      title: (typeof SHOP_LEVEL_TITLES !== 'undefined' && SHOP_LEVEL_TITLES[lv - 1]) || '',
      motto: (typeof SHOP_LEVEL_MOTTOS !== 'undefined' && SHOP_LEVEL_MOTTOS[lv - 1]) || ''
    };
  }

  // P3 换装：生成头像预览 HTML。稀有度取色，glyph 作头像；未装备显示默认 👤
  // BUG-SHOP-011：头像卡内展示当前等级名 + 座右铭（如「菜鸟」/“菜就多练，练练就会”）
  function renderAvatarHtml() {
    const info = shopLevelInfo();
    const mottoLine = info.motto ? `<div class="avatar-motto">“${info.motto}”</div>` : '';
    const item = getEquippedAvatar();
    if (!item) {
      return `<div class="avatar-preview">
        <div class="avatar-frame is-default">👤</div>
        <div class="avatar-info">
          <div class="avatar-name">我的形象 · 默认</div>
          ${mottoLine}
          <div class="avatar-hint">去商城兑换头像装扮，随时切换</div>
        </div>
      </div>`;
    }
    const rarity = SHOP_RARITY[item.rarity] || SHOP_RARITY.common;
    const sDef = (typeof SHOP_SERIES !== 'undefined' && SHOP_SERIES[item.series]) || { color: rarity.color, soft: rarity.color + '22' };
    const bDef = (typeof SHOP_STAGE_BADGE !== 'undefined' && SHOP_STAGE_BADGE[item.stage]) || '';
    return `<div class="avatar-preview">
      <div class="avatar-frame avatar-art" style="width:72px;height:72px;border:3px solid ${rarity.color};background:linear-gradient(135deg,#fff,${sDef.soft})">
        <span class="art-face" style="width:100%;height:100%"><img class="art-img" src="${item.art || ('avatars/' + (item.id || 'default') + '.webp')}" alt="${item.glyph || '🦸'} ${rarity.label}" onerror="this.style.display='none';this.parentNode.textContent='${item.glyph || '🦸'}'"></span>
        <span class="art-stage" style="color:${sDef.color}">${bDef}</span>
      </div>
      <div class="avatar-info">
        <div class="avatar-name">我的形象 · ${item.name}</div>
        ${mottoLine}
        <div class="avatar-hint">${rarity.label} · 已装备，可在商城切换</div>
      </div>
    </div>`;
  }

  // P3 换装：把当前装备形象渲染到顶栏个人头像 #login-btn，保留点击进入登录页的行为
  function updateTopAvatar() {
    const btn = document.getElementById('login-btn');
    if (!btn) return;
    const item = getEquippedAvatar();
    if (!item) {
      btn.textContent = '👤';
      btn.title = '账号与云同步';
      btn.style.background = 'rgba(255,255,255,0.2)';
      btn.style.backgroundImage = 'none';
      btn.style.backgroundSize = '';
      btn.style.backgroundPosition = '';
      btn.style.color = '';
      btn.style.boxShadow = '';
      return;
    }
    const rarity = SHOP_RARITY[item.rarity] || SHOP_RARITY.common;
    const glyph = item.glyph || '🦸';
    const art = item.art || ('avatars/' + (item.id || 'default') + '.webp');
    // 保留 textContent  glyph 供无障碍/回归桩读取，视觉用 background-image 显示插画
    btn.textContent = glyph;
    btn.title = '我的形象：' + item.name + '（' + rarity.label + '）· 点击进入账号与云同步';
    btn.style.background = 'linear-gradient(135deg,#fff,' + rarity.color + '33)';
    btn.style.backgroundImage = 'url("' + art + '")';
    btn.style.backgroundSize = 'cover';
    btn.style.backgroundPosition = 'center';
    btn.style.color = 'transparent';
    btn.style.boxShadow = '0 0 0 2px ' + rarity.color;
  }

  // 当前可消费积分：商城就绪时取余额（total − spent），否则回退总积分
  function getSpendablePoints() {
    try {
      if (window.PointsShop && PointsShop.isReady()) return PointsShop.Wallet.balance();
    } catch (e) {}
    return (Points.getData().total) || 0;
  }

  // 更新积分显示：徽章统一显示「可用余额」，与商城口径一致，避免误以为总积分都能花
  function updatePointsDisplay() {
    const display = document.getElementById('points-display');
    if (display) {
      display.textContent = `🏆 ${getSpendablePoints()}分`;
    }
  }

  // 进入积分页前，记录学习子视图（单词消消乐 / 选择题）的显示状态，返回时原样恢复
  let _pointsPrevSub = null;
  // 积分面板是否正在显示：显示期间切回学习视图不应重绘学习子层级
  let _pointsPanelActive = false;
  // 进入积分页前的所在视图（home/learn/ket/report/quiz 等），返回时切回
  let _pointsPrevView = null;

  // 显示积分详情（弹窗）
  function showPointsDetail() {
    const data = Points.getData();
    const spendable = getSpendablePoints();

    // 记录来源视图（重复打开时不覆盖，保证仍能回到最初的页面）
    // 说明：在设置页里点积分时来源就是设置页，返回一步回到设置，再返回才是设置之前的页面
    if (!_pointsPrevView) _pointsPrevView = currentView;
    // 切换到学习视图并显示积分详情
    switchView('learn');
    _pointsPanelActive = true;

    const area = document.getElementById('word-detail-area');
    if (!area) {
      toast('积分详情加载失败，请重试');
      return;
    }

    area.style.display = 'block';
    const wordList = document.getElementById('word-list');
    const quizBar = document.getElementById('quiz-toggle-bar');
    // 先记录进入前的子视图状态（单词消消乐 / 选择题 / 单词表 / 返回首页吸顶按钮），返回时原样恢复
    const matchArea = document.getElementById('match-game-area');
    const choiceArea = document.getElementById('choice-learn-area');
    const spellArea = document.getElementById('spell-game-area');
    const doodleArea = document.getElementById('doodle-game-area');
    const backHome = document.getElementById('learn-back-home');
    const moduleTitle = document.getElementById('learn-module-title');
    _pointsPrevSub = {
      match: matchArea ? matchArea.style.display : '',
      choice: choiceArea ? choiceArea.style.display : '',
      spell: spellArea ? spellArea.style.display : '',
      doodle: doodleArea ? doodleArea.style.display : '',
      wordList: wordList ? wordList.style.display : '',
      quizBar: quizBar ? quizBar.style.display : '',
      backHome: backHome ? backHome.style.display : '',
      moduleTitle: moduleTitle ? moduleTitle.style.display : ''
    };
    if (wordList) wordList.style.display = 'none';
    if (quizBar) quizBar.style.display = 'none';
    // 隐藏单词消消乐、选择题等子视图，避免它们的界面残留在积分页里
    if (matchArea) matchArea.style.display = 'none';
    if (choiceArea) choiceArea.style.display = 'none';
    if (spellArea) spellArea.style.display = 'none';
    if (doodleArea) doodleArea.style.display = 'none';
    if (typeof Match !== 'undefined' && Match.stopTimer) Match.stopTimer();
    // 积分页自带「← 返回」吸顶按钮，隐藏学习视图的「← 返回首页」，否则下拉时两个吸顶按钮在同一位置重叠
    if (backHome) backHome.style.display = 'none';
    // 同步隐藏模块标题，避免学习视图内容泄漏到积分页
    if (moduleTitle) moduleTitle.style.display = 'none';
    // 学习视图内 switchView('learn') 会直接 return，需手动修正顶栏标题
    document.getElementById('topbar-title').textContent = '🏆 积分详情';

    area.innerHTML = `
      <div class="points-card">
        <div style="text-align:center">
          <div style="font-size:48px;margin-bottom:8px">🏆</div>
          <div style="font-size:32px;font-weight:700">${spendable}</div>
          <div style="font-size:14px;opacity:0.9">可用积分</div>
          <div style="font-size:12px;opacity:0.85;margin-top:6px">总积分 ${data.total} · 已兑换 ${data.total - spendable}</div>
        </div>
        <div class="points-stat">
          <div class="points-stat-item">
            <div class="points-stat-num">${data.today}</div>
            <div class="points-stat-label">今日获得</div>
          </div>
          <div class="points-stat-item">
            <div class="points-stat-num">${data.streak}</div>
            <div class="points-stat-label">连续天数</div>
          </div>
        </div>
      </div>

      <div style="background:#fff;border:1px solid #e6e8f2;border-radius:12px;padding:12px 16px;margin-bottom:16px;display:flex;align-items:center;justify-content:space-between">
        <div style="font-size:13px;color:#666">当前可用余额 <strong style="font-size:20px;color:#6c63ff">${spendable}</strong> 分，可在商城兑换</div>
        <span style="font-size:11px;color:#aaa">总积分用于等级，不影响兑换</span>
      </div>

      <button class="btn btn-primary" onclick="openShop()" style="width:100%;margin-bottom:16px;background:linear-gradient(135deg,#4f9fff,#6c63ff);border:none;color:#fff;display:flex;align-items:center;justify-content:center;gap:8px">
        🏆 逛商城 · 用积分兑换徽章
      </button>

      <div class="word-detail-card"> 
        <h3 style="margin-bottom:16px;color:#333;display:flex;align-items:center;gap:8px">
          <span style="font-size:20px">📊</span>
          学习统计
        </h3>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
          <div style="background:#f0f4ff;padding:12px;border-radius:8px;text-align:center">
            <div style="font-size:24px;font-weight:700;color:#4f9fff">${data.stats.wordsLearned}</div>
            <div style="font-size:12px;color:#666">学习单词</div>
          </div>
          <div style="background:#fff0f5;padding:12px;border-radius:8px;text-align:center">
            <div style="font-size:24px;font-weight:700;color:#ff6b9d">${data.stats.wordsMastered}</div>
            <div style="font-size:12px;color:#666">已掌握</div>
          </div>
          <div style="background:#f0fff4;padding:12px;border-radius:8px;text-align:center">
            <div style="font-size:24px;font-weight:700;color:#52c41a">${data.stats.recordings}</div>
            <div style="font-size:12px;color:#666">跟读次数</div>
          </div>
          <div style="background:#fffbf0;padding:12px;border-radius:8px;text-align:center">
            <div style="font-size:24px;font-weight:700;color:#d48806">${data.stats.quizzesPassed}</div>
            <div style="font-size:12px;color:#666">测验答对</div>
          </div>
        </div>
      </div>
    `;
  }

  // 纯清理积分面板状态（不切换视图）：供离开 learn 视图时兜底调用，避免面板残留
  function resetPointsPanel() {
    if (!_pointsPanelActive) return;
    var area = document.getElementById('word-detail-area');
    if (area) area.style.display = 'none';
    var backHome = document.getElementById('learn-back-home');
    if (backHome) backHome.style.display = (_pointsPrevSub && _pointsPrevSub.backHome) ? _pointsPrevSub.backHome : 'flex';
    var moduleTitle = document.getElementById('learn-module-title');
    if (moduleTitle) moduleTitle.style.display = (_pointsPrevSub && _pointsPrevSub.moduleTitle) ? _pointsPrevSub.moduleTitle : 'block';
    if (_pointsPrevSub) {
      var quizBar = document.getElementById('quiz-toggle-bar');
      if (quizBar) quizBar.style.display = _pointsPrevSub.quizBar || '';
      var matchArea = document.getElementById('match-game-area');
      var choiceArea = document.getElementById('choice-learn-area');
      var spellArea = document.getElementById('spell-game-area');
      var doodleArea = document.getElementById('doodle-game-area');
      if (matchArea) matchArea.style.display = _pointsPrevSub.match || 'none';
      if (choiceArea) choiceArea.style.display = _pointsPrevSub.choice || 'none';
      if (spellArea) spellArea.style.display = _pointsPrevSub.spell || 'none';
      if (doodleArea) doodleArea.style.display = _pointsPrevSub.doodle || 'none';
      if (_pointsPrevSub.match && _pointsPrevSub.match !== 'none' && typeof Match !== 'undefined' && Match.startTimer) Match.startTimer();
    }
    _pointsPrevView = null;
    _pointsPrevSub = null;
    _pointsPanelActive = false;
  }

  function hidePointsDetail() {
    const area = document.getElementById('word-detail-area');
    const wordList = document.getElementById('word-list');
    const quizBar = document.getElementById('quiz-toggle-bar');

    if (area) area.style.display = 'none';

    // 回到进入积分页前的视图（从 KET/报告/测验等页面进入时，学习视图是空的，必须切回）
    const _returnToLearn = !_pointsPrevView || _pointsPrevView === 'learn';
    if (_pointsPrevView && _pointsPrevView !== 'learn') {
      switchView(_pointsPrevView);
    }
    _pointsPrevView = null;

    // 恢复学习视图的「← 返回首页」按钮（进入积分页时被隐藏）
    const backHome = document.getElementById('learn-back-home');
    if (backHome) {
      backHome.style.display = (_pointsPrevSub && _pointsPrevSub.backHome) ? _pointsPrevSub.backHome : 'flex';
    }
    // 恢复模块标题
    const moduleTitle = document.getElementById('learn-module-title');
    if (moduleTitle) {
      moduleTitle.style.display = (_pointsPrevSub && _pointsPrevSub.moduleTitle) ? _pointsPrevSub.moduleTitle : 'block';
    }

    // 恢复进入积分页前的子视图（单词消消乐 / 选择题 / 单词表）
    if (_pointsPrevSub) {
      if (quizBar) quizBar.style.display = _pointsPrevSub.quizBar || '';
      const matchArea = document.getElementById('match-game-area');
      const choiceArea = document.getElementById('choice-learn-area');
      if (matchArea) matchArea.style.display = _pointsPrevSub.match || 'none';
      if (choiceArea) choiceArea.style.display = _pointsPrevSub.choice || 'none';
      const spellArea = document.getElementById('spell-game-area');
      if (spellArea) spellArea.style.display = _pointsPrevSub.spell || 'none';
      const doodleArea = document.getElementById('doodle-game-area');
      if (doodleArea) doodleArea.style.display = _pointsPrevSub.doodle || 'none';
      if (_pointsPrevSub.match && _pointsPrevSub.match !== 'none' &&
          typeof Match !== 'undefined' && Match.startTimer) {
        Match.startTimer();
      }
      // 仅当停留在学习视图时才需要手动修正顶栏标题；切回其他视图时标题由 switchView 设置
      if (_returnToLearn) {
        if (_pointsPrevSub.match && _pointsPrevSub.match !== 'none') {
          document.getElementById('topbar-title').textContent = '🎴 单词消消乐';
        } else if (_pointsPrevSub.spell && _pointsPrevSub.spell !== 'none') {
          document.getElementById('topbar-title').textContent = '🔤 单词拼写';
        } else if (_pointsPrevSub.doodle && _pointsPrevSub.doodle !== 'none') {
          document.getElementById('topbar-title').textContent = '✍️ 单词随手拼';
        } else {
          document.getElementById('topbar-title').textContent = '📚 英语学习';
        }
      }
      _pointsPrevSub = null;
    }
    // 回到学习视图时，恢复进入积分页前的子层级（课文列表 / 课文详情 / 单词详情 / 单词表）
    _pointsPanelActive = false;
    if (_returnToLearn) restoreLearnView();
  }

  // ========== P4-③ 云同步：全量备份/恢复 ==========
  function _syncKeys() {
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      if (k.indexOf('points_') === 0 || k.indexOf('progress_') === 0 ||
          k.indexOf('review_') === 0 || k.indexOf('last_study_') === 0 ||
          k.indexOf('wordlearn_') === 0 || k.indexOf('pk_last_') === 0 ||
          k.indexOf('rarecord_') === 0 ||
          // 积分商城 P1：消费四键走同一同步管道；shop_device_id 属设备标识，不同步
          k.indexOf('wallet_') === 0 || k.indexOf('inv_') === 0 ||
          k.indexOf('ledger_') === 0 || k.indexOf('voucher_') === 0 ||
          k.indexOf('tts_engine') === 0 || k === 'en_voice' || k === 'zh_voice' ||
          k === 'speech_rate' || k === 'big_font') {
        keys.push(k);
      }
    }
    return keys;
  }
  function exportAllData() {
    const keys = _syncKeys();
    const dump = { version: '2.0', type: 'english_app_backup', exportDate: new Date().toISOString(), userId: USER_ID, data: {} };
    keys.forEach(function (k) { dump.data[k] = localStorage.getItem(k); });
    const jsonStr = JSON.stringify(dump, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'english_learning_backup_' + new Date().toISOString().split('T')[0] + '.json';
    a.click();
    URL.revokeObjectURL(url);
    toast('✓ 已备份 ' + keys.length + ' 项数据！请妥善保管备份文件');
  }
  function importAllData() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = function (e) {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = function (event) {
        try {
          const importData = JSON.parse(event.target.result);
          if (!importData || importData.type !== 'english_app_backup' || !importData.data) {
            toast('❌ 文件格式不正确');
            return;
          }
          const keys = Object.keys(importData.data);
          // 跨设备恢复：备份里的 key 带原设备 USER_ID，当前设备 USER_ID 通常不同；
          // 直接写回会导致新设备按 <前缀>_当前ID 读取时找不到数据。统一迁移到当前 USER_ID。
          const backupUid = importData.userId || '';
          function migrateKey(k) {
            return (backupUid && backupUid !== USER_ID) ? k.split(backupUid).join(USER_ID) : k;
          }
          // ===== P1 SHOP MERGE HELPERS START =====
          function isShopKey(k) {
            return k.indexOf('wallet_') === 0 || k.indexOf('inv_') === 0 ||
                   k.indexOf('ledger_') === 0 || k.indexOf('voucher_') === 0;
          }
          function readJsonSafe(raw, fallback) {
            if (raw == null) return fallback;
            try {
              const v = JSON.parse(raw);
              return (v && typeof v === 'object') ? v : fallback;
            } catch (e) { return fallback; }
          }
          function mergeLedger(currentRaw, incomingRaw) {
            const out = [];
            const seen = Object.create(null);
            [currentRaw, incomingRaw].forEach(function (raw) {
              let arr;
              try { arr = JSON.parse(raw || '[]'); } catch (e) { arr = []; }
              if (!Array.isArray(arr)) return;
              arr.forEach(function (e) {
                if (!e || typeof e !== 'object' || !e.orderId || seen[e.orderId]) return;
                seen[e.orderId] = true;
                out.push(e);
              });
            });
            return out;
          }
          function sumLedger(arr) {
            let s = 0;
            arr.forEach(function (e) {
              const n = Number(e && e.amount);
              if (isFinite(n) && n > 0) s += n;
            });
            return s;
          }
          function mergeWallet(currentRaw, incomingRaw, ledger) {
            const cur = readJsonSafe(currentRaw, {});
            const inc = readJsonSafe(incomingRaw, {});
            // 有流水时严格按流水重算；仅双方都无流水（老备份）才沿用旧值最大值，避免余额凭空归零
            const spent = ledger.length ? sumLedger(ledger)
              : Math.max(Number(cur.spent) || 0, Number(inc.spent) || 0);
            return {
              spent: spent,
              updatedAt: String(cur.updatedAt || '') > String(inc.updatedAt || '')
                ? cur.updatedAt : (inc.updatedAt || '')
            };
          }
          function mergeInv(currentRaw, incomingRaw) {
            const cur = readJsonSafe(currentRaw, {});
            const inc = readJsonSafe(incomingRaw, {});
            const owned = Object.assign({}, (cur.owned && typeof cur.owned === 'object') ? cur.owned : {});
            const incOwned = (inc.owned && typeof inc.owned === 'object') ? inc.owned : {};
            Object.keys(incOwned).forEach(function (id) {
              if (!Object.prototype.hasOwnProperty.call(owned, id) ||
                  String(incOwned[id]) > String(owned[id])) owned[id] = incOwned[id];
            });
            const incomingNewer = String(inc.updatedAt || '') > String(cur.updatedAt || '');
            const equipped = Object.assign({}, incomingNewer ? (inc.equipped || {}) : (cur.equipped || {}));
            Object.keys(equipped).forEach(function (slot) {
              if (!Object.prototype.hasOwnProperty.call(owned, equipped[slot])) delete equipped[slot];
            });
            return {
              owned: owned,
              equipped: equipped,
              updatedAt: incomingNewer ? inc.updatedAt : (cur.updatedAt || '')
            };
          }
          function voucherRedeemed(v) {
            return !!(v && (v.usedAt || v.state === '已核销' || v.state === 'used' ||
                            v.state === 'redeemed' || v.state === 'consumed'));
          }
          function mergeVoucher(currentRaw, incomingRaw) {
            const cur = readJsonSafe(currentRaw, {});
            const inc = readJsonSafe(incomingRaw, {});
            const byId = Object.create(null);
            const order = [];
            [cur, inc].forEach(function (v) {
              if (!v || !Array.isArray(v.list)) return;
              v.list.forEach(function (item) {
                if (!item || !item.id) return;
                if (!byId[item.id]) { byId[item.id] = item; order.push(item.id); return; }
                const old = byId[item.id];
                if (voucherRedeemed(item) && !voucherRedeemed(old)) byId[item.id] = item;
                else if (!voucherRedeemed(item) && !voucherRedeemed(old) &&
                         String(item.ts || '') > String(old.ts || '')) byId[item.id] = item;
              });
            });
            return { list: order.map(function (id) { return byId[id]; }) };
          }
          function shopKeyOf(prefix) { return prefix + USER_ID; }
          function importedShopRaw(prefix) {
            for (let i = 0; i < keys.length; i++) {
              if (keys[i].indexOf(prefix) === 0) return importData.data[keys[i]];
            }
            return null;
          }
          // ===== P1 SHOP MERGE HELPERS END =====

          if (!window.confirm('将恢复 ' + keys.length + ' 项数据。\n当前设备上的学习记录将被覆盖/合并。\n\n确定继续吗？')) {
            toast('已取消恢复');
            return;
          }
          // 合并策略：points_ 取大值；商城四键走专用合并；其余直接覆盖
          keys.forEach(function (k) {
            const newVal = importData.data[k];
            const destKey = migrateKey(k);
            if (isShopKey(k)) return;             // 商城四键稍后统一按语义合并，绝不能走 points_ 取大值分支
            if (k.indexOf('points_') === 0) {
              const cur = localStorage.getItem(destKey);
              if (cur) {
                try {
                  const curObj = JSON.parse(cur);
                  const newObj = JSON.parse(newVal);
                  const merged = JSON.parse(cur);
                  merged.total = Math.max(curObj.total || 0, newObj.total || 0);
                  merged.today = Math.max(curObj.today || 0, newObj.today || 0);
                  merged.streak = Math.max(curObj.streak || 0, newObj.streak || 0);
                  localStorage.setItem(destKey, JSON.stringify(merged));
                  return;
                } catch (err) {}
              }
            }
            localStorage.setItem(destKey, newVal);
          });
          // ===== P1 SHOP MERGE APPLY START =====
          const ledgerMerged = mergeLedger(localStorage.getItem(shopKeyOf('ledger_')), importedShopRaw('ledger_'));
          const ledgerCur = localStorage.getItem(shopKeyOf('ledger_'));
          if (ledgerMerged.length || ledgerCur != null || importedShopRaw('ledger_') != null) {
            localStorage.setItem(shopKeyOf('ledger_'), JSON.stringify(ledgerMerged));
          }
          const walletCur = localStorage.getItem(shopKeyOf('wallet_'));
          const walletInc = importedShopRaw('wallet_');
          if (ledgerMerged.length || walletCur != null || walletInc != null) {
            localStorage.setItem(shopKeyOf('wallet_'), JSON.stringify(mergeWallet(walletCur, walletInc, ledgerMerged)));
          }
          const invCur = localStorage.getItem(shopKeyOf('inv_'));
          const invInc = importedShopRaw('inv_');
          if (invCur != null || invInc != null) {
            localStorage.setItem(shopKeyOf('inv_'), JSON.stringify(mergeInv(invCur, invInc)));
          }
          const voucherCur = localStorage.getItem(shopKeyOf('voucher_'));
          const voucherInc = importedShopRaw('voucher_');
          if (voucherCur != null || voucherInc != null) {
            localStorage.setItem(shopKeyOf('voucher_'), JSON.stringify(mergeVoucher(voucherCur, voucherInc)));
          }
          // ===== P1 SHOP MERGE APPLY END =====
          toast('✓ 恢复成功！正在刷新…');
          setTimeout(function () { location.reload(); }, 800);
        } catch (err) {
          toast('❌ 文件解析失败：' + err.message);
        }
      };
      reader.readAsText(file);
    };
    input.click();
  }

  // 首次访问提示（仅在首次显示）
  function showFirstTimeHint() {
    const shown = localStorage.getItem('points_hint_shown');
    if (!shown) {
      setTimeout(() => {
        const hint = document.createElement('div');
        hint.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);background:white;padding:24px;border-radius:16px;box-shadow:0 4px 20px rgba(0,0,0,0.15);z-index:3000;max-width:320px;text-align:center';
        hint.innerHTML = `
          <div style="font-size:48px;margin-bottom:16px">🏆</div>
          <div style="font-size:18px;font-weight:700;color:#333;margin-bottom:12px">积分系统已启用</div>
          <div style="font-size:14px;color:#666;line-height:1.6;margin-bottom:16px">
            学习单词和课文可以获得积分！<br>
            点击顶部 <strong>🏆 积分</strong> 查看详情和兑换徽章。
          </div>
          <button onclick="this.parentElement.remove();localStorage.setItem('points_hint_shown','1')" style="background:linear-gradient(135deg,#4f9fff,#6c63ff);color:white;border:none;padding:10px 24px;border-radius:8px;font-weight:600;cursor:pointer">
            开始学习
          </button>
        `;
        document.body.appendChild(hint);
      }, 1500);
    }
  }


  let currentModule = null;
  let currentWords = [];
  let currentQuizIndex = 0;
  let currentQuizMode = "en_to_cn"; // "en_to_cn" | "cn_to_en"
  let quizOrder = []; // 打乱顺序的单词ID列表

  // 课文学习相关状态
  let currentLessonModule = null;
  let currentLessonData = null;
  let currentLessonGrade = '三年级上册';

  // 学习视图当前子层级：从设置页 / 积分页返回时据此恢复
  // 'lesson-modules' 课文模块总列表 | 'lesson-units' 某模块的篇列表 | 'lesson-detail' 课文详情
  // 'words' 单词列表 | 'word-detail' 单词详情
  let learnMode = null;
  // 子层级的重建函数（课文详情 / 单词详情的容器会被积分面板覆盖，返回时需重绘）
  let learnRestoreFn = null;

  // 从设置页 / 积分页返回学习视图时，恢复进入前的子层级
  function restoreLearnView() {
    // 积分面板显示期间不要重绘学习子层级（否则从积分页进设置再返回会被顶掉）
    if (_pointsPanelActive) return;
    var _wl = document.getElementById('word-list');
    var _wda = document.getElementById('word-detail-area');
    // 详情层级：重新渲染（内容被积分面板覆盖过）
    if (learnRestoreFn) {
      var fn = learnRestoreFn;
      learnRestoreFn = null;
      fn();
      return;
    }
    if (learnMode === 'lesson-units' && currentLessonModule) {
      openLessonModule(currentLessonModule, currentLessonGrade);
      return;
    }
    if (learnMode === 'lesson-modules') {
      showTextbookList(true);
      return;
    }
    // 消消乐 / 选择题 / 拼写层级：保持原样，不切回单词表
    var matchArea = document.getElementById('match-game-area');
    var choiceArea = document.getElementById('choice-learn-area');
    var spellArea = document.getElementById('spell-game-area');
    var doodleArea = document.getElementById('doodle-game-area');
    var subVisible = (matchArea && matchArea.style.display && matchArea.style.display !== 'none') ||
                     (choiceArea && choiceArea.style.display && choiceArea.style.display !== 'none') ||
                     (spellArea && spellArea.style.display && spellArea.style.display !== 'none') ||
                     (doodleArea && doodleArea.style.display && doodleArea.style.display !== 'none');
    if (subVisible) {
      if (_wda) _wda.style.display = 'none';
      return;
    }
    // 单词列表等默认层级：容器内容未被覆盖，只需恢复显示
    if (_wl) _wl.style.display = 'block';
    if (_wda) _wda.style.display = 'none';
  }

  // 恢复消消乐页面（从设置页 / 积分页返回时调用；保持粘性以便反复进出）
  function restoreMatchView() {
    learnMode = 'match';
    learnRestoreFn = restoreMatchView;
    var el = function (id, v) { var e = document.getElementById(id); if (e) e.style.display = v; };
    el('word-list', 'none');
    el('word-detail-area', 'none');
    el('choice-learn-area', 'none');
    el('match-game-area', 'block');
    el('learn-module-title', 'block');
    el('quiz-toggle-bar', '');
    document.getElementById('topbar-title').textContent = '🎴 单词消消乐';
    // 一局尚未结束时恢复计时；已到结算页则保持结算状态
    if (typeof Match !== 'undefined' && Match.startTimer && !Match.finished) Match.startTimer();
  }

  // 恢复选择题学习页面
  function restoreChoiceView() {
    learnMode = 'choice';
    learnRestoreFn = restoreChoiceView;
    var el = function (id, v) { var e = document.getElementById(id); if (e) e.style.display = v; };
    el('word-list', 'none');
    el('word-detail-area', 'none');
    el('match-game-area', 'none');
    el('choice-learn-area', 'block');
    el('quiz-toggle-bar', '');
    document.getElementById('topbar-title').textContent = '🎯 开始学习';
    syncLearnBackLabel();
  }

  // 恢复单词拼写页面
  function restoreSpellView() {
    learnMode = 'spell';
    learnRestoreFn = restoreSpellView;
    var el = function (id, v) { var e = document.getElementById(id); if (e) e.style.display = v; };
    el('word-list', 'none');
    el('word-detail-area', 'none');
    el('choice-learn-area', 'none');
    el('match-game-area', 'none');
    el('spell-game-area', 'block');
    el('learn-module-title', 'block');
    el('quiz-toggle-bar', '');
    document.getElementById('topbar-title').textContent = '🔤 单词拼写';
  }

  // ========== 工具函数 ==========
  function toast(msg) {
    const t = document.getElementById("toast");
    t.textContent = msg;
    t.classList.add("show");
    setTimeout(() => t.classList.remove("show"), 2000);
  }

  let currentView = 'home';

  // 是否处于「点击单词表某个单词进入的单个单词详情页」：
  // 此时顶部吸顶返回按钮应显示「返回单词表」，点击回到单词表。
  // 单词学习 tab（做题页/结算页 learnMode==='choice'）不属于此场景，仍返回首页。
  function isWordDetailView() {
    return learnMode === 'word-detail';
  }

  // 学习视图顶部返回按钮统一分流：
  // 单个单词详情页 → 返回单词表；其余场景（含单词学习 tab、测验、游戏、课文等）→ 返回首页。
  function learnBack() {
    if (isWordDetailView()) {
      showWordList();
    } else {
      switchView('home');
    }
  }

  // 同步顶部返回按钮文案：仅单个单词详情页显示「返回单词表」。
  function syncLearnBackLabel() {
    var _bh = document.getElementById('learn-back-home');
    if (!_bh) return;
    var _label = isWordDetailView() ? '返回单词表' : '返回首页';
    _bh.innerHTML = '<span class="nav-back-ico" aria-hidden="true">←</span> ' + _label;
    _bh.setAttribute('aria-label', _label);
  }

  function setActiveTab(name) {
    document.querySelectorAll('.tab-btn').forEach(function(b) {
      b.classList.toggle('active', b.getAttribute('data-tab') === name);
    });
    syncLearnBackLabel();
  }

  // ===== 年级模块 tab：同入口重复点击仅平滑置顶（不重建/DOM 不动/不重新请求），切换入口后置顶 =====
  // 原生 JS 静态站无 Router/keep-alive；短路分支完全不碰 DOM，
  // 已填表单、答题进度、游戏状态、滚动位置天然原地保留 = keep-alive 等效。
  // GRADE_TAB 记录「由年级 tab 进入」的入口，避免从分类页就地功能态误判为同入口。
  var GRADE_TAB = { tab: null };
  function gradeTabGo(tab, fn, arg) {
    var v = document.querySelector('.view.active');
    var bar = v ? v.querySelector('.tab-bar') : null;
    var activeBtn = bar ? bar.querySelector('.tab-btn.active') : null;
    var extActive = (typeof EXT_FEATURE !== 'undefined' && EXT_FEATURE.active);
    // 测验例外：重复点击「闯关测验」必须重开一局，不能沿用上次的题号/答题记录/结算页
    if (tab !== 'quiz' && GRADE_TAB.tab === tab && activeBtn && activeBtn.getAttribute('data-tab') === tab && !extActive) {
      if (window.scrollTo) window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    GRADE_TAB.tab = tab;
    setActiveTab(tab);   // 统一高亮：顺带补上 spell/doodle 原本未调用 setActiveTab 的缺口
    if (typeof fn === 'function') fn(arg);
    if (window.scrollTo) window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // 课文学习视图下顶栏已显示模块名，隐藏正文残留的紫色模块标题，避免重复
  function hideLearnModuleTitle() {
    var _lmt = document.getElementById('learn-module-title');
    if (_lmt) _lmt.style.display = 'none';
  }

  // 测验页顶栏标题：小托福复用 KET 测验视图，按测验来源显示对应模块名
  function ketQuizTitle() {
    return window._ketQuizReturnView === 'toefl' ? '🎯 小托福测验' : '🎯 KET 测验';
  }

  // ===== 底部导航高亮 =====
  // 规则：年级/课文学习/测验/错词复习 → 「年级」；KET、小托福、拼读及其二级页面 → 各自模块。
  // 三个外部模块复用课文的 learn 视图做单词学习，需按真实来源模块高亮，不能再统一落到「年级」。
  var navLearnModule = 'home';   // learn 视图的真实来源：home(课文) / ket / toefl / phonics
  var bottomNavModule = 'home';  // 当前高亮项；设置等无独立入口的页面沿用进入前的模块
  function navModuleForView(view) {
    if (view === 'learn') return navLearnModule;
    if (view === 'ket-quiz') return window._ketQuizReturnView === 'toefl' ? 'toefl' : 'ket';
    // PK 对战视图按发起模块高亮底部导航
    if (view === 'pk') return (typeof PK !== 'undefined' && PK.state && PK.state.view) ? PK.state.view : bottomNavModule;
    if (view === 'report') {
      if (reportModule === 'ket') return 'ket';
      if (reportModule === 'toefl') return 'toefl';
      if (reportModule === 'phonics') return 'phonics';
      return 'home';
    }
    // 进入顶层模块/首页即重置 learn 视图来源，避免之后从年级进入课文学习时高亮残留
    if (view === 'ket' || view === 'toefl' || view === 'phonics') { navLearnModule = 'home'; return view; }
    if (view === 'home' || view === 'grade' || view === 'quiz' || view === 'review') { navLearnModule = 'home'; return 'home'; }
    // settings 等无独立导航项的页面保持原高亮
    return bottomNavModule;
  }
  function updateBottomNav(name) {
    var m = navModuleForView(name);
    if (m !== 'home' && m !== 'ket' && m !== 'toefl' && m !== 'phonics') m = 'home';
    bottomNavModule = m;
    ['home', 'ket', 'toefl', 'phonics'].forEach(function(v) {
      var el = document.getElementById('nav-' + v);
      if (el) {
        if (v === m) el.classList.add('active');
        else el.classList.remove('active');
      }
    });
  }

  function switchView(name) {
    // 就地模式：功能入口内部调用的 switchView(learn/ket-quiz/pk) 不改变全局 view，
    // 目标内容已嵌入分类页的 stage 中显示；只有真正离开时才由 extFeatureRestore 收尾。
    if (typeof EXT_FEATURE !== 'undefined' && EXT_FEATURE.active && name === EXT_FEATURE.inlineView) {
      var _it = document.getElementById('topbar-title');
      if (_it) _it.textContent = (name === 'pk') ? '⚔️ 单词 PK' : (name === 'ket-quiz') ? ketQuizTitle() : '📚 英语学习';
      return;
    }
    // 真正切到其它 view：先退出就地模式，搬回被嵌入的 view
    if (typeof EXT_FEATURE !== 'undefined' && EXT_FEATURE.active) {
      try { extFeatureLeave(); } catch (e) {}
    }
    // 学习页面内点击学习导航，不重复切换
    if (name === 'learn' && currentView === 'learn') return;
    // 积分面板（无独立返回按钮）覆盖在学习视图上：从 learn 切走时静默收起，避免面板状态残留
    // （放在 currentView 更新之前判断，oldView===learn 才需要清理）
    if (currentView === 'learn' && name !== 'learn' && typeof _pointsPanelActive !== 'undefined' && _pointsPanelActive) {
      try { resetPointsPanel(); } catch (e) {}
    }
    if (name !== 'learn') {
      var _lbh = document.getElementById('learn-back-home');
      if (_lbh) _lbh.style.top = '84px';
    }
    // 离开单词测验页即清空本局状态；下次从测验 tab 进入会 startQuiz 重建一局
    if (currentView === 'quiz' && name !== 'quiz') {
      currentQuizIndex = 0;
      quizOrder = [];
      window.quizAnswerMap = {};
      window._quizRetry = false;
    }
    currentView = name;
    // 离开 PK 页时清理对战计时器，避免后台继续跑
    if (name !== 'pk' && typeof PK !== 'undefined' && PK.state) PK.stop();
    // 离开 PK 视图时兜底恢复顶栏（二维码等待页曾隐藏）
    if (name !== 'pk' && typeof PK !== 'undefined' && PK._restoreTopbar) PK._restoreTopbar();
    // 离开 PK 时关闭可能放大的二维码遮罩，避免全屏遮罩残留在其它页面
    if (name !== 'pk' && typeof PK !== 'undefined' && PK.closeQr) { try { PK.closeQr(); } catch (e) {} }
    // 离开学习页/报告页（切到首页、各模块主页、设置等）时，清理外部模块单词学习的返回上下文，
    // 避免 clExtCtx 残留导致后续报告模块定位误判（报告页返回学习页需保留，故 report 不清理）
    if (name !== 'learn' && name !== 'report') clExtCtx = null;
    // 离开 KET / 拼读 / 小托福页时收起其消消乐面板（计时也停掉）
    try {
      if (Match.scope && Match.scope.type !== 'unit' && name !== 'ket' && name !== 'phonics' && name !== 'toefl') Match.exit();
      // 离开学习页时统一停掉消消乐计时（含单元内 scope）：exit 不覆盖 unit，这里补 stopTimer 防止后台空转
      if (name !== 'learn' && typeof Match.stopTimer === 'function') Match.stopTimer();
      // 离开 KET / 拼读 / 小托福页时收起随手拼面板
      if (typeof Doodle !== 'undefined' && Doodle.scope && Doodle.scope.type !== 'unit' && name !== 'ket' && name !== 'phonics' && name !== 'toefl') Doodle.exit();
      // 离开 KET 页时收起独立的短文阅读（朗读也停掉）
      if (name !== 'ket' && typeof closeKetReading === 'function') closeKetReading();
      // 切换视图时彻底重置朗读（课文/短文）：停掉播放、清高亮、按钮恢复「朗读」初始态
      try { LessonReader.stop(); } catch (e) {}
      // 复位跟读状态：停掉可能仍在进行的录音/回放，避免麦克风残留与下次跟读首次点击失效
      try { if (typeof raStop === 'function') raStop(); } catch (e) {}
    } catch (e) {}   // Match 尚未初始化时忽略
    document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
    document.getElementById("view-" + name).classList.add("active");
    const titles = { grade: "📚 英语学习", home: "📚 英语学习", learn: "📚 英语学习", quiz: "✏️ 测验", review: "🔴 错词复习", report: "📊 学习报告", ket: "🪜 KET 学习", "ket-quiz": ketQuizTitle(), toefl: "🎓 小托福", phonics: "🔤 自然拼读", pk: "⚔️ 单词 PK", settings: "⚙️ 设置", login: "☁️ 账号与云同步", shop: "🏆 积分商城" };
    document.getElementById("topbar-title").textContent = titles[name] || "";
    // 年级选择页不显示右上角
    // 顶栏年级标签已按需求全局移除（仅保留元素供文本更新，不再显示）
    document.getElementById("grade-display").style.display = "none";
    // 设置齿轮固定在顶栏右上角，所有页面均可点击进入设置
    const _sb = document.getElementById("settings-btn");
    if (_sb) _sb.style.display = "inline-flex";
    const _lb = document.getElementById("login-btn");
    if (_lb) _lb.style.display = "inline-flex";
    updateTopAvatar(); // 切页时同步顶栏头像（覆盖云同步换设备后装备变化）
    if (name === "settings") refreshSettingsInfo();
    if (name === "shop") renderShop();
    if (name === "report") renderReport();
    if (name === "ket") loadKetCategories();
    if (name === "toefl") loadToeflCategories();
    if (name === "phonics") loadPhonics();
    if (name === "home") {
      // 如果没有选年级，回到年级选择页
      if (!currentGrade) { switchView('grade'); loadGrades(); return; }
      loadModules();
    }
    if (name === "grade") loadGrades();
    // 学习页无数据时显示提示（课文学习模式的内容由 openLessonModule 自行渲染，不可覆盖）
    if (name === "learn" && learnMode !== 'lesson-units' && learnMode !== 'lesson-modules' && (!currentWords || currentWords.length === 0)) {
      document.getElementById("word-list").innerHTML = `<div class="empty-state"><div class="empty-state-icon">📖</div><div>请先选择一个模块</div><button class="btn btn-primary" style="margin-top:16px" onclick="backToHome()">去首页选择</button></div>`;
      document.getElementById("quiz-toggle-bar").style.display = "none";
      document.getElementById("learn-module-title").style.display = "none";
    }
    // 更新底部导航激活状态（ket-quiz 视图按测验来源区分 KET / 小托福）
    updateBottomNav(name);
    // 从其他视图（设置页 / 积分页等）切回学习视图时，恢复进入前的子层级
    if (name === "learn") restoreLearnView();
  }

  function capitalize(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  // ========== 课文学习功能 ==========
  // 单词模块到课文模块的映射（包含学期信息）
  // 上N → Module N (三年级上册)
  // 单词模块 → 课文模块+年级（三、四、五、六、七、八年级）
  const WORD_TO_LESSON = {
    // 三年级上册（2024新版：Welcome + Unit 1~6）
    '三上0': { module: 'Welcome to school', grade: '三年级上册' },
    '三上1': { module: "Unit 1 Let's be friends!", grade: '三年级上册' },
    '三上2': { module: 'Unit 2 My school things', grade: '三年级上册' },
    '三上3': { module: "Unit 3 It's a colourful world!", grade: '三年级上册' },
    '三上4': { module: 'Unit 4 Fun with numbers', grade: '三年级上册' },
    '三上5': { module: "Unit 5 We're family", grade: '三年级上册' },
    '三上6': { module: 'Unit 6 My sweet home', grade: '三年级上册' },
    // 三年级下册（2024新版：Unit 1~6）
    '三下1': { module: 'Unit 1 Animal friends', grade: '三年级下册' },
    '三下2': { module: 'Unit 2 Know your body', grade: '三年级下册' },
    '三下3': { module: 'Unit 3 Yummy food', grade: '三年级下册' },
    '三下4': { module: "Unit 4 What's your hobby?", grade: '三年级下册' },
    '三下5': { module: 'Unit 5 What time is it?', grade: '三年级下册' },
    '三下6': { module: 'Unit 6 A great week', grade: '三年级下册' },
    // 四年级上册（2024新版：Unit 1~6）
    '四上1': { module: 'Unit 1 I love sports', grade: '四年级上册' },
    '四上2': { module: 'Unit 2 Helping at home', grade: '四年级上册' },
    '四上3': { module: "Unit 3 What's the weather like?", grade: '四年级上册' },
    '四上4': { module: 'Unit 4 Wonderful seasons', grade: '四年级上册' },
    '四上5': { module: "Unit 5 Let's go!", grade: '四年级上册' },
    '四上6': { module: 'Unit 6 Find your way', grade: '四年级上册' },
    '四下1': { module: 'Unit 1 People at work', grade: '四年级下册' },
    '四下2': { module: 'Unit 2 How do you feel today', grade: '四年级下册' },
    '四下3': { module: "Unit 3 Everyone's got talent", grade: '四年级下册' },
    '四下4': { module: 'Unit 4 Plant life', grade: '四年级下册' },
    '四下5': { module: 'Unit 5 School events', grade: '四年级下册' },
    '四下6': { module: 'Unit 6 Cool clothes', grade: '四年级下册' },
                    // 五年级
    '五上1': { module: "Unit 1 What's on your plate?", grade: '五年级上册' },
    '五上2': { module: 'Unit 2 A green life', grade: '五年级上册' },
    '五上3': { module: 'Unit 3 Happy together', grade: '五年级上册' },
    '五上4': { module: 'Unit 4 A better me', grade: '五年级上册' },
    '五上5': { module: 'Unit 5 Look into the future', grade: '五年级上册' },
    '五上6': { module: 'Unit 6 Enjoy the festivals', grade: '五年级上册' },
    '五下1': { module: 'Unit 1 Growing up', grade: '五年级下册' },
    '五下2': { module: 'Unit 2 You can make a difference', grade: '五年级下册' },
    '五下3': { module: 'Unit 3 We love reading', grade: '五年级下册' },
    '五下4': { module: 'Unit 4 Back in time', grade: '五年级下册' },
    '五下5': { module: 'Unit 5 Work it out', grade: '五年级下册' },
    '五下6': { module: 'Unit 6 Then and now', grade: '五年级下册' },
    // 六年级上册（2024新版：Unit 1~6）
    '六上1': { module: 'Unit 1 What do you do with money?', grade: '六年级上册' },
    '六上2': { module: "Unit 2 What's your opinion?", grade: '六年级上册' },
    '六上3': { module: 'Unit 3 Wonderful nature', grade: '六年级上册' },
    '六上4': { module: 'Unit 4 We can do it!', grade: '六年级上册' },
    '六上5': { module: 'Unit 5 Health matters', grade: '六年级上册' },
    '六上6': { module: 'Unit 6 See the world', grade: '六年级上册' },
    // 六年级下册（2024新版：Unit 1~6）
    '六下1': { module: 'Unit 1 Play by the rules', grade: '六年级下册' },
    '六下2': { module: 'Unit 2 In the face of disasters', grade: '六年级下册' },
    '六下3': { module: 'Unit 3 Wild animals', grade: '六年级下册' },
    '六下4': { module: "Unit 4 Let's be creative!", grade: '六年级下册' },
    '六下5': { module: 'Unit 5 Reach for the stars', grade: '六年级下册' },
    '六下6': { module: 'Unit 6 High flyers', grade: '六年级下册' },
    // 七年级上册（外研版新标准2024新版：Starter + Unit 1~6）
    '七上0': { module: 'Starter Welcome to junior high!', grade: '七年级上册' },
    '七上1': { module: 'Unit 1 A new start', grade: '七年级上册' },
    '七上2': { module: 'Unit 2 More than fun', grade: '七年级上册' },
    '七上3': { module: 'Unit 3 Family ties', grade: '七年级上册' },
    '七上4': { module: 'Unit 4 Time to celebrate', grade: '七年级上册' },
    '七上5': { module: 'Unit 5 The power of plants', grade: '七年级上册' },
    '七上6': { module: 'Unit 6 Fantastic friends', grade: '七年级上册' },
    // 七年级下册（外研版新标准2025新版：Unit 1~6）
    '七下1': { module: 'Unit 1 The secrets of happiness', grade: '七年级下册' },
    '七下2': { module: 'Unit 2 Go for it!', grade: '七年级下册' },
    '七下3': { module: 'Unit 3 Food matters', grade: '七年级下册' },
    '七下4': { module: 'Unit 4 The art of having fun', grade: '七年级下册' },
    '七下5': { module: 'Unit 5 Amazing nature', grade: '七年级下册' },
    '七下6': { module: 'Unit 6 Hitting the road', grade: '七年级下册' },
    // 八年级上册（外研版新标准2025秋新版：Unit 1~6）
    '八上1': { module: 'Unit 1 This is me', grade: '八年级上册' },
    '八上2': { module: 'Unit 2 Getting along', grade: '八年级上册' },
    '八上3': { module: 'Unit 3 Make it happen!', grade: '八年级上册' },
    '八上4': { module: 'Unit 4 Digital life', grade: '八年级上册' },
    '八上5': { module: 'Unit 5 Play by the rules?', grade: '八年级上册' },
    '八上6': { module: 'Unit 6 When disaster strikes', grade: '八年级上册' },
    // 八年级下册（外研版新标准2026春新版：Unit 1~6）
    '八下1': { module: 'Unit 1 Career talks', grade: '八年级下册' },
    '八下2': { module: 'Unit 2 Growing pains and gains', grade: '八年级下册' },
    '八下3': { module: 'Unit 3 What makes a great team?', grade: '八年级下册' },
    '八下4': { module: 'Unit 4 Helping out', grade: '八年级下册' },
    '八下5': { module: 'Unit 5 Looking into nature', grade: '八年级下册' },
    '八下6': { module: 'Unit 6 Living with nature', grade: '八年级下册' },
  };

  // 单元显示名：「模块键 + 单元名」，如 五上1 What's on your plate?
  function moduleLabel(key) {
    const m = WORD_TO_LESSON[key];
    if (!m) return key || '';
    const short = (m.module || '').replace(/^Unit\s*\d+\s*/, '').trim() || m.module;
    return key + ' ' + short;
  }

  // 由课文模块名 + 学期反查单词模块键（五上1 之类）
  function wordModuleKey(lessonModule, grade) {
    for (const k in WORD_TO_LESSON) {
      const m = WORD_TO_LESSON[k];
      if (m.module === lessonModule && (!grade || m.grade === grade)) return k;
    }
    return null;
  }

  async function showTextbookList(forceModules) {
    // 智能跳转：如果当前在某个单词模块中，直接打开对应的课文模块
    if (!forceModules && currentModule && WORD_TO_LESSON[currentModule]) {
      const mapping = WORD_TO_LESSON[currentModule];
      // 直接进入对应模块的单元列表（带上学期参数）
      setActiveTab('textbook');
      await openLessonModule(mapping.module, mapping.grade);
      return;
    }

    // 否则显示所有课文模块列表
    learnMode = 'lesson-modules';
    learnRestoreFn = null;
    switchView('learn');
    setActiveTab('textbook');
    hideLearnModuleTitle();
    document.getElementById('word-list').style.display = 'none';
    document.getElementById('word-detail-area').style.display = 'none';
    document.getElementById('choice-learn-area').style.display = 'none';
    hideMatchGame();
    var _spa = document.getElementById('spell-game-area');
    if (_spa) _spa.style.display = 'none';
    document.getElementById('quiz-toggle-bar').style.display = '';

    const area = document.getElementById('word-list');
    area.style.display = 'block';
    area.innerHTML = '<div class="spinner"></div>';

    try {
      const modules = await apiGET('/api/textbook/modules');
      area.innerHTML = '<div class="section-title">选择课文模块</div>';

      const grid = document.createElement('div');
      grid.className = 'module-grid';

      for (const m of modules) {
        const card = document.createElement('div');
        card.className = 'module-card';
        const gradeLabel = m.grade ? ` <span style="font-size:11px;color:#888;font-weight:normal">(${m.grade})</span>` : '';
        card.innerHTML = `
          <div class="module-name">${m.module}${gradeLabel}</div>
          <div class="module-count">${m.unit_count} 篇</div>
        `;
        // 模块点击时带上学年级+学期参数（grade_label = 年级+学期，如 '三年级上册'）
        card.onclick = () => openLessonModule(m.module, m.grade_label || m.grade);
        grid.appendChild(card);
      }

      area.appendChild(grid);
    } catch (e) {
      area.innerHTML = '<div class="empty-state"><div class="empty-state-icon">⚠️</div><div>加载失败：' + e.message + '</div></div>';
    }
  }

  async function openLessonModule(moduleName, grade) {
    learnMode = 'lesson-units';
    learnRestoreFn = null;
    switchView('learn');
    const quizBar = document.getElementById('quiz-toggle-bar');
    if (quizBar) quizBar.style.display = ''; // 恢复CSS的grid布局，内联flex会把5个tab挤在一起
    // 隐藏其他学习子视图，显示课文列表容器
    document.getElementById('word-detail-area').style.display = 'none';
    document.getElementById('choice-learn-area').style.display = 'none';
    hideMatchGame();
    var _spa = document.getElementById('spell-game-area');
    if (_spa) _spa.style.display = 'none';
    const _wl = document.getElementById('word-list');
    if (_wl) _wl.style.display = 'block';
    const gradeLabel = grade || currentLessonGrade || "三年级上册";
    currentLessonModule = moduleName;
    currentLessonGrade = grade || currentLessonGrade || '三年级上册';
    document.getElementById('topbar-title').textContent = '📖 ' + (wordModuleKey(moduleName, currentLessonGrade) ? moduleLabel(wordModuleKey(moduleName, currentLessonGrade)) : moduleName);
    hideLearnModuleTitle();
    // 联动更新年级提示文本（显示与否由 switchView 统一控制：学习页不显示）
    const gradeMatch = (grade || currentLessonGrade || '').match(/^[^-]+?年级/);
    const gradeDisplay = document.getElementById('grade-display');
    if (gradeDisplay) gradeDisplay.textContent = gradeMatch ? gradeMatch[0] : '三年级';

    try {
      // 根据是否有指定学期决定 URL
      let url = '/api/textbook/' + encodeURIComponent(moduleName);
      if (grade) {
        url += '?grade_label=' + encodeURIComponent(grade || currentLessonGrade || '三年级上册');
      }
      const data = await apiGET(url);
      currentLessonData = data.units;
      currentLessonGrade = data.grade || currentLessonGrade;
      
      const area = document.getElementById('word-list');
      area.innerHTML = '';
      
      // 单元列表
      const title = document.createElement('div');
      title.className = 'section-title';
      title.textContent = '选择篇';
      area.appendChild(title);
      const _meta = document.createElement('div');
      _meta.className = 'cl-meta';
      _meta.innerHTML = '<span class="keep">总计 ' + currentLessonData.length + ' 篇课文</span>';
      area.appendChild(_meta);
      
      for (const unit of currentLessonData) {
        const unitCard = document.createElement('div');
        unitCard.className = 'word-item word-row';
        unitCard.innerHTML = `
          <div class="word-item-left">
            <div class="word-item-word">${unit.unit}</div>
            <div class="word-item-chinese" style="color:#999;font-size:12px">${unit.content.length} 段对话</div>
          </div>
          <div style="font-size:20px;color:#6c63ff">▶</div>
        `;
        unitCard.onclick = () => showLessonDetail(unit);
        area.appendChild(unitCard);
      }
    } catch (e) {
      toast('加载课文失败：' + e.message);
    }
  }

  function showLessonDetail(unit, skipReward) {
    document.getElementById('word-list').style.display = 'none';
    learnMode = 'lesson-detail';
    learnRestoreFn = function () { showLessonDetail(unit, true); };

    if (!skipReward) {
      // 获得积分：打开课文
      const lessonId = unit.unit || 'lesson_' + Date.now();
      const result = Points.earn('lesson_open', lessonId);
      if (result.success) {
        showPointsToast(result.points, Points.getMessage('lesson_open'));
        updatePointsDisplay();
      }
    }

    // P4-② 记录「继续上次学习」（课文）
    localStorage.setItem('last_study_' + USER_ID, JSON.stringify({ type: 'lesson', title: unit.unit, grade: currentLessonGrade, unit: unit }));

    const area = document.getElementById('word-detail-area');
    area.style.display = 'block';
    // 课文详情页：单独调大「返回首页」吸顶距离，避免与顶栏过近
    var _tb = document.querySelector('.topbar');
    var _sticky = ((_tb ? _tb.offsetHeight : 66) + 8) + 'px';
    var _lbh = document.getElementById('learn-back-home');
    if (_lbh) _lbh.style.top = _sticky;
    
    document.getElementById('topbar-title').textContent = '📖 ' + unit.unit;
    hideLearnModuleTitle();
    
    // 构建对话内容（按词拆成 span：整篇朗读时可跟随高亮，点击某句可跳转朗读）
    function escapeHtml(s) { return String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }
    let dialogueHTML = '';
    unit.content.forEach((line, idx) => {
      const roleColor = getRoleColor(line.role);
      const lineVoice = ROLE_VOICE_BY_ID[roleVoiceId(line.role)];
      const roleBadge = lineVoice
        ? ' <span title="分角色朗读：' + lineVoice.label + '" style="font-size:12px;opacity:.85">' + (lineVoice.gender === 'female' ? '♀' : '♂') + '</span>'
        : '';
      const lineId = 'ra-line-' + idx;
      dialogueHTML += `
        <div class="ra-line-item lr-line" id="${lineId}" data-idx="${idx}" style="margin-bottom:16px;padding:12px;background:#f9f9ff;border-radius:12px;border-left:4px solid ${roleColor}">
          <div style="font-weight:600;color:${roleColor};margin-bottom:4px;font-size:14px">${line.role}${roleBadge}</div>
          <div id="${lineId}-text" class="lr-text" onclick="LessonReader.jump(${idx})" title="点击从这一句开始朗读" style="font-size:18px;color:#333;margin-bottom:4px;line-height:1.6">${lrWordsHtml(line.text)}</div>
          <div style="font-size:14px;color:#8a6d3b;line-height:1.6;margin:2px 0 8px;padding:6px 10px;background:#fff8e8;border-radius:6px">${line.translation || '（暂无翻译）'}</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button class="btn btn-secondary btn-sm lr-speak-btn" data-idx="${idx}" style="padding:4px 12px;font-size:12px;border-radius:6px">🔊 朗读</button>
            <button class="ra-btn" onclick="raToggle(document.getElementById('${lineId}-text'), '${escapeForJS(line.text)}', ${idx})" style="padding:4px 12px;font-size:12px;border-radius:6px;background:#fff0f0;border:1px solid #ffb3b3;color:#d32f2f;font-weight:600;cursor:pointer;transition:all 0.3s;display:inline-flex;align-items:center;gap:3px">
              🎤 跟读
            </button>
          </div>
        </div>
      `;
    });
    
    area.innerHTML = `
      <button id="lesson-back-units" class="btn btn-secondary nav-back-btn" onclick="backToLessonUnits()" style="position:sticky;top:156px;z-index:95;display:flex;align-items:center;gap:6px;padding:10px 16px;font-size:14px;border-radius:999px;font-weight:600;margin-bottom:16px" type="button" aria-label="返回篇列表">
        <span class="nav-back-ico" aria-hidden="true">←</span> 返回篇列表
      </button>
      
      <div class="word-detail-card" style="margin-bottom:180px;text-align:left">
        <h3 style="margin-bottom:16px;color:#333;display:flex;align-items:center;gap:8px">
          <span style="font-size:24px">💬</span>
          对话原文
        </h3>
        <div style="line-height:1.8">
          ${dialogueHTML}
        </div>
      </div>

      <!-- 朗读控制条：固定悬浮于底部导航上方，滚动到任何位置都可操作 -->
      <div class="lr-dock" id="lesson-reader-dock">
        <div class="lr-ctrl">
          <button class="lr-ctrl-btn lr-ctrl-main" id="lesson-full-speak-btn" data-reading="0">🔊 朗读整篇课文</button>
          <button class="lr-ctrl-btn lr-ctrl-sub" id="lesson-replay-btn" style="display:none">🔁 重播</button>
        </div>
        <div class="lr-bar" id="lesson-read-bar" style="display:none"><i></i></div>
        <div class="lr-progress" id="lesson-read-progress" style="display:none"></div>
        <div class="lr-nav">
          <button class="quiz-nav-btn" style="flex:1;display:none" id="lesson-prev-unit-btn">
            ⬅️ 上一篇
          </button>
          <button class="quiz-nav-btn" style="flex:1;display:none" id="lesson-next-unit-btn">
            下一篇 ➡️
          </button>
        </div>
      </div>
    `;

    // 吸顶按钮随顶栏实际高度自适应（长标题折行时顶栏会变高）
    var _tb2 = document.querySelector('.topbar');
    var _tbH = _tb2 ? _tb2.offsetHeight : 66;
    var _bb = document.getElementById('lesson-back-units');
    if (_bb) _bb.style.top = (_tbH + 60) + 'px';

    // 绑定整篇朗读控制条：播放 / 暂停 / 继续 / 重播
    var fullSpeakBtn = document.getElementById("lesson-full-speak-btn");
    if (fullSpeakBtn) {
      fullSpeakBtn.onclick = function() { LessonReader.toggle(); };
    }
    var replayBtn = document.getElementById("lesson-replay-btn");
    if (replayBtn) {
      replayBtn.onclick = function() { LessonReader.replay(); };
    }
    // 绑定句子：采集朗读行；课文整篇朗读同样启用词级焦点转移与滚动跟随
    LessonReader.bind(unit.content, { wordFocus: true, unitLabel: '段对话' });
    // 单句朗读按钮：不再用 inline onclick 传文本（文本含双引号时会被 HTML 属性截断，
    // 如 The word is "早". 导致点击无响应）；改为按 data-idx 从已绑定的行数据取原文。
    area.querySelectorAll('.lr-speak-btn').forEach(function (btn) {
      btn.onclick = function () {
        var i = parseInt(btn.getAttribute('data-idx'), 10);
        var line = LessonReader.lines[i];
        if (line) speakLine(line.text, line.role, line);
      };
    });

    // 计算当前单元在模块中的位置
    var unitIndex = -1;
    if (currentLessonData) {
      for (var i = 0; i < currentLessonData.length; i++) {
        if (currentLessonData[i].unit === unit.unit) {
          unitIndex = i;
          break;
        }
      }
    }

    // 绑定"上一单元"按钮
    var prevBtn = document.getElementById("lesson-prev-unit-btn");
    if (prevBtn) {
      if (unitIndex > 0) {
        prevBtn.style.display = '';
        prevBtn.onclick = function() {
          showLessonDetail(currentLessonData[unitIndex - 1]);
        };
      } else {
        prevBtn.style.display = 'none';
      }
    }

    // 绑定"下一单元"按钮
    var nextBtn = document.getElementById("lesson-next-unit-btn");
    if (nextBtn) {
      if (currentLessonData && unitIndex >= 0 && unitIndex < currentLessonData.length - 1) {
        nextBtn.style.display = '';
        nextBtn.onclick = function() {
          showLessonDetail(currentLessonData[unitIndex + 1]);
        };
      } else {
        nextBtn.style.display = 'none';
      }
    }

    // 返回按钮已通过 onclick="backToLessonUnits()" 绑定
  }

  function backToLessonUnits() {
    if (typeof stopLessonReading === 'function') stopLessonReading();
    learnMode = 'lesson-units';
    learnRestoreFn = null;
    var _lbh = document.getElementById('learn-back-home');
    if (_lbh) _lbh.style.top = '84px';
    document.getElementById('word-detail-area').style.display = 'none';
    document.getElementById('word-list').style.display = 'block';
    // 直接回当前模块的篇列表：showTextbookList() 会按 currentModule 误跳到别的模块或全部模块列表
    if (currentLessonModule) openLessonModule(currentLessonModule, currentLessonGrade);
    else showTextbookList(true);
  }

  function getRoleColor(role) {
    const colors = {
      'Sam': '#4f9fff',
      'Amy': '#ff6b9d',
      'Daming': '#52c41a',
      'Lingling': '#fa8c16',
      'Ms Smart': '#722ed1',
      'Mr Li': '#13c2c2',
      'Tom': '#eb2f96'
    };
    return colors[role] || '#6c63ff';
  }

  // ========== 课文分角色朗读：角色 → 独立音色 ==========
  // 教材固定人物按设定标注；未收录角色按称谓/名字关键词推断。
  // 动物、旁白、群体等无固定性别的角色返回 null，沿用设置页选中的发音人。
  const ROLE_FEMALE_NAMES = [
    'amy', 'lingling', 'wenwen', 'yanyan', 'jingjing', 'lanlan', 'huahua', 'weiwei',
    'nana', 'jiajia', 'yoyo', 'lulu', 'coco', 'susu', 'mia', 'tippi',
    'mum', 'mother', 'grandma', 'sister', 'girl', 'woman', 'baby',
    'ms smart', 'ms li', 'ms olivia', 'mother hen', 'mum bird',
    'mia', 'yoyo', 'lulu', 'coco', 'susu', 'duoduo', 'zuzu'
  ];
  const ROLE_MALE_NAMES = [
    'sam', 'daming', 'tom', 'ben', 'bob', 'bobo', 'david', 'terry', 'jay', 'ray',
    'jim', 'bobby', 'taotao', 'yangyang', 'li han', 'liu fei', 'lu xun', 'fabre',
    'yang shanzhou', 'samuel pepys', 'detective sharp', 'dad', 'father', 'grandpa',
    'boy', 'man', 'old man', 'dad dog'
  ];
  function singleRoleGender(p) {
    if (ROLE_FEMALE_NAMES.indexOf(p) >= 0) return 'female';
    if (ROLE_MALE_NAMES.indexOf(p) >= 0) return 'male';
    // 先判女：woman / mother hen 都含 man，若先判男会把女性角色误判
    if (/^(ms|mrs|miss)\b|mum|mother|grandma|sister|girl|woman/.test(p)) return 'female';
    if (/^(mr|sir)\b|dad|father|grandpa|boy|man/.test(p)) return 'male';
    return null;
  }
  function roleGender(role) {
    const raw = String(role || '').trim().toLowerCase().replace(/[’]/g, "'");
    if (!raw) return null;
    // 多人合读（如 Sam & Amy）：拆开判断，男女混合时按中性处理，避免整句只像一个人
    // "and" 必须按独立单词拆：grandma / grandpa 内部也含 and 子串，不能把它们截断
    const parts = raw.split(/\s*(?:&|,|\band\b)\s*/i).map(s => s.trim()).filter(Boolean);
    const gs = parts.map(singleRoleGender);
    if (gs.length > 1) {
      if (gs.every(g => g === 'female')) return 'female';
      if (gs.every(g => g === 'male')) return 'male';
      return null;
    }
    return gs[0] || null;
  }
  // 角色音色池：同一性别也拆成多个不同音色，Tom / Mum / Dad 各用各的声音。
  // xfPitch+speed 走讯飞（catherine/henry 的音调语速变体），edge 走网络兜底，
  // sysPitch 用于本机 speechSynthesis 降级，label 显示在角色标识上。
  const ROLE_VOICE_POOL = [
    { id: 'role_f1', gender: 'female', vcn: 'catherine', xfPitch: 50, speed: 50, edge: 'en-GB-SoniaNeural',      sysPitch: 1.24, label: '清亮女声' },
    { id: 'role_f2', gender: 'female', vcn: 'catherine', xfPitch: 58, speed: 52, edge: 'en-US-JennyNeural',       sysPitch: 1.18, label: '柔美女声' },
    { id: 'role_f3', gender: 'female', vcn: 'catherine', xfPitch: 60, speed: 55, edge: 'en-GB-LibbyNeural',       sysPitch: 1.30, label: '少女音' },
    { id: 'role_f4', gender: 'female', vcn: 'catherine', xfPitch: 44, speed: 46, edge: 'en-US-EmmaNeural',        sysPitch: 1.10, label: '成熟女声' },
    { id: 'role_f5', gender: 'female', vcn: 'catherine', xfPitch: 40, speed: 44, edge: 'en-GB-MaisieNeural',      sysPitch: 1.02, label: '沉稳女声' },
    { id: 'role_m1', gender: 'male',   vcn: 'henry',     xfPitch: 50, speed: 50, edge: 'en-GB-RyanNeural',        sysPitch: 0.88, label: '青年男声' },
    { id: 'role_m2', gender: 'male',   vcn: 'henry',     xfPitch: 42, speed: 46, edge: 'en-GB-ThomasNeural',      sysPitch: 0.76, label: '低沉男声' },
    { id: 'role_m3', gender: 'male',   vcn: 'henry',     xfPitch: 57, speed: 55, edge: 'en-US-GuyNeural',         sysPitch: 0.98, label: '活泼男声' },
    { id: 'role_m4', gender: 'male',   vcn: 'henry',     xfPitch: 40, speed: 42, edge: 'en-US-ChristopherNeural', sysPitch: 0.70, label: '沉稳男声' },
    { id: 'role_m5', gender: 'male',   vcn: 'henry',     xfPitch: 47, speed: 48, edge: 'en-US-EricNeural',        sysPitch: 0.82, label: '温和男声' },
    // 以下仅按固定分配使用（老师 / 学生），不参与名字哈希兜底，避免影响其它角色。
    // Edge 无真童声：女童声用 Ana（Cute 标签，最接近童声），男童声用 Roger（Lively 年轻男声）；讯飞靠高 pitch 模拟。
    { id: 'role_teacher', gender: 'female', vcn: 'catherine', xfPitch: 44, speed: 46, edge: 'en-US-AriaNeural',   sysPitch: 1.08, label: '成年女声·老师', fixedOnly: true },
    { id: 'role_child_f', gender: 'female', vcn: 'catherine', xfPitch: 60, speed: 55, edge: 'en-US-AnaNeural',    sysPitch: 1.32, label: '女童声', fixedOnly: true },
    { id: 'role_child_m', gender: 'male',   vcn: 'henry',     xfPitch: 58, speed: 55, edge: 'en-US-RogerNeural',  sysPitch: 1.12, label: '男童声', fixedOnly: true }
  ];
  const ROLE_VOICE_BY_ID = {};
  const ROLE_VOICE_TTS_PROFILES = {};
  ROLE_VOICE_POOL.forEach(function (p) {
    ROLE_VOICE_BY_ID[p.id] = p;
    ROLE_VOICE_TTS_PROFILES[p.id] = { vcn: p.vcn, pitch: p.xfPitch, speed: p.speed };
  });
  const ROLE_VOICE_IDS = {
    female: ROLE_VOICE_POOL.filter(function (p) { return p.gender === 'female' && !p.fixedOnly; }).map(function (p) { return p.id; }),
    male: ROLE_VOICE_POOL.filter(function (p) { return p.gender === 'male' && !p.fixedOnly; }).map(function (p) { return p.id; })
  };
  // 教材高频人物固定分配，避免同性别角色撞音；未列出的角色按名字哈希稳定落到同性别池
  const ROLE_VOICE_ASSIGN = {
    'teacher':'role_teacher', 'narrator':'role_m4',  // 老师固定成年女声；旁白固定沉稳男声（避开主角撞音）
    'barbapapa':'role_m2',  // 巴巴爸爸是孩子们的 Dad，固定低沉男声（避免与 Tom 撞青年男声）
    'lingling':'role_f1', 'amy':'role_f2', 'wenwen':'role_f3', 'jingjing':'role_f4', 'yanyan':'role_f5',
    'huahua':'role_f1', 'weiwei':'role_f2', 'lanlan':'role_f3', 'nana':'role_f4', 'jiajia':'role_f5',
    'tippi':'role_f3', 'little chicken':'role_f3', 'baby':'role_f3',
    // 学生标签统一用儿童音：女童声 / 男童声（此前散落在成人音色池里）
    'girl':'role_child_f', 'student':'role_child_f', 'students':'role_child_f',
    'boy':'role_child_m', 'kids':'role_child_m', 'children':'role_child_m',
    'mum':'role_f4', 'mother':'role_f4', "amy's mum":'role_f4', 'ms smart':'role_f4', 'ms li':'role_f4', 'ms olivia':'role_f4',
    'grandma':'role_f5', 'mother hen':'role_f5', 'woman':'role_f5',
    'tom':'role_m1', 'bob':'role_m1', 'bobo':'role_m1', 'bobby':'role_m1', 'li han':'role_m1', 'jay':'role_m1',
    'dad':'role_m2', 'father':'role_m2', 'man':'role_m2', 'liu fei':'role_m2', 'jim':'role_m2', 'doctor':'role_m2', 'detective sharp':'role_m2',
    'sam':'role_m3', 'taotao':'role_m3', 'ray':'role_m3',
    'daming':'role_m5', 'ben':'role_m5', 'david':'role_m5', 'yangyang':'role_m5',
    'grandpa':'role_m4', 'terry':'role_m4', 'old man':'role_m4', 'lu xun':'role_m4', 'fabre':'role_m4', 'samuel pepys':'role_m4'
  };
  const ROLE_VOICE_PROFILES = {
    female: { pitch: 1.35, label: '女声' },
    male:   { pitch: 0.8,  label: '男声' }
  };
  const VOICE_ID_GENDER = { catherine: 'female', henry: 'male', child_en: 'female' };
  ROLE_VOICE_POOL.forEach(function (p) { VOICE_ID_GENDER[p.id] = p.gender; });
  const ROLE_ALL_VOICE_IDS = ROLE_VOICE_POOL.filter(function (p) { return !p.fixedOnly; }).map(function (p) { return p.id; });
  // 无性别标记但明显是人物的角色（学生 / 主持人 / 管理员等）也分独立音色；
  // 动物、物体、自然景物仍沿用设置页发音人。
  const ROLE_HUMAN_NEUTRAL = /^(teacher|narrator|student|students|kids|children|everyone|all|both|family|friend|my new friend|host|old friends|zookeeper|police officer|forest keeper|barbapapa|tutu|lin jia)\b/i;
  function roleVoiceHash(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  // 以下角色一律沿用设置页发音人（不分配独立音色）：
  // 1) 多人合读：含 & / , / and 分隔符（如 Sam & Amy、Daming and Sam），整句不该只像一个人
  // 2) 群体齐读：Both / Everyone / All / Family 等众人一起说话
  // 3) 动物：真实动物（Susu 猫）与拟人会说话的动物（Mother Hen / Mum Bird / Baby 小鸡等）
  const ROLE_GROUP_CHORUS = /^(both|everyone|everybody|all|family|children|kids|students|people)$/i;
  const ROLE_ANIMAL = /^(susu|baby|mother hen|mum bird|dad dog|little chicken|little dog|bird|dog|duck|frog|rabbit|bear|mouse 1|mouse 2|night owl|silkworm|giraffe)$/i;
  function roleShouldDefault(raw, role) {
    if (/[&,]|\band\b/i.test(raw)) return true;          // 多人合读
    if (ROLE_GROUP_CHORUS.test(raw)) return true;         // 群体齐读
    if (ROLE_ANIMAL.test(raw)) return true;               // 动物
    return false;
  }
  function roleVoiceId(role) {
    const raw = String(role || '').trim().toLowerCase().replace(/[’]/g, "'");
    if (!raw) return null;
    if (roleShouldDefault(raw, role)) return null;        // 合读 / 群体 / 动物：默认音
    if (ROLE_VOICE_ASSIGN[raw]) return ROLE_VOICE_ASSIGN[raw];
    const g = roleGender(role);
    if (!g && !ROLE_HUMAN_NEUTRAL.test(raw)) return null;  // 物体 / 无性别标记：沿用设置发音人
    const ids = g ? ROLE_VOICE_IDS[g] : ROLE_ALL_VOICE_IDS;
    return ids[roleVoiceHash(raw) % ids.length];
  }
  function edgeVoiceFor(voiceId) {
    const p = ROLE_VOICE_BY_ID[voiceId];
    if (p) return p.edge;
    if (voiceId === 'henry') return 'en-GB-RyanNeural';
    if (voiceId === 'catherine' || voiceId === 'child_en') return 'en-GB-SoniaNeural';
    return null;
  }
  function voicePitchFor(voiceId) {
    const p = ROLE_VOICE_BY_ID[voiceId];
    if (p) return p.sysPitch;
    const g = VOICE_ID_GENDER[voiceId];
    return g ? ROLE_VOICE_PROFILES[g].pitch : null;
  }

  function escapeForJS(str) {
    // 先转义反斜杠，再转义引号/换行/脚本结束标记，避免拼进 inline onclick 时破坏字符串或提前闭合 script
    return String(str)
      .replace(/\\/g, '\\\\')
      .replace(/'/g, "\\'")
      .replace(/"/g, '\\"')
      .replace(/\r/g, '\\r')
      .replace(/\n/g, '\\n')
      .replace(/<\//gi, '<\\/')
      .replace(/\u2028/g, '\\u2028')
      .replace(/\u2029/g, '\\u2029');
  }

  // 单句朗读的词级焦点：与整篇朗读共用受控滚动算法，但用独立的焦点类，
  // 避免整篇朗读与单句朗读同时存在时互相覆盖。line 由课文单句按钮传入
  // （LessonReader.lines[i]，含 words/total），其它调用点不传则不启用。
  const SingleFocus = {
    line: null,
    el: null,
    timer: null,
    startAt: 0,
    estMs: 0,
    _el: null,
    // 延迟引用 LessonReader：本对象在 LessonReader 声明之前初始化，不能在字面量里直接取属性
    UI(key, defId) { return LessonReader.UI.call(this, key, defId); },
    dockCoverHeight() { return LessonReader.dockCoverHeight.call(this); },
    start(line, audio) {
      this.stop();
      if (!line || !line.words || !line.words.length) return;
      this.line = line;
      this.el = audio || null;
      this.startAt = Date.now();
      this.estMs = Math.max(700, (line.total / 14) * 1000 / (speechRate || 0.75) + 300);
      line.words.forEach(function (w) {
        if (w && w.el) { try { w.el.setAttribute('tabindex', '-1'); } catch (e) {} }
      });
      const self = this;
      this.timer = setInterval(function () { self.tick(); }, 70);
      this.tick();
    },
    stop() {
      if (this.timer) { clearInterval(this.timer); this.timer = null; }
      this.clear();
      this.line = null;
      this.el = null;
    },
    clear() {
      const el = this._el;
      if (el) {
        el.classList.remove('lr-single-focus');
        try { if (el.blur) el.blur(); } catch (e) {}
      }
      this._el = null;
    },
    focus(w) {
      if (!w || !w.el || this._el === w.el) return;
      this.clear();
      this._el = w.el;
      w.el.classList.add('lr-single-focus');
      try { if (w.el.focus) w.el.focus({ preventScroll: true }); }
      catch (e) { try { w.el.focus(); } catch (e2) {} }
      // 复用整篇朗读的受控滚动：只在焦点词离开舒适区时滚动
      try { LessonReader.followWord.call(this, w.el); } catch (e) {}
    },
    tick() {
      const line = this.line;
      if (!line || !line.total) return;
      let p;
      const el = this.el;
      if (el && isFinite(el.duration) && el.duration > 0) p = el.currentTime / el.duration;
      else p = (Date.now() - this.startAt) / this.estMs;
      p = Math.max(0, Math.min(1, p));
      const target = Math.floor(p * line.total);
      for (let i = 0; i < line.words.length; i++) {
        const w = line.words[i];
        if (w && target >= w.start && target < w.end) { this.focus(w); return; }
      }
      // 进度已过最后一个词：保持在末词，等 onEnd 再清理
      const last = line.words[line.words.length - 1];
      if (last) this.focus(last);
    }
  };

  function speakLine(text, role, line) {
    // 单句朗读同样按角色发声（女生女声、男生男声）；优先用预生成音频，缺失再走网络 TTS
    SingleFocus.stop();
    const voiceId = roleVoiceId(role);
    const spoken = expandAbbrev(text, 'en-US');
    const preUrl = preAudioUrl(spoken, 'en-US', voiceId, true);
    const onDone = function () { SingleFocus.stop(); };
    // 真人音兜底：首次播放失败多为设备缓存了旧/坏音频。human 参数只影响 key、不影响音频内容，
    // 且课文 human=true 音频已全覆盖，故用破缓存参数重试同一真人音文件，绕过
    // SW(缓存优先)/HTTP/Blob 三级缓存重新拉取；仍失败才降级到网络 TTS。
    // 这样无需生成一批内容完全相同、仅 key 不同的 human=false 副本，避免站点体积暴涨。
    const goNetwork = function () {
      SingleFocus.start(line, null);
      TTS.speak(text, 'en-US', onDone, voiceId);
    };
    const retryRealAudio = function () {
      SingleFocus.stop();
      const bust = preUrl ? preUrl + (preUrl.indexOf('?') >= 0 ? '&' : '?') + '_retry=1' : null;
      if (bust) {
        const el = playPreAudio(bust, onDone, goNetwork);
        if (el) { SingleFocus.start(line, el); return; }
      }
      goNetwork();
    };
    if (preUrl) {
      const el = playPreAudio(preUrl, onDone, retryRealAudio);
      if (el) { SingleFocus.start(line, el); return; }
    }
    goNetwork();
  }

// ========== 跟读功能（麦克风录音）==========
  var _ra = null; // MediaRecorder instance
  var _raChunks = [];
  var _raState = 'idle'; // idle | playing | recording
  var _raTimeout = null;
  // 讯飞语音听写(ASR)：录音转文字，用于跟读逐词评分
  var _raXfPending = false;
  const XFYunASR = {
    APP_ID: 'b6392404',
    API_KEY: 'c757277ed0729711d3b7887a9450b416',
    API_SECRET: 'ZjA3M2ZkZTBmNTVjOTk5Njk3OThkZTRk',
    HOST: 'iat-api.xfyun.cn',
    PATH: '/v2/iat',
    _b64(buf) {
      const arr = new Uint8Array(buf); let bin = '';
      for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
      return btoa(bin);
    },
    async _signature() {
      const date = new Date().toUTCString();
      const origin = 'host: ' + this.HOST + '\ndate: ' + date + '\nGET ' + this.PATH + ' HTTP/1.1';
      const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(this.API_SECRET),
        { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
      const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(origin));
      const sigB64 = this._b64(sig);
      const authOrigin = 'api_key="' + this.API_KEY + '", algorithm="hmac-sha256", headers="host date request-line", signature="' + sigB64 + '"';
      return { date: date, auth: btoa(authOrigin) };
    },
    _resample(audioBuf) {
      const srcRate = audioBuf.sampleRate, targetRate = 16000;
      const ch0 = audioBuf.getChannelData(0);
      const ratio = srcRate / targetRate;
      const outLen = Math.floor(ch0.length / ratio);
      const out = new Int16Array(outLen);
      for (let i = 0; i < outLen; i++) {
        const s = ch0[Math.floor(i * ratio)];
        out[i] = Math.max(-1, Math.min(1, s)) * 32767;
      }
      return out;
    },
    recognize(blob, cb) {
      if (typeof WebSocket === 'undefined' || !window.crypto || !crypto.subtle) { cb && cb(''); return; }
      _raXfPending = true;
      let _done = false;
      const finish = function (t) {
        if (_done) return; _done = true; _raXfPending = false;
        cb && cb(t);
      };
      (async () => {
        try {
          const arrayBuf = await blob.arrayBuffer();
          const actx = new (window.AudioContext || window.webkitAudioContext)();
          const audioBuf = await actx.decodeAudioData(arrayBuf);
          actx.close();
          const pcm = this._resample(audioBuf);
          if (!pcm.length) { finish(''); return; }
          const { date, auth } = await this._signature();
          const url = 'wss://' + this.HOST + this.PATH + '?authorization=' + encodeURIComponent(auth) +
            '&date=' + encodeURIComponent(date) + '&host=' + this.HOST;
          const ws = new WebSocket(url);
          let result = '';
          ws.onopen = () => {
            ws.send(JSON.stringify({
              common: { app_id: this.APP_ID },
              business: { language: 'en_us', domain: 'iat', accent: 'mandarin' },
              data: { status: 0, format: 'audio/L16;rate=16000', encoding: 'raw', audio: '' }
            }));
            const bytes = new Uint8Array(pcm.buffer);
            const CHUNK = 2560; // 1280 个 Int16 = 2560 字节
            for (let off = 0; off < bytes.length; off += CHUNK) {
              const slice = bytes.subarray(off, off + CHUNK);
              let bin = '';
              for (let i = 0; i < slice.length; i++) bin += String.fromCharCode(slice[i]);
              ws.send(JSON.stringify({ data: { status: 1, format: 'audio/L16;rate=16000', encoding: 'raw', audio: btoa(bin) } }));
            }
            ws.send(JSON.stringify({ data: { status: 2, format: 'audio/L16;rate=16000', encoding: 'raw', audio: '' } }));
          };
          ws.onmessage = (ev) => {
            try {
              const msg = JSON.parse(ev.data);
              if (msg.code !== 0) return;
              const d = msg.data && msg.data.result;
              if (d && d.ws) {
                let t = '';
                d.ws.forEach(seg => { seg.cw && seg.cw.forEach(c => { t += c.w; }); });
                result = t;
              }
              if (msg.data && msg.data.status === 2) {
                try { ws.close(); } catch (e) {}
                finish(result);
              }
            } catch (e) {}
          };
          ws.onerror = () => { try { ws.close(); } catch (e) {} finish(result); };
          ws.onclose = () => { finish(result); };
        } catch (e) { finish(''); }
      })();
    }
  };

  // ========== 讯飞在线语音合成（TTS，国内直连）==========
  const XFYunTTS = {
    APP_ID: 'b6392404',
    API_KEY: 'c757277ed0729711d3b7887a9450b416',
    API_SECRET: 'ZjA3M2ZkZTBmNTVjOTk5Njk3OThkZTRk',
    HOST: 'tts-api.xfyun.cn',
    PATH: '/v2/tts',
    _b64(buf) {
      const arr = new Uint8Array(buf); let bin = '';
      for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
      return btoa(bin);
    },
    async _signature() {
      const date = new Date().toUTCString();
      const origin = 'host: ' + this.HOST + '\ndate: ' + date + '\nGET ' + this.PATH + ' HTTP/1.1';
      const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(this.API_SECRET),
        { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
      const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(origin));
      const sigB64 = this._b64(sig);
      const authOrigin = 'api_key="' + this.API_KEY + '", algorithm="hmac-sha256", headers="host date request-line", signature="' + sigB64 + '"';
      return { date: date, auth: btoa(authOrigin) };
    },
    synth(text, lang, onAudio, onError, voiceOverride, pitchAdj, speedAdj) {
      if (typeof WebSocket === 'undefined' || !window.crypto || !crypto.subtle) { onError && onError(new Error('no websocket')); return; }
      const voice = voiceOverride || (lang === 'zh-CN' ? zhVoice : enVoice);
      const vp = VOICE_PROFILES[voice] || { vcn: voice, pitch: 50, speed: 50 };
      // 真人节奏：按句型微调音调/语速，制造可感知的语调起伏（疑问升调、感叹加重、陈述平稳）
      // pitch 收敛到 40~60：远离 50 越多讯飞合成越容易带金属电音，角色区分主要靠 vcn 与 Edge 音色
      const pitch = Math.max(40, Math.min(60, Math.round(vp.pitch + (pitchAdj || 0))));
      // 语速在合成端按用户设定生成（音质无损），只叠加极小的句型节奏微调；播放端残余接近 1
      const speed = Math.max(0, Math.min(100, Math.round(xfSynthSpeed() + (speedAdj || 0))));
      (async () => {
      try {
      const { date, auth } = await this._signature();
      const url = 'wss://' + this.HOST + this.PATH + '?authorization=' + encodeURIComponent(auth) +
        '&date=' + encodeURIComponent(date) + '&host=' + this.HOST;
      const ws = new WebSocket(url);
      ws.binaryType = 'arraybuffer';
      const audioParts = [];
      let settled = false;
      // 弱网保护：连上但迟迟没有音频数据时，不要让用户一直等
      const timer = setTimeout(() => { fail(new Error('讯飞发音超时')); }, TTS_NET.timeoutMs);
      const done = () => { clearTimeout(timer); settled = true; };
      const fail = (e) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        try { ws.close(); } catch (x) {}
        onError && onError(e);
      };
      ws.onopen = () => {
        try {
          ws.send(JSON.stringify({
            common: { app_id: this.APP_ID },
            business: { aue: 'lame', sfl: 1, auf: 'audio/L16;rate=16000', vcn: vp.vcn, tte: 'UTF8', speed: speed, volume: 50, pitch: pitch },
            data: { status: 2, text: this._b64(new TextEncoder().encode(text)) }
          }));
        } catch (e) { onError && onError(e); }
      };
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.code !== 0) { fail(new Error('code=' + msg.code + ' ' + (msg.message || ''))); return; }
          if (msg.data && msg.data.audio) {
            const bin = atob(msg.data.audio);
            const bytes = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
            audioParts.push(bytes);
          }
          if (msg.data && msg.data.status === 2) {
            if (audioParts.length > 0) {
              done();
              const blob = new Blob(audioParts, { type: 'audio/mpeg' });
              try { ws.close(); } catch (x) {}
              onAudio && onAudio(blob);
            } else {
              fail(new Error('无音频数据'));
            }
          }
        } catch (e) { fail(e); }
      };
      ws.onerror = () => { fail(new Error('讯飞连接失败')); };
      ws.onclose = (e) => { fail(new Error('连接关闭 code=' + e.code)); };
      } catch (e) { onError && onError(e); }
      })();
    }
  };

  // ---- 跟读评分 + 静音检测辅助 ----
  let _raTargetText = '';
  let _raRecognizedText = '';
  let _raSilenceStart = null;
  let _raSilenceTimer = null;
  let _raAudioCtx = null;
  let _raAnalyser = null;
  let _raRecognition = null;
  let _raSilenceStop = null;
  // 声学兜底评分跟踪
  let _raStartMs = 0;
  let _raTotalMs = 0;
  let _raVoiceMs = 0;
  let _raRmsPeak = 0;
  let _raRmsSum = 0;
  let _raRmsSqSum = 0;
  let _raRmsCount = 0;
  let _raPauses = { short: 0, mid: 0, long: 0 };
  let _raScoreDetail = null;
  let _raMatchInfo = null;        // { matched, total, wrong:[] } —— 用于结果页展示比对明细
  let _raRecognizedSource = '';   // 'asr' | 'browser' —— 识别文本来源
  let _raScoreWaitStart = 0;      // 等待听写结果的起始时间（防长时间卡住）
  let _raCtx = null;              // 拼读跟读上下文 { scope, key }，仅带 data-scope/data-key 的按钮设置，用于分数落库

  // 写入识别文本：空结果不覆盖已有内容（讯飞失败时保留浏览器识别结果）
  function raSetRecognized(text) {
    const txt = String(text || '').trim();
    if (txt) {
      _raRecognizedText = txt;
      _raRecognizedSource = 'asr';
    }
  }

  function raBeginAnalysis(stream, targetText, onSilence) {
    _raTargetText = targetText || '';
    _raRecognizedText = '';
    _raRecognizedSource = '';
    _raMatchInfo = null;
    _raScoreDetail = null;
    _raScoreWaitStart = 0;
    _raSilenceStop = onSilence || null;
    _raStartMs = Date.now();
    _raVoiceMs = 0;
    _raRmsPeak = 0;
    _raRmsSum = 0;
    _raRmsSqSum = 0;
    _raRmsCount = 0;
    _raPauses = { short: 0, mid: 0, long: 0 };
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx && stream) {
      try {
        _raAudioCtx = new AudioCtx();
        _raAnalyser = _raAudioCtx.createAnalyser();
        _raAnalyser.fftSize = 512;
        const source = _raAudioCtx.createMediaStreamSource(stream);
        source.connect(_raAnalyser);
        const data = new Uint8Array(_raAnalyser.fftSize);
        const _startAt = Date.now();
        _raSilenceStart = null;
        function checkSilence() {
          if (_raState !== 'recording') return;
          _raAnalyser.getByteTimeDomainData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) {
            const v = (data[i] - 128) / 128;
            sum += v * v;
          }
          const rms = Math.sqrt(sum / data.length);
          _raRmsSum += rms; _raRmsSqSum += rms * rms; _raRmsCount++;
          if (rms > _raRmsPeak) _raRmsPeak = rms;
          if (rms >= 0.012) _raVoiceMs += 120;
          if (Date.now() - _startAt < 2500) {
            _raSilenceTimer = setTimeout(checkSilence, 120);
            return;
          }
          if (rms < 0.012) {
            if (!_raSilenceStart) _raSilenceStart = Date.now();
            if (Date.now() - _raSilenceStart > 1500) {
              if (_raSilenceStop) _raSilenceStop();
              return;
            }
          } else {
            // 静音→有声 转换：统计这次停顿的时长并分级
            if (_raSilenceStart !== null) {
              const gap = Date.now() - _raSilenceStart;
              if (gap >= 800) _raPauses.long++;
              else if (gap >= 300) _raPauses.mid++;
              else if (gap >= 150) _raPauses.short++;
            }
            _raSilenceStart = null;
          }
          _raSilenceTimer = setTimeout(checkSilence, 120);
        }
        _raSilenceTimer = setTimeout(checkSilence, 200);
      } catch (e) { /* 静音检测不可用 */ }
    }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SR) {
      try {
        _raRecognition = new SR();
        _raRecognition.lang = 'en-US';
        _raRecognition.continuous = true;
        _raRecognition.interimResults = true;
        _raRecognition.maxAlternatives = 1;
        _raRecognition.onresult = function (e) {
          let final = '', interim = '';
          for (let i = 0; i < e.results.length; i++) {
            const r = e.results[i];
            if (r.isFinal) final += r[0].transcript;
            else interim += r[0].transcript;
          }
          _raRecognizedText = final || interim;
        };
        _raRecognition.onerror = function () {};
        _raRecognition.onend = function () {};
        _raRecognition.start();
      } catch (e) { _raRecognition = null; }
    }
  }

  function raEndAnalysis() {
    _raTotalMs = Date.now() - _raStartMs;
    if (_raSilenceTimer) { clearTimeout(_raSilenceTimer); _raSilenceTimer = null; }
    _raSilenceStart = null;
    _raSilenceStop = null;
    if (_raAudioCtx) { try { _raAudioCtx.close(); } catch (e) {} _raAudioCtx = null; _raAnalyser = null; }
    if (_raRecognition) { try { _raRecognition.stop(); } catch (e) {} _raRecognition = null; }
  }

  function raComputeScore() {
    // 数字词归一：听写常把 ten 识别成 10（或反之），统一成阿拉伯数字再比对
    const NUM_WORDS = {
      zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
      ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
      seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50,
      sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100
    };
    // 归一化：小写、去标点、展开缩写
    const norm = s => String(s || '').toLowerCase()
      .replace(/[^a-z0-9'\s]/g, ' ')
      .replace(/\b(i'm|im)\b/g, 'i am')
      .replace(/\b(don't|dont)\b/g, 'do not')
      .replace(/\b(can't|cant)\b/g, 'can not')
      .replace(/\b(won't|wont)\b/g, 'will not')
      .replace(/\b(isn't|isnt)\b/g, 'is not')
      .replace(/\b(aren't|arent)\b/g, 'are not')
      .replace(/\b(doesn't|doesnt)\b/g, 'does not')
      .replace(/\b(didn't|didnt)\b/g, 'did not')
      .replace(/\b(it's)\b/g, 'it is')
      .replace(/\b(that's|thats)\b/g, 'that is')
      .replace(/\b(what's|whats)\b/g, 'what is')
      .replace(/\b(who's|whos)\b/g, 'who is')
      .replace(/\b(he's|hes)\b/g, 'he is')
      .replace(/\b(she's|shes)\b/g, 'she is')
      .replace(/\b(we're)\b/g, 'we are')
      .replace(/\b(they're|theyre)\b/g, 'they are')
      .replace(/\b(you're|youre)\b/g, 'you are')
      .replace(/\b(let's|lets)\b/g, 'let us')
      .replace(/\bits\b/g, 'it is')
      .replace(/\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred)\b/g,
        m => String(NUM_WORDS[m]))
      .replace(/\s+/g, ' ')
      .trim();
    // 词形还原：去复数/第三人称/时态后缀，让词形差异不扣分
    const stem = w => {
      const SPELL = { colour: 'color', favourite: 'favorite', mum: 'mom', centre: 'center' };
      if (SPELL[w]) return SPELL[w];
      if (w.length <= 3) return w;
      if (w.endsWith('ies') && w.length > 4) return w.slice(0, -3) + 'y';
      if (w.endsWith('es') && w.length > 3 && /(ss|sh|ch|x|z|o)es$/.test(w)) return w.slice(0, -2);
      if (w.endsWith('s') && w.length > 3 && !w.endsWith('ss') && !w.endsWith('us') && !w.endsWith('is')) return w.slice(0, -1);
      if (w.endsWith('ing') && w.length > 5) return w.slice(0, -3);
      if (w.endsWith('ed') && w.length > 5 && !w.endsWith('eed')) return w.slice(0, -2);
      return w;
    };
    // 词级编辑距离
    const lev = (a, b) => {
      const m = a.length, n = b.length;
      if (!m) return n; if (!n) return m;
      const dp = new Array(m + 1);
      for (let i = 0; i <= m; i++) { dp[i] = new Array(n + 1); dp[i][0] = i; }
      for (let j = 0; j <= n; j++) dp[0][j] = j;
      for (let i = 1; i <= m; i++) {
        for (let j = 1; j <= n; j++) {
          dp[i][j] = Math.min(dp[i-1][j] + 1, dp[i][j-1] + 1, dp[i-1][j-1] + (a[i-1] === b[j-1] ? 0 : 1));
        }
      }
      return dp[m][n];
    };
    const charSim = (a, b) => {
      if (!a.length || !b.length) return 0;
      return 1 - lev(a.split(''), b.split('')) / Math.max(a.length, b.length);
    };

    const t = norm(_raTargetText);
    const s = norm(_raRecognizedText);
    const tw = t.split(/\s+/).filter(Boolean).map(stem);
    const sw = s.split(/\s+/).filter(Boolean).map(stem);
    const wordCount = tw.length || 1;
    const hasText = !!(t && s && tw.length && sw.length);

    // ============ 完全无声拦截 ============
    // 峰值音量从未达到发声阈值(0.012)且发声时长极短 → 说明根本没读，直接 0 分
    // （区别于"有说话但 ASR 识别失败/断网"：后者 rmsPeak 会远超 0.012）
    if (!hasText) {
      const rmsPeak = _raRmsPeak || 0;
      const voiceMs = _raVoiceMs || 0;
      if (rmsPeak < 0.012 && voiceMs < 120) {
        _raScoreDetail = { accuracy: 0, completeness: 0, fluency: 0, prosody: 0, fallback: false };
        _raMatchInfo = { matched: 0, total: tw.length, wrong: tw.slice(0, 4) };
        return 0;
      }
    }

    // ============ 维度一：准确度（覆盖感知）============
    // 准确度 = 读对的词的平均相似度 × 覆盖率（读对的比例）
    // 这样"只读了一半"或"读成别的词"不会因为音色好而拿到高分
    const fallback = !hasText;         // 没有识别文本 = 只能声学参考，不能判断对错
    let accuracy = 0, completeness = 0;
    let matched = 0, matchSum = 0, severeCount = 0;
    const wrongWords = [];

    if (hasText) {
      let sw2 = sw;
      if (sw.length > 1 && sw.every(w => w.length === 1)) sw2 = [sw.join('')];
      const used = new Array(sw2.length).fill(false);
      for (const ti of tw) {
        let bestIdx = -1, bestSim = 0;
        for (let j = 0; j < sw2.length; j++) {
          if (used[j]) continue;
          const sim = charSim(ti, sw2[j]);
          if (sim > bestSim) { bestSim = sim; bestIdx = j; }
        }
        // 判定阈值：短词(≤5字母)必须完全一致才算读对（name≠game）；
        // 长词允许少量听写偏差（address/adress、banana/bananna）
        const need = ti.length <= 5 ? 0.999 : 0.8;
        if (bestIdx >= 0 && bestSim >= need) {
          used[bestIdx] = true; matched++; matchSum += bestSim;
          if (bestSim < 0.9) severeCount++;      // 长词有偏差 → 轻微扣分
        } else {
          wrongWords.push(ti);                    // 没读对 / 漏读
        }
      }
      const quality = matched > 0 ? matchSum / matched : 0;   // 读对的词有多准
      const coverage = matched / wordCount;                    // 读对了多少比例
      accuracy = Math.round(quality * coverage * 100 - severeCount * 5);
      accuracy = Math.max(0, Math.min(100, accuracy));
      completeness = Math.round(coverage * 100);
    } else {
      // 无识别文本：只用声学特征（时长/音量/节奏）做参考，封顶 72 分
      // 拿不到内容就无法判断对错，所以不能给高分
      const ac = raAcousticScore();
      accuracy = ac === null ? 0 : Math.min(72, Math.round(ac));
      completeness = accuracy;
    }

    // ============ 维度二：完整度 ============
    // 与覆盖率一致：读对 3/5 词 → 60 分
    if (hasText) completeness = Math.round((matched / wordCount) * 100);
    else completeness = accuracy;

    // ============ 维度三：流利度 (Fluency) ============
    // 停顿分级扣分 + 语速
    let fluency = 100;
    const p = _raPauses || { short: 0, mid: 0, long: 0 };
    fluency -= p.short * 5;   // 词内卡顿（短停顿）
    fluency -= p.mid * 10;    // 词间长停顿
    fluency -= p.long * 20;   // 超长停顿
    const totalMs = _raTotalMs || (Date.now() - _raStartMs);
    const expectMs = Math.max(1200, wordCount * 380);
    const voiceMs = _raVoiceMs || (totalMs * 0.7);
    const speedRatio = voiceMs / expectMs;
    if (speedRatio < 0.5) fluency -= 15;       // 读太快
    else if (speedRatio > 2.0) fluency -= 10;  // 读太慢
    fluency = Math.max(0, Math.min(100, fluency));

    // ============ 维度四：韵律 (Prosody) ============
    // 近似：音量(50%) + 能量起伏/重音节奏(50%)
    let prosody = 70;
    const volScore = Math.min(1, (_raRmsPeak || 0) / 0.025) * 100;
    let energyVar = 0;
    if (_raRmsCount > 0) {
      const mean = _raRmsSum / _raRmsCount;
      energyVar = Math.max(0, (_raRmsSqSum / _raRmsCount) - mean * mean);
    }
    let varScore = 100;
    if (energyVar < 0.003) varScore = 50;      // 平铺直叙无起伏
    else if (energyVar > 0.05) varScore = 60;  // 起伏过大会刺耳
    else varScore = 100;                        // 适中起伏 = 自然重音
    prosody = Math.round(volScore * 0.5 + varScore * 0.5);
    prosody = Math.max(0, Math.min(100, prosody));

    // ============ 加权总分 ============
    let total = accuracy * 0.50 + completeness * 0.25 + fluency * 0.15 + prosody * 0.10;
    // 内容对不上时，流利/韵律再好也不能刷高分
    if (hasText && matched === 0) total = Math.min(total, 28);          // 基本读错
    else if (hasText && completeness < 60) total = Math.min(total, 62); // 漏读较多
    if (fallback) total = Math.min(total, 72);                          // 仅声学参考封顶

    _raScoreDetail = {
      accuracy: Math.round(accuracy), completeness: Math.round(completeness),
      fluency: Math.round(fluency), prosody: Math.round(prosody), fallback: fallback
    };
    _raMatchInfo = { matched: matched, total: wordCount, wrong: wrongWords.slice(0, 4) };
    return Math.max(0, Math.min(100, Math.round(total)));
  }


  // 声学兜底评分：语音时长占比 + 时长匹配 + 音量
  function raAcousticScore() {
    const totalMs = _raTotalMs || (Date.now() - _raStartMs);
    if (totalMs <= 500) return null;
    const wordCount = String(_raTargetText || '').trim().split(/\s+/).filter(Boolean).length || 1;
    const expectMs = Math.max(1200, wordCount * 380);
    // 用实际发声时长(而非含静音的总时长)匹配期望时长，前后犹豫不扣分
    const voiceMs = _raVoiceMs || (totalMs * 0.7);
    const durRatio = Math.min(voiceMs, expectMs) / Math.max(voiceMs, expectMs);
    const durScore = 75 + durRatio * 25;
    const volScore = Math.min(1, _raRmsPeak / 0.025) * 100;
    const avg = durScore * 0.6 + volScore * 0.4;
    return Math.max(0, Math.min(100, Math.round(avg)));
  }

  function raShowScore() {
    // 等听写结果返回（最多 8 秒，避免网络异常时一直不弹分）
    if (_raXfPending) {
      if (!_raScoreWaitStart) _raScoreWaitStart = Date.now();
      if (Date.now() - _raScoreWaitStart < 8000) { setTimeout(raShowScore, 400); return; }
    }
    _raScoreWaitStart = 0;
    const score = raComputeScore();
    if (score === null) return;
    // 评分落库：仅拼读跟读（_raCtx 有值）记录，供下一轮错词回流
    if (_raCtx) {
      raSaveRecord(_raCtx.scope, _raCtx.key, score, (_raMatchInfo && _raMatchInfo.wrong) || []);
    }
    const isFallback = !!(_raScoreDetail && _raScoreDetail.fallback);
    let stars, msg, emoji;
    if (isFallback) {
      stars = score >= 60 ? '⭐⭐' : '⭐';
      msg = '声音收到了，但没识别出内容，再读一遍试试';
      emoji = '🎧';
    } else if (score >= 90) { stars = '⭐⭐⭐'; msg = '太棒了！发音真标准！'; emoji = '🎉'; }
    else if (score >= 70) { stars = '⭐⭐'; msg = '很不错！继续加油！'; emoji = '😊'; }
    else if (score >= 50) { stars = '⭐'; msg = '有进步，再读一遍试试！'; emoji = '💪'; }
    else { stars = ''; msg = '别灰心，跟着再读一次吧～'; emoji = '🌱'; }

    let overlay = document.getElementById('ra-score-overlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'ra-score-overlay';
      overlay.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.5);display:flex;align-items:center;justify-content:center;z-index:9999';
      document.body.appendChild(overlay);
    }
    overlay.innerHTML = `
      <div style="background:white;border-radius:24px;padding:32px 28px;text-align:center;min-width:240px;box-shadow:0 8px 30px rgba(0,0,0,0.2)">
        <div style="font-size:56px;margin-bottom:8px">${emoji}</div>
        <div style="font-size:20px;margin-bottom:4px">${stars}</div>
        <div style="font-size:48px;font-weight:800;color:#6c63ff;margin-bottom:8px">${score}<span style="font-size:20px;color:#999"> 分</span></div>
        <div style="font-size:15px;color:#666;margin-bottom:8px">${msg}</div>
        <div style="font-size:12px;color:#bbb;margin-bottom:6px">${isFallback ? '未能识别语音内容，以下为声学参考分' : '已与原句逐词比对'}</div>
        ${!_raScoreDetail || !_raScoreDetail.fallback ? `
        <div style="font-size:12px;color:#999;margin-bottom:4px;max-width:280px;word-break:break-word">原句：${esc(_raTargetText)}</div>
        <div style="font-size:12px;color:#666;margin-bottom:8px;max-width:280px;word-break:break-word">识别：${_raRecognizedText ? esc(_raRecognizedText) : '—'}</div>` : ''}
        ${_raMatchInfo && _raMatchInfo.wrong && _raMatchInfo.wrong.length ? `
        <div style="font-size:12px;color:#cf1322;margin-bottom:10px;max-width:280px;word-break:break-word">未读对：${_raMatchInfo.wrong.map(w => esc(w)).join(' / ')}</div>` : `
        ${(!isFallback && _raMatchInfo && _raMatchInfo.total > 0 && _raMatchInfo.matched >= _raMatchInfo.total) ? `<div style="font-size:12px;color:#52c41a;margin-bottom:10px">全部读对啦</div>` : ''}`}
        ${_raScoreDetail ? `
        <div style="display:flex;gap:10px;justify-content:center;margin-bottom:16px">
          <div style="flex:1;background:#f6f8ff;border-radius:12px;padding:8px 4px">
            <div style="font-size:11px;color:#999">准确度</div>
            <div style="font-size:16px;font-weight:700;color:#6c63ff">${_raScoreDetail.accuracy}</div>
          </div>
          <div style="flex:1;background:#f6f8ff;border-radius:12px;padding:8px 4px">
            <div style="font-size:11px;color:#999">完整度</div>
            <div style="font-size:16px;font-weight:700;color:#6c63ff">${_raScoreDetail.completeness}</div>
          </div>
          <div style="flex:1;background:#f6f8ff;border-radius:12px;padding:8px 4px">
            <div style="font-size:11px;color:#999">流利度</div>
            <div style="font-size:16px;font-weight:700;color:#6c63ff">${_raScoreDetail.fluency}</div>
          </div>
          <div style="flex:1;background:#f6f8ff;border-radius:12px;padding:8px 4px">
            <div style="font-size:11px;color:#999">韵律</div>
            <div style="font-size:16px;font-weight:700;color:#6c63ff">${_raScoreDetail.prosody}</div>
          </div>
        </div>` : ''}
        <button onclick="document.getElementById('ra-score-overlay').remove()" style="padding:10px 28px;font-size:15px;background:#6c63ff;color:white;border:none;border-radius:24px;cursor:pointer">继续</button>
      </div>
    `;
    overlay.onclick = function (e) { if (e.target === overlay) overlay.remove(); };
  }

  function raToggle(lineEl, text, idx) {
    // 如果正在录音，点击则停止
    if (_raState === 'recording' && _ra && _ra.state === 'recording') { 
      raStopRecording(lineEl); 
      return; 
    }
    // 如果正在播放，点击则重置
    if (_raState === 'playing') { 
      raReset(); 
      return; 
    }

    // 开始录音流程
    raStartRecordingFlow(lineEl, text);
  }

  // 开始录音流程（课文跟读）
  function raStartRecordingFlow(lineEl, text) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      toast('您的浏览器不支持麦克风录音');
      return;
    }
    
    _raState = 'recording';
    _raChunks = [];
    raClearHighlight();
    lineEl.closest('.ra-line-item').classList.add('ra-active');
    
    var btn = lineEl.closest('.ra-line-item').querySelector('.ra-btn');
    btn.textContent = '🔴 点击结束录音';
    btn.className = 'ra-btn ra-recording';

    navigator.mediaDevices.getUserMedia({ audio: true, video: false })
      .then(function(stream) {
        _ra = new MediaRecorder(stream, { mimeType: 'audio/webm' });
        _ra.ondataavailable = function(e) { if (e.data.size > 0) _raChunks.push(e.data); };
        _ra.onstop = function() {
          stream.getTracks().forEach(function(t) { t.stop(); });
          raEndAnalysis();
          XFYunASR.recognize(new Blob(_raChunks, { type: 'audio/webm' }), raSetRecognized);
          raPlayBack(lineEl);
        };
        _ra.start();
        raBeginAnalysis(stream, text, function() { raStopRecording(lineEl); });
      })
      .catch(function(err) {
        toast('麦克风权限被拒绝，请允许使用麦克风');
        raReset();
      });
  }

  // 停止录音（手动点击）
  function raStopRecording(lineEl) {
    if (_ra && _ra.state === 'recording') {
      _ra.stop();
    }
  }

  // 播放录音
  function raPlayBack(lineEl) {
    if (_raChunks.length === 0) { 
      toast('未检测到录音'); 
      raReset(); 
      return; 
    }
    
    _raState = 'playing';
    var blob = new Blob(_raChunks, { type: 'audio/webm' });
    var url = URL.createObjectURL(blob);
    stopAllAudio();
    var audio = new Audio();
    window._activeAudio = audio;
    audio.src = url;
    
    var btn = lineEl.closest('.ra-line-item').querySelector('.ra-btn');
    btn.textContent = '▶ 回放中...';
    btn.className = 'ra-btn ra-playing';
    
    audio.onended = function() {
      if (window._activeAudio === audio) window._activeAudio = null;
      URL.revokeObjectURL(url);

      // 获得积分：课文跟读
      const result = Points.earn('lesson_record');
      if (result.success) {
        showPointsToast(result.points, Points.getMessage('lesson_record'));
        updatePointsDisplay();
      }

      raShowScore();
      toast('跟读完成！再试一次或切换其他句子');
      raReset();
    };
    audio.play().catch(function() { 
      toast('回放失败'); 
      raReset(); 
    });
  }

  function raStop() {
    if (_ra && _ra.state === 'recording') _ra.stop();
    clearTimeout(_raTimeout);
    raReset();
  }

  function raReset() {
    clearTimeout(_raTimeout);
    _raState = 'idle';
    _raChunks = [];
    raEndAnalysis();
    raClearHighlight();
  }

  function raClearHighlight() {
    document.querySelectorAll('.ra-line-item').forEach(function(el) {
      el.classList.remove('ra-active');
    });
    document.querySelectorAll('.ra-btn').forEach(function(b) {
      b.textContent = '🎤 跟读';
      b.className = 'ra-btn';
    });
  }

  // ========== 单词跟读（简化版，复用全局 _ra 状态）==========
  function raToggleWord(textEl, text, clickedBtn) {
    // 如果正在录音，点击则停止
    if (_raState === 'recording' && _ra && _ra.state === 'recording') { 
      raStopRecordingWord(); 
      return; 
    }
    // 如果正在播放，点击则重置
    if (_raState === 'playing') { 
      raReset(); 
      return; 
    }

    // 开始录音
    raStartRecordingWordFlow(textEl, text, clickedBtn);
  }

  function raStartRecordingWordFlow(textEl, text, clickedBtn) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      toast('您的浏览器不支持麦克风录音');
      return;
    }
    
    _raState = 'recording';
    _raChunks = [];
    const card = textEl && textEl.closest ? textEl.closest('.word-detail-card') : null;
    const btn = clickedBtn || (typeof event !== 'undefined' && event && event.target && event.target.closest ? event.target.closest('.ra-btn') : null);
    
    if (btn) {
      btn.textContent = '🔴 点击结束录音';
      btn.className = 'ra-btn ra-recording';
    }
    if (card) {
      card.style.boxShadow = '0 0 0 3px #d32f2f';
    }

    navigator.mediaDevices.getUserMedia({ audio: true, video: false })
      .then(function(stream) {
        _ra = new MediaRecorder(stream, { mimeType: 'audio/webm' });
        _ra.ondataavailable = function(e) { if (e.data.size > 0) _raChunks.push(e.data); };
        _ra.onstop = function() {
          stream.getTracks().forEach(function(t) { t.stop(); });
          raEndAnalysis();
          XFYunASR.recognize(new Blob(_raChunks, { type: 'audio/webm' }), raSetRecognized);
          raPlayBackWord(textEl, btn, card);
        };
        _ra.start();
        raBeginAnalysis(stream, text, function() { raStopRecordingWord(); });
      })
      .catch(function(err) {
        toast('麦克风权限被拒绝');
        raReset();
      });
  }

  function raStopRecordingWord() {
    if (_ra && _ra.state === 'recording') {
      _ra.stop();
    }
  }

  function raPlayBackWord(textEl, btn, card) {
    if (_raChunks.length === 0) { 
      toast('未检测到录音'); 
      raReset(); 
      if (card) card.style.boxShadow = '';
      return; 
    }
    
    _raState = 'playing';
    var blob = new Blob(_raChunks, { type: 'audio/webm' });
    var url = URL.createObjectURL(blob);
    stopAllAudio();
    var audio = new Audio();
    window._activeAudio = audio;
    audio.src = url;
    
    if (btn) {
      btn.textContent = '▶ 回放中...';
      btn.className = 'ra-btn ra-playing';
    }
    
    audio.onended = function() {
      if (window._activeAudio === audio) window._activeAudio = null;
      URL.revokeObjectURL(url);

      // 获得积分：单词跟读
      const result = Points.earn('word_record');
      if (result.success) {
        showPointsToast(result.points, Points.getMessage('word_record'));
        updatePointsDisplay();
      }

      raShowScore();
      toast('跟读完成！');
      raReset();
      if (card) card.style.boxShadow = '';
    };
    audio.play().catch(function() { 
      toast('回放失败'); 
      raReset();
      if (card) card.style.boxShadow = '';
    });
  }

  // 兼容旧调用（朗读状态现在由 LessonReader.updateUI 统一处理）
  let _lessonReadSeq = 0;
  function setLessonReadingState(on) {
    const b = document.getElementById('lesson-full-speak-btn');
    if (!b) return;
    b.dataset.reading = on ? '1' : '0';
  }

  function stopLessonReading() {
    LessonReader.stop();
  }

  // ========== 课文 / KET 短文 整篇朗读：进度同步播放器 ==========
  // 功能：句倒计时高亮（已读淡出 / 当前句紫色 / 未读原样），词级跟随（按播放进度推算），
  //      播放 · 暂停 · 继续 · 重播 · 点句跳转，读完给积分
  // 公共：把一句英文拆成 <span class="lr-w"> 供词级高亮
  function escapeHtml(s) { return String(s).replace(/[&<>]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;'}[c])); }
  // 公共词干提取：ies 还原为 y，保证 hobby / hobbies 等 y-i 变化互配
  function categoryStem(part) {
    var w = String(part);
    if (/ies$/.test(w)) {
      var yForm = w.replace(/ies$/, 'y');
      return yForm.length >= 3 ? yForm : w;
    }
    var s = w.replace(/(ing|ed|es|s)$/, '');
    return s.length >= 3 ? s : w;
  }
  // 公共：从词表提取词干（长词优先、过滤虚词），用于短文里的本章节/本类词高亮
  function buildCategoryStems(words) {
    var stems = [];
    (words || []).forEach(function (w) {
      String(w.word || '').toLowerCase().split(/\s+/).forEach(function (part) {
        part = part.replace(/[^a-z-]/g, '');
        if (part.length < 3) return;
        var stem = categoryStem(part);
        if (stem.length < 3) stem = part;
        if (stems.indexOf(stem) < 0) stems.push(stem);
      });
    });
    stems.sort(function (a, b) { return b.length - a.length; });
    return stems;
  }
  // 公共：判断一个词是否属于本章节/本类词汇（词干匹配词形变化）
  function isCategoryKeyword(word, stems) {
    var low = String(word).toLowerCase().replace(/^[^a-z]+|[^a-z]+$/g, '');
    if (!low || low.length < 3) return false;
    var stem = categoryStem(low);
    if (stem.length < 3) stem = low;
    for (var i = 0; i < stems.length; i++) {
      var st = stems[i];
      if (low === st || stem === st || (low.indexOf(st) === 0 && low.length - st.length <= 3)) return true;
    }
    return false;
  }
  function lrWordsHtml(text, stems) {
    return String(text).split(/\s+/).filter(w => w.length > 0)
      .map(w => '<span class="lr-w' + (stems && isCategoryKeyword(w, stems) ? ' lr-keyword' : '') + '">' + escapeHtml(w) + '</span>').join(' ');
  }

  const LessonReader = {
    lines: [],        // [{item, words:[{el, chars}], text, total}]
    idx: -1,
    state: 'idle',    // idle | playing | paused | finished
    token: 0,
    handle: null,     // 当前句的播放句柄
    tickTimer: null,
    startAt: 0,       // 当前句开始时间（系统语音用）
    estMs: 2000,      // 当前句估算时长（系统语音无 currentTime 时用）
    // 单句重听：复用当前长音频，用真实播放时间记录句子边界，不新增音频
    _sentTimes: {},      // { s<全局句号>:起点秒, e<全局句号>:终点秒 }
    _sentAudio: null,    // 边界归属的 audio，切课/换音频后作废
    _lastSentGlobal: -1,
    _repeating: false,
    _repeatResumeAt: null,
    _repeatHandler: null,
    _repeatEndTimer: null,   // 到句尾的定时截停（timeupdate 间隔太粗会串到下一句）
    _repeatWatchTimer: null, // 高频兜底检查 audio.currentTime
    _sentClip: null,         // 句子级真人音片段（自然拼读重听专用）
    paused: false,
    // 课文朗读默认分角色：女生女声、男生男声，无需开关
    ui: null,           // {main, replay, progress, bar, dock, label} —— 可绑定任意页面的悬浮控制条
    // 取 UI 元素：优先本次绑定的 ids，回落到课文页默认 id
    UI(key, defId) {
      const id = (this.ui && this.ui[key]) || defId;
      return id ? document.getElementById(id) : null;
    },
    // 句末判定：Mr./Ms./Dr./St. 等缩写后接大写词（或编号）时不是句子结束，
    // 避免把 "Mr. Lin."、"Ms. Wang" 多切成一句，导致进度总数虚高。
    isSentenceEnd(t, next) {
      const clean = String(t || '').replace(/[\u201d\u2019"'）]/g, '').trim();
      if (!/[.!?]$/.test(clean)) return false;
      const word = clean.replace(/[.!?]+$/, '').toLowerCase();
      if (/^(mr|mrs|ms|dr|prof|st|jr|sr|vs|e\.g|i\.e|no|nos)$/.test(word)) {
        const n = String(next || '').trim();
        if (/^[A-Z]/.test(n) || /^\d/.test(n)) return false;
      }
      return true;
    },
    // 采集页面上的句子与词节点
    // content: [{text|en}...]；ui: KET 等页面的控制条元素 id
    bind(content, ui) {
      this.stop(true);
      // 彻底复位状态：silent stop 只停音频不清 state/idx，切课/重进短文后残留的
      // state='playing'、旧 idx 会导致首次点朗读变成「暂停」不发声，甚至旧 idx 越界直接 finish 白拿积分
      this.state = 'idle';
      this.idx = -1;
      this.restoreReadingSpace();
      this.ui = ui || null;
      this.lines = [];
      this.sentenceTotal = 0;   // sentenceFocus 场景：按真实句子数计数（整段短文可能只有一行）
      this._pgSentenceIdx = -1; // 当前正在朗读的全局句序号（0 起），用于进度提示
      this._sentTimes = {};
      this._sentAudio = null;
      this._lastSentGlobal = -1;
      const scopeId = (ui && ui.scope) || null;
      const scope = scopeId ? (document.getElementById(scopeId) || document) : document;
      const items = scope.querySelectorAll('.lr-line');
      items.forEach((item, i) => {
        const wordEls = Array.prototype.slice.call(item.querySelectorAll('.lr-w'));
        const useWordFocus = !!(ui && ui.wordFocus);
        const useSentenceFocus = !!(ui && ui.sentenceFocus);
        const useFocus = useWordFocus || useSentenceFocus;
        let acc = 0;
        const words = wordEls.map(el => {
          if (useFocus) { try { el.setAttribute('tabindex', '-1'); } catch (e) {} }
          const len = (el.textContent || '').length + 1;
          const w = { el: el, start: acc, end: acc + len };
          acc += len;
          return w;
        });
        // 整句朗读：按句末标点把词切成句子单元（拼读/小托福/40天为整段一行，KET 为每句一行）。
        // 读到某句时整句一起亮，不再用字符进度逐词推进，避免长段落高亮落后于语音。
        let sentences = [];
        if (useSentenceFocus) {
          let cur = null;
          words.forEach((w, wi) => {
            if (!cur) { cur = { words: [], start: w.start, end: w.end }; sentences.push(cur); }
            cur.words.push(w);
            cur.end = w.end;
            const t = (w.el.textContent || '');
            const next = words[wi + 1] ? (words[wi + 1].el.textContent || '') : '';
            if (this.isSentenceEnd(t, next)) cur = null;  // 句末：下一个词另起一句
          });
          // 无句末标点时整行作为一句，保证一定有可高亮单元
          if (!sentences.length && words.length) {
            sentences.push({ words: words.slice(), start: words[0].start, end: words[words.length - 1].end });
          }
        }
        const src = content && content[i];
        this.lines.push({
          item: item,
          text: (src && (src.text || src.en)) || '',
          role: (src && (src.role || src.speaker)) || '',
          words: words,
          sentences: sentences,
          sentenceStart: this.sentenceTotal, // 本行第一句在所有句子中的全局序号（0 起）
          total: acc
        });
        this.sentenceTotal += sentences.length;
      });
      // 同一时刻只允许一个控制条可见（课文 / KET 各自一套）
      const dockId = (ui && ui.dock) || 'lesson-reader-dock';
      document.querySelectorAll('.lr-dock').forEach((d) => {
        d.style.display = (d.id === dockId) ? '' : 'none';
      });
      this.updateUI();
    },

    // 主按钮：播放 / 暂停 / 继续
    toggle() {
      if (this.state === 'playing') { this.pause(); return; }
      if (this.state === 'paused') { this.resume(); return; }
      this.start(this.state === 'finished' ? 0 : (this.idx >= 0 ? this.idx : 0));
    },
    start(fromIdx) {
      if (!this.lines.length) { toast('没有可朗读的内容'); return; }
      this.stop(true);
      unlockAudio();   // 在用户手势里解锁自动播放，保证后续连播意群能出声
      this.idx = Math.max(0, Math.min(this.lines.length - 1, fromIdx || 0));
      this.paintStates();
      this.state = 'playing';
      this.playCurrent();
      this.updateUI();
    },
    replay() { this.start(0); },
    jump(idx) {
      if (this.state === 'idle' || this.state === 'finished') {
        // 未开始或已读完：点击某句 → 从头/该句开始读
        this.start(idx);
        return;
      }
      this.stop(true);
      this.idx = idx;
      this.paintStates();
      this.state = 'playing';
      this.playCurrent();
      this.updateUI();
    },
    pause() {
      if (this.state !== 'playing') return;
      // 用户按暂停 = 退出单句重听，回到点击重听前的位置后暂停
      if (this._repeating && this.handle && this.handle.el && this._repeatResumeAt != null) {
        try { this.handle.el.currentTime = this._repeatResumeAt; } catch (e) {}
      }
      this.cancelRepeat();
      if (this.handle && this.handle.pause) this.handle.pause();
      this.state = 'paused';
      this.stopTick();
      if (this.handle && this.handle.kind === 'system') {
        // 部分安卓浏览器 pause() 不生效：降级为「停掉这句，继续时整句重读」
        const self = this;
        const pauseTk = this.token;
        setTimeout(() => {
          if (pauseTk !== self.token) return;  // 切课/重播后 token 变化，废弃旧定时器，避免串台
          let ok = false;
          try { ok = window.speechSynthesis && speechSynthesis.paused; } catch (e) {}
          if (!ok && self.state === 'paused') {
            try { speechSynthesis.cancel(); } catch (e) {}
            self.handle = null;   // 继续时重读本句
          }
        }, 350);
      }
      this.updateUI();
    },
    resume() {
      if (this.state !== 'paused') return;
      this.state = 'playing';
      this.updateUI();
      if (this.handle && this.handle.resume) {
        const self = this;
        this.handle.resume();
        this.startTick();
        // 系统语音若在不支持 pause 的机型上被降级，这里重新朗读本句
        if (this.handle && this.handle.kind === 'system') {
          const resumeTk = this.token;
          setTimeout(function() {
            if (resumeTk !== self.token) return;  // token 变化说明已切课/停止，避免用新内容重复播放
            let speaking = false;
            try { speaking = !!(window.speechSynthesis && speechSynthesis.speaking); } catch (e) {}
            if (!speaking && self.state === 'playing') self.playCurrent();
          }, 200);
        }
      } else {
        this.playCurrent();
      }
    },
    stop(silent) {
      this.cancelRepeat();
      this.token++;
      this.stopTick();
      if (this.handle && this.handle.stop) { try { this.handle.stop(); } catch (e) {} }
      this.handle = null;
      stopAllAudio();
      this.clearPaint();
      if (!silent) { this.state = 'idle'; this.idx = -1; }
      if (!silent || this.state === 'finished') this.restoreReadingSpace();
      this.updateUI();
      return this;
    },

    playCurrent() {
      if (this.idx < 0 || this.idx >= this.lines.length) { this.finish(); return; }
      // 整句一次合成（避免逐意群拆开合成带来的网络往返卡顿与播放竞态），
      // 通过差异化标点停顿 + 句末语调实现真人节奏；
      // 词级高亮复用整句朗读的 startTick/markWord 机制，按播放进度精准跟随。
      const self = this;
      const line = this.lines[this.idx];
      const tk = ++this.token;
      this.paintStates();
      // 进度文字必须随当前句推进刷新：idx++ 后只走 playCurrent（不再经 start），
      // 若不在此更新，「正在朗读第 X / Y」会永远停在刚点播放时的第 1 句。
      // 整段短文只有一行但含多句时，起点取本行第一句的全局序号。
      this._pgSentenceIdx = (this.ui && this.ui.sentenceFocus && line.sentences && line.sentences.length)
        ? (line.sentenceStart || 0) : -1;
      // 新音频起点：旧的句边界时间属于上一段音频，立刻作废
      this._sentTimes = {};
      this._sentAudio = null;
      this._lastSentGlobal = -1;
      this.updateUI();
      this.ensureReadingSpace();
      // 整段短文启用词级焦点后，滚动完全由 followWord 按当前词接管，
      // 不再用句级 scrollIntoView 把长段落整段拉到中间（会覆盖词级跟随）
      if (!(this.ui && (this.ui.wordFocus || this.ui.sentenceFocus))) this.scrollIntoView(line.item);
      this.startAt = Date.now();
      this._audioStartAt = null;
      // 系统语音没有 currentTime，按字符数与语速估算这一句的时长
      this.estMs = Math.max(1200, (line.total / 14) * 1000 / (speechRate || 0.75) + 400);
      // 按本句角色选发音人；预合成下一句也要用下一句角色的音色，否则会串成同一个声音
      const voiceId = roleVoiceId(line.role);
      const nextLine = this.lines[this.idx + 1];
      if (nextLine && nextLine.text) {
        warmPreAudio(preAudioUrl(expandAbbrev(nextLine.text, 'en-US'), 'en-US', roleVoiceId(nextLine.role), true));
        TTS.prefetch(nextLine.text, 'en-US', true, roleVoiceId(nextLine.role));
      }
      this.handle = TTS.speakSentence(line.text, 'en-US', {
        human: true,      // 差异化标点停顿 + 语调
        preAudio: true,   // P0：本地预生成音频优先
        voiceId: voiceId,
        onReady: function(audio) {
          if (tk !== self.token) return;
          self._audioStartAt = Date.now();  // 音频真正开始播，重置高亮计时起点
          if (audio && isFinite(audio.duration) && audio.duration > 0) {
            self.estMs = audio.duration * 1000;  // 用真实时长校准估算
          }
          if (self.state === 'paused' && audio) { try { audio.pause(); } catch (e) {} }
        },
        onEnd: function() {
          if (tk !== self.token) return;
          self.stopTick();
          self.markWordDone(line, true);
          if (self.idx >= self.lines.length - 1) { self.finish(); return; }
          setTimeout(function() {
            if (tk !== self.token || self.state !== 'playing') return;
            self.idx++;
            self.playCurrent();
          }, lessonLineGap());
        }
      }, (fn) => (typeof fn === 'function' ? function () { if (self.token === tk) return fn.apply(null, arguments); } : fn));
      this.startTick();
    },
    // 当前句读完 → 进入下一句或结束
    advanceLine(tk) {
      if (tk !== this.token) return;
      const line = this.lines[this.idx];
      this.markWordDone(line, true);
      if (this.idx >= this.lines.length - 1) { this.finish(); return; }
      setTimeout(() => {
        if (tk !== this.token || this.state !== 'playing') return;
        this.idx++;
        this.playCurrent();
      }, lessonLineGap());
    },
    finish() {
      this.stopTick();
      this.state = 'finished';
      this.handle = null;
      // 全文读完后清除「已读」置灰：lr-read 会让整行 opacity:.45（含朗读/跟读按钮），
      // 读完后这些句子应恢复正常可点、可重听，不能一直显示成灰色不可用。
      this.clearPaint();
      this.updateUI();
      this.restoreReadingSpace();
      const result = Points.earn('lesson_full_read');
      if (result.success) {
        showPointsToast(result.points, Points.getMessage('lesson_full_read'));
        updatePointsDisplay();
      }
    },

    // ---- 高亮绘制 ----
    startTick() {
      this.stopTick();
      const self = this;
      this.tickTimer = setInterval(function() { self.tick(); }, 70);
    },
    stopTick() { if (this.tickTimer) { clearInterval(this.tickTimer); this.tickTimer = null; } },
    tick() {
      if (this.state !== 'playing' || this._repeating) return;
      const line = this.lines[this.idx];
      if (!line) return;
      // 网络音频异步合成期间（handle.kind==='none'、audio 元素尚未就绪）：不推进高亮。
      // 否则会按 startAt 估算先把进度推到前几个词（高亮前两个词），合成完成、音频从 currentTime=0
      // 开播后又按真实进度归零，高亮跳回首词——表现为「先高亮前两个词，再从第一个词开始」。
      // 等音频真正开始（kind 变 'audio'/'system'）再按真实进度高亮。
      if (this.handle && this.handle.kind === 'none') return;
      // 小托福分类短文 / 40天预读短文 / KET 短文 / 拼读短文 / 课文 均复用本播放器，
      // 回跳需在此统一根治：网络音频「元素已创建(kind='audio')但尚未真正出声」时同样不能推进。
      // 此时 el.duration 往往仍是 NaN、el.paused 可能为 true，会落到下方 startAt 估算分支把进度
      // 前推到前几个词；等音频从 currentTime=0 真正开播又归零，依旧「先亮前两词再回首词」。
      // 以 el.currentTime > 0 作为「真正开播」的可靠信号，之前一律不推进（保持首词）。
      // 仅对网络音频(kind==='audio')生效；系统语音(kind==='system')同步启动，仍用 startAt 估算。
      const _h = this.handle;
      if (_h && _h.kind === 'audio' && !(_h.el && _h.el.currentTime > 0)) return;
      let p = 0;
      const el = _h && _h.el;
      if (el && isFinite(el.duration) && el.duration > 0) {
        // 音频真实 duration 可读：用真实进度，并据此校准估算时长，供降级/系统语音场景复用
        p = el.currentTime / el.duration;
        if (this._audioStartAt) {
          // 用「已播时长 + 真实剩余时长」更准地校准 estMs（估算起点按音频真正开始播计算）
          this.estMs = (el.currentTime * 1000) + (el.duration - el.currentTime) * 1000;
        }
      } else if (el && !el.paused && !el.ended && this._audioStartAt) {
        // 音频已开始播但 duration 暂不可读（如刚设 src 未加载完元数据）：
        // 用音频真实已播时长估算，而不是从 playCurrent 调用时刻开始计（消除合成延迟偏差）
        p = Math.min(1, el.currentTime / Math.max(this.estMs / 1000, el.currentTime + 0.001));
        if (!isFinite(el.currentTime)) p = Math.min(1, (Date.now() - this._audioStartAt) / this.estMs);
      } else {
        p = Math.min(1, (Date.now() - this.startAt) / this.estMs);
      }
      p = Math.max(0, Math.min(1, p));
      if (this.ui && this.ui.sentenceFocus) this.markSentence(line, p);
      else this.markWord(line, p);
      this.updateBar(p);
    },
    // 句首 */整句状态
    paintStates() {
      for (let i = 0; i < this.lines.length; i++) {
        const item = this.lines[i].item;
        if (!item) continue;
        item.classList.toggle('lr-read', i < this.idx);
        item.classList.toggle('lr-current', i === this.idx && this.state !== 'idle');
      }
    },
    clearPaint() {
      for (let i = 0; i < this.lines.length; i++) {
        const it = this.lines[i];
        if (!it.item) continue;
        it.item.classList.remove('lr-read', 'lr-current');
        it.words.forEach(w => { if (w.el) w.el.classList.remove('lr-reading', 'lr-word-done', 'lr-sentence-reading'); });
      }
      this.clearWordFocus();
      this._sentIdx = -1;
      this._sentLine = null;
      this._pgSentenceIdx = -1;
      this._sentTimes = {};
      this._sentAudio = null;
      this._lastSentGlobal = -1;
      this.updateBar(0);
    },
    // 整句高亮：按进度定位当前句，整句一起亮；焦点与滚动锚定句首词。
    // 只需在「句子切换」时重绘，句内不再随进度移动——大幅降低对精准时间戳的依赖。
    markSentence(line, p) {
      if (!line || !line.total) return;
      const sents = line.sentences;
      if (!sents || !sents.length) { this.markWord(line, p); return; }
      const target = Math.floor(p * line.total);
      let cur = sents.length - 1;
      for (let i = 0; i < sents.length; i++) {
        if (target >= sents[i].start && target < sents[i].end) { cur = i; break; }
      }
      if (this._sentLine === line && this._sentIdx === cur) return;  // 同一句不重复重绘/聚焦
      this._sentLine = line;
      this._sentIdx = cur;
      // 整段短文是一个 .lr-line，但切分出多个句子；进度提示必须按真实句子推进，
      // 否则整篇朗读始终显示「第 1 / 1 句」。
      const globalIdx = (line.sentenceStart || 0) + cur;
      // 记录真实播放边界：当前 audio 的 currentTime 即本句起点，也是上一句终点。
      // 单句重听直接复用这段音频，不另起播放链路、不新增音频文件。
      const audio = this.handle && this.handle.el;
      if (audio && isFinite(audio.currentTime)) {
        if (this._sentAudio !== audio) {
          this._sentAudio = audio;
          this._sentTimes = {};
          this._lastSentGlobal = -1;
        }
        const now = audio.currentTime;
        if (this._sentTimes['s' + globalIdx] == null) this._sentTimes['s' + globalIdx] = now;
        const prev = this._lastSentGlobal;
        if (prev >= 0 && prev !== globalIdx && this._sentTimes['e' + prev] == null) {
          this._sentTimes['e' + prev] = now;
        }
        this._lastSentGlobal = globalIdx;
      }
      if (this._pgSentenceIdx !== globalIdx) {
        this._pgSentenceIdx = globalIdx;
        this.updateUI();
      }
      const self = this;
      sents.forEach(function (s, i) {
        s.words.forEach(function (w) {
          if (!w.el) return;
          if (i === cur) {
            w.el.classList.add('lr-sentence-reading');
            w.el.classList.remove('lr-word-done');
          } else if (i < cur) {
            w.el.classList.add('lr-word-done');
            w.el.classList.remove('lr-sentence-reading');
          } else {
            w.el.classList.remove('lr-sentence-reading', 'lr-word-done');
          }
        });
      });
      const first = sents[cur].words[0];
      if (first && first.el) self.focusWord(first);
    },
    markWord(line, p) {
      if (!line || !line.total) return;
      const target = Math.floor(p * line.total);
      for (let i = 0; i < line.words.length; i++) {
        const w = line.words[i];
        if (!w.el) continue;
        if (target >= w.start && target < w.end) {
          if (!w.el.classList.contains('lr-reading')) {
            w.el.classList.add('lr-reading');
            if (this.ui && this.ui.wordFocus) this.focusWord(w);
          }
          w.el.classList.remove('lr-word-done');
        } else if (target >= w.end) {
          w.el.classList.add('lr-word-done');
          w.el.classList.remove('lr-reading');
        } else {
          w.el.classList.remove('lr-reading', 'lr-word-done');
        }
      }
    },
    markWordDone(line, done) {
      if (!line) return;
      line.words.forEach(w => {
        if (!w.el) return;
        w.el.classList.remove('lr-reading', 'lr-sentence-reading');
        if (done) w.el.classList.add('lr-word-done');
      });
      if (done) { this.clearWordFocus(); this._sentIdx = -1; this._sentLine = null; }
    },
    // ---- 单句重听：复用当前音频，在真实句边界间回退播放 ----
    cancelRepeat() {
      if (this._repeatEndTimer) { try { clearTimeout(this._repeatEndTimer); } catch (e) {} this._repeatEndTimer = null; }
      if (this._repeatWatchTimer) { try { clearInterval(this._repeatWatchTimer); } catch (e) {} this._repeatWatchTimer = null; }
      if (this._sentClip) {
        try { this._sentClip.onended = null; this._sentClip.onerror = null; this._sentClip.pause(); this._sentClip.src = ''; } catch (e) {}
        this._sentClip = null;
      }
      const a = this._sentAudio;
      const h = this._repeatHandler;
      if (a && h) { try { a.removeEventListener('timeupdate', h); } catch (e) {} }
      this._repeatHandler = null;
      this._repeating = false;
    },
    currentSentenceText(line, idx) {
      if (!line || !line.sentences || !line.sentences[idx]) return '';
      return line.sentences[idx].words
        .map(function (w) { return ((w.el && w.el.textContent) || '').trim(); })
        .filter(Boolean).join(' ');
    },
    sentenceTimeRange(line, idx, audio) {
      const sents = line.sentences || [];
      const s = sents[idx];
      if (!s) return { start: 0, end: 0 };
      const global = (line.sentenceStart || 0) + idx;
      const d = (audio && isFinite(audio.duration) && audio.duration > 0)
        ? audio.duration : Math.max(1, this.estMs / 1000);
      let start = this._sentTimes['s' + global];
      if (start == null || !isFinite(start)) start = (s.start / (line.total || 1)) * d;
      start = Math.max(0, Math.min(start, d - 0.1));
      let end = this._sentTimes['e' + global];
      if (end == null || !isFinite(end)) {
        const nextStart = this._sentTimes['s' + (global + 1)];
        end = (nextStart != null && isFinite(nextStart)) ? nextStart : (s.end / (line.total || 1)) * d;
      }
      if (!(end > start + 0.1)) end = Math.min(d, start + Math.max(0.8, (d - start) * 0.25));
      end = Math.min(end, Math.max(start + 0.1, d - 0.06));
      return { start: start, end: end };
    },
    // 自然拼读专用：直接播放当前句的预生成真人音，避免长段音频按字符比例估算句边界造成
    // 「重听本句」读多/读少词。不调用 playPreAudio()（它会 stopAllAudio 干掉主音频），
    // 而是独立 Audio 片段；播完再恢复主音频到点击前的位置继续全文。
    repeatByClip(text) {
      if (!text || typeof Audio === 'undefined') return false;
      const mainAudio = this.handle && this.handle.el;
      if (!mainAudio || typeof mainAudio.play !== 'function') return false;
      const url = preAudioUrl(expandAbbrev(text, 'en-US'), 'en-US', null, true);
      if (!url) return false;
      if (this._repeating) this.cancelRepeat();
      const tk = this.token;
      const resumeAt = mainAudio.currentTime;
      this._repeatResumeAt = resumeAt;
      this._repeating = true;
      this.stopTick();
      try { mainAudio.pause(); } catch (e) {}
      const cached = cachedAudioUrl(url);
      let fallbackTried = false;
      const clip = new Audio();
      const self = this;
      const cleanup = () => {
        try { clip.onended = null; clip.onerror = null; clip.pause(); clip.src = ''; } catch (e) {}
        if (self._sentClip === clip) self._sentClip = null;
      };
      const done = (fallback) => {
        if (tk !== self.token || !self._repeating) return;
        cleanup();
        if (fallback) {
          // 句子文件缺失/播放失败：回退到长音频 seek 方案，保证按钮仍可用
          self.cancelRepeat();
          self.repeatCurrentSentence(true);
          return;
        }
        self.finishRepeat();
      };
      clip.preload = 'auto';
      clip.src = cached || url;
      clip.playbackRate = 1;
      this._sentClip = clip;
      clip.onended = function () { done(false); };
      const onErr = function () {
        if (!fallbackTried && cached) {
          fallbackTried = true;
          try {
            clip.src = url;
            const p2 = clip.play();
            if (p2 && p2.catch) p2.catch(function () { done(true); });
            return;
          } catch (e) { /* 继续回退 */ }
        }
        done(true);
      };
      clip.onerror = onErr;
      try {
        const p = clip.play();
        if (p && p.catch) p.catch(onErr);
      } catch (e) { done(true); return true; }
      if (!cached) prefetchAudioBlob(url);
      this.updateUI();
      return true;
    },
    repeatCurrentSentence(skipClip) {
      if (this.state !== 'playing' && this.state !== 'paused') { toast('请先开始朗读短文'); return; }
      const line = this.lines[this.idx];
      if (!line || !line.sentences || !line.sentences.length) return;
      const idx = this._sentIdx >= 0 ? this._sentIdx : 0;
      const text = this.currentSentenceText(line, idx);
      const audio = this.handle && this.handle.el;
      if (!audio || typeof audio.play !== 'function') {
        // 系统语音没有 audio 元素可 seek：退化为单句播放，用户可再点全文继续
        TTS.speak(text, 'en-US');
        return;
      }
      if (!skipClip && this.ui && this.ui.useSentenceAudio && this.repeatByClip(text)) return;
      if (this._repeating) this.cancelRepeat();
      const tk = this.token;
      const range = this.sentenceTimeRange(line, idx, audio);
      const resumeAt = audio.currentTime;
      this._repeatResumeAt = resumeAt;
      this._repeating = true;
      this.stopTick();
      const self = this;
      const run = function () {
        if (!self._repeating || self.token !== tk) return;
        if (self._repeatEndTimer) { try { clearTimeout(self._repeatEndTimer); } catch (e) {} self._repeatEndTimer = null; }
        if (self._repeatWatchTimer) { try { clearInterval(self._repeatWatchTimer); } catch (e) {} self._repeatWatchTimer = null; }
        const rate = (self.handle && self.handle.kind === 'preaudio') ? 1 : audioPlaybackRate();
        // timeupdate 通常 200~300ms 才触发一次，只靠它截停会越过句尾、把下一句前两个词也读出来。
        // 这里提前 80ms 停止，并用定时器 + 高频检查双重兜底，听到的是完整本句而非下一句串词。
        const stopAt = Math.max(range.start + 0.08, range.end - 0.08);
        try {
          audio.playbackRate = rate;
          audio.currentTime = range.start;
          const p = audio.play();
          if (p && p.catch) p.catch(function () {});
        } catch (e) { self.finishRepeat(); return; }
        self.updateUI();
        let ended = false;
        const onBoundary = function () {
          if (ended || !self._repeating || self.token !== tk) return;
          ended = true;
          if (self._repeatEndTimer) { try { clearTimeout(self._repeatEndTimer); } catch (e) {} self._repeatEndTimer = null; }
          if (self._repeatWatchTimer) { try { clearInterval(self._repeatWatchTimer); } catch (e) {} self._repeatWatchTimer = null; }
          try {
            if (!isFinite(audio.duration) || stopAt <= audio.duration) audio.currentTime = stopAt;
            audio.pause();
          } catch (e) {
            try { audio.pause(); } catch (e2) {}
          }
          try { audio.removeEventListener('timeupdate', onTime); } catch (e) {}
          if (self._repeatHandler === onTime) self._repeatHandler = null;
          self.finishRepeat();
        };
        const onTime = function () {
          if (ended || !self._repeating || self.token !== tk) return;
          if (audio.currentTime + 0.02 < stopAt) return;
          onBoundary();
        };
        self._repeatHandler = onTime;
        try { audio.addEventListener('timeupdate', onTime); } catch (e) {}
        const delayMs = Math.max(0, (stopAt - range.start) / Math.max(0.1, rate) * 1000);
        self._repeatEndTimer = setTimeout(onBoundary, delayMs);
        self._repeatWatchTimer = setInterval(function () {
          if (ended || !self._repeating || self.token !== tk) return;
          if (audio.currentTime + 0.02 >= stopAt) onBoundary();
        }, 24);
      };
      run();
    },
    finishRepeat() {
      const audio = this._sentAudio || (this.handle && this.handle.el);
      const resumeAt = this._repeatResumeAt;
      this.cancelRepeat();
      this._repeatResumeAt = null;
      if (audio && resumeAt != null && isFinite(resumeAt) && resumeAt >= 0) {
        const d = audio.duration;
        if (!isFinite(d) || resumeAt < d - 0.12) { try { audio.currentTime = resumeAt; } catch (e) {} }
      }
      if (this.state === 'playing') {
        if (audio && typeof audio.play === 'function') {
          try { const p = audio.play(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
        }
        this.startTick();
      }
      this.updateUI();
    },
    // ---- 朗读可视区保障：动态测量底部悬浮控制条 + 底部导航的实际遮挡高度 ----
    dockCoverHeight() {
      let dockH = 0;
      const dock = this.UI('dock', 'lesson-reader-dock');
      if (dock && dock.getBoundingClientRect) {
        const dr = dock.getBoundingClientRect();
        if (dr.height > 0) dockH = window.innerHeight - dr.top; // 控制条顶边到底部（含下方底部导航）
      }
      return Math.max(dockH, 150); // 兜底：控制条未取到时按最坏遮挡估算
    },
    ensureReadingSpace() {
      try {
        if (this._padBackup === undefined) {
          this._padBackup = document.body.style.paddingBottom || '';
        }
        document.body.style.paddingBottom = (this.dockCoverHeight() + 16) + 'px';
      } catch (e) {}
    },
    restoreReadingSpace() {
      try {
        if (this._padBackup !== undefined) {
          document.body.style.paddingBottom = this._padBackup;
          this._padBackup = undefined;
        }
      } catch (e) {}
    },
    scrollIntoView(item) {
      if (!item || !item.getBoundingClientRect) return;
      try {
        const r = item.getBoundingClientRect();
        const bottomLimit = window.innerHeight - this.dockCoverHeight() - 12;
        if (r.top < 90 || r.bottom > bottomLimit) {
          item.scrollIntoView({ block: 'center', behavior: 'smooth' });
        }
      } catch (e) {}
    },
    // ---- 词级焦点转移 + 滚动跟随（整段短文：焦点随朗读词移动，页面自动跟随）----
    focusWord(w) {
      if (!w || !w.el) return;
      const el = w.el;
      if (this._focusEl === el) return;      // 同一个词不重复聚焦/滚动
      this.clearWordFocus();
      this._focusEl = el;
      el.classList.add('lr-word-focus');
      // preventScroll 避免浏览器自动跳动，滚动交给下面的 followWord 统一控制
      try { if (el.focus) el.focus({ preventScroll: true }); }
      catch (e) { try { el.focus(); } catch (e2) {} }
      this.followWord(el);
    },
    clearWordFocus() {
      const el = this._focusEl;
      if (el) {
        el.classList.remove('lr-word-focus');
        try { if (el.blur) el.blur(); } catch (e) {}
      }
      this._focusEl = null;
    },
    followWord(el) {
      if (!el || !el.getBoundingClientRect) return;
      try {
        const r = el.getBoundingClientRect();
        const topLimit = 96;                                  // 顶栏/标题占位
        const bottomLimit = window.innerHeight - this.dockCoverHeight() - 16;
        if (bottomLimit <= topLimit) return;
        // 词完整落在舒适区内就不滚动，避免每 70ms 抖动
        if (r.top >= topLimit + 8 && r.bottom <= bottomLimit - 8) return;
        // 把当前词锚定到可视区上方 42% 处，方便同时看到后续内容
        const anchor = topLimit + (bottomLimit - topLimit) * 0.42;
        window.scrollBy({ top: r.top - anchor + r.height / 2, behavior: 'smooth' });
      } catch (e) {}
    },
    // ---- 控制条 UI ----
    updateUI() {
      const b = this.UI('main', 'lesson-full-speak-btn');
      const rp = this.UI('replay', 'lesson-replay-btn');
      const pg = this.UI('progress', 'lesson-read-progress');
      const bar = this.UI('bar', 'lesson-read-bar');
      const repBtn = this.UI('repeatSentence');
      const lineTotal = this.lines.length;
      const useSentenceCount = !!(this.ui && this.ui.sentenceFocus && this.sentenceTotal);
      const total = useSentenceCount ? this.sentenceTotal : lineTotal;
      let current = this.idx + 1;
      if (useSentenceCount) {
        // 整段短文可能只绑定一行，但内部按标点切成多句；用 markSentence 同步的全局句序号。
        const line = this.lines[this.idx];
        const fallback = line ? (line.sentenceStart || 0) + 1 : 1;
        current = this._pgSentenceIdx >= 0 ? this._pgSentenceIdx + 1 : fallback;
      }
      const idleTxt = (this.ui && this.ui.label) || '🔊 朗读整篇课文';
      let txt = idleTxt;
      if (this.state === 'playing') txt = '⏸ 暂停';
      else if (this.state === 'paused') txt = '▶️ 继续';
      if (b) { b.textContent = txt; b.dataset.reading = (this.state === 'playing' || this.state === 'paused') ? '1' : '0'; }
      if (rp) rp.style.display = (this.state === 'idle') ? 'none' : '';
      const showPg = this.state === 'playing' || this.state === 'paused';
      const showRepeat = showPg && !!(this.ui && this.ui.repeatSentence);
      if (repBtn) repBtn.style.display = showRepeat ? '' : 'none';
      if (pg) {
        pg.style.display = showPg ? '' : 'none';
        // 计数单位按模块而定：课文一行是一段角色台词（可含多句英文），用「段对话」；
        // KET/短文等按真实句子计数（整段短文虽是一行，仍显示第 N / 总句数 句）。
        const unitLabel = (this.ui && this.ui.unitLabel) || '句';
        const pgText = this._repeating
          ? '正在重听第 ' + Math.max(1, Math.min(current, total)) + ' / ' + total + ' ' + unitLabel
          : '正在朗读第 ' + Math.max(1, Math.min(current, total)) + ' / ' + total + ' ' + unitLabel;
        if (showPg && total) pg.textContent = pgText + (this.state === 'paused' ? '（已暂停）' : '');
      }
      if (bar) bar.style.display = showPg ? '' : 'none';
    },
    updateBar(p) {
      const bar = this.UI('bar', 'lesson-read-bar');
      if (!bar) return;
      const done = (this.idx >= 0 && this.lines.length)
        ? (this.idx + Math.max(0, Math.min(1, p))) / this.lines.length : 0;
      const i = bar.firstElementChild;
      if (i) i.style.width = Math.round(done * 100) + '%';
    }
  };

  function speakAllLessonLines(content) {
    LessonReader.start(0);
  }

  // ========== TTS 发音（系统 speechSynthesis + 网络 Edge TTS 兜底）==========
  // 华为等浏览器的 speechSynthesis 可能“有对象但无声”（无 TTS 引擎），此时自动切换到网络发音
  let ttsEngine = localStorage.getItem('tts_engine') || 'auto'; // auto | system | network
  let enVoice = localStorage.getItem('en_voice') || 'catherine'; // 英文发音类型
  let zhVoice = localStorage.getItem('zh_voice') || 'xiaoyan'; // 中文发音类型
  const VOICE_OPTIONS = {
    en: [
      { id: 'catherine', label: '凯瑟琳 · 女声' },
      { id: 'henry', label: '亨利 · 男声' },
      { id: 'child_en', label: '儿童音（欢快童声）' }
    ],
    zh: [
      { id: 'xiaoyan', label: '小燕 · 女声' },
      { id: 'xiaofeng', label: '小峰 · 男声' },
      { id: 'aisBABYXu', label: '许小宝 · 儿童声' }
    ]
  };

  // 发音人配置：id -> 讯飞 vcn + 音调(pitch) + 语速(speed)
  // 英文无真童声，用凯瑟琳女声 + 高音调模拟儿童音
  const VOICE_PROFILES = Object.assign({
    catherine: { vcn: 'catherine', pitch: 50, speed: 50 },
    henry: { vcn: 'henry', pitch: 50, speed: 50 },
    child_en: { vcn: 'catherine', pitch: 85, speed: 55 },
    xiaoyan: { vcn: 'xiaoyan', pitch: 50, speed: 50 },
    xiaofeng: { vcn: 'xiaofeng', pitch: 50, speed: 50 },
    aisBABYXu: { vcn: 'aisBABYXu', pitch: 55, speed: 50 }
  }, ROLE_VOICE_TTS_PROFILES);  // 角色音色 id 也要有讯飞 vcn/pitch/speed，否则会按 id 原样请求失败

  // ---- 朗读速度（面向小学生，默认慢速）----
  // 参考：课文平均 7.5 词/句，常规 TTS 约 160 词/分钟（偏快）；
  // 教材配套录音一般 90~120 词/分钟，故默认 0.75（约 120 词/分钟）
  let speechRate = parseFloat(localStorage.getItem('speech_rate') || '0.8');
  if (!(speechRate > 0.3 && speechRate <= 2)) speechRate = 0.8;
  const SPEECH_RATE_OPTIONS = [
    { value: '0.8', label: '0.8倍 · 慢速推荐' },
    { value: '1', label: '1.0倍 · 正常' },
    { value: '1.2', label: '1.2倍 · 稍快' }
  ];
  const SPEECH_RATE_VALUES = SPEECH_RATE_OPTIONS.map(function (o) { return parseFloat(o.value); });
  const SPEECH_RATE_DEFAULT = 0.8;
  // 历史取值（如 0.75/0.6）不在新档位里时，吸附到最接近的一档，保证下拉与实际语速一致
  function normalizeSpeechRate(v) {
    const n = parseFloat(v);
    if (!(n > 0.3 && n <= 2)) return SPEECH_RATE_DEFAULT;
    return SPEECH_RATE_VALUES.reduce(function (a, b) {
      return Math.abs(b - n) < Math.abs(a - n) ? b : a;
    }, SPEECH_RATE_DEFAULT);
  }
  if (parseFloat(localStorage.getItem('speech_rate')) !== speechRate || SPEECH_RATE_VALUES.indexOf(speechRate) === -1) {
    speechRate = normalizeSpeechRate(speechRate);
    try { localStorage.setItem('speech_rate', String(speechRate)); } catch (e) {}
  }
  // 整篇朗读时句子之间的停顿（越慢停顿越长，给孩子反应时间）
  function lessonLineGap() { return Math.round(450 / speechRate); }

  // ---- 语速分工：网络合成端承担主要变速，播放端只补极小残余 ----
  // 背景：audio.playbackRate 远离 1 时，浏览器做的是实时重采样（无音高补偿），
  // 0.8 倍尤其 0.5 倍会产生明显的金属音/电子杂音。而合成端（讯飞 speed / Edge prosody rate）
  // 是引擎按目标语速重新生成，音质无损。实测讯飞 speed 0~100 对应约 0.78x~1.39x 语速。
  // 这里让合成端尽量贴近目标语速，播放端残余系数始终接近 1，从根源消除重采样杂音。
  var RATE_SYNTH_TABLE = [
    { user: 0.5, synth: 0.775, xfSpeed: 0 },
    { user: 0.8, synth: 0.830, xfSpeed: 12 },
    { user: 1.0, synth: 1.000, xfSpeed: 50 },
    { user: 1.2, synth: 1.180, xfSpeed: 78 },
    { user: 1.5, synth: 1.390, xfSpeed: 100 }
  ];
  function rateSynthPoint(rate) {
    var r = Math.max(0.5, Math.min(1.5, Number(rate) || 1));
    for (var i = 0; i < RATE_SYNTH_TABLE.length - 1; i++) {
      var a = RATE_SYNTH_TABLE[i], b = RATE_SYNTH_TABLE[i + 1];
      if (r <= b.user) {
        var t = (r - a.user) / (b.user - a.user);
        return { synth: a.synth + t * (b.synth - a.synth), xfSpeed: a.xfSpeed + t * (b.xfSpeed - a.xfSpeed) };
      }
    }
    return RATE_SYNTH_TABLE[RATE_SYNTH_TABLE.length - 1];
  }
  // 播放端残余变速（默认 0.8 档约 0.96，几乎接近 1，无重采样杂音）
  function audioPlaybackRate() {
    return (Number(speechRate) || 1) / rateSynthPoint(speechRate).synth;
  }
  // 讯飞合成语速参数（覆盖角色音色里用于变速的 speed 微调，音色区分仍靠 pitch/vcn）
  function xfSynthSpeed() { return Math.round(rateSynthPoint(speechRate).xfSpeed); }
  // Edge 合成端语速百分比（服务端按目标语速重新生成，播放端残余为 1）
  function edgeSynthRatePct() { return Math.round((rateSynthPoint(speechRate).synth - 1) * 100); }

  // 英文缩写展开：TTS 引擎（讯飞/Edge）对 Ms / Mr / Mrs 等缩写常按字母或错误音节拼读，
  // 这里在发音前把它们展开成正确读音（只改发音，不改页面显示文本）。
  // 边界：仅匹配「缩写(可带点) + 空格 + 大写字母开头的人名」，避免误伤普通词。
  // 英文朗读文本里偶尔嵌入单个汉字（如课文 "The word is "早"."）。
  // en-US 英文音色会把汉字静默跳过导致不发音，这里在发音前把汉字替换成拼音
  // （无声调，英文音节能读），页面显示文本不变。映射表与 pregenerate_audio.py
  // 中的 ZH_TO_PINYIN 保持逐字一致，确保本地预生成音频的哈希 key 前后端一致。
  // 扩展：若课文新增汉字，用 pypinyin 生成无声调拼音后在此表和脚本同步添加。
  const ZH_TO_PINYIN = { '早': 'zao' };
  function hanToPinyin(text) {
    if (!text || !/[\u3400-\u9fff]/.test(text)) return text;
    return String(text).replace(/[\u3400-\u9fff]/g, function (ch) {
      return ZH_TO_PINYIN[ch] || ch;
    });
  }
  // 含汉字拼音占位的文本，音频内容曾从「英文读拼音」改为「中文音色读汉字」，二者共用同一哈希 key。
  // 设备一旦缓存旧音频（HTTP/SW cache-first），同名文件会一直命中旧内容。给这类文本的 canon
  // 追加内容版本 tag 换一个新 key，强制所有缓存层重新拉取。必须与 pregenerate_audio.py 的
  // audio_content_tag() / AUDIO_ZH_CONTENT_TAG 逐字一致，否则前后端哈希对不上。
  const AUDIO_ZH_CONTENT_TAG = '|zhmix2';
  function audioContentTag(text) {
    if (!text) return '';
    for (const pinyin in ZH_TO_PINYIN) {
      if (new RegExp('\\b' + ZH_TO_PINYIN[pinyin] + '\\b', 'i').test(text)) return AUDIO_ZH_CONTENT_TAG;
    }
    return '';
  }
  function expandAbbrev(text, lang) {
    if (!text || lang !== 'en-US') return text;
    return hanToPinyin(String(text))
      .replace(/\bMs\.?\s+(?=[A-Z])/g, 'Miz ')
      .replace(/\bMr\.?\s+(?=[A-Z])/g, 'Mister ')
      .replace(/\bMrs\.?\s+(?=[A-Z])/g, 'Missus ')
      .replace(/\bDr\.?\s+(?=[A-Z])/g, 'Doctor ')
      .replace(/\bSt\.?\s+(?=[A-Z])/g, 'Saint ');
  }

  // TTS 标准读音纠正表：部分单词因拼写与读音不一致 / 重音易错，会被 TTS 引擎（尤其讯飞英文）读错。
  // 典型：live=/lɪv/（居住，常被读成 /laɪv/）；vehicle 被读成 vuh-HIK-uhl，
  // 正确应为 VEE-hi-kuhl（重音在第一音节）。命中时整词发音走 Edge SSML <phoneme>
  // 强制标准英式音标（与 Edge 默认 en-GB 音色一致），并绕过不支持音标的讯飞。
  // 音标只对「整段文本恰好是该单词」生效，不动句子上下文（句子里 TTS 会按语境自行正确发音）。
  const HOMOGRAPH_IPA = {
    live: 'lɪv',
    vehicle: 'ˈviːəkl',
    wednesday: 'ˈwenzdeɪ',
    february: 'ˈfebrəri',
    vegetable: 'ˈvedʒtəbl',
    chocolate: 'ˈtʃɒklət',
    library: 'ˈlaɪbrəri',
    restaurant: 'ˈrestrɒnt',
    temperature: 'ˈtemprətʃə',
    often: 'ˈɒfn',
    island: 'ˈaɪlənd',
    climb: 'klaɪm',
    hour: 'ˈaʊə'
  };
  function homographIpa(text) {
    const w = String(text == null ? '' : text).trim().toLowerCase().replace(/^[^a-z]+|[^a-z]+$/g, '');
    return HOMOGRAPH_IPA[w] || null;
  }
  // 形容词用法的 live（/laɪv/）：live + 名词。这些场景不纠正，交给 TTS 按语境读。
  const LIVE_ADJ_NOUN = 'music|lobster|show|concert|band|performance|broadcast|stream|event|feed|wire|animal|chicken|version|recording|telecast|coverage';
  // 句子中是否含「居住」语境的 live（需强制 /lɪv/）。只要有一个符合条件的 live 就返回 true。
  // 判定：live 后不接「形容词 + 名词」结构，即视为动词「居住」（后跟介词/句尾/疑问）。
  function sentenceNeedLiveIpa(text, lang) {
    if (lang !== 'en-US' || !text) return false;
    const re = /\blive\b/gi;
    let m;
    while ((m = re.exec(text)) !== null) {
      const after = text.slice(m.index + m[0].length);
      if (new RegExp('^\\s+(' + LIVE_ADJ_NOUN + ')\\b', 'i').test(after)) continue;
      return true;
    }
    return false;
  }

  function escapeXml(s) {
    return String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  }
  // 在已转义的句子文本上，把「居住」语境的 live 包成 Edge SSML phoneme，强制读 /lɪv/。
  // 跳过 live + 名词（live music / live lobster 等形容词用法）。输入为 escapeXml 之后的文本。
  function markLiveIpa(spoken) {
    const re = /\blive\b/gi;
    let out = '', last = 0, m;
    while ((m = re.exec(spoken)) !== null) {
      const after = spoken.slice(m.index + m[0].length);
      if (new RegExp('^\\s+(' + LIVE_ADJ_NOUN + ')\\b', 'i').test(after)) continue;
      out += spoken.slice(last, m.index) + "<phoneme alphabet='ipa' ph='lɪv'>" + m[0] + "</phoneme>";
      last = m.index + m[0].length;
    }
    return out + spoken.slice(last);
  }

  // ---- 网络发音：Edge TTS（免费、无需 Key，浏览器直连 wss）----
  const EdgeTTS = {
    WS_URL: 'wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1?TrustedClientToken=6A5AA1D18AC1447B9B4DE3946C719C8B',
    synthesize(text, lang, onAudio, onError, voiceOverride, ipa, human, fixLive) {
      if (typeof WebSocket === 'undefined') { onError && onError(new Error('no websocket')); return; }
      let ws;
      try { ws = new WebSocket(this.WS_URL); } catch (e) { onError && onError(e); return; }
      ws.binaryType = 'arraybuffer';
      const voice = voiceOverride || (lang === 'zh-CN' ? 'zh-CN-XiaoxiaoNeural' : 'en-GB-SoniaNeural');
      const chunks = [];
      let settled = false;
      const timer = setTimeout(() => { fail(new Error('网络发音超时')); }, TTS_NET.timeoutMs);
      const fail = (e) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        try { ws.close(); } catch (x) {}
        onError && onError(e);
      };
      const uuid = (window.crypto && crypto.randomUUID) ? crypto.randomUUID()
        : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
            const r = Math.random() * 16 | 0, v = c === 'x' ? r : (r & 0x3 | 0x8);
            return v.toString(16);
          });
      const ts = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
      ws.onopen = () => {
        ws.send(JSON.stringify({
          context: { synthesis: { audio: {
            metadataoptions: { sentenceBoundaryEnabled: false, wordBoundaryEnabled: false },
            outputFormat: 'audio-24khz-48kbitrate-mono-mp3'
          } } }
        }));
        // 不使用 express-as style：并非所有音色都支持 friendly，指定不支持的 style 会让 Edge 直接拒绝合成。
        // 自然度由下方标点停顿 + 句末 contour 实现，音质更稳。
        let spoken = escapeXml(text);
        if (ipa) {
          spoken = "<phoneme alphabet='ipa' ph='" + ipa + "'>" + spoken + "</phoneme>";
        } else if (lang === 'en-US') {
          // 真人节奏：按标点给差异化停顿 + 句末语调（问号升调 contour、感叹加强、句号降调收束），
          // 停顿幅度明显大于普通模式，语调起伏明显，可被清晰感知。
          if (human) {
            // 必须先做标点停顿替换，最后再注入句末 contour：
            // contour 参数用逗号分隔 (0%,+20Hz)，若先注入会被下面的 /,/g 误伤成 <break>，
            // 生成非法 SSML（属性值内嵌标签），导致语调错乱/异常重音。
            spoken = spoken
              .replace(/,\s*/g, "<break time='260ms'/> ")
              .replace(/;\s*/g, "<break time='360ms'/> ")
              .replace(/:\s*/g, "<break time='360ms'/> ")
              .replace(/([.])\s+/g, "<break time='520ms'/>$1 ")
              .replace(/([!])\s+/g, "<break time='580ms'/>$1 ")
              .replace(/([?])\s+/g, "<break time='640ms'/>$1 ");
            // 句末语调：问号上扬、感叹句先升后落、陈述句自然收束。
            // \s*$ 捕获并原样保留尾随空白；注入后 contour 内的逗号不再被任何规则处理。
            if (/\?\s*$/.test(text)) {
              spoken = spoken.replace(/\?(\s*)$/, "<prosody contour='(0%,+10Hz)(100%,+35Hz)'>?</prosody>$1");
            } else if (/!\s*$/.test(text)) {
              spoken = spoken.replace(/!(\s*)$/, "<prosody contour='(0%,+20Hz)(60%,+15Hz)(100%,-15Hz)'>!</prosody>$1");
            } else if (/[.;:]\s*$/.test(text)) {
              spoken = spoken.replace(/([.;:])(\s*)$/, "<prosody contour='(0%,+5Hz)(100%,-12Hz)'>$1</prosody>$2");
            }
          } else {
            // 普通模式：固定标点停顿
            spoken = spoken
              .replace(/, /g, "<break time='180ms'/>")
              .replace(/\. /g, "<break time='220ms'/>. ")
              .replace(/! /g, "<break time='220ms'/>! ")
              .replace(/\? /g, "<break time='220ms'/>? ");
          }
        }
        // 多音词 live：句子中的「居住」读音用局部 phoneme 强制 /lɪv/（整词发音 ipa 分支已整体包裹，跳过）
        if (fixLive && !ipa && lang === 'en-US') spoken = markLiveIpa(spoken);
        // 语速在合成端按用户设定生成（服务端重新合成，音质无损），播放端只补极小残余。
        // 避免用 playbackRate 大幅拉伸导致的重采样金属音。
        const ratePct = edgeSynthRatePct();
        const xmlLang = lang === 'zh-CN' ? 'zh-CN' : 'en-GB';
        const ssml = "<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xmlns:mstts='https://www.w3.org/2001/mstts' xml:lang='" + xmlLang + "'>"
          + "<voice name='" + voice + "'>"
          + "<prosody rate='" + ratePct + "%' pitch='0%'>" + spoken + "</prosody>"
          + "</voice></speak>";
        const header = "X-RequestId:" + uuid + "\r\nContent-Type:application/ssml+xml\r\nX-Timestamp:" + ts + "Z\r\n\r\n";
        ws.send(header + ssml);
      };
      ws.onmessage = (ev) => {
        if (typeof ev.data === 'string') {
          if (ev.data.indexOf('turn.end') !== -1) {
            settled = true;
            clearTimeout(timer);
            try {
              const blob = new Blob(chunks, { type: 'audio/mpeg' });
              onAudio && onAudio(blob);
            } catch (e) { onError && onError(e); }
            try { ws.close(); } catch (e) {}
          }
          return;
        }
        const arr = new Uint8Array(ev.data);
        if (arr.length > 2) chunks.push(arr.slice(2));
      };
      ws.onerror = () => { fail(new Error('发音服务连接失败')); };
      ws.onclose = (e) => { fail(new Error('连接被关闭(voice可能无效) code=' + e.code)); };
    }
  };

// 与 playAudioBlob 相同，但返回 audio 元素（整篇朗读需要暂停/继续）
// onPlayBlocked：当 play() 因自动播放策略被拦截（NotAllowedError）时回调，供调用方降级到系统语音。
function playAudioBlobEx(blob, onEnd, onPlayBlocked) {
  // 空 blob 防御：网络合成失败/返回空数据时，降级到系统语音而非直接 onEnd 推进（否则静默快进整篇并白拿积分）
  if (!blob || (blob.size != null && blob.size === 0)) {
    if (onPlayBlocked) onPlayBlocked();
    else if (onEnd) onEnd();
    return null;
  }
  stopAllAudio();
  const token = window._audioToken;
  const url = URL.createObjectURL(blob);
  const audio = new Audio();
  window._activeAudio = audio;
  audio.src = url;
  // 语速主要在合成端完成，播放端只补极小残余（接近 1），避免 playbackRate 重采样金属音
  try { audio.playbackRate = audioPlaybackRate(); } catch (e) {}
  const cleanup = () => {
    if (token !== window._audioToken) return;
    if (window._activeAudio === audio) window._activeAudio = null;
    // 先摘掉 src 再释放 URL，避免浏览器仍在加载该 blob 时被 revoke 触发 ERR_FILE_NOT_FOUND
    try { audio.onended = null; audio.onerror = null; audio.src = ''; } catch (e) {}
    setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) {} }, 0);
  };
  const finish = () => { cleanup(); if (onEnd) onEnd(); };
  audio.onended = () => finish();
  // 解码/加载失败：不能当作「读完」推进句子并计分，应清理后降级到系统语音（与自动播放被拦截同等处理），
  // 避免音频损坏时静默快进整篇并白拿 lesson_full_read 积分。
  audio.onerror = () => {
    if (token !== window._audioToken) return;
    cleanup();
    if (onPlayBlocked) onPlayBlocked();
    else if (onEnd) onEnd();
  };
  const p = audio.play();
  if (p && p.catch) {
    p.catch((err) => {
      // 自动播放策略拦截（NotAllowedError）：不是真正的音频错误，不能静默 finish 跳句，
      // 否则会形成「后面每句都无声但快速跳完」的静默循环。交给调用方降级到系统语音。
      if (err && err.name === 'NotAllowedError') {
        try { audio.onended = null; audio.onerror = null; audio.src = ''; } catch (e) {}
        setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) {} }, 0);
        if (window._activeAudio === audio) window._activeAudio = null;
        if (onPlayBlocked) { onPlayBlocked(); return; }
        // 无降级回调时，保持当前句不跳，等待用户手动重试，避免静默快进
        return;
      }
      // 其它播放竞态（被 stopAllAudio 中断等）：静默收尾
      if (token === window._audioToken) finish();
    });
  }
  return audio;
}

  // ---- 弱网发音保护：超时 + 连续失败冷却 + 结果缓存 ----
  // 网络不好时典型故障是「连不上 / 连上无数据」，WS 既不返回也不报错，用户只能干等。
  // 这里统一加超时；连续失败后本次会话改用本机发音（离线可用），冷却结束后自动恢复网络。
  const TTS_NET = {
    timeoutMs: 7000,           // 单次网络合成超时
    cooldownMs: 3 * 60 * 1000, // 连续失败后的冷却时长
    failStreak: 0,
    coolUntil: 0,
    noteShown: false,
    onFail() {
      this.failStreak++;
      if (this.failStreak >= 2) {
        this.coolUntil = Date.now() + this.cooldownMs;
        this.failStreak = 0;
        this.noteShown = false;
      }
    },
    onOk() { this.failStreak = 0; this.coolUntil = 0; this.noteShown = false; },
    usable() {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
      return Date.now() >= this.coolUntil;
    },
    // 降级到本机发音时提示一次（同一段网络异常期内不反复打扰）
    notifyFallback() {
      if (this.noteShown) return;
      this.noteShown = true;
      toast('网络较慢，已自动改用本机发音');
    }
  };
  // 网络恢复后立即解除冷却
  window.addEventListener('online', () => { TTS_NET.onOk(); });

  // ---- 合成结果缓存（文本+语言+发音人+语速 唯一键）----
  // 同一单词反复听时只合成一次；断网状态下，之前听过的单词依然能立刻发声
  const _ttsCache = new Map();
  const TTS_CACHE_MAX = 200;
  function ttsCacheKey(text, lang, voice) { return lang + '|' + (voice || '') + '|' + speechRate + '|' + text; }
  function ttsCacheGet(k) {
    if (!_ttsCache.has(k)) return null;
    const v = _ttsCache.get(k);
    _ttsCache.delete(k); _ttsCache.set(k, v); // LRU：命中后移到队尾
    return v;
  }
  function ttsCacheSet(k, v) {
    if (_ttsCache.size >= TTS_CACHE_MAX) { const first = _ttsCache.keys().next().value; _ttsCache.delete(first); }
    _ttsCache.set(k, v);
  }

  function stopAllAudio() {
    window._audioToken = (window._audioToken || 0) + 1;
    if (window._activeAudio) {
      try { window._activeAudio.pause(); } catch (e) {}
      try { window._activeAudio.src = ''; } catch (e) {}
      window._activeAudio = null;
    }
    if (window.speechSynthesis) {
      try { speechSynthesis.cancel(); } catch (e) {}
      // Chrome/WebView：cancel() 后内部状态可能残留 paused/pending，
      // 不复位会导致紧接着的 speak() 被静默丢弃（表现为「第二次点播放不发声」）
      try { speechSynthesis.resume(); } catch (e) {}
    }
  }

  // ---- P0 预生成音频：本地文件优先，失败回退现有 TTS 链路 ----
  // 文件名规则与 pregenerate_audio.py 完全一致，无需 manifest；
  // 预生成音频已按目标语速合成，播放端固定 playbackRate=1，避免二次重采样。
  // 音频统一走现有 GitHub Pages 线上语料（发布包不含 audio/，避免 723MB 超限）。
  // 在 GitHub Pages 域名下用相对路径，其他域名（WorkBuddy 发布域、本地）用绝对线上地址。
  const AUDIO_ORIGIN = /github\.io$/i.test(location.hostname)
    ? '' : 'https://meedy2023.github.io/english-learning-app/';
  const PRE_AUDIO_BASE = AUDIO_ORIGIN + './audio/lesson/';
  function preAudioUrl(text, lang, voiceId, human) {
    if (lang !== 'en-US' || !text) return null;
    const canon = 'edge|' + (voiceId || 'default') + '|' + Number(speechRate) + '|' + (human ? '1' : '0') + '|' + text + audioContentTag(text);
    let h = 0x811c9dc5;
    for (let i = 0; i < canon.length; i++) {
      h ^= canon.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    const key = ('00000000' + (h >>> 0).toString(16)).slice(-8);
    return PRE_AUDIO_BASE + key.slice(0, 2) + '/' + key + '.mp3';
  }
  // ===== 零延迟音频层：fetch→Blob URL 内存缓存 + 视口预取 + LRU 淘汰 =====
  // 移动端（尤其 iOS Safari）反复走 HTTP 请求会有明显首字节延迟；用 fetch 预下载为
  // Blob URL 后点击直接播放本地引用，彻底消除网络往返。缓存按 LRU 淘汰，防止长会话内存膨胀。
  const AUDIO_BLOB_CACHE_MAX = 50;
  const _audioBlobCache = new Map();   // url -> blobUrl（Map 迭代顺序即 LRU，末尾最新）
  const _audioBlobPending = new Map(); // url -> Promise（同一 url 并发预取去重）
  function _audioBlobEvict() {
    while (_audioBlobCache.size > AUDIO_BLOB_CACHE_MAX) {
      const oldestUrl = _audioBlobCache.keys().next().value;
      const blobUrl = _audioBlobCache.get(oldestUrl);
      try { URL.revokeObjectURL(blobUrl); } catch (e) {}
      _audioBlobCache.delete(oldestUrl);
    }
  }
  function cachedAudioUrl(url) {
    if (!url || !_audioBlobCache.has(url)) return null;
    const blobUrl = _audioBlobCache.get(url);
    _audioBlobCache.delete(url);
    _audioBlobCache.set(url, blobUrl); // 命中即提到 LRU 末尾
    return blobUrl;
  }
  function prefetchAudioBlob(url) {
    if (!url || _audioBlobCache.has(url)) return Promise.resolve(cachedAudioUrl(url));
    if (_audioBlobPending.has(url)) return _audioBlobPending.get(url);
    const task = (typeof fetch === 'function'
      ? fetch(url, { cache: 'force-cache' }).then(function (r) {
          if (!r || !r.ok) throw new Error('prefetch http ' + (r && r.status));
          return r.blob();
        })
      : Promise.reject(new Error('no fetch')))
      .then(function (blob) {
        if (!blob || !blob.size) throw new Error('empty audio blob');
        const blobUrl = URL.createObjectURL(blob);
        _audioBlobCache.delete(url);
        _audioBlobCache.set(url, blobUrl);
        _audioBlobEvict();
        return blobUrl;
      })
      .catch(function () { return null; }) // 预取失败静默：播放仍可直接走原 URL
      .then(function (v) { _audioBlobPending.delete(url); return v; });
    _audioBlobPending.set(url, task);
    return task;
  }
  function warmPreAudio(url) { if (url) prefetchAudioBlob(url); }

  // 视口预取：单词卡片即将进入可视区域（提前 200px）时静默发起音频请求。
  // 元素用 data-speak-word 声明要预取的单词；同时兼容直接带 data-preaudio-url 的元素。
  let _speakObserver = null;
  function ensureSpeakObserver() {
    if (_speakObserver || typeof IntersectionObserver === 'undefined') return _speakObserver;
    _speakObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        const el = entry.target;
        let url = el.getAttribute('data-preaudio-url');
        if (!url) {
          const word = el.getAttribute('data-speak-word');
          if (word) url = preAudioUrl(expandAbbrev(word, 'en-US'), 'en-US', null, false);
        }
        if (url) prefetchAudioBlob(url);
        try { _speakObserver.unobserve(el); } catch (e) {} // 一次性：播过不再重复预取
      });
    }, { rootMargin: '200px' });
    return _speakObserver;
  }
  function observeSpeakCards(root) {
    const io = ensureSpeakObserver();
    if (!io || !root || !root.querySelectorAll) return;
    // 1) 显式声明的元素
    const explicit = root.querySelectorAll('[data-speak-word], [data-preaudio-url]');
    for (let i = 0; i < explicit.length; i++) {
      try { io.observe(explicit[i]); } catch (e) {}
    }
    // 2) 自动识别听发音按钮：从 onclick="speakWord('...')" 提取单词，
    //    这样所有模块（词表/KET/小托福/测验/PK）动态渲染的卡片都无需改模板即可预取。
    const btns = root.querySelectorAll('.speak-btn');
    for (let i = 0; i < btns.length; i++) {
      const btn = btns[i];
      if (btn.getAttribute('data-spk-observed')) continue;
      const attr = btn.getAttribute('onclick') || '';
      const m = attr.match(/speakWord\(['"](.*?)['"]\)/);
      if (!m || !m[1]) continue;
      // onclick 里的文本经过 esc() 转义：撇号变成 \'。若直接拿 m[1] 算哈希，
      // 含撇号的句子（I'm / Let's / don't 等）会预取到错误 URL（404），
      // 点击时只能临时下载正确音频，弱网/CDN 抖动下就表现为「点播放没反应」。
      // 先还原转义，确保预取 URL 与 speakWord 实际收到的原文一致。
      const text = m[1].replace(/\\'/g, "'");
      const url = preAudioUrl(expandAbbrev(text, 'en-US'), 'en-US', null, false);
      if (!url) continue;
      btn.setAttribute('data-spk-observed', '1');
      // 交给 IntersectionObserver：只有真正接近视口（200px）时才发起 fetch，
      // 避免在长列表渲染瞬间对全部卡片并发预取、冲垮弱网。
      btn.setAttribute('data-preaudio-url', url);
      try { io.observe(btn); } catch (e) {}
    }
  }
  // DOM 动态重绘后自动补挂视口预取（innerHTML 重建的卡片不会丢失预取能力）。
  let _speakObserveScheduled = false;
  if (typeof MutationObserver !== 'undefined') {
    new MutationObserver(function () {
      if (_speakObserveScheduled) return;
      _speakObserveScheduled = true;
      setTimeout(function () {
        _speakObserveScheduled = false;
        try { observeSpeakCards(document.body); } catch (e) {}
      }, 0);
    }).observe(document.body, { childList: true, subtree: true });
  }

  // 首次触摸/点击时同步解锁 AudioContext（iOS Safari 必须在用户手势栈内 resume）。
  // 与已有 unlockAudio() 的 HTMLAudio 解锁互补：这里处理 WebAudio 上下文。
  let _audioCtxUnlocked = false;
  function unlockAudioContext() {
    if (_audioCtxUnlocked) return;
    _audioCtxUnlocked = true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!window.__sharedAudioCtx) window.__sharedAudioCtx = new AC();
      const ctx = window.__sharedAudioCtx;
      if (ctx.state === 'suspended' && ctx.resume) {
        const p = ctx.resume(); // 同步在手势栈内调用，iOS 才认可
        if (p && p.catch) p.catch(function () {});
      }
      // 同步播放一个极短静音 buffer，确保 iOS 把上下文标记为「已激活」
      try {
        const buf = ctx.createBuffer(1, 1, ctx.sampleRate || 22050);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(ctx.destination);
        src.start(0);
        src.stop(0.001);
      } catch (e) {}
    } catch (e) {}
  }
  document.addEventListener('touchstart', unlockAudioContext, { capture: true, passive: true });
  document.addEventListener('pointerdown', unlockAudioContext, { capture: true, passive: true });

  function playPreAudio(url, onEnd, onFail) {
    if (!url) return null;
    stopAllAudio();
    const token = window._audioToken;
    const cached = cachedAudioUrl(url);   // 命中：直接用 Blob URL（本地引用，零网络延迟）
    const audio = new Audio();
    let settled = false;
    let fallbackTried = false;
    window._activeAudio = audio;
    audio.preload = 'auto';
    audio.src = cached || url;
    try { audio.playbackRate = 1; } catch (e) {}
    const cleanup = () => {
      if (settled) return;
      settled = true;
      if (token !== window._audioToken) return;
      if (window._activeAudio === audio) window._activeAudio = null;
      try { audio.onended = null; audio.onerror = null; audio.pause(); audio.src = ''; } catch (e) {}
    };
    const failOnce = () => {
      if (settled || token !== window._audioToken) return;
      // Blob URL 在个别 WebView 上播放失败时，回退原始 HTTP URL 重试一次
      if (cached && !fallbackTried) {
        fallbackTried = true;
        try {
          audio.src = url;
          const p2 = audio.play();
          if (p2 && p2.catch) p2.catch(() => { cleanup(); if (onFail) onFail(); });
          return;
        } catch (e) { /* 继续走下方失败处理 */ }
      }
      cleanup();
      if (onFail) onFail();
    };
    audio.onended = () => {
      if (settled || token !== window._audioToken) return;
      cleanup();
      if (onEnd) onEnd();
    };
    audio.onerror = failOnce;
    try {
      const p = audio.play();
      if (p && p.catch) p.catch(failOnce);
    } catch (e) {
      failOnce();
    }
    // 未命中时后台预取，供本词/下一词再次点击时秒开
    if (!cached) prefetchAudioBlob(url);
    return audio;
  }

  // 解锁自动播放：浏览器对「无用户手势的音频播放」会拦截（NotAllowedError）。
  // 关键：很多移动浏览器（尤其 iOS Safari、部分安卓 WebView）里，muted 静音播放
  // 不会授予「非静音音频」的自动播放许可，导致后续连播句（setTimeout 异步触发）被拦截。
  // 因此这里必须在用户手势栈内成功播放一个「可听」的音频，才能真正建立 sticky activation。
  function unlockAudio() {
    try {
      if (window._audioUnlocked) return;
      const a = new Audio();
      // 用真实可听（非静音）的极短音频解锁，避免 muted 播放被移动浏览器判定为无效激活
      a.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
      a.volume = 0.01; // 几乎听不到，但属于「有声」播放
      const p = a.play();
      if (p && p.then) {
        p.then(() => {
          window._audioUnlocked = true;
          // 保留一个已被用户激活的持久 Audio 元素作为「解锁锚点」：
          // 后续连播句用它来接力 play，可显著降低被 autoplay 拦截的概率。
          try {
            if (!window._unlockAnchor) {
              window._unlockAnchor = a;
              a.loop = false;
            } else { a.pause(); a.src = ''; }
          } catch (e) {}
        }).catch(() => {});
      } else {
        window._audioUnlocked = true;
      }
      // 及时释放，避免保留元素占用资源（成功后 anchor 另存，这里仅停掉临时引用）
      setTimeout(() => { try { if (a !== window._unlockAnchor) { a.pause(); a.src = ''; } } catch (e) {} }, 100);
    } catch (e) {}
  }

function playAudioBlob(blob, onEnd) {
    // 空 blob 防御：网络合成失败/返回空数据时，不再创建会报 ERR_FILE_NOT_FOUND 的破损音频
    if (!blob || (blob.size != null && blob.size === 0)) { if (onEnd) onEnd(); return; }
    stopAllAudio();
    const token = window._audioToken;
    const url = URL.createObjectURL(blob);
    const audio = new Audio();
    window._activeAudio = audio;
    audio.src = url;
    // 语速主要在合成端完成，播放端只补极小残余（接近 1），避免 playbackRate 重采样金属音
    try { audio.playbackRate = audioPlaybackRate(); } catch (e) {}
    // 播放前显式复位播放位置（防御：避免播放器停在结尾导致无法重播）
    try { audio.currentTime = 0; } catch (e) {}
    const finish = () => {
      if (token !== window._audioToken) return;
      if (window._activeAudio === audio) window._activeAudio = null;
      // 先摘掉 src 再释放 URL，避免浏览器仍在加载该 blob 时被 revoke 触发 ERR_FILE_NOT_FOUND
      try { audio.onended = null; audio.onerror = null; audio.src = ''; } catch (e) {}
      // 延迟一帧再 revoke，给仍在进行的加载留出收尾时间（否则控制台报 blob 404）
      setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) {} }, 0);
      if (onEnd) onEnd();
    };
    audio.onended = () => finish();
    audio.onerror = () => finish();
    // play() reject 在连播场景多为竞态（被 stopAllAudio 中断 / 自动播放策略拦截），
    // 静默收尾即可：finish() 内部有 token 守卫，token 已过期时不会误触发 onEnd 跳到下一段。
    audio.play().catch(() => { finish(); });
  }

  // ---- 统一 TTS 调度 ----
  const TTS = {
    _voices: [],
    _ready: false,
    _seq: 0,
    init() {
      if (window.speechSynthesis) {
        const load = () => { this._voices = speechSynthesis.getVoices() || []; this._ready = true; };
        load();
        speechSynthesis.onvoiceschanged = load;
      }
    },
    hasVoice(lang) {
      if (!window.speechSynthesis) return false;
      if (!this._ready) this._voices = speechSynthesis.getVoices() || [];
      const prefix = lang === 'zh-CN' ? 'zh' : 'en';
      return this._voices.some(v => v.lang && v.lang.toLowerCase().startsWith(prefix));
    },
    useNetwork(lang) {
      if (ttsEngine === 'system') return false;
      // auto / network 都先试网络（网络音色更稳）；网络不可用时由 speakNetwork 自动降级本机发音
      return TTS_NET.usable();
    },
    // 每次发音分配序号：迟到的网络结果（如超时后姗姗来迟的音频）不允许覆盖新的发音
    // opts.preAudio=false：跳过预生成音频，强制走实时网络/系统链路。
    //   预生成音频英文固定用 default 单一音色，日常学习不传此项、仍优先真人音；
    //   语速试听传此项，确保语速档位差异真实可听。
    speak(text, lang, onEnd, voiceId, opts) {
      if (!text) { if (onEnd) onEnd(); return; }
      stopAllAudio();
      lang = lang || 'en-US';
      text = expandAbbrev(text, lang);  // Ms/Mr/Mrs 等缩写展开为正确读音
      const token = ++this._seq;
      const G = (fn) => {
        if (typeof fn !== 'function') return undefined;
        return function () { if (token === TTS._seq) return fn.apply(null, arguments); };
      };
      const goNetOrSystem = () => {
        if (this.useNetwork(lang)) this.speakNetwork(text, lang, G(onEnd), G, voiceId);
        else this.speakSystem(text, lang, G(onEnd), G, voiceId);
      };
      // P0：固定英文文本（单词/例句/KET短文单句等）优先播本地预生成音频。
      // human=false 对应 |0| key；中文被 preAudioUrl 的 lang 限制挡住，自然走原链路。
      // 文件不存在或加载失败时静默回退原网络→本机链路，行为与 speakSentence 一致。
      const preUrl = (opts && opts.preAudio === false) ? null : preAudioUrl(text, lang, voiceId, false);
      if (preUrl) {
        const preEl = playPreAudio(preUrl, G(onEnd), G(goNetOrSystem));
        if (preEl) return;
      }
      goNetOrSystem();
    },
    speakSystem(text, lang, onEnd, G, voiceId) {
      const cb = G ? G(onEnd) : onEnd;
      if (!window.speechSynthesis) {
        toast('发音不可用：网络连不上，本机也没有语音引擎');
        if (cb) cb();
        return;
      }
      const _G = G || ((f) => f);
      try {
        speechSynthesis.cancel();
        // 复位浏览器内部 paused/pending 状态：cancel() 后若不 resume，
        // 紧接着的 speak() 可能被静默丢弃（「第二次点播放不发声」）
        try { speechSynthesis.resume(); } catch (e) {}
        const u = new SpeechSynthesisUtterance(text);
        // 修复：enVoice 存的是发音人 id（catherine/henry/child_en），并非 en-US/en-GB 语言码，
        // 旧判断恒为 false，导致英文 utterance 被错误标记为 en-GB。直接用调用方 lang，
        // 并在下方选定音色后让 u.lang 跟随实际 voice，保证语言标记与音色一致。
        u.lang = lang;
        u.rate = (lang === 'en-US' ? 0.85 : 0.95) * speechRate;
        if (lang === 'en-US') u.pitch = 1.2;
        const prefix = lang === 'zh-CN' ? 'zh' : 'en';
        let v = this._voices.find(x => x.lang && x.lang.toLowerCase().startsWith(prefix))
             || speechSynthesis.getVoices().find(x => x.lang && x.lang.toLowerCase().startsWith(prefix));
        // 分角色朗读：系统语音也按角色区分。同性别的不同角色用不同 pitch，
        // 并优先挑同性别的本地音色；匹配不到时至少靠 pitch 拉开差异。
        const _gender = voiceId ? VOICE_ID_GENDER[voiceId] : null;
        if (_gender && lang === 'en-US') {
          u.pitch = voicePitchFor(voiceId) || ROLE_VOICE_PROFILES[_gender].pitch;
          // 系统引擎下 child_en 与普通女声同属 female，需显著抬高音调才能听出「儿童音」差异
          if (voiceId === 'child_en') u.pitch = 1.45;
          const prefer = _gender === 'female' ? /female|sonia|jenny|aria|zira|samantha|karen|moira|tessa/i
                                              : /male|ryan|guy|david|christopher|george|mark/i;
          const oppose = _gender === 'female' ? /male|ryan|guy|david|christopher|george|mark/i
                                              : /female|sonia|jenny|aria|zira|samantha|karen|moira|tessa/i;
          const all = this._voices.concat(speechSynthesis.getVoices());
          const match = all.find(x => x.lang && x.lang.toLowerCase().startsWith('en')
            && prefer.test(x.name || '') && !oppose.test(x.name || ''));
          if (match) v = match;
        }
        if (v) u.voice = v;
        // utterance 语言标记跟随实际选中的音色：系统可能只有 en-GB 或只有 en-US 音色，
        // 与其强行写死 en-US/en-GB，不如以真实 voice 的 lang 为准，避免标记与音色不符。
        if (v && v.lang) u.lang = v.lang;
        // 全局持有 utterance：局部变量被 GC 时 Chrome 会丢 onend / 不发声
        window._ttsUtterance = u;
        u.onend = () => { if (window._ttsUtterance === u) window._ttsUtterance = null; if (cb) cb(); };
        u.onerror = () => {
          if (window._ttsUtterance === u) window._ttsUtterance = null;
          // 本机语音引擎出错（部分安卓机型缺 TTS 引擎）：网络可用时再试一次网络
          if (TTS_NET.usable() && ttsEngine !== 'system') {
            this.speakNetworkOnce(text, lang, cb, _G, true, voiceId);
          } else {
            toast('本机语音引擎不可用，请检查网络后重试');
            if (cb) cb();
          }
        };
        // cancel() 后让出一帧再 speak，避开 Chrome 的 cancel/speak 竞态；
        // 序号检查保证被更新的发音取代时不会抢播
        const mySeq = this._seq;
        setTimeout(function () {
          if (mySeq !== TTS._seq) return;
          try { speechSynthesis.speak(u); } catch (e) { if (cb) cb(); }
        }, 0);
      } catch (e) { if (cb) cb(); }
    },
    // 网络链路：讯飞 → Edge → 降级本机发音（silent=true 时不再提示，避免重复打扰）
    speakNetworkOnce(text, lang, cb, G, silent, voiceId) {
      // 分角色朗读时 voiceId 覆盖设置页发音人；缓存键包含发音人，避免男女声互相命中
      const voice = voiceId || (lang === 'zh-CN' ? zhVoice : enVoice);
      // 必须用兜底后的 voice：voiceId 为 null 时（绝大多数日常朗读）设置页发音人仍在 voice 里，
      // 若传 voiceId 会得到 null，Edge 降级链路固定落回默认 Sonia 女声，男声/童声设置失效。
      const edgeVoice = edgeVoiceFor(voice);
      // 多音词（如 live=/lɪv/ 居住）：单独读或句中都易被 TTS 读成 /laɪv/（现场的）。
      // 用 Edge SSML <phoneme> 强制音标；讯飞不支持音标，故多音词一律直接走 Edge。
      // 缓存 key 加 homo 前缀，避免命中之前误读音频，也不污染普通发音缓存。
      const ipa = (lang === 'en-US') ? homographIpa(text) : null;
      const needLive = !ipa && sentenceNeedLiveIpa(text, lang);
      const key = (ipa || needLive) ? ('homo|' + speechRate + '|' + voice + '|' + text + '|' + (ipa || 'live')) : ttsCacheKey(text, lang, voice);
      const cached = ttsCacheGet(key);
      if (cached) { playAudioBlob(cached, cb); return; }
      const toSystem = G(() => {
        TTS_NET.onFail();
        if (!silent) TTS_NET.notifyFallback();
        TTS.speakSystem(text, lang, cb, G, voiceId);
      });
      const okNode = G((blob) => {
        if (!blob || (blob.size != null && blob.size === 0)) { TTS_NET.onFail(); toSystem(); return; }
        TTS_NET.onOk(); ttsCacheSet(key, blob); playAudioBlob(blob, cb);
      });
      if (ipa || needLive) {
        EdgeTTS.synthesize(text, lang, okNode, G((e2) => {
          console.warn('多音词音标发音失败，降级本机发音', e2);
          toSystem();
        }), edgeVoice, ipa, false, needLive);
        return;
      }
      XFYunTTS.synth(text, lang, okNode, G(() => {
        EdgeTTS.synthesize(text, lang, okNode, G((e2) => {
          console.warn('网络发音失败，降级本机发音', e2);
          toSystem();
        }), edgeVoice);
      }), voice);
    },
    speakNetwork(text, lang, onEnd, G, voiceId) { this.speakNetworkOnce(text, lang, onEnd, G, false, voiceId); },
    // 整篇朗读：单句播放句柄（可暂停/继续），供 LessonReader 使用
    speakSentence(text, lang, opts, G) {
      opts = opts || {};
      lang = lang || 'en-US';
      text = expandAbbrev(text, lang);  // Ms/Mr/Mrs 等缩写展开为正确读音（仅发音，不影响显示）
      const handle = { kind: 'none', el: null, pause: null, resume: null, stop: null };
      const useNet = this.useNetwork(lang);
      const voiceId = opts.voiceId || null;
      const goSystem = () => {
        handle.kind = 'system';
        handle.pause = () => { try { speechSynthesis.pause(); } catch (e) {} };
        handle.resume = () => { try { speechSynthesis.resume(); } catch (e) {} };
        handle.stop = () => { try { speechSynthesis.cancel(); } catch (e) {} };
        TTS.speakSystem(text, lang, opts.onEnd, G, voiceId);
      };
      // 网络合成 + 内存缓存：预生成缺失（如运行时拼装的短文）时走这条链路，
      // 合成结果进 _ttsCache（LRU 200），同一句再读无需联网；彻底失败才掉本机语音。
      // 抽取成函数供 preAudio 失败回调复用，保证「本地→网络缓存→本机」三级回退一致。
      const _G = G || ((f) => f);
      const goNetwork = () => {
        if (!useNet) { goSystem(); return; }
        this.synthOnce(text, lang, _G((blob) => {
          if (blob) {
            // 网络音频被自动播放策略拦截时，降级到系统语音（speechSynthesis 不受 autoplay 限制），
            // 避免「后面每句都无声但快速跳完」的静默循环。
            const audio = playAudioBlobEx(blob, opts.onEnd, () => { goSystem(); });
            handle.kind = 'audio';
            handle.el = audio;
            handle.pause = () => { try { audio.pause(); } catch (e) {} };
            handle.resume = () => { try { audio.playbackRate = audioPlaybackRate(); const p = audio.play(); if (p && p.catch) p.catch(() => {}); } catch (e) {} };
            handle.stop = () => { try { audio.pause(); } catch (e) {} };
            opts.onReady && opts.onReady(audio);
          } else {
            TTS_NET.onFail();
            goSystem();
          }
        }), opts.human, voiceId);
      };
      // P0：预生成音频优先。文件不存在/加载失败时回退网络合成（含内存缓存）→ 本机。
      const preUrl = opts.preAudio === false ? null : preAudioUrl(text, lang, voiceId, !!opts.human);
      if (preUrl) {
        const preEl = playPreAudio(preUrl, opts.onEnd, _G(goNetwork));
        if (preEl) {
          handle.kind = 'preaudio';
          handle.el = preEl;
          handle.pause = () => { try { preEl.pause(); } catch (e) {} };
          handle.resume = () => {
            try { preEl.playbackRate = 1; const p = preEl.play(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
          };
          handle.stop = () => { try { preEl.pause(); } catch (e) {} };
          if (opts.onReady) opts.onReady(preEl);
          return handle;
        }
      }
      goNetwork();
      return handle;
    },
    // 音标发音（自然拼读）：网络走 Edge SSML <phoneme>，本机模式读代表词；
    // 发音人 / 语速 / 引擎全部沿用设置，和系统其它发音保持一致
    speakPhoneme(ipaCore, fallbackText, lang, onEnd, silent) {
      lang = lang || 'en-US';
      const word = String(fallbackText || '').trim();
      if (!this.useNetwork(lang) || !word) { this.speakSystem(word || ipaCore, lang, onEnd); return; }
      const key = 'ipa|' + enVoice + '|' + speechRate + '|' + lang + '|' + ipaCore;
      const cached = ttsCacheGet(key);
      if (cached) { playAudioBlob(cached, onEnd); return; }
      const self = this;
      EdgeTTS.synthesize(word, lang, (blob) => {
        if (!blob || (blob.size != null && blob.size === 0)) { TTS_NET.onFail(); self.speakSystem(word, lang, onEnd); return; }
        TTS_NET.onOk(); ttsCacheSet(key, blob); playAudioBlob(blob, onEnd);
      }, () => {
        // Edge 读不了这个音标时：退回代表词（仍走设置里的语速/发音人）
        TTS_NET.onFail();
        if (!silent) TTS_NET.notifyFallback();
        self.speakSystem(word, lang, onEnd);
      // Edge 的 voiceOverride 要的是 Edge 音色名（en-GB-xxx），enVoice 是设置页 id，
      // 直接传会让 SSML 的 <voice name='catherine'> 非法，音标合成必失败并静默降级本机。
      }, edgeVoiceFor(enVoice), ipaCore);
    },
    // 真人节奏：按句末标点判定句型，返回 {pitchAdj, speedAdj}，供讯飞引擎做语调/语速微调。
    // 疑问句升调、感叹句加重稍慢、陈述句轻微自然起伏，制造明显可感知的语调差异。
    humanProsody(text, lang) {
      if (lang !== 'en-US') return { pitchAdj: 0, speedAdj: 0 };
      const t = String(text || '').trim();
      const last = t.slice(-1);
      // 幅度收敛：pitch 偏离 50 过远会让讯飞合成带金属电音，语调起伏靠 Edge contour 实现更自然
      if (last === '?') return { pitchAdj: 7, speedAdj: -1 };        // 疑问句：升调
      if (last === '!') return { pitchAdj: 5, speedAdj: -2 };        // 感叹句：加重、稍慢强调
      if (last === '.' || last === ',' || last === ';' || last === ':') return { pitchAdj: 2, speedAdj: 0 }; // 陈述：轻微起伏
      return { pitchAdj: 1, speedAdj: 0 };
    },
    // 只合成、不播放（返回 blob 或 null）
    synthOnce(text, lang, cb, human, voiceId) {
      const voice = voiceId || (lang === 'zh-CN' ? zhVoice : enVoice);
      // 必须用兜底后的 voice：voiceId 为 null 时（绝大多数日常朗读）设置页发音人仍在 voice 里，
      // 若传 voiceId 会得到 null，Edge 降级链路固定落回默认 Sonia 女声，男声/童声设置失效。
      const edgeVoice = edgeVoiceFor(voice);
      const needLive = sentenceNeedLiveIpa(text, lang);
      const key = (needLive ? 'homo|' + speechRate + '|' + voice + '|' + text + '|live' : ttsCacheKey(text, lang, voice)) + (human ? '|human' : '');
      const cached = ttsCacheGet(key);
      if (cached) { cb(cached); return; }
      const pros = human ? this.humanProsody(text, lang) : { pitchAdj: 0, speedAdj: 0 };
      const fallbackVoice = lang === 'zh-CN' ? 'xiaoyan' : 'catherine';  // 角色音色异常时的通用兜底发音人
      // 合成返回空 blob 不能算成功（否则缓存空音频、播放静音）：继续尝试下一引擎。
      // 注意：曾在此直接 cb(null)，导致讯飞偶发空音频时跳过 Edge 直接落系统语音；
      // 移动端 WebView 系统语音常有对象但无声，表现就是「这一句没声音」。
      const ok = (blob, next) => {
        if (!blob || (blob.size != null && blob.size === 0)) { TTS_NET.onFail(); if (next) next(); else cb(null); return; }
        TTS_NET.onOk(); ttsCacheSet(key, blob); cb(blob);
      };
      const edge = (onFail) => EdgeTTS.synthesize(text, lang, (b) => ok(b, onFail), () => {
        TTS_NET.onFail();
        if (onFail) onFail(); else cb(null);
      }, edgeVoice, undefined, human, needLive);
      if (needLive) { edge(null); return; }  // 讯飞不支持音标，多音词句子直接走 Edge
      // 讯飞 → Edge → 用通用发音人重试讯飞一次 → 放弃（由调用方降级系统语音）
      XFYunTTS.synth(text, lang, (b) => ok(b, () => edge(() => {
        XFYunTTS.synth(text, lang, (b2) => ok(b2, null), () => { TTS_NET.onFail(); cb(null); }, fallbackVoice, pros.pitchAdj, pros.speedAdj);
      })), () => edge(() => {
        XFYunTTS.synth(text, lang, (b2) => ok(b2, null), () => { TTS_NET.onFail(); cb(null); }, fallbackVoice, pros.pitchAdj, pros.speedAdj);
      }), voice, pros.pitchAdj, pros.speedAdj);
    },
    // 预合成（不播放）：整篇朗读时提前把下一句缓存好，弱网下也能连贯地播下去
    prefetch(text, lang, human, voiceId) {
      if (!text || !this.useNetwork(lang)) return;
      lang = lang || 'en-US';
      text = expandAbbrev(text, lang);  // 与 speakSentence 展开保持一致，否则缓存 key 不一致导致预合成白做
      const voice = voiceId || (lang === 'zh-CN' ? zhVoice : enVoice);
      // 必须用兜底后的 voice：voiceId 为 null 时（绝大多数日常朗读）设置页发音人仍在 voice 里，
      // 若传 voiceId 会得到 null，Edge 降级链路固定落回默认 Sonia 女声，男声/童声设置失效。
      const edgeVoice = edgeVoiceFor(voice);
      const needLive = sentenceNeedLiveIpa(text, lang);
      const key = (needLive ? 'homo|' + speechRate + '|' + voice + '|' + text + '|live' : ttsCacheKey(text, lang, voice)) + (human ? '|human' : '');
      warmPreAudio(preAudioUrl(text, lang, voiceId, !!human));
      if (_ttsCache.has(key)) return;
      const pros = human ? this.humanProsody(text, lang) : { pitchAdj: 0, speedAdj: 0 };
      const ok = (blob) => {
        if (!blob || (blob.size != null && blob.size === 0)) { TTS_NET.onFail(); return; }
        TTS_NET.onOk(); ttsCacheSet(key, blob);
      };
      if (needLive) { EdgeTTS.synthesize(text, lang, ok, () => { TTS_NET.onFail(); }, edgeVoice, undefined, human, needLive); return; }
      XFYunTTS.synth(text, lang, ok, () => {
        EdgeTTS.synthesize(text, lang, ok, () => { TTS_NET.onFail(); }, edgeVoice, undefined, human);
      }, voice, pros.pitchAdj, pros.speedAdj);
    }
  };

// ========== 兼容旧版遗留视图按钮（消除 ReferenceError）==========
// view-lesson-detail / result-overlay 是早期静态视图，新版已改用 view-learn 动态渲染；
// 但 DOM 与 onclick 仍保留（含 SW 旧缓存页面），这里补齐全局实现，
// 避免残留按钮被点到时抛 "xxx is not defined"。
function speakCurrentLesson() {
  try { LessonReader.toggle(); } catch (e) { toast('请先进入课文学习'); }
}
function nextQuestion() {
  var ov = document.getElementById('result-overlay');
  if (ov) ov.style.display = 'none';
  try { nextQuizQuestion(); } catch (e) {}
}
function esc(s) { return String(s).replace(/'/g, "\\'"); }

  // ========== KET 跟读（复用全局 _ra 状态机）==========
  function raToggleKet(btnEl, text) {
    // 仅拼读按钮带 data-scope/data-key，用于评分落库；其余模块（KET/语法/小托福/短文）不带，不落库
    _raCtx = (btnEl && btnEl.dataset && btnEl.dataset.scope && btnEl.dataset.key)
      ? { scope: btnEl.dataset.scope, key: btnEl.dataset.key } : null;
    if (_raState === 'recording' && _ra && _ra.state === 'recording') { raStopRecordingKet(); return; }
    if (_raState === 'playing') { raReset(); return; }
    raStartRecordingKet(btnEl, text);
  }

  function raStartRecordingKet(btnEl, text) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      toast('您的浏览器不支持麦克风录音');
      return;
    }
    _raState = 'recording';
    _raChunks = [];
    const card = btnEl.closest('.word-detail-card');
    if (btnEl) {
      btnEl.textContent = '🔴 点击结束录音';
      btnEl.className = 'ra-btn ra-recording';
    }
    if (card) card.style.boxShadow = '0 0 0 3px #d32f2f';
    navigator.mediaDevices.getUserMedia({ audio: true, video: false })
      .then(function(stream) {
        _ra = new MediaRecorder(stream, { mimeType: 'audio/webm' });
        _ra.ondataavailable = function(e) { if (e.data.size > 0) _raChunks.push(e.data); };
        _ra.onstop = function() {
          stream.getTracks().forEach(function(t) { t.stop(); });
          raEndAnalysis();
          XFYunASR.recognize(new Blob(_raChunks, { type: 'audio/webm' }), raSetRecognized);
          raPlayBackKet(btnEl, card);
        };
        _ra.start();
        raBeginAnalysis(stream, text, function() { raStopRecordingKet(); });
      })
      .catch(function(err) {
        toast('麦克风权限被拒绝');
        raReset();
        if (card) card.style.boxShadow = '';
      });
  }

  function raStopRecordingKet() {
    if (_ra && _ra.state === 'recording') { _ra.stop(); }
  }

  function raPlayBackKet(btnEl, card) {
    if (_raChunks.length === 0) {
      toast('未检测到录音');
      raReset();
      if (card) card.style.boxShadow = '';
      return;
    }
    _raState = 'playing';
    var blob = new Blob(_raChunks, { type: 'audio/webm' });
    var url = URL.createObjectURL(blob);
    stopAllAudio();
    var audio = new Audio();
    window._activeAudio = audio;
    audio.src = url;
    if (btnEl) {
      btnEl.textContent = '▶ 回放中...';
      btnEl.className = 'ra-btn ra-playing';
    }
    audio.onended = function() {
      if (window._activeAudio === audio) window._activeAudio = null;
      URL.revokeObjectURL(url);
      const result = Points.earn('word_record');
      if (result.success) {
        showPointsToast(result.points, Points.getMessage('word_record'));
        updatePointsDisplay();
      }
      raShowScore();
      toast('跟读完成！');
      raReset();
      if (card) card.style.boxShadow = '';
    };
    audio.play().catch(function() {
      toast('回放失败');
      raReset();
      if (card) card.style.boxShadow = '';
    });
  }

  function speakWord(word) {
    if (!word) { toast("没有可发音的内容"); return; }
    TTS.speak(word, 'en-US');
  }

  function speakAll(word, chinese, exampleEn, exampleCn) {
    // 朗读顺序：单词 -> 中文 -> 英文例句 -> 例句中文（callback 链驱动，播完一段再播下一段）
    const parts = [
      { text: word,       lang: 'en-US' },
      { text: chinese,    lang: 'zh-CN' },
      { text: exampleEn,  lang: 'en-US' },
      { text: exampleCn,  lang: 'zh-CN' },
    ].filter(p => p.text);
    if (parts.length === 0) return;
    let idx = 0;
    const speakNext = () => {
      if (idx >= parts.length) return;
      const p = parts[idx++];
      TTS.speak(p.text, p.lang, speakNext);
    };
    speakNext();
  }

  // 提前加载 voices（某些浏览器需要）
  if (window.speechSynthesis) {
    speechSynthesis.onvoiceschanged = () => speechSynthesis.getVoices();
    speechSynthesis.getVoices();
  }
  TTS.init();

  // 发音引擎 / 英文发音设置项已移除：日常朗读优先播预生成真人音，这两项
  // 实际只在旧版试听里生效，对学习无影响。ttsEngine / enVoice / zhVoice 三个
  // 变量保留默认值与合法性校验，TTS 链路（useNetwork、降级兜底、中文朗读）仍依赖。
  function initVoiceSelects() {
    if (!VOICE_OPTIONS.en.some(function(o) { return o.id === enVoice; })) { enVoice = 'catherine'; try { localStorage.setItem('en_voice', enVoice); } catch (e) {} }
    if (!VOICE_OPTIONS.zh.some(function(o) { return o.id === zhVoice; })) { zhVoice = 'xiaoyan'; try { localStorage.setItem('zh_voice', zhVoice); } catch (e) {} }
    if (['auto', 'system', 'network'].indexOf(ttsEngine) < 0) { ttsEngine = 'auto'; try { localStorage.setItem('tts_engine', ttsEngine); } catch (e) {} }
  }
  initVoiceSelects();

  // ========== 朗读速度设置 ==========
  function setSpeechRate(v) {
    const before = speechRate;
    speechRate = normalizeSpeechRate(v);
    try { localStorage.setItem('speech_rate', String(speechRate)); } catch (e) {}
    const sel = document.getElementById('speech-rate-select');
    if (sel) sel.value = String(speechRate);
    // 切换即时生效：整篇朗读进行中时，当前句按新语速重读
    if (before !== speechRate) {
      try {
        if (typeof LessonReader !== 'undefined' && LessonReader && LessonReader.state === 'playing') {
          LessonReader.playCurrent();
        }
      } catch (e) {}
    }
  }
  function initSpeechRateSelect() {
    const sel = document.getElementById('speech-rate-select');
    if (!sel) return;
    sel.innerHTML = SPEECH_RATE_OPTIONS.map(function(o) {
      return '<option value="' + o.value + '"' + (parseFloat(o.value) === speechRate ? ' selected' : '') + '>' + o.label + '</option>';
    }).join('');
  }
  function previewSpeechRate() {
    stopAllAudio();
    // 试听句不在预生成语料里，走网络 TTS 合成（会沿用当前语速与音色设置）。
    TTS.speak('Hello! How are you today?', 'en-US');
  }
  initSpeechRateSelect();

  // ========== P3 优化：大字模式 ==========
  let bigFontOn = localStorage.getItem('big_font') === '1';

  function toggleBigFont() {
    bigFontOn = !bigFontOn;
    try { localStorage.setItem('big_font', bigFontOn ? '1' : '0'); } catch (e) {}
    applyBigFont();
  }
  function applyBigFont() {
    if (bigFontOn) document.body.classList.add('big-font');
    else document.body.classList.remove('big-font');
    const el = document.getElementById('bigfont-toggle');
    if (el) {
      el.textContent = bigFontOn ? '已开启' : '已关闭';
      if (bigFontOn) el.classList.add('on'); else el.classList.remove('on');
    }
  }

  // ========== 账号与云同步页 ==========
  let loginReturnView = 'home';
  let loginReturnTitle = null;
  function openLogin() {
    // 点击头像一律在当前 App / 页面内打开「账号与云同步」页，不再自动跳到外部浏览器。
    // 旧逻辑：非云站点域名（GitHub Pages、以及从主屏打开的 PWA 因 origin 不带 sharecode 被判为非云域名）
    // 会用 location.href 跳到云站点，导致 PWA 被系统 Safari 接管、地址栏透出；同时两个域名各自维护
    // 独立的 localStorage，跳过去后读到另一份缓存数据（头像/积分不一致）。
    // 现在：无论当前域名是否支持云登录，都只做 switchView('login')，不导航、不换 origin。
    // 若当前域名不支持云登录，登录页内已有「前往云同步入口」引导，由用户自主决定，不再强制跳出。
    if (currentView && currentView !== 'login') {
      loginReturnView = currentView;
      const _t = document.getElementById('topbar-title');
      loginReturnTitle = _t ? _t.textContent : null;
    }
    switchView('login');
    try { if (window.CloudSync) CloudSync.render(); } catch (e) {}
  }
  function closeLogin() {
    switchView(loginReturnView || 'home');
    if (loginReturnTitle) {
      document.getElementById('topbar-title').textContent = loginReturnTitle;
      loginReturnTitle = null;
    }
  }

  // ========== 设置页 ==========
  let settingsReturnView = 'home';
  // 进入设置前的页面上下文：记录顶层视图 + 顶栏标题（子页面如课文详情/单词详情/积分页会被 switchView 重置为默认标题）
  let settingsReturnTitle = null;
  function openSettings() {
    if (currentView && currentView !== 'settings') {
      settingsReturnView = currentView;
      const _t = document.getElementById('topbar-title');
      settingsReturnTitle = _t ? _t.textContent : null;
    }
    // 消消乐进行中先进设置：暂停计时，返回时由 restoreMatchView 恢复
    if (learnMode === 'match' && typeof Match !== 'undefined' && Match.stopTimer && !Match.finished) Match.stopTimer();
    switchView('settings');
    refreshSettingsInfo();
  }
  function closeSettings() {
    switchView(settingsReturnView || 'home');
    // 站内子页面（课文详情 / 单词详情 / 积分页等）返回时，恢复进入设置前的准确标题
    if (settingsReturnTitle) {
      document.getElementById('topbar-title').textContent = settingsReturnTitle;
      settingsReturnTitle = null;
    }
  }

  // ========== 学习报告页 ==========
  // 进入报告前的页面上下文（与设置页逻辑一致：记录顶层视图 + 顶栏标题）
  let reportReturnView = 'home';
  let reportReturnTitle = null;
  // 当前报告模块：lesson | ket | toefl | phonics
  let reportModule = 'lesson';
  function openReport() {
    if (currentView && currentView !== 'report') {
      reportReturnView = currentView;
      const _t = document.getElementById('topbar-title');
      reportReturnTitle = _t ? _t.textContent : null;
    }
    // 每次进入报告默认展示「全部」年级，避免上次选中的年级跨次残留串扰
    reportSelectedGrade = null;
    // 根据来源视图自动定位报告模块
    // 外部模块（KET/小托福/拼读）的单词学习页复用课文 learn 视图，
    // 此时 currentView 为 'learn'，需用 clExtCtx.view 定位真实来源模块。
    // 仅当确实停留在学习页(currentView==='learn')时才采用 clExtCtx.view，
    // 避免用户经底部导航跳离学习页后 clExtCtx 残留导致报告模块误判。
    const srcRaw = (currentView === 'learn' && clExtCtx && clExtCtx.view) || (currentView === 'pk' && typeof PK !== 'undefined' && PK.state && PK.state.view) || reportReturnView || currentView;
    // KET 词汇测验与小托福词汇测验共用 ket-quiz 视图，必须按 _ketQuizReturnView 还原真实来源模块，
    // 否则小托福测验页点报告会被错判为 KET（与 navModuleForView 的分流口径一致）。
    const src = srcRaw === 'ket-quiz' ? (window._ketQuizReturnView === 'toefl' ? 'toefl' : 'ket') : srcRaw;
    if (src === 'ket') reportModule = 'ket';
    else if (src === 'toefl') reportModule = 'toefl';
    else if (src === 'phonics') reportModule = 'phonics';
    else reportModule = 'lesson';
    // 消消乐进行中先看报告：暂停计时，返回时由 restoreMatchView 恢复
    if (learnMode === 'match' && typeof Match !== 'undefined' && Match.stopTimer && !Match.finished) Match.stopTimer();
    // 不要在此再调 renderReport()：switchView('report') 内部已统一调用，重复调用会二次请求 API 并重建 DOM
    switchView('report');
  }
  function closeReport() {
    switchView(reportReturnView || 'home');
    // 站内子页面返回时，恢复进入报告前的准确标题
    if (reportReturnTitle) {
      document.getElementById('topbar-title').textContent = reportReturnTitle;
      reportReturnTitle = null;
    }
  }
  function refreshSettingsInfo() {
    const rateSel = document.getElementById('speech-rate-select');
    if (rateSel) rateSel.value = String(speechRate);
    applyBigFont();
    refreshAppVersion();
  }
  // 应用版本：以 sw.js 的缓存版本为准。页面加载时预取一次并缓存在内存，
  // 进入设置页同步渲染缓存值，避免每次进入都先从写死的旧版本号「跳一下」到最新版本。
  let _cachedAppVersion = '';
  function loadAppVersion() {
    // 第一真相：页面内嵌 meta（随 HTML 一起到达，不受 SW/HTTP 缓存与 403 影响）。
    var meta = document.querySelector('meta[name="app-version"]');
    var embedded = meta ? (meta.getAttribute('content') || '').trim() : '';
    if (embedded) {
      _cachedAppVersion = embedded;
      applyAppVersion();
      return;
    }
    // 兜底：仅当老页面没有内嵌 meta 时才 fetch sw.js，并透传 sharecode 避免官方站点 403。
    try {
      var swUrl = 'sw.js?_v=' + Date.now();
      var sc = new URLSearchParams(location.search).get('sharecode');
      if (sc) swUrl += '&sharecode=' + encodeURIComponent(sc);
      fetch(swUrl, { cache: 'no-store' })
        .then(function (r) { return r.ok ? r.text() : ''; })
        .then(function (txt) {
          const m = txt && txt.match(/english-app-v(\d+)/);
          _cachedAppVersion = m ? ('v' + m[1]) : '';
          applyAppVersion();
        })
        .catch(function () {});
    } catch (e) {}
  }
  function applyAppVersion() {
    const vEl = document.getElementById('settings-version');
    if (vEl) vEl.textContent = _cachedAppVersion || '…';
  }
  function refreshAppVersion() {
    // 仅同步渲染已缓存的版本；不再每次进入都异步 fetch 造成跳变。
    applyAppVersion();
  }
  function clearAppCache() {
    toast('正在更新到最新版本…');
    var jobs = [];
    try {
      if ('serviceWorker' in navigator && navigator.serviceWorker.getRegistrations) {
        jobs.push(navigator.serviceWorker.getRegistrations().then(function (regs) {
          return Promise.all(regs.map(function (r) { return r.unregister(); }));
        }).catch(function () {}));
      }
      if (window.caches && caches.keys) {
        jobs.push(caches.keys().then(function (keys) {
          return Promise.all(keys.filter(function (k) { return k.indexOf('english-app-') === 0; }).map(function (k) { return caches.delete(k); }));
        }).catch(function () {}));
      }
      try { localStorage.removeItem('__app_ver'); } catch (e) {}
    } catch (e) {}
    var u = new URL(location.href);
    u.searchParams.set('_v', 'v364');
    var target = u.toString();
    var done = false;
    function go() { if (done) return; done = true; location.replace(target); }
    Promise.all(jobs).then(go);
    setTimeout(go, 800);
  }

  // ========== API 请求 ==========
  // 静态内容 GET 结果内存缓存：同一 path 二次进入直接返回，避免重复请求。
  // 进度/掌握状态类接口随答题实时变化，不缓存，保证数据新鲜。
  var API_CACHE = {};
  var API_NO_CACHE = /\/progress\/|\/word-status\//;
  function clearApiCache() { API_CACHE = {}; }
  async function apiGET(path, opts) {
    var useCache = !API_NO_CACHE.test(path);
    if (opts && opts.refresh) delete API_CACHE[path];
    if (useCache && Object.prototype.hasOwnProperty.call(API_CACHE, path)) {
      return JSON.parse(JSON.stringify(API_CACHE[path]));
    }
    const res = await fetch(API + path);
    if (!res.ok) throw new Error(`API 错误: ${res.status}`);
    const data = await res.json();
    if (useCache) API_CACHE[path] = data;
    return data;
  }
  async function apiPOST(path, body) {
    const res = await fetch(API + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    if (!res.ok) throw new Error(`API 错误: ${res.status}`);
    return res.json();
  }

  // ========== 错词本 + 自动复习 ==========
  let allWordsCache = null;
  let rvOrder = [];
  let rvIdx = 0;
  let rvAnswers = {}; // { [单词id]: { correct } } —— 去重映射，回退重答只按最终答案计一次

  async function getAllWords() {
    if (allWordsCache) return allWordsCache;
    try {
      const data = await apiGET('/api/words');
      allWordsCache = data.words || [];
    } catch (e) { allWordsCache = []; }
    return allWordsCache;
  }

  const Review = {
    todayStr() { return new Date().toISOString().split('T')[0]; },
    todayPlus(n) {
      const d = new Date();
      d.setDate(d.getDate() + n);
      return d.toISOString().split('T')[0];
    },
    getData() {
      try { return JSON.parse(localStorage.getItem('review_' + USER_ID) || '{}'); }
      catch (e) { return {}; }
    },
    saveData(d) { localStorage.setItem('review_' + USER_ID, JSON.stringify(d)); },
    add(wordId) {
      if (!wordId && wordId !== 0) return;
      const d = this.getData();
      if (!d[wordId]) {
        d[wordId] = { wrongCount: 1, box: 1, interval: 1, nextReview: this.todayPlus(1) };
      } else {
        d[wordId].wrongCount++;
        d[wordId].box = 1;
        d[wordId].interval = 1;
        d[wordId].nextReview = this.todayPlus(1);
      }
      this.saveData(d);
      this.refreshEntry();
    },
    correct(wordId) {
      const d = this.getData();
      const r = d[wordId];
      if (!r) return;
      r.box++;
      const intervals = [1, 2, 4, 7, 15];
      r.interval = intervals[Math.min(r.box - 1, 4)];
      if (r.box >= 5) {
        delete d[wordId];
      } else {
        r.nextReview = this.todayPlus(r.interval);
      }
      this.saveData(d);
      this.refreshEntry();
    },
    wrong(wordId) {
      const d = this.getData();
      const r = d[wordId];
      if (!r) return;
      r.wrongCount++;
      r.box = 1;
      r.interval = 1;
      r.nextReview = this.todayPlus(1);
      this.saveData(d);
      this.refreshEntry();
    },
    count() { return Object.keys(this.getData()).length; },
    all() { return Object.keys(this.getData()); },
    // 当前年级的错词 id（用词表把 wordId → grade 映射后过滤）；词表未加载时返回 null
    // 错词本不限制复习时间：只要进过错词本就算，不按 nextReview 到期过滤
    idsForGrade(grade) {
      if (!Array.isArray(allWordsCache)) return null;
      const self = this;
      const d = self.getData();
      return Object.keys(d).filter(function (id) {
        const w = allWordsCache.find(function (x) { return String(x.id) === String(id); });
        return w && (!grade || w.grade === grade);
      });
    },
    refreshEntry() {
      const el = document.getElementById('review-entry');
      if (!el) return;
      // 词表未加载：先加载再刷新，确保按年级准确过滤
      if (!Array.isArray(allWordsCache)) {
        getAllWords().then(function () { Review.refreshEntry(); });
        return;
      }
      const grade = currentGrade || '';
      const ids = this.idsForGrade(grade);
      const totalN = ids === null ? this.count() : ids.length;
      if (totalN === 0) { el.style.display = 'none'; return; }
      el.style.display = 'flex';
      const badge = document.getElementById('review-entry-badge');
      if (badge) badge.textContent = '待复习 ' + totalN + ' 个';
    }
  };

  function openReview() {
    // 复习「当前年级」全部错词，不限制复习时间
    const grade = currentGrade || '';
    const inGrade = Review.idsForGrade(grade);
    const ids = inGrade === null ? Review.all() : inGrade;
    if (ids.length === 0) {
      toast('当前年级错词本是空的，先去学习吧！');
      return;
    }
    getAllWords().then(function (all) {
      const words = [];
      ids.forEach(function (id) {
        const w = all.find(function (x) { return String(x.id) === String(id); });
        if (w) words.push(w);
      });
      if (words.length === 0) { toast('错词本为空'); return; }
      rvOrder = shuffle(words.map(function (w) { return w.id; }));
      rvIdx = 0;
      // 第一题不显示「上一个」按钮
      setTimeout(function () {
        const prevBtn = document.getElementById('rv-prev-btn');
        if (prevBtn) prevBtn.style.display = 'none';
      }, 0);
      rvAnswers = {};
      switchView('review');
      loadReviewQuestion();
    });
  }

  function loadReviewQuestion() {
    clearTimeout(window._rvAutoNext);
    if (rvIdx >= rvOrder.length) { showReviewSummary(); return; }
    const wordId = rvOrder[rvIdx];
    getAllWords().then(function (all) {
      const word = all.find(function (x) { return String(x.id) === String(wordId); });
      if (!word) { rvIdx++; loadReviewQuestion(); return; }
      const mode = Math.random() > 0.5 ? 'en2cn' : 'cn2en';
      const others = all.filter(function (w) { return String(w.id) !== String(wordId); });
      const disCn = pickDistractors(others, word.chinese, 'chinese', 3);
      const disEn = pickDistractors(others, word.word, 'word', 3);
      let options;
      if (mode === 'en2cn') {
        options = shuffle([
          { text: word.chinese, correct: true },
          ...disCn.map(function (d) { return { text: d.chinese, correct: false }; })
        ]);
      } else {
        options = shuffle([
          { text: word.word, correct: true },
          ...disEn.map(function (d) { return { text: d.word, correct: false }; })
        ]);
      }
      const prompt = mode === 'en2cn' ? '这个单词的中文是？' : '这个中文的英文是？';
      const question = mode === 'en2cn' ? capitalize(word.word) : word.chinese;
      const esc = function (s) { return (s || '').replace(/'/g, "\\'"); };
      if (mode === 'en2cn') setTimeout(function () { speakWord(word.word); }, 100);

      const area = document.getElementById('review-area');
      area.innerHTML = `
        <div style="text-align:center;color:#bbb;font-size:13px;margin-bottom:8px">第 ${rvIdx + 1} / ${rvOrder.length} 个错词</div>
        <div class="quiz-card">
          <div class="quiz-prompt">${prompt}</div>
          <div class="quiz-word">${question}</div>
          <div style="margin-bottom:12px">
            <button class="speak-btn" onclick="speakWord('${esc(word.word)}')">🔊 听发音</button>
          </div>
          <div style="display:flex;flex-direction:column;gap:10px;margin-top:8px">
            ${options.map(function (o, i) {
              return '<button class="choice-opt-btn" onclick="handleReviewAnswer(this, ' + i + ', ' + word.id + ", '" + mode + "')" +
                '" style="display:flex;justify-content:space-between;align-items:center;width:100%;padding:14px 16px;border:2px solid #e0e0e0;border-radius:12px;background:white;font-size:16px;cursor:pointer">' +
                '<span>' + o.text + '</span><span>' + String.fromCharCode(65 + i) + '</span></button>';
            }).join('')}
          </div>
          <div id="review-feedback" style="display:none;margin-top:16px;text-align:center;padding:14px;border-radius:12px;font-size:15px"></div>
          <button class="quiz-nav-btn" id="review-next-btn" onclick="nextReviewQuestion()" style="display:none;margin-top:12px;width:100%">下一题 ➡️</button>
        </div>
        <div style="display:flex;gap:8px;margin-top:12px">
          <button id="rv-prev-btn" class="quiz-nav-btn" style="flex:1;display:none" onclick="prevReviewQuestion()">⬅️ 上一题</button>
          <button id="rv-skip-btn" class="quiz-nav-btn" style="flex:1" onclick="reviewSkipQuestion()">⏭ 跳过</button>
        </div>
      `;
      window._rvCur = { word: word, mode: mode, options: options };
      // 切题重绘后校正视口，避免连续点跳过时题卡被顶栏遮挡
      stabilizeQuizScroll('#view-review', '#review-area .quiz-card');
    });
  }

  function handleReviewAnswer(btnEl, optIdx, wordId, mode) {
    const cur = window._rvCur;
    if (!cur) return;
    const opt = cur.options[optIdx];
    const word = cur.word;
    document.querySelectorAll('#review-area .choice-opt-btn').forEach(function (b) { b.style.pointerEvents = 'none'; });
    const feedback = document.getElementById('review-feedback');
    const nextBtn = document.getElementById('review-next-btn');
    const isCorrect = opt.correct;
    // 键用单词 id（与 rvOrder 同源）：同一题重复作答只覆盖、不追加，回退重答不会重复计数
    rvAnswers[wordId] = { correct: isCorrect };

    if (isCorrect) {
      btnEl.style.background = '#f6ffed';
      btnEl.style.borderColor = '#52c41a';
      btnEl.style.color = '#52c41a';
      feedback.style.display = 'block';
      feedback.style.background = '#f6ffed';
      feedback.style.color = '#52c41a';
      feedback.innerHTML = '<strong>✅ 正确！</strong><br>' + (mode === 'en2cn' ? capitalize(word.word) + ' = ' + word.chinese : word.chinese + ' = ' + capitalize(word.word));
      Celebrate.answerCorrect();  // 提示音乐替代语音播报「正确」
      Review.correct(wordId);
    } else {
      btnEl.style.background = '#fff2f0';
      btnEl.style.borderColor = '#ff4d4f';
      btnEl.style.color = '#ff4d4f';
      const correctText = mode === 'en2cn' ? word.chinese : word.word;
      document.querySelectorAll('#review-area .choice-opt-btn').forEach(function (b) {
        const span = b.querySelector('span:first-child');
        if (span && span.textContent.trim() === correctText) {
          b.style.background = '#f6ffed';
          b.style.borderColor = '#52c41a';
          b.style.color = '#52c41a';
        }
      });
      feedback.style.display = 'block';
      feedback.style.background = '#fff2f0';
      feedback.style.color = '#ff4d4f';
      feedback.innerHTML = '<strong>❌ 不对哦~</strong><br>正确答案：<strong>' + correctText + '</strong>';
      Celebrate.answerWrong();  // 提示音乐替代语音播报「不对」
      Review.wrong(wordId);
    }

    // 答完最后一题直接进成绩页（短暂展示答案后自动跳，无需点「完成复习」）
    nextBtn.style.display = 'none';
    clearTimeout(window._rvAutoNext);
    const autoDelay = isCorrect ? 1200 : 2800;
    window._rvAutoNext = setTimeout(function() { nextReviewQuestion(); }, autoDelay);
  }

  function nextReviewQuestion() {
    clearTimeout(window._rvAutoNext);
    rvIdx++;
    loadReviewQuestion();
    setTimeout(function () {
      const prevBtn = document.getElementById('rv-prev-btn');
      if (prevBtn) prevBtn.style.display = 'inline-flex';
    }, 0);
  }

  function prevReviewQuestion() {
    clearTimeout(window._rvAutoNext);
    if (rvIdx <= 0) return;
    rvIdx--;
    loadReviewQuestion();
    setTimeout(function () {
      const prevBtn = document.getElementById('rv-prev-btn');
      if (prevBtn) prevBtn.style.display = (rvIdx > 0 ? 'inline-flex' : 'none');
    }, 0);
  }

  function reviewSkipQuestion() {
    // 跳过不写答案映射：既不算对也不算错，不计入正确率分母；错词本仍标记为未掌握
    const cur = window._rvCur;
    if (!cur) return;
    document.querySelectorAll('#review-area .choice-opt-btn').forEach(function (b) { b.style.pointerEvents = 'none'; });
    const feedback = document.getElementById('review-feedback');
    const nextBtn = document.getElementById('review-next-btn');
    const word = cur.word;
    const correctText = cur.mode === 'en2cn' ? word.chinese : word.word;
    feedback.style.display = 'block';
    feedback.style.background = '#f6ffed';
    feedback.style.color = '#52c41a';
    feedback.innerHTML = '<strong>⏭ 已跳过</strong><br>正确答案：<strong>' + correctText + '</strong>';
    Review.wrong(word.id);
    clearTimeout(window._rvAutoNext);
    // 最后一题跳过直接进成绩页（无需点「完成复习」）
    nextBtn.style.display = 'none';
    window._rvAutoNext = setTimeout(function() { nextReviewQuestion(); }, 1200);
  }

  // ========== 测验统计（三套测验统一）：分母恒等于题目数组长度 ==========
  // questionIds: 题目 id 数组（quizOrder / cl_order / ketQuizQueue.map(q=>q.id)）
  // answerMap:   { [questionId]: { correct: boolean, ... } } —— 同一题重复作答只覆盖、不追加
  // 三态：correct(答对) / wrong(答错，有答案映射但 correct=false) / skipped(跳过，无映射)。
  // 同一题重复作答只按最终答案计一次；分母 total 恒为题目数组长度，与作答记录数无关。
  function calcQuizStats(questionIds, answerMap) {
    var ids = questionIds || [];
    var total = ids.length;
    var correct = 0, wrong = 0, skipped = 0;
    for (var i = 0; i < total; i++) {
      var ans = answerMap && answerMap[ids[i]];
      if (ans) { if (ans.correct) correct++; else wrong++; }
      else skipped++;
    }
    var answered = correct + wrong;
    return {
      total: total,
      correct: correct,
      wrong: wrong,
      skipped: skipped,
      answered: answered,
      pct: total > 0 ? Math.round(correct / total * 100) : 0,               // 兼容旧口径：正确/总题数
      accuracy: answered > 0 ? Math.round(correct / answered * 100) : null,  // 新口径：正确/已作答；无已答为 null
      completion: total > 0 ? Math.round(answered / total * 100) : 0         // 完成率：已作答/总题数
    };
  }

  // ========== 测验结算五档反馈：完成率为主轴、正确率为副轴 ==========
  // 档位序号：S=4 A=3 B=2 C=1 D=0
  // 完成率档（主轴）：100→S(4)，≥80→A(3)，≥60→B(2)，≥40→C(1)，<40→D(0)
  // 正确率档（副轴）：≥90→S(4)，≥70→A(3)，≥50→B(2)，≥30→C(1)，<30→D(0)
  // 最终档 = 两者较低者（就低原则）：完成率为主轴决定上限；错配时保守取低。
  // 全跳过时 completion=0 → 完成率档 0 → 必为 D（不看正确率，符合 D 档设计）。
  function quizFiveTier(stats) {
    var completion = stats.completion;
    var accuracy = stats.accuracy;
    var cTier = completion >= 100 ? 4 : completion >= 80 ? 3 : completion >= 60 ? 2 : completion >= 40 ? 1 : 0;
    var aTier = (accuracy == null) ? 0 : (accuracy >= 90 ? 4 : accuracy >= 70 ? 3 : accuracy >= 50 ? 2 : accuracy >= 30 ? 1 : 0);
    return Math.min(cTier, aTier);
  }

  const FIVE_TIER_MSGS = {
    4: [ // S 卓越档 · 完成率100% + 正确率≥90%
      '满分通关！你已经把这一组单词彻底拿下了。',
      '全对完成，这份专注力真的很了不起。',
      '10 题全中，看来这些单词已经是你的老朋友了。',
      '稳、准、快，这一轮你发挥得太漂亮了。',
      '全部答对，说明你的复习方法非常有效。',
      '完美收官！要不要挑战更难的一组？',
      '这一轮零失误，你的词汇量在悄悄长大。',
      '满分不是运气，是你一次次练习换来的。',
      '太厉害了！保持这个节奏，KET 稳了。',
      '全对完成，你现在可以自信地说「我会了」。'
    ],
    3: [ // A 优秀档 · 完成率≥80% + 正确率70%~89%
      '完成得不错！再巩固几个小细节就完美了。',
      '大部分都答对了，剩下的错题正是你的提分点。',
      '这一轮表现很稳，把错题再看一遍就更强了。',
      '你已经掌握了绝大部分，胜利就在眼前。',
      '答得挺好！错的那几题，下次一定能拿下。',
      '优秀完成！错题本已经帮你记好了。',
      '离满分只差一小步，再试一次吧。',
      '你的进步很明显，继续这样练下去。',
      '完成度很高，把不会的补上就是满分。',
      '这一轮很扎实，错题是最好的老师。'
    ],
    2: [ // B 进步档 · 完成率≥60% + 正确率50%~69%
      '你坚持做完了大半，这份毅力很珍贵。',
      '已经掌握一半多了，剩下的我们一起攻克。',
      '有进步！把错题再听一遍发音，会记得更牢。',
      '别急，慢慢来，每一题都是收获。',
      '你答对的每一题，都是实实在在的进步。',
      '完成度不错，试试先复习再测一次。',
      '一半以上都对了，说明方法是对的。',
      '坚持到这里已经很棒了，再来一轮？',
      '错题不可怕，它们正在帮你查漏补缺。',
      '你的努力正在积累，继续加油。'
    ],
    1: [ // C 挣扎档 · 完成率≥40% + 正确率30%~49%
      '没关系，这一组确实有点难，我们换个方式试试。',
      '先别急着测，回去看看单词释义会轻松很多。',
      '答错不代表你不会，只是还没记熟而已。',
      '我们把这一组拆成两半，一次只练 5 个。',
      '你已经完成了不少，这本身就值得肯定。',
      '试试「听发音 + 看例句」再测，效果会不一样。',
      '每个人都会遇到卡住的单词，这很正常。',
      '不用一次全对，今天比昨天多对一题就是进步。',
      '要不要先去单词学习页过一遍，再回来测？',
      '慢慢来，我们不着急，学会才是最重要的。'
    ],
    0: [ // D 重建档 · 完成率<40% 或全跳过（不看正确率）
      '今天先到这儿吧，你已经很努力了。',
      '累了就歇会儿，单词会一直等你。',
      '没关系，我们换个轻松的玩一会儿。',
      '这一组有点难，先跳过也完全没问题。',
      '想先听一遍发音吗？我陪你慢慢听。',
      '想不想先玩几局消消乐游戏？',
      '去消消乐放松一下吧，回来再练。',
      '你今天来学习，就已经很棒了。',
      '不着急，什么时候想开始都可以。',
      '我们下次从更简单的开始，好吗？'
    ]
  };
  var _lastFiveTierMsg = null;
  function fiveTierMessage(stats, subject) {
    var arr = FIVE_TIER_MSGS[quizFiveTier(stats)];
    var idx = Math.floor(Math.random() * arr.length);
    // 同档内若随机到与上一次相同，顺延一条，避免连续两次测验看到同一句
    if (arr.length > 1 && arr[idx] === _lastFiveTierMsg) idx = (idx + 1) % arr.length;
    var msg = arr[idx];
    _lastFiveTierMsg = msg;
    // 句型/语法复用单词文案，替换掉「单词」类字眼以免语义错配（词汇测验/其他测验不变）
    if (subject === 'sentence' || subject === 'grammar') {
      var noun = subject === 'sentence' ? '句型' : '语法';
      msg = msg.replace(/词汇量/g, noun + '储备').replace(/单词/g, noun).replace(/词汇/g, noun);
    }
    return msg;
  }

  // 五档 emoji 映射：与五档判定保持一致，避免「重建档文案 + 🏆」式错配
  const FIVE_TIER_EMOJI = { 4: '🏆', 3: '👏', 2: '💪', 1: '🤗', 0: '🫂' };
  function fiveTierEmoji(stats) { return FIVE_TIER_EMOJI[quizFiveTier(stats)]; }

  // ========== 测验结算提示语：按正确率分档，同档内随机一条 ==========
  const QUIZ_RESULT_MSGS = {
    // <50% 安抚、不打击，引导复习
    low: [
      '没关系，这次有点难，我们回头再多读一读单词！',
      '不用着急，先去复习，练熟之后再来挑战吧。',
      '还有不少单词比较陌生，我们慢慢巩固，不着急。',
      '这次暂时有点吃力，多听几遍发音，会越来越熟悉的。',
      '学习本来就是慢慢积累的，我们回去再复习一下。',
      '别灰心，多练习几次，你一定可以进步！',
      '我们先回到单词页，把不熟的单词记牢。',
      '一次测验说明不了什么，继续加油！'
    ],
    // 50%~79% 肯定已有收获，引导看错题
    mid: [
      '不错哦，已经掌握一半以上啦，把错题看一看！',
      '有进步！把做错的单词多读几遍，下次会更好。',
      '很棒，还差一点点就更优秀啦，重点复习错题。',
      '看得出来你认真思考了，把不会的单词巩固一下。',
      '继续加油！把错题里的单词记牢，离优秀更近一步。',
      '表现还可以，查漏补缺，下次争取更高正确率。',
      '已经拿下不少题目，把薄弱单词再熟悉一下吧。',
      '稳步前进，把错题弄懂，你会越来越厉害！'
    ],
    // 80%~89% 掌握得不错，查漏补缺
    upper: [
      '很不错哦，大部分单词都掌握了，再把错题巩固一下就更好啦！',
      '表现很棒！已经有八成把握了，把剩下的小漏洞补一补。',
      '掌握得挺扎实的，再留意几个不太熟的单词，就更稳了。',
      '进步明显！把错题里的单词再读几遍，离满分就不远啦。',
      '做得不错，基础很牢，查漏补缺后一定会更出色。',
      '已经很厉害了，再把容易混淆的单词分清楚，就完美啦。',
      '稳稳的发挥！把不会的几个记牢，下次一定更上一层楼。',
      '八成以上都答对了，真棒！错题再看一眼，就无可挑剔啦。'
    ],
    // 90%~99% 接近满分，表扬 + 轻微提醒
    high: [
      '太厉害了，大部分都会！再留意一下错题就完美啦。',
      '很棒！只差一点点满分，把这道错题再看看。',
      '表现超优秀，就差一点点，再接再厉！',
      '单词掌握得很扎实，只差一题就满分咯。',
      '非常厉害，稍微留意一下容易混淆的单词！',
      '很不错，继续保持，下次冲击满分！',
      '实力在线，就差一点点，再细心一点就完美啦。',
      '太棒啦，大部分单词都稳稳记住了！'
    ],
    // =100% 满分专属
    perfect: [
      '满分🎉！太厉害啦，一题都没有错！',
      '哇！满分通关，你真的超棒！',
      '🎉满分达成！所有单词都牢牢记住咯！',
      '完美满分！单词掌握得非常扎实！',
      '解锁满分成就！再接再厉！',
      '全部答对，你的记忆力真棒！',
      '太棒啦，拿下满分，为你点赞！',
      '满分✅，这部分内容你已经完全掌握！',
      '太稳啦，轻轻松松拿下满分！',
      '表现完美，继续保持这份认真！'
    ]
  };
  let _lastQuizResultMsg = null;
  function quizResultMessage(pct) {
    var tier = 'low';
    if (pct >= 100) tier = 'perfect';
    else if (pct >= 90) tier = 'high';
    else if (pct >= 80) tier = 'upper';
    else if (pct >= 50) tier = 'mid';
    var arr = QUIZ_RESULT_MSGS[tier];
    var idx = Math.floor(Math.random() * arr.length);
    // 同档内若随机到与上一次相同，顺延一条，避免连续两次测验看到同一句
    if (arr.length > 1 && arr[idx] === _lastQuizResultMsg) idx = (idx + 1) % arr.length;
    _lastQuizResultMsg = arr[idx];
    return arr[idx];
  }

  // ========== 单词学习结算文案：按完成率分档（跳过不算错，引导多作答） ==========
  const CHOICE_COMPLETION_MSGS = {
    full: [
      '这一轮全部完成，坚持到底就是胜利！',
      '每一题都认真作答了，为你点赞！',
      '全部答完啦，这份认真最可贵！'
    ],
    high: [
      '完成得很不错，再把剩下的题目也挑战一下吧！',
      '大部分题目都作答了，继续保持这份认真！',
      '离全部完成只差一点点，加油！'
    ],
    half: [
      '已经完成一半以上，再接再厉！',
      '过半啦，把剩下的也试着做一做吧。',
      '不错哦，继续把没做的题目补上！'
    ],
    some: [
      '还有不少题目没来得及作答，下次试着多完成几题。',
      '做过的题目很认真，下次再多挑战几题吧。',
      '跳过的不算错，下次多作答几题就更好啦。'
    ],
    none: ['这一轮还没有开始答题，回来试试吧']
  };
  function choiceCompletionMessage(completion) {
    var tier = completion >= 100 ? 'full' : completion >= 80 ? 'high' : completion >= 50 ? 'half' : completion > 0 ? 'some' : 'none';
    var arr = CHOICE_COMPLETION_MSGS[tier];
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function showReviewSummary() {
    clearTimeout(window._rvAutoNext);
    // 三态统计：与单词学习/闯关测验/词汇测验统一口径
    // 分母恒为题目数组长度；跳过不写映射，不进正确率分母；回退重答按最终答案计一次
    var stats = calcQuizStats(rvOrder, rvAnswers);
    var total = stats.total, correct = stats.correct, wrong = stats.wrong;
    var skipped = stats.skipped, answered = stats.answered;
    var completion = stats.completion;
    var noAnswer = answered === 0;
    var accuracyText = noAnswer ? '--' : (stats.accuracy + '%');
    var msgs = fiveTierMessage(stats);
    var emoji = fiveTierEmoji(stats);
    var subLine = correct + '/' + answered + ' 题正确 · 完成率 ' + completion + '%';
    var primaryBtn = noAnswer
      ? '<button class="btn btn-primary" style="width:100%" onclick="openReview()">▶ 开始复习</button>'
      : '<button class="btn btn-primary" style="width:100%" onclick="switchView(\'home\')">完成，返回首页</button>';
    const _remainIds = Review.idsForGrade(currentGrade || '');
    const remain = _remainIds === null ? Review.count() : _remainIds.length;
    const area = document.getElementById('review-area');
    area.innerHTML = '<div style="text-align:center;padding:40px 20px">' +
      '<div style="font-size:72px;margin-bottom:16px">' + emoji + '</div>' +
      '<div style="display:flex;justify-content:center;gap:32px;margin-bottom:8px">' +
        '<div><div style="font-size:36px;font-weight:800;color:#6c63ff;line-height:1.1">' + accuracyText + '</div><div style="font-size:12px;color:#999;margin-top:2px">正确率</div></div>' +
        '<div><div style="font-size:36px;font-weight:800;color:#52c41a;line-height:1.1">' + completion + '%</div><div style="font-size:12px;color:#999;margin-top:2px">完成率</div></div>' +
      '</div>' +
      '<div style="font-size:14px;color:#999;margin-bottom:16px">' + subLine + '</div>' +
      '<div style="display:flex;justify-content:center;gap:24px;font-size:13px;color:#888;margin-bottom:20px">' +
        '<span style="color:#52c41a">正确 ' + correct + '</span>' +
        '<span style="color:#ff4d4f">错误 ' + wrong + '</span>' +
        '<span style="color:#faad14">未答 ' + skipped + '</span>' +
        '<span>共 ' + total + ' 题</span>' +
      '</div>' +
      '<div style="font-size:16px;color:#555;margin-bottom:24px">' + msgs + '</div>' +
      '<div style="background:white;border-radius:16px;padding:20px;box-shadow:0 2px 12px rgba(0,0,0,.06);margin-bottom:24px">' +
        '<div style="font-size:28px;font-weight:700;color:' + (remain > 0 ? '#ff4d4f' : '#52c41a') + '">' + remain + '</div>' +
        '<div style="font-size:12px;color:#999;margin-top:4px">错词本剩余</div>' +
      '</div>' +
      primaryBtn +
      '</div>';
    if (!noAnswer) Celebrate.result(stats.accuracy);  // 全跳过不播结算音乐
    Review.refreshEntry();
  }

  // ========== 当前状态 ==========
  var currentGrade = '';  // 当前年级，如 '三年级'

  // ========== 年级选择页：加载年级列表 ==========
  async function loadGrades() {
    try {
      const data = await apiGET('/api/grades');
      const grid = document.getElementById('grade-grid');
      grid.innerHTML = '';
      // 年级图标
      const iconMap = {'三年级': '📚', '四年级': '📖', '五年级': '📕', '六年级': '🚀', '七年级': '🏅', '八年级': '🏆'};
      const descMap = {
        '三年级': '外研社三年级上册/下册',
        '四年级': '外研社四年级上册/下册',
        '五年级': '外研社五年级上册/下册',
        '六年级': '外研社六年级上册/下册',
        '七年级': '外研社七年级上册/下册',
        '八年级': '外研社八年级上册/下册'
      };
      for (const grade of data.grades) {
        const btn = document.createElement('div');
        btn.className = 'grade-btn';
        btn.innerHTML = `
          <span class="grade-icon">${iconMap[grade] || '📗'}</span>
          <span class="grade-info">
            <div class="grade-name">${grade}</div>
            <div class="grade-desc">${descMap[grade] || '外研版教材'}</div>
          </span>
          <span style="margin-left:auto;font-size:22px;color:#6c63ff;padding-left:12px">→</span>
        `;
        btn.onclick = () => openGrade(grade);
        grid.appendChild(btn);
      }
      // 年级卡渲染完成后再撤骨架，避免中间空帧
      if (window.__hideSkeleton) window.__hideSkeleton();
    } catch (e) {
      // 后端未启动，尝试本地静态数据
      if (window.__hideSkeleton) window.__hideSkeleton();
      const grid = document.getElementById('grade-grid');
      grid.innerHTML = `
        <div class="grade-btn" onclick="openGrade('三年级')">
          <span class="grade-icon">📚</span>
          <span class="grade-info">
            <div class="grade-name">三年级</div>
            <div class="grade-desc">外研社三年级上册/下册</div>
          </span>
          <span style="margin-left:auto;font-size:22px;color:#6c63ff;padding-left:12px">→</span>
        </div>
        <div class="grade-btn" onclick="openGrade('四年级')">
          <span class="grade-icon">📖</span>
          <span class="grade-info">
            <div class="grade-name">四年级</div>
            <div class="grade-desc">外研社四年级上册/下册</div>
          </span>
          <span style="margin-left:auto;font-size:22px;color:#6c63ff;padding-left:12px">→</span>
        </div>
        <div class="grade-btn" onclick="openGrade('五年级')">
          <span class="grade-icon">📕</span>
          <span class="grade-info">
            <div class="grade-name">五年级</div>
            <div class="grade-desc">外研社五年级上册/下册</div>
          </span>
          <span style="margin-left:auto;font-size:22px;color:#6c63ff;padding-left:12px">→</span>
        </div>
        <div class="grade-btn" onclick="openGrade('六年级')">
          <span class="grade-icon">🚀</span>
          <span class="grade-info">
            <div class="grade-name">六年级</div>
            <div class="grade-desc">外研社六年级上册/下册</div>
          </span>
          <span style="margin-left:auto;font-size:22px;color:#6c63ff;padding-left:12px">→</span>
        </div>
        <div class="grade-btn" onclick="openGrade('七年级')">
          <span class="grade-icon">🏅</span>
          <span class="grade-info">
            <div class="grade-name">七年级</div>
            <div class="grade-desc">外研社七年级上册/下册</div>
          </span>
          <span style="margin-left:auto;font-size:22px;color:#6c63ff;padding-left:12px">→</span>
        </div>
        <div class="grade-btn" onclick="openGrade('八年级')">
          <span class="grade-icon">🏆</span>
          <span class="grade-info">
            <div class="grade-name">八年级</div>
            <div class="grade-desc">外研社八年级上册/下册</div>
          </span>
          <span style="margin-left:auto;font-size:22px;color:#6c63ff;padding-left:12px">→</span>
        </div>
      `;
    }
  }

  // ========== 选择年级后进入首页 ==========
  function openGrade(grade) {
    currentGrade = grade;
    const gradeDisplay2 = document.getElementById('grade-display');
    if (gradeDisplay2) gradeDisplay2.textContent = grade;
    // 顶栏不再显示年级标签，仅更新文本备用
    switchView('home');
    loadModules();
  }

  // ========== 返回年级选择页 ==========
  function backToGrade() {
    currentGrade = '';
    switchView('grade');
  }

  // ========== 首页：加载模块（按年级过滤） ==========
  async function loadModules(grade) {
    const targetGrade = grade || currentGrade;
    try {
      const url = targetGrade ? `/api/modules?grade=${encodeURIComponent(targetGrade)}` : '/api/modules';
      const data = await apiGET(url);
      const progressData = await apiGET(`/api/progress/${USER_ID}`);
      Review.refreshEntry();
      updateContinueEntry();
      const grid = document.getElementById("module-grid");
      grid.innerHTML = "";
      for (const m of data) {
        // 统一用 grade 字段（返回结构为 {module, grade, count}）
        const gradeKey = m.grade || targetGrade || '';
        const progKey = `${gradeKey}/${m.module}`;
        const prog = progressData[progKey] || { total: m.count, learned: 0, mastered: 0, percent: 0 };
        const pct = prog.learned > 0 ? Math.round(prog.learned / prog.total * 100) : 0;
        const card = document.createElement("div");
        card.className = "module-card";
        card.innerHTML = `
          <div class="module-name">${m.lesson || m.module}</div>
          <div class="module-count">${(m.label ? m.label + ' · ' : '') + m.count + ' 个单词'}</div>
          <div class="progress-bar">
            <div class="progress-fill" style="width:${pct}%"></div>
          </div>
          <div class="progress-text">${prog.learned}/${prog.total} 已学</div>
          <div style="display:flex;justify-content:flex-end;margin-top:6px;color:#6c63ff;font-weight:700;font-size:18px">进入 →</div>
        `;
        card.onclick = () => openModule(m.module);
        grid.appendChild(card);
      }
      // 商城入口卡片：复用 module-card 样式，不新增布局体系
      const shopCard = document.createElement("div");
      shopCard.className = "module-card";
      shopCard.style.borderLeft = "4px solid #4f9fff";
      const _shopBalance = (window.PointsShop && PointsShop.isReady())
        ? PointsShop.Wallet.balance() : (Points.getData().total || 0);
      shopCard.innerHTML = `
        <div class="module-name">🏆 积分商城</div>
        <div class="module-count">可用余额 ${_shopBalance} 分 · 换徽章</div>
        <div style="display:flex;justify-content:flex-end;margin-top:8px;color:#6c63ff;font-weight:700;font-size:18px">进入 →</div>
      `;
      shopCard.onclick = () => openShop('home');
      grid.appendChild(shopCard);
    } catch (e) {
      document.getElementById("module-grid").innerHTML =
        `<div class="empty-state">
          <div class="empty-state-icon">⚠️</div>
          <div>无法连接服务器</div>
          <div style="font-size:12px;margin-top:8px">请确保后端已启动：<br><code style="background:#eee;padding:2px 6px;border-radius:4px">uvicorn main:app --reload</code></div>
        </div>`;
    }
  }

  // ========== P4-② 减少层级：继续上次学习 ==========
  // 判断一条 last_study 记录是否可被「继续上次学习」恢复（兼容旧版无 type 字段的记录）
  function canContinue(rec) {
    if (!rec) return false;
    const type = rec.type || (rec.unit ? 'lesson' : (rec.module ? 'word' : null));
    if (type === 'word') return !!rec.module;
    if (type === 'lesson') return !!(rec.unit && rec.unit.content) || !!rec.module;
    return false;
  }
  function updateContinueEntry() {
    const el = document.getElementById('continue-entry');
    if (!el) return;
    const raw = localStorage.getItem('last_study_' + USER_ID);
    let rec = null; try { rec = JSON.parse(raw); } catch (e) { rec = null; }
    if (canContinue(rec)) {
      el.style.display = 'flex';
      const type = rec.type || (rec.unit ? 'lesson' : 'word');
      document.getElementById('continue-entry-type').textContent = (type === 'lesson') ? '课文' : '单词';
      document.getElementById('continue-entry-title').textContent = rec.title || rec.module || (rec.unit && rec.unit.unit) || '';
    } else {
      el.style.display = 'none';
    }
  }
  function continueStudy() {
    const raw = localStorage.getItem('last_study_' + USER_ID);
    if (!raw) { toast('还没有学习记录，先学一课吧！'); return; }
    let rec = null; try { rec = JSON.parse(raw); } catch (e) { rec = null; }
    if (!rec) return;
    // 兼容旧版记录：无 type 时根据可用字段推断类型
    const type = rec.type || (rec.unit ? 'lesson' : (rec.module ? 'word' : null));
    if (type === 'word' && rec.module) {
      openModule(rec.module);
    } else if (type === 'lesson') {
      if (rec.grade) {
        const gd = document.getElementById('grade-display');
        if (gd) gd.textContent = (rec.grade.match(/^[^-]+?年级/) || [rec.grade])[0];
        currentLessonGrade = rec.grade;
      }
      if (rec.unit && rec.unit.content && rec.unit.content.length) {
        switchView('learn');
        const qb = document.getElementById('quiz-toggle-bar');
        if (qb) qb.style.display = 'none';
        showLessonDetail(rec.unit);
      } else if (rec.module) {
        // 不完整/旧版课文记录：跳到对应模块单元列表，让用户接着选
        switchView('learn');
        openLessonModule(rec.module, rec.grade);
      } else {
        toast('上次的学习记录已失效，重新选一课吧！');
      }
    } else {
      toast('上次的学习记录已失效，重新选一课吧！');
    }
  }

  // ========== 模块：加载单词列表 ==========
  async function openModule(module) {
    currentModule = module;
    learnMode = 'words';
    learnRestoreFn = null;
    localStorage.setItem('last_study_' + USER_ID, JSON.stringify({ type: 'word', title: module, module: module }));
    try {
      const data = await apiGET(`/api/words?module=${encodeURIComponent(module)}`);
      currentWords = data.words;
      document.getElementById("learn-module-title").textContent = "📖 " + moduleLabel(module);
      switchView("learn");
      showWordList();
    } catch (e) { toast("加载失败: " + e.message); }
  }

  async function showWordList() {
    learnMode = 'words';
    learnRestoreFn = null;
    // 确保在学习视图
    switchView("learn");
    setActiveTab('wordlist');
    // 恢复顶栏标题（从课文学习/单词学习等子视图返回时可能被改写）
    document.getElementById('topbar-title').textContent = '📚 英语学习';
    const _bh = document.getElementById("learn-back-home");
    if (_bh) _bh.style.display = "flex";
    document.getElementById("learn-module-title").style.display = "block";
    // 隐藏所有学习子视图
    document.getElementById("word-detail-area").style.display = "none";
    document.getElementById("choice-learn-area").style.display = "none";
    hideMatchGame();
    var _spa = document.getElementById('spell-game-area');
    if (_spa) _spa.style.display = 'none';
    var _doa = document.getElementById('doodle-game-area');
    if (_doa) _doa.style.display = 'none';
    if (typeof Doodle !== 'undefined' && Doodle.scope) Doodle.exit();
    document.getElementById("view-quiz").classList.remove("active");
    document.getElementById("word-list").style.display = "block";
    document.getElementById("quiz-toggle-bar").style.display = "";
    const list = document.getElementById("word-list");
    list.innerHTML = "<div class='spinner'></div>";
    // 批量获取当前模块所有单词状态
    let wordStatuses = {};
    try {
      wordStatuses = await apiGET(`/api/word-status/${USER_ID}?module=${encodeURIComponent(currentModule)}`);
    } catch(e) { wordStatuses = {}; }
    list.innerHTML = '<div class="cl-meta"><span class="keep">总计 ' + currentWords.length + ' 个单词</span></div>';
    for (const w of currentWords) {
      const status = wordStatuses[w.id] || "new";
      const item = document.createElement("div");
      item.className = "word-item word-row";
      // 图文双通道：列表小图标（emoji 兜底）
      const vis = wordVisual(w);
      const visChar = vis && vis.type === 'emoji' ? vis.char : '';
      item.innerHTML = `
        <div class="word-item-left" style="${visChar ? 'flex-direction:row;align-items:center;gap:10px' : ''}">
          ${visChar ? '<span style="font-size:26px;line-height:1;flex-shrink:0">' + visChar + '</span>' : ''}
          <div style="display:flex;flex-direction:column">
            <div class="word-item-word">${capitalize(w.word)}</div>
            <div class="word-item-phonetic">${w.phonetic}</div>
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:12px">
          <div class="word-item-chinese">${w.chinese}</div>
          <div class="word-status-dot ${status}" title="${status === "new" ? "未学" : status === "learned" ? "已学" : "已掌握"}"></div>
        </div>
      `;
      item.onclick = () => showWordDetail(w);
      list.appendChild(item);
    }
  }

  async function getWordStatus(wordId) {
    try {
      const all = await apiGET(`/api/word-status/${USER_ID}?module=${encodeURIComponent(currentModule)}`);
      return all[wordId] || "new";
    } catch { return "new"; }
  }

  // ========== 单词图文双通道（认知负荷：双编码原则） ==========
  // 为单词生成一个视觉锚点图形。三层降级：
  //   1) w.image —— 未来手工补充的真实配图（最高优先）
  //   2) 英文单词精确 emoji 映射 —— 高频具体名词/颜色/数字/星期/动物/食物/文具等
  //   3) 词性兜底 emoji —— 保证每个词都有视觉锚点
  // 返回 { type:'image'|'emoji', src/char }，无匹配返回 null。
  const WORD_EMOJI = {
    // 动物
    dog:'🐶', cat:'🐱', bird:'🐦', panda:'🐼', elephant:'🐘', bear:'🐻', giraffe:'🦒',
    monkey:'🐵', tiger:'🐯', lion:'🦁', zebra:'🦓', fish:'🐟', rabbit:'🐰', mouse:'🐭',
    horse:'🐴', cow:'🐮', pig:'🐷', duck:'🦆', sheep:'🐑', hen:'🐔', chick:'🐤', frog:'🐸',
    snake:'🐍', butterfly:'🦋', bee:'🐝', owl:'🦉', ostrich:'🦩', chameleon:'🦎', miaow:'🐱',
    // 食物/饮品
    apple:'🍎', banana:'🍌', orange:'🍊', egg:'🥚', cake:'🎂', bread:'🍞', rice:'🍚',
    noodle:'🍜', milk:'🥛', water:'💧', juice:'🧃', tea:'🍵', coffee:'☕', candy:'🍬',
    hamburger:'🍔', ice:'🧊', potato:'🥔', tomato:'🍅', carrot:'🥕', meat:'🍖', fish_food:'🍣',
    // 文具/学习
    book:'📖', pen:'🖊️', pencil:'✏️', bag:'🎒', ruler:'📏', eraser:'🧽', schoolbag:'🎒',
    pencil_case:'🖊️', paper:'📄', picture:'🖼️', school:'🏫',
    // 颜色
    red:'🔴', blue:'🔵', green:'🟢', yellow:'🟡', black:'⚫', white:'⚪', pink:'🌸',
    purple:'🟣', orange:'🟠', brown:'🟤', grey:'⬜', gray:'⬜',
    // 数字
    one:'1️⃣', two:'2️⃣', three:'3️⃣', four:'4️⃣', five:'5️⃣', six:'6️⃣', seven:'7️⃣',
    eight:'8️⃣', nine:'9️⃣', ten:'🔟', eleven:'🔢', twelve:'🔢', thirteen:'🔢', fourteen:'🔢',
    fifteen:'🔢', twenty:'🔢', thirty:'🔢', forty:'🔢', fifty:'🔢', sixty:'🔢', seventy:'🔢',
    eighty:'🔢', ninety:'🔢', hundred:'💯', thousand:'💯', number:'🔢',
    // 星期
    monday:'📅', tuesday:'📅', wednesday:'📅', thursday:'📅', friday:'📅', saturday:'📅', sunday:'📅',
    // 家人
    dad:'👨', mum:'👩', mom:'👩', mother:'👩', father:'👨', brother:'👦', sister:'👧',
    grandfather:'👴', grandmother:'👵', grandma:'👵', grandpa:'👴', family:'👨‍👩‍👧‍👦',
    baby:'👶', teacher:'👩‍🏫', friend:'🧑‍🤝‍🧑', kid:'🧒', boy:'👦', girl:'👧', man:'👨', woman:'👩',
    // 身体/动作
    hand:'✋', eye:'👁️', head:'🗣️', mouth:'👄', nose:'👃', ear:'👂', foot:'🦶', leg:'🦵', arm:'💪',
    stand:'🧍', sit:'🪑', run:'🏃', walk:'🚶', jump:'🦘', swim:'🏊', sing:'🎤', read:'📖',
    write:'✍️', listen:'🎧', look:'👀', see:'👀', smile:'😊', love:'❤️', happy:'😄',
    // 自然/天气
    sun:'☀️', moon:'🌙', star:'⭐', rainbow:'🌈', rain:'🌧️', snow:'❄️', wind:'🌬️',
    cloud:'☁️', tree:'🌳', flower:'🌸', balloon:'🎈', world:'🌍', sea:'🌊', mountain:'⛰️',
    // 物品/场所
    umbrella:'☂️', door:'🚪', chair:'🪑', bed:'🛏️', table:'🪑', box:'📦', toy:'🧸',
    ball:'⚽', game:'🎮', home:'🏠', room:'🚪', kitchen:'🍳', bathroom:'🛁', bedroom:'🛏️',
    zoo:'🦁', park:'🌳', photo:'📷', cap:'🧢', clothes:'👕', shoe:'👟', clock:'⏰', watch:'⌚',
    key:'🔑', phone:'📱', computer:'💻', tv:'📺', car:'🚗', bus:'🚌', train:'🚂', plane:'✈️',
    boat:'⛵', bike:'🚲', flag:'🚩', gift:'🎁', money:'💰', house:'🏠', rope:'🪢', knot:'🪢',
    // 更抽象的/补充名词（第 2 批：按语义细化）
    // 时间
    day:'📅', today:'📅', morning:'🌅', afternoon:'🌇', evening:'🌆', night:'🌙', midnight:'🌃',
    week:'🗓️', month:'🗓️', year:'🗓️', hour:'⏱️', minute:'⏱️', time:'⏰', half:'➗',
    season:'🍂', spring:'🌸', summer:'☀️', autumn:'🍂', winter:'❄️', birthday:'🎂',
    // 月份
    september:'🗓️', october:'🗓️', november:'🗓️', june:'🗓️',
    // 食物
    food:'🍽️', fruit:'🍎', vegetable:'🥦', strawberry:'🍓', chicken:'🍗', salad:'🥗',
    bean:'🫘', cucumber:'🥒', grape:'🍇', breakfast:'🍳', lunch:'🥪', dinner:'🍽️',
    corn:'🌽', cupcake:'🧁', sandwich:'🥪', beef:'🥩', dumpling:'🥟', hot_dog:'🌭',
    sushi:'🍣', soup:'🍲', chocolate:'🍫', cola:'🥤', chips:'🍟', biscuit:'🍪', oats:'🥣',
    nut:'🥜', sugar:'🍬', bottle:'🍾', oil:'🫗', snack:'🍿', pie:'🥧', fries:'🍟',
    ice_cream:'🍦', mooncake:'🥮', turkey:'🦃', meal:'🍽️', tea:'🍵', picnic:'🧺', harvest:'🌾',
    // 衣物
    t_shirt:'👕', shirt:'👕', skirt:'👗', shorts:'🩳', trousers:'👖', scarf:'🧣', sweater:'🧥',
    coat:'🧥', dress:'👗', cap:'🧢', hat:'👒',
    // 场所/建筑
    city:'🏙️', town:'🏘️', road:'🛣️', street:'🛣️', beach:'🏖️', forest:'🌲', garden:'🏡',
    yard:'🏡', field:'🌾', hill:'⛰️', library:'📚', cinema:'🎬', hospital:'🏥', supermarket:'🛒',
    museum:'🏛️', restaurant:'🍽️', station:'🚉', police_station:'🚓', fire_station:'🚒',
    classroom:'🏫', playground:'🛝', kitchen:'🍳', bathroom:'🛁', bedroom:'🛏️', living_room:'🛋️',
    dining_room:'🍽️', camp:'⛺', land:'🌍', sky:'☁️', sunshine:'☀️', nature:'🌿',
    // 交通工具
    ship:'🚢', truck:'🚚', subway:'🚇', tram:'🚋', taxi:'🚕', high_speed_train:'🚄', lift:'🛗',
    // 人物/职业
    people:'👥', child:'🧒', children:'🧒', student:'🎓', doctor:'👨‍⚕️', fireman:'👨‍🚒',
    farmer:'👨‍🌾', cook:'👨‍🍳', police:'👮', police_officer:'👮', painter:'👨‍🎨', scientist:'👩‍🔬',
    writer:'✍️', worker:'👷', aunt:'👩', driver:'🚗', nurse:'👩‍⚕️', uncle:'👨', postman:'📮',
    dancer:'💃', keeper:'🧑‍🌾', zookeeper:'🧑‍🌾', neighbour:'🧑‍🤝‍🧑', parent:'👨‍👩‍👦', skier:'⛷️',
    hero:'🦸', player:'🏅', winner:'🏆', volunteer:'🤝', detective:'🕵️', king:'👑',
    // 文具/学习/科目
    card:'🃏', bookmark:'🔖', desk:'🖥️', homework:'📚', lesson:'📖', class:'🏫', subject:'📚',
    maths:'➗', science:'🔬', art:'🎨', English:'🔠', history:'📜', test:'📝', note:'📝',
    sentence:'💬', word:'🔤', story:'📖', book:'📚', storybook:'📖', picture_book:'📖',
    newspaper:'📰', magazine:'📰', diary:'📔', poem:'📜',
    // 动物
    insect:'🐛', puppy:'🐶', dinosaur:'🦕', pet:'🐾', mantis:'🦗', animal:'🐾',
    // 植物/自然
    seed:'🌱', plant:'🌱', bamboo:'🎋', sunflower:'🌻', wheat:'🌾', cotton:'☁️', cabbage:'🥬',
    grass:'🌱', leaf:'🍃', earth:'🌍', snowman:'⛄', raindrop:'💧', snowstorm:'🌨️',
    // 乐器/音乐
    piano:'🎹', guitar:'🎸', ukulele:'🪕', music:'🎵', song:'🎵', opera:'🎭', band:'🎸',
    // 运动/活动
    sport:'⚽', football:'⚽', basketball:'🏀', ping_pong:'🏓', volleyball:'🏐', exercise:'🏃',
    race:'🏁', tai_chi:'🧘', rock_climbing:'🧗', swimming:'🏊', hobby:'🎨',
    // 玩具/游戏/物品
    kite:'🪁', robot:'🤖', toy:'🧸', ball:'⚽', puzzle:'🧩', game:'🎮', chessboard:'♟️',
    balloon:'🎈', candle:'🕯️', lantern:'🏮', bell:'🔔', gift:'🎁', present:'🎁',
    // 抽象但有约定俗成图标
    dream:'💭', idea:'💡', question:'❓', problem:'❓', surprise:'🎉', party:'🎉', wish:'🌠',
    heart:'❤️', love:'❤️', feeling:'💗', kindness:'💝', spirit:'✨', talent:'🌟', power:'💪',
    magic:'🪄', mystery:'🕵️', clue:'🔍', adventure:'🧭', journey:'🧳', trip:'🧳', holiday:'🏖️',
    skill:'🎯', goal:'🥅', plan:'📋', vote:'🗳️', survey:'📊', ability:'💪', challenge:'🏔️',
    danger:'⚠️', difficulty:'🧗', medicine:'💊', pill:'💊', letter:'✉️', postcard:'💌',
    // 天气/季节
    weather:'🌤️', rain:'🌧️', wind:'🌬️', snow:'❄️', cloud:'☁️',
    // 家庭/身体补充
    body:'🧍', hair:'💇', face:'🙂', tooth:'🦷', toe:'🦶', foot:'🦶', leg:'🦵', arm:'💪',
    // 生活物品
    stone:'🪨', rock:'🪨', fire:'🔥', water:'💧', light:'💡', bottle:'🍾', plate:'🍽️',
    dish:'🍽️', bowl:'🥣', tablecloth:'🧺', bed:'🛏️', door:'🚪', window:'🪟', stair:'🪜',
    wheel:'⚙️', metal:'⚙️', plastic:'🧴', paper:'📄', brush:'🖌️', rope:'🪢', stick:'🥢',
    umbrella:'☂️', clock:'⏰', watch:'⌚', flag:'🚩', box:'📦', carton:'📦', backpack:'🎒',
    // 第 3 批：剩余可配图名词（专有/抽象但具象化）
    name:'📛', twin:'👯', team:'🤝', country:'🌏', club:'🏠', floor:'🪵', rubbish:'🗑️',
    job:'💼', helper:'🤝', report:'📄', place:'📍', centre:'🎯', step:'👣', model:'🧍',
    life:'🌱', drama:'🎭', fair:'🎡', festival:'🎉', horn:'📯', dot:'🔘', hunt:'🔍',
    culture:'🎎', end:'🏁', group:'👥', secret:'🤫', beginning:'🌅', seat:'💺', top:'🔝',
    match:'🏆', metre:'📏', future:'🔮', housework:'🧹', disaster:'🌪️', mind:'🧠',
    height:'📏', age:'🎂', training:'🏋️', film:'🎬', cart:'🛒', front:'⬆️', son:'👦',
    action:'🎬', side:'↔️', form:'📋', type:'📁', fiction:'📚', fantasy:'🦄', west:'🌅',
    nation:'🏳️', story:'📖', matter:'📄', Christmas:'🎄', dressmaker:'🧵', life:'🌱',
    night_owl:'🦉', dance_show:'💃', snowstorm:'🌨️', lost_and_found:'🔍', afternoon_tea:'🍰',
    chinese_knot:'🀄', tai_chi:'🧘', mid_autumn:'🌕', silk_road:'🐫', tang_dynasty:'🏯',
    food_group:'🍽️', science_fiction:'🛸', to_do_list:'✅', care_home:'🏠', police_station:'🚓',
    // 第 4 批：修正大小写 + 剩余可配图
    colour:'🎨', cooking:'🍳', feet:'🦶', work:'💼', lot:'🔢', tick_tock:'⏱️',
    activity:'🎯', english:'🔠', chore:'🧹', equator:'🌐', bang:'💥', cock_a_doodle_doo:'🐓',
    root:'🌱', stem:'🌿', grain:'🌾', event:'🎪', christmas:'🎄', difference:'🔀',
    id:'🪪', lunchtime:'🥪', horseback:'🐎', past:'⏪',
    abroad:'🌍', accept:'🤝', achieve:'🏆', achievement:'🏆', across:'🔀', act:'🎭',
    advice:'💡', afraid:'😨', agree:'🤝', aim:'🎯', airport:'🛫', alone:'🧍',
    along:'➡️', amazing:'😲', ancient:'🏛️', angry:'😠', answer:'✅', anxious:'😰',
    apologize:'🙏', app:'📱', argue:'🗣️', around:'🔄', artist:'👨‍🎨', astronaut:'👨‍🚀',
    attention:'👀', bake:'🍞', behave:'🧐', believe:'🙏', brave:'🦁', break:'💔',
    bridge:'🌉', build:'🔨', calm:'😌', canteen:'🍽️', care:'💛', cave:'🕳️',
    celebration:'🎉', change:'🔄', chat:'💬', cheater:'🤥', cheer:'📣', cheerful:'😊',
    choose:'✅', clap:'👏', classmate:'🧑‍🎓', clean:'🧹', click:'🖱️', climate:'🌡️',
    climb:'🧗', cloudy:'☁️', coin:'🪙', cold:'🥶', colleague:'👥', communicate:'💬',
    competition:'🏆', complete:'✅', compromise:'🤝', concert:'🎵', confidence:'💪', confident:'💪',
    cool:'😎', cooperate:'🤝', courage:'🦁', craft:'✂️', create:'🎨', creative:'🎨',
    creature:'🐾', cry:'😢', curious:'🤔', cute:'🥰', dance:'💃', delicious:'😋',
    describe:'📝', desert:'🏜️', design:'📐', destination:'📍', diet:'🥗', dig:'🪏',
    digital:'💻', discover:'🔍', discuss:'🗣️', dodo:'🦤', dolphin:'🐬', download:'⬇️',
    drawing:'🎨', earthquake:'🌋', emotion:'❤️', encourage:'💪', energy:'⚡', engineer:'👷',
    enjoy:'😊', erhu:'🎻', escape:'🏃', excited:'🤩', exhibition:'🖼️', experiment:'🧪',
    explore:'🧭', fail:'❌', fearless:'🦁', feed:'🍼', finish:'✅', flood:'🌊',
    follow:'👣', foreign:'🌍', forgive:'🤝', fresh:'🍃', funny:'🤣', generous:'💰',
    gentle:'🕊️', glasses:'👓', grade:'📊', graduate:'🎓', graduation:'🎓', grandparent:'👴',
    guess:'❓', guide:'🧭', gym:'🏋️', habitat:'🌳', hope:'🙏', hot:'🔥',
    hotel:'🏨', hug:'🤗', humorous:'😄', hungry:'🍽️', imagine:'💭', improve:'📈',
    information:'ℹ️', instruction:'📖', instrument:'🎼', internet:'🌐', invent:'💡', invention:'💡',
    island:'🏝️', joy:'😊', keep:'🔒', kind:'💛', knowledge:'📚', laboratory:'🧪',
    lake:'🏞️', landscape:'🏞️', laugh:'😂', leader:'🕴️', learn:'📖', lovely:'🥰',
    loyal:'🐕', luggage:'🧳', measure:'📏', medal:'🏅', meet:'🤝', member:'👤',
    message:'💬', miss:'💔', mood:'😊', musical:'🎵', naughty:'😈', nervous:'😰',
    nutrition:'🥗', ocean:'🌊', office:'🏢', online:'🌐', overcome:'💪', oxygen:'🫧',
    painting:'🎨', palace:'🏰', passport:'🛂', password:'🔒', persist:'💪', pigeon:'🕊️',
    pilot:'👨‍✈️', planet:'🪐', policeman:'👮', pollution:'🏭', practice:'✏️', prepare:'🍳',
    pressure:'⚖️', prevent:'🚫', primary:'🏫', privacy:'🔒', progress:'📈', project:'📋',
    protect:'🛡️', proud:'😤', rainy:'🌧️', rebuild:'🔨', recipe:'📖', recycle:'♻️',
    reduce:'📉', referee:'👨‍⚖️', rescue:'🚑', research:'🔬', reserve:'🏞️', reunion:'🎊',
    reuse:'♻️', river:'🏞️', rocket:'🚀', sad:'😢', satellite:'🛰️', scared:'😨',
    score:'⚽', screen:'📱', send:'📤', shake:'🤝', share:'🤝', shelter:'🏠',
    shine:'✨', shout:'📢', shy:'😊', sign:'✍️', singing:'🎤', smartphone:'📱',
    snowy:'❄️', soil:'🟫', solar:'☀️', solve:'🔑', space:'🌌', spaceship:'🚀',
    sportsman:'🏃', start:'▶️', stay:'🏠', stop:'🛑', storm:'⛈️', study:'📚',
    succeed:'🏆', sunny:'☀️', support:'🤝', surprised:'😲', survive:'🏃', sweep:'🧹',
    sweet:'🍬', teach:'🧑‍🏫', teamwork:'🤝', technology:'💻', teenager:'🧑', tell:'💬',
    think:'🧠', thirsty:'🥤', throw:'🎯', ticket:'🎫', tidy:'🧹', together:'👥',
    tomorrow:'📅', touch:'👆', tour:'🗺️', tower:'🗼', traffic:'🚦', travel:'✈️',
    trust:'🤝', try:'💪', turn:'🔄', typhoon:'🌀', underground:'🚇', understand:'🧠',
    unhappy:'😞', universe:'🌌', upload:'⬆️', use:'🔧', valley:'🏞️', visit:'🚪',
    wait:'⏳', wallet:'👛', warm:'🌡️', warming:'🔥', wash:'🧼', waterfall:'🌊',
    wear:'👕', website:'🌐', weekend:'📅', welcome:'👋', wildlife:'🦁', win:'🏆',
    windy:'💨', worried:'😟', worry:'😟', yesterday:'📅', yummy:'😋',
    appearance:'👀', argument:'🗣️', balance:'⚖️', balanced:'⚖️', beautiful:'🌸', breathtaking:'😲',
    bright:'💡', brighten:'💡', budget:'💰', career:'💼', choice:'🤔', colourful:'🌈',
    community:'🏘️', cooperation:'🤝', cost:'💰', cough:'🤧', custom:'🎎', damage:'💥',
    disabled:'♿', discovery:'🔍', duty:'📋', ecology:'🌱', effort:'💪', elderly:'👴',
    emergency:'🚑', encouragement:'💪', endangered:'⚠️', entertainment:'🎪', environment:'🌍', extinction:'⚠️',
    failure:'❌', famous:'🌟', fantastic:'🤩', favourite:'❤️', firework:'🎆', globe:'🌍',
    great:'👍', health:'💚', healthy:'💚', hike:'🥾', huge:'🐘', hurt:'🤕',
    illness:'🤒', important:'❗', interesting:'⭐', lucky:'🍀', magical:'✨', map:'🗺️',
    meaningful:'💎', movie:'🎬', nice:'👍', noisy:'📢', pain:'🤕', peaceful:'🕊️',
    precious:'💎', quiet:'🤫', real:'✅', responsible:'✅', ride:'🚴', safe:'🛡️',
    search:'🔍', short:'📏', silent:'🤫', skate:'⛸️', ski:'🎿', sleep:'😴',
    sleepy:'😴', slim:'🏃', slow:'🐢', small:'🐣', smart:'🧠', smell:'👃',
    social_media:'📱', someone:'🧑', speak:'🗣️', special:'⭐', species:'🐾', spend:'💰',
    stand_up:'🧍', straight:'📏', strong:'💪', successful:'🏆', sunlight:'☀️', sure:'✅',
    tall:'🦒', thank:'🙏', thankful:'🙏', thin:'🪶', threat:'⚠️', timetable:'📅',
    tired:'😴', treasure:'💎', true:'✅', underwater:'🤿', unfair:'⚖️', unhealthy:'🍔',
    uniform:'👕', unique:'⭐', unusual:'❗', useful:'🔧', value:'💎', voluntary:'🤝',
    walked:'🚶', warning:'⚠️', waste:'🗑️', watched:'👀', whale:'🐳', wild:'🌿',
    willing:'🫡', wishing_tree:'🌳', wonderful:'🤩', work_out:'💪', worth:'💎', write_stories:'✍️',
    wrong:'❌', young:'🧒',
  };
  const WORD_TYPE_EMOJI = {
    noun:'📦', verb:'✋', adjective:'✨', adverb:'➡️', pronoun:'🙋', number:'🔢',
    preposition:'🧭', conjunction:'🔗', interjection:'💬', greeting:'👋', phrase:'💬', day:'📅', article:'📎'
  };
  function wordVisual(w) {
    if (!w) return null;
    // 1) 真实配图字段优先（未来扩展）
    if (w.image) return { type: 'image', src: w.image, alt: w.word };
    // 2) 英文单词精确 emoji（小写、去空格连字符）
    const key = String(w.word || '').toLowerCase().replace(/[\s-]/g, '_');
    const emoji = WORD_EMOJI[key];
    if (emoji) return { type: 'emoji', char: emoji, alt: w.word };
    // 3) 词性兜底
    const t = (w.type || '').toLowerCase();
    const te = WORD_TYPE_EMOJI[t];
    if (te) return { type: 'emoji', char: te, alt: w.type };
    return null;
  }

  // ========== 单词详情 ==========
  function showWordDetail(w, skipReward) {
    learnMode = 'word-detail';
    learnRestoreFn = function () { showWordDetail(w, true); };
    document.getElementById("word-list").style.display = "none";
    document.getElementById("match-game-area").style.display = "none";
    Match.stop();
    var _dA4 = document.getElementById('doodle-game-area');
    if (_dA4) _dA4.style.display = 'none';
    if (typeof Doodle !== 'undefined' && Doodle.scope) Doodle.exit();
    document.getElementById("quiz-toggle-bar").style.display = "none";
    const _bh = document.getElementById("learn-back-home");
    if (_bh) _bh.style.display = "flex";
    const area = document.getElementById("word-detail-area");
    area.style.display = "block";
    // 顶部吸顶返回按钮文案随场景同步：单个单词详情页显示「返回单词表」
    syncLearnBackLabel();

    // 获得积分：查看新单词
    const result = skipReward ? { success: false } : Points.earn('word_view', 'word_' + w.id);
    if (result.success) {
      showPointsToast(result.points, Points.getMessage('word_view'));
      updatePointsDisplay();
    }
    // 转义单引号，防止破坏 HTML onclick 属性的 JS 字符串
    const esc = s => (s || "").replace(/'/g, "\\'");
    const wordId = 'ra-word-' + w.id;
    // 记录当前词与索引，供「上一个 / 跳过 / 学习」按钮使用
    window._wdCurrent = w;
    const wdIdx = currentWords.findIndex(function (x) { return x.id === w.id; });
    // 图文双通道：视觉锚点（真实配图优先，emoji 兜底）
    const vis = wordVisual(w);
    const visHTML = vis
      ? (vis.type === 'image'
          ? '<img src="' + vis.src + '" alt="' + (vis.alt || '') + '" style="width:96px;height:96px;object-fit:cover;border-radius:16px">'
          : '<span style="font-size:72px;line-height:1">' + vis.char + '</span>')
      : '';
    area.innerHTML = `
      <div class="word-detail-card" id="${wordId}">
        <div class="word-type-badge">${w.type}</div>
        ${visHTML ? '<div style="text-align:center;margin-bottom:12px">' + visHTML + '</div>' : ''}
        <div class="word-text" id="${wordId}-text">${capitalize(w.word)}</div>
        <div class="word-phonetic">${w.phonetic}</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin:12px 0">
          <button class="speak-btn" onclick="speakWord('${esc(w.word)}')" style="margin:0">🔊 听发音</button>
          <button class="ra-btn" onclick="raToggleWord(document.getElementById('${wordId}-text'), '${esc(w.word)}', this)" style="padding:8px 16px;font-size:14px;border-radius:8px;background:#fff0f0;border:1px solid #ffb3b3;color:#d32f2f;font-weight:600;cursor:pointer;transition:all 0.3s;display:inline-flex;align-items:center;gap:4px">🎤 跟读单词</button>
        </div>
        <div class="word-chinese">${w.chinese}</div>
        <div class="word-example" id="${wordId}-ex">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <span style="flex:1" id="${wordId}-ex-text">${capitalize(w.example_en)}</span>
            <div style="display:flex;gap:6px;flex-shrink:0">
              <button class="speak-btn" onclick="speakWord('${esc(w.example_en)}')" style="margin:0;padding:4px 10px;font-size:12px">🔊 例句</button>
              <button class="ra-btn" onclick="raToggleWord(document.getElementById('${wordId}-ex-text'), '${esc(w.example_en)}', this)" style="padding:4px 10px;font-size:12px;background:#fff0f0;border:1px solid #ffb3b3;color:#d32f2f;font-weight:600;cursor:pointer;transition:all 0.3s;display:inline-flex;align-items:center;gap:3px">🎤 跟读</button>
            </div>
          </div>
          <div class="word-example-cn">${w.example_cn}</div>
        </div>
      </div>
      <div style="display:flex;gap:10px;margin-top:16px">
        <button class="btn btn-primary" onclick="markWord('${w.id}', 'learned')" style="flex:1">✓ 我学会了</button>
        <button class="btn btn-secondary" onclick="markWord('${w.id}', 'mastered')" style="flex:1;background:linear-gradient(135deg,#ffd700 0%,#ffb700 100%);border:none;color:#fff;font-weight:600">⭐ 已掌握</button>
      </div>
      <button class="btn btn-secondary" onclick="speakAll('${esc(w.word)}','${esc(w.chinese)}','${esc(w.example_en)}','${esc(w.example_cn)}')" style="margin-top:10px;width:100%;background:#f0f4ff;border:1px solid #d0d8ff;color:#6c63ff;display:flex;align-items:center;justify-content:center;gap:6px">🔊 朗读全部</button>
      ${(wdIdx > 0 || (wdIdx >= 0 && wdIdx < currentWords.length - 1)) ? '<div style="display:flex;gap:10px;margin-top:16px">' +
        (wdIdx > 0 ? '<button class="quiz-nav-btn" style="flex:1" onclick="wordDetailNav(-1)">⬅️ 上一个</button>' : '') +
        (wdIdx >= 0 && wdIdx < currentWords.length - 1 ? '<button class="quiz-nav-btn" style="flex:1" onclick="wordDetailNav(1)">跳过 ⏭</button>' : '') +
        '</div>' : ''}
    `;
  }

  // 单词详情页翻页：delta=-1 上一个、delta=1 跳过（下一个单词）
  function wordDetailNav(delta) {
    var w = window._wdCurrent;
    if (!w || !currentWords || !currentWords.length) return;
    var idx = currentWords.findIndex(function (x) { return x.id === w.id; });
    if (idx < 0) return;
    var next = idx + delta;
    if (next < 0 || next >= currentWords.length) return;
    showWordDetail(currentWords[next], true);
    if (window.scrollTo) window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // ========== 标记单词状态 ==========
  async function markWord(wordId, status) {
    try {
      await apiPOST('/api/progress/' + USER_ID + '/' + wordId + '?status=' + status, {});

      // 获得积分
      const action = status === 'mastered' ? 'word_mastered' : 'word_learned';
      const result = Points.earn(action, 'word_' + wordId + '_' + status);
      if (result.success) {
        showPointsToast(result.points, Points.getMessage(action));
        updatePointsDisplay();
      }

      // 标记成功后直接进入下一个单词详情，不再返回列表，减少一次交互负担。
      // 列表状态会在下次进入时由 showWordList() 重新拉取，无需在这里刷新。
      const idx = (currentWords || []).findIndex(function (x) { return String(x.id) === String(wordId); });
      if (idx >= 0 && idx < currentWords.length - 1) {
        showWordDetail(currentWords[idx + 1], true);
        if (window.scrollTo) window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        toast((status === 'mastered' ? '⭐ 已掌握！' : '✓ 我学会了！') + ' · 本单元已全部过一遍');
      }
    } catch (e) {
      toast('标记失败：' + e.message);
    }
  }

  // ========== 测验 ==========
  function shuffle(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // 生成干扰项：按目标文本字段去重，并排除与正确答案文本相同的词，
  // 避免选项里出现两个视觉相同但一真一假的按钮导致误判。
  function pickDistractors(pool, correctText, field, n) {
    var seen = {};
    seen[String(correctText).trim()] = true;
    var out = [];
    shuffle(pool).forEach(function (w) {
      if (out.length >= n) return;
      var t = String(w[field] == null ? '' : w[field]).trim();
      if (!t || seen[t]) return;
      seen[t] = true;
      out.push(w);
    });
    return out;
  }

  function startQuiz() {
    if (currentWords.length === 0) { toast("请先选择一个模块"); return; }
    quizOrder = shuffle(currentWords.map(w => w.id));
    currentQuizIndex = 0;
    window.quizAnswerMap = {};
    window._quizRetry = false;
    comboCount = 0;
    hideCombo();
    // 恢复显示答题区（题干/单词/听发音）与跳过按钮、题号
    const quizPromptEl = document.getElementById("quiz-prompt");
    const quizWordEl = document.getElementById("quiz-word");
    const quizSpeakBtn = document.getElementById("quiz-speak-btn");
    if (quizPromptEl) quizPromptEl.style.display = "";
    if (quizWordEl) quizWordEl.style.display = "";
    if (quizSpeakBtn && quizSpeakBtn.parentElement) quizSpeakBtn.parentElement.style.display = "";
    const skipBtn = document.getElementById('quiz-skip-btn');
    if (skipBtn) skipBtn.parentElement.style.display = "flex";
    document.getElementById("quiz-hint").style.display = "block";
    setActiveTab('quiz');
    hideMatchGame();
    var _spa = document.getElementById('spell-game-area');
    if (_spa) _spa.style.display = 'none';
    const _qt = document.getElementById('quiz-module-title');
    const _qm = document.getElementById('quiz-meta');
    if (_qt) { _qt.textContent = '📖 ' + moduleLabel(currentModule); _qt.style.display = 'block'; }
    if (_qm) { _qm.innerHTML = '<span class="keep">总计 ' + currentWords.length + ' 个单词</span>'; _qm.style.display = 'block'; }
    switchView("quiz");
    loadQuizQuestion();
  }

  // 切题后稳定视口：连续点「跳过/上一题」时，按钮聚焦与选项 DOM 重建会把页面滚动位置
  // 逐步带偏，最终题卡完全滚到顶栏上方（只剩底部按钮和题号）。这里在切题后校正：
  // 若锚点顶部钻到 sticky 顶栏下方（被遮挡），把它拉回可见区；否则不动，保留用户当前滚动。
  // 用 setTimeout 延迟到浏览器默认的按钮聚焦滚动完成之后执行，避免校正被覆盖。
  // cardSel 可为任意题卡/锚点；用锚点自身可见性判断当前视图是否在显示，兼容就地内嵌模式
  // （该模式下 view 被移出 .view 且去掉 active，按 view.classList 判断会漏掉）。
  function stabilizeQuizScroll(viewSel, cardSel) {
    cardSel = cardSel || ((viewSel || '#view-quiz') + ' .quiz-card');
    // 导航按钮（跳过 / 上一题 / 下一题等）由下方 pointerdown 视口锁做绝对还原。
    // 此处再做「顶栏遮挡校正」会与还原竞争：快速连点时旧锁被新锁取代，
    // 校正造成的上移会被新锁当成基准固化，表现为连续跳过时页面焦点一路上移。
    // 锁活跃期间直接让位；键盘触发等无 pointerdown 的路径仍保留本兜底。
    if (_navScrollLock) return;
    setTimeout(function () {
      try {
        var card = document.querySelector(cardSel);
        if (!card || !card.getClientRects().length) return;  // 锚点未显示则不处理
        var rect = card.getBoundingClientRect();
        if (rect.top < 130) {           // 题卡顶部已钻到 sticky 顶栏/返回按钮下方
          var y = rect.top + (window.pageYOffset || document.documentElement.scrollTop || 0) - 140;
          if (y < 0) y = 0;
          window.scrollTo(0, y);
        }
      } catch (e) {}
    }, 0);
  }

  // ===== 通用视口保护：根治连续点击导致页面焦点上移（露出底部大片背景） =====
  // 上面的 stabilizeQuizScroll 只在题卡被顶栏遮挡时才纠正，处理不了轻微但累积的上移。
  // 分两层保护：
  //  1) 导航/拼写交互（会 innerHTML 重绘）：pointerdown 记录 scrollY，重绘后绝对值还原，视口完全不动；
  //  2) 其它点击（含无按钮空白区域、JS 赋值 onclick 的卡片）：pointerup 判定为 tap 后，只纠正
  //     「被意外推到页面下方」的滚动；滑动手势、主动回顶部、朗读/锚点滚动都不干预。
  // 用 hook scrollTo/scrollIntoView 标记「代码主动滚动」，避免误伤上述预期滚动。
  // 事件委托只挂一次，覆盖所有页面与就地内嵌模式。
  var _navScrollLock = null;
  var _tapOrigin = null;
  var _scrollIntent = false;
  var _origScrollTo = window.scrollTo;
  var _origScrollIntoView = (typeof Element !== 'undefined' && Element.prototype) ? Element.prototype.scrollIntoView : null;
  window.scrollTo = function () { _scrollIntent = true; return _origScrollTo.apply(this, arguments); };
  if (_origScrollIntoView) {
    Element.prototype.scrollIntoView = function () { _scrollIntent = true; return _origScrollIntoView.apply(this, arguments); };
  }

  document.addEventListener('pointerdown', function (e) {
    try {
      _scrollIntent = false;   // 每次新手势重置「主动滚动」标记
      _tapOrigin = {
        x: e.clientX, y: e.clientY,
        scrollY: window.pageYOffset || document.documentElement.scrollTop || 0
      };
      // 向上找最近带 onclick 的元素：兼容 HTML 属性、JS 赋值，以及 spell-slot 这类 DIV 格子。
      var node = e.target;
      var oc = '', id = '';
      while (node && node !== document) {
        var a = node.getAttribute && node.getAttribute('onclick');
        if (a) { oc = a; id = node.id || ''; break; }
        if (node.onclick) { oc = String(node.onclick); id = node.id || ''; break; }
        node = node.parentNode;
      }
      var isNavBtn =
        /\b(skipQuiz|skipKetQuiz|reviewSkipQuestion|clSkipQuestion|Spell\.skip|prevQuizQuestion|prevKetQuizQuestion|prevReviewQuestion|prevChoiceQuestion|Spell\.prev|nextQuizQuestion|nextKetQuizQuestion|nextReviewQuestion|clNextQuestion|Spell\.next|wordDetailNav)\s*\(/.test(oc) ||
        /(^|-)(quiz|rv|cl)-(skip|prev|next)-btn$/.test(id) ||
        id === 'review-next-btn';
      // 拼写区交互：字母块/格子/删除/重新打乱/查看答案都会同步 render 重建 DOM
      var isSpellInteract = /\bSpell\.(pickTile|pickSlot|del|reshuffle|reveal)\s*\(/.test(oc);
      if (!isNavBtn && !isSpellInteract) return;
      var lock = { y: _tapOrigin.scrollY };
      _navScrollLock = lock;
      function restore() {
        if (_navScrollLock !== lock) return;   // 已被后续点击取代，交给新锁处理
        var cur = window.pageYOffset || document.documentElement.scrollTop || 0;
        // 用原始 scrollTo 还原，避免被 hook 标记成「主动滚动」而误伤后续保护
        if (Math.abs(cur - lock.y) > 1) _origScrollTo.call(window, 0, lock.y);
      }
      setTimeout(restore, 0);                                            // 重绘同步完成后
      requestAnimationFrame(function () { requestAnimationFrame(restore); }); // 覆盖 focus/平滑滚动延迟
      setTimeout(function () { if (_navScrollLock === lock) _navScrollLock = null; }, 500);
    } catch (err) {}
  }, true);

  // 通用兜底：tap（非滑动）后若视口被意外推到下方，还原；代码主动滚动则尊重它。
  document.addEventListener('pointerup', function (e) {
    var s = _tapOrigin;
    _tapOrigin = null;
    if (!s || _navScrollLock) return;
    try {
      if (Math.abs((e.clientX || 0) - s.x) > 10 || Math.abs((e.clientY || 0) - s.y) > 10) return; // 滑动手势，不干预
      function fix() {
        if (_scrollIntent) return;   // 代码主动滚动（回顶部/朗读/锚点），不还原
        var cur = window.pageYOffset || document.documentElement.scrollTop || 0;
        // 用原始 scrollTo 还原，避免被 hook 标记成「主动滚动」而误伤后续保护
        if (cur > s.scrollY + 1) _origScrollTo.call(window, 0, s.scrollY);
      }
      setTimeout(fix, 0);
      requestAnimationFrame(function () { requestAnimationFrame(fix); });
    } catch (err) {}
  }, true);

  function loadQuizQuestion() {
    if (currentQuizIndex >= quizOrder.length) {
      showQuizSummary();
      return;
    }
    // 重置本题重试状态
    window._quizRetry = false;
    // 重置反馈区
    clearTimeout(window._quizAutoNext);
    document.getElementById("quiz-feedback").style.display = "none";
    document.getElementById("quiz-next-btn").style.display = "none";

    const wordId = quizOrder[currentQuizIndex];
    const w = currentWords.find(x => x.id === wordId);
    if (!w) { currentQuizIndex++; loadQuizQuestion(); return; }

    // 随机决定题型
    const mode = Math.random() > 0.5 ? "en_to_cn" : "cn_to_en";
    currentQuizMode = mode;

    if (mode === "en_to_cn") {
      document.getElementById("quiz-prompt").textContent = "这个单词的中文是？";
      document.getElementById("quiz-word").textContent = capitalize(w.word);
    } else {
      document.getElementById("quiz-prompt").textContent = "这个中文的英文是？";
      document.getElementById("quiz-word").textContent = w.chinese;
    }
    document.getElementById("quiz-num").textContent = currentQuizIndex + 1;
    document.getElementById("quiz-total").textContent = quizOrder.length;
    // 分页边界：第一题隐藏「上一题」；最后一题保留「跳过」（点击后直接进入成绩页）
    const quizPrevBtn = document.getElementById("quiz-prev-btn");
    const quizSkipBtn = document.getElementById("quiz-skip-btn");
    if (quizPrevBtn) quizPrevBtn.style.visibility = (currentQuizIndex > 0) ? 'visible' : 'hidden';
    if (quizSkipBtn) quizSkipBtn.style.visibility = 'visible';

    // 生成4个选项（按目标文本去重，避免一真一假同文本误判）
    const others = currentWords.filter(x => x.id !== wordId);
    let options;
    if (mode === "en_to_cn") {
      const distractors = pickDistractors(others, w.chinese, 'chinese', 3);
      options = shuffle([
        { text: w.chinese, correct: true, word: w },
        ...distractors.map(d => ({ text: d.chinese, correct: false, word: d }))
      ]);
    } else {
      const distractors = pickDistractors(others, w.word, 'word', 3);
      options = shuffle([
        { text: w.word, correct: true, word: w },
        ...distractors.map(d => ({ text: d.word, correct: false, word: d }))
      ]);
    }

    // 渲染选项
    const optsContainer = document.getElementById("quiz-options");
    optsContainer.innerHTML = "";
    const labels = ["A", "B", "C", "D"];
    options.forEach(function(opt, i) {
      const btn = document.createElement("button");
      btn.className = "btn btn-secondary";
      btn.style.cssText = "width:100%;text-align:left;padding:14px 18px;font-size:16px;border-radius:12px;background:white;border:2px solid #e8eeff;color:#333;cursor:pointer;transition:all .15s";
      btn.innerHTML = '<span style="display:inline-block;width:28px;height:28px;border-radius:50%;background:#f0f4ff;color:#6c63ff;font-size:13px;text-align:center;line-height:28px;font-weight:700;margin-right:10px">' + labels[i] + '</span><span>' + opt.text + '</span>';
      btn.onclick = function() { handleQuizChoice(btn, opt, w, mode); };
      optsContainer.appendChild(btn);
    });

    // 自动发音
    if (mode === "en_to_cn") setTimeout(function() { speakWord(w.word); }, 100);
    // 切题重绘后校正视口，避免连续点跳过时题卡被顶栏遮挡
    stabilizeQuizScroll('#view-quiz', '#view-quiz .quiz-card');
  }

  function handleQuizChoice(btnEl, opt, correctWord, mode) {
    const feedback = document.getElementById("quiz-feedback");
    const nextBtn = document.getElementById("quiz-next-btn");
    const isCorrect = opt.correct;

    if (!window.quizAnswerMap) window.quizAnswerMap = {};
    if (!window._quizRetry) window._quizRetry = false;

    // ---- 答对：直接进入下一题 ----
    if (isCorrect) {
      document.querySelectorAll("#quiz-options button").forEach(function(b) {
        b.style.pointerEvents = "none";
      });
      btnEl.style.background = "#f6ffed";
      btnEl.style.borderColor = "#52c41a";
      btnEl.style.color = "#52c41a";
      feedback.style.display = "block";
      feedback.style.background = "#f6ffed";
      feedback.style.color = "#52c41a";
      // 提示后答对：鼓励「试错后成功」，但不按全对算（结果里保留 retried 标记）
      const retried = window._quizRetry;
      feedback.innerHTML = "<strong>✅ 正确！</strong><br>" + (mode === "en_to_cn" ? capitalize(correctWord.word) + " = " + correctWord.chinese : correctWord.chinese + " = " + capitalize(correctWord.word)) + (retried ? "<br><span style='font-size:12px;color:#52c41a'>（再试一次就答对了，真棒！）</span>" : "");
      Celebrate.answerCorrect();  // 提示音乐替代语音播报「正确」
      // 键用单词 id，与 quizOrder / calcQuizStats 保持一致（用索引会导致统计全判为未答）
      window.quizAnswerMap[quizOrder[currentQuizIndex]] = { correct: true, retried: retried };

      comboCount++;
      showCombo(comboCount);

      // 首次答对才给满分积分；提示后答对给一半（鼓励试错），实际加分与提示保持一致
      const earnedPts = Points.RULES.quiz_correct || 0;
      const grantPts = retried ? Math.max(1, Math.round(earnedPts / 2)) : earnedPts;
      const result = Points.earn('quiz_correct', null, grantPts);
      if (result.success) {
        showPointsToast(result.points, Points.getMessage('quiz_correct'));
        updatePointsDisplay();
      }

      const isLast = currentQuizIndex + 1 >= quizOrder.length;
      // 按词判定掌握：答对即 mastered，不再要求整轮全对
      apiPOST("/api/progress/" + USER_ID + "/" + correctWord.id + "?status=mastered", {});

      window._quizRetry = false;
      // 答完最后一题直接进成绩页，无需点「查看成绩」按钮
      nextBtn.style.display = "none";
      clearTimeout(window._quizAutoNext);
      window._quizAutoNext = setTimeout(function() { nextQuizQuestion(); }, isLast ? 2000 : 1200);
      return;
    }

    // ---- 答错 ----
    btnEl.style.background = "#fff2f0";
    btnEl.style.borderColor = "#ff4d4f";
    btnEl.style.color = "#ff4d4f";

    if (!window._quizRetry) {
      // 第一次答错：给首字母提示，让学生再试一次（脚手架：先给支架，不直接给答案）
      window._quizRetry = true;
      const correctText = mode === "en_to_cn" ? correctWord.chinese : correctWord.word;
      const firstChar = String(correctText).charAt(0);
      // 该选项禁用，其余恢复可点
      btnEl.style.pointerEvents = "none";
      document.querySelectorAll("#quiz-options button").forEach(function(b) {
        if (b !== btnEl) b.style.pointerEvents = "auto";
      });
      feedback.style.display = "block";
      feedback.style.background = "#fff7e6";
      feedback.style.color = "#ad6800";
      feedback.innerHTML = "<strong>💡 再想想~</strong><br>提示：正确答案以「<strong>" + escapeHtml(firstChar) + "</strong>」开头，再试一次吧！";
      Celebrate.answerWrong();  // 首次答错：提示音乐替代语音播报「再试一次」
      // 答错记为已学；若再试答对会升级为 mastered（后端状态只升不降）
      apiPOST("/api/progress/" + USER_ID + "/" + correctWord.id + "?status=learned", {});
      // 不打断连击计数，等最终结果再判定；不自动跳题，等学生再选
      clearTimeout(window._quizAutoNext);
      return;
    }

    // 第二次仍答错：才显示正确答案，记错进错词本
    document.querySelectorAll("#quiz-options button").forEach(function(b) {
      b.style.pointerEvents = "none";
    });
    const correctText = mode === "en_to_cn" ? correctWord.chinese : correctWord.word;
    document.querySelectorAll("#quiz-options button").forEach(function(b) {
      const span = b.querySelector("span:last-child");
      if (span && span.textContent.trim() === correctText) {
        b.style.background = "#f6ffed";
        b.style.borderColor = "#52c41a";
        b.style.color = "#52c41a";
      }
    });
    feedback.style.display = "block";
    feedback.style.background = "#fff2f0";
    feedback.style.color = "#ff4d4f";
    feedback.innerHTML = "<strong>❌ 不对哦~</strong><br>正确答案：<strong>" + correctText + "</strong>";
    Celebrate.answerWrong();  // 提示音乐替代语音播报「不对」
    apiPOST("/api/progress/" + USER_ID + "/" + correctWord.id + "?status=learned", {});
    comboCount = 0;
    hideCombo();
    Review.add(correctWord.id);
    window.quizAnswerMap[quizOrder[currentQuizIndex]] = { correct: false, retried: true };

    window._quizRetry = false;
    const isLast = currentQuizIndex + 1 >= quizOrder.length;
    // 答完最后一题直接进成绩页，无需点「查看成绩」按钮
    nextBtn.style.display = "none";
    clearTimeout(window._quizAutoNext);
    window._quizAutoNext = setTimeout(function() { nextQuizQuestion(); }, isLast ? 2000 : 2800);
  }

  function nextQuizQuestion() {
    clearTimeout(window._quizAutoNext);
    currentQuizIndex++;
    loadQuizQuestion();
  }

  function prevQuizQuestion() {
    clearTimeout(window._quizAutoNext);
    if (currentQuizIndex <= 0) return;
    // 「上一个」只切换题号，不改动答案映射、不产生任何统计记录
    comboCount = 0;
    hideCombo();
    currentQuizIndex--;
    loadQuizQuestion();
  }

  function resetQuizResults() {
    window.quizAnswerMap = {};
  }

  function showQuizSummary() {
    hideCombo();
    // 三态统计：答对/答错/跳过。跳过不写答案映射，既不算对也不算错；分母恒为题目数组长度。
    var stats = calcQuizStats(quizOrder, window.quizAnswerMap);
    const total = stats.total;
    const correct = stats.correct;
    const wrong = stats.wrong;
    const skipped = stats.skipped;
    const answered = stats.answered;      // 已作答 = correct + wrong
    const accuracy = stats.accuracy;      // 正确率（正确/已作答），无已答为 null
    const completion = stats.completion;  // 完成率（已作答/总题数）
    const noAnswer = answered === 0;      // 全部跳过 / 一题未答

    // 正确率：无已作答显示 -- 而非 0%；反馈文案按完成率分档，跳过不算错
    const accuracyText = noAnswer ? '--' : (accuracy + '%');
    const msgs = fiveTierMessage(stats);
    const emoji = fiveTierEmoji(stats);
    const subLine = correct + '/' + answered + ' 题正确 · 完成率 ' + completion + '%';
    // 主按钮：全跳过时改为「开始测验」
    const primaryBtn = noAnswer
      ? '<button class="btn btn-primary" style="width:100%;margin-bottom:10px" onclick="startQuiz()">▶ 开始测验</button>'
      : '<button class="btn btn-primary" style="width:100%;margin-bottom:10px" onclick="startQuiz()">🔄 再来一轮</button>';

    // 满分额外奖励：仅「全部作答且全部答对」才触发；全跳过不写成绩、不扣积分、不计连续天数
    if (!noAnswer && correct === total && total > 0) {
      const result = Points.earn('quiz_perfect');
      if (result.success) {
        setTimeout(() => {
          showPointsToast(result.points, Points.getMessage('quiz_perfect'));
          updatePointsDisplay();
        }, 500);
      }
    }

    const container = document.getElementById("quiz-options");
    container.innerHTML = '<div style="text-align:center;padding:40px 20px">' +
      '<div style="font-size:72px;margin-bottom:16px">' + emoji + '</div>' +
      '<div style="display:flex;justify-content:center;gap:32px;margin-bottom:8px">' +
        '<div><div style="font-size:36px;font-weight:800;color:#6c63ff;line-height:1.1">' + accuracyText + '</div><div style="font-size:12px;color:#999;margin-top:2px">正确率</div></div>' +
        '<div><div style="font-size:36px;font-weight:800;color:#52c41a;line-height:1.1">' + completion + '%</div><div style="font-size:12px;color:#999;margin-top:2px">完成率</div></div>' +
      '</div>' +
      '<div style="font-size:14px;color:#999;margin-bottom:24px">' + subLine + '</div>' +
      '<div style="font-size:16px;color:#555;margin-bottom:32px">' + msgs + '</div>' +
      '<div style="background:white;border-radius:16px;padding:18px 12px;box-shadow:0 2px 12px rgba(0,0,0,.06);margin-bottom:24px">' +
        '<div style="display:flex;align-items:center">' +
          '<div style="flex:1;text-align:center"><div style="font-size:24px;font-weight:700;color:#52c41a">' + correct + '</div><div style="font-size:11px;color:#999">正确</div></div>' +
          '<div style="width:1px;background:#eee;height:32px"></div>' +
          '<div style="flex:1;text-align:center"><div style="font-size:24px;font-weight:700;color:#ff4d4f">' + wrong + '</div><div style="font-size:11px;color:#999">错误</div></div>' +
          '<div style="width:1px;background:#eee;height:32px"></div>' +
          '<div style="flex:1;text-align:center"><div style="font-size:24px;font-weight:700;color:#faad14">' + skipped + '</div><div style="font-size:11px;color:#999">未答</div></div>' +
          '<div style="width:1px;background:#eee;height:32px"></div>' +
          '<div style="flex:1;text-align:center"><div style="font-size:24px;font-weight:700;color:#6c63ff">' + total + '</div><div style="font-size:11px;color:#999">总题数</div></div>' +
        '</div>' +
      '</div>' +
      primaryBtn +
      `<button class="btn btn-secondary nav-back-btn" style="width:100%;margin-bottom:8px;display:flex;align-items:center;justify-content:center;gap:6px" onclick="showWordList()" type="button" aria-label="返回单词表"><span class="nav-back-ico" aria-hidden="true">←</span> 返回单词表</button>` +
      `<button class="btn btn-secondary nav-back-btn" style="width:100%;display:flex;align-items:center;justify-content:center;gap:6px" onclick="backToHome()" type="button" aria-label="返回首页"><span class="nav-back-ico" aria-hidden="true">🏠</span> 返回首页</button>` +
    '</div>';
    document.getElementById("quiz-feedback").style.display = "none";
    document.getElementById("quiz-next-btn").style.display = "none";
    // 结算页只展示结算内容：隐藏题干、单词、听发音按钮等答题区元素
    const quizPromptEl = document.getElementById("quiz-prompt");
    const quizWordEl = document.getElementById("quiz-word");
    const quizSpeakBtn = document.getElementById("quiz-speak-btn");
    if (quizPromptEl) quizPromptEl.style.display = "none";
    if (quizWordEl) quizWordEl.style.display = "none";
    if (quizSpeakBtn && quizSpeakBtn.parentElement) quizSpeakBtn.parentElement.style.display = "none";
    // 隐藏跳过按钮
    const skipBtn = document.getElementById('quiz-skip-btn');
    if (skipBtn) skipBtn.parentElement.style.display = "none";
    // 隐藏题号提示
    document.getElementById("quiz-hint").style.display = "none";
    if (!noAnswer) Celebrate.result(accuracy);  // 仅实际作答才播结算音乐；全跳过不触发
  }

  function speakQuizWord() {
    // 获取当前测验题目对应的单词并朗读
    const wordId = quizOrder[currentQuizIndex];
    const w = currentWords.find(x => x.id === wordId);
    if (!w) return;
    // 无论哪种题型，「听发音」都播放英文单词发音
    speakWord(w.word);
  }







  function skipQuiz() {
    // 跳过不写答案；该题仍计入分母（汇总时按题目数组遍历，无映射即算未答）
    clearTimeout(window._quizAutoNext);
    currentQuizIndex++;
    // 最后一题跳过后 index 越界，loadQuizQuestion 自动进入成绩页
    loadQuizQuestion();
  }

  function showAnswer() {
    const wordId = quizOrder[currentQuizIndex];
    const w = currentWords.find(x => x.id === wordId);
    if (!w) return;
    let correct;
    if (currentQuizMode === "en_to_cn") correct = w.chinese;
    else correct = w.word;
    toast("答案：" + correct);
  }

  // ========== 选择题学习 ==========
  let cl_words = [];
  let cl_idx = 0;
  let cl_order = [];
  let clAnswers = {}; // { [单词id]: { correct } } —— 去重映射，替代旧的累加计数器
  let comboCount = 0;
  let clExtCtx = null; // 外部模块（KET/小托福/拼读）调用时的返回上下文 {title, onBack, scopeKey}

  // ========== 连击反馈 ==========
  function showCombo(n) {
    if (n < 2) { hideCombo(); return; }
    let el = document.getElementById('combo-float');
    if (!el) {
      el = document.createElement('div');
      el.id = 'combo-float';
      el.style.cssText = 'position:fixed;top:70px;left:50%;transform:translateX(-50%);z-index:9998;font-size:20px;font-weight:800;color:#ff7a00;background:#fff7e6;border:2px solid #ffc53d;border-radius:20px;padding:8px 18px;box-shadow:0 4px 16px rgba(255,122,0,.25);pointer-events:none;transition:opacity .2s';
      document.body.appendChild(el);
    }
    const icons = ['', '', '🔥', '🔥🔥', '🔥🔥🔥', '⚡'];
    const big = n >= 5 ? ' ⚡超神连击！' : (n >= 3 ? ' 连击！' : '');
    el.textContent = (icons[Math.min(n, 5)] || '🔥') + ' ' + n + ' 连击' + big;
    el.style.display = 'block';
    el.style.opacity = '1';
    el.style.animation = 'none';
    void el.offsetWidth; // 重排触发动画
    el.style.animation = 'combo-pop 0.35s ease';
    // 展示 1.2 秒后自动渐隐消失
    if (el._hideTimer) clearTimeout(el._hideTimer);
    el._hideTimer = setTimeout(function () {
      el.style.opacity = '0';
      setTimeout(function () { el.style.display = 'none'; el.style.opacity = '1'; }, 250);
    }, 1200);
    // 烟花粒子：超神(n>=5)更多更大
    spawnFireworks(el, n);
  }

  function spawnFireworks(hostEl, n) {
    if (!hostEl) return;
    const rect = hostEl.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const count = n >= 5 ? 20 : 14;
    const sizeBase = n >= 5 ? 10 : 7;
    const distance = n >= 5 ? 130 : 95;
    const colors = ['#ff7a00', '#ffc53d', '#ff4d4f', '#52c41a', '#1890ff', '#f759ab', '#9254de', '#faad14'];
    const docFrag = document.createDocumentFragment();
    const sparks = [];
    for (let i = 0; i < count; i++) {
      const sp = document.createElement('div');
      sp.className = 'combo-firework';
      const ang = (Math.PI * 2 * i) / count + (Math.random() * 0.4 - 0.2);
      const dist = distance * (0.7 + Math.random() * 0.5);
      sp.style.left = (cx - sizeBase / 2) + 'px';
      sp.style.top = (cy - sizeBase / 2) + 'px';
      sp.style.width = (sizeBase + Math.random() * 4) + 'px';
      sp.style.height = sp.style.width;
      sp.style.background = colors[i % colors.length];
      sp.style.setProperty('--fx', Math.cos(ang) * dist + 'px');
      sp.style.setProperty('--fy', Math.sin(ang) * dist + 'px');
      docFrag.appendChild(sp);
      sparks.push(sp);
    }
    document.body.appendChild(docFrag);
    setTimeout(function () {
      for (const s of sparks) if (s.parentNode) s.parentNode.removeChild(s);
    }, 1000);
  }
  function hideCombo() {
    const el = document.getElementById('combo-float');
    if (el) el.style.display = 'none';
  }

  function shuffle(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // ========== 通关庆祝：彩带动画 + 合成音效（无外部资源，尊重系统减弱动态设置） ==========
  const Celebrate = {
    COLORS: ['#4f9fff', '#6c63ff', '#ffd666', '#ff8fa3', '#7ce0c3', '#ffa94d'],
    cv: null, ctx: null, raf: 0, parts: [], _ac: null,

    _canvas() {
      if (!this.ctx) {
        var cv = document.createElement('canvas');
        cv.id = 'confetti-canvas';
        cv.setAttribute('aria-hidden', 'true');
        cv.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:9990;';
        document.body.appendChild(cv);
        this.cv = cv;
        this.ctx = cv.getContext && cv.getContext('2d');
      }
      return this.cv;
    },

    confetti(count) {
      try {
        if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        var cv = this._canvas();
        if (!cv || !this.ctx) return;
        var DPR = Math.min(2, window.devicePixelRatio || 1);
        var W = window.innerWidth, H = window.innerHeight;
        cv.width = W * DPR; cv.height = H * DPR;
        this.ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
        var self = this;
        this.parts = [];
        var total = count || 140;
        for (var i = 0; i < total; i++) {
          this.parts.push({
            x: W * (0.05 + Math.random() * 0.9),
            y: -20 - Math.random() * H * 0.3,
            vx: (Math.random() - 0.5) * 2.0,
            vy: 2.4 + Math.random() * 3.0,
            w: 6 + Math.random() * 6,
            h: 9 + Math.random() * 7,
            rot: Math.random() * Math.PI * 2,
            vr: (Math.random() - 0.5) * 0.24,
            sway: Math.random() * Math.PI * 2,
            swayV: 0.02 + Math.random() * 0.035,
            color: this.COLORS[i % this.COLORS.length]
          });
        }
        var t0 = 0;
        cancelAnimationFrame(this.raf);
        function frame(ts) {
          if (!t0) t0 = ts;
          var el = ts - t0;
          var ctx = self.ctx;
          ctx.clearRect(0, 0, W, H);
          var fade = el > 2300 ? Math.max(0, 1 - (el - 2300) / 900) : 1;
          var alive = 0;
          self.parts.forEach(function (p) {
            p.sway += p.swayV;
            p.x += p.vx + Math.sin(p.sway) * 0.8;
            p.y += p.vy;
            p.rot += p.vr;
            if (p.y < H + 24) alive++;
            ctx.save();
            ctx.globalAlpha = fade;
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot);
            ctx.fillStyle = p.color;
            ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
            ctx.restore();
          });
          if (alive > 0 && el < 3400) self.raf = requestAnimationFrame(frame);
          else ctx.clearRect(0, 0, W, H);
        }
        this.raf = requestAnimationFrame(frame);
      } catch (e) {}
    },

    // 胜利音阶 C5-E5-G5-C6（三角波主音 + 正弦八度泛音）
    chime() {
      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        var ctx = this._ac || (this._ac = new AC());
        if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
        var now = ctx.currentTime + 0.02;
        // 低通滤波柔化三角波高次谐波（"电子感"来源）；attack 30ms 消除咔哒爆音
        var lp = ctx.createBiquadFilter();
        lp.type = 'lowpass'; lp.frequency.value = 2600; lp.Q.value = 0.0001;
        lp.connect(ctx.destination);
        [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) {
          var t = now + i * 0.11;
          var o = ctx.createOscillator(), g = ctx.createGain();
          o.type = 'triangle'; o.frequency.value = f;
          g.gain.setValueAtTime(0, t);
          g.gain.linearRampToValueAtTime(0.20, t + 0.03);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
          o.connect(g); g.connect(lp);
          o.start(t); o.stop(t + 0.55);
          var o2 = ctx.createOscillator(), g2 = ctx.createGain();
          o2.type = 'sine'; o2.frequency.value = f * 2;
          g2.gain.setValueAtTime(0, t);
          g2.gain.linearRampToValueAtTime(0.05, t + 0.03);
          g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
          o2.connect(g2); g2.connect(lp);
          o2.start(t); o2.stop(t + 0.4);
        });
      } catch (e) {}
    },

    play() { this.confetti(); this.chime(); },

    // 通用发声：freqs 依次响，gap 为间隔秒
    _tone(freqs, gap, type, peak, decay) {
      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        var ctx = this._ac || (this._ac = new AC());
        if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
        var now = ctx.currentTime + 0.01;
        // 低通滤波柔化高次谐波，attack 30ms 消除咔哒爆音
        var lp = ctx.createBiquadFilter();
        lp.type = 'lowpass'; lp.frequency.value = 2600; lp.Q.value = 0.0001;
        lp.connect(ctx.destination);
        freqs.forEach(function (f, i) {
          var t = now + i * gap;
          var o = ctx.createOscillator(), g = ctx.createGain();
          o.type = type || 'triangle';
          o.frequency.value = f;
          g.gain.setValueAtTime(0, t);
          g.gain.linearRampToValueAtTime(peak, t + 0.03);
          g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
          o.connect(g); g.connect(lp);
          o.start(t); o.stop(t + decay + 0.05);
        });
      } catch (e) {}
    },

    // 答对：撒花 + 清脆上行两音（G5 → C6）
    correct() {
      this.confetti(90);
      this._tone([784, 1046.5], 0.1, 'triangle', 0.2, 0.26);
    },

    // 答错：低沉下行两音 + 轻微震动
    wrong() {
      this._tone([311, 233], 0.11, 'triangle', 0.17, 0.24);
      try { if (navigator && navigator.vibrate) navigator.vibrate([26, 40, 26]); } catch (e) {}
    },

    // 单词学习答对提示音乐：明亮上行三音（C5-E5-G5），不触发撒花以免频繁动画干扰
    answerCorrect() {
      this._tone([523.25, 659.25, 783.99], 0.085, 'triangle', 0.18, 0.24);
    },

    // 单词学习答错提示音乐：柔和下行三音（G4-E4-C4）
    answerWrong() {
      this._tone([392, 329.63, 261.63], 0.1, 'sine', 0.16, 0.28);
    },

    // 结算音乐通用播放：notes = [[频率, 起始秒, 时长秒], ...]，主音 + 高八度泛音叠加
    _melody: function (notes, type, peak) {
      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        var ctx = this._ac || (this._ac = new AC());
        if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
        var base = ctx.currentTime + 0.03;
        peak = peak || 0.18;
        // 低通滤波柔化高次谐波，attack 30ms 消除咔哒爆音
        var lp = ctx.createBiquadFilter();
        lp.type = 'lowpass'; lp.frequency.value = 2600; lp.Q.value = 0.0001;
        lp.connect(ctx.destination);
        for (var i = 0; i < notes.length; i++) {
          var f = notes[i][0], st = notes[i][1] || 0, dur = notes[i][2] || 0.3;
          var t = base + st;
          var o = ctx.createOscillator(), g = ctx.createGain();
          o.type = type || 'triangle'; o.frequency.value = f;
          g.gain.setValueAtTime(0, t);
          g.gain.linearRampToValueAtTime(peak, t + 0.03);
          g.gain.setValueAtTime(peak, t + Math.max(0.05, dur - 0.1));
          g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
          o.connect(g); g.connect(lp);
          o.start(t); o.stop(t + dur + 0.03);
          // 高八度正弦泛音，音色更饱满
          var o2 = ctx.createOscillator(), g2 = ctx.createGain();
          o2.type = 'sine'; o2.frequency.value = f * 2;
          g2.gain.setValueAtTime(0, t);
          g2.gain.linearRampToValueAtTime(peak * 0.24, t + 0.03);
          g2.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.8);
          o2.connect(g2); g2.connect(lp);
          o2.start(t); o2.stop(t + dur);
        }
      } catch (e) {}
    },

    // 胜利音乐：明亮上行大三和弦琶音 + 高音收尾（约 1.3 秒）
    victory: function () {
      this._melody([
        [523.25, 0.00, 0.24], // C5
        [659.25, 0.14, 0.24], // E5
        [783.99, 0.28, 0.24], // G5
        [1046.5, 0.42, 0.44], // C6
        [783.99, 0.68, 0.18], // G5
        [1046.5, 0.80, 0.52]  // C6 收尾
      ], 'triangle', 0.2);
    },

    // 失利音乐：柔和下行小调旋律，鼓励性质、不刺耳（约 1.2 秒）
    defeat: function () {
      this._melody([
        [440.00, 0.00, 0.28], // A4
        [392.00, 0.22, 0.28], // G4
        [349.23, 0.44, 0.28], // F4
        [261.63, 0.66, 0.58]  // C4 收尾
      ], 'sine', 0.16);
    },

    // 平局音乐：平稳同度双音
    draw: function () {
      this._melody([
        [523.25, 0.00, 0.34],
        [523.25, 0.26, 0.52]
      ], 'sine', 0.15);
    },

    // 结算音乐统一入口：按正确率判定（≥60% 胜利，否则失利）
    result: function (pct) {
      if (pct >= 60) this.victory();
      else this.defeat();
    }
  };

  // ========== 单元内 · 单词消消乐 ==========
  // 数据直接复用当前单元已加载的 currentWords，进度按「用户 + 单元」独立存本地
  const Match = {
    PER_ROUND: 8,      // 每局单词数（卡片数 = 该值 × 2）
    words: [],
    cleared: [],       // 本单元已消除过的单词 id（跨局累积）
    picked: [],
    matched: 0,
    total: 0,
    moves: 0,
    lock: false,
    finished: false,
    startAt: 0,
    timer: null,

    // 作用域：单元内消消乐 / KET 分类 / 拼读分组
    // scope = { type:'unit'|'ket'|'phonics', words:[], key:'', mount:元素, unitLabel:'本单元' }
    scope: null,
    _home: null,

    scopeWords() { return (this.scope && this.scope.words) || currentWords || []; },
    scopeKey() { return (this.scope && this.scope.key) || currentModule; },
    isUnit() { return !this.scope || this.scope.type === 'unit'; },
    unitLabel() { return (this.scope && this.scope.unitLabel) || '本单元'; },
    // 返回上一级节点页面的按钮文案：随游戏所属模块变化
    backLabel() {
      if (this.isUnit()) return '返回单词表';
      var t = this.scope && this.scope.type;
      if (t === 'ket') return (typeof ketCategoryBackLabel === 'function') ? ketCategoryBackLabel() : '返回分类';
      if (t === 'toefl') return '返回本类';
      if (t === 'toefl-plan') return '返回本天';
      if (t === 'phonics') return '返回本组';
      return '返回';
    },

    storeKey() { return 'match_cleared_' + USER_ID + '_' + this.scopeKey(); },

    loadCleared() {
      try {
        var raw = localStorage.getItem(this.storeKey());
        return raw ? JSON.parse(raw) : [];
      } catch (e) { return []; }
    },

    saveCleared() {
      try { localStorage.setItem(this.storeKey(), JSON.stringify(this.cleared)); } catch (e) {}
    },

    clearedCount() {
      var self = this;
      return this.scopeWords().filter(function (w) { return self.cleared.indexOf(String(w.id)) >= 0; }).length;
    },

    // 开始一局：fresh=true 表示清空本单元进度从头来
    start(opts) {
      opts = opts || {};
      // 清掉上一局可能未触发的延迟结算，避免重开/退出后被旧 finish 强行打断并重复计分
      if (this._finishTimer) { clearTimeout(this._finishTimer); this._finishTimer = null; }
      this._round = (this._round || 0) + 1;
      var pool = this.scopeWords();
      if (!this.scopeKey() || pool.length === 0) {
        toast('请先选择一个模块');
        learnMode = null;
        learnRestoreFn = null;
        switchView('home');
        return;
      }
      var loaded = opts.fresh ? [] : this.loadCleared();
      this.cleared = loaded.map(function (x) { return String(x); })
                           .filter(function (x) { return x !== 'NaN' && x !== 'undefined'; });
      this.saveCleared();

      var rest = pool.filter(function (w) { return this.cleared.indexOf(String(w.id)) < 0; }, this);
      if (rest.length === 0) {          // 一轮已全部消完，自动开启新一轮
        this.cleared = [];
        this.saveCleared();
        rest = pool.slice();
      }

      this.words = shuffle(rest.slice()).slice(0, Math.min(rest.length, this.PER_ROUND));
      this.total = this.words.length;
      this.matched = 0;
      this.moves = 0;
      this.picked = [];
      this.lock = false;
      this.finished = false;
      this.startAt = Date.now();

      var area = document.getElementById('match-game-area');
      if (!this._home && area) this._home = area.parentNode;
      if (this.isUnit()) {
        // 单元内：切到学习页并高亮消消乐 tab
        if (area && this._home && area.parentNode !== this._home) this._home.appendChild(area);
        switchView('learn');
        setActiveTab('match');
        document.getElementById('topbar-title').textContent = '🎴 单词消消乐';
        document.getElementById('learn-module-title').style.display = 'block';
        document.getElementById('word-list').style.display = 'none';
        document.getElementById('word-detail-area').style.display = 'none';
        document.getElementById('choice-learn-area').style.display = 'none';
        document.getElementById('spell-game-area').style.display = 'none';
        var _dA = document.getElementById('doodle-game-area');
        if (_dA) _dA.style.display = 'none';
        if (typeof Doodle !== 'undefined' && Doodle.scope) Doodle.exit();
        if (typeof Spell !== 'undefined' && Spell.scope) Spell.exit();
        document.getElementById('quiz-toggle-bar').style.display = '';
      } else {
        // KET / 拼读：游戏面板挂到对应页面容器内
        if (this.scope.mount && area) {
          this.scope.mount.appendChild(area);
          this.scope.mount.style.display = 'block';
        }
      }
      area.style.display = 'block';
      document.getElementById('match-result').style.display = 'none';
      document.getElementById('match-tip').style.display = 'block';
      document.getElementById('match-board').style.display = 'grid';
      document.getElementById('match-sub').textContent =
        '总计 ' + pool.length + ' 个 · 每局 ' + this.PER_ROUND + ' 个';
      var unitLabel = document.getElementById('match-unit-label');
      if (unitLabel) unitLabel.textContent = this.unitLabel();
      var backLabel = this.backLabel();
      var backBtns = [document.getElementById('match-back-btn')];
      backBtns.forEach(function (b) {
        if (!b) return;
        b.textContent = backLabel;
        b.setAttribute('aria-label', backLabel);   // 可见文案与读屏名称同步
      });

      this.renderBoard();
      this.updateHud();
      this.startTimer();
      if (window.scrollTo) window.scrollTo({ top: 0, behavior: 'smooth' });
    },

    nextRound() {
      var allDone = this.clearedCount() >= this.scopeWords().length;
      this.start({ fresh: allDone });
    },

    // 重开当前作用域（单元 / KET / 拼读）
    restart() {
      this.start({ fresh: true });
    },

    // 退出（用于 KET / 拼读作用域）：收起面板、恢复被隐藏的列表、计时停掉
    exit() {
      this.stopTimer();
      if (this._finishTimer) { clearTimeout(this._finishTimer); this._finishTimer = null; }
      this._round = (this._round || 0) + 1;  // 作废进行中的延迟结算
      var area = document.getElementById('match-game-area');
      if (area) {
        area.style.display = 'none';
        if (this._home && area.parentNode !== this._home) this._home.appendChild(area);
      }
      if (this.scope && this.scope.mount) this.scope.mount.style.display = 'none';
      this.restoreSiblings();
      this.scope = null;
      this.words = [];
      this.picked = [];
      this.finished = false;
      this.lock = false;
    },

    // 返回：单元内回单词表，其它作用域退出游戏
    backOut() {
      if (typeof EXT_FEATURE !== 'undefined' && EXT_FEATURE.active) {
        extFeatureRestore();
        if (typeof syncToeflPlanBackLabel === 'function') syncToeflPlanBackLabel();
        return;
      }
      var _t = this.scope && this.scope.type;
      if (this.isUnit()) {
        showWordList();
        if (typeof syncToeflPlanBackLabel === 'function') syncToeflPlanBackLabel();
        return;
      }
      this.exit();
      if (typeof syncToeflPlanBackLabel === 'function') syncToeflPlanBackLabel();
      // 模块功能：退出游戏后 tab 栏回到「单词表」高亮
    },

    hideSiblings(ids) {
      this._hidden = [];
      var self = this;
      (ids || []).forEach(function (id) {
        if (typeof EXT_FEATURE !== 'undefined' && EXT_FEATURE.active && extFeatureIsEntryId(id)) return;
        var el = document.getElementById(id);
        if (el && el.style.display !== 'none') {
          self._hidden.push({ el: el, display: el.style.display });
          el.style.display = 'none';
        }
      });
    },

    restoreSiblings() {
      (this._hidden || []).forEach(function (h) { h.el.style.display = h.display; });
      this._hidden = [];
    },

    stop() {
      this.stopTimer();
    },

    renderBoard() {
      var board = document.getElementById('match-board');
      board.innerHTML = '';
      var cards = [];
      this.words.forEach(function (w) {
        cards.push({ id: w.id, type: 'en', text: w.word, word: w.word });
        cards.push({ id: w.id, type: 'cn', text: (w.cn_short || w.chinese), word: w.word });
      });
      var n = cards.length;
      board.style.gridTemplateColumns = 'repeat(' + (n <= 6 ? 2 : 4) + ', minmax(0, 1fr))';

      var self = this;
      shuffle(cards).forEach(function (c, i) {
        var el = document.createElement('div');
        el.className = 'mcard ' + c.type;
        el.dataset.pid = c.id;
        el.dataset.type = c.type;
        el.dataset.word = c.word || '';
        el.textContent = c.type === 'en' ? capitalize(String(c.text)) : c.text;
        el.style.setProperty('--d', (i * 16) + 'ms');
        el.addEventListener('click', function () { self.onClick(el); });
        board.appendChild(el);
      });
    },

    onClick(el) {
      if (this.lock || this.finished) return;
      if (el.classList.contains('gone')) return;
      if (el.classList.contains('sel')) {         // 再点一次取消选中
        el.classList.remove('sel');
        this.picked = this.picked.filter(function (p) { return p !== el; });
        return;
      }
      if (el.dataset.type === 'en') speakWord(el.dataset.word);
      el.classList.add('sel');
      this.picked.push(el);
      if (this.picked.length < 2) return;

      var a = this.picked[0];
      var b = this.picked[1];
      this.picked = [];
      this.moves++;
      var ok = a.dataset.pid === b.dataset.pid && a.dataset.type !== b.dataset.type;
      if (ok) this.onMatch(a, b); else this.onMiss(a, b);
    },

    onMatch(a, b) {
      a.classList.remove('sel');
      b.classList.remove('sel');
      a.classList.add('gone');
      b.classList.add('gone');
      var id = String(a.dataset.pid);
      if (this.cleared.indexOf(id) < 0) {
        this.cleared.push(id);
        this.saveCleared();
      }
      this.matched++;
      this.updateHud();
      try { Celebrate._tone([784, 1046.5], 0.09, 'triangle', 0.18, 0.22); } catch (e) {}
      var self = this;
      var round = this._round;
      if (this.matched >= this.total) {
        this._finishTimer = setTimeout(function () {
          self._finishTimer = null;
          // 仅用 round 变化作废「已重开/退出」的旧结算，避免误结算与重复积分。
          // 注意：单元内消消乐的 scope 本来就是 null（isUnit() 正依赖此），
          // 绝不能把 !scope 当作作废条件，否则单元内消完不会 finish（不撒花/不结算）。
          if (round !== self._round) return;
          self.finish();
        }, 480);
      }
    },

    onMiss(a, b) {
      this.lock = true;
      a.classList.add('wrong');
      b.classList.add('wrong');
      try { Celebrate._tone([311, 233], 0.11, 'triangle', 0.14, 0.22); } catch (e) {}
      var self = this;
      setTimeout(function () {
        a.classList.remove('sel', 'wrong');
        b.classList.remove('sel', 'wrong');
        self.lock = false;
      }, 520);
    },

    updateHud() {
      var total = this.scopeWords().length;
      var cleared = this.clearedCount();
      document.getElementById('match-round').textContent = this.matched + '/' + this.total;
      document.getElementById('match-unit').textContent = cleared + '/' + total;
      document.getElementById('match-bar').style.width = (total ? (cleared / total * 100) : 0) + '%';
    },

    startTimer() {
      this.stopTimer();
      this.tick();
      var self = this;
      this.timer = setInterval(function () { self.tick(); }, 1000);
    },

    stopTimer() {
      if (this.timer) { clearInterval(this.timer); this.timer = null; }
    },

    tick() {
      var el = document.getElementById('match-time');
      if (!el) return;
      el.textContent = matchClock(Math.max(0, Math.round((Date.now() - this.startAt) / 1000)));
    },

    finish() {
      this.finished = true;
      this.stopTimer();
      Celebrate.play();            // 本局完成：彩带动画 + 胜利音效
      var sec = Math.max(1, Math.round((Date.now() - this.startAt) / 1000));
      var unitTotal = this.scopeWords().length;
      var cleared = this.clearedCount();
      var unitDone = cleared >= unitTotal;
      var acc = Math.round(this.total / Math.max(this.moves, this.total) * 100);
      var label = this.unitLabel();

      // 积分：每完成一局都加 match_round；整单元通关再额外加 match_clear
      var roundR = Points.earn('match_round');
      var clearR = unitDone ? Points.earn('match_clear', 'match_' + this.scopeKey()) : null;

      document.getElementById('match-board').style.display = 'none';
      document.getElementById('match-tip').style.display = 'none';
      document.getElementById('match-result').style.display = 'block';
      // 就地模式：stage 顶部已有统一返回按钮，隐藏结算页自带的返回按钮避免重复
      var mBack = document.getElementById('match-back-btn');
      if (mBack) mBack.style.display = (typeof EXT_FEATURE !== 'undefined' && EXT_FEATURE.active) ? 'none' : '';
      document.getElementById('match-res-emoji').textContent = unitDone ? '🎉' : '👍';
      document.getElementById('match-res-title').textContent = unitDone ? label + '完成！' : '本局完成！';

      var sub = document.getElementById('match-res-sub');
      var nextBtn = document.getElementById('match-next');
      if (unitDone) {
        sub.textContent = unitTotal + ' 个全部消除 · 用时 ' + matchClock(sec) + ' · 准确率 ' + acc + '%';
        nextBtn.textContent = '重玩' + label;
        if (clearR && clearR.success) showPointsToast(roundR.points + clearR.points, Points.getMessage('match_clear'));
      } else {
        sub.textContent = '本局 ' + this.total + ' 个已消完，' + label + '还剩 ' + (unitTotal - cleared) + ' 个，再来一局吧';
        nextBtn.textContent = '继续下一局';
        if (roundR && roundR.success) showPointsToast(roundR.points, Points.getMessage('match_round'));
      }
      updatePointsDisplay();
    }
  };

  function matchClock(sec) {
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    return m + ':' + (s < 10 ? '0' + s : s);
  }

  // 进入单元内的消消乐（fresh=true 时重开本单元）
  function startWordMatch(fresh) {
    learnMode = 'match';
    learnRestoreFn = restoreMatchView;
    Match.start({ fresh: !!fresh });
  }

  // 切到其它学习子页时收起游戏，避免计时继续跑
  function hideMatchGame() {
    var area = document.getElementById('match-game-area');
    if (area) area.style.display = 'none';
    Match.stop();
  }

  // ---- 消消乐通用：把各种来源的词表统一成 {id, word, chinese} ----
  function toMatchWords(list) {
    return (list || []).map(function (w, i) {
      return {
        id: (w.id != null ? w.id : ('mw' + i + '_' + String(w.word || w.w || ''))),
        word: String(w.word || w.w || '').trim(),
        chinese: String(w.chinese || w.c || '').trim(),
        cn_short: w.cn_short || ''
      };
    }).filter(function (x) { return x.word && x.chinese; });
  }

  // ---- KET 分类消消乐 ----
  function startKetMatch() {
    const words = toMatchWords(ketCurrentItems);
    if (words.length < 2) { toast('本类内容太少，玩不了消消乐'); try { extFeatureRestore(); } catch (e) {} return; }
    Match.exit();
    closeKetReading();               // 玩消消乐时不显示短文阅读
    Match.scope = {
      type: 'ket',
      words: words,
      key: 'ket_' + (ketCurrentCategory || ''),
      mount: document.getElementById('ket-match-area'),
      unitLabel: '本类'
    };
    Match.hideSiblings(['ket-content-list', 'ket-quiz-entry', 'ket-pagination']);
    Match.start({});
    if (window.scrollTo) window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // ---- 自然拼读分组消消乐 ----
  function startPhonicsMatch() {
    const words = toMatchWords(phonicsGroupWords(phonicsCurrentGroup));
    if (words.length < 2) { toast('本组单词太少，玩不了消消乐'); try { extFeatureRestore(); } catch (e) {} return; }
    Match.exit();
    Match.scope = {
      type: 'phonics',
      words: words,
      key: 'phonics_' + (phonicsCurrentGroup && phonicsCurrentGroup.id || ''),
      mount: document.getElementById('phonics-match-area'),
      unitLabel: '本组'
    };
    Match.hideSiblings(['phonics-lesson-list', 'phonics-match-entry']);
    Match.start({});
    if (window.scrollTo) window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // 拼读分组下所有课时里的代表词，去重后平铺
  function phonicsGroupWords(group) {
    const out = [];
    const seen = {};
    ((group && group.lessons) || []).forEach(function (lesson) {
      (lesson.words || []).forEach(function (w) {
        const key = String(w.w || '').toLowerCase();
        if (!key || seen[key]) return;
        seen[key] = 1;
        out.push({ word: w.w, chinese: w.c });
      });
    });
    return out;
  }

  function startChoiceLearn(extWords, extOpts, onlyWordId) {
    // 外部调用（KET/小托福/拼读）时，extWords 提供词表，extOpts 提供标题与返回回调
    const isExt = !!(extWords && extWords.length);
    // 记录 learn 视图真实来源，供底部导航高亮使用（KET / 小托福 / 拼读 / 课文）
    var _extNav = (extOpts && extOpts.view) || '';
    navLearnModule = (isExt && (_extNav === 'ket' || _extNav === 'toefl' || _extNav === 'phonics')) ? _extNav : 'home';
    if (!isExt && (!currentModule || currentWords.length === 0)) {
      toast('请先选择一个模块');
      switchView('home');
      return;
    }
    learnMode = 'choice';
    // 外部调用时不设 restoreChoiceView，避免 switchView('learn') 时 restoreLearnView 把隐藏的 tab 栏/标题重新显示出来
    learnRestoreFn = isExt ? null : restoreChoiceView;
    cl_words = isExt ? toMatchWords(extWords) : [...currentWords];
    if (cl_words.length < 2) { toast('单词太少，暂时学不了'); return; }
    cl_idx = 0;
    clAnswers = {};
    comboCount = 0;
    hideCombo();
    const ids = cl_words.map(w => w.id);
    // onlyWordId：只针对这一个词出题（cl_words 仍保留全部词用于生成干扰项）
    cl_order = (onlyWordId != null && ids.indexOf(onlyWordId) !== -1) ? [onlyWordId] : shuffle(ids);
    setActiveTab('choice');
    document.getElementById('word-list').style.display = 'none';
    document.getElementById('word-detail-area').style.display = 'none';
    document.getElementById('match-game-area').style.display = 'none';
    Match.stop();
    document.getElementById('spell-game-area').style.display = 'none';
    var _dA2 = document.getElementById('doodle-game-area');
    if (_dA2) _dA2.style.display = 'none';
    if (typeof Doodle !== 'undefined' && Doodle.scope) Doodle.exit();
    if (typeof Spell !== 'undefined' && Spell.scope) Spell.exit();
    // 外部调用：隐藏课文专属的 tab 栏、模块标题与「返回首页」按钮，记录返回上下文
    if (isExt) {
      clExtCtx = { title: (extOpts && extOpts.title) || '🎯 单词学习', onBack: (extOpts && extOpts.onBack) || null, scopeKey: (extOpts && extOpts.scopeKey) || '', view: (extOpts && extOpts.view) || '' };
      document.getElementById('quiz-toggle-bar').style.display = 'none';
      document.getElementById('learn-module-title').style.display = 'none';
      const _bh = document.getElementById('learn-back-home');
      if (_bh) _bh.style.display = 'none';
    } else {
      clExtCtx = null;
      document.getElementById('quiz-toggle-bar').style.display = '';
      document.getElementById('learn-module-title').style.display = '';
      const _bh = document.getElementById('learn-back-home');
      if (_bh) _bh.style.display = '';
    }
    const area = document.getElementById('choice-learn-area');
    area.style.display = 'block';
    switchView('learn');
    document.getElementById('topbar-title').textContent = (clExtCtx && clExtCtx.title) || '🎯 开始学习';
    loadChoiceQuestion();
  }

  function loadChoiceQuestion() {
    clearTimeout(window._clAutoNext);
    syncLearnBackLabel();
    if (cl_idx >= cl_order.length) {
      showChoiceSummary();
      return;
    }
    const wordId = cl_order[cl_idx];
    const word = cl_words.find(w => w.id === wordId);
    if (!word) { cl_idx++; loadChoiceQuestion(); return; }
    const roll = Math.random();
    const mode = roll < 0.34 ? 'en2cn' : (roll < 0.67 ? 'cn2en' : 'listen');
    const others = cl_words.filter(w => w.id !== wordId);
    const mode0Text = word.chinese;
    const mode1Text = word.word;
    const disCn = pickDistractors(others, mode0Text, 'chinese', 3);
    const disEn = pickDistractors(others, mode1Text, 'word', 3);
    let options;
    if (mode === 'en2cn') {
      options = shuffle([
        { text: word.chinese, correct: true },
        ...disCn.map(d => ({ text: d.chinese, correct: false }))
      ]);
    } else {
      // cn2en 与 listen 都是英文选项
      options = shuffle([
        { text: word.word, correct: true },
        ...disEn.map(d => ({ text: d.word, correct: false }))
      ]);
    }
    const prompt = mode === 'en2cn' ? '这个单词的中文是？' : (mode === 'listen' ? '听发音，选出对应的英文单词' : '这个中文的英文是？');
    const question = mode === 'en2cn' ? capitalize(word.word) : word.chinese;
    const pct = Math.round((cl_idx / cl_order.length) * 100);
    if (mode === 'en2cn') setTimeout(function() { speakWord(word.word); }, 100);
    if (mode === 'listen') setTimeout(function() { speakWord(word.word); }, 300);

    const esc = function(s) { return String(s == null ? '' : s).replace(/'/g, "\\'"); };

    const area = document.getElementById('choice-learn-area');
    // 外部模块（KET/小托福/拼读，含40天计划）做题过程中提供返回按钮，随时返回来源页
    var clBackLabel = (clExtCtx && clExtCtx.view === 'ket') ? ketCategoryBackLabel()
      : ((clExtCtx && clExtCtx.view === 'phonics') ? '返回本组'
      : ((typeof EXT_FEATURE !== 'undefined' && EXT_FEATURE.active && EXT_FEATURE.module === 'toefl-plan') ? '返回本天'
      : ((clExtCtx && clExtCtx.view === 'toefl') ? '返回本类' : '返回')));
    // 就地模式由 stage 顶部统一提供返回按钮（返回本类/本组/本天），此处不再重复生成返回条
    var _clPlanInline = (typeof EXT_FEATURE !== 'undefined' && EXT_FEATURE.active
      && (EXT_FEATURE.module === 'toefl-plan' || EXT_FEATURE.module === 'ket'
        || EXT_FEATURE.module === 'toefl' || EXT_FEATURE.module === 'phonics'));
    const clBackBar = (clExtCtx && !_clPlanInline)
      ? '<div style="margin-bottom:10px"><button class="btn btn-secondary nav-back-btn" style="position:static;display:inline-flex;align-items:center;gap:6px;padding:8px 16px;font-size:14px;border-radius:999px;font-weight:600" onclick="clBackToModule()" type="button" aria-label="返回"><span class="nav-back-ico" aria-hidden="true">←</span> ' + clBackLabel + '</button></div>'
      : '';
    area.innerHTML = clBackBar +
      '<div class="cl-meta"><span class="keep">总计 ' + cl_words.length + ' 个单词</span></div>' +
      '<div style="display:flex;align-items:center;gap:10px;margin-bottom:8px">' +
      '<div style="flex:1;height:6px;background:#eee;border-radius:3px;overflow:hidden">' +
        '<div style="height:100%;background:linear-gradient(90deg,#4f9fff,#6c63ff);width:' + pct + '%;border-radius:3px;transition:width .3s"></div>' +
      '</div>' +
      '<span style="font-size:12px;color:#999">' + (cl_idx + 1) + '/' + cl_order.length + '</span>' +
    '</div>' +
    '<div style="text-align:center;margin-bottom:8px">' +
      '<div style="font-size:40px;font-weight:800;color:#333;margin-bottom:4px">' + question + '</div>' +
      '<button class="speak-btn" onclick="speakChoiceWord(\'' + esc(mode) + '\',\'' + esc(wordId) + '\')" style="margin:0 auto">🔊 听发音</button>' +
      '<div style="font-size:14px;color:#999;margin-top:4px">' + prompt + '</div>' +
    '</div>' +
    '<div id="choice-options" style="display:flex;flex-direction:column;gap:10px;margin-top:16px"></div>' +
    '<div id="choice-feedback" style="display:none;margin-top:12px;text-align:center;padding:14px;border-radius:12px;font-size:15px;line-height:1.5"></div>' +
    '<div style="display:flex;gap:10px;margin-top:12px">' +
      '<button id="cl-prev-btn" class="quiz-nav-btn" style="flex:1;display:none" onclick="prevChoiceQuestion()">⬅️ 上一题</button>' +
      '<button class="quiz-nav-btn" style="flex:1" onclick="clSkipQuestion()">⏭ 跳过</button>' +
      '<button id="cl-next-btn" class="quiz-nav-btn" style="flex:1;display:none" onclick="clNextQuestion()">下一题 ➡️</button>' +
    '</div>';

    const prevBtn = document.getElementById('cl-prev-btn');
    if (prevBtn) prevBtn.style.display = cl_idx > 0 ? 'inline-flex' : 'none';

    const optsContainer = document.getElementById('choice-options');
    const labels = ['A', 'B', 'C', 'D'];
    options.forEach(function(opt, i) {
      const btn = document.createElement('button');
      btn.className = 'choice-opt-btn';
      btn.style.cssText = 'width:100%;text-align:left;padding:14px 18px;font-size:16px;border-radius:12px;background:white;border:2px solid #e8eeff;color:#333;cursor:pointer;transition:all .15s';
      btn.innerHTML = '<span style="display:inline-block;width:28px;height:28px;border-radius:50%;background:#f0f4ff;color:#6c63ff;font-size:13px;text-align:center;line-height:28px;font-weight:700;margin-right:10px;flex-shrink:0">' + labels[i] + '</span><span>' + opt.text + '</span>';
      btn.onclick = (function(o) {
        return function(e) { handleChoiceAnswer(o, word, mode, e && e.currentTarget ? e.currentTarget : this); };
      })(opt);
      optsContainer.appendChild(btn);
    });
    // 切题重绘后校正视口，避免连续点跳过时题卡被顶栏遮挡
    stabilizeQuizScroll('#view-learn', '#choice-learn-area .cl-meta');
  }

  function speakChoiceWord(mode, wordId) {
    // onclick 传入的 wordId 是字符串；课文模块词 id 为数字，需转字符串比较，否则严格相等匹配失败
    const w = cl_words.find(function(x) { return String(x.id) === String(wordId); });
    if (!w) return;
    // 无论哪种题型，「听发音」都播放英文单词发音
    speakWord(w.word);
  }

  function handleChoiceAnswer(opt, word, mode, clickedBtn) {
    var _btn = clickedBtn || (typeof event !== 'undefined' ? event.target : null);
    document.querySelectorAll('.choice-opt-btn').forEach(function(b) { b.style.pointerEvents = 'none'; });
    const feedback = document.getElementById('choice-feedback');
    const nextBtn = document.getElementById('cl-next-btn');
    const isCorrect = opt.correct;
    // 按单词 id 覆盖式记录最终答案，回退重答只覆盖不追加
    clAnswers[word.id] = { correct: isCorrect };

    if (isCorrect) {
      comboCount++;
      showCombo(comboCount);
      clStyle(feedback, '#f6ffed', '#52c41a', '<strong>✅ 正确！</strong><br>' + (mode === 'en2cn' ? capitalize(word.word) + ' = ' + word.chinese : word.chinese + ' = ' + capitalize(word.word)));
      clStyleBtn(_btn, '#f6ffed', '#52c41a');
      Celebrate.answerCorrect();  // 提示音乐替代语音播报「正确」
      // 按词判定掌握：答对的词即标记 mastered（不再要求整轮全对，避免一题错导致全轮 0 掌握）
      saveChoiceProgress(word.id, 'mastered');
    } else {
      clStyle(feedback, '#fff2f0', '#ff4d4f', '<strong>❌ 不对哦~</strong><br>正确答案：<strong>' + (mode === 'en2cn' ? word.chinese : capitalize(word.word)) + '</strong>');
      // 高亮正确答案
      document.querySelectorAll('.choice-opt-btn span:last-child').forEach(function(span) {
        const txt = span.textContent.trim();
        const correctTxt = mode === 'en2cn' ? word.chinese : word.word;
        if (txt === correctTxt) {
          span.parentElement.style.background = '#f6ffed';
          span.parentElement.style.borderColor = '#52c41a';
          span.parentElement.style.color = '#52c41a';
        }
      });
      // 标红选错的
      if (_btn) {
        _btn.style.background = '#fff2f0';
        _btn.style.borderColor = '#ff4d4f';
        _btn.style.color = '#ff4d4f';
      }
      Celebrate.answerWrong();  // 提示音乐替代语音播报「不对」
      comboCount = 0;
      hideCombo();
      // 答错记为已学（曾掌握过的词依然保持 mastered，不因一次答错回退）
      saveChoiceProgress(word.id, 'learned');
      // 外部模块（KET/小托福/拼读）的单词 id 不在课文词表里，跳过错词本，避免污染
      if (!clExtCtx) Review.add(word.id);
    }

    // 答完最后一题直接进成绩页（短暂展示答案后自动跳，无需点「查看成绩」）
    nextBtn.style.display = 'none';
    clearTimeout(window._clAutoNext);
    window._clAutoNext = setTimeout(function() { clNextQuestion(); }, isCorrect ? 1200 : 2800);
  }

  function clSkipQuestion() {
    clearTimeout(window._clAutoNext);
    // 跳过不写答案；该题仍计入分母（按题目数组遍历时无映射即算未答）
    cl_idx++;
    loadChoiceQuestion();
  }

  function clStyle(el, bg, color, html) {
    el.style.display = 'block';
    el.style.background = bg;
    el.style.color = color;
    el.innerHTML = html;
  }

  function clStyleBtn(btn, bg, color) {
    btn.style.background = bg;
    btn.style.borderColor = color;
    btn.style.color = color;
  }

  // 外部模块（KET/小托福/拼读）进度写入 localStorage；状态只升不降，与后端 RANK 规则一致
  function writeExtProgress(scopeKey, wordIds, status) {
    try {
      const key = 'wordlearn_' + USER_ID;
      const all = JSON.parse(localStorage.getItem(key) || '{}');
      const bucket = all[scopeKey] || (all[scopeKey] = {});
      const RANK = { learned: 1, mastered: 2 };
      (Array.isArray(wordIds) ? wordIds : [wordIds]).map(String).forEach(function (id) {
        if ((RANK[status] || 0) >= (RANK[bucket[id]] || 0)) bucket[id] = status;
      });
      localStorage.setItem(key, JSON.stringify(all));
    } catch (e) {}
  }

  // 跟读评分记录（独立 key，不污染 wordlearn_ 掌握度统计）
  // 结构：{ "phonics_<groupId>": { "<word>": { s:最近分数, w:未读对词[], t:时间戳, n:累计次数 } } }
  function raGetRecords(scope) {
    try {
      const all = JSON.parse(localStorage.getItem('rarecord_' + USER_ID) || '{}');
      return all[scope] || {};
    } catch (e) { return {}; }
  }
  function raSaveRecord(scope, key, score, wrong) {
    if (!scope || !key) return;
    try {
      const ck = 'rarecord_' + USER_ID;
      const all = JSON.parse(localStorage.getItem(ck) || '{}');
      const bucket = all[scope] || (all[scope] = {});
      const prev = bucket[key] || {};
      bucket[key] = {
        s: Math.round(score),
        w: (Array.isArray(wrong) ? wrong : []).slice(0, 4),
        t: Date.now(),
        n: (prev.n || 0) + 1
      };
      localStorage.setItem(ck, JSON.stringify(all));
    } catch (e) {}
  }

  async function saveChoiceProgress(wordId, status) {
    status = status || 'learned';
    // 外部模块学习：进度写入 localStorage，避免污染课文进度
    if (clExtCtx && clExtCtx.scopeKey) {
      writeExtProgress(clExtCtx.scopeKey, wordId, status);
      return;
    }
    try {
      await apiPOST('/api/progress/' + USER_ID + '/' + wordId + '?status=' + status, {});
    } catch(e) {}
  }

  function clNextQuestion() {
    clearTimeout(window._clAutoNext);
    cl_idx++;
    loadChoiceQuestion();
  }

  function prevChoiceQuestion() {
    clearTimeout(window._clAutoNext);
    if (cl_idx > 0) cl_idx--;
    loadChoiceQuestion();
  }

  function showChoiceSummary() {
    hideCombo();
    // 三态统计：答对/答错/跳过。跳过不写答案映射，既不算对也不算错；分母恒为题目数组长度。
    var stats = calcQuizStats(cl_order, clAnswers);
    const total = stats.total;
    const correct = stats.correct;
    const wrong = stats.wrong;
    const skipped = stats.skipped;
    const answered = stats.answered;          // 已作答 = correct + wrong
    const accuracy = stats.accuracy;          // 正确率（正确/已作答），无已答为 null
    const completion = stats.completion;      // 完成率（已作答/总题数）
    const noAnswer = answered === 0;          // 全部跳过 / 一题未答

    // 正确率：无已作答显示 -- 而非 0%；有作答显示整数百分比
    const accuracyText = noAnswer ? '--' : (accuracy + '%');
    // 反馈文案按完成率分档（不是按正确率），跳过不算错
    const msgs = fiveTierMessage(stats);
    const emoji = fiveTierEmoji(stats);
    const subLine = correct + '/' + answered + ' 题正确 · 完成率 ' + completion + '%';
    // 主按钮：无作答时改为「开始学习」，有作答时保持「再来一轮」
    const primaryBtn = noAnswer
      ? '<button class="btn btn-primary" style="width:100%;margin-bottom:10px" onclick="clRestartLearn()">▶ 开始学习</button>'
      : '<button class="btn btn-primary" style="width:100%;margin-bottom:10px" onclick="clRestartLearn()">🔄 再来一轮</button>';

    // 边界：一题未答时，不写成绩记录、不扣积分、不计连续天数 —— 这些副作用本就只在答题/结算时产生，
    // 此处仅跳过结算音乐（Celebrate.result），确保全跳过的结果页不产生任何结算行为。
    const area = document.getElementById('choice-learn-area');
    area.innerHTML = '<div style="text-align:center;padding:40px 20px">' +
      '<div style="font-size:72px;margin-bottom:16px">' + emoji + '</div>' +
      '<div style="display:flex;justify-content:center;gap:32px;margin-bottom:8px">' +
        '<div><div style="font-size:36px;font-weight:800;color:#6c63ff;line-height:1.1">' + accuracyText + '</div><div style="font-size:12px;color:#999;margin-top:2px">正确率</div></div>' +
        '<div><div style="font-size:36px;font-weight:800;color:#52c41a;line-height:1.1">' + completion + '%</div><div style="font-size:12px;color:#999;margin-top:2px">完成率</div></div>' +
      '</div>' +
      '<div style="font-size:14px;color:#999;margin-bottom:24px">' + subLine + '</div>' +
      '<div style="font-size:16px;color:#555;margin-bottom:32px">' + msgs + '</div>' +
      '<div style="background:white;border-radius:16px;padding:18px 12px;box-shadow:0 2px 12px rgba(0,0,0,.06);margin-bottom:24px">' +
        '<div style="display:flex;align-items:center">' +
          '<div style="flex:1;text-align:center"><div style="font-size:24px;font-weight:700;color:#52c41a">' + correct + '</div><div style="font-size:11px;color:#999">正确</div></div>' +
          '<div style="width:1px;background:#eee;height:32px"></div>' +
          '<div style="flex:1;text-align:center"><div style="font-size:24px;font-weight:700;color:#ff4d4f">' + wrong + '</div><div style="font-size:11px;color:#999">错误</div></div>' +
          '<div style="width:1px;background:#eee;height:32px"></div>' +
          '<div style="flex:1;text-align:center"><div style="font-size:24px;font-weight:700;color:#faad14">' + skipped + '</div><div style="font-size:11px;color:#999">未答</div></div>' +
          '<div style="width:1px;background:#eee;height:32px"></div>' +
          '<div style="flex:1;text-align:center"><div style="font-size:24px;font-weight:700;color:#6c63ff">' + total + '</div><div style="font-size:11px;color:#999">总题数</div></div>' +
        '</div>' +
      '</div>' +
      primaryBtn +
      clSummaryBackBtn() +
    '</div>';
    if (!noAnswer) Celebrate.result(accuracy);  // 仅实际作答才播结算音乐；全跳过不触发
  }

  // 再来一轮：保留当前词表与外部上下文重开
  function clRestartLearn() {
    if (clExtCtx) {
      startChoiceLearn(cl_words, { title: clExtCtx.title, onBack: clExtCtx.onBack, scopeKey: clExtCtx.scopeKey, view: clExtCtx.view });
    } else {
      startChoiceLearn();
    }
  }

  // 总结页返回按钮：外部调用返回各自分类页，课文返回单词表/首页
  function clSummaryBackBtn() {
    // 就地模式：stage 顶部已有统一「返回本类/本组/本天」按钮，结算页不再重复显示返回
    if (typeof EXT_FEATURE !== 'undefined' && EXT_FEATURE.active && EXT_FEATURE.inlineView === 'learn') return '';
    if (clExtCtx) {
      var _clBack = clExtCtx.view === 'ket' ? ketCategoryBackLabel()
        : ((typeof EXT_FEATURE !== 'undefined' && EXT_FEATURE.active && EXT_FEATURE.module === 'toefl-plan') ? '返回本天'
        : (clExtCtx.view === 'phonics' ? '返回本组' : (clExtCtx.view === 'toefl' ? '返回本类' : '返回')));
      return '<button class="btn btn-secondary nav-back-btn" style="width:100%;display:flex;align-items:center;justify-content:center;gap:6px" onclick="clBackToModule()" type="button" aria-label="返回"><span class="nav-back-ico" aria-hidden="true">←</span> ' + _clBack + '</button>';
    }
    return '<button class="btn btn-secondary nav-back-btn" style="width:100%;margin-bottom:8px;display:flex;align-items:center;justify-content:center;gap:6px;font-weight:500" onclick="showWordList()" type="button" aria-label="返回单词表"><span class="nav-back-ico" aria-hidden="true">←</span> 返回单词表</button>' +
      '<button class="btn btn-secondary nav-back-btn" style="width:100%;display:flex;align-items:center;justify-content:center;gap:6px" onclick="backToHome()" type="button" aria-label="返回首页"><span class="nav-back-ico" aria-hidden="true">🏠</span> 返回首页</button>';
  }

  // 外部模块学习结束，返回各自分类/分组页
  function clBackToModule() {
    const ctx = clExtCtx;
    clExtCtx = null;
    // 就地模式：只收起就地内容，回到来源页单词列表（如拼读本组），不跳分组/分类列表
    if (typeof EXT_FEATURE !== 'undefined' && EXT_FEATURE.active && EXT_FEATURE.inlineView === 'learn') {
      try { extFeatureRestore(); } catch (e) {}
      return;
    }
    // 还原课文视图的 tab 栏、标题与返回按钮
    document.getElementById('quiz-toggle-bar').style.display = '';
    document.getElementById('learn-module-title').style.display = '';
    const _bh = document.getElementById('learn-back-home');
    if (_bh) _bh.style.display = '';
    if (ctx && ctx.onBack) {
      // 先切回对应模块视图，再执行返回函数（返回函数内部操作该模块的 DOM）
      if (ctx.view) switchView(ctx.view);
      ctx.onBack();
    } else {
      switchView('home');
    }
  }

  function showLessonList() {
    // 明确回课文模块列表，避免 showTextbookList() 按 currentModule 智能跳到别的模块
    showTextbookList(true);
  }

  // ---- KET 单词学习入口 ----
  function startKetLearn() {
    const words = toMatchWords(ketCurrentItems);
    if (words.length < 2) { toast('本类单词太少，暂时学不了'); try { extFeatureRestore(); } catch (e) {} return; }
    startChoiceLearn(words, { title: '🎯 ' + (ketCurrentCategory || 'KET') + ' 单词学习', scopeKey: 'ket_' + (ketCurrentCategory || ''), onBack: backToKetCategoryDetail, view: 'ket' });
  }

  function startKetPk(challenge) {
    const words = toMatchWords(ketCurrentItems);
    if (words.length < 2) { toast('本类单词太少，玩不了 PK'); try { extFeatureRestore(); } catch (e) {} return; }
    const opts = { title: (ketCurrentCategory || 'KET') + ' 词汇', scopeKey: 'ket_' + (ketCurrentCategory || ''), backFn: backToKetCategoryDetail, view: 'ket' };
    if (challenge) PK.startChallenge(words, opts); else PK.start(words, opts);
  }

  // ---- 小托福单词学习入口 ----
  function startToeflLearn() {
    const words = toMatchWords(toeflCurrentItems);
    if (words.length < 2) { toast('本类单词太少，暂时学不了'); try { extFeatureRestore(); } catch (e) {} return; }
    startChoiceLearn(words, { title: '🎯 ' + (toeflCurrentCategory || '小托福') + ' 单词学习', scopeKey: 'toefl_' + (toeflCurrentCategory || ''), onBack: backToToeflCategories, view: 'toefl' });
  }

  function startToeflPk(challenge) {
    const words = toMatchWords(toeflCurrentItems);
    if (words.length < 2) { toast('本类单词太少，玩不了 PK'); try { extFeatureRestore(); } catch (e) {} return; }
    const inPlan = (typeof toeflPlanActive !== 'undefined' && toeflPlanActive);
    const opts = {
      title: (toeflCurrentCategory || '小托福') + ' 词汇',
      scopeKey: 'toefl_' + (toeflCurrentCategory || ''),
      backFn: backToToeflCategories,
      view: 'toefl',
      backLabel: inPlan ? '返回计划' : '返回本类'
    };
    if (challenge) PK.startChallenge(words, opts); else PK.start(words, opts);
  }

  // ---- 自然拼读单词学习入口 ----
  function startPhonicsLearn() {
    if (!phonicsCurrentGroup) { toast('请先选择一个拼读分组'); try { extFeatureRestore(); } catch (e) {} return; }
    const words = toMatchWords(phonicsGroupWords(phonicsCurrentGroup));
    if (words.length < 2) { toast('本组单词太少，暂时学不了'); try { extFeatureRestore(); } catch (e) {} return; }
    startChoiceLearn(words, { title: '🎯 ' + (phonicsCurrentGroup.title || '拼读') + ' 单词学习', scopeKey: 'phonics_' + (phonicsCurrentGroup.id || ''), onBack: backToPhonicsGroups, view: 'phonics' });
  }

  function startPhonicsPk(challenge) {
    if (!phonicsCurrentGroup) { toast('请先选择一个拼读分组'); try { extFeatureRestore(); } catch (e) {} return; }
    const words = toMatchWords(phonicsGroupWords(phonicsCurrentGroup));
    if (words.length < 2) { toast('本组单词太少，玩不了 PK'); try { extFeatureRestore(); } catch (e) {} return; }
    const opts = { title: (phonicsCurrentGroup.title || '拼读') + ' 词汇', scopeKey: 'phonics_' + (phonicsCurrentGroup.id || ''), backFn: backToPhonicsGroups, view: 'phonics', backLabel: '返回本组' };
    if (challenge) PK.startChallenge(words, opts); else PK.start(words, opts);
  }

  // ---- 年级课本（home）单词 PK 入口：复用当前单元词库 currentWords ----
  function startHomePk(challenge) {
    if (!currentModule || !currentWords || currentWords.length < 2) {
      toast('请先选择一个单元（单词太少也玩不了 PK）');
      return;
    }
    setActiveTab(challenge ? 'homepkfriend' : 'homepk');
    const words = toMatchWords(currentWords);
    const opts = {
      title: (moduleLabel(currentModule) || currentModule || '本单元') + ' 词汇',
      scopeKey: 'unit_' + (currentModule || ''),
      backFn: showWordList,
      view: 'home',
      backLabel: '返回词表'
    };
    if (challenge) PK.startChallenge(words, opts); else PK.start(words, opts);
  }

  // ========== 分类页功能按钮就地切换（KET / 小托福 / 自然拼读） ==========
  // 复用分类详情页里原有的功能按钮：点击后高亮当前按钮，功能内容就地显示在按钮下方。
  // 实现：把功能所在的 view 临时嵌入分类页的 stage 容器（改 class 脱离全局 view 互斥），
  //       离开时完整搬回原位。功能逻辑 100% 复用现有入口函数，不新增任何功能。
  var EXT_FEATURE = {
    active: false,
    module: null,
    key: null,
    shape: '',
    inlineView: null,
    stageId: null,
    moved: null
  };
  // 就地切换时保留功能按钮组（它就是 tab），不能随游戏启动被隐藏
  function extFeatureIsEntryId(id) {
    return id === 'ket-quiz-entry' || id === 'toefl-quiz-entry' || id === 'phonics-match-entry' || id === 'toefl-plan-entry';
  }
  function extFeatureStageId(module) {
    return module === 'ket' ? 'ket-feature-stage'
      : module === 'toefl' ? 'toefl-feature-stage'
      : module === 'toefl-plan' ? 'toefl-plan-feature-stage'
      : 'phonics-feature-stage';
  }
  function extFeatureListIds(module) {
    if (module === 'ket') return ['ket-content-list', 'ket-pagination'];
    if (module === 'toefl') return ['toefl-content-list', 'toefl-pagination'];
    if (module === 'toefl-plan') return ['toefl-plan-passage', 'toefl-plan-words'];
    return ['phonics-lesson-list'];
  }
  function extFeatureMark(module, key) {
    document.querySelectorAll('.ext-feature-btn').forEach(function (b) {
      // 必须同时匹配模块与 key：四个模块都有 data-extkey="quiz"/"choice" 等，仅按 key 会跨模块误高亮
      var oc = b.getAttribute('onclick') || '';
      var mm = oc.match(/extFeatureGo\(\s*['"]([a-z-]+)['"]/);
      var btnModule = mm ? mm[1] : null;
      b.classList.toggle('active-feature', btnModule === module && b.getAttribute('data-extkey') === key);
    });
  }
  function extFeatureHideList(module, hide) {
    extFeatureListIds(module).forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.style.display = hide ? 'none' : '';
    });
  }
  // 退出就地模式：把 view 搬回原位、停功能、恢复列表与按钮态
  function extFeatureRestore() {
    if (!EXT_FEATURE.active) return;
    // 离开就地测验即清空本局状态；下次进入从第一题重新开始，不延续上次结果
    if (EXT_FEATURE.key === 'quiz') {
      try {
        ketQuizIndex = 0;
        ketQuizQueue = [];
        ketQuizAnswers = {};
        ketQuizMode = '';
        ketQuizSpeak = null;
      } catch (e) {}
    }
    var m = EXT_FEATURE.moved;
    // 分类短文：按钮自身即返回入口，退出时恢复文字并停朗读
    if (EXT_FEATURE.module === 'toefl' && EXT_FEATURE.key === 'reading') {
      closeToeflCategoryReading();
    }
    if (EXT_FEATURE.module === 'phonics' && EXT_FEATURE.key === 'reading') {
      closePhonicsReading();
    }
    if (m && m.el) {
      m.el.classList.remove('ext-inline-view');
      if (m.active) m.el.classList.add('active');
      if (m.next && m.next.parentNode === m.parent) m.parent.insertBefore(m.el, m.next);
      else if (m.parent) m.parent.appendChild(m.el);
    }
    try { if (typeof Match !== 'undefined' && Match.scope && Match.scope.type !== 'unit') Match.exit(); } catch (e) {}
    try { if (typeof Doodle !== 'undefined' && Doodle.scope && Doodle.scope.type !== 'unit') Doodle.exit(); } catch (e) {}
    try { if (typeof Spell !== 'undefined' && Spell.scope) Spell.exit(); } catch (e) {}
    try { if (typeof closeKetReading === 'function') closeKetReading(); } catch (e) {}
    try { LessonReader.stop(); } catch (e) {}
    try { if (typeof PK !== 'undefined' && PK.state) { PK.stop(); PK.state = null; } } catch (e) {}
    try { if (typeof PK !== 'undefined' && PK._restoreTopbar) PK._restoreTopbar(); } catch (e) {}
    try { if (typeof PK !== 'undefined' && PK.closeQr) PK.closeQr(); } catch (e) {}
    var st = document.getElementById(EXT_FEATURE.stageId);
    if (st) { st.innerHTML = ''; st.style.display = 'none'; }
    extFeatureHideList(EXT_FEATURE.module, false);
    EXT_FEATURE.active = false;
    EXT_FEATURE.module = null;
    EXT_FEATURE.key = null;
    EXT_FEATURE.shape = '';
    EXT_FEATURE.inlineView = null;
    EXT_FEATURE.stageId = null;
    EXT_FEATURE.moved = null;
    extFeatureMark(null, null);
  }
  function extFeatureLeave() { extFeatureRestore(); }
  // 点击红框功能按钮：高亮 + 把对应功能就地展示
  function extFeatureGo(module, key, shape) {
    var _shape = shape || '';
    // 同一入口再次点击：不销毁、不重建、不重新请求，仅平滑滚动到顶部。
    // DOM/表单填写/游戏进度/滚动位置全部原地保留（原生 keep-alive 等效）。
    // 例外：短文阅读的再次点击是「收起」语义，保留原逻辑。
    if (EXT_FEATURE.active && EXT_FEATURE.module === module && EXT_FEATURE.key === key
        && (EXT_FEATURE.shape || '') === _shape && key !== 'reading' && key !== 'quiz') {
      if (window.scrollTo) window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    // 单元/分类测验例外：重复点击测验入口走完整重进流程，startKetQuiz 会重建题库并清零答案
    // reading 再次点击仍执行收起
    if (EXT_FEATURE.active && EXT_FEATURE.module === module && EXT_FEATURE.key === key && key === 'reading') {
      extFeatureRestore();
      return;
    }
    extFeatureRestore();  // 先退出上一个就地功能
    extFeatureMark(module, key);
    var st = document.getElementById(extFeatureStageId(module));
    if (!st) return;
    var viewName = (key === 'choice') ? 'learn'
      : (key === 'quiz') ? 'ket-quiz'
      : (key === 'pk' || key === 'challenge') ? 'pk' : null;
    EXT_FEATURE.active = true;
    EXT_FEATURE.module = module;
    EXT_FEATURE.key = key;
    EXT_FEATURE.shape = _shape;
    EXT_FEATURE.inlineView = viewName;
    EXT_FEATURE.stageId = extFeatureStageId(module);
    st.style.display = 'block';
    extFeatureHideList(module, true);
    // 所有就地 tab 顶部统一返回按钮：KET/小托福→返回本类，拼读→返回本组，40天计划→返回本天
    // 短文阅读例外：功能按钮打开后自身变成「返回 分类名」并提供收起，已有返回入口，不再重复显示统一按钮
    if (!((module === 'ket' || module === 'toefl' || module === 'phonics') && key === 'reading')) {
      var _inlineBackLabel = module === 'toefl-plan' ? '返回本天'
        : (module === 'phonics' ? '返回本组' : '返回本类');
      var _inlineBack = document.createElement('div');
      _inlineBack.style.cssText = 'margin:20px 0 10px';
      _inlineBack.innerHTML = '<button class="btn btn-secondary nav-back-btn" style="position:static;display:inline-flex;align-items:center;gap:6px;padding:8px 16px;font-size:14px;border-radius:999px;font-weight:600" onclick="extFeatureRestore()" type="button" aria-label="' + _inlineBackLabel + '"><span class="nav-back-ico" aria-hidden="true">←</span> ' + _inlineBackLabel + '</button>';
      st.appendChild(_inlineBack);
    }
    // 需要独立 view 的功能：把该 view 嵌入承载容器（脱离 .view 全局互斥）
    if (viewName) {
      var view = document.getElementById('view-' + viewName);
      if (view) {
        EXT_FEATURE.moved = { el: view, parent: view.parentNode, next: view.nextSibling, active: view.classList.contains('active') };
        view.classList.remove('active');
        view.classList.add('ext-inline-view');
        st.appendChild(view);
      }
    }
    // 调用原有功能入口（100% 复用，不新增功能逻辑）
    if (module === 'ket') {
      if (key === 'choice') startKetLearn();
      else if (key === 'quiz') startKetQuiz(shape || 'word');
      else if (key === 'pk') startKetPk(false);
      else if (key === 'challenge') startKetPk(true);
      else if (key === 'match') startKetMatch();
      else if (key === 'doodle') startKetDoodle();
      else if (key === 'spell') startKetSpell();
      else if (key === 'reading') { if (!ketReadingOpen) toggleKetReading(); }
    } else if (module === 'toefl') {
      if (key === 'choice') startToeflLearn();
      else if (key === 'quiz') startToeflQuiz();
      else if (key === 'pk') startToeflPk(false);
      else if (key === 'challenge') startToeflPk(true);
      else if (key === 'match') startToeflMatch();
      else if (key === 'doodle') startToeflDoodle();
      else if (key === 'spell') startToeflSpell();
      else if (key === 'reading') renderToeflCategoryReading();
    } else if (module === 'toefl-plan') {
      if (key === 'choice') startToeflLearn();
      else if (key === 'quiz') startToeflQuiz();
      else if (key === 'pk') startToeflPk(false);
      else if (key === 'challenge') startToeflPk(true);
      else if (key === 'match') startToeflPlanMatch();
      else if (key === 'doodle') startToeflPlanDoodle();
      else if (key === 'spell') startToeflPlanSpell();
    } else if (module === 'phonics') {
      if (key === 'choice') startPhonicsLearn();
      else if (key === 'pk') startPhonicsPk(false);
      else if (key === 'challenge') startPhonicsPk(true);
      else if (key === 'match') startPhonicsMatch();
      else if (key === 'doodle') startPhonicsDoodle();
      else if (key === 'spell') startPhonicsSpell();
      else if (key === 'reading') renderPhonicsReading();
    }
    // 切换到其他入口后，滚动位置统一重置到顶部
    if (window.scrollTo) window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // 就地功能区主动下拉刷新：仅在页面已置顶时，于就地功能区内下拉超过阈值，
  // 清除 API 内存缓存并提示，使下次进入重新请求（满足「除非用户主动下拉刷新」）。
  // 使用 passive 监听、不 preventDefault，避免干扰既有的视口滚动保护。
  var _extPullStartY = null;
  document.addEventListener('touchstart', function (e) {
    if (!EXT_FEATURE.active || !EXT_FEATURE.stageId) { _extPullStartY = null; return; }
    var stage = document.getElementById(EXT_FEATURE.stageId);
    var y = window.pageYOffset || document.documentElement.scrollTop || 0;
    if (y > 2 || !stage || !e.touches[0] || !stage.contains(e.target)) { _extPullStartY = null; return; }
    _extPullStartY = e.touches[0].clientY;
  }, { passive: true });
  document.addEventListener('touchend', function (e) {
    if (_extPullStartY == null) return;
    var startY = _extPullStartY; _extPullStartY = null;
    var endY = e.changedTouches && e.changedTouches[0] ? e.changedTouches[0].clientY : startY;
    if (endY - startY > 70) {
      clearApiCache();
      toast('已刷新，下次进入将重新加载数据');
    }
  }, { passive: true });

  // 年级模块 tab 页同样支持主动下拉刷新：置顶状态下在 tab 页区域下拉超过阈值清缓存。
  var _gradePullStartY = null;
  document.addEventListener('touchstart', function (e) {
    var v = document.querySelector('.view.active');
    var y = window.pageYOffset || document.documentElement.scrollTop || 0;
    if (!v || !/^view-(learn|quiz|pk)$/.test(v.id) || !v.querySelector('.tab-bar')
        || (typeof EXT_FEATURE !== 'undefined' && EXT_FEATURE.active)
        || y > 2 || !e.touches[0]) { _gradePullStartY = null; return; }
    _gradePullStartY = e.touches[0].clientY;
  }, { passive: true });
  document.addEventListener('touchend', function (e) {
    if (_gradePullStartY == null) return;
    var startY = _gradePullStartY; _gradePullStartY = null;
    var endY = e.changedTouches && e.changedTouches[0] ? e.changedTouches[0].clientY : startY;
    if (endY - startY > 70) {
      clearApiCache();
      toast('已刷新，下次进入将重新加载数据');
    }
  }, { passive: true });

  // ========== 单词 PK 对战（人机 + 二维码同步对战） ==========
  // 词库复用各模块当前词表；答对/答错按 scopeKey 写回 wordlearn_（只升不降），与单词学习口径一致。
  // 战绩单独存 wordpk_<USER_ID>，按模块（ket/toefl/phonics）隔离，不污染掌握统计。
  // 同步对战：发起方发起后不答题，立即生成二维码等待页（题目已就绪、计时冻结）；
  //   朋友扫码进入准备页；双方各自点「开始」后答同一套题；各自结算看自己得分，并可分享比分对比。
  //   静态站无后端，无法自动感知对方设备，故采用「双方各点开始」的触发方式。

  // 带种子的伪随机数（mulberry32）：让一局出题可复现（发起方固定种子出题）
  function pkRng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function pkShuffle(arr, rng) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  // unicode 安全的 base64url 编解码（挑战码放进 URL 查询参数）
  // 新版：先 deflateRaw 压缩再 base64url，并以 "z" 前缀标识（大幅缩短二维码码长）；
  // 旧版（无前缀的纯 base64url(JSON)）仍可解码，兼容此前已发出的链接。
  function _u8ToB64(u8) {
    var s = '';
    for (var i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]);
    return btoa(s);
  }
  function _b64ToU8(b64) {
    var s = atob(b64), a = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
    return a;
  }
  function pkEncode(obj) {
    var json = JSON.stringify(obj);
    try {
      var f = window.fflate;
      if (f && f.deflateSync) {
        var packed = f.deflateSync(f.strToU8(json), { level: 9 });
        return 'z' + _u8ToB64(packed).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      }
    } catch (e) {}
    try {
      return btoa(unescape(encodeURIComponent(json)))
        .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    } catch (e) { return ''; }
  }
  function pkDecode(code) {
    code = String(code || '');
    if (code.charAt(0) === 'z') {
      try {
        var f = window.fflate;
        if (!f || !f.inflateSync) return null;
        var s = code.slice(1).replace(/-/g, '+').replace(/_/g, '/');
        while (s.length % 4) s += '=';
        return JSON.parse(f.strFromU8(f.inflateSync(_b64ToU8(s))));
      } catch (e) { return null; }
    }
    try {
      var s2 = code.replace(/-/g, '+').replace(/_/g, '/');
      while (s2.length % 4) s2 += '=';
      return JSON.parse(decodeURIComponent(escape(atob(s2))));
    } catch (e) { return null; }
  }

  // ========== 轻量二维码生成器（字节模式 / 纠错L / 版本1-40，纯本地零依赖） ==========
  // 只需编码 ASCII 的挑战链接；采用固定掩码 0（QR 标准允许，格式信息会告知扫码器）。
  var Qr = (function () {
    var ECC = [7,10,15,20,26,18,20,24,30,18,20,24,26,30,22,24,28,30,28,28,28,28,30,30,26,28,30,30,30,30,30,30,30,30,30,30,30,30,30,30];
    var BLK = [1,1,1,1,1,2,2,2,2,4,4,4,4,4,6,6,6,6,7,8,8,9,9,10,12,12,12,13,14,15,16,17,18,19,19,20,21,22,24,25];
    var EXP = new Uint8Array(512), LOG = new Uint8Array(256);
    (function () {
      var x = 1;
      for (var i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11D; }
      for (var j = 255; j < 512; j++) EXP[j] = EXP[j - 255];
    })();
    function gmul(a, b) { return (a && b) ? EXP[LOG[a] + LOG[b]] : 0; }
    function divisor(deg) {
      var d = new Uint8Array(deg); d[deg - 1] = 1; var root = 1;
      for (var i = 0; i < deg; i++) {
        for (var j = 0; j < deg; j++) { d[j] = gmul(d[j], root); if (j + 1 < deg) d[j] ^= d[j + 1]; }
        root = gmul(root, 2);
      }
      return d;
    }
    function remainder(data, div) {
      var res = new Uint8Array(div.length);
      for (var i = 0; i < data.length; i++) {
        var factor = data[i] ^ res[0];
        res.copyWithin(0, 1); res[res.length - 1] = 0;
        for (var j = 0; j < res.length; j++) res[j] ^= gmul(div[j], factor);
      }
      return res;
    }
    function rawModules(v) {
      var n = (16 * v + 128) * v + 64;
      if (v >= 2) { var a = Math.floor(v / 7) + 2; n -= (25 * a - 10) * a - 55; if (v >= 7) n -= 36; }
      return n;
    }
    function alignPos(v) {
      if (v === 1) return [];
      var n = Math.floor(v / 7) + 2, step = v === 32 ? 26 : Math.ceil((v * 4 + 4) / (n * 2 - 2)) * 2, p = [6];
      for (var pos = v * 4 + 10; p.length < n; pos -= step) p.splice(1, 0, pos);
      return p;
    }
    function encode(text) {
      var bytes = [], i, j;
      var s = unescape(encodeURIComponent(text));
      for (i = 0; i < s.length; i++) bytes.push(s.charCodeAt(i) & 255);
      var v, cap;
      for (v = 1; v <= 40; v++) {
        cap = Math.floor(rawModules(v) / 8) - ECC[v - 1] * BLK[v - 1];
        if (4 + (v <= 9 ? 8 : 16) + bytes.length * 8 <= cap * 8) break;
      }
      if (v > 40) return null;
      var bits = [];
      function put(val, len) { for (var k = len - 1; k >= 0; k--) bits.push((val >>> k) & 1); }
      put(4, 4); put(bytes.length, v <= 9 ? 8 : 16);
      for (i = 0; i < bytes.length; i++) put(bytes[i], 8);
      var capBits = cap * 8;
      for (i = 0; i < 4 && bits.length < capBits; i++) bits.push(0);
      while (bits.length % 8) bits.push(0);
      var cw = [];
      for (i = 0; i < bits.length; i += 8) { var b = 0; for (j = 0; j < 8; j++) b = (b << 1) | bits[i + j]; cw.push(b); }
      while (cw.length < cap) cw.push((cw.length % 2 === 0) ? 0xEC : 0x11);
      var nb = BLK[v - 1], ec = ECC[v - 1], raw = Math.floor(rawModules(v) / 8);
      var nShort = nb - raw % nb, shortLen = Math.floor(raw / nb), shortData = shortLen - ec;
      var blocks = [], idx = 0, dv = divisor(ec);
      for (i = 0; i < nb; i++) {
        var len = shortData + (i < nShort ? 0 : 1), dat = cw.slice(idx, idx + len); idx += len;
        blocks.push({ d: dat, e: remainder(dat, dv) });
      }
      var all = [];
      for (i = 0; i < shortData; i++) for (j = 0; j < nb; j++) all.push(blocks[j].d[i]);
      for (j = nShort; j < nb; j++) all.push(blocks[j].d[shortData]);
      for (i = 0; i < ec; i++) for (j = 0; j < nb; j++) all.push(blocks[j].e[i]);
      var size = v * 4 + 17, m = [], fn = [];
      for (i = 0; i < size; i++) { m[i] = new Array(size).fill(false); fn[i] = new Array(size).fill(false); }
      function setF(x, y, val) { if (x < 0 || y < 0 || x >= size || y >= size) return; m[y][x] = val; fn[y][x] = true; }
      for (i = 0; i < size; i++) { setF(6, i, i % 2 === 0); setF(i, 6, i % 2 === 0); }
      function finder(cx, cy) {
        for (var dy = -4; dy <= 4; dy++) for (var dx = -4; dx <= 4; dx++) {
          var d = Math.max(Math.abs(dx), Math.abs(dy));
          setF(cx + dx, cy + dy, d !== 2 && d !== 4);
        }
      }
      finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
      var ap = alignPos(v);
      for (var a = 0; a < ap.length; a++) for (var b2 = 0; b2 < ap.length; b2++) {
        if ((a === 0 && b2 === 0) || (a === 0 && b2 === ap.length - 1) || (a === ap.length - 1 && b2 === 0)) continue;
        for (var dy2 = -2; dy2 <= 2; dy2++) for (var dx2 = -2; dx2 <= 2; dx2++)
          setF(ap[a] + dx2, ap[b2] + dy2, Math.max(Math.abs(dx2), Math.abs(dy2)) !== 1);
      }
      for (i = 0; i <= 8; i++) { setF(8, i, false); setF(i, 8, false); }
      // 第二份格式信息：横向 (size-1..size-8, 8) 与纵向 (8, size-1..size-8) 都要预留，
      // 否则数据位会覆盖格式位导致部分扫码器解码失败
      for (i = 0; i < 8; i++) { setF(size - 1 - i, 8, false); setF(8, size - 1 - i, false); }
      setF(8, size - 8, true);
      if (v >= 7) {
        var rem = v; for (i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1F25);
        var vb = (v << 12) | rem;
        for (i = 0; i < 18; i++) {
          var bit = (vb >>> i) & 1, pa = size - 11 + i % 3, pb = Math.floor(i / 3);
          setF(pa, pb, !!bit); setF(pb, pa, !!bit);
        }
      }
      var bi = 0;
      for (var right = size - 1; right >= 1; right -= 2) {
        if (right === 6) right = 5;
        for (var vert = 0; vert < size; vert++) for (var k = 0; k < 2; k++) {
          var x = right - k, up = ((right + 1) & 2) === 0, y = up ? size - 1 - vert : vert;
          if (!fn[y][x] && bi < all.length * 8) { m[y][x] = (((all[bi >>> 3] >>> (7 - (bi & 7))) & 1) === 1); bi++; }
        }
      }
      for (var yy = 0; yy < size; yy++) for (var xx = 0; xx < size; xx++)
        if (!fn[yy][xx] && ((xx + yy) % 2 === 0)) m[yy][xx] = !m[yy][xx];
      var fd = (1 << 3) | 0, rr = fd;
      for (i = 0; i < 10; i++) rr = (rr << 1) ^ ((rr >>> 9) * 0x537);
      var fb = ((fd << 10) | rr) ^ 0x5412;
      for (i = 0; i <= 5; i++) setF(8, i, ((fb >>> i) & 1) !== 0);
      setF(8, 7, ((fb >>> 6) & 1) !== 0); setF(8, 8, ((fb >>> 7) & 1) !== 0); setF(7, 8, ((fb >>> 8) & 1) !== 0);
      for (i = 9; i < 15; i++) setF(14 - i, 8, ((fb >>> i) & 1) !== 0);
      for (i = 0; i < 8; i++) setF(size - 1 - i, 8, ((fb >>> i) & 1) !== 0);
      for (i = 8; i < 15; i++) setF(8, size - 15 + i, ((fb >>> i) & 1) !== 0);
      setF(8, size - 8, true);
      return m;
    }
    return {
      encode: encode,
      draw: function (canvas, text) {
        var m = encode(text); if (!m) return false;
        var n = m.length, q = 6, mods = n + q * 2;  // 静区加宽到 6 模块，提升微信/相机识别率
        canvas.width = mods; canvas.height = mods;
        var ctx = canvas.getContext('2d');
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, mods, mods);
        ctx.fillStyle = '#000';
        for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (m[y][x]) ctx.fillRect(x + q, y + q, 1, 1);
        return true;
      }
    };
  })();

  var PK = {
    TIME: 10,   // 每题作答秒数
    DIFF: {
      easy:   { label: '轻松', acc: 0.60, react: [3.6, 5.0], mult: 1.0 },
      normal: { label: '标准', acc: 0.80, react: [2.5, 3.6], mult: 1.2 },
      hard:   { label: '挑战', acc: 0.95, react: [1.4, 2.4], mult: 1.5 }
    },
    state: null,

    // ---- 战绩存取 ----
    statsKey: function () { return 'wordpk_' + USER_ID; },
    loadStats: function () {
      try { return JSON.parse(localStorage.getItem(this.statsKey()) || '{}'); } catch (e) { return {}; }
    },
    statFor: function (view) {
      var all = this.loadStats();
      return all[view] || { games: 0, wins: 0, losses: 0, draws: 0, streak: 0, bestStreak: 0, highScore: 0, correct: 0, total: 0 };
    },
    recordResult: function (view, my, ai, correct, total, sync, sig) {
      var all = this.loadStats();
      var s = all[view] || { games: 0, wins: 0, losses: 0, draws: 0, streak: 0, bestStreak: 0, highScore: 0, correct: 0, total: 0 };
      s.games++;
      s.correct += correct; s.total += total;
      if (!sync) {
        // 人机对战：有明确对手分，计胜负与连胜
        if (my > ai) { s.wins++; s.streak++; if (s.streak > s.bestStreak) s.bestStreak = s.streak; }
        else if (my < ai) { s.losses++; s.streak = 0; }
        else { s.draws++; }
      }
      if (my > s.highScore) s.highScore = my;
      all[view] = s;
      try { localStorage.setItem(this.statsKey(), JSON.stringify(all)); } catch (e) {}
      // 记录最近一局明细（按题目签名），供「分享比分」时对方打开做对比
      if (sig) {
        try {
          var lk = 'pk_last_' + USER_ID;
          var last = JSON.parse(localStorage.getItem(lk) || '{}');
          last[sig] = { s: my, c: correct, t: total, view: view, ts: Date.now() };
          localStorage.setItem(lk, JSON.stringify(last));
        } catch (e) {}
      }
    },
    // 题目签名：同一套题（题序+词+题型+选项）生成稳定短标识，用于比分对比匹配
    queueSig: function (queue) {
      var raw = (queue || []).map(function (q) {
        return q.word.id + '|' + q.mode + '|' + q.options.map(function (o) { return o.text + (o.correct ? '*' : ''); }).join('~');
      }).join(';');
      var h = 5381, i;
      for (i = 0; i < raw.length; i++) h = ((h << 5) + h + raw.charCodeAt(i)) >>> 0;
      return h.toString(36);
    },

    // ---- 入口 ----
    // mode: 'ai' 人机对战 | 'create' 发起同步挑战（先出二维码等待，不答题）| 'accept' 应战（打开挑战码）
    start: function (words, opts) {
      var list = toMatchWords(words || []);
      if (list.length < 2) { toast('单词太少，玩不了 PK'); return; }
      this.stop();
      opts = opts || {};
      this.state = {
        words: list,
        mode: opts.mode || 'ai',
        seed: opts.seed || 0,
        presetQueue: opts.queue || null,
        view: opts.view || 'home',
        scopeKey: opts.scopeKey || '',
        title: opts.title || '单词 PK',
        backLabel: opts.backLabel || '返回',
        backFn: opts.backFn || null,
        diff: 'normal',
        queue: [], idx: 0,
        my: 0, ai: 0, combo: 0, aiCombo: 0, myCorrect: 0,
        locked: false, aiDone: false, deadline: 0,
        ticker: null, aiTimer: null, nextTimer: null
      };
      navLearnModule = this.state.view;   // 底部导航按来源模块高亮
      this._restoreTopbar();   // 每次进入先恢复顶栏，create 模式随后自行隐藏
      switchView('pk');
      var bl = document.getElementById('pk-back-label');
      if (bl) bl.textContent = this.backLabelText();
      var tt = document.getElementById('topbar-title');
      if (tt && this.state.mode === 'create') tt.textContent = '📤 发起挑战';
      if (tt && this.state.mode === 'accept') tt.textContent = '⚔️ 应战 PK';
      if (this.state.mode === 'ai') this.renderSetup();
      else if (this.state.mode === 'accept') this.renderAcceptSetup();  // 应战方先看准备页，点开始才计时
      else this.renderCreateWait();  // 发起方先看二维码等待页，不答题、计时冻结
      if (window.scrollTo) window.scrollTo({ top: 0, behavior: 'smooth' });
    },

    // ---- 构建题目队列：挑战模式在发起时就生成，保证二维码题目 = 双方所答题目 ----
    buildQueue: function () {
      var s = this.state;
      if (!s) return;
      if (s.queue && s.queue.length) return;  // 已生成则不重复
      if (s.presetQueue && s.presetQueue.length) {
        s.queue = s.presetQueue;
        return;
      }
      if (s.mode === 'ai' || !s.seed) s.seed = (Math.floor(Math.random() * 4294967295) || 1) >>> 0;
      var rng = pkRng(s.seed);
      var pool = pkShuffle(s.words.slice(), rng).slice(0, 10);
      s.queue = pool.map(function (w) {
        var roll = rng();
        var mode = roll < 0.34 ? 'en2cn' : (roll < 0.67 ? 'cn2en' : 'listen');
        var others = s.words.filter(function (x) { return String(x.id) !== String(w.id); });
        var distract = pkShuffle(others, rng).slice(0, 3);
        var options = mode === 'en2cn'
          ? pkShuffle([{ text: w.chinese, correct: true }].concat(distract.map(function (d) { return { text: d.chinese, correct: false }; })), rng)
          : pkShuffle([{ text: w.word, correct: true }].concat(distract.map(function (d) { return { text: d.word, correct: false }; })), rng);
        return { word: w, mode: mode, options: options };
      });
    },

    // 从模块页发起同步挑战：掷定种子进入二维码等待页（此时不答题、计时冻结）
    // start() 内 create 分支会 buildQueue + renderCreateWait，题目在发起时即固定
    startChallenge: function (words, opts) {
      opts = opts || {};
      opts.mode = 'create';
      opts.seed = (Math.floor(Math.random() * 4294967295) || 1) >>> 0;
      this.start(words, opts);
    },
    startChallengeFromSetup: function () {
      var s = this.state;
      if (!s) return;
      this.startChallenge(s.words, {
        view: s.view, scopeKey: s.scopeKey, title: s.title,
        backFn: s.backFn, backLabel: s.backLabel
      });
    },

    // 应战：从挑战码载荷进入，直接复用发起方的整套题目（词/题型/选项完全相同）
    acceptChallenge: function (p) {
      var queue = null;
      if (p && p.queue && p.queue.length) {
        queue = p.queue.map(function (q) {
          var opts = q.o || [];
          // 外部载荷可能被篡改/损坏：correct 索引越界时兜底为 0，保证每题必有唯一 correct 选项
          var ci = Number(q.c);
          if (!isFinite(ci) || ci < 0 || ci >= opts.length) ci = 0;
          return {
            word: { id: q.w[0], word: q.w[1], chinese: q.w[2] },
            mode: q.m,
            options: opts.map(function (t, i) { return { text: t, correct: (i === ci) }; })
          };
        });
      }
      var words = queue ? queue.map(function (q) { return q.word; }) : (p && p.words);
      if (!words || words.length < 2) { toast('挑战码无效'); return; }
      this.start(words, {
        mode: 'accept',
        view: p.view || 'home',
        scopeKey: p.scope || '',
        title: (p.title || '单词 PK') + ' · 挑战',
        backFn: null,
        backLabel: '返回首页',
        queue: queue
      });
    },

    // 应战准备页：扫码进入后先看到对手信息，计时器尚未启动（未点开始不计时）
    renderAcceptSetup: function () {
      var s = this.state;
      if (!s) return;
      var tt = document.getElementById('topbar-title');
      if (tt) tt.textContent = '⚔️ 应战 PK';
      var bl = document.getElementById('pk-back-label');
      if (bl) bl.textContent = '返回';
      document.getElementById('pk-game').style.display = 'none';
      document.getElementById('pk-result').style.display = 'none';
      var area = document.getElementById('pk-setup');
      area.style.display = 'block';
      area.innerHTML =
        '<div style="text-align:center;padding:30px 16px">' +
          '<div style="font-size:72px;margin-bottom:14px">⚔️</div>' +
          '<div style="font-size:24px;font-weight:800;color:#333;margin-bottom:8px">朋友向你发起同步挑战！</div>' +
          '<div style="font-size:13px;color:#999;margin-bottom:22px">你俩答同一套题，各答各的，比谁又快又准</div>' +
          '<div style="background:linear-gradient(135deg,#fff7e6,#fff0f0);border-radius:16px;padding:20px;margin-bottom:18px">' +
            '<div style="font-size:14px;color:#888;margin-bottom:8px">' + esc(s.title) + '</div>' +
            '<div style="font-size:14px;color:#666;margin-bottom:6px">共 <b style="font-size:26px;color:#fa8c16">' + ((s.presetQueue && s.presetQueue.length) || 10) + '</b> 题 · 每题 ' + this.TIME + ' 秒</div>' +
            '<div style="font-size:13px;color:#999">答对每题 10 分，剩余 5 秒以上再加 1 分</div>' +
          '</div>' +
          '<div style="font-size:12px;color:#bbb;margin-bottom:20px">准备好再点开始，倒计时从点击后启动</div>' +
          '<div style="display:flex;gap:10px">' +
            '<button class="btn btn-secondary" style="flex:1;padding:14px" onclick="PK.back()">暂不应战</button>' +
            '<button class="btn btn-primary" style="flex:2;padding:14px;font-size:16px;background:linear-gradient(135deg,#a55eea,#8854d0)" onclick="PK.beginAccept()">开始迎战</button>' +
          '</div>' +
        '</div>';
      if (window.scrollTo) window.scrollTo({ top: 0, behavior: 'smooth' });
    },

    beginAccept: function () {
      var s = this.state;
      if (!s || s.mode !== 'accept') return;
      var bl = document.getElementById('pk-back-label');
      if (bl) bl.textContent = '返回首页';
      this.begin();
    },

    // 发起方等待页：题目已就绪、计时冻结，把二维码发给朋友；自己点「开始答题」才计时
    renderCreateWait: function () {
      var s = this.state;
      if (!s) return;
      this.buildQueue();
      var tt = document.getElementById('topbar-title');
      if (tt) tt.textContent = '📤 发起挑战';
      var bl = document.getElementById('pk-back-label');
      if (bl) bl.textContent = this.backLabelText();
      document.getElementById('pk-game').style.display = 'none';
      document.getElementById('pk-result').style.display = 'none';
      var area = document.getElementById('pk-setup');
      area.style.display = 'block';
      // 二维码等待页按设计隐藏全局蓝色顶栏（标题+右上角图标），返回胶囊上移贴顶
      this._hideTopbarForQr();
      var url = this.challengeUrl();
      area.innerHTML =
        '<div style="position:relative;max-width:460px;margin:4px auto 0;padding:26px 22px 24px;border-radius:24px;overflow:hidden;' +
          'background:linear-gradient(165deg,#ece8ff 0%,#e2e9ff 42%,#dbe6ff 72%,#eef2ff 100%);' +
          'border:1px solid rgba(255,255,255,.85);box-shadow:0 14px 40px rgba(108,99,255,.18)">' +
          '<div style="position:absolute;left:-20%;right:-20%;bottom:-46px;height:210px;opacity:.5;pointer-events:none;' +
            'background:repeating-linear-gradient(90deg,rgba(122,108,245,.45) 0 2px,transparent 2px 46px),repeating-linear-gradient(0deg,rgba(122,108,245,.35) 0 2px,transparent 2px 34px);' +
            'transform:perspective(220px) rotateX(62deg);transform-origin:bottom center"></div>' +
          '<div style="position:absolute;left:-40px;top:40%;width:150px;height:180px;pointer-events:none;' +
            'background:radial-gradient(ellipse at right center,rgba(90,160,255,.35),transparent 70%)"></div>' +
          '<div style="position:absolute;right:-40px;top:38%;width:150px;height:180px;pointer-events:none;' +
            'background:radial-gradient(ellipse at left center,rgba(178,92,240,.32),transparent 70%)"></div>' +
          '<span style="position:absolute;top:96px;left:24px;font-size:18px;opacity:.8">⚡</span>' +
          '<span style="position:absolute;top:150px;right:26px;font-size:16px;opacity:.7">✨</span>' +
          '<div style="position:relative;z-index:1;text-align:center">' +
            '<div style="position:relative;width:150px;height:88px;margin:0 auto 8px">' +
              '<div style="position:absolute;left:12px;top:20px;width:40px;height:52px;border-radius:8px;background:linear-gradient(135deg,#7fb0ff,#4f7fe0);color:#fff;font-size:12px;font-weight:800;display:flex;align-items:center;justify-content:center;transform:rotate(-16deg);box-shadow:0 4px 12px rgba(79,127,224,.35)">A</div>' +
              '<div style="position:absolute;right:12px;top:20px;width:40px;height:52px;border-radius:8px;background:linear-gradient(135deg,#ffc978,#f28c3c);color:#fff;font-size:12px;font-weight:800;display:flex;align-items:center;justify-content:center;transform:rotate(16deg);box-shadow:0 4px 12px rgba(242,140,60,.35)">VS</div>' +
              '<div style="position:absolute;left:50%;top:0;transform:translateX(-50%);font-size:66px;line-height:1;filter:drop-shadow(0 6px 8px rgba(180,130,40,.35))">🏆</div>' +
            '</div>' +
            '<div style="font-size:23px;font-weight:800;color:#2f2a55;margin-bottom:10px">挑词竞技徽章！</div>' +
            '<div style="font-size:13px;color:#7d78a0;line-height:1.7;margin-bottom:18px">' + esc(s.title) + ' · 共 ' + s.queue.length + ' 题<br>让朋友扫码，你俩答同一套题，各答各的</div>' +
            '<div style="display:inline-block;border-radius:18px;padding:3px;margin-bottom:8px;cursor:zoom-in;background:linear-gradient(135deg,#38c6f4,#7a6cf5 55%,#b25cf0);box-shadow:0 8px 22px rgba(122,108,245,.28)" onclick="PK.showQr()" title="点击放大">' +
              '<div style="background:#fff;border-radius:15px;padding:12px">' +
                '<canvas id="pk-qr-canvas" style="display:block;width:240px;height:240px;image-rendering:pixelated"></canvas>' +
              '</div>' +
            '</div>' +
            '<div style="font-size:12px;color:#8b86ab;margin-bottom:16px">📱 朋友扫码迎战，点击二维码可放大</div>' +
            '<div style="display:flex;gap:10px;margin-bottom:12px">' +
              '<button type="button" onclick="PK.copyChallenge(\'url\')" style="flex:1;padding:13px 8px;border:1px solid rgba(255,255,255,.9);border-radius:13px;background:rgba(255,255,255,.72);color:#6c63ff;font-size:14px;font-weight:700;font-family:inherit;cursor:pointer">🔗 复制链接</button>' +
              '<button type="button" onclick="PK.shareChallenge()" style="flex:1;padding:13px 8px;border:1px solid rgba(255,255,255,.9);border-radius:13px;background:rgba(255,255,255,.72);color:#6c63ff;font-size:14px;font-weight:700;font-family:inherit;cursor:pointer">📤 分享</button>' +
            '</div>' +
            '<div style="background:rgba(255,255,255,.66);border:1px solid rgba(255,255,255,.85);border-radius:13px;padding:12px 14px;margin-bottom:14px;font-size:12px;color:#6b6690;line-height:1.6">双方各自点「开始」后同时开答；朋友还没扫码也没关系，计时从你点开始时启动</div>' +
            '<button type="button" onclick="PK.begin()" style="width:100%;padding:15px;border:none;border-radius:14px;background:linear-gradient(135deg,#5aa0ff,#7a5cf0);color:#fff;font-size:16px;font-weight:800;font-family:inherit;cursor:pointer;box-shadow:0 8px 22px rgba(99,110,245,.38)">▶️ 我开始答题</button>' +
          '</div>' +
        '</div>';
      try { Qr.draw(document.getElementById('pk-qr-canvas'), url); } catch (e) {}
      if (window.scrollTo) window.scrollTo({ top: 0, behavior: 'smooth' });
    },

    // PK 页顶部 tab 栏只属于年级学习页面(home)：里面每个入口都指向课文模块函数。
    // 从 KET/小托福/拼读进入 PK 必须隐藏，否则点 tab 会跳到课文模块内容（KET 单词PK 变课文内容即此因）。
    _syncPkTabBar: function () {
      var tabBar = document.querySelector('#view-pk .tab-bar');
      if (!tabBar) return;
      var s = this.state;
      tabBar.style.display = (s && s.view === 'home') ? '' : 'none';
    },
    // 二维码等待页：隐藏全局顶栏（标题+图标）保持极简；返回胶囊上移贴顶；tab 栏按来源模块同步
    _hideTopbarForQr: function () {
      var tb = document.querySelector('.topbar'); if (tb) tb.style.display = 'none';
      this._syncPkTabBar();
      var bk = document.querySelector('#view-pk .nav-back-btn'); if (bk) bk.style.top = '16px';
    },
    // 恢复全局顶栏与返回胶囊位置；tab 栏按来源模块同步（仅 home 显示）
    _restoreTopbar: function () {
      var tb = document.querySelector('.topbar'); if (tb) tb.style.display = 'flex';
      this._syncPkTabBar();
      var bk = document.querySelector('#view-pk .nav-back-btn'); if (bk) bk.style.top = '78px';
    },

    stop: function () {
      var s = this.state;
      if (!s) return;
      if (s.ticker) { clearInterval(s.ticker); s.ticker = null; }
      if (s.aiTimer) { clearTimeout(s.aiTimer); s.aiTimer = null; }
      if (s.nextTimer) { clearTimeout(s.nextTimer); s.nextTimer = null; }
    },

    back: function () {
      this.stop();
      this.closeQr();
      var s = this.state;
      this.state = null;
      if (!s || s.mode === 'accept' || s.mode === 'result') { switchView('home'); updateBottomNav('home'); return; }
      switchView(s.view);
      if (s.backFn) s.backFn(); else updateBottomNav(s.view);
    },

    backLabelText: function () {
      var s = this.state;
      if (!s) return '返回';
      if (s.mode === 'accept' || s.mode === 'result') return '返回首页';
      if (s.view === 'ket' && typeof ketCategoryBackLabel === 'function') return ketCategoryBackLabel();
      return s.backLabel || '返回';
    },

    // ---- 难度选择页 ----
    renderSetup: function () {
      var s = this.state;
      if (!s) return;
      document.getElementById('topbar-title').textContent = '⚔️ ' + s.title;
      var bl = document.getElementById('pk-back-label');
      if (bl) bl.textContent = this.backLabelText();
      var self = this;
      var diffHtml = Object.keys(this.DIFF).map(function (k) {
        var d = self.DIFF[k];
        var on = (s.diff === k);
        return '<button type="button" onclick="PK.setDiff(\'' + k + '\')" style="flex:1;min-width:0;padding:14px 6px;border:none;border-radius:12px;font-size:15px;font-weight:700;font-family:inherit;cursor:pointer;transition:transform .12s,box-shadow .12s;' +
          (on ? 'background:linear-gradient(135deg,#5aa0ff,#a668f5);color:#fff;box-shadow:0 6px 16px rgba(122,92,240,.35)' : 'background:#f0eef7;color:#7a74a8') + '">' +
          (on ? '✓ ' : '') + d.label + '</button>';
      }).join('');
      document.getElementById('pk-setup').innerHTML =
        '<div style="position:relative;max-width:460px;margin:4px auto 0;padding:32px 24px 28px;border-radius:24px;overflow:hidden;' +
          'background:linear-gradient(158deg,#eef1ff 0%,#e9e5ff 46%,#f2ecff 100%);' +
          'border:1px solid rgba(255,255,255,.8);box-shadow:0 14px 40px rgba(108,99,255,.16)">' +
          '<span style="position:absolute;top:66px;left:28px;font-size:20px;opacity:.7;transform:rotate(-18deg)">✨</span>' +
          '<span style="position:absolute;top:112px;right:30px;font-size:18px;opacity:.65">⚡</span>' +
          '<span style="position:absolute;bottom:172px;right:54px;font-size:14px;opacity:.5">✨</span>' +
          '<span style="position:absolute;bottom:86px;left:34px;font-size:13px;opacity:.45">⚡</span>' +
          '<div style="position:relative;z-index:1;text-align:center">' +
            '<div style="position:relative;width:94px;height:94px;margin:0 auto 14px;display:flex;align-items:center;justify-content:center;' +
              'background:radial-gradient(circle at 35% 28%,#ffffff 0%,#e4e1ff 46%,#cdc3f5 100%);' +
              'border-radius:50%;box-shadow:0 8px 22px rgba(108,99,255,.3),inset 0 2px 8px rgba(255,255,255,.95)">' +
              '<span style="font-size:54px;line-height:1;filter:drop-shadow(0 3px 4px rgba(80,60,160,.3))">🛡️</span>' +
              '<span style="position:absolute;top:50%;left:50%;transform:translate(-50%,-44%) scale(.62);filter:drop-shadow(0 2px 3px rgba(60,40,120,.55))">⚔️</span>' +
            '</div>' +
            '<div style="font-size:24px;font-weight:800;color:#2f2a55;margin-bottom:12px">单词 PK 对战</div>' +
            '<div style="font-size:13.5px;color:#8b86ab;line-height:1.75;margin-bottom:22px">' + esc(s.title) + '<br>和电脑比一比，或发起挑战让朋友答同样的题！</div>' +
            '<div style="font-size:14px;color:#5a5478;font-weight:700;margin-bottom:12px">选择难度</div>' +
            '<div style="display:flex;gap:12px;margin-bottom:14px">' + diffHtml + '</div>' +
            '<div style="font-size:12px;color:#a7a2c0;margin-bottom:24px">共 ' + Math.min(s.words.length, 10) + ' 题 · 每题 ' + this.TIME + ' 秒 · 答对 10 分，剩余 5 秒以上再加 1 分</div>' +
            '<div style="display:flex;gap:12px;margin-bottom:14px">' +
              '<button type="button" onclick="PK.back()" style="flex:1;padding:15px 8px;border:1px solid #dcd6f0;border-radius:14px;background:rgba(255,255,255,.8);color:#5a5478;font-size:15px;font-weight:700;font-family:inherit;cursor:pointer">返回</button>' +
              '<button type="button" onclick="PK.begin()" style="flex:2;padding:15px 8px;border:none;border-radius:14px;background:linear-gradient(135deg,#4f9fff,#7a5cf0);color:#fff;font-size:16px;font-weight:800;font-family:inherit;cursor:pointer;box-shadow:0 8px 20px rgba(99,110,245,.35)">开始对战</button>' +
            '</div>' +
            '<button class="btn btn-primary" style="width:100%;padding:13px 8px;margin-top:8px;border:none;border-radius:14px;background:linear-gradient(100deg,#3b9dff 0%,#5b7fff 42%,#a55eea 58%,#8b46d4 100%);color:#fff;font-size:14px;font-weight:800;font-family:inherit;cursor:pointer;box-shadow:0 6px 18px rgba(120,90,220,.3)" onclick="PK.startChallengeFromSetup()"><span style="display:inline-flex;align-items:center;justify-content:center;gap:9px"><span style="display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;flex:0 0 30px;border-radius:50%;background:#fff;color:#7a4bd0;font-size:12px;font-weight:900;font-style:italic;box-shadow:0 2px 7px rgba(60,30,120,.28)">VS</span><span>发起同步挑战（和朋友一起答题）</span></span></button>' +
          '</div>' +
        '</div>';
      ['pk-game', 'pk-result'].forEach(function (id) { document.getElementById(id).style.display = 'none'; });
      document.getElementById('pk-setup').style.display = 'block';
    },

    setDiff: function (k) { if (this.state) { this.state.diff = k; this.renderSetup(); } },

    // ---- 开始对战：确保题目队列已构建后进入答题 ----
    // 人机模式每局重掷种子；挑战模式题目在发起时已生成（二维码题目 = 双方所答题目）
    begin: function () {
      var s = this.state;
      if (!s) return;
      this._restoreTopbar();   // 离开二维码页进入答题，恢复顶栏
      if (s.mode === 'ai') s.queue = [];   // 人机每局重新出题
      this.buildQueue();
      s.idx = 0; s.my = 0; s.ai = 0; s.combo = 0; s.aiCombo = 0; s.myCorrect = 0;
      var bl = document.getElementById('pk-back-label');
      if (bl) bl.textContent = this.backLabelText();
      document.getElementById('pk-setup').style.display = 'none';
      document.getElementById('pk-result').style.display = 'none';
      document.getElementById('pk-game').style.display = 'block';
      this.renderQuestion();
    },

    // ---- 渲染当前题 ----
    renderQuestion: function () {
      var s = this.state;
      if (!s) return;
      this.stop();
      if (s.idx >= s.queue.length) { this.finish(); return; }
      var q = s.queue[s.idx];
      s.locked = false; s.aiDone = false;
      s.deadline = Date.now() + this.TIME * 1000;

      var esc = function (t) { return String(t == null ? '' : t).replace(/'/g, "\\'"); };
      var prompt = q.mode === 'en2cn' ? '这个单词的中文是？' : (q.mode === 'listen' ? '听发音，选出对应的英文单词' : '这个中文的英文是？');
      var head = q.mode === 'en2cn' ? capitalize(q.word.word) : q.word.chinese;

      var area = document.getElementById('pk-game');
      area.innerHTML =
        this.scoreBar() +
        '<div id="pk-status" style="text-align:center;font-size:13px;color:#888;margin-bottom:10px">第 ' + (s.idx + 1) + ' / ' + s.queue.length + ' 题</div>' +
        '<div style="display:flex;align-items:center;gap:10px;margin-bottom:8px">' +
          '<div style="flex:1;height:6px;background:#eee;border-radius:3px;overflow:hidden"><div id="pk-time-fill" style="height:100%;width:100%;background:linear-gradient(90deg,#52c41a,#faad14);border-radius:3px"></div></div>' +
          '<span id="pk-time-num" style="font-size:12px;color:#999;width:34px;text-align:right">' + this.TIME + 's</span>' +
        '</div>' +
        '<div style="text-align:center;margin-bottom:8px">' +
          '<div style="font-size:38px;font-weight:800;color:#333;margin-bottom:6px">' + head + '</div>' +
          '<button class="speak-btn" onclick="speakWord(\'' + esc(q.word.word) + '\')" style="margin:0 auto">🔊 听发音</button>' +
          '<div style="font-size:14px;color:#999;margin-top:6px">' + prompt + '</div>' +
        '</div>' +
        '<div id="pk-options" style="display:flex;flex-direction:column;gap:10px;margin-top:16px"></div>' +
        '<div id="pk-feedback" style="display:none;margin-top:12px;padding:12px 14px;border-radius:12px;font-size:14px;line-height:1.6"></div>';

      var box = document.getElementById('pk-options');
      var labels = ['A', 'B', 'C', 'D'];
      q.options.forEach(function (opt, i) {
        var btn = document.createElement('button');
        btn.className = 'choice-opt-btn';
        btn.style.cssText = 'width:100%;text-align:left;padding:14px 18px;font-size:16px;border-radius:12px;background:white;border:2px solid #e8eeff;color:#333;cursor:pointer;transition:all .15s';
        btn.innerHTML = '<span style="display:inline-block;width:28px;height:28px;border-radius:50%;background:#f0f4ff;color:#6c63ff;font-size:13px;text-align:center;line-height:28px;font-weight:700;margin-right:10px;flex-shrink:0">' + labels[i] + '</span><span>' + opt.text + '</span>';
        btn.onclick = (function (o) { return function () { PK.answer(o); }; })(opt);
        box.appendChild(btn);
      });

      if (q.mode === 'listen' || q.mode === 'en2cn') {
        var word = q.word.word;
        setTimeout(function () { if (PK.state === s && !s.locked) speakWord(word); }, 250);
      }

      s.ticker = setInterval(function () { PK.tick(); }, 120);
      // 仅人机对战需要实时 AI 对手；挑战模式无对手定时器，玩家作答后直接进入下一题
      if (s.mode === 'ai') {
        var cfg = this.DIFF[s.diff];
        var react = cfg.react[0] + Math.random() * (cfg.react[1] - cfg.react[0]);
        s.aiTimer = setTimeout(function () { PK.aiAnswer(react); }, react * 1000);
      }
    },

    tick: function () {
      var s = this.state;
      if (!s || s.locked) return;
      var left = (s.deadline - Date.now()) / 1000;
      if (left <= 0) { this.answer(null, true); return; }
      var fill = document.getElementById('pk-time-fill');
      var num = document.getElementById('pk-time-num');
      if (fill) fill.style.width = (left / this.TIME * 100) + '%';
      if (num) num.textContent = Math.ceil(left) + 's';
    },

    scoreBar: function () {
      var s = this.state;
      var oppLabel, oppScore, oppColor, oppBg;
      if (s.mode === 'accept' || s.mode === 'create') {
        // 同步对战：双方各答各的，比分答完后分享对比，答题中不显示对方分数
        oppLabel = '👥 朋友同步答'; oppScore = '—'; oppColor = '#a55eea'; oppBg = '#f6f0ff';
      } else {
        oppLabel = '🤖 电脑'; oppScore = s.ai; oppColor = '#ff6b6b'; oppBg = '#fff0f0';
      }
      return '<div style="display:flex;gap:10px;margin-bottom:14px">' +
        '<div style="flex:1;text-align:center;background:#eef4ff;border-radius:12px;padding:10px">' +
          '<div style="font-size:13px;color:#4f9fff;font-weight:600">🙋 我</div>' +
          '<div id="pk-my-score" style="font-size:26px;font-weight:800;color:#4f9fff">' + s.my + '</div>' +
        '</div>' +
        '<div style="flex:1;text-align:center;background:' + oppBg + ';border-radius:12px;padding:10px">' +
          '<div style="font-size:13px;color:' + oppColor + ';font-weight:600">' + oppLabel + '</div>' +
          '<div id="pk-ai-score" style="font-size:26px;font-weight:800;color:' + oppColor + '">' + oppScore + '</div>' +
        '</div>' +
      '</div>';
    },

    // ---- 统一计分：玩家与 AI 共用同一公式，保证公平 ----
    // 每题 = (基础10 + 速度分0~4 + 连击分0~3) × 难度倍率
    // 速度分按剩余时间比例连续计算（不再「≥5秒才+1」阶跃），AI 用实际反应时间代入，避免恒拿满；
    // 连击 2/3/5 连分别 +1/+2/+3，让连对有实际收益；难度倍率让选高难度有分数回报（双方同倍率不影响胜负公平）。
    questionGain: function (left, combo) {
      var ratio = Math.max(0, Math.min(this.TIME, left)) / this.TIME;
      var speed = Math.round(ratio * 4);
      var comboBonus = combo >= 5 ? 3 : combo >= 3 ? 2 : combo >= 2 ? 1 : 0;
      var cfg = this.DIFF[this.state.diff] || this.DIFF.normal;
      return Math.round((10 + speed + comboBonus) * cfg.mult);
    },

    // ---- 玩家作答 ----
    answer: function (opt, timeout) {
      var s = this.state;
      if (!s || s.locked) return;
      s.locked = true;
      if (s.ticker) { clearInterval(s.ticker); s.ticker = null; }
      var q = s.queue[s.idx];
      var correct = !!(opt && opt.correct);
      var left = Math.max(0, (s.deadline - Date.now()) / 1000);
      var gain = 0;
      if (correct) {
        s.combo++; s.myCorrect++;
        gain = this.questionGain(left, s.combo);
        s.my += gain;
        showCombo(s.combo);   // 连击可视化：答对即时火焰特效，连对越多越炫
        writeExtProgress(s.scopeKey, q.word.id, 'mastered');
        Celebrate.answerCorrect();
      } else {
        s.combo = 0;
        hideCombo();          // 答错中断连击，立即收起特效
        writeExtProgress(s.scopeKey, q.word.id, 'learned');
        Celebrate.answerWrong();
      }
      var btns = document.querySelectorAll('#pk-options .choice-opt-btn');
      var _correctOpt = q.options.filter(function (o) { return o.correct; })[0];
      var correctText = _correctOpt ? _correctOpt.text : (q.word && q.word.word) || '';
      btns.forEach(function (b) {
        b.style.pointerEvents = 'none';
        var t = b.querySelector('span:last-child').textContent.trim();
        if (t === correctText) { b.style.background = '#f6ffed'; b.style.borderColor = '#52c41a'; b.style.color = '#52c41a'; }
        else if (opt && t === opt.text && !correct) { b.style.background = '#fff2f0'; b.style.borderColor = '#ff4d4f'; b.style.color = '#ff4d4f'; }
      });
      var fb = document.getElementById('pk-feedback');
      if (fb) {
        fb.style.display = 'block';
        fb.style.background = correct ? '#f6ffed' : '#fff2f0';
        fb.style.color = correct ? '#52c41a' : '#ff4d4f';
        fb.innerHTML = (correct ? '✅ 答对！+' + gain + ' 分' + (s.combo >= 2 ? ' · ' + s.combo + ' 连击🔥' : '') : (timeout ? '⏰ 时间到！' : '❌ 答错了')) +
          '<br><span style="font-size:12px;color:#999">正确答案：' + correctText + '</span>';
      }
      this.updateScores();
      this.checkBothDone();
    },

    // ---- AI 作答 ----
    aiAnswer: function (react) {
      var s = this.state;
      if (!s || s.aiDone) return;
      s.aiDone = true;
      var cfg = this.DIFF[s.diff];
      var correct = Math.random() < cfg.acc;
      var gain = 0;
      if (correct) {
        s.aiCombo++;
        // AI 与玩家同一公式：速度按实际剩余时间连续计分，连击同样加成
        gain = this.questionGain(Math.max(0, this.TIME - react), s.aiCombo);
        s.ai += gain;
      } else {
        s.aiCombo = 0;
      }
      this.updateScores();
      var st = document.getElementById('pk-status');
      if (st && s.locked) st.innerHTML = '本题结束，正在进入下一题…';
      this.checkBothDone();
    },

    updateScores: function () {
      var s = this.state;
      if (!s) return;
      var my = document.getElementById('pk-my-score');
      if (my) my.textContent = s.my;
      if (s.mode === 'ai') {
        var ai = document.getElementById('pk-ai-score');
        if (ai) ai.textContent = s.ai;
      }
    },

    // ---- 题间流转：AI 模式需双方作答；挑战模式玩家作答后即进入下一题 ----
    checkBothDone: function () {
      var s = this.state;
      if (!s || !s.locked) return;
      if (s.mode === 'ai' && !s.aiDone) return;
      var st = document.getElementById('pk-status');
      if (st) st.innerHTML = '本题结束，正在进入下一题…';
      var self = this;
      s.nextTimer = setTimeout(function () { s.idx++; self.renderQuestion(); }, 1300);
    },

    // ---- 结算 ----
    finish: function () {
      var s = this.state;
      if (!s) return;
      hideCombo();   // 结算时收起连击特效，避免悬浮残留
      this.stop();
      document.getElementById('pk-game').style.display = 'none';
      var area = document.getElementById('pk-result');
      area.style.display = 'block';

      // ---- 人机对战：有明确对手分，正常胜负结算 ----
      if (s.mode === 'ai') {
        this.recordResult(s.view, s.my, s.ai, s.myCorrect, s.queue.length, false);
        var stat = this.statFor(s.view);
        var win = s.my > s.ai, draw = s.my === s.ai;
        var emoji = win ? '🏆' : (draw ? '🤝' : '💪');
        var msg = win ? '你赢了！太厉害了！' : (draw ? '平局！再来一局分胜负！' : '差一点，再来一局！');
        var color = win ? '#52c41a' : (draw ? '#fa8c16' : '#ff6b6b');
        area.innerHTML =
          '<div style="text-align:center;padding:28px 12px">' +
            '<div style="font-size:72px;margin-bottom:12px">' + emoji + '</div>' +
            '<div style="font-size:24px;font-weight:800;color:' + color + ';margin-bottom:20px">' + msg + '</div>' +
            '<div style="display:flex;gap:12px;justify-content:center;margin-bottom:24px">' +
              '<div style="background:#eef4ff;border-radius:14px;padding:14px 28px"><div style="font-size:13px;color:#4f9fff">我</div><div style="font-size:32px;font-weight:800;color:#4f9fff">' + s.my + '</div></div>' +
              '<div style="background:#fff0f0;border-radius:14px;padding:14px 28px"><div style="font-size:13px;color:#ff6b6b">🤖 电脑</div><div style="font-size:32px;font-weight:800;color:#ff6b6b">' + s.ai + '</div></div>' +
            '</div>' +
            '<div style="font-size:14px;color:#888;margin-bottom:24px">难度 ' + this.DIFF[s.diff].label + ' ×' + this.DIFF[s.diff].mult + ' · 答对 ' + s.myCorrect + '/' + s.queue.length + ' 题 · 最高分 ' + stat.highScore + ' · 当前连胜 ' + stat.streak + '</div>' +
            '<button class="btn btn-primary" style="width:100%;margin-bottom:10px" onclick="PK.begin()">🔄 再来一局</button>' +
            '<button class="btn btn-secondary nav-back-btn" style="width:100%" onclick="PK.back()">返回</button>' +
          '</div>';
        if (win) { try { Celebrate.victory(); } catch (e) {} }
        else if (!draw) { try { Celebrate.defeat(); } catch (e) {} }
        // 平局不播胜负音乐
        return;
      }

      // ---- 同步对战（create / accept）：各自看自己得分，不含对手分，可分享比分对比 ----
      s.finished = true;
      var sig = this.queueSig(s.queue);
      this.recordResult(s.view, s.my, 0, s.myCorrect, s.queue.length, true, sig);
      var st = this.statFor(s.view);
      var acc = s.queue.length ? Math.round(s.myCorrect / s.queue.length * 100) : 0;
      area.innerHTML =
        '<div style="text-align:center;padding:26px 12px">' +
          '<div style="font-size:64px;margin-bottom:10px">🎉</div>' +
          '<div style="font-size:22px;font-weight:800;color:#333;margin-bottom:6px">你答完了！</div>' +
          '<div style="font-size:13px;color:#999;margin-bottom:20px">把比分发给朋友，看看谁更强</div>' +
          '<div style="background:linear-gradient(135deg,#eef4ff,#f6f0ff);border-radius:16px;padding:18px;margin-bottom:16px">' +
            '<div style="font-size:13px;color:#6c63ff;margin-bottom:6px">我的得分</div>' +
            '<div style="font-size:48px;font-weight:800;color:#4f9fff;line-height:1.1">' + s.my + '</div>' +
            '<div style="font-size:14px;color:#666;margin-top:8px">答对 <b>' + s.myCorrect + '/' + s.queue.length + '</b> 题 · 正确率 <b>' + acc + '%</b></div>' +
          '</div>' +
          '<div style="font-size:12px;color:#aaa;margin-bottom:16px">难度 ' + this.DIFF[s.diff].label + ' ×' + this.DIFF[s.diff].mult + ' · 最高分 ' + st.highScore + ' · 累计答题正确率 ' + (st.total ? Math.round(st.correct / st.total * 100) : 0) + '%</div>' +
          '<button class="btn btn-primary" style="width:100%;padding:13px;margin-bottom:10px;background:linear-gradient(135deg,#a55eea,#8854d0)" onclick="PK.copyChallenge(\'res\')">📊 分享比分给朋友</button>' +
          (navigator.share ? '<button class="btn btn-secondary" style="width:100%;padding:12px;margin-bottom:10px" onclick="PK.shareResult()">📤 发送比分</button>' : '') +
          '<button class="btn btn-secondary" style="width:100%;padding:12px;margin-bottom:10px" onclick="PK.rematch()">🔄 再答一次</button>' +
          '<button class="btn btn-secondary nav-back-btn" style="width:100%;padding:12px" onclick="PK.back()">返回</button>' +
        '</div>';
      Celebrate.result(acc);  // 答完结算：按本人正确率播放胜利/失利音乐
    },

    // 同步对战再答一次同一套题（题目完全一致）
    rematch: function () {
      var s = this.state;
      if (!s || (s.mode !== 'accept' && s.mode !== 'create')) return;
      s.my = 0; s.combo = 0; s.myCorrect = 0; s.idx = 0; s.finished = false;
      document.getElementById('pk-result').style.display = 'none';
      document.getElementById('pk-game').style.display = 'block';
      this.renderQuestion();
    },

    // ---- 挑战码：把整套题目编码进链接，朋友扫码后答同样的题（同步对战） ----
    challengeCode: function () {
      var s = this.state;
      if (!s || s.mode !== 'create') return '';
      // v2：直接携带精简后的整套题目（w=词三元组, m=题型, o=选项文本, c=正确项索引）
      // 这样应战方无需依赖本地词库，答到的题与发起方逐字一致
      return pkEncode({
        v: 2,
        scope: s.scopeKey,
        view: s.view,
        title: s.title,
        queue: s.queue.map(function (q) {
          return {
            w: [q.word.id, q.word.word, q.word.chinese],
            m: q.mode,
            o: q.options.map(function (o) { return o.text; }),
            c: q.options.map(function (o) { return !!o.correct; }).indexOf(true)
          };
        }),
        by: USER_ID
      });
    },
    challengeUrl: function () {
      var code = this.challengeCode();
      if (!code) return '';
      var base = location.href.split('?')[0].split('#')[0];
      return base + '?pk=' + code;
    },
    // ---- 比分码：答完后携带本人分数/题签名，对方打开做双方对比 ----
    resultPayload: function () {
      var s = this.state;
      if (!s || !s.finished) return null;
      return {
        v: 1, sig: this.queueSig(s.queue),
        s: s.my, c: s.myCorrect, t: s.queue.length,
        title: s.title, view: s.view, by: USER_ID
      };
    },
    resultCode: function () {
      var p = this.resultPayload();
      return p ? pkEncode(p) : '';
    },
    resultUrl: function () {
      var s = this.state;
      if (!s || !s.finished) return '';
      var p = this.resultPayload();
      if (!p) return '';
      var base = location.href.split('?')[0].split('#')[0];
      return base + '?pkres=' + pkEncode(p);
    },
    copyChallenge: function (kind) {
      var text;
      if (kind === 'res') text = this.resultUrl();
      else if (kind === 'url') text = this.challengeUrl();
      else text = this.challengeCode();
      if (!text) { toast('内容生成失败'); return; }
      var done = function () {
        toast(kind === 'res' ? '比分已复制，发给朋友看谁更强' : (kind === 'url' ? '挑战链接已复制，发给朋友吧' : '挑战码已复制，发给朋友吧'));
      };
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(done).catch(function () { PK._fallbackCopy(text, done); });
        } else { this._fallbackCopy(text, done); }
      } catch (e) { this._fallbackCopy(text, done); }
    },
    _fallbackCopy: function (text, done) {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed'; ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { toast('复制失败，请手动复制'); }
      document.body.removeChild(ta);
    },
    shareChallenge: function () {
      if (!navigator.share) { this.copyChallenge('url'); return; }
      navigator.share({ title: '单词 PK 同步挑战', text: '来答同一套题，比谁又快又准！', url: this.challengeUrl() }).catch(function () {});
    },
    shareResult: function () {
      if (!navigator.share) { this.copyChallenge('res'); return; }
      navigator.share({ title: '单词 PK 比分', text: '我得了 ' + ((this.state && this.state.my) || 0) + ' 分，来比比！', url: this.resultUrl() }).catch(function () {});
    },
    // 放大二维码：整屏遮罩展示大图，方便朋友扫码
    showQr: function () {
      var url = this.challengeUrl();
      if (!url) return;
      var old = document.getElementById('pk-qr-overlay');
      if (old && old.parentNode) old.parentNode.removeChild(old);
      var ov = document.createElement('div');
      ov.id = 'pk-qr-overlay';
      ov.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.75);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:20px';
      ov.innerHTML =
        '<div style="background:#fff;border-radius:20px;padding:24px;max-width:92vw;text-align:center">' +
          '<div style="font-size:18px;font-weight:800;color:#333;margin-bottom:16px">让朋友扫码迎战</div>' +
          '<canvas id="pk-qr-big" style="display:block;width:min(86vw,460px);height:min(86vw,460px);image-rendering:pixelated;margin:0 auto"></canvas>' +
          '<div style="font-size:12px;color:#999;margin:14px 0 16px">朋友扫码后点「开始迎战」，双方各答各的，答完分享比分</div>' +
          '<button class="btn btn-primary" style="width:100%;padding:12px" onclick="PK.closeQr()">关闭</button>' +
        '</div>';
      ov.addEventListener('click', function (e) { if (e.target === ov) PK.closeQr(); });
      document.body.appendChild(ov);
      try { Qr.draw(document.getElementById('pk-qr-big'), url); } catch (e) {}
    },
    closeQr: function () {
      var ov = document.getElementById('pk-qr-overlay');
      if (ov && ov.parentNode) ov.parentNode.removeChild(ov);
    },

    // ---- 比分对比页：打开朋友分享的比分链接时展示双方成绩 ----
    showResultCompare: function (p) {
      this.stop();
      this.state = { mode: 'result' };
      this._syncPkTabBar();   // 比分对比页无来源模块，隐藏 PK 页 tab 栏
      switchView('pk');
      var tt = document.getElementById('topbar-title');
      if (tt) tt.textContent = '📊 比分对比';
      var bl = document.getElementById('pk-back-label');
      if (bl) bl.textContent = '返回';
      document.getElementById('pk-game').style.display = 'none';
      document.getElementById('pk-setup').style.display = 'none';
      var area = document.getElementById('pk-result');
      area.style.display = 'block';

      // 读取本机同题成绩作为「我的成绩」
      var mine = null;
      try {
        var last = JSON.parse(localStorage.getItem('pk_last_' + USER_ID) || '{}');
        mine = last[p.sig] || null;
      } catch (e) {}

      var friend = { s: p.s, c: p.c, t: p.t, by: p.by };
      var mineHtml, verdict;
      if (mine) {
        var win = mine.s > friend.s, draw = mine.s === friend.s;
        verdict = win ? '🏆 你赢了！' : (draw ? '🤝 平局！' : '💪 朋友赢了，再来一局！');
        var vcolor = win ? '#52c41a' : (draw ? '#fa8c16' : '#ff6b6b');
        mineHtml =
          '<div style="display:flex;gap:12px;justify-content:center;margin:18px 0">' +
            '<div style="background:#eef4ff;border-radius:14px;padding:14px 22px"><div style="font-size:13px;color:#4f9fff">🙋 我</div><div style="font-size:34px;font-weight:800;color:#4f9fff">' + mine.s + '</div><div style="font-size:12px;color:#999">答对 ' + mine.c + '/' + mine.t + '</div></div>' +
            '<div style="background:#f6f0ff;border-radius:14px;padding:14px 22px"><div style="font-size:13px;color:#a55eea">👥 朋友</div><div style="font-size:34px;font-weight:800;color:#a55eea">' + friend.s + '</div><div style="font-size:12px;color:#999">答对 ' + friend.c + '/' + friend.t + '</div></div>' +
          '</div>' +
          '<div style="font-size:22px;font-weight:800;color:' + vcolor + ';margin-bottom:20px">' + verdict + '</div>';
        if (win) { try { Celebrate.victory(); } catch (e) {} }
        else if (!draw) { try { Celebrate.defeat(); } catch (e) {} }
        // 平局不播胜负音乐
      } else {
        mineHtml =
          '<div style="background:#f6f0ff;border-radius:14px;padding:18px;margin:18px 0">' +
            '<div style="font-size:13px;color:#a55eea;margin-bottom:6px">👥 朋友的成绩</div>' +
            '<div style="font-size:44px;font-weight:800;color:#a55eea;line-height:1.1">' + friend.s + '</div>' +
            '<div style="font-size:13px;color:#666;margin-top:8px">答对 ' + friend.c + '/' + friend.t + ' 题</div>' +
          '</div>' +
          '<div style="font-size:13px;color:#999;line-height:1.6;margin-bottom:18px">你还没答过这套题。<br>让朋友把挑战二维码发给你，答同一套题后就能比高低！</div>';
      }
      area.innerHTML =
        '<div style="text-align:center;padding:26px 12px">' +
          '<div style="font-size:64px;margin-bottom:10px">📊</div>' +
          '<div style="font-size:22px;font-weight:800;color:#333;margin-bottom:6px">朋友发来比分！</div>' +
          '<div style="font-size:13px;color:#999;margin-bottom:8px">' + esc(p.title || '单词 PK') + '</div>' +
          mineHtml +
          '<button class="btn btn-secondary nav-back-btn" style="width:100%;padding:13px" onclick="PK.back()">返回</button>' +
        '</div>';
      if (window.scrollTo) window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // ========== 单词拼写重组（每个单元都能玩） ==========
  // 玩法：给出本单元某个单词的中文与打乱的字母块，用户点击字母按顺序拼出原单词，
  //      填满自动判定对错并反馈、发积分；可重新打乱 / 重置 / 查看答案 / 上一个 / 下一个
  const Spell = {
    scope: null,   // 模块复用时：{type,label,key,mountId,backLabel,words,hide}；单元模式为 null
    pool: [],      // 当前可拼写的单词
    idx: 0,
    tiles: [],     // [{id, ch, used}] 打乱后的字母块
    slots: [],     // [{ch, tileId}] 已填字母槽
    solved: {},    // 本轮拼对的单词 id
    locked: false, // 判定为正确后锁定（不再接受修改）
    fb: null,      // {type:'ok'|'bad'|'info', html:''}
    badFlash: false,
    _hidden: [],

    // 取消「答对后自动进入下一个单词」的定时器（翻页/重开/离开时调用）
    _cancelAutoNext() {
      if (this._autoNextTimer) { clearTimeout(this._autoNextTimer); this._autoNextTimer = null; }
    },

    // 渲染挂载点：模块用各自的 *-spell-area，单元仍用 spell-game-area
    area() {
      return document.getElementById(this.scope ? this.scope.mountId : 'spell-game-area');
    },
    scopeKey() {
      return (this.scope && this.scope.key) || currentModule || '';
    },
    label() {
      return (this.scope && this.scope.label) || '本单元';
    },
    _esc(s) {
      return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    },
    // 返回按钮：单元回单词表，模块走 Spell.back()（就地模式自动恢复分类页）
    backButtonHtml() {
      const label = this.scope ? (this.scope.backLabel || '返回') : '返回单词表';
      const fn = this.scope ? 'Spell.back()' : 'showWordList()';
      return '<button class="btn btn-secondary nav-back-btn" style="width:100%;max-width:320px;margin-top:10px;display:flex;align-items:center;justify-content:center;gap:6px" onclick="' + fn + '" type="button" aria-label="' + this._esc(label) + '"><span class="nav-back-ico" aria-hidden="true">←</span> ' + this._esc(label) + '</button>';
    },

    // 只有纯字母、长度合适的英文单词才适合做拼写题
    // 模块复用时优先用外部传入的词表（KET/小托福/拼读），否则退回当前单元
    usableWords() {
      const src = (this.scope && this.scope.words) || currentWords || [];
      return (src || []).map(function (w) {
        return {
          id: w.id != null ? w.id : ('sw' + String(w.word || w.w || '')),
          word: String(w.word || w.w || '').trim(),
          chinese: String(w.chinese || w.c || w.cn_short || '').trim(),
          phonetic: w.phonetic || ''
        };
      }).filter(function (w) { return /^[A-Za-z]{2,12}$/.test(w.word); });
    },

    progressKey() {
      return 'spell_idx_' + USER_ID + '_' + this.scopeKey();
    },

    // 退出拼写：收起挂载点、恢复被隐藏的兄弟节点、清掉本轮状态
    exit() {
      this._cancelAutoNext();
      this.restoreSiblings();
      if (this.scope) {
        const m = document.getElementById(this.scope.mountId);
        if (m) { m.style.display = 'none'; m.innerHTML = ''; }
      } else {
        const ua = document.getElementById('spell-game-area');
        if (ua) { ua.style.display = 'none'; ua.innerHTML = ''; }
      }
      this.scope = null;
      this.pool = []; this.idx = 0; this.tiles = []; this.slots = [];
      this.solved = {}; this.locked = false; this.fb = null; this.badFlash = false;
    },

    // 返回：就地模式先退出功能区回到分类节点页；单元模式回单词表
    back() {
      if (typeof EXT_FEATURE !== 'undefined' && EXT_FEATURE.active) {
        extFeatureRestore();
        if (typeof syncToeflPlanBackLabel === 'function') syncToeflPlanBackLabel();
        return;
      }
      const type = this.scope && this.scope.type;
      this.exit();
      if (type === 'unit' && typeof showWordList === 'function') showWordList();
      if (typeof syncToeflPlanBackLabel === 'function') syncToeflPlanBackLabel();
      if (window.scrollTo) window.scrollTo({ top: 0, behavior: 'smooth' });
    },

    hideSiblings(ids) {
      this._hidden = [];
      const self = this;
      (ids || []).forEach(function (id) {
        if (typeof EXT_FEATURE !== 'undefined' && EXT_FEATURE.active && extFeatureIsEntryId(id)) return;
        const el = document.getElementById(id);
        if (el && el.style.display !== 'none') {
          self._hidden.push({ el: el, display: el.style.display });
          el.style.display = 'none';
        }
      });
    },

    restoreSiblings() {
      (this._hidden || []).forEach(function (h) { h.el.style.display = h.display; });
      this._hidden = [];
    },

    // opts：单元模式传布尔 fresh（兼容旧调用）；模块模式传
    // {type,label,key,mountId,backLabel,words,hide,fresh}
    start(opts) {
      this._cancelAutoNext();
      if (typeof opts === 'boolean') opts = { fresh: opts };
      opts = opts || {};
      const isUnit = !opts.type || opts.type === 'unit';
      this.exit();   // 先收起上一轮（含其它模块作用域）
      if (typeof Match !== 'undefined' && Match.stop) Match.stop();
      if (typeof Doodle !== 'undefined' && Doodle.scope) Doodle.exit();

      if (isUnit) {
        if (!currentModule || !currentWords || currentWords.length === 0) {
          toast('请先选择一个模块');
          learnMode = null;
          learnRestoreFn = null;
          switchView('home');
          return;
        }
        this.scope = null;
      } else {
        if (!opts.words || !opts.words.length) { toast('这里还没有可拼写的单词'); return; }
        this.scope = {
          type: opts.type,
          label: opts.label || '本节',
          key: opts.key || opts.type,
          mountId: opts.mountId,
          backLabel: opts.backLabel || '返回',
          words: opts.words,
          hide: opts.hide || []
        };
      }
      this.pool = this.usableWords();
      this.solved = {};
      this.fb = null;
      this.badFlash = false;
      // 记住上一次玩到第几个单词（换单元/分类后从头开始）
      if (!opts.fresh) {
        const saved = parseInt(localStorage.getItem(this.progressKey()) || '0', 10);
        this.idx = (saved > 0 && saved < this.pool.length) ? saved : 0;
      } else {
        this.idx = 0;
      }

      if (isUnit) {
        learnMode = 'spell';
        learnRestoreFn = restoreSpellView;
        switchView('learn');
        setActiveTab('spell');
        document.getElementById('topbar-title').textContent = '🔤 单词拼写';
        document.getElementById('learn-module-title').style.display = 'block';
        document.getElementById('word-list').style.display = 'none';
        document.getElementById('word-detail-area').style.display = 'none';
        document.getElementById('choice-learn-area').style.display = 'none';
        document.getElementById('match-game-area').style.display = 'none';
        document.getElementById('quiz-toggle-bar').style.display = '';
        var _dA3 = document.getElementById('doodle-game-area');
        if (_dA3) _dA3.style.display = 'none';
      } else {
        this.hideSiblings(this.scope.hide);
      }
      const area = this.area();
      if (area) area.style.display = 'block';

      if (this.pool.length === 0) {
        if (area) area.innerHTML =
          '<div class="spell-card"><div class="empty-state"><div class="empty-state-icon">🔤</div>' +
          '<div>' + (isUnit ? '本单元' : '本类') + '暂无可拼写的单词</div>' +
          this.backButtonHtml() + '</div></div>';
        return;
      }
      this.load(false);
      if (window.scrollTo) window.scrollTo({ top: 0, behavior: 'smooth' });
    },

    // 再来一轮：保留当前作用域（模块版不能退回单元模式）
    restart() {
      const s = this.scope;
      if (!s) { this.start({ fresh: true }); return; }
      this.start({
        type: s.type, label: s.label, key: s.key, mountId: s.mountId,
        backLabel: s.backLabel, words: s.words, hide: s.hide, fresh: true
      });
    },

    // 载入当前单词：拆成字母块并打乱（保证打乱结果不等于原单词）
    load(shuffleRandom) {
      this._cancelAutoNext();
      const w = this.pool[this.idx];
      if (!w) { this.finish(); return; }
      const letters = String(w.word).toLowerCase().split('');
      const order = shuffle(letters.map(function (ch, i) { return i; }));
      let seq = order.map(function (i) { return letters[i]; }).join('');
      const target = letters.join('');
      // 全随机可能刚好拼出正确顺序，重排几次避免“一进来就是答案”
      for (let t = 0; t < 8 && seq === target && target.length > 1; t++) {
        const o2 = shuffle(letters.map(function (ch, i) { return i; }));
        seq = o2.map(function (i) { return letters[i]; }).join('');
      }
      const self = this;
      this.tiles = seq.split('').map(function (ch, i) {
        return { id: 't' + i + '_' + ch + '_' + i, ch: ch, used: false };
      });
      this.slots = letters.map(function () { return { ch: null, tileId: null }; });
      this.locked = false;
      this.badFlash = false;
      this.fb = null;
      localStorage.setItem(this.progressKey(), String(this.idx));
      this.render();
    },

    current() { return this.pool[this.idx]; },

    // 点击字母块 → 放进第一个空格子
    pickTile(tileId) {
      if (this.locked) return;
      const t = this.tiles.filter(function (x) { return x.id === tileId && !x.used; })[0];
      if (!t) return;
      const slot = this.slots.filter(function (s) { return s.ch === null; })[0];
      if (!slot) return;
      slot.ch = t.ch;
      slot.tileId = t.id;
      t.used = true;
      this.fb = null;
      this.badFlash = false;
      this.render();
      if (this.slots.every(function (s) { return s.ch !== null; })) this.check();
    },

    // 点击已填的格子 → 字母退回原位
    pickSlot(i) {
      if (this.locked) return;
      const s = this.slots[i];
      if (!s || s.ch === null) return;
      let t = this.tiles.filter(function (x) { return x.id === s.tileId; })[0];
      // 兜底：格子有字母但 tileId 缺失（异常/历史状态）时，按字母找回一个已隐藏的同类字母块恢复，
      // 避免该字母块永久隐藏造成「字母丢失」。重复字母（如 apple 的两个 p）找回任意一个即可。
      if (!t && s.ch) {
        t = this.tiles.filter(function (x) { return x.used && x.ch === s.ch; })[0];
      }
      if (t) t.used = false;
      s.ch = null;
      s.tileId = null;
      this.fb = null;
      this.badFlash = false;
      this.render();
    },

    // 删除：退掉最后一个已填的字母（复用 pickSlot 的退回逻辑）
    del() {
      if (this.locked) { toast('已经拼对啦，点「' + (this.idx < this.pool.length - 1 ? '跳过' : '完成') + '」继续'); return; }
      let last = -1;
      this.slots.forEach(function (s, i) { if (s.ch !== null) last = i; });
      if (last < 0) { toast('还没有填入字母'); return; }
      this.pickSlot(last);
    },

    check() {
      const w = this.current();
      if (!w) return;
      const answer = String(w.word).toLowerCase();
      const input = this.slots.map(function (s) { return s.ch; }).join('').toLowerCase();
      if (input === answer) this.correct(w);
      else this.wrong(input, answer);
    },

    correct(w) {
      this.locked = true;
      this.badFlash = false;
      this.solved[w.id] = true;
      // 模块拼写的成绩计入对应分类的报告进度（与单词学习/测验同口径）
      if (this.scope && typeof writeExtProgress === 'function') {
        try { writeExtProgress(this.scope.key, [w.id], 'mastered'); } catch (e) {}
      }
      const self = this;
      this.fb = {
        type: 'ok',
        html: '🎉 拼写正确！<b style="font-size:17px">' + String(w.word) + '</b> ' + (w.chinese || '')
      };
      this.render(true);
      let earned = 0;
      const res = Points.earn('spell_correct', 'spell_' + this.scopeKey() + '_' + w.id + '_' + String(w.word).toLowerCase());
      if (res.success) {
        earned = res.points;
        showPointsToast(res.points, Points.getMessage('spell_correct'));
        updatePointsDisplay();
      } else {
        this.fb.html += '<div style="font-size:13px;color:#7a829a;margin-top:4px">（这个单词已经拿过积分啦）</div>';
        this.render(true);
      }
      // 先提交积分状态并刷新显示，再播放庆祝；try 包裹避免庆祝异常阻断积分记录
      try { Celebrate.correct(); } catch (e) {}
      try { speakWord(w.word); } catch (e) {}
      // 本单元全部拼完 → 额外奖励
      const solvedCount = Object.keys(this.solved).length;
      if (solvedCount >= this.pool.length) {
        const bonus = Points.earn('spell_unit_clear', 'spell_unit_' + this.scopeKey() + '_' + this.pool.length);
        if (bonus.success) {
          showPointsToast(bonus.points, Points.getMessage('spell_unit_clear'));
          updatePointsDisplay();
        }
      }
      // 答对后自动跳到下一个单词（最后一题自动进结算），无需手点「跳过/完成」。
      // 停留 900ms 让用户看清「拼写正确 + 答案」。重开/翻页/离开由各入口 _cancelAutoNext 清理，
      // 回调再校验 round 与可见性，避免用户已离开拼写页还被跳走。
      const spellRound = this.idx;
      this._autoNextTimer = setTimeout(function () {
        self._autoNextTimer = null;
        if (spellRound !== self.idx || !self.locked) return;
        var area = self.area();
        if (!area || area.style.display === 'none' || !area.getClientRects().length) return;
        self.next();
      }, 900);
    },

    wrong(input, answer) {
      this.badFlash = true;
      this.fb = {
        type: 'bad',
        html: '❌ 你拼的是 <b>' + input + '</b>，还差一点，再试一次！'
      };
      this.render();
      Celebrate.wrong();            // 答错：提示音 + 震动
      const self = this;
      setTimeout(function () {
        if (self.fb && self.fb.type === 'bad') {
          self.badFlash = false;
          self.render();
        }
      }, 500);
    },

    reshuffle() {
      if (this.locked) return;   // 已拼对：按钮置灰，这里兜底不做任何事（前进请用「跳过」）
      const w = this.current();
      this.load(true);
      this.fb = { type: 'info', html: '🔀 已重新打乱，再拼一次！' };
      this.render();
    },

    reset() {
      if (this.locked) { this.locked = false; }
      this.slots.forEach(function (s) { s.ch = null; s.tileId = null; });
      this.tiles.forEach(function (t) { t.used = false; });
      this.fb = null;
      this.badFlash = false;
      this.render();
    },

    reveal() {
      const w = this.current();
      if (!w) return;
      // 已拼对：不再覆盖「拼写正确」反馈，否则会留下「点重新打乱再拼一遍」的提示，
      // 而此时「重新打乱」已置灰，形成矛盾引导。
      if (this.locked) return;
      const letters = String(w.word).toLowerCase().split('');
      // 用字母块按顺序填满格子（不参与积分 judging）
      // 先把所有字母块复位再统一分配：若沿用已有 used 状态，
      // 之前输入过的字母块会被 !used 过滤掉、格子 tileId=null，
      // 之后删除该格时 pickSlot 找不到 tile，字母块永久隐藏（表现为字母丢失）。
      this.tiles.forEach(function (t) { t.used = false; });
      const pool = this.tiles.slice();
      this.slots = letters.map(function (ch) {
        const t = pool.filter(function (x) { return !x.used && x.ch === ch; })[0];
        if (t) { t.used = true; return { ch: ch, tileId: t.id }; }
        return { ch: ch, tileId: null };
      });
      this.fb = {
        type: 'info',
        html: '👀 正确答案是 <b style="font-size:17px">' + String(w.word) + '</b> ' + (w.chinese || '') +
              '<div style="font-size:13px;color:#a08107;margin-top:4px">点「🔀 重新打乱」换一组字母块，自己再拼一遍</div>'
      };
      this.badFlash = false;
      this.render();
      try { speakWord(w.word); } catch (e) {}
    },

    prev() {
      if (this.idx <= 0) { toast('已经是第一个单词了'); return; }
      this.idx--;
      this.load(true);
      if (this.scope && this.scope.mountId) stabilizeQuizScroll(null, '#' + this.scope.mountId + ' .spell-card');
      else stabilizeQuizScroll('#view-learn', '#spell-game-area .spell-card');
    },

    next() {
      if (this.idx >= this.pool.length - 1) { this.finish(); return; }
      this.idx++;
      this.load(true);
      if (this.scope && this.scope.mountId) stabilizeQuizScroll(null, '#' + this.scope.mountId + ' .spell-card');
      else stabilizeQuizScroll('#view-learn', '#spell-game-area .spell-card');
    },

    skip() {
      this.next();
    },

    finish() {
      this._cancelAutoNext();
      const total = this.pool.length;
      const done = Object.keys(this.solved).length;
      const area = this.area();
      if (!area) return;
      const label = this.label();
      area.innerHTML =
        '<div class="spell-card"><div class="spell-done">' +
        '<div class="sd-emoji">' + (done >= total ? '🎉' : '👏') + '</div>' +
        '<div class="sd-title">' + (done >= total ? label + '全部拼完啦！' : label + '单词已全部过一遍') + '</div>' +
        '<div class="sd-sub">' + label + '共 ' + total + ' 个单词，本轮拼对 ' + done + ' 个<br>可以再练一轮</div>' +
        '<div class="spell-nav" style="max-width:320px;margin:16px auto 0">' +
        '<button class="quiz-nav-btn" style="flex:1" onclick="Spell.prev()">⬅️ 上一题</button>' +
        '<button class="btn btn-primary" style="flex:1;width:auto;margin-top:0" onclick="Spell.restart()">🔄 再拼一轮</button>' +
        '</div>' +
        this.backButtonHtml() +
        '</div></div>';
    },

    speak() {
      const w = this.current();
      if (w) speakWord(w.word);
    },

    render(solved) {
      const area = this.area();
      if (!area) return;
      const w = this.current();
      if (!w) { this.finish(); return; }
      const esc = function (s) { return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
      const pct = Math.round((this.idx / this.pool.length) * 100);
      let slotsHtml = '';
      const self = this;
      this.slots.forEach(function (s, i) {
        let cls = 'spell-slot';
        if (s.ch) cls += ' filled';
        if (solved) cls += ' ok';
        if (self.badFlash) cls += ' bad';
        slotsHtml += '<div class="' + cls + '" style="--i:' + i + '" onclick="Spell.pickSlot(' + i + ')" data-slot="' + i + '">' +
                     (s.ch ? String(s.ch).toLowerCase() : '') + '</div>';
      });
      let tilesHtml = '';
      this.tiles.forEach(function (t) {
        tilesHtml += '<button class="spell-tile' + (t.used ? ' used' : '') + '" id="' + t.id + '" ' +
                     'onclick="Spell.pickTile(\'' + t.id + '\')" ' + (t.used ? 'disabled' : '') + '>' +
                     String(t.ch).toLowerCase() + '</button>';
      });
      const fbHtml = this.fb
        ? '<div class="spell-fb ' + this.fb.type + '">' + this.fb.html + '</div>'
        : '';
      const dots = this.tiles.length;
      area.innerHTML =
        '<div class="spell-card">' +
          '<div class="spell-top">' +
            '<div>' +
              '<div class="spell-title">🔤 单词拼写</div>' +
              '<div class="spell-sub">' + this._esc(this.label()) + ' ' + this.pool.length + ' 个单词 · 已拼对 ' + Object.keys(this.solved).length + ' 个</div>' +
            '</div>' +
            '<div style="font-size:13px;font-weight:700;color:#6c63ff;white-space:nowrap">第 ' + (this.idx + 1) + '/' + this.pool.length + '</div>' +
          '</div>' +
          '<div class="spell-bar"><i style="width:' + pct + '%"></i></div>' +
          '<div class="spell-prompt">' +
            '<div class="sp-cn">' + esc(w.chinese) + '</div>' +
            '<div class="sp-ph">共 ' + dots + ' 个字母' + (w.phonetic ? ' · ' + esc(w.phonetic) : '') + '</div>' +
            '<button class="speak-btn" style="margin-top:8px" onclick="Spell.speak()">🔊 听发音</button>' +
          '</div>' +
          '<div class="spell-slots">' + slotsHtml + '</div>' +
          (this.locked
            ? ''
            : '<div class="spell-tools"><button class="spell-del-btn" onclick="Spell.del()">⌫ 删除</button></div>' +
              '<div class="spell-label">点上面的格子可以把字母退回来，或用「⌫ 删除」退掉最后一个</div>' +
              '<div class="spell-pool">' + tilesHtml + '</div>') +
          fbHtml +
          '<div class="spell-acts">' +
            '<button class="spell-act"' + (this.locked ? ' disabled' : '') + ' onclick="Spell.reshuffle()">🔀 重新打乱</button>' +
            '<button class="spell-act"' + (this.locked ? ' disabled' : '') + ' onclick="Spell.reveal()">👁 查看答案</button>' +
            '<button class="spell-act" onclick="Spell.skip()">⏭ ' + (this.idx < this.pool.length - 1 ? '跳过' : '完成') + '</button>' +
          '</div>' +
          (this.idx > 0
            ? '<div class="spell-nav"><button class="quiz-nav-btn" style="flex:1" onclick="Spell.prev()">⬅️ 上一题</button></div>'
            : '') +
        '</div>';
    }
  };

  function startSpell(fresh) {
    Spell.start(fresh === true);
  }

  // ========== 单词随手拼（看中文写英文：键盘输入） ==========
  var Doodle = {
    scope: null,        // {type,label,key,mountId,backLabel,words,hide}
    queue: [],          // 打乱后的题目
    idx: 0,
    phase: 'ask',       // ask | ok
    done: {},           // 已写对的单词（小写）
    tries: 0,
    hint: false,
    input: '',
    fb: null,
    _hidden: [],
    _wantFocus: false,

    start(opts) {
      const words = (opts.words || []).map(function (w) {
        return { word: String(w.word || '').trim(), chinese: String(w.chinese || '').trim(), phonetic: w.phonetic || '' };
      }).filter(function (w) { return w.word && w.chinese; });
      if (!words.length) { toast('这里还没有可练的单词'); return; }
      this.exit();
      if (typeof Spell !== 'undefined' && Spell.scope) Spell.exit();
      this.scope = {
        type: opts.type || 'unit',
        label: opts.label || '本节',
        key: opts.key || opts.type || 'unit',
        mountId: opts.mountId,
        backLabel: opts.backLabel || '返回单词表',
        words: words,
        hide: opts.hide || []
      };
      this.queue = shuffle(words.slice());
      this.clearAdvance();
      this.idx = 0; this.done = {}; this.phase = 'ask';
      this.tries = 0; this.hint = false; this.input = ''; this.fb = null;
      if (this.scope.hide.length) this.hideSiblings(this.scope.hide);
      const mount = document.getElementById(this.scope.mountId);
      if (mount) mount.style.display = 'block';
      this.render();
    },

    exit() {
      this.restoreSiblings();
      if (this.scope) {
        const m = document.getElementById(this.scope.mountId);
        if (m) { m.style.display = 'none'; m.innerHTML = ''; }
      }
      this.clearAdvance();
      this.scope = null; this.queue = []; this.idx = 0; this.done = {};
      this.fb = null; this.phase = 'ask'; this.input = '';
    },

    back() {
      if (typeof EXT_FEATURE !== 'undefined' && EXT_FEATURE.active) {
        extFeatureRestore();
        if (typeof syncToeflPlanBackLabel === 'function') syncToeflPlanBackLabel();
        return;
      }
      const type = this.scope && this.scope.type;
      this.exit();
      if (type === 'unit' && typeof showWordList === 'function') showWordList();
      if (typeof syncToeflPlanBackLabel === 'function') syncToeflPlanBackLabel();
      // 模块功能：退出随手拼后 tab 栏回到「单词表」高亮
      if (window.scrollTo) window.scrollTo({ top: 0, behavior: 'smooth' });
    },

    hideSiblings(ids) {
      this._hidden = [];
      const self = this;
      (ids || []).forEach(function (id) {
        if (typeof EXT_FEATURE !== 'undefined' && EXT_FEATURE.active && extFeatureIsEntryId(id)) return;
        const el = document.getElementById(id);
        if (el && el.style.display !== 'none') {
          self._hidden.push({ el: el, display: el.style.display });
          el.style.display = 'none';
        }
      });
    },

    restoreSiblings() {
      (this._hidden || []).forEach(function (h) { h.el.style.display = h.display; });
      this._hidden = [];
    },

    current() { return this.queue[this.idx]; },

    // ---- 键盘模式 ----
    onInput(v) {
      this.input = String(v || '');
      const w = this.current();
      if (!w) return;
      const ans = String(w.word).toLowerCase();
      const val = this.input.trim().toLowerCase();
      const inp = document.getElementById('do-input');
      if (inp) {
        inp.classList.toggle('ok', val === ans);
        if (val !== ans) inp.classList.remove('bad');
      }
      if (val && val === ans) this.correct(w);   // 打满即自动判对，节奏更顺
    },

    submit() {
      const w = this.current();
      if (!w) return;
      if (this.phase === 'ok' || this._advPending) return;
      const val = String(this.input || '').trim().toLowerCase().replace(/\s+/g, ' ');
      const ans = String(w.word).toLowerCase().replace(/\s+/g, ' ');
      if (!val) { toast('先写一下答案吧'); return; }
      if (val === ans) this.correct(w);
      else this.wrong(w, this.input.trim());
    },

    // 提交后自动进入下一题（卡片内不放任何导航按钮）
    scheduleNext(delay) {
      const self = this;
      if (this._advTimer) { clearTimeout(this._advTimer); }
      this._advPending = true;
      this._advTimer = setTimeout(function () {
        self._advTimer = null;
        self._advPending = false;
        self.next();
      }, delay);
    },

    clearAdvance() {
      if (this._advTimer) { clearTimeout(this._advTimer); this._advTimer = null; }
      this._advPending = false;
    },

    hintFirst() {
      const w = this.current();
      if (!w) return;
      this.hint = true;
      this.fb = {
        type: 'info',
        html: '💡 首字母是 <b>' + escDoodle(String(w.word).slice(0, 1).toUpperCase()) + '</b>，共 ' +
              String(w.word).replace(/[^A-Za-z]/g, '').length + ' 个字母'
      };
      this.render();
    },

    // ---- 判分 ----
    correct(w) {
      if (this.phase === 'ok') return;
      this.phase = 'ok';
      const key = String(w.word).toLowerCase();
      this.done[key] = true;
      try { Celebrate.correct(); } catch (e) {}
      try { speakWord(w.word); } catch (e) {}
      let extra = '';
      const res = Points.earn('doodle_correct', 'doodle_' + key);
      if (res && res.success) {
        showPointsToast(res.points, Points.getMessage('doodle_correct'));
        updatePointsDisplay();
      } else {
        extra = '<div style="font-size:12.5px;color:#7a829a;margin-top:4px">（这个单词的积分已经拿过啦）</div>';
      }
      this.fb = {
        type: 'ok',
        html: '✅ 正确<b style="font-size:17px;margin-left:6px">' + escDoodle(w.word) + '</b>' + extra
      };
      this.render();
      this.scheduleNext(1400);      // 答对：稍作停留后自动下一题
    },

    wrong(w, val) {
      this.tries++;
      try { Celebrate.wrong(); } catch (e) {}
      const ans = String(w.word);
      try { speakWord(ans); } catch (e) {}
      this.input = '';
      this._badFlash = true;
      this._advPending = true;      // 已提交，等看完正确答案后自动下一题
      this.fb = {
        type: 'bad',
        html: '不对哦，正确拼写是：<b style="font-size:17px">' + escDoodle(ans) + '</b>'
      };
      this.render();
      setTimeout(function () { Doodle._badFlash = false; const i = document.getElementById('do-input'); if (i) i.classList.remove('bad'); }, 500);
      this.scheduleNext(2400);      // 答错：留出看清拼写的时间后自动下一题
    },

    // ---- 导航 ----
    resetQ() {
      this.clearAdvance();
      this._badFlash = false;
      this.phase = 'ask'; this.tries = 0; this.hint = false;
      this.input = ''; this.fb = null;
      this.render();
    },

    prev() {
      if (this.idx <= 0) { toast('已经是第一个单词了'); return; }
      this.idx--; this.resetQ();
      if (this.scope && this.scope.mountId) stabilizeQuizScroll(null, '#' + this.scope.mountId + ' .do-card');
    },

    next() {
      if (this.idx >= this.queue.length - 1) { this.finish(); return; }
      this.idx++; this.resetQ();
      if (this.scope && this.scope.mountId) stabilizeQuizScroll(null, '#' + this.scope.mountId + ' .do-card');
    },

    skip() { this.next(); },

    restart() {
      const s = this.scope;
      if (!s) return;
      this.start({ type: s.type, label: s.label, key: s.key, mountId: s.mountId, backLabel: s.backLabel, words: s.words, hide: s.hide });
    },

    finish() {
      const mount = this.scope ? document.getElementById(this.scope.mountId) : null;
      if (!mount) return;
      const total = this.queue.length;
      const right = Object.keys(this.done).length;
      const label = this.scope.label || '本节';
      try { Celebrate.play(); } catch (e) {}
      const res = Points.earn('doodle_clear', 'doodle_clear_' + this.scope.key);
      let bonusHtml = '';
      if (res && res.success) {
        showPointsToast(res.points, Points.getMessage('doodle_clear'));
        updatePointsDisplay();
        bonusHtml = '<div style="font-size:12.5px;color:#a08a6a;margin-top:6px">额外积分 +' + res.points + '</div>';
      }
      mount.innerHTML =
        '<div class="do-card"><div class="do-done">' +
          '<div class="dd-emoji">' + (right >= total ? '🎉' : '👏') + '</div>' +
          '<div class="dd-title">' + (right >= total ? label + '全部写对啦！' : '这一轮写完啦') + '</div>' +
          '<div class="dd-sub">' + escDoodle(label) + '共 ' + total + ' 个词，写对 ' + right + ' 个' + bonusHtml + '</div>' +
          '<div class="do-nav" style="max-width:320px;margin:16px auto 0">' +
            '<button class="btn btn-primary" onclick="Doodle.restart()">🔄 再来一轮</button>' +
            '<button class="btn btn-secondary nav-back-btn" onclick="Doodle.back()">← 返回</button>' +
          '</div>' +
        '</div></div>';
    },

    render() {
      const mount = this.scope ? document.getElementById(this.scope.mountId) : null;
      if (!mount) return;
      const w = this.current();
      if (!w) { this.finish(); return; }
      const total = this.queue.length;
      const right = Object.keys(this.done).length;
      const label = this.scope.label || '本节';
      const pct = Math.round((this.idx / total) * 100);
      const answer = String(w.word);
      const letters = answer.replace(/[^A-Za-z]/g, '').length;
      const solved = this.phase === 'ok';

      let hintText = '共 ' + letters + ' 个字母' + (w.phonetic ? ' · ' + escDoodle(w.phonetic) : '');
      if (this.hint) hintText += ' · 首字母 <b>' + escDoodle(answer.slice(0, 1).toUpperCase()) + '</b>';

      // 答题区（写对后由反馈条统一呈现结果）
      const bodyHtml =
        '<div class="do-input-wrap">' +
          '<input id="do-input" class="do-input' + (this._badFlash ? ' bad' : '') + '" type="text" autocomplete="off" autocorrect="off" ' +
            'autocapitalize="none" spellcheck="false" placeholder="直接用键盘输入，回车提交" value="' + escDoodle(this.input) + '" ' +
            (solved || this._advPending ? 'readonly ' : '') +
            'oninput="Doodle.onInput(this.value)" ' +
            'onkeydown="if(event.key===\'Enter\'){event.preventDefault();Doodle.submit();}">' +
        '</div>';

      // 反馈
      let fbHtml = '';
      if (this.fb) {
        fbHtml = '<div class="do-fb ' + this.fb.type + '">' + this.fb.html + '</div>';
      }

      // 底部返回入口：就地 tab 模式由 stage 顶部统一「返回本类/本组/本天」按钮接管，此处不再重复渲染；独立随手拼页仍保留
      const inExtInlineMode = (typeof EXT_FEATURE !== 'undefined' && EXT_FEATURE.active);
      const footHtml = inExtInlineMode ? '' :
        '<div class="do-foot">' +
          '<button class="do-link" type="button" onclick="Doodle.back()">← ' + escDoodle(this.scope.backLabel) + '</button>' +
        '</div>';

      mount.innerHTML =
        '<div class="do-card">' +
          '<div class="do-caption">写出这个单词<span class="do-prog">' + (this.idx + 1) + '/' + total + '</span></div>' +
          '<div class="do-meaning">' +
            '<div class="do-cn">' + escDoodle(w.chinese) + '</div>' +
            '<button class="do-speak" type="button" aria-label="听发音" onclick="Doodle.speak()">🔊</button>' +
          '</div>' +
          bodyHtml +
          fbHtml +
          footHtml +
        '</div>';

      if (!solved && !this._advPending) {
        const inp = document.getElementById('do-input');
        if (inp) { try { inp.focus(); const n = inp.value.length; inp.setSelectionRange(n, n); } catch (e) {} }
      }
    },

    speak() {
      const w = this.current();
      if (w) { try { speakWord(w.word); } catch (e) {} }
    }
  };

  function escDoodle(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // 40天计划顶部返回按钮文案：游戏进行中先退回本天，否则回分类列表
  function syncToeflPlanBackLabel() {
    var btn = document.querySelector('#toefl-plan-area .nav-back-btn');
    if (!btn) return;
    var inGame = (typeof Match !== 'undefined' && Match.scope && Match.scope.type === 'toefl-plan') ||
                 (typeof Doodle !== 'undefined' && Doodle.scope && Doodle.scope.type === 'toefl-plan') ||
                 (typeof Spell !== 'undefined' && Spell.scope && Spell.scope.type === 'toefl-plan');
    var label = inGame ? '返回本天' : '返回分类';
    btn.innerHTML = '<span class="nav-back-ico" aria-hidden="true">←</span> ' + label;
    btn.setAttribute('aria-label', label);
  }

  // 分类/分组节点页顶部的「返回」：若当前正打开该节点下的消消乐/随手拼，
  // 则先退出游戏回到本节点页（而非直接跳到分类列表）——与单词学习/测验的上一级语义一致。
  function exitActiveGame(scopeType) {
    if (typeof Match !== 'undefined' && Match.scope && Match.scope.type === scopeType) { Match.backOut(); return true; }
    if (typeof Doodle !== 'undefined' && Doodle.scope && Doodle.scope.type === scopeType) { Doodle.back(); return true; }
    if (typeof Spell !== 'undefined' && Spell.scope && Spell.scope.type === scopeType) { Spell.back(); return true; }
    return false;
  }
  // 各模块节点页顶部返回：游戏进行中先退回本节点页，否则执行原有的返回列表逻辑
  function ketNodeBack() { if (exitActiveGame('ket')) return; backToKetCategories(); }
  function toeflNodeBack() { if (exitActiveGame('toefl')) return; backToToeflCategories(); }
  function toeflPlanNodeBack() {
    if (exitActiveGame('toefl-plan')) { syncToeflPlanBackLabel(); return; }
    exitToeflPlan();
  }
  function phonicsNodeBack() { if (exitActiveGame('phonics')) return; backToPhonicsGroups(); }

  // ---- 单元：随手拼 ----
  function startDoodle() {
    if (!currentModule || !currentWords.length) {
      toast('请先选择一个模块');
      switchView('home');
      return;
    }
    learnMode = 'doodle';
    learnRestoreFn = restoreDoodleView;
    setActiveTab('doodle');
    document.getElementById('topbar-title').textContent = '✍️ 单词随手拼';
    document.getElementById('learn-module-title').style.display = 'block';
    document.getElementById('word-list').style.display = 'none';
    document.getElementById('word-detail-area').style.display = 'none';
    document.getElementById('choice-learn-area').style.display = 'none';
    document.getElementById('match-game-area').style.display = 'none';
    document.getElementById('spell-game-area').style.display = 'none';
    document.getElementById('quiz-toggle-bar').style.display = '';
    if (typeof Match !== 'undefined' && Match.stop) Match.stop();
    switchView('learn');
    Doodle.start({
      type: 'unit',
      label: '本单元',
      key: 'unit_' + currentModule,
      mountId: 'doodle-game-area',
      backLabel: '返回单词表',
      words: currentWords.map(function (w) { return { word: w.word, chinese: w.chinese, phonetic: w.phonetic }; })
    });
    if (window.scrollTo) window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function restoreDoodleView() {
    learnMode = 'doodle';
    learnRestoreFn = restoreDoodleView;
    const el = function (id, v) { const e = document.getElementById(id); if (e) e.style.display = v; };
    el('word-list', 'none');
    el('word-detail-area', 'none');
    el('choice-learn-area', 'none');
    el('match-game-area', 'none');
    el('spell-game-area', 'none');
    el('doodle-game-area', 'block');
    el('learn-module-title', 'block');
    el('quiz-toggle-bar', '');
    document.getElementById('topbar-title').textContent = '✍️ 单词随手拼';
  }

  // ---- KET：随手拼（本类词汇） ----
  function startKetDoodle() {
    const words = toMatchWords(ketCurrentItems);
    if (!words.length) { toast('本类还没有可练的单词'); try { extFeatureRestore(); } catch (e) {} return; }
    Doodle.exit();
    if (typeof Match !== 'undefined' && Match.exit) Match.exit();
    if (typeof closeKetReading === 'function') closeKetReading();
    Doodle.start({
      type: 'ket',
      label: '本类',
      key: 'ket_' + (ketCurrentCategory || ''),
      mountId: 'ket-doodle-area',
      backLabel: ketCategoryBackLabel(),
      words: words,
      hide: ['ket-content-list', 'ket-quiz-entry', 'ket-pagination']
    });
    if (window.scrollTo) window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // ---- 自然拼读：随手拼（本组代表词） ----
  function startPhonicsDoodle() {
    const words = phonicsGroupWords(phonicsCurrentGroup);
    if (!words.length) { toast('本组还没有可练的单词'); try { extFeatureRestore(); } catch (e) {} return; }
    Doodle.exit();
    if (typeof Match !== 'undefined' && Match.exit) Match.exit();
    Doodle.start({
      type: 'phonics',
      label: '本组',
      key: 'phonics_' + (phonicsCurrentGroup && phonicsCurrentGroup.id || ''),
      mountId: 'phonics-doodle-area',
      backLabel: '返回课时列表',
      words: words,
      hide: ['phonics-lesson-list', 'phonics-match-entry']
    });
    if (window.scrollTo) window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // ---- KET：单词拼写（本类词汇，复用字母块 Spell 组件） ----
  function startKetSpell() {
    const words = toMatchWords(ketCurrentItems);
    if (!words.length) { toast('本类还没有可拼写的单词'); try { extFeatureRestore(); } catch (e) {} return; }
    if (typeof Match !== 'undefined' && Match.exit) Match.exit();
    if (typeof Doodle !== 'undefined' && Doodle.scope) Doodle.exit();
    if (typeof closeKetReading === 'function') closeKetReading();
    Spell.start({
      type: 'ket',
      label: '本类',
      key: 'ket_' + (ketCurrentCategory || ''),
      mountId: 'ket-spell-area',
      backLabel: ketCategoryBackLabel(),
      words: words,
      hide: ['ket-content-list', 'ket-quiz-entry', 'ket-pagination']
    });
    if (window.scrollTo) window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // ---- 自然拼读：单词拼写（本组代表词） ----
  function startPhonicsSpell() {
    const words = phonicsGroupWords(phonicsCurrentGroup);
    if (!words.length) { toast('本组还没有可拼写的单词'); try { extFeatureRestore(); } catch (e) {} return; }
    if (typeof Match !== 'undefined' && Match.exit) Match.exit();
    if (typeof Doodle !== 'undefined' && Doodle.scope) Doodle.exit();
    Spell.start({
      type: 'phonics',
      label: '本组',
      key: 'phonics_' + (phonicsCurrentGroup && phonicsCurrentGroup.id || ''),
      mountId: 'phonics-spell-area',
      backLabel: '返回课时列表',
      words: words,
      hide: ['phonics-lesson-list', 'phonics-match-entry']
    });
    if (window.scrollTo) window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // ========== 单词消消乐 ==========
  function backToHome() {
    switchView('home');
    loadModules();
  }


// ========== 学习报告 ==========
// ========== 学习报告 ==========
  // 报告页当前选中年级（null=全部）
  var reportSelectedGrade = null;

  // 读取外部模块（KET/小托福/拼读）单词学习进度：返回 { learned, mastered }
  // scopeKey 形如 'toefl_高频核心·校园与日常' / 'ket_个人信息' / 'phonics_letters'
  function extWordProgress(scopeKey) {
    try {
      const all = JSON.parse(localStorage.getItem('wordlearn_' + USER_ID) || '{}');
      const bucket = all[scopeKey] || {};
      let learned = 0, mastered = 0;
      Object.keys(bucket).forEach(function (wid) {
        if (bucket[wid] === 'mastered') mastered++;
        else if (bucket[wid] === 'learned') learned++;
      });
      return { learned: learned, mastered: mastered };
    } catch (e) { return { learned: 0, mastered: 0 }; }
  }

  // 汇总 40 天计划全部天的学习进度（scopeKey 形如 'toefl_40天计划 DayN xxx'），供报告展示
  function toeflPlanAggProgress() {
    var learned = 0, mastered = 0, days = 0;
    try {
      const all = JSON.parse(localStorage.getItem('wordlearn_' + USER_ID) || '{}');
      Object.keys(all).forEach(function (key) {
        if (key.indexOf('toefl_40天计划') !== 0) return;
        var bucket = all[key] || {};
        var has = false, l = 0, m = 0;
        Object.keys(bucket).forEach(function (wid) {
          has = true;
          if (bucket[wid] === 'mastered') m++;
          else if (bucket[wid] === 'learned') l++;
        });
        if (has) { days++; learned += l; mastered += m; }
      });
    } catch (e) {}
    return { learned: learned, mastered: mastered, days: days };
  }

  // 状态标签
  function statusLabel(learned, mastered, total) {
    if (mastered === total && total > 0) return '<span style="font-size:11px;padding:2px 8px;border-radius:10px;background:#d4f5d4;color:#52c41a">全部掌握 ✓</span>';
    if (learned === total && total > 0) return '<span style="font-size:11px;padding:2px 8px;border-radius:10px;background:#e6f4ff;color:#4f9fff">学习中</span>';
    if (mastered > 0) return '<span style="font-size:11px;padding:2px 8px;border-radius:10px;background:#f6ffea;color:#52c41a">已掌握</span>';
    if (learned > 0) return '<span style="font-size:11px;padding:2px 8px;border-radius:10px;background:#fff7e6;color:#fa8c16">在学</span>';
    return '<span style="font-size:11px;padding:2px 8px;border-radius:10px;background:#f5f5f5;color:#999">未开始</span>';
  }

  // 进度条颜色
  function reportBarColor(pct) {
    if (pct >= 100) return '#52c41a';
    if (pct >= 60) return '#4f9fff';
    if (pct >= 30) return '#fa8c16';
    return '#e8eeff';
  }

  // 年级标签按钮样式（未选中也做成明显的可点击胶囊按钮）
  function gradeTabCSS(g, selected) {
    if (selected) return 'padding:7px 18px;border-radius:20px;background:#6c63ff;color:white;font-weight:600;font-size:13px;cursor:pointer;border:1.5px solid #6c63ff;flex-shrink:0;box-shadow:0 2px 8px rgba(108,99,255,0.3)';
    return 'padding:7px 18px;border-radius:20px;background:#ffffff;color:#5a54e8;font-weight:600;font-size:13px;cursor:pointer;border:1.5px solid #c3cfff;flex-shrink:0;box-shadow:0 1px 4px rgba(0,0,0,0.06)';
  }

  // 选中报告年级
  function selectReportGrade(grade, byGrade) {
    reportSelectedGrade = grade;
    loadLessonReport();
  }

  // 报告模块切换（课文 / KET / 小托福 / 拼读）
  const REPORT_MODULES = [
    { id: 'lesson', icon: '📖', label: '课文' },
    { id: 'ket', icon: '🪜', label: 'KET' },
    { id: 'toefl', icon: '🎓', label: '小托福' },
    { id: 'phonics', icon: '🔤', label: '拼读' }
  ];
  // 报告页总入口：根据当前锁定模块渲染对应报告（不提供模块切换）
  function renderReport() {
    // 不渲染模块切换标签：报告页进入即锁定单一模块（由 openReport 按来源视图定位）
    const tabsEl = document.getElementById('report-module-tabs');
    if (tabsEl) tabsEl.style.display = 'none';
    // 报告页标题动态显示当前模块名
    const titleEl = document.getElementById('report-title');
    if (titleEl) {
      const cur = REPORT_MODULES.find(m => m.id === reportModule);
      titleEl.textContent = (cur ? cur.icon + ' ' : '📊 ') + (cur ? cur.label : '') + ' 学习报告';
    }
    // 课文专属元素（年级标签 / 全局总览）仅在课文报告显示
    const gradeTabsEl = document.getElementById('report-grade-tabs');
    const overviewEl = document.getElementById('report-overview');
    const isLesson = (reportModule === 'lesson');
    if (gradeTabsEl) gradeTabsEl.style.display = isLesson ? 'flex' : 'none';
    // 总览区含写死的初始统计值(0%/0/0/0)，先隐藏，数据加载完再显示，
    // 避免每次进入课文报告都先闪一下 0 再跳到真实值（与设置页版本号跳变同源）。
    if (overviewEl) overviewEl.style.display = 'none';
    // 分发到各模块报告
    if (reportModule === 'lesson') loadLessonReport();
    else if (reportModule === 'ket') loadKetReport();
    else if (reportModule === 'toefl') loadToeflReport();
    else if (reportModule === 'phonics') loadPhonicsReport();
    // PK 对战战绩（各模块独立，课文报告不显示）
    renderPkReport();
  }

  // 报告页 PK 战绩区：按当前报告模块读取 wordpk_<USER_ID> 对应分组
  function renderPkReport() {
    const area = document.getElementById('report-pk-area');
    if (!area) return;
    if (reportModule === 'lesson' || typeof PK === 'undefined') { area.innerHTML = ''; return; }
    const s = PK.statFor(reportModule);
    if (!s.games) { area.innerHTML = ''; return; }
    const winRate = s.games > 0 ? Math.round(s.wins / s.games * 100) : 0;
    const acc = s.total > 0 ? Math.round(s.correct / s.total * 100) : 0;
    area.innerHTML =
      '<div class="report-card" style="padding:16px">' +
        '<div style="font-size:15px;font-weight:700;color:#6c63ff;margin-bottom:14px">⚔️ PK 对战战绩</div>' +
        '<div style="display:flex;gap:8px;text-align:center;margin-bottom:14px">' +
          '<div style="flex:1"><div style="font-size:24px;font-weight:800;color:#52c41a">' + s.wins + '</div><div style="font-size:12px;color:#999">胜</div></div>' +
          '<div style="flex:1"><div style="font-size:24px;font-weight:800;color:#ff4d4f">' + s.losses + '</div><div style="font-size:12px;color:#999">负</div></div>' +
          '<div style="flex:1"><div style="font-size:24px;font-weight:800;color:#faad14">' + s.draws + '</div><div style="font-size:12px;color:#999">平</div></div>' +
          '<div style="flex:1"><div style="font-size:24px;font-weight:800;color:#6c63ff">' + winRate + '%</div><div style="font-size:12px;color:#999">胜率</div></div>' +
        '</div>' +
        '<div style="display:flex;gap:8px;text-align:center;padding-top:12px;border-top:1px solid #f0f0f0">' +
          '<div style="flex:1"><div style="font-size:17px;font-weight:700;color:#333">' + s.highScore + '</div><div style="font-size:12px;color:#999">最高分</div></div>' +
          '<div style="flex:1"><div style="font-size:17px;font-weight:700;color:#333">' + s.bestStreak + '</div><div style="font-size:12px;color:#999">最高连胜</div></div>' +
          '<div style="flex:1"><div style="font-size:17px;font-weight:700;color:#333">' + s.streak + '</div><div style="font-size:12px;color:#999">当前连胜</div></div>' +
          '<div style="flex:1"><div style="font-size:17px;font-weight:700;color:#333">' + acc + '%</div><div style="font-size:12px;color:#999">答题正确率</div></div>' +
        '</div>' +
      '</div>';
  }

  // 报告表格点击模块行：跳转到对应模块学习
  function openReportModule(grade, mod) {
    currentGrade = grade;
    currentModule = mod;
    openModule(mod);
  }

  async function loadLessonReport() {
    try {
      const data = await apiGET(`/api/progress/${USER_ID}`);
      const total = data._total || {};
      const pct = total.percent || 0;
      document.getElementById("total-percent").textContent = pct + "%";
      document.getElementById("total-percent").parentElement.style.setProperty("--pct", pct + "%");
      document.getElementById("stat-total").textContent = total.total || 0;
      document.getElementById("stat-learned").textContent = total.learned || 0;
      document.getElementById("stat-mastered").textContent = total.mastered || 0;
      // 统计值已填真值，此时才显示总览区，避免先闪写死的 0
      if (reportModule === 'lesson') {
        const ov = document.getElementById('report-overview');
        if (ov) ov.style.display = '';
      }

      // ========== 按年级分组 ==========
      const byGrade = {};
      const keys = Object.keys(data).filter(k => k !== "_total");
      for (const key of keys) {
        let g = null, m = key;
        if (key.includes('/')) {
          const parts = key.split('/');
          g = parts[0];
          m = parts.slice(1).join('/');
        }
        if (!g) continue;
        const p = data[key];
        if (!byGrade[g]) byGrade[g] = { tw: 0, tl: 0, tm: 0, modules: {} };
        byGrade[g].tw += p.total || 0;
        byGrade[g].tl += p.learned || 0;
        byGrade[g].tm += p.mastered || 0;
        byGrade[g].modules[m] = p;
      }
      // 按年级固定顺序排序（三→四→五→六→七→八），避免默认字符串排序导致「五年级」排在「四年级」前
      const GRADE_ORDER = ['三年级', '四年级', '五年级', '六年级', '七年级', '八年级'];
      const grades = Object.keys(byGrade).sort((a, b) => {
        const ia = GRADE_ORDER.indexOf(a), ib = GRADE_ORDER.indexOf(b);
        if (ia !== -1 && ib !== -1) return ia - ib;
        if (ia !== -1) return -1;
        if (ib !== -1) return 1;
        return a.localeCompare(b, 'zh');
      });
      const iconMap = {'三年级': '📚', '四年级': '📖', '五年级': '📕', '六年级': '🚀', '七年级': '🏅', '八年级': '🏆'};

      // ========== 年级切换标签 ==========
      const tabsEl = document.getElementById("report-grade-tabs");
      tabsEl.innerHTML = '';
      // 全部按钮
      const allBtn = document.createElement("button");
      allBtn.style.cssText = gradeTabCSS(null, reportSelectedGrade === null);
      allBtn.textContent = "🌟 全部";
      allBtn.onclick = () => selectReportGrade(null, byGrade);
      tabsEl.appendChild(allBtn);
      grades.forEach(g => {
        const gPct = byGrade[g].tw > 0 ? Math.round(byGrade[g].tl / byGrade[g].tw * 100) : 0;
        const btn = document.createElement("button");
        btn.style.cssText = gradeTabCSS(g, reportSelectedGrade === g);
        btn.textContent = (iconMap[g] || '📗') + ' ' + g + ' ' + gPct + '%';
        btn.onclick = () => selectReportGrade(g, byGrade);
        tabsEl.appendChild(btn);
      });

      // ========== 选中年级统计 + 表格 ==========
      const statsEl = document.getElementById("report-grade-stats");
      const container = document.getElementById("report-modules");
      container.innerHTML = '';

      if (reportSelectedGrade && byGrade[reportSelectedGrade]) {
        // 选中年级：顶部大数字 + 模块明细表格
        const gData = byGrade[reportSelectedGrade];
        const gPct = gData.tw > 0 ? Math.round(gData.tl / gData.tw * 100) : 0;
        statsEl.style.display = '';
        statsEl.innerHTML = '<div class="report-card" style="text-align:center;padding:16px;margin-bottom:12px">'
          + '<div style="font-size:36px;font-weight:700;color:#6c63ff">' + gPct + '%</div>'
          + '<div style="font-size:12px;color:#999;margin-bottom:12px">' + reportSelectedGrade + ' 完成进度</div>'
          + '<div style="display:flex;justify-content:center;gap:32px;font-size:13px">'
          + '<div><b style="font-size:18px;color:#333">' + gData.tl + '</b><br><span style="color:#999">已学</span></div>'
          + '<div><b style="font-size:18px;color:#52c41a">' + gData.tm + '</b><br><span style="color:#999">已掌握</span></div>'
          + '<div><b style="font-size:18px;color:#333">' + gData.tw + '</b><br><span style="color:#999">总单词</span></div>'
          + '</div></div>';

        // 模块明细表格（点击行跳转 openModule）
        const mods = Object.keys(gData.modules).sort();
        let rows = '';
        mods.forEach(mod => {
          const p = gData.modules[mod];
          const mTotal = p.total || 0, mLearned = p.learned || 0, mMastered = p.mastered || 0;
          const mPct = mTotal > 0 ? Math.round(mLearned / mTotal * 100) : 0;
          rows += '<tr onclick="openReportModule(\'' + reportSelectedGrade + '\',\'' + mod.replace(/'/g, "\\'") + '\')">'
            + '<td><div class="cell-name">' + mod + '</div></td>'
            + '<td class="num">' + mLearned + '</td>'
            + '<td class="num">' + mMastered + '</td>'
            + '<td class="num">' + mTotal + '</td>'
            + '<td class="num"><span class="cell-pct' + (mPct >= 100 ? ' done' : '') + '">' + mPct + '%</span>'
            + '<div class="bar"><div class="bar-fill" style="width:' + mPct + '%;background:' + reportBarColor(mPct) + '"></div></div></td>'
            + '</tr>';
        });
        container.innerHTML = '<div class="report-table-wrap"><table class="report-table">'
          + '<thead><tr><th>模块</th><th class="num">已学</th><th class="num">已掌握</th><th class="num">总单词</th><th class="num">进度</th></tr></thead>'
          + '<tbody>' + rows + '</tbody></table></div>';
      } else {
        // 未选或选"全部"：年级汇总表格（点击行下钻到该年级）
        statsEl.style.display = 'none';
        let rows = '';
        grades.forEach(g => {
          const gData = byGrade[g];
          const gPct = gData.tw > 0 ? Math.round(gData.tl / gData.tw * 100) : 0;
          rows += '<tr onclick="selectReportGrade(\'' + g.replace(/'/g, "\\'") + '\')">'
            + '<td><div class="cell-name">' + (iconMap[g] || '📗') + ' ' + g + '</div></td>'
            + '<td class="num">' + gData.tl + '</td>'
            + '<td class="num">' + gData.tm + '</td>'
            + '<td class="num">' + gData.tw + '</td>'
            + '<td class="num"><span class="cell-pct' + (gPct >= 100 ? ' done' : '') + '">' + gPct + '%</span>'
            + '<div class="bar"><div class="bar-fill" style="width:' + gPct + '%;background:' + reportBarColor(gPct) + '"></div></div></td>'
            + '</tr>';
        });
        container.innerHTML = '<div class="report-table-wrap"><table class="report-table">'
          + '<thead><tr><th>年级</th><th class="num">已学</th><th class="num">已掌握</th><th class="num">总单词</th><th class="num">进度</th></tr></thead>'
          + '<tbody>' + rows + '</tbody></table></div>';
        if (grades.length === 0) {
          container.innerHTML = '<div style="text-align:center;color:#999;padding:32px;font-size:14px">暂无学习数据<br>选择一个年级开始学习吧！</div>';
        }
      }

    } catch (e) {
      document.getElementById("report-modules").innerHTML = '<div style="text-align:center;color:#999;padding:32px">加载报告失败，请稍后重试</div>';
    }
  }

  // ========== KET 学习报告 ==========
  async function loadKetReport() {
    const container = document.getElementById("report-modules");
    const statsEl = document.getElementById("report-grade-stats");
    statsEl.style.display = 'none';
    container.innerHTML = '<div class="spinner"></div>';
    try {
      const data = await apiGET('/api/ket/categories');
      const cats = data.categories || [];
      if (cats.length === 0) {
        container.innerHTML = '<div style="text-align:center;color:#999;padding:32px;font-size:14px">暂无 KET 学习内容</div>';
        return;
      }
      // 按类型分组统计：词汇/句型/语法各有独立 scope，进度口径统一（来源不同，桶不混用）
      const byType = {};
      const SCOPE_PREFIX = { '词汇': 'ket_', '句型': 'ket_sent_', '语法': 'ket_gram_' };
      cats.forEach(c => {
        if (!byType[c.type]) byType[c.type] = { count: 0, items: 0, learned: 0, mastered: 0 };
        byType[c.type].count++;
        byType[c.type].items += (c.count || 0);
        const prefix = SCOPE_PREFIX[c.type];
        if (prefix) {
          const p = extWordProgress(prefix + c.category);
          byType[c.type].learned += p.learned;
          byType[c.type].mastered += p.mastered;
        }
      });
      const typeMeta = { '词汇': '📖 词汇学习', '句型': '💬 句型练习', '语法': '📝 语法知识' };
      let rows = '';
      let totalItems = 0;
      Object.keys(byType).forEach(t => {
        const v = byType[t];
        totalItems += v.items;
        const done = v.learned + v.mastered;
        const pct = (v.items > 0) ? Math.min(100, Math.round(done / v.items * 100)) : 0;
        const progressCell = '<span class="cell-pct' + (pct >= 100 ? ' done' : '') + '">' + pct + '%</span>'
          + '<div class="bar"><div class="bar-fill" style="width:' + pct + '%;background:' + reportBarColor(pct) + '"></div></div>'
          + '<div style="font-size:11px;color:#999;margin-top:4px">已学 ' + done + ' · 掌握 ' + v.mastered + '</div>';
        rows += '<tr>'
          + '<td><div class="cell-name">' + (typeMeta[t] || t) + '</div><div class="cell-sub">' + v.count + ' 个分类</div></td>'
          + '<td class="num">' + v.items + '</td>'
          + '<td class="num">' + progressCell + '</td>'
          + '</tr>';
      });
      container.innerHTML = '<div class="report-table-wrap"><table class="report-table">'
        + '<thead><tr><th>类型</th><th class="num">知识点数</th><th class="num">学习进度</th></tr></thead>'
        + '<tbody>' + rows + '</tbody></table></div>'
        + '<div style="text-align:center;color:#999;font-size:12px;margin-top:12px">共 ' + totalItems + ' 个知识点 · 进度基于单词学习、词汇/句型/语法测验记录</div>';
    } catch (e) {
      container.innerHTML = '<div style="text-align:center;color:#999;padding:32px">加载 KET 报告失败</div>';
    }
  }

  // ========== 小托福学习报告 ==========
  async function loadToeflReport() {
    const container = document.getElementById("report-modules");
    const statsEl = document.getElementById("report-grade-stats");
    statsEl.style.display = 'none';
    container.innerHTML = '<div class="spinner"></div>';
    try {
      // 分类词库与 40天计划词库并行加载：计划进度独立存于 wordlearn_，不依赖分类接口是否为空，
      // 避免分类接口异常时提前 return 把「40天计划」整行挡在渲染之外。
      const [data, planData] = await Promise.all([
        apiGET('/api/toefl/categories'),
        apiGET('/api/toefl/plan').catch(function () { return { stages: [] }; })
      ]);
      const cats = (data && data.categories) || [];
      // 40天计划总词数作为进度分母（计划不在正式分类列表中，需从计划数据单独统计）
      var planTotal = 0;
      (((planData && planData.stages) || [])).forEach(function (st) {
        (st.days || []).forEach(function (d) { planTotal += (d.words || []).length; });
      });
      let rows = '';
      let totalWords = 0;
      let totalLearned = 0, totalMastered = 0;
      cats.forEach(c => {
        totalWords += (c.count || 0);
        const p = extWordProgress('toefl_' + c.category);
        const learned = p.learned, mastered = p.mastered;
        totalLearned += learned; totalMastered += mastered;
        const done = learned + mastered;
        const pct = (c.count > 0) ? Math.min(100, Math.round(done / c.count * 100)) : 0;
        rows += '<tr>'
          + '<td><div class="cell-name">' + c.category + '</div></td>'
          + '<td class="num">' + (c.count || 0) + '</td>'
          + '<td class="num"><span class="cell-pct' + (pct >= 100 ? ' done' : '') + '">' + pct + '%</span>'
          + '<div class="bar"><div class="bar-fill" style="width:' + pct + '%;background:' + reportBarColor(pct) + '"></div></div>'
          + '<div style="font-size:11px;color:#999;margin-top:4px">已学 ' + done + ' · 掌握 ' + mastered + '</div></td>'
          + '</tr>';
      });
      // 40 天计划单独一行（进度存在 toefl_40天计划 DayN 桶中，不在正式分类列表里）
      // 与分类行同口径：词数列显示计划总词数，学习进度显示真实百分比与进度条，并计入全局汇总。
      // 这样学完 40天计划后，报告里能看到明确的百分比与已学/掌握数，不再是一个写死的「—」。
      var planAgg = toeflPlanAggProgress();
      totalWords += planTotal;
      if (planAgg.days > 0) {
        var planDone = planAgg.learned + planAgg.mastered;
        var planPct = planTotal > 0 ? Math.min(100, Math.round(planDone / planTotal * 100)) : 0;
        totalLearned += planAgg.learned; totalMastered += planAgg.mastered;
        rows += '<tr>'
          + '<td><div class="cell-name">📅 40天计划' + (planAgg.days > 1 ? '（' + planAgg.days + ' 天）' : '') + '</div></td>'
          + '<td class="num">' + planTotal + '</td>'
          + '<td class="num"><span class="cell-pct' + (planPct >= 100 ? ' done' : '') + '">' + planPct + '%</span>'
          + '<div class="bar"><div class="bar-fill" style="width:' + planPct + '%;background:' + reportBarColor(planPct) + '"></div></div>'
          + '<div style="font-size:11px;color:#999;margin-top:4px">已学 ' + planDone + ' · 掌握 ' + planAgg.mastered + ' · 共 ' + planTotal + ' 词</div></td>'
          + '</tr>';
      }
      if (!rows) {
        container.innerHTML = '<div style="text-align:center;color:#999;padding:32px;font-size:14px">暂无小托福词汇内容</div>';
        return;
      }
      container.innerHTML = '<div class="report-table-wrap"><table class="report-table">'
        + '<thead><tr><th>词汇分类</th><th class="num">词数</th><th class="num">学习进度</th></tr></thead>'
        + '<tbody>' + rows + '</tbody></table></div>'
        + '<div style="text-align:center;color:#999;font-size:12px;margin-top:12px">共 ' + totalWords + ' 词 · 已学 ' + (totalLearned + totalMastered) + ' 词 · 掌握 ' + totalMastered + ' 词</div>'
        + '<div style="text-align:center;color:#999;font-size:12px;margin-top:6px">词汇学习进度基于单词学习、词汇测验与 40天计划记录</div>';
    } catch (e) {
      container.innerHTML = '<div style="text-align:center;color:#999;padding:32px">加载小托福报告失败</div>';
    }
  }

  // ========== 拼读学习报告 ==========
  async function loadPhonicsReport() {
    const container = document.getElementById("report-modules");
    const statsEl = document.getElementById("report-grade-stats");
    statsEl.style.display = 'none';
    container.innerHTML = '<div class="spinner"></div>';
    try {
      const data = await apiGET('/api/phonics');
      const groups = data.groups || [];
      if (groups.length === 0) {
        container.innerHTML = '<div style="text-align:center;color:#999;padding:32px;font-size:14px">暂无自然拼读内容</div>';
        return;
      }
      const icons = { letters: '🔤', short_vowels: '🐱', long_vowels: '🐝', consonant_blends: '🔠', vowel_teams: '🎶' };
      let rows = '';
      let totalLessons = 0;
      let totalWords = 0, totalLearned = 0, totalMastered = 0;
      groups.forEach(g => {
        totalLessons += (g.lesson_count || 0);
        const wordTotal = (g.word_count || 0);
        totalWords += wordTotal;
        const p = extWordProgress('phonics_' + g.id);
        const learned = p.learned, mastered = p.mastered;
        totalLearned += learned; totalMastered += mastered;
        const done = learned + mastered;
        const pct = (wordTotal > 0) ? Math.min(100, Math.round(done / wordTotal * 100)) : 0;
        rows += '<tr>'
          + '<td><div class="cell-name">' + (icons[g.id] || '🔤') + ' ' + g.title + '</div><div class="cell-sub">' + (g.desc || '') + '</div></td>'
          + '<td class="num">' + (g.lesson_count || 0) + '</td>'
          + '<td class="num"><span class="cell-pct' + (pct >= 100 ? ' done' : '') + '">' + pct + '%</span>'
          + '<div class="bar"><div class="bar-fill" style="width:' + pct + '%;background:' + reportBarColor(pct) + '"></div></div>'
          + '<div style="font-size:11px;color:#999;margin-top:4px">已学 ' + done + ' · 掌握 ' + mastered + ' / ' + wordTotal + ' 词</div></td>'
          + '</tr>';
      });
      container.innerHTML = '<div class="report-table-wrap"><table class="report-table">'
        + '<thead><tr><th>拼读分组</th><th class="num">课时</th><th class="num">学习进度</th></tr></thead>'
        + '<tbody>' + rows + '</tbody></table></div>'
        + '<div style="text-align:center;color:#999;font-size:12px;margin-top:12px">共 ' + totalLessons + ' 课时 · ' + totalWords + ' 词 · 已学 ' + (totalLearned + totalMastered) + ' 词 · 掌握 ' + totalMastered + ' 词</div>';
    } catch (e) {
      container.innerHTML = '<div style="text-align:center;color:#999;padding:32px">加载拼读报告失败</div>';
    }
  }


  // ========== 底部导航 ==========
  // v362 修复：主脚本改为 defer 后 document.write 在文档解析完成时被浏览器忽略，
  // 底部导航 DOM 不再生成。改用 insertAdjacentHTML 在解析完成后追加，位置与原先一致。
  document.body.insertAdjacentHTML('beforeend', `
  <div class="bottom-nav">
    <div id="nav-home" class="nav-item active" onclick="backToGrade()">
      <span class="nav-item-icon">🏠</span>年级
    </div>
    <div id="nav-ket" class="nav-item" onclick="switchView('ket')">
      <span class="nav-item-icon">🪜</span>KET
    </div>
    <div id="nav-toefl" class="nav-item" onclick="switchView('toefl')">
      <span class="nav-item-icon">🎓</span>小托福
    </div>
    <div id="nav-phonics" class="nav-item" onclick="switchView('phonics')">
      <span class="nav-item-icon">🔤</span>拼读
    </div>
  </div>
  `);

  
  // ========== 自然拼读功能 ==========
  let phonicsGroups = [];
  let phonicsCurrentGroup = null;
  let phonicsOpenLesson = null;   // 一课一主线：当前展开的 lesson.id，null = 全部收起
  let phonicsWordStep = {};       // 例词分批：{ lessonId: 已显示数 }，默认 2

  // 音素音频文件名规则：把 IPA 字符按 UTF-8 逐字节转十六进制，ASCII 字符保留原样
  // 例：/æ/ → c3a6.wav，/æt/ → c3a6t.wav，/iː/ → icb90.wav
  // 音频版本号：换音频时改这个值，URL 变了浏览器才会重新下载（否则可能播本地缓存里的旧 wav）
  const PHONICS_AUDIO_VER = '91';
  function phonicsWavUrl(core) {
    return AUDIO_ORIGIN + 'phonics/' + encodeURIComponent(core).replace(/%/g, '').toLowerCase() + '.wav?v=' + PHONICS_AUDIO_VER;
  }

  // 播放本地音素音频；文件缺失时兜底走网络音素合成，最后才读代表词
  function playPhonicsWav(core, fallbackWord, onFail) {
    const url = phonicsWavUrl(core);
    stopAllAudio();
    const token = window._audioToken;
    const audio = new Audio();
    window._activeAudio = audio;
    audio.preload = 'auto';
    audio.src = url;
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      if (token !== window._audioToken) return;
      if (window._activeAudio === audio) window._activeAudio = null;
      if (!ok) {
        if (onFail) { onFail(); return; }
        TTS.speakPhoneme(core, fallbackWord || '', 'en-US', function () {});
      }
    };
    audio.onended = () => finish(true);
    audio.onerror = () => finish(false);
    const p = audio.play();
    // play() 被下一次点击打断时也会 reject，这种情况不算失败，别误降级成读代表词
    if (p && p.catch) p.catch(() => { if (audio.error) finish(false); });
  }

  // 连缀类组合没有单段录音：按「先分音、再合音」的顺序依次播放
  const PHONEME_SEQ = {
    '/bl/': ['b', 'l'],
    '/kl/': ['k', 'l'],
    '/fl/': ['f', 'l'],
    '/gl/': ['g', 'l'],
    '/pl/': ['p', 'l'],
    '/sl/': ['s', 'l'],
    '/br/': ['b', 'r'],
    '/kr/': ['k', 'r'],
    '/dr/': ['d', 'r'],
    '/fr/': ['f', 'r'],
    '/ɡr/': ['g', 'r'],
    '/pr/': ['p', 'r'],
    '/tr/': ['t', 'r'],
    '/sm/': ['s', 'm'],
    '/sn/': ['s', 'n'],
    '/sp/': ['s', 'p'],
    '/st/': ['s', 't'],
    '/sw/': ['s', 'w'],
    '/ŋk/': ['ŋ', 'k'],
  };
  // 目前还没有录音的音素：只能读代表词，按钮文案也要标清楚
  // 所有音素现在都有真人录音，不再需要「读代表词」白名单
  const PHONEME_NO_AUDIO = {};

  // 依次播放多个音素，间隔 130ms，听感上连成一串
  function playPhonemeSeq(list, fallbackWord) {
    stopAllAudio();
    const token = window._audioToken;
    let i = 0;
    const step = () => {
      if (token !== window._audioToken) return;   // 已经点了别的，停止
      if (i >= list.length) return;
      const audio = new Audio();
      window._activeAudio = audio;
      audio.preload = 'auto';
      audio.src = phonicsWavUrl(list[i++]);
      let moved = false;
      const goNext = () => {
        if (moved) return;
        moved = true;
        if (window._activeAudio === audio) window._activeAudio = null;
        setTimeout(step, 130);
      };
      audio.onended = goNext;
      audio.onerror = () => {
        if (token !== window._audioToken) return;
        if (fallbackWord) speakWord(fallbackWord);   // 缺文件就退回读代表词
      };
      const p = audio.play();
      // 被下一次点击打断不算失败
      if (p && p.catch) p.catch(() => { if (audio.error) audio.onerror(); });
    };
    step();
  }

  // 拼读音素「字母名 + 例词」真人朗读文本：与 pregenerate_audio.py 的 phonics_letter_text() 逐字一致。
  // 纯音素 Edge 读不出来（会读成字母名），故用字母名+例词让孩子从例词里听到目标音。
  function phonicsLetterText(title, word) {
    title = String(title || '').trim();
    word = String(word || '').trim();
    const wordCap = word ? (word.charAt(0).toUpperCase() + word.slice(1)) : '';
    // 取第一个变体并去掉括号注释：'er / ir / ur'→'er'，'oo (短)'→'oo'
    let head = title.split(/[\/／]/)[0].trim();
    head = head.replace(/[（(][^)）]*[)）]/g, '').trim();
    let spelled;
    if (/^[A-Z][a-z]$/.test(title)) spelled = title.charAt(0).toUpperCase();           // Aa/Bb：单个字母名
    else if (/\s/.test(head)) spelled = head.replace(/\b\w/g, c => c.toUpperCase());  // soft c/g：词组
    else spelled = head.replace(/[^A-Za-z]/g, '').toUpperCase().split('').join(' '); // bl→B L，-ad→A D
    if (spelled && wordCap) return spelled + '. ' + wordCap + '.';
    return wordCap ? wordCap + '.' : '';
  }

  // 自然拼读发音：优先播本地真人音素录音（A 发 /æ/ 这样的实际发音，即字母在单词里的音），
  // 这是拼读要学的目标音。音素音频缺失才退回真人「字母名+例词」音，让孩子仍能从例词听到目标音。
  function speakPhonicsSound(ipa, word, audioKey, letterTitle) {
    const ph = String(ipa || '').trim();
    // 合法 IPA 音素 → 直接走本地真人音素录音（/æ/→c3a6.wav 等录音棚真人切分音）
    if (ph.indexOf('/') === 0 && ph.lastIndexOf('/') === ph.length - 1 && ph.length > 2 && !/[\u4e00-\u9fa5]/.test(ph)) {
      playPhonicsFallback(ipa, word, audioKey);
      return;
    }
    // 无音素信息（如描述性标题）→ 真人「字母名+例词」音兜底
    const humanText = phonicsLetterText(letterTitle || '', word);
    if (humanText) {
      const url = preAudioUrl(humanText, 'en-US', null, true);
      if (url) {
        const done = playPreAudio(url, function () {}, function () { speakWord(word || ''); });
        if (done) return;
      }
    }
    speakWord(word || '');
  }

  // 回退：本地音素录音 + espeak 组合音 + 分音合成（真人音不可用时才走）
  function playPhonicsFallback(ipa, word, audioKey) {
    let ph = (ipa || '').trim();
    const isIpa = ph.indexOf('/') === 0 && ph.lastIndexOf('/') === ph.length - 1 && !/[\u4e00-\u9fa5]/.test(ph);
    if (!isIpa) { speakWord(word || ''); return; }
    if (PHONEME_NO_AUDIO[ph]) { speakWord(word || ''); return; }
    // 课时自带整段录音（cb_bl 这类：从真人单词里切出的辅音簇），优先播它
    if (audioKey) {
      playPhonicsWav(audioKey, word || '', function () {
        const _s = PHONEME_SEQ[ph];
        if (_s) playPhonemeSeq(_s, word || ''); else speakWord(word || '');
      });
      return;
    }
    const seq = PHONEME_SEQ[ph];
    if (seq) {
      // 连缀优先播「连读」录音（bl.wav 这类），文件缺失才退回先分音再合音的旧方式
      playPhonicsWav(ph.slice(1, -1), word || '', function () { playPhonemeSeq(seq, word || ''); });
      return;
    }
    playPhonicsWav(ph.slice(1, -1), word || '');
  }

  async function openPhonics() {
    switchView('phonics');
    loadPhonics();
  }

  // 重新加载拼读列表后，按当前所处层级恢复可见区域：
  // 停在某个分组的课时列表里时，从设置/积分返回后仍应看到该分组（原来会把两侧都隐藏，导致空白页）
  function restorePhonicsView() {
    const groupList = document.getElementById('phonics-group-list');
    const lessonArea = document.getElementById('phonics-lesson-area');
    if (phonicsCurrentGroup && lessonArea) {
      if (groupList) groupList.style.display = 'none';
      lessonArea.style.display = 'block';
    } else {
      if (lessonArea) lessonArea.style.display = 'none';
      if (groupList) groupList.style.display = '';
    }
  }

  async function loadPhonics() {
    try {
      const data = await apiGET('/api/phonics');
      phonicsGroups = data.groups || [];
      const container = document.getElementById('phonics-group-list');
      if (!container) return;
      container.innerHTML = '';
      if (phonicsGroups.length === 0) {
        container.innerHTML = '<div style="text-align:center;color:#999;padding:32px">暂无自然拼读内容</div>';
        return;
      }
      const icons = { letters: '🔤', short_vowels: '🐱', long_vowels: '🐝', consonant_blends: '🔠', vowel_teams: '🎶' };
      phonicsGroups.forEach(g => {
        const card = document.createElement('div');
        card.style = 'display:flex;align-items:center;justify-content:space-between;background:#fff;border:1.5px solid #e0e6ff;border-radius:14px;padding:16px;margin-bottom:12px;cursor:pointer';
        card.innerHTML = '<div style="display:flex;align-items:center;gap:12px">'
          + '<span style="font-size:28px">' + (icons[g.id] || '🔤') + '</span>'
          + '<div><div style="font-size:15px;font-weight:700;color:#333">' + g.title + '</div>'
          + '<div style="font-size:12px;color:#999;margin-top:2px">' + g.desc + '</div></div></div>'
          + '<div style="text-align:right"><div style="font-size:12px;color:#6c63ff;font-weight:600">' + g.lesson_count + ' 课时</div>'
          + '<span style="font-size:18px;color:#6c63ff">→</span></div>';
        card.onclick = function() { openPhonicsGroup(g.id); };
        container.appendChild(card);
      });
      restorePhonicsView();
    } catch (e) {
      document.getElementById('phonics-group-list').innerHTML = '<div style="text-align:center;color:#999;padding:32px">加载失败，请稍后重试</div>';
      restorePhonicsView();
    }
  }

  // 更多练习：折叠/展开 5 个低频入口（单词学习/短文阅读常驻）
  function togglePhonicsMore() {
    const box = document.getElementById('phonics-more-features');
    const btn = document.getElementById('phonics-more-btn');
    if (!box) return;
    const show = box.style.display === 'none';
    box.style.display = show ? 'block' : 'none';
    if (btn) btn.textContent = show ? '⚙️ 收起更多练习 ⌃' : '⚙️ 更多练习 ⌄';
  }

  // 一课一主线：点击展开/收起某课（同时只亮一课）
  function phonicsToggleLesson(id) {
    phonicsOpenLesson = (phonicsOpenLesson === id) ? null : id;
    if (phonicsCurrentGroup) renderPhonicsLessons(phonicsCurrentGroup);
  }
  // 例词分批：显示更多（每次 +3），重渲染当前组
  function phonicsMoreWords(id) {
    phonicsWordStep[id] = (phonicsWordStep[id] || 2) + 3;
    if (phonicsCurrentGroup) renderPhonicsLessons(phonicsCurrentGroup);
  }

  // 渲染某分组的课时卡片（手风琴 + 例词分批 + 错词回流）
  function renderPhonicsLessons(group) {
    const groupId = group.id;
    const list = document.getElementById('phonics-lesson-list');
    if (!list) return;
    list.innerHTML = '';
    group.lessons.forEach((lesson, li) => {
      const isOpen = (phonicsOpenLesson === lesson.id);
      const step = phonicsWordStep[lesson.id] || 2;
      // 音标课时播本地音素音频；组合音课时没有单一音素，按钮注明读的是代表词
      const _sound = String(lesson.sound || '').trim();
      const _soundIsIpa = _sound.charAt(0) === '/' && _sound.charAt(_sound.length - 1) === '/' && !/[\u4e00-\u9fa5]/.test(_sound);
      const _soundBtnText = '🔊 读发音';
      const card = document.createElement('div');
      card.className = 'word-detail-card';
      card.style = 'background:#fff;border:1.5px solid ' + (isOpen ? '#6c63ff' : '#e0e6ff') + ';border-radius:14px;padding:16px;margin-bottom:14px';
      let html = '<div style="display:flex;align-items:center;flex-wrap:wrap;gap:10px">'
        + '<button onclick="phonicsToggleLesson(\'' + esc(lesson.id) + '\')" style="flex:1;display:flex;align-items:center;gap:10px;background:none;border:none;text-align:left;cursor:pointer;padding:0;font-family:inherit">'
        + '<span style="background:#eef2ff;color:#6c63ff;padding:2px 8px;border-radius:10px;font-size:12px">' + (li + 1) + '</span>'
        + '<span style="font-size:22px;font-weight:800;color:#6c63ff">' + lesson.title + '</span>'
        + '<span style="font-size:16px;color:#f5a623;font-weight:700">' + lesson.sound + '</span>'
        + '<span style="margin-left:auto;font-size:13px;color:#999">' + (isOpen ? '▼ 收起' : '▶ 展开练习') + '</span>'
        + '</button>'
        + '<button class="btn btn-sm" style="padding:4px 12px" onclick="speakPhonicsSound(\'' + esc(lesson.sound) + '\', \'' + esc(lesson.sound_word || '') + '\', \'' + esc(lesson.audio || '') + '\', \'' + esc(lesson.title) + '\')">' + _soundBtnText + '</button>'
        + '</div>';
      if (isOpen) {
        html += '<div style="font-size:12px;color:#888;margin:10px 0">💡 ' + lesson.tip + '</div>';
        html += '<div style="margin-bottom:10px;display:flex;align-items:center;flex-wrap:wrap;gap:6px"><span style="font-size:13px;color:#666">代表词：</span>'
          + '<span style="font-size:16px;font-weight:600;color:#333">' + lesson.sound_word + '</span>'
          + ' <button class="btn btn-sm" style="padding:4px 10px" onclick="speakWord(\'' + esc(lesson.sound_word) + '\')">🔊 读单词</button>'
          + ' <button class="btn btn-sm ra-btn" data-scope="phonics_' + groupId + '" data-key="' + esc(lesson.sound_word) + '" style="padding:4px 10px" onclick="raToggleKet(this, \'' + esc(lesson.sound_word) + '\')">🎤 跟读</button>'
          + '</div>';
        // 错词回流：读跟读记录，分数 <70 或有未读对词的词置顶并加 🔁 角标
        const _rec = raGetRecords('phonics_' + groupId);
        const _isWeak = w => { const r = _rec[w.w]; return !!(r && (r.s < 70 || (r.w && r.w.length))); };
        const _sortedWords = lesson.words.slice().sort((a, b) => Number(_isWeak(b)) - Number(_isWeak(a)));
        const _shown = _sortedWords.slice(0, step);
        html += '<div style="display:flex;flex-wrap:wrap;gap:8px">';
        _shown.forEach(w => {
          const _weak = _isWeak(w);
          html += '<div style="flex:0 1 150px;max-width:200px;background:' + (_weak ? '#fff7e6' : '#f7f9ff') + ';border:1px solid ' + (_weak ? '#ffd591' : '#e6ecff') + ';border-radius:10px;padding:8px 10px">'
            + '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px">'
            + '<span style="font-size:15px;font-weight:600;color:#333">' + (_weak ? '🔁 ' : '') + esc(w.w) + '</span>'
            + '<span style="font-size:11px;color:#999">' + esc(w.c) + '</span>'
            + '</div>'
            + '<div style="display:flex;gap:6px;margin-top:6px">'
            + '<button class="btn btn-sm" style="flex:1;padding:3px 6px;font-size:12px" onclick="speakWord(\'' + esc(w.w) + '\')">🔊</button>'
            + '<button class="btn btn-sm ra-btn" data-scope="phonics_' + groupId + '" data-key="' + esc(w.w) + '" style="flex:1;padding:3px 6px;font-size:12px" onclick="raToggleKet(this, \'' + esc(w.w) + '\')">🎤</button>'
            + '</div></div>';
        });
        html += '</div>';
        if (_sortedWords.length > step) {
          html += '<button onclick="phonicsMoreWords(\'' + esc(lesson.id) + '\')" style="width:100%;margin-top:10px;padding:8px;font-size:12px;color:#6c63ff;background:#f6f8ff;border:1px dashed #c7c9f5;border-radius:8px;cursor:pointer">显示更多例词（' + _shown.length + '/' + _sortedWords.length + '）⌄</button>';
        } else if (_sortedWords.length > 2) {
          html += '<div style="margin-top:10px;font-size:12px;color:#bbb;text-align:center">已显示全部 ' + _sortedWords.length + ' 个例词</div>';
        }
      }
      card.innerHTML = html;
      list.appendChild(card);
    });
  }

  async function openPhonicsGroup(groupId) {
    try {
      const data = await apiGET('/api/phonics/' + groupId);
      const group = data.group;
      if (!group) { toast('未找到该拼读分组'); return; }
      phonicsCurrentGroup = group;
      phonicsOpenLesson = null;   // 换组重置：全部收起
      phonicsWordStep = {};       // 换组重置：例词回到默认 2 个
      document.getElementById('phonics-group-list').style.display = 'none';
      const area = document.getElementById('phonics-lesson-area');
      area.style.display = 'block';
      document.getElementById('phonics-lesson-title').textContent = group.title;
      // 本组单词消消乐入口（有词才显示）
      const pme = document.getElementById('phonics-match-entry');
      if (pme) {
        const words = phonicsGroupWords(group);
        if (words.length >= 2) {
          pme.style.display = 'block';
          pme.innerHTML =
          // 主行动常驻：单词学习 + 短文阅读（一次只亮一条主线）
          '<div style="display:grid;grid-template-columns:repeat(2,1fr);gap:8px">' +
            '<button class="btn btn-primary ext-feature-btn" data-extkey="choice" style="padding:12px 3px;font-size:14px;font-weight:700;border-radius:10px;line-height:1.2;background:linear-gradient(135deg,#4f9fff,#6c63ff)" onclick="extFeatureGo(\'phonics\',\'choice\')">🎯 单词学习</button>' +
            '<button class="btn btn-primary ext-feature-btn" data-extkey="reading" id="phonics-reading-btn" style="padding:12px 3px;font-size:14px;font-weight:700;border-radius:10px;line-height:1.2;background:linear-gradient(135deg,#ffd666,#ffa940);color:#7a5c00" onclick="extFeatureGo(\'phonics\',\'reading\')">📖 短文阅读</button>' +
          '</div>' +
          '<button id="phonics-more-btn" onclick="togglePhonicsMore()" style="width:100%;margin-top:8px;padding:8px;font-size:12px;color:#6c63ff;background:#f6f8ff;border:1px dashed #c7c9f5;border-radius:8px;cursor:pointer">⚙️ 更多练习 ⌄</button>' +
          // 低频入口折叠：PK / 消消乐 / 同步挑战 / 随手拼 / 单词拼写
          '<div id="phonics-more-features" style="display:none;margin-top:8px">' +
            '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">' +
              '<button class="btn btn-primary ext-feature-btn" data-extkey="pk" style="padding:10px 3px;font-size:13px;border-radius:10px;line-height:1.2;background:linear-gradient(135deg,#a55eea,#8854d0)" onclick="extFeatureGo(\'phonics\',\'pk\')">⚔️ 单词PK</button>' +
              '<button class="btn btn-primary ext-feature-btn" data-extkey="match" style="padding:10px 3px;font-size:13px;border-radius:10px;line-height:1.2;background:linear-gradient(135deg,#ff9f43,#ff6b9d)" onclick="extFeatureGo(\'phonics\',\'match\')">🎴 消消乐</button>' +
              '<button class="btn btn-primary ext-feature-btn" data-extkey="challenge" style="padding:8px 2px;border:none;border-radius:10px;background:linear-gradient(100deg,#3b9dff 0%,#5b7fff 42%,#a55eea 58%,#8b46d4 100%);color:#fff;font-size:12px;font-weight:800;font-family:inherit;cursor:pointer;box-shadow:0 4px 12px rgba(120,90,220,.3)" onclick="extFeatureGo(\'phonics\',\'challenge\')"><span style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px"><span style="display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:50%;background:#fff;color:#7a4bd0;font-size:11px;font-weight:900;font-style:italic">VS</span><span>同步挑战</span></span></button>' +
              '<button class="btn btn-primary ext-feature-btn" data-extkey="doodle" style="padding:10px 3px;font-size:13px;border-radius:10px;line-height:1.2;background:linear-gradient(135deg,#ffb347,#ff8a3d)" onclick="extFeatureGo(\'phonics\',\'doodle\')">✍️ 随手拼</button>' +
              '<button class="btn btn-primary ext-feature-btn" data-extkey="spell" style="padding:10px 3px;font-size:13px;border-radius:10px;line-height:1.2;background:linear-gradient(135deg,#26de81,#20bf6b)" onclick="extFeatureGo(\'phonics\',\'spell\')">🔤 单词拼写</button>' +
            '</div>' +
          '</div>';
        } else {
          pme.style.display = 'none';
          pme.innerHTML = '';
        }
      }
      Match.exit();   // 切换分组时收起上一局的消消乐面板
      if (typeof Doodle !== 'undefined' && Doodle.scope) Doodle.exit();   // 顺手拼面板也一起收起
      if (typeof Spell !== 'undefined' && Spell.scope) Spell.exit();      // 单词拼写面板也一起收起
      renderPhonicsLessons(group);   // 手风琴 + 例词分批 + 错词回流
    } catch (e) {
      toast('加载失败，请稍后重试');
    }
  }

  function backToPhonicsGroups() {
    try { extFeatureRestore(); } catch (e) {}
    phonicsCurrentGroup = null;
    Match.exit();                 // 返回分组时收起消消乐面板
    document.getElementById('phonics-group-list').style.display = '';
    document.getElementById('phonics-lesson-area').style.display = 'none';
  }

  // ========== KET 学习功能 ==========
  let ketCategories = [];

  async function loadKetCategories() {
    try {
      const data = await apiGET('/api/ket/categories');
      ketCategories = data.categories || [];

      const container = document.getElementById('ket-category-list');
      container.innerHTML = '';

      // 按类型分组
      const grouped = {};
      ketCategories.forEach(cat => {
        if (!grouped[cat.type]) grouped[cat.type] = [];
        grouped[cat.type].push(cat);
      });

      // 渲染分类卡片
      for (const [type, cats] of Object.entries(grouped)) {
        const typeDiv = document.createElement('div');
        typeDiv.style.gridColumn = '1 / -1';
        typeDiv.style.marginTop = '12px';
        typeDiv.style.marginBottom = '8px';
        typeDiv.style.fontSize = '16px';
        typeDiv.style.fontWeight = '600';
        typeDiv.style.color = '#333';
        typeDiv.textContent = type === '词汇' ? '📖 词汇学习' : type === '句型' ? '💬 句型练习' : '📝 语法知识';
        container.appendChild(typeDiv);

        cats.forEach(cat => {
          const card = document.createElement('div');
          card.className = 'module-card';
          card.innerHTML = `
            <div class="module-name">${cat.category}</div>
            <div class="module-count">${cat.count} 项</div>
          `;
          card.onclick = () => openKetCategory(cat.type, cat.category);
          container.appendChild(card);
        });
      }

      // 按当前所处层级恢复显示（从设置/积分返回时保持原层级，不再被踢回分类首页）
      restoreKetView();

    } catch (e) {
      console.error('加载 KET 分类失败:', e);
      toast('加载失败，请检查后端服务');
    }
  }

  

  
  // ========== 短文阅读（逐句朗读/跟读）==========
  let readingContent = null; // 当前短文的 sentences 数组

  function speakReadingLine(text) {
    if (!text) return;
    TTS.speak(text, 'en-US');
  }

  // ========== KET 短文阅读（独立入口，点「📖 短文阅读」才展示） ==========
  let ketReadingOpen = false;

  async function renderKetReading(category) {
    try {
      const data = await apiGET('/api/ket/reading?category=' + encodeURIComponent(category));
      const reading = data.reading;
      const area = document.getElementById('ket-reading-area');
      if (!area) return false;
      if (!reading || !reading.sentences || reading.sentences.length === 0) return false;

      readingContent = reading.sentences;
      // 本章节词汇来自当前 KET 分类词表（短文入口只在词汇分类页出现）
      var ketStems = buildCategoryStems(ketCurrentItems || []);

      let linesHtml = reading.sentences.map((line, idx) => `
        <div class="lr-line" data-idx="${idx}" style="padding:10px 12px;border-bottom:1px dashed #ffe7ba;display:flex;flex-direction:column;gap:6px;border-radius:10px">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <span style="background:#ffe7ba;color:#d48806;padding:2px 8px;border-radius:10px;font-size:12px;flex-shrink:0">${idx + 1}</span>
            <span class="lr-text" onclick="LessonReader.jump(${idx})" title="点击从这一句开始朗读" style="font-size:16px;color:#333;font-weight:500;flex:1;min-width:0;cursor:pointer">${lrWordsHtml(line.en, ketStems)}</span>
            <button class="speak-btn" onclick="speakReadingLine('${esc(line.en)}')" style="margin:0;padding:3px 10px;font-size:12px;flex-shrink:0">🔊 朗读</button>
            <button class="ra-btn" onclick="raToggleKet(this, '${esc(line.en)}')" style="padding:3px 10px;font-size:12px;background:#fff0f5;color:#ff6b9d;border:1px solid #ff6b9d;border-radius:6px;cursor:pointer;flex-shrink:0">🎤 跟读</button>
          </div>
          <div style="font-size:13px;color:#999;padding-left:28px">${esc(line.zh)}</div>
        </div>
      `).join('');

      area.innerHTML = `
        <div style="padding:16px;background:#fffdf5;border-radius:12px;border:2px solid #ffe7ba">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;flex-wrap:wrap;gap:8px">
            <div style="font-size:17px;font-weight:600;color:#d48806">📖 短文阅读 · ${esc(reading.title || '')}<span style="font-size:11px;font-weight:400;color:#c9a355">（高亮词为本类词汇）</span></div>
          </div>
          ${linesHtml}
          <!-- 朗读控制条：与课文一致，固定悬浮在底部导航上方 -->
          <div class="lr-dock" id="ket-reader-dock" style="display:none">
            <div class="lr-ctrl">
              <button class="lr-ctrl-btn lr-ctrl-main" id="ket-full-speak-btn" data-reading="0" type="button" aria-label="朗读全文">🔊 朗读全文</button>
              <button class="lr-ctrl-btn lr-ctrl-sub" id="ket-repeat-sentence-btn" style="display:none" type="button" aria-label="重听本句">↻ 重听本句</button>
              <button class="lr-ctrl-btn lr-ctrl-sub" id="ket-replay-btn" style="display:none" type="button" aria-label="重播">🔁 重播</button>
            </div>
            <div class="lr-bar" id="ket-read-bar" style="display:none"><i></i></div>
            <div class="lr-progress" id="ket-read-progress" style="display:none"></div>
          </div>
        </div>
      `;

      // 绑定朗读播放器（与课文完全相同的播放/暂停/继续/重播/跳句/高亮逻辑）
      const mainBtn = document.getElementById('ket-full-speak-btn');
      if (mainBtn) mainBtn.onclick = function () { LessonReader.toggle(); };
      const rpBtn = document.getElementById('ket-replay-btn');
      if (rpBtn) rpBtn.onclick = function () { LessonReader.replay(); };
      const repSentBtn = document.getElementById('ket-repeat-sentence-btn');
      if (repSentBtn) repSentBtn.onclick = function () { LessonReader.repeatCurrentSentence(); };
      LessonReader.bind(reading.sentences, {
        sentenceFocus: true,
        scope: 'ket-reading-area',
        dock: 'ket-reader-dock',
        main: 'ket-full-speak-btn',
        replay: 'ket-replay-btn',
        repeatSentence: 'ket-repeat-sentence-btn',
        progress: 'ket-read-progress',
        bar: 'ket-read-bar',
        label: '🔊 朗读全文'
      });
      return true;
    } catch (e) {
      console.error('加载短文失败:', e);
      return false;
    }
  }

  // 「📖 短文阅读」开关：打开时收起词汇列表与分页，关闭时恢复
  async function toggleKetReading() {
    const area = document.getElementById('ket-reading-area');
    const btn = document.getElementById('ket-reading-btn');
    if (!area) return;

    if (ketReadingOpen) {
      closeKetReading();
      extFeatureRestore();
      return;
    }

    ketReadingOpen = true;
    try { Match.exit(); } catch (e) {}
    const ok = await renderKetReading(ketCurrentCategory);
    if (!ok) {
      ketReadingOpen = false;
      toast('本分类暂无短文');
      try { extFeatureRestore(); } catch (e) {}  // 无数据/接口异常时回滚就地态，避免 stage 空白无返回入口
      return;
    }
    area.style.display = 'block';
    const list = document.getElementById('ket-content-list');
    const pag = document.getElementById('ket-pagination');
    if (list) list.style.display = 'none';
    if (pag) pag.style.display = 'none';
    if (btn) btn.textContent = '← ' + ketCategoryBackLabel();
  }

  function closeKetReading() {
    try { LessonReader.stop(); LessonReader.clearPaint(); } catch (e) {}
    try { if (typeof raStop === 'function') raStop(); } catch (e) {}  // 停跟读录音/回放，避免麦克风残留、下次跟读首次失效
    ketReadingOpen = false;
    const area = document.getElementById('ket-reading-area');
    if (area) { area.style.display = 'none'; area.innerHTML = ''; }
    const list = document.getElementById('ket-content-list');
    const pag = document.getElementById('ket-pagination');
    if (list) list.style.display = '';
    if (pag) pag.style.display = '';
    const btn = document.getElementById('ket-reading-btn');
    if (btn) btn.textContent = '📖 短文阅读';
  }

  // 该类有短文才显示入口按钮
  async function refreshKetReadingEntry(category) {
    const row = document.getElementById('ket-reading-entry');
    if (!row) return;
    row.style.display = 'none';
    try {
      const data = await apiGET('/api/ket/reading?category=' + encodeURIComponent(category));
      if (data && data.reading && (data.reading.sentences || []).length > 0) row.style.display = 'block';
    } catch (e) {}
  }

  // ========== 小托福分类短文阅读：根据本类词汇例句生成，本类词高亮 ==========
  let toeflReadingOpen = false;

  // 生成并渲染本类连续短文到就地 stage（内置记叙文优先，例句拼接兜底）
  async function renderToeflCategoryReading() {
    var area = document.getElementById('toefl-feature-stage');
    if (!area) { try { extFeatureRestore(); } catch (e) {} return false; }
    var items = toeflCurrentItems || [];
    if (!items.length) {
      toast('本类暂无可生成短文的单词');
      try { extFeatureRestore(); } catch (e) {}
      return false;
    }
    var category = toeflCurrentCategory || '';
    var story = null;
    try {
      var res = await apiGET('/api/toefl/reading?category=' + encodeURIComponent(category));
      if (res && res.reading && String(res.reading.en || '').trim()) story = res.reading;
    } catch (e) {}
    if (toeflCurrentCategory !== category || !document.body.contains(area)) return false;
    var stems = buildCategoryStems(items);
    var para, zhText, storyTitle = '';
    if (story) {
      // 内置记叙文：关键词自然融入情节，温暖细腻、结构完整、地道表达
      para = String(story.en).trim();
      zhText = String(story.zh || '').trim();
      storyTitle = String(story.title || '').trim();
    } else {
      var withEx = items.filter(function (w) { return w && w.example && String(w.example).trim(); });
      if (!withEx.length) {
        toast('本类暂无可生成短文的单词');
        try { extFeatureRestore(); } catch (e) {}
        return false;
      }
      // 兜底：按词表例句均匀取样，覆盖不同词，最多 12 句
      var maxSent = 12;
      var step = Math.max(1, Math.floor(withEx.length / maxSent));
      var picked = [];
      for (var i = 0; i < withEx.length && picked.length < maxSent; i += step) picked.push(withEx[i]);
      var sentences = picked.map(function (w) {
        var en = String(w.example).trim();
        if (!/[.!?]["'）〃]?$/.test(en)) en += '.';
        return { en: en };
      });
      para = sentences.map(function (s) { return s.en; }).join(' ');
      zhText = '参考译文（按短文顺序对照本类词汇）：' + picked.map(function (w) {
        return String(w.word || '') + (w.chinese ? '（' + String(w.chinese).trim() + '）' : '');
      }).join('、') + '。';
    }
    readingContent = [{ text: para }];
    area.innerHTML = '<div style="padding:16px;background:#fffdf5;border-radius:12px;border:2px solid #ffe7ba">'
      + '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;flex-wrap:wrap;gap:8px">'
        + '<div style="font-size:17px;font-weight:600;color:#d48806">📖 ' + escapeHtml(storyTitle || ('短文阅读 · ' + category)) + '<span style="font-size:11px;font-weight:400;color:#c9a355">（高亮词为本类词汇）</span></div>'
        + '<div style="flex:1;display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:180px">'
          + '<button class="btn btn-secondary" id="toefl-zh-toggle-btn" type="button" onclick="toggleToeflReadingZh()" style="padding:6px 14px;font-size:13px;border-radius:999px">🇨🇳 显示中文翻译</button>'
          + '<button class="ra-btn" id="toefl-ra-btn" type="button" style="margin-left:auto;padding:6px 14px;font-size:13px;background:#fff0f5;color:#ff6b9d;border:1px solid #ff6b9d;border-radius:8px;cursor:pointer">🎤 跟读全文</button>'
        + '</div>'
      + '</div>'
      + '<div class="lr-line" data-idx="0" style="padding:6px 2px">'
        + '<div class="lr-text" style="font-size:16px;line-height:2;color:#333;font-weight:500">' + lrWordsHtml(para, stems) + '</div>'
      + '</div>'
      + '<div id="toefl-zh-block" style="display:none;margin-top:12px;padding:12px 14px;background:#fff8e8;border-left:3px solid #ffc53d;border-radius:8px;font-size:14px;line-height:1.9;color:#7a5c00;white-space:pre-line">' + escapeHtml(zhText) + '</div>'
      + '<div class="lr-dock" id="toefl-reading-dock" style="display:none">'
        + '<div class="lr-ctrl">'
          + '<button class="lr-ctrl-btn lr-ctrl-main" id="toefl-reading-full-btn" data-reading="0" type="button" aria-label="朗读短文">🔊 朗读短文</button>'
          + '<button class="lr-ctrl-btn lr-ctrl-sub" id="toefl-reading-repeat-sentence-btn" style="display:none" type="button" aria-label="重听本句">↻ 重听本句</button>'
          + '<button class="lr-ctrl-btn lr-ctrl-sub" id="toefl-reading-replay-btn" style="display:none" type="button" aria-label="重播">🔁 重播</button>'
        + '</div>'
        + '<div class="lr-bar" id="toefl-reading-bar" style="display:none"><i></i></div>'
        + '<div class="lr-progress" id="toefl-reading-progress" style="display:none"></div>'
      + '</div>'
      + '</div>';
    var mainBtn = document.getElementById('toefl-reading-full-btn');
    if (mainBtn) mainBtn.onclick = function () { LessonReader.toggle(); };
    var rpBtn = document.getElementById('toefl-reading-replay-btn');
    if (rpBtn) rpBtn.onclick = function () { LessonReader.replay(); };
    var repSentBtn = document.getElementById('toefl-reading-repeat-sentence-btn');
    if (repSentBtn) repSentBtn.onclick = function () { LessonReader.repeatCurrentSentence(); };
    var raBtn = document.getElementById('toefl-ra-btn');
    if (raBtn) raBtn.onclick = function () { raToggleKet(this, para); };
    LessonReader.bind([{ text: para }], {
      sentenceFocus: true,
      scope: 'toefl-feature-stage',
      dock: 'toefl-reading-dock',
      main: 'toefl-reading-full-btn',
      replay: 'toefl-reading-replay-btn',
      progress: 'toefl-reading-progress',
      bar: 'toefl-reading-bar',
      repeatSentence: 'toefl-reading-repeat-sentence-btn',
      label: '🔊 朗读短文'
    });
    toeflReadingOpen = true;
    var btn = document.getElementById('toefl-reading-btn');
    if (btn) btn.textContent = '← 返回本类';
    return true;
  }

  // 显示/隐藏中文翻译
  function toggleToeflReadingZh() {
    var block = document.getElementById('toefl-zh-block');
    var btn = document.getElementById('toefl-zh-toggle-btn');
    if (!block) return;
    var show = block.style.display === 'none';
    block.style.display = show ? 'block' : 'none';
    if (btn) btn.textContent = show ? '🇨🇳 隐藏中文翻译' : '🇨🇳 显示中文翻译';
  }

  function closeToeflCategoryReading() {
    toeflReadingOpen = false;
    try { LessonReader.stop(); LessonReader.clearPaint(); } catch (e) {}
    try { if (typeof raStop === 'function') raStop(); } catch (e) {}
    var btn = document.getElementById('toefl-reading-btn');
    if (btn) btn.textContent = '📖 短文阅读';
  }

  // ========== 自然拼读分类短文：根据本组词汇生成连续短文（格式同小托福） ==========
  let phonicsReadingOpen = false;

  // 拼读认读句型：把 {w} 当作"要拼读的词"引用，对任意词性(名词/动词/形容词/代词/数词)都语法正确、
  // 语义连贯，避免把 her/short/up 等非名词硬塞进 "This is a {w}" 造成语法错误。按本组词汇轮换串成一段。
  var PHONICS_READING_TPL = [
    { en: 'I can read {w}.', zh: '我会读：{w}。' },
    { en: 'Can you say {w}?', zh: '你会说：{w}吗？' },
    { en: 'Let us learn {w} together.', zh: '我们一起学：{w}。' },
    { en: 'Listen to {w} carefully.', zh: '仔细听：{w}。' },
    { en: 'Do you know {w}?', zh: '你认识这个词吗：{w}？' },
    { en: 'Say {w} after me.', zh: '跟我读：{w}。' },
    { en: 'Now try to read {w}.', zh: '现在试着读：{w}。' },
    { en: 'We practice {w} today.', zh: '今天我们练习：{w}。' }
  ];

  function renderPhonicsReading() {
    var area = document.getElementById('phonics-feature-stage');
    if (!area) return false;
    var items = phonicsGroupWords(phonicsCurrentGroup || null).filter(function (w) {
      return w && String(w.word || '').trim();
    });
    if (!items.length) { toast('本组暂无可生成短文的单词'); try { extFeatureRestore(); } catch (e) {} return false; }
    var story = (phonicsCurrentGroup && phonicsCurrentGroup.story) || null;
    var para, zhText, storyTitle = '';
    if (story && String(story.en || '').trim()) {
      // 优先使用内置记叙文：约300词、关键词自然融入情节、温暖细腻的完整故事
      para = String(story.en).trim();
      zhText = String(story.zh || '').trim();
      storyTitle = String(story.title || '').trim();
    } else {
      // 兜底：无 story 数据时按认读句型拼装（把 {w} 当"要拼读的词"引用，对任意词性都语法正确）
      var maxSent = 12;
      var step = Math.max(1, Math.floor(items.length / maxSent));
      var picked = [];
      for (var i = 0; i < items.length && picked.length < maxSent; i += step) picked.push(items[i]);
      var sentences = picked.map(function (w, idx) {
        var tpl = PHONICS_READING_TPL[idx % PHONICS_READING_TPL.length];
        return {
          en: tpl.en.replace('{w}', String(w.word).trim()),
          zh: tpl.zh.replace('{w}', String(w.chinese || w.word).trim()),
          word: String(w.word).trim()
        };
      });
      para = sentences.map(function (s) { return s.en; }).join(' ');
      zhText = sentences.map(function (s) { return s.zh; }).join('');
    }
    var stems = buildCategoryStems(items);
    readingContent = [{ text: para }];
    area.innerHTML = '<div style="padding:16px;background:#fffdf5;border-radius:12px;border:2px solid #ffe7ba">'
      + '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;flex-wrap:wrap;gap:8px">'
        + '<div style="font-size:17px;font-weight:600;color:#d48806">📖 ' + escapeHtml(storyTitle || '短文阅读') + '<span style="font-size:11px;font-weight:400;color:#c9a355">（' + escapeHtml((phonicsCurrentGroup && phonicsCurrentGroup.title) || '拼读') + ' · 高亮词为本组词汇）</span></div>'
        + '<div style="flex:1;display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:180px">'
          + '<button class="btn btn-secondary" id="phonics-zh-toggle-btn" type="button" onclick="togglePhonicsReadingZh()" style="padding:6px 14px;font-size:13px;border-radius:999px">🇨🇳 显示中文翻译</button>'
          + '<button class="ra-btn" id="phonics-ra-btn" type="button" style="margin-left:auto;padding:6px 14px;font-size:13px;background:#fff0f5;color:#ff6b9d;border:1px solid #ff6b9d;border-radius:8px;cursor:pointer">🎤 跟读全文</button>'
        + '</div>'
      + '</div>'
      + '<div class="lr-line" data-idx="0" style="padding:6px 2px">'
        + '<div class="lr-text" style="font-size:16px;line-height:2;color:#333;font-weight:500">' + lrWordsHtml(para, stems) + '</div>'
      + '</div>'
      + '<div id="phonics-zh-block" style="display:none;margin-top:12px;padding:12px 14px;background:#fff8e8;border-left:3px solid #ffc53d;border-radius:8px;font-size:14px;line-height:1.9;color:#7a5c00;white-space:pre-line">' + escapeHtml(zhText) + '</div>'
      + '<div class="lr-dock" id="phonics-reading-dock" style="display:none">'
        + '<div class="lr-ctrl">'
          + '<button class="lr-ctrl-btn lr-ctrl-main" id="phonics-reading-full-btn" data-reading="0" type="button" aria-label="朗读短文">🔊 朗读短文</button>'
          + '<button class="lr-ctrl-btn lr-ctrl-sub" id="phonics-reading-repeat-sentence-btn" style="display:none" type="button" aria-label="重听本句">↻ 重听本句</button>'
          + '<button class="lr-ctrl-btn lr-ctrl-sub" id="phonics-reading-replay-btn" style="display:none" type="button" aria-label="重播">🔁 重播</button>'
        + '</div>'
        + '<div class="lr-bar" id="phonics-reading-bar" style="display:none"><i></i></div>'
        + '<div class="lr-progress" id="phonics-reading-progress" style="display:none"></div>'
      + '</div>'
      + '</div>';
    var mainBtn = document.getElementById('phonics-reading-full-btn');
    if (mainBtn) mainBtn.onclick = function () { LessonReader.toggle(); };
    var rpBtn = document.getElementById('phonics-reading-replay-btn');
    if (rpBtn) rpBtn.onclick = function () { LessonReader.replay(); };
    var repSentBtn = document.getElementById('phonics-reading-repeat-sentence-btn');
    if (repSentBtn) repSentBtn.onclick = function () { LessonReader.repeatCurrentSentence(); };
    var raBtn = document.getElementById('phonics-ra-btn');
    if (raBtn) raBtn.onclick = function () { raToggleKet(this, para); };
    LessonReader.bind([{ text: para }], {
      sentenceFocus: true,
      useSentenceAudio: true,   // 自然拼读长段按字符比例估句边界误差大，重听改用句子级预生成音频
      scope: 'phonics-feature-stage',
      dock: 'phonics-reading-dock',
      main: 'phonics-reading-full-btn',
      replay: 'phonics-reading-replay-btn',
      repeatSentence: 'phonics-reading-repeat-sentence-btn',
      progress: 'phonics-reading-progress',
      bar: 'phonics-reading-bar',
      label: '🔊 朗读短文'
    });
    phonicsReadingOpen = true;
    var btn = document.getElementById('phonics-reading-btn');
    if (btn) btn.textContent = '← 返回本组';
    return true;
  }

  // 显示/隐藏中文翻译
  function togglePhonicsReadingZh() {
    var block = document.getElementById('phonics-zh-block');
    var btn = document.getElementById('phonics-zh-toggle-btn');
    if (!block) return;
    var show = block.style.display === 'none';
    block.style.display = show ? 'block' : 'none';
    if (btn) btn.textContent = show ? '🇨🇳 隐藏中文翻译' : '🇨🇳 显示中文翻译';
  }

  function closePhonicsReading() {
    phonicsReadingOpen = false;
    try { LessonReader.stop(); LessonReader.clearPaint(); } catch (e) {}
    try { if (typeof raStop === 'function') raStop(); } catch (e) {}
    var btn = document.getElementById('phonics-reading-btn');
    if (btn) btn.textContent = '📖 短文阅读';
  }

  // ========== KET 分页功能 ==========
  let ketCurrentPage = 1;
  let ketItemsPerPage = 10; // 默认每页10项
  let ketCurrentItems = []; // 当前显示的数据
  let ketCurrentType = ''; // 当前类型
  let ketCurrentCategory = ''; // 当前分类

  // 重新加载 KET 分类后，按当前所处层级恢复可见区域
  function restoreKetView() {
    const catList = document.getElementById('ket-category-list');
    const contentArea = document.getElementById('ket-content-area');
    if (ketCurrentCategory && contentArea) {
      if (catList) catList.style.display = 'none';
      contentArea.style.display = 'block';
    } else {
      if (catList) catList.style.display = 'grid';
      if (contentArea) contentArea.style.display = 'none';
    }
  }

  // ========== KET 测验状态（词汇/句型/语法 通用） ==========
  let ketQuizShape = 'word'; // word | sentence | grammar
  let ketQuizQueue = []; // 标准化题目队列
  let ketQuizIndex = 0;
  let ketQuizMode = '';
  let ketQuizSpeak = null;
  let ketQuizScope = '';  // 词汇测验对应的进度 scope（ket_/toefl_ + 分类名）
  let ketGrammarExamples = [];
  let ketQuizAnswers = {}; // { [题目id]: { correct, optIdx } } —— 去重映射，替代旧的追加数组

  function renderKetPagination(totalItems) {
    const totalPages = Math.ceil(totalItems / ketItemsPerPage);
    const container = document.getElementById('ket-pagination');
    
    if (!container) {
      // 创建分页容器
      const contentArea = document.getElementById('ket-content-area');
      const paginationDiv = document.createElement('div');
      paginationDiv.id = 'ket-pagination';
      paginationDiv.style.cssText = 'display:flex;justify-content:center;align-items:center;gap:8px;margin-top:20px;padding:16px;background:white;border-radius:12px;box-shadow:0 2px 8px rgba(0,0,0,0.08)';
      contentArea.appendChild(paginationDiv);
    }
    
    if (totalPages <= 1) {
      if (container) container.style.display = 'none';
      return;
    }
    
    const paginationContainer = document.getElementById('ket-pagination');
    paginationContainer.style.display = 'flex';
    
    let html = '';
    
    // 上一页按钮 - 仅在非第一页时显示
    if (ketCurrentPage > 1) {
      html += `<button class="btn btn-secondary" onclick="changeKetPage(${ketCurrentPage - 1})" style="padding:8px 16px;font-size:14px">← 上一页</button>`;
    }
    
    // 页码信息
    html += `<span style="font-size:14px;color:#666;padding:0 12px">第 ${ketCurrentPage} / ${totalPages} 页 (共 ${totalItems} 项)</span>`;
    
    // 每页数量选择
    html += `<select onchange="changeKetItemsPerPage(this.value)" style="padding:8px 12px;border:1px solid #ddd;border-radius:8px;font-size:14px;margin-left:8px">`;
    html += `<option value="5" ${ketItemsPerPage === 5 ? 'selected' : ''}>每页5项</option>`;
    html += `<option value="10" ${ketItemsPerPage === 10 ? 'selected' : ''}>每页10项</option>`;
    html += `<option value="20" ${ketItemsPerPage === 20 ? 'selected' : ''}>每页20项</option>`;
    html += `</select>`;
    
    // 下一页按钮 - 仅在非最后一页时显示
    if (ketCurrentPage < totalPages) {
      html += `<button class="btn btn-secondary" onclick="changeKetPage(${ketCurrentPage + 1})" style="padding:8px 16px;font-size:14px;margin-left:8px">下一页 →</button>`;
    }
    
    paginationContainer.innerHTML = html;
  }

  function changeKetPage(page) {
    const totalPages = Math.ceil(ketCurrentItems.length / ketItemsPerPage);
    if (page < 1 || page > totalPages) return;
    
    ketCurrentPage = page;
    renderKetCurrentPage();
    renderKetPagination(ketCurrentItems.length);
    
    // 滚动到内容顶部
    document.getElementById('ket-content-title').scrollIntoView({ behavior: 'smooth' });
  }

  function changeKetItemsPerPage(count) {
    ketItemsPerPage = parseInt(count);
    ketCurrentPage = 1;
    renderKetCurrentPage();
    renderKetPagination(ketCurrentItems.length);
  }

  function renderKetCurrentPage() {
    const container = document.getElementById('ket-content-list');
    const start = (ketCurrentPage - 1) * ketItemsPerPage;
    const end = start + ketItemsPerPage;
    const pageItems = ketCurrentItems.slice(start, end);
    
    if (ketCurrentType === '词汇') {
      container.innerHTML = pageItems.map((w, i) => `
        <div class="word-detail-card" style="margin-bottom:12px;padding:16px;background:white;border-radius:12px;border-bottom:1px solid rgba(0,0,0,0.5);box-shadow:0 2px 6px rgba(0,0,0,0.10)">
          <div style="font-size:20px;font-weight:600;color:#4f9fff;margin-bottom:8px;display:flex;align-items:center;flex-wrap:wrap;gap:6px;row-gap:8px">
            <span style="background:#f0f4ff;color:#4f9fff;padding:4px 12px;border-radius:20px;font-size:14px">${start + i + 1}</span>
            <span style="margin-right:8px">${w.word}</span>
            <span style="display:inline-flex;gap:6px;margin-left:auto;flex-shrink:0">
              <button class="speak-btn" onclick="speakWord('${esc(w.word)}')" style="margin:0;padding:6px 14px;font-size:13px">🔊 朗读</button>
              <button class="ra-btn" onclick="raToggleKet(this, '${esc(w.word)}')" style="margin:0;padding:6px 14px;font-size:13px;background:#fff0f5;color:#ff6b9d;border:1px solid #ff6b9d;border-radius:6px;cursor:pointer">🎤 跟读</button>
            </span>
          </div>
          <div style="font-size:14px;color:#666;margin-bottom:4px">${w.chinese}</div>
          <div style="display:flex;align-items:center;gap:8px;margin-top:8px;flex-wrap:wrap">
            <span style="font-size:13px;color:#999;font-style:italic;flex:1;line-height:1.5;min-width:0">例：${w.example}</span>
            <div style="display:flex;align-items:center;gap:6px;flex-shrink:0">
              <button class="speak-btn" onclick="speakWord('${esc(w.example)}')" style="margin:0;padding:4px 10px;font-size:12px">🔊 例句</button>
              <button class="ra-btn" onclick="raToggleKet(this, '${esc(w.example)}')" style="margin:0;padding:4px 10px;font-size:12px;background:#fff0f5;color:#ff6b9d;border:1px solid #ff6b9d;border-radius:6px;cursor:pointer">🎤 跟读</button>
            </div>
          </div>
        </div>
      `).join('');
    } else if (ketCurrentType === '句型') {
      container.innerHTML = pageItems.map((s, i) => `
        <div class="word-detail-card" style="margin-bottom:12px;padding:16px;background:white;border-radius:12px;border-bottom:1px solid rgba(0,0,0,0.5);box-shadow:0 2px 6px rgba(0,0,0,0.10)">
          <div style="font-size:18px;font-weight:600;color:#4f9fff;margin-bottom:8px;display:flex;align-items:center;flex-wrap:wrap;gap:6px;row-gap:8px">
            <span style="background:#f0f4ff;color:#4f9fff;padding:4px 12px;border-radius:20px;font-size:14px">${start + i + 1}</span>
            <span style="margin-right:8px">${s.english}</span>
            <span style="display:inline-flex;gap:6px;margin-left:auto;flex-shrink:0">
              <button class="speak-btn" onclick="speakWord('${esc(s.english)}')" style="margin:0;padding:6px 14px;font-size:13px">🔊 朗读</button>
              <button class="ra-btn" onclick="raToggleKet(this, '${esc(s.english)}')" style="margin:0;padding:6px 14px;font-size:13px;background:#fff0f5;color:#ff6b9d;border:1px solid #ff6b9d;border-radius:6px;cursor:pointer">🎤 跟读</button>
            </span>
          </div>
          <div style="font-size:14px;color:#666;margin-bottom:4px">${s.chinese}</div>
          <div style="margin-top:8px">
            <span style="font-size:12px;color:#999;background:#f0f4ff;padding:4px 8px;border-radius:4px;display:inline-block">用途：${s.usage}</span>
          </div>
        </div>
      `).join('');
    }
  }

  async function openKetCategory(type, category) {
    try {
      const container = document.getElementById('ket-content-list');
      const titleEl = document.getElementById('ket-content-title');
      
      // 重置分页状态
      ketCurrentPage = 1;
      ketCurrentType = type;
      ketCurrentCategory = category;
      document.getElementById('topbar-title').textContent = ketCategoryTitle();
      const quizEntry = document.getElementById('ket-quiz-entry');
      if (quizEntry) quizEntry.style.display = 'none';
      
      // 隐藏分类列表，显示内容区
      document.getElementById('ket-category-list').style.display = 'none';
      document.getElementById('ket-content-area').style.display = 'block';
      
      // 移除旧的分页容器（如果存在）
      const oldPagination = document.getElementById('ket-pagination');
      if (oldPagination) oldPagination.remove();

      if (type === '词汇') {
        titleEl.textContent = '📖 ' + category;
        const data = await apiGET('/api/ket/words?category=' + encodeURIComponent(category));
        ketCurrentItems = data.words || [];
        
        renderKetCurrentPage();
        renderKetPagination(ketCurrentItems.length);
        const qe = document.getElementById('ket-quiz-entry');
        if (qe) {
          qe.style.display = 'block';
          qe.innerHTML =
          '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">' +
            '<button class="btn btn-primary ext-feature-btn" data-extkey="choice" style="padding:10px 3px;font-size:13px;border-radius:10px;line-height:1.2;background:linear-gradient(135deg,#4f9fff,#6c63ff)" onclick="extFeatureGo(\'ket\',\'choice\')">🎯 单词学习</button>' +
            '<button class="btn btn-primary ext-feature-btn" data-extkey="quiz" style="padding:10px 3px;font-size:13px;border-radius:10px;line-height:1.2;" onclick="extFeatureGo(\'ket\',\'quiz\',\'word\')">🏆 词汇测验</button>' +
            '<button class="btn btn-primary ext-feature-btn" data-extkey="pk" style="padding:10px 3px;font-size:13px;border-radius:10px;line-height:1.2;background:linear-gradient(135deg,#a55eea,#8854d0)" onclick="extFeatureGo(\'ket\',\'pk\')">⚔️ 单词PK</button>' +
            '<button class="btn btn-primary ext-feature-btn" data-extkey="challenge" style="padding:8px 2px;border:none;border-radius:10px;background:linear-gradient(100deg,#3b9dff 0%,#5b7fff 42%,#a55eea 58%,#8b46d4 100%);color:#fff;font-size:12px;font-weight:800;font-family:inherit;cursor:pointer;box-shadow:0 4px 12px rgba(120,90,220,.3)" onclick="extFeatureGo(\'ket\',\'challenge\')"><span style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px"><span style="display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:50%;background:#fff;color:#7a4bd0;font-size:11px;font-weight:900;font-style:italic">VS</span><span>同步挑战</span></span></button>' +
            '<button class="btn btn-primary ext-feature-btn" data-extkey="match" style="padding:10px 3px;font-size:13px;border-radius:10px;line-height:1.2;background:linear-gradient(135deg,#ff9f43,#ff6b9d)" onclick="extFeatureGo(\'ket\',\'match\')">🎴 消消乐</button>' +
            '<button class="btn btn-primary ext-feature-btn" data-extkey="doodle" style="padding:10px 3px;font-size:13px;border-radius:10px;line-height:1.2;background:linear-gradient(135deg,#ffb347,#ff8a3d)" onclick="extFeatureGo(\'ket\',\'doodle\')">✍️ 随手拼</button>' +
            '<button class="btn btn-primary ext-feature-btn" data-extkey="spell" style="padding:10px 3px;font-size:13px;border-radius:10px;line-height:1.2;background:linear-gradient(135deg,#26de81,#20bf6b)" onclick="extFeatureGo(\'ket\',\'spell\')">🔤 单词拼写</button>' +
            '<div id="ket-reading-entry" style="display:none"><button class="btn btn-primary ext-feature-btn" data-extkey="reading" id="ket-reading-btn" style="width:100%;height:100%;padding:10px 3px;font-size:13px;border-radius:10px;background:linear-gradient(135deg,#ffd666,#ffa940);color:#7a5c00" onclick="extFeatureGo(\'ket\',\'reading\')">📖 短文阅读</button></div>'
          '</div>';
          refreshKetReadingEntry(category);
        }
        // 切换分类/重开时收起上一局的消消乐面板与上一轮短文
        Match.exit();
        closeKetReading();
        if (typeof Doodle !== 'undefined' && Doodle.scope) Doodle.exit();
        if (typeof Spell !== 'undefined' && Spell.scope) Spell.exit();

      } else if (type === '句型') {
        titleEl.textContent = '💬 ' + category;
        const data = await apiGET('/api/ket/sentences?category=' + encodeURIComponent(category));
        ketCurrentItems = data.sentences || [];
        
        renderKetCurrentPage();
        renderKetPagination(ketCurrentItems.length);
        const qe = document.getElementById('ket-quiz-entry');
        if (qe) {
          qe.style.display = 'block';
          qe.innerHTML = '<button class="btn btn-primary ext-feature-btn" data-extkey="quiz" style="width:100%;padding:12px;font-size:15px" onclick="extFeatureGo(\'ket\',\'quiz\',\'sentence\')">🏆 本类句型测验</button>';
        }

      } else if (type === '语法') {
        titleEl.textContent = '📝 ' + category;
        const data = await apiGET('/api/ket/grammar?category=' + encodeURIComponent(category));
        const grammar = data.grammar || {};
        ketCurrentItems = [];   // 避免上一句型分类的词/句残留
        ketGrammarExamples = grammar.例句 || [];

        let html = `
          <div class="word-detail-card" style="margin-bottom:12px;padding:16px;background:white;border-radius:12px;border-bottom:1px solid rgba(0,0,0,0.5);box-shadow:0 2px 6px rgba(0,0,0,0.10)">
            <div style="font-size:16px;font-weight:600;color:#d48806;margin-bottom:8px">📖 规则</div>
            <div style="font-size:14px;color:#666;line-height:1.6">${grammar.规则 || ''}</div>
          </div>
        `;

        if (grammar.例句 && grammar.例句.length > 0) {
          html += `<div style="font-size:16px;font-weight:600;color:#d48806;margin:16px 0 12px">📝 例句 (${grammar.例句.length}个)</div>`;
          html += grammar.例句.map((ex, idx) => `
            <div class="word-detail-card" style="margin-bottom:12px;padding:16px;background:white;border-radius:12px;border-bottom:1px solid rgba(0,0,0,0.5);box-shadow:0 2px 6px rgba(0,0,0,0.10)">
              <div style="font-size:18px;font-weight:600;color:#4f9fff;display:flex;align-items:center;flex-wrap:wrap;gap:6px;row-gap:8px">
                <span style="background:#f0f4ff;color:#4f9fff;padding:4px 12px;border-radius:20px;font-size:14px">${idx + 1}</span>
                <span style="margin-right:8px;flex:1;min-width:0">${ex}</span>
                <span style="display:inline-flex;gap:6px;margin-left:auto;flex-shrink:0">
                  <button class="speak-btn" onclick="speakWord('${esc(ex)}')" style="margin:0;padding:6px 14px;font-size:13px">🔊 朗读</button>
                  <button class="ra-btn" onclick="raToggleKet(this, '${esc(ex)}')" style="margin:0;padding:6px 14px;font-size:13px;background:#fff0f5;color:#ff6b9d;border:1px solid #ff6b9d;border-radius:6px;cursor:pointer">🎤 跟读</button>
                </span>
              </div>
            </div>
          `).join('');
        }

        container.innerHTML = html;
        const qe = document.getElementById('ket-quiz-entry');
        if (qe) {
          qe.style.display = 'block';
          qe.innerHTML = '<button class="btn btn-primary ext-feature-btn" data-extkey="quiz" style="width:100%;padding:12px;font-size:15px" onclick="extFeatureGo(\'ket\',\'quiz\',\'grammar\')">🏆 本语法点测验</button>';
        }
      }

    } catch (e) {
      console.error('加载 KET 内容失败:', e);
      toast('加载失败');
    }
  }

  function backToKetCategories() {
    try { extFeatureRestore(); } catch (e) {}
    ketCurrentCategory = '';
    document.getElementById('topbar-title').textContent = '🪜 KET 学习';
    Match.exit();                 // 返回分类时收起消消乐面板
    closeKetReading();            // 返回分类时收起短文阅读
    document.getElementById('ket-category-list').style.display = 'grid';
    document.getElementById('ket-content-area').style.display = 'none';
    const qe = document.getElementById('ket-quiz-entry');
    if (qe) qe.style.display = 'none';
  }

  // KET 二级页面的统一返回：回到「当前具体分类页」，而不是 classification 列表
  function ketCategoryTitle() {
    if (!ketCurrentCategory) return '🪜 KET 学习';
    const prefix = ketCurrentType === '词汇' ? '📖 ' : ketCurrentType === '句型' ? '💬 ' : ketCurrentType === '语法' ? '📝 ' : '';
    return prefix + ketCurrentCategory;
  }
  function ketCategoryBackLabel() {
    return ketCurrentCategory ? '返回 ' + ketCurrentCategory : '返回分类';
  }
  function backToKetCategoryDetail() {
    try { Match.exit(); } catch (e) {}
    try { closeKetReading(); } catch (e) {}
    if (typeof Doodle !== 'undefined' && Doodle.scope) Doodle.exit();
    window._ketQuizReturnView = 'ket';   // 测验返回时按 KET 分类处理
    if (currentView !== 'ket') {
      switchView('ket');                 // loadKetCategories() 内会 restoreKetView() 恢复该分类内容
    } else {
      restoreKetView();
      updateBottomNav('ket');
    }
    document.getElementById('topbar-title').textContent = ketCategoryTitle();
  }

  // ========== KET 测验（词汇/句型/语法 通用） ==========
  // 标准化题目结构：{ prompt, question, speak, options:[{text,correct}], answerLabel }
  // 内容哈希：为句型/语法例句生成稳定 id（shuffle 前后不变），供报告进度持久化
  function ketContentHash(text) {
    var s = String(text || ''), h = 5381;
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36);
  }
  // 语法挖空题：按「英文词/缩写」整体取词，保留 don't / o'clock / I've 等撇号
  function ketGrammarTokens(text) {
    return String(text || '').match(/[A-Za-z0-9]+(?:['’][A-Za-z0-9]+)*/g) || [];
  }
  function ketRegExpEscape(text) {
    return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
  function ketBlankSentence(sentence, token) {
    var pattern = new RegExp('(^|[^A-Za-z0-9])(' + ketRegExpEscape(token) + ')(?=$|[^A-Za-z0-9])');
    var blanked = String(sentence || '').replace(pattern, function (match, prefix) {
      return prefix + '____';
    });
    return blanked !== sentence ? blanked : null;
  }
  function buildKetQuiz(shape, overrideSrc) {
    let src;
    if (overrideSrc) src = overrideSrc;
    else if (shape === 'word') src = (ketCurrentItems || []).map(function (w, i) {
      return { en: w.word, zh: w.chinese, id: (w.id != null ? w.id : ('mw' + i + '_' + w.word)) };
    });
    else if (shape === 'sentence') src = (ketCurrentItems || []).map(function (s, i) {
      return { en: s.english, zh: s.chinese, id: 'ks' + i + '_' + ketContentHash(s.english) };
    });
    else if (shape === 'grammar') src = (ketGrammarExamples || []).map(function (ex, i) {
      return { en: ex, zh: null, id: 'kg' + i + '_' + ketContentHash(ex) };
    });
    else src = [];

    if (src.length === 0) { toast('当前分类没有内容'); return null; }

    const pool = shuffle(src.slice()).slice(0, 10);
    const queue = [];
    pool.forEach(function (item) {
      let prompt, question, speak, options, answerLabel;
      const othersAll = src.filter(function (x) { return x !== item; });
      const mode = shape === 'grammar' ? 'fill' : (Math.random() > 0.5 ? 'en2zh' : 'zh2en');
      if (shape === 'grammar') {
        // 挖空题：从英文句中挖掉某个词，四选一填空；保留缩写撇号，避免 dont / oclock 这类不存在的词
        const words = ketGrammarTokens(item.en).filter(function (x) { return x.length >= 3; });
        if (words.length === 0) return;
        const blank = words[Math.floor(Math.random() * words.length)];
        const blanked = ketBlankSentence(item.en, blank);
        if (!blanked) return; // 挖空失败时不出题，避免出现「题干没空但选项是单词」
        const seen = Object.create(null);
        seen[blank.toLowerCase()] = true;
        const distractors = shuffle(src.filter(function (x) { return x !== item; })
          .map(function (x) {
            const ws = ketGrammarTokens(x.en).filter(function (a) { return a.length >= 3; });
            return ws.length ? ws[Math.floor(Math.random() * ws.length)] : null;
          })
          .filter(function (d) {
            if (!d) return false;
            const key = d.toLowerCase();
            if (seen[key]) return false;
            seen[key] = true;
            return true;
          })).slice(0, 3);
        if (distractors.length < 3) return; // 语法题固定四选一
        prompt = '选择正确的单词填入空格';
        question = blanked;
        speak = item.en;
        options = shuffle([{ text: blank, correct: true }].concat(distractors.map(function (d) { return { text: d, correct: false }; })));
        answerLabel = item.en;
      } else if (mode === 'en2zh') {
        prompt = shape === 'word' ? '这个单词的中文是？' : '这句话的中文是？';
        question = item.en;
        speak = item.en;
        options = shuffle([{ text: item.zh, correct: true }].concat(pickDistractors(othersAll, item.zh, 'zh', 3).map(function (d) { return { text: d.zh, correct: false }; })));
        answerLabel = item.zh;
      } else {
        prompt = shape === 'word' ? '这个中文的英文是？' : '这句话的英文是？';
        question = item.zh;
        speak = item.en;
        options = shuffle([{ text: item.en, correct: true }].concat(pickDistractors(othersAll, item.en, 'en', 3).map(function (d) { return { text: d.en, correct: false }; })));
        answerLabel = item.en;
      }
      queue.push({
        id: 'kq_' + queue.length,
        prompt: prompt,
        question: question,
        speak: speak,
        options: options,
        answerLabel: answerLabel,
        wordId: item.id != null ? item.id : null
      });
    });
    return queue.filter(function (q) { return q.options && q.options.length >= 2; });
  }

  function startKetQuiz(shape, overrideSrc, returnView) {
    ketQuizShape = shape || 'word';
    // 来源缓存：结果页「再测一次」显式传回来源；小托福词表另行缓存，避免用 KET 残留词表重测
    window._ketQuizReturnView = returnView || 'ket';
    var _isToefl = window._ketQuizReturnView === 'toefl';
    if (_isToefl && overrideSrc) window._ketQuizToeflSrc = overrideSrc;
    var _finalSrc = overrideSrc || (_isToefl ? window._ketQuizToeflSrc : null);
    var _cat = _isToefl ? (toeflCurrentCategory || '') : (ketCurrentCategory || '');
    // 句型/语法使用独立 scope，避免其 id 落入词汇 bucket 污染词汇进度
    ketQuizScope = ketQuizShape === 'word'
      ? (_isToefl ? 'toefl_' + _cat : 'ket_' + _cat)
      : ketQuizShape === 'sentence' ? 'ket_sent_' + _cat
      : ketQuizShape === 'grammar' ? 'ket_gram_' + _cat
      : '';
    ketQuizQueue = buildKetQuiz(ketQuizShape, _finalSrc);
    if (!ketQuizQueue || ketQuizQueue.length === 0) { try { extFeatureRestore(); } catch (e) {} return; }
    ketQuizIndex = 0;
    ketQuizAnswers = {};
    comboCount = 0;
    hideCombo();
    // 返回按钮显示来源分类名（如「← 返回 个人信息」）；小托福来源保持通用文案
    var _quizBack = document.getElementById('ket-quiz-back-btn');
    if (_quizBack) {
      _quizBack.innerHTML = '<span class="nav-back-ico" aria-hidden="true">←</span> '
        + (returnView === 'toefl' ? '返回' : ketCategoryBackLabel());
    }
    // 恢复结果页隐藏的答题控件（成绩页 → 再测一次）
    var _kPrev = document.getElementById('ket-quiz-prev-btn');
    var _kSkip = document.getElementById('ket-quiz-skip-btn');
    if (_kSkip && _kSkip.parentElement) _kSkip.parentElement.style.display = 'flex';
    if (_kPrev) _kPrev.style.visibility = 'hidden';
    if (_kSkip) _kSkip.style.visibility = 'visible';
    var _kHint = document.getElementById('ket-quiz-hint');
    if (_kHint) _kHint.style.display = 'block';
    // 恢复答题区（题干/题目/听发音），避免结算页隐藏后「再测一次」看不到题目
    var _kPrompt = document.getElementById('ket-quiz-prompt');
    var _kWord = document.getElementById('ket-quiz-word');
    var _kSpeak = document.getElementById('ket-quiz-speak-btn');
    if (_kPrompt) _kPrompt.style.display = '';
    if (_kWord) _kWord.style.display = '';
    if (_kSpeak && _kSpeak.parentElement) _kSpeak.parentElement.style.display = '';
    switchView('ket-quiz');
    loadKetQuizQuestion();
  }

  function loadKetQuizQuestion() {
    clearTimeout(window._ketQuizAutoNext);
    if (ketQuizIndex >= ketQuizQueue.length) { showKetQuizSummary(); return; }
    document.getElementById('ket-quiz-feedback').style.display = 'none';
    document.getElementById('ket-quiz-next-btn').style.display = 'none';

    const q = ketQuizQueue[ketQuizIndex];
    document.getElementById('ket-quiz-prompt').textContent = q.prompt;
    document.getElementById('ket-quiz-word').textContent = q.question;
    document.getElementById('ket-quiz-num').textContent = ketQuizIndex + 1;
    document.getElementById('ket-quiz-total').textContent = ketQuizQueue.length;
    // 分页边界：第一题隐藏「上一题」；最后一题保留「跳过」（点击后直接进入成绩页）
    const prevBtn = document.getElementById('ket-quiz-prev-btn');
    const skipBtn = document.getElementById('ket-quiz-skip-btn');
    if (prevBtn) prevBtn.style.visibility = (ketQuizIndex > 0) ? 'visible' : 'hidden';
    if (skipBtn) skipBtn.style.visibility = 'visible';
    if (q.speak) setTimeout(function () { speakWord(q.speak); }, 150);

    document.getElementById('ket-quiz-options').innerHTML = q.options.map(function (o, i) {
      return '<button class="choice-opt-btn" onclick="handleKetQuizChoice(this, ' + i + ')"' +
        ' style="display:flex;justify-content:space-between;align-items:center;width:100%;padding:14px 16px;border:2px solid #e0e0e0;border-radius:12px;background:white;font-size:16px;cursor:pointer">' +
        '<span>' + o.text + '</span><span>' + String.fromCharCode(65 + i) + '</span></button>';
    }).join('');
    window._ketQuizCur = q;
    // 切题重绘后校正视口，避免连续点跳过时题卡被顶栏遮挡
    stabilizeQuizScroll('#view-ket-quiz', '#view-ket-quiz .quiz-card');
  }

  function handleKetQuizChoice(btnEl, optIdx) {
    const cur = window._ketQuizCur;
    if (!cur) return;
    const opt = cur.options[optIdx];
    document.querySelectorAll('#ket-quiz-options button').forEach(function (b) { b.style.pointerEvents = 'none'; });
    const isCorrect = opt.correct;
    ketQuizAnswers[cur.id] = { correct: isCorrect, optIdx: optIdx };
    // 测验成绩同步到对应模块报告：答对=掌握，答错=已学
    // 词汇/句型/语法各有独立 scope 与稳定 id，句型/语法同样计入报告进度
    if (ketQuizScope && cur.wordId != null) writeExtProgress(ketQuizScope, cur.wordId, isCorrect ? 'mastered' : 'learned');
    const feedback = document.getElementById('ket-quiz-feedback');
    const nextBtn = document.getElementById('ket-quiz-next-btn');

    if (isCorrect) {
      btnEl.style.background = '#f6ffed'; btnEl.style.borderColor = '#52c41a'; btnEl.style.color = '#52c41a';
      feedback.style.display = 'block'; feedback.style.background = '#f6ffed'; feedback.style.color = '#52c41a';
      feedback.innerHTML = '<strong>✅ 正确！</strong><br>' + cur.answerLabel;
      Celebrate.answerCorrect();  // 提示音乐替代语音播报「正确」
      comboCount++;
      showCombo(comboCount);
      const r = Points.earn('quiz_correct');
      if (r.success) { showPointsToast(r.points, Points.getMessage('quiz_correct')); updatePointsDisplay(); }
    } else {
      btnEl.style.background = '#fff2f0'; btnEl.style.borderColor = '#ff4d4f'; btnEl.style.color = '#ff4d4f';
      document.querySelectorAll('#ket-quiz-options button').forEach(function (b, idx) {
        if (cur.options[idx] && cur.options[idx].correct) { b.style.background = '#f6ffed'; b.style.borderColor = '#52c41a'; b.style.color = '#52c41a'; }
      });
      feedback.style.display = 'block'; feedback.style.background = '#fff2f0'; feedback.style.color = '#ff4d4f';
      feedback.innerHTML = '<strong>❌ 不对哦~</strong><br>正确答案：<strong>' + cur.answerLabel + '</strong>';
      Celebrate.answerWrong();  // 提示音乐替代语音播报「不对」
    }

    // 答完最后一题直接进成绩页（短暂展示答案后自动跳，无需点「查看成绩」）
    nextBtn.style.display = 'none';
    clearTimeout(window._ketQuizAutoNext);
    window._ketQuizAutoNext = setTimeout(function () { nextKetQuizQuestion(); }, isCorrect ? 1200 : 2800);
  }

  function nextKetQuizQuestion() {
    clearTimeout(window._ketQuizAutoNext);
    ketQuizIndex++;
    loadKetQuizQuestion();
  }

  function prevKetQuizQuestion() {
    clearTimeout(window._ketQuizAutoNext);
    if (ketQuizIndex <= 0) return;
    // 「上一个」只切换题号，不改动答案映射、不产生任何统计记录
    comboCount = 0;
    hideCombo();
    ketQuizIndex--;
    loadKetQuizQuestion();
  }

  function skipKetQuiz() {
    // 跳过不写入答案；该题仍计入分母（汇总时按题目数组遍历，无映射即算未答）
    clearTimeout(window._ketQuizAutoNext);
    ketQuizIndex++;
    // 最后一题跳过后 index 越界，loadKetQuizQuestion 自动进入成绩页
    loadKetQuizQuestion();
  }

  function speakKetQuizWord() {
    const q = ketQuizQueue[ketQuizIndex];
    if (q && q.speak) speakWord(q.speak);
  }

  function showKetQuizSummary() {
    hideCombo();
    clearTimeout(window._ketQuizAutoNext);
    // 结果页：隐藏答题流程的外围控件（下一题按钮、上一题+跳过组、反馈区、题号），
    // 避免它们残留在成绩页上（与主测验 showQuizSummary 保持一致）
    var _kNext = document.getElementById('ket-quiz-next-btn');
    if (_kNext) _kNext.style.display = 'none';
    var _kFeedback = document.getElementById('ket-quiz-feedback');
    if (_kFeedback) _kFeedback.style.display = 'none';
    var _kSkip = document.getElementById('ket-quiz-skip-btn');
    if (_kSkip && _kSkip.parentElement) _kSkip.parentElement.style.display = 'none';
    var _kHint = document.getElementById('ket-quiz-hint');
    if (_kHint) _kHint.style.display = 'none';
    // 结算页只展示结算内容：隐藏题干、题目、听发音按钮等答题区元素
    var _kPrompt = document.getElementById('ket-quiz-prompt');
    var _kWord = document.getElementById('ket-quiz-word');
    var _kSpeak = document.getElementById('ket-quiz-speak-btn');
    if (_kPrompt) _kPrompt.style.display = 'none';
    if (_kWord) _kWord.style.display = 'none';
    if (_kSpeak && _kSpeak.parentElement) _kSpeak.parentElement.style.display = 'none';

    // 三态统计：答对/答错/跳过。跳过不写答案映射，既不算对也不算错；分母恒为题目数组长度。
    var stats = calcQuizStats(ketQuizQueue.map(function (q) { return q.id; }), ketQuizAnswers);
    const total = stats.total;
    const correct = stats.correct;
    const wrong = stats.wrong;
    const skipped = stats.skipped;
    const answered = stats.answered;
    const accuracy = stats.accuracy;
    const completion = stats.completion;
    const noAnswer = answered === 0;

    // 正确率：无已作答显示 -- 而非 0%；反馈文案按完成率分档，跳过不算错
    const accuracyText = noAnswer ? '--' : (accuracy + '%');
    // 句型/语法测验沿用通用文案，但替换掉「单词」类字眼，避免语义错配
    const msgs = fiveTierMessage(stats, ketQuizShape === 'word' ? null : ketQuizShape);
    const emoji = fiveTierEmoji(stats);
    const subLine = correct + '/' + answered + ' 题正确 · 完成率 ' + completion + '%';
    // 主按钮：全跳过时改为「开始测验」；带上来源，避免小托福「再测一次」把进度写进 KET bucket
    const _retryCall = 'startKetQuiz(ketQuizShape, null, \'' + (window._ketQuizReturnView || 'ket') + '\')';
    const primaryBtn = noAnswer
      ? '<button class="btn btn-primary" style="width:100%;margin-bottom:10px" onclick="' + _retryCall + '">▶ 开始测验</button>'
      : '<button class="btn btn-primary" style="width:100%;margin-bottom:10px" onclick="' + _retryCall + '">🔄 再测一次</button>';

    // 满分额外奖励：仅「全部作答且全部答对」才触发；全跳过不写成绩、不扣积分、不计连续天数
    if (!noAnswer && correct === total && total > 0) {
      const r = Points.earn('quiz_perfect');
      if (r.success) { setTimeout(function () { showPointsToast(r.points, Points.getMessage('quiz_perfect')); updatePointsDisplay(); }, 500); }
    }

    document.getElementById('ket-quiz-options').innerHTML =
      '<div style="text-align:center;padding:40px 20px">' +
      '<div style="font-size:72px;margin-bottom:16px">' + emoji + '</div>' +
      '<div style="display:flex;justify-content:center;gap:32px;margin-bottom:8px">' +
        '<div><div style="font-size:36px;font-weight:800;color:#6c63ff;line-height:1.1">' + accuracyText + '</div><div style="font-size:12px;color:#999;margin-top:2px">正确率</div></div>' +
        '<div><div style="font-size:36px;font-weight:800;color:#52c41a;line-height:1.1">' + completion + '%</div><div style="font-size:12px;color:#999;margin-top:2px">完成率</div></div>' +
      '</div>' +
      '<div style="font-size:14px;color:#999;margin-bottom:24px">' + subLine + '</div>' +
      '<div style="font-size:16px;color:#555;margin-bottom:32px">' + msgs + '</div>' +
      '<div style="background:white;border-radius:16px;padding:18px 12px;box-shadow:0 2px 12px rgba(0,0,0,.06);margin-bottom:24px">' +
        '<div style="display:flex;align-items:center">' +
          '<div style="flex:1;text-align:center"><div style="font-size:24px;font-weight:700;color:#52c41a">' + correct + '</div><div style="font-size:11px;color:#999">正确</div></div>' +
          '<div style="width:1px;background:#eee;height:32px"></div>' +
          '<div style="flex:1;text-align:center"><div style="font-size:24px;font-weight:700;color:#ff4d4f">' + wrong + '</div><div style="font-size:11px;color:#999">错误</div></div>' +
          '<div style="width:1px;background:#eee;height:32px"></div>' +
          '<div style="flex:1;text-align:center"><div style="font-size:24px;font-weight:700;color:#faad14">' + skipped + '</div><div style="font-size:11px;color:#999">未答</div></div>' +
          '<div style="width:1px;background:#eee;height:32px"></div>' +
          '<div style="flex:1;text-align:center"><div style="font-size:24px;font-weight:700;color:#6c63ff">' + total + '</div><div style="font-size:11px;color:#999">总题数</div></div>' +
        '</div>' +
      '</div>' +
      primaryBtn +
      '<button class="btn btn-secondary nav-back-btn" style="width:100%" onclick="backToKetCategory()" type="button" aria-label="返回分类">← ' + (window._ketQuizReturnView === 'toefl' ? '返回' : ketCategoryBackLabel()) + '</button>' +
      '</div>';
    if (!noAnswer) Celebrate.result(accuracy);  // 仅实际作答才播结算音乐；全跳过不触发
  }

  function backToKetCategory() {
    try { extFeatureRestore(); } catch (e) {}
    const ret = window._ketQuizReturnView || 'ket';
    currentView = ret;
    document.querySelectorAll('.view').forEach(function (v) { v.classList.remove('active'); });
    document.getElementById('view-' + ret).classList.add('active');
    document.getElementById('topbar-title').textContent = ret === 'toefl' ? '🎓 小托福' : ketCategoryTitle();
    updateBottomNav(ret);  // 返回时同步底部导航高亮（KET / 小托福）
    document.getElementById('grade-display').style.display = 'none';
    if (ret === 'toefl') {
      if (typeof toeflPlanActive !== 'undefined' && toeflPlanActive) {
        if (typeof renderToeflPlanDay === 'function') renderToeflPlanDay();
      } else {
        document.getElementById('toefl-category-list').style.display = 'none';
        document.getElementById('toefl-content-area').style.display = 'block';
      }
    } else {
      document.getElementById('ket-category-list').style.display = 'none';
      document.getElementById('ket-content-area').style.display = 'block';
    }
  }

  // ========== 小托福（TOEFL Junior）词汇模块 ==========
  // 基于认知负荷/脚手架/发展心理学设计：四大类分组 + 三级难度 + 语境例句。
  let toeflCategories = [];
  let toeflCurrentCategory = '';
  let toeflCurrentItems = [];
  let toeflCurrentPage = 1;
  let toeflItemsPerPage = 10;

  // 难度标签配色：基础=绿、进阶=橙、冲刺=红（脚手架理论：可见的递进阶梯）
  const TOEFL_LEVEL_STYLE = {
    '基础': { bg: '#eaf3de', color: '#3b6d11', label: '基础' },
    '进阶': { bg: '#faeeda', color: '#854f0b', label: '进阶' },
    '冲刺': { bg: '#fcebeb', color: '#a32d2d', label: '冲刺' }
  };
  function toeflLevelBadge(level) {
    const s = TOEFL_LEVEL_STYLE[level] || TOEFL_LEVEL_STYLE['基础'];
    return '<span style="background:' + s.bg + ';color:' + s.color + ';padding:2px 8px;border-radius:10px;font-size:12px;font-weight:500">' + s.label + '</span>';
  }

  async function loadToeflCategories() {
    try {
      const data = await apiGET('/api/toefl/categories');
      toeflCategories = data.categories || [];
      const container = document.getElementById('toefl-category-list');
      container.innerHTML = '';
      // 40天核心词汇计划入口（每天作为一页浏览）
      const planCard = document.createElement('div');
      planCard.className = 'module-card';
      planCard.style.gridColumn = '1 / -1';
      planCard.style.background = 'linear-gradient(135deg,#eef2ff,#faf5ff)';
      planCard.innerHTML = '<div class="module-name">📅 40天核心词汇计划</div>'
        + '<div class="module-count">第一阶段基础词 · 第二阶段进阶词 · 共 40 天 400 词</div>';
      planCard.onclick = () => openToeflPlan();
      container.appendChild(planCard);
      if (toeflCategories.length === 0) return;
      toeflCategories.forEach(cat => {
        const card = document.createElement('div');
        card.className = 'module-card';
        card.innerHTML = `
          <div class="module-name">${cat.category}</div>
          <div class="module-count">${cat.count} 词</div>
        `;
        card.onclick = () => openToeflCategory(cat.category);
        container.appendChild(card);
      });
      restoreToeflView();
    } catch (e) {
      console.error('加载小托福分类失败:', e);
      toast('加载失败，请检查数据');
    }
  }

  function restoreToeflView() {
    if (typeof toeflPlanActive !== 'undefined' && toeflPlanActive) {
      // 计划模式下重新进入小托福视图：恢复到计划页当前天
      if (typeof renderToeflPlanDay === 'function' && typeof toeflPlanDays !== 'undefined' && toeflPlanDays.length) {
        renderToeflPlanDay();
      } else if (typeof showToeflPlanView === 'function') {
        showToeflPlanView();
      }
      return;
    }
    const catList = document.getElementById('toefl-category-list');
    const contentArea = document.getElementById('toefl-content-area');
    if (toeflCurrentCategory && contentArea) {
      if (catList) catList.style.display = 'none';
      contentArea.style.display = 'block';
    } else {
      if (catList) catList.style.display = 'grid';
      if (contentArea) contentArea.style.display = 'none';
    }
  }

  async function openToeflCategory(category) {
    try {
      const container = document.getElementById('toefl-content-list');
      const titleEl = document.getElementById('toefl-content-title');
      toeflCurrentCategory = category;
      toeflCurrentPage = 1;

      document.getElementById('toefl-category-list').style.display = 'none';
      document.getElementById('toefl-content-area').style.display = 'block';

      const data = await apiGET('/api/toefl/words?category=' + encodeURIComponent(category));
      toeflCurrentItems = data.words || [];
      titleEl.textContent = '🎓 ' + category;

      // 难度分级提示（脚手架理论：让学生看到自己处在哪一级台阶）
      const tipEl = document.getElementById('toefl-level-tip');
      const levels = {};
      toeflCurrentItems.forEach(w => { levels[w.level] = (levels[w.level] || 0) + 1; });
      const lvNames = ['基础', '进阶', '冲刺'];
      const tipParts = lvNames.filter(l => levels[l]).map(l => {
        const s = TOEFL_LEVEL_STYLE[l];
        return '<span style="background:' + s.bg + ';color:' + s.color + ';padding:2px 8px;border-radius:6px">' + l + ' ' + (levels[l] || 0) + ' 词</span>';
      });
      if (tipParts.length) {
        tipEl.style.display = 'block';
        tipEl.innerHTML = '📶 本类难度：' + tipParts.join(' ');
      } else {
        tipEl.style.display = 'none';
      }

      renderToeflCurrentPage();

      // 测验 + 消消乐 + 随手拼 入口（复用通用组件）
      const qe = document.getElementById('toefl-quiz-entry');
      qe.style.display = 'block';
      qe.innerHTML =
      '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">' +
        '<button class="btn btn-primary ext-feature-btn" data-extkey="choice" style="padding:10px 3px;font-size:13px;border-radius:10px;line-height:1.2;background:linear-gradient(135deg,#4f9fff,#6c63ff)" onclick="extFeatureGo(\'toefl\',\'choice\')">🎯 单词学习</button>' +
        '<button class="btn btn-primary ext-feature-btn" data-extkey="quiz" style="padding:10px 3px;font-size:13px;border-radius:10px;line-height:1.2;" onclick="extFeatureGo(\'toefl\',\'quiz\')">🏆 词汇测验</button>' +
        '<button class="btn btn-primary ext-feature-btn" data-extkey="pk" style="padding:10px 3px;font-size:13px;border-radius:10px;line-height:1.2;background:linear-gradient(135deg,#a55eea,#8854d0)" onclick="extFeatureGo(\'toefl\',\'pk\')">⚔️ 单词PK</button>' +
        '<button class="btn btn-primary ext-feature-btn" data-extkey="challenge" style="padding:8px 2px;border:none;border-radius:10px;background:linear-gradient(100deg,#3b9dff 0%,#5b7fff 42%,#a55eea 58%,#8b46d4 100%);color:#fff;font-size:12px;font-weight:800;font-family:inherit;cursor:pointer;box-shadow:0 4px 12px rgba(120,90,220,.3)" onclick="extFeatureGo(\'toefl\',\'challenge\')"><span style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px"><span style="display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:50%;background:#fff;color:#7a4bd0;font-size:11px;font-weight:900;font-style:italic">VS</span><span>同步挑战</span></span></button>' +
        '<button class="btn btn-primary ext-feature-btn" data-extkey="match" style="padding:10px 3px;font-size:13px;border-radius:10px;line-height:1.2;background:linear-gradient(135deg,#ff9f43,#ff6b9d)" onclick="extFeatureGo(\'toefl\',\'match\')">🎴 消消乐</button>' +
        '<button class="btn btn-primary ext-feature-btn" data-extkey="doodle" style="padding:10px 3px;font-size:13px;border-radius:10px;line-height:1.2;background:linear-gradient(135deg,#ffb347,#ff8a3d)" onclick="extFeatureGo(\'toefl\',\'doodle\')">✍️ 随手拼</button>' +
        '<button class="btn btn-primary ext-feature-btn" data-extkey="spell" style="padding:10px 3px;font-size:13px;border-radius:10px;line-height:1.2;background:linear-gradient(135deg,#26de81,#20bf6b)" onclick="extFeatureGo(\'toefl\',\'spell\')">🔤 单词拼写</button>' +
        '<button class="btn btn-primary ext-feature-btn" data-extkey="reading" id="toefl-reading-btn" style="grid-column:1 / -1;padding:10px 3px;font-size:13px;border-radius:10px;line-height:1.2;background:linear-gradient(135deg,#ffd666,#ffa940);color:#7a5c00" onclick="extFeatureGo(\'toefl\',\'reading\')">📖 短文阅读</button>'
      '</div>';
    } catch (e) {
      console.error('加载小托福词汇失败:', e);
      toast('加载失败');
    }
  }

  function backToToeflCategories() {
    try { extFeatureRestore(); } catch (e) {}
    if (typeof toeflPlanActive !== 'undefined' && toeflPlanActive) {
      // 40天计划发起的学习/测验：返回计划页当天，而非分类列表
      if (typeof Match !== 'undefined' && Match.exit) Match.exit();
      if (typeof Doodle !== 'undefined' && Doodle.scope && Doodle.scope.type !== 'unit') Doodle.exit();
      if (typeof Spell !== 'undefined' && Spell.scope) Spell.exit();
      if (typeof renderToeflPlanDay === 'function') renderToeflPlanDay();
      return;
    }
    toeflCurrentCategory = '';
    if (typeof Match !== 'undefined' && Match.exit) Match.exit();
    if (typeof Doodle !== 'undefined' && Doodle.scope && Doodle.scope.type !== 'unit') Doodle.exit();
    document.getElementById('toefl-category-list').style.display = 'grid';
    document.getElementById('toefl-content-area').style.display = 'none';
    const qe = document.getElementById('toefl-quiz-entry');
    if (qe) qe.style.display = 'none';
  }

  function renderToeflCurrentPage() {
    const container = document.getElementById('toefl-content-list');
    const start = (toeflCurrentPage - 1) * toeflItemsPerPage;
    const end = start + toeflItemsPerPage;
    const pageItems = toeflCurrentItems.slice(start, end);
    if (pageItems.length === 0) {
      container.innerHTML = '<div style="text-align:center;color:#999;padding:30px">本类暂无词汇</div>';
      return;
    }
    container.innerHTML = pageItems.map((w, i) => `
      <div class="word-detail-card" style="margin-bottom:12px;padding:16px;background:white;border-radius:12px;border-bottom:1px solid rgba(0,0,0,0.5);box-shadow:0 2px 6px rgba(0,0,0,0.10)">
        <div style="display:flex;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:6px">
          <span style="background:#f0f4ff;color:#4f9fff;padding:4px 12px;border-radius:20px;font-size:14px">${start + i + 1}</span>
          <span style="font-size:20px;font-weight:600;color:#333">${w.word}</span>
          ${toeflLevelBadge(w.level)}
          <span style="display:inline-flex;gap:6px;margin-left:auto;flex-shrink:0">
            <button class="speak-btn" onclick="speakWord('${esc(w.word)}')" style="margin:0;padding:6px 14px;font-size:13px">🔊 朗读</button>
            <button class="ra-btn" onclick="raToggleKet(this, '${esc(w.word)}')" style="margin:0;padding:6px 14px;font-size:13px;background:#fff0f5;color:#ff6b9d;border:1px solid #ff6b9d;border-radius:6px;cursor:pointer">🎤 跟读</button>
          </span>
        </div>
        ${w.phonetic ? '<div style="font-size:13px;color:#888;font-style:italic;margin-bottom:4px">' + w.phonetic + '</div>' : ''}
        <div style="font-size:14px;color:#666;margin-bottom:6px">${w.chinese}</div>
        ${w.example ? `
        <div style="display:flex;align-items:center;gap:8px;margin-top:6px;flex-wrap:wrap;background:#fafafa;border-radius:8px;padding:8px 10px">
          <span style="font-size:13px;color:#999;font-style:italic;flex:1;line-height:1.5;min-width:0">例：${w.example}</span>
          <div style="display:flex;align-items:center;gap:6px;flex-shrink:0">
            <button class="speak-btn" onclick="speakWord('${esc(w.example)}')" style="margin:0;padding:4px 10px;font-size:12px">🔊 例句</button>
            <button class="ra-btn" onclick="raToggleKet(this, '${esc(w.example)}')" style="margin:0;padding:4px 10px;font-size:12px;background:#fff0f5;color:#ff6b9d;border:1px solid #ff6b9d;border-radius:6px;cursor:pointer">🎤 跟读</button>
          </div>
        </div>` : ''}
      </div>
    `).join('');
  }

  // 小托福测验：复用 KET 测验视图与逻辑，只换词表来源
  function startToeflQuiz() {
    const src = (toeflCurrentItems || []).map(function (w, i) {
      return { en: w.word, zh: w.chinese, id: (w.id != null ? w.id : ('mw' + i + '_' + w.word)) };
    });
    if (src.length === 0) { toast('本类还没有可测的词汇'); try { extFeatureRestore(); } catch (e) {} return; }
    startKetQuiz('word', src, 'toefl');
  }

  // 小托福消消乐：复用 Match 组件
  function startToeflMatch() {
    const words = toMatchWords(toeflCurrentItems);
    if (words.length < 2) { toast('本类内容太少，玩不了消消乐'); try { extFeatureRestore(); } catch (e) {} return; }
    Match.exit();
    Match.scope = {
      type: 'toefl',
      words: words,
      key: 'toefl_' + (toeflCurrentCategory || ''),
      mount: document.getElementById('toefl-match-area'),
      unitLabel: '本类'
    };
    Match.hideSiblings(['toefl-content-list', 'toefl-quiz-entry']);
    Match.start({});
    if (window.scrollTo) window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // 小托福随手拼：复用 Doodle 组件
  function startToeflDoodle() {
    const words = toMatchWords(toeflCurrentItems);
    if (!words.length) { toast('本类还没有可练的单词'); try { extFeatureRestore(); } catch (e) {} return; }
    Doodle.exit();
    if (typeof Match !== 'undefined' && Match.exit) Match.exit();
    Doodle.start({
      type: 'toefl',
      label: '本类',
      key: 'toefl_' + (toeflCurrentCategory || ''),
      mountId: 'toefl-doodle-area',
      backLabel: '返回词汇列表',
      words: words,
      hide: ['toefl-content-list', 'toefl-quiz-entry']
    });
    if (window.scrollTo) window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // ========== 小托福 40天核心词汇计划 ==========
  // 每天作为一个「页」浏览，词汇练习复用课文选择的通用组件与 KET 测验/消消乐/随手拼。
  var toeflPlanData = null;      // 缓存整份计划 {title, stages}
  var toeflPlanDays = [];        // 扁平化后的 40 天 [{stage, day, title, words}]
  var toeflPlanDayIdx = 0;       // 当前天索引
  var toeflPlanActive = false;   // 是否处于计划浏览（含其发起的练习）

  // 计划页显示状态：隐藏分类列表与分类内容区，显示计划区
  // 天数转中文：1→一, 12→十二, 40→四十（40天计划足够覆盖）
  function toCnDay(n) {
    n = parseInt(n, 10) || 0;
    var d = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
    if (n < 10) return d[n];
    if (n < 20) return '十' + (n % 10 ? d[n % 10] : '');
    return d[Math.floor(n / 10)] + '十' + (n % 10 ? d[n % 10] : '');
  }

  function showToeflPlanView() {
    var cat = document.getElementById('toefl-category-list');
    var content = document.getElementById('toefl-content-area');
    var plan = document.getElementById('toefl-plan-area');
    if (cat) cat.style.display = 'none';
    if (content) content.style.display = 'none';
    if (plan) plan.style.display = 'block';
  }

  function toeflPlanFlat() {
    var out = [];
    (toeflPlanData && toeflPlanData.stages || []).forEach(function (st) {
      (st.days || []).forEach(function (d) {
        out.push({ stage: st.name, stageRange: st.range, day: d.day, title: d.title, words: d.words || [], passage: d.passage || null });
      });
    });
    return out;
  }

  // 把当天词汇在短文中高亮（按词干匹配词形变化，长词优先，过滤过短虚词）
  function toeflPlanHighlight(text, words) {
    if (!text) return '';
    var stems = [];
    (words || []).forEach(function (w) {
      String(w.word || '').toLowerCase().split(/\s+/).forEach(function (part) {
        part = part.replace(/[^a-z-]/g, '');
        if (part.length < 3) return;  // 过滤 in/for/as 等虚词，避免满屏高亮
        var stem = part.replace(/(ies|ing|ed|es|s)$/, '');
        if (stem.length < 3) stem = part;
        if (stems.indexOf(stem) < 0) stems.push(stem);
      });
    });
    stems.sort(function (a, b) { return b.length - a.length; });
    return String(text).replace(/([A-Za-z][A-Za-z'-]*)/g, function (m) {
      var low = m.toLowerCase();
      for (var i = 0; i < stems.length; i++) {
        var st = stems[i];
        if (low === st || (low.indexOf(st) === 0 && low.length - st.length <= 3)) {
          return '<strong style="color:#c0392b;background:#fff3cd;padding:0 2px;border-radius:3px">' + m + '</strong>';
        }
      }
      return m;
    });
  }

  function toeflPlanSpeakPassage() {
    try { LessonReader.toggle(); } catch (e) {}
  }

  function toeflPlanRepeatSentence() {
    try { LessonReader.repeatCurrentSentence(); } catch (e) {}
  }

  function toeflPlanToggleZh() {
    var zh = document.getElementById('toefl-plan-passage-zh');
    var btn = document.getElementById('toefl-plan-zh-toggle');
    if (!zh) return;
    var showing = zh.style.display !== 'none';
    zh.style.display = showing ? 'none' : 'block';
    if (btn) btn.textContent = showing ? '显示中文翻译 ▾' : '隐藏中文翻译 ▴';
  }

  async function openToeflPlan() {
    try {
      if (!toeflPlanData) toeflPlanData = await apiGET('/api/toefl/plan');
      toeflPlanDays = toeflPlanFlat();
      if (!toeflPlanDays.length) { toast('40天计划暂无内容'); return; }
      toeflPlanActive = true;
      toeflPlanDayIdx = 0;
      showToeflPlanView();
      renderToeflPlanDay();
      if (window.scrollTo) window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      console.error('加载40天计划失败:', e);
      toast('40天计划加载失败');
    }
  }

  function exitToeflPlan() {
    try { LessonReader.stop(); } catch (e) {}
    try { extFeatureRestore(); } catch (e) {}
    toeflPlanActive = false;
    try { if (typeof Match !== 'undefined' && Match.exit) Match.exit(); } catch (e) {}
    try { if (typeof Doodle !== 'undefined' && Doodle.exit) Doodle.exit(); } catch (e) {}
    try { if (typeof Spell !== 'undefined' && Spell.exit) Spell.exit(); } catch (e) {}
    var plan = document.getElementById('toefl-plan-area');
    if (plan) plan.style.display = 'none';
    toeflCurrentCategory = '';
    toeflCurrentItems = [];
    restoreToeflView();
    if (typeof syncToeflPlanBackLabel === 'function') syncToeflPlanBackLabel();
  }

  function renderToeflPlanDay() {
    if (!toeflPlanDays.length) return;
    var d = toeflPlanDays[toeflPlanDayIdx];
    // 灌入既有变量，让 startToeflLearn / startToeflQuiz 等原样复用
    toeflCurrentItems = d.words;
    toeflCurrentCategory = '40天计划 Day' + d.day + ' ' + d.title;
    showToeflPlanView();
    if (typeof syncToeflPlanBackLabel === 'function') syncToeflPlanBackLabel();

    var total = toeflPlanDays.length;
    document.getElementById('toefl-plan-header').innerHTML =
      '<div style="font-size:16px;font-weight:700;color:#6c63ff">📅 ' + (toeflPlanData.title || '40天核心词汇计划') + '</div>'
      + '<div style="font-size:13px;color:#999;margin-top:2px">' + d.stage + '（' + d.stageRange + '）</div>'
      + '<div style="font-size:20px;font-weight:700;margin-top:8px">Day ' + d.day + ' · ' + d.title + '</div>'
      + '<div style="font-size:13px;color:#888;margin-top:2px">第 ' + (toeflPlanDayIdx + 1) + ' / ' + total + ' 天 · 本页 ' + d.words.length + ' 词</div>';

    var prevDay = toeflPlanDayIdx > 0 ? toeflPlanDays[toeflPlanDayIdx - 1] : null;
    var nextDay = toeflPlanDayIdx < total - 1 ? toeflPlanDays[toeflPlanDayIdx + 1] : null;
    var prevDayBtn = prevDay
      ? '<button class="btn btn-secondary btn-sm" style="flex:1" onclick="toeflPlanGo(-1)">← Day' + prevDay.day + '</button>'
      : '<span style="flex:1"></span>';
    var nextDayBtn = nextDay
      ? '<button class="btn btn-secondary btn-sm" style="flex:1" onclick="toeflPlanGo(1)">Day' + nextDay.day + ' →</button>'
      : '<span style="flex:1"></span>';
    document.getElementById('toefl-plan-nav').innerHTML =
      prevDayBtn
      + '<span style="font-size:13px;color:#999;padding:0 6px">Day' + d.day + '</span>'
      + nextDayBtn;

    document.getElementById('toefl-plan-entry').innerHTML =
      '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">' +
        '<button class="btn btn-primary ext-feature-btn" data-extkey="choice" style="padding:10px 3px;font-size:13px;border-radius:10px;line-height:1.2;background:linear-gradient(135deg,#4f9fff,#6c63ff)" onclick="extFeatureGo(\'toefl-plan\',\'choice\')">🎯 单词学习</button>' +
        '<button class="btn btn-primary ext-feature-btn" data-extkey="quiz" style="padding:10px 3px;font-size:13px;border-radius:10px;line-height:1.2;" onclick="extFeatureGo(\'toefl-plan\',\'quiz\')">🏆 词汇测验</button>' +
        '<button class="btn btn-primary ext-feature-btn" data-extkey="pk" style="padding:10px 3px;font-size:13px;border-radius:10px;line-height:1.2;background:linear-gradient(135deg,#a55eea,#8854d0)" onclick="extFeatureGo(\'toefl-plan\',\'pk\')">⚔️ 单词PK</button>' +
        '<button class="btn btn-primary ext-feature-btn" data-extkey="challenge" style="padding:8px 2px;border:none;border-radius:10px;background:linear-gradient(100deg,#3b9dff 0%,#5b7fff 42%,#a55eea 58%,#8b46d4 100%);color:#fff;font-size:12px;font-weight:800;font-family:inherit;cursor:pointer;box-shadow:0 4px 12px rgba(120,90,220,.3)" onclick="extFeatureGo(\'toefl-plan\',\'challenge\')"><span style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px"><span style="display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:50%;background:#fff;color:#7a4bd0;font-size:11px;font-weight:900;font-style:italic">VS</span><span>同步挑战</span></span></button>' +
        '<button class="btn btn-primary ext-feature-btn" data-extkey="match" style="padding:10px 3px;font-size:13px;border-radius:10px;line-height:1.2;background:linear-gradient(135deg,#ff9f43,#ff6b9d)" onclick="extFeatureGo(\'toefl-plan\',\'match\')">🎴 消消乐</button>' +
        '<button class="btn btn-primary ext-feature-btn" data-extkey="doodle" style="padding:10px 3px;font-size:13px;border-radius:10px;line-height:1.2;background:linear-gradient(135deg,#ffb347,#ff8a3d)" onclick="extFeatureGo(\'toefl-plan\',\'doodle\')">✍️ 随手拼</button>' +
        '<button class="btn btn-primary ext-feature-btn" data-extkey="spell" style="padding:10px 3px;font-size:13px;border-radius:10px;line-height:1.2;background:linear-gradient(135deg,#26de81,#20bf6b)" onclick="extFeatureGo(\'toefl-plan\',\'spell\')">🔤 单词拼写</button>'
      '</div>';

    // 预读短文：把当天词汇放进短文中，先读短文再学单词
    var passageArea = document.getElementById('toefl-plan-passage');
    if (passageArea) {
      if (d.passage && d.passage.en) {
        // 整段布局保持不变（不拆句）：仅把词拆成 .lr-w 供朗读时词级跟随高亮；
        // 当天词汇仍静态高亮；句级紫色卡片由 CSS 针对本容器抑制，视觉与改动前一致。
        var planStems = buildCategoryStems(d.words);
        passageArea.innerHTML =
          '<div style="background:linear-gradient(135deg,#fffaf0,#fff6e8);border:1px solid #ffe3b8;border-radius:14px;padding:16px;margin-bottom:14px">'
          + '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px">'
            + '<div style="display:flex;align-items:center;gap:6px;font-size:15px;font-weight:700;color:#b8860b">📖 预读短文 <span style="font-size:11px;font-weight:400;color:#c9a355">（加粗词为当天词汇，朗读时逐词高亮）</span></div>'
            + '<button id="toefl-plan-full-speak-btn" class="speak-btn" onclick="toeflPlanSpeakPassage()" style="padding:6px 14px;font-size:13px">🔊 朗读全文</button>'
            + '<button id="toefl-plan-repeat-sentence-btn" class="speak-btn" onclick="toeflPlanRepeatSentence()" style="display:none;padding:6px 14px;font-size:13px;margin-left:6px">↻ 重听本句</button>'
          + '</div>'
          + '<div id="toefl-plan-passage-en" class="lr-line" style="font-size:15px;line-height:1.9;color:#3a2f1a">' + lrWordsHtml(d.passage.en, planStems) + '</div>'
          + '<button id="toefl-plan-zh-toggle" class="btn btn-secondary btn-sm" onclick="toeflPlanToggleZh()" style="margin-top:10px;font-size:12px">显示中文翻译 ▾</button>'
          + '<div id="toefl-plan-passage-zh" style="display:none;margin-top:10px;padding-top:10px;border-top:1px dashed #f0d9a8;font-size:14px;line-height:1.8;color:#7a6240">'
            + (d.passage.zh || '')
          + '</div>'
        + '</div>';
        // 整段作为一行绑定 LessonReader：不显示悬浮控制条，仅在全文按钮旁显示「重听本句」
        LessonReader.bind([{ en: d.passage.en }], {
          sentenceFocus: true,
          scope: 'toefl-plan-passage',
          main: 'toefl-plan-full-speak-btn',
          repeatSentence: 'toefl-plan-repeat-sentence-btn',
          label: '🔊 朗读全文'
        });
      } else {
        try { LessonReader.stop(); } catch (e) {}
        passageArea.innerHTML = '';
      }
    }

    document.getElementById('toefl-plan-words').innerHTML = d.words.map(function (w, i) {
      return '<div class="word-detail-card" style="margin-bottom:12px;padding:16px;background:white;border-radius:12px;border-bottom:1px solid rgba(0,0,0,0.5);box-shadow:0 2px 6px rgba(0,0,0,0.10)">'
        + '<div style="display:flex;align-items:center;flex-wrap:wrap;gap:6px">'
          + '<span style="background:#f0f4ff;color:#4f9fff;padding:4px 12px;border-radius:20px;font-size:14px">' + (i + 1) + '</span>'
          + '<span style="font-size:20px;font-weight:600;color:#333">' + w.word + '</span>'
          + toeflLevelBadge(w.level)
          + '<span style="display:inline-flex;gap:6px;margin-left:auto;flex-shrink:0">'
          + '<button class="speak-btn" onclick="speakWord(\'' + esc(w.word) + '\')" style="margin:0;padding:6px 14px;font-size:13px">🔊 朗读</button>'
          + '<button class="ra-btn" onclick="raToggleKet(this, \'' + esc(w.word) + '\')" style="margin:0;padding:6px 14px;font-size:13px;background:#fff0f5;color:#ff6b9d;border:1px solid #ff6b9d;border-radius:6px;cursor:pointer">🎤 跟读</button>'
          + '</span>'
        + '</div>'
        + '<div style="font-size:14px;color:#666;margin-top:6px">' + w.chinese + '</div>'
      + '</div>';
    }).join('');
  }

  function toeflPlanGo(delta) {
    var next = toeflPlanDayIdx + delta;
    if (next < 0 || next >= toeflPlanDays.length) return;
    // 切天保留当前就地 tab：记录 key，用新一天词表重新进入，不回默认首页
    var keepKey = (typeof EXT_FEATURE !== 'undefined' && EXT_FEATURE.active && EXT_FEATURE.module === 'toefl-plan')
      ? EXT_FEATURE.key : null;
    try { extFeatureRestore(); } catch (e) {}
    toeflPlanDayIdx = next;
    renderToeflPlanDay();
    if (keepKey) {
      try { extFeatureGo('toefl-plan', keepKey); } catch (e) {}
    }
    if (window.scrollTo) window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // 计划页消消乐：复用 Match，挂载到计划区，隐藏当天内容
  function startToeflPlanMatch() {
    var words = toMatchWords(toeflCurrentItems);
    if (words.length < 2) { toast('本天单词太少，玩不了消消乐'); try { extFeatureRestore(); } catch (e) {} return; }
    Match.exit();
    Match.scope = {
      type: 'toefl-plan', words: words,
      key: 'toefl_' + toeflCurrentCategory,
      mount: document.getElementById('toefl-plan-match-area'),
      unitLabel: 'Day' + toeflPlanDays[toeflPlanDayIdx].day
    };
    Match.hideSiblings(['toefl-plan-passage', 'toefl-plan-words']);
    Match.start({});
    if (typeof syncToeflPlanBackLabel === 'function') syncToeflPlanBackLabel();
    if (window.scrollTo) window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // 计划页随手拼：复用 Doodle，挂载到计划区
  function startToeflPlanDoodle() {
    var words = toMatchWords(toeflCurrentItems);
    if (!words.length) { toast('本天还没有可练的单词'); try { extFeatureRestore(); } catch (e) {} return; }
    Doodle.exit();
    if (typeof Match !== 'undefined' && Match.exit) Match.exit();
    Doodle.start({
      type: 'toefl-plan', label: 'Day' + toeflPlanDays[toeflPlanDayIdx].day,
      key: 'toefl_' + toeflCurrentCategory,
      mountId: 'toefl-plan-doodle-area',
      backLabel: '返回本天',
      words: words,
      hide: ['toefl-plan-passage', 'toefl-plan-words']
    });
    if (typeof syncToeflPlanBackLabel === 'function') syncToeflPlanBackLabel();
    if (window.scrollTo) window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // ---- 小托福：单词拼写（本类词汇） ----
  function startToeflSpell() {
    const words = toMatchWords(toeflCurrentItems);
    if (!words.length) { toast('本类还没有可拼写的单词'); try { extFeatureRestore(); } catch (e) {} return; }
    if (typeof Match !== 'undefined' && Match.exit) Match.exit();
    if (typeof Doodle !== 'undefined' && Doodle.scope) Doodle.exit();
    Spell.start({
      type: 'toefl',
      label: '本类',
      key: 'toefl_' + (toeflCurrentCategory || ''),
      mountId: 'toefl-spell-area',
      backLabel: '返回词汇列表',
      words: words,
      hide: ['toefl-content-list', 'toefl-quiz-entry']
    });
    if (window.scrollTo) window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // ---- 40天计划：单词拼写（当天词汇） ----
  function startToeflPlanSpell() {
    var words = toMatchWords(toeflCurrentItems);
    if (!words.length) { toast('本天还没有可拼写的单词'); try { extFeatureRestore(); } catch (e) {} return; }
    if (typeof Match !== 'undefined' && Match.exit) Match.exit();
    if (typeof Doodle !== 'undefined' && Doodle.scope) Doodle.exit();
    var day = (toeflPlanDays && toeflPlanDays[toeflPlanDayIdx]) ? ('Day' + toeflPlanDays[toeflPlanDayIdx].day) : '本天';
    Spell.start({
      type: 'toefl-plan',
      label: day,
      key: 'toefl_' + (toeflCurrentCategory || ''),
      mountId: 'toefl-plan-spell-area',
      backLabel: '返回本天',
      words: words,
      hide: ['toefl-plan-passage', 'toefl-plan-words']
    });
    if (typeof syncToeflPlanBackLabel === 'function') syncToeflPlanBackLabel();
    if (window.scrollTo) window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // ========== 启动 ==========
  // 默认显示年级选择页
  document.getElementById('grade-display').style.display = 'none';
  loadGrades();

  // 朋友打开「比分链接」（?pkres=）时展示双方比分对比；打开「挑战链接」（?pk=）时进入应战
  (function autoEnterPkChallenge() {
    try {
      var qs = new URLSearchParams(location.search);
      var resCode = qs.get('pkres');
      if (resCode) {
        var rp = pkDecode(resCode);
        if (!rp || rp.v !== 1 || typeof rp.s !== 'number') { toast('比分链接无效或已损坏'); return; }
        window._pkChallengeActive = true;
        try { history.replaceState(null, '', location.pathname); } catch (e) {}
        setTimeout(function () { PK.showResultCompare(rp); }, 120);
        return;
      }
      var code = qs.get('pk');
      if (!code) return;
      var p = pkDecode(code);
      if (!p || p.v !== 2 || !p.queue || p.queue.length < 2) { toast('挑战码无效或已损坏'); return; }
      window._pkChallengeActive = true;
      // 清掉地址栏里的长参数，避免刷新重复进入
      try { history.replaceState(null, '', location.pathname); } catch (e) {}
      setTimeout(function () { PK.acceptChallenge(p); }, 120);
    } catch (e) {}
  })();

  // 从「单词消消乐」等页面带 ?grade= 返回时，自动进入该年级首页（有挑战码时让位给应战）
  (function autoEnterGradeFromUrl() {
    try {
      if (window._pkChallengeActive) return;
      var g = new URLSearchParams(location.search).get('grade');
      if (g && ['三年级', '四年级', '五年级', '六年级', '七年级', '八年级'].indexOf(g) >= 0) {
        setTimeout(function () { openGrade(g); }, 80);
      }
    } catch (e) {}
  })();

  // 初始化积分显示与顶栏头像（装备形象在刷新后仍保持）
  updatePointsDisplay();
  updateTopAvatar();

  // 预取应用版本号：页面加载即拉取，进入设置页时直接同步展示，避免版本号跳变
  loadAppVersion();

  // 初始化大字模式（语音引导已移除）
  applyBigFont();


  // ========== WorkBuddy 云同步（手机号登录 + 学习数据安全上云）==========
  const CloudSync = (function () {
    const PUB = {
      endpoint: 'https://english-learning-ket.app.workbuddy.host',
      oauthRelayBaseUrl: 'https://www.workbuddy.cn/v2/as/genie-baas/oauth',
      publishableKey: 'wbpk_pzQ50aHYMA23knTYBxYXG7_cH3jWHSKVbHU96reC3JxHgJEDoXMTkQC'
    };
    const CLOUD_HOME = 'https://english-learning-ket.app.workbuddy.host/?sharecode=ECJMTYB3H4';
    const LOCAL_DEV_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;
    const GLOBAL_KEYS = ['tts_engine', 'en_voice', 'zh_voice', 'speech_rate', 'big_font'];
    const META_KEY = 'cloudsync_meta_' + USER_ID;   // 同步指纹，不在 _syncKeys 收集范围
    const OTP_TTL_MS = 5 * 60 * 1000;               // 验证码有效期 5 分钟
    const RESEND_COOLDOWN_MS = 60 * 1000;           // 重发冷却 60 秒
    let cloud = null;
    let session = null;
    let pendingOtp = null;
    let otpTimer = null;
    let resendUntil = 0;                            // 重发冷却截止时间戳
    let resendTimer = null;
    let syncing = false;
    let autoTimer = null;

    function sdkReady() {
      if (cloud) return true;
      if (window.__cloudSdkFailed || !window.WorkBuddyCloud || !window.WorkBuddyCloud.createWorkBuddyCloud) return false;
      cloud = window.WorkBuddyCloud.createWorkBuddyCloud({
        endpoint: PUB.endpoint,
        oauthRelayBaseUrl: PUB.oauthRelayBaseUrl,
        publishableKey: PUB.publishableKey
      });
      return true;
    }
    // 云服务器只允许应用自身发布域名发起请求；GitHub Pages 跨域预检会被 403 拒绝。
    // 本地开发/自动化测试放行，避免 mock 场景被误拦截。
    function cloudLoginAllowed() {
      return LOCAL_DEV_ORIGIN.test(location.origin) ||
             location.origin === 'https://english-learning-ket.app.workbuddy.host';
    }
    function toLogical(k) {
      const suf = '_' + USER_ID;
      return k.indexOf(suf) >= 0 && k.slice(-suf.length) === suf ? k.slice(0, -suf.length) : k;
    }
    function toLocal(logical) {
      return GLOBAL_KEYS.indexOf(logical) >= 0 ? logical : logical + '_' + USER_ID;
    }
    function collectLocal() {
      const out = {};
      _syncKeys().forEach(function (k) { out[toLogical(k)] = localStorage.getItem(k); });
      return out;
    }
    function applyRemote(data) {
      if (!data || typeof data !== 'object') return 0;
      let n = 0;
      Object.keys(data).forEach(function (logical) {
        if (data[logical] == null) return;
        localStorage.setItem(toLocal(logical), data[logical]);
        n++;
      });
      return n;
    }
    // 数据指纹：按 key 排序后拼接，避免 JSONB 键序差异造成误判
    function hashOf(obj) {
      const keys = Object.keys(obj || {}).sort();
      let s = '';
      for (let i = 0; i < keys.length; i++) {
        s += keys[i] + '=' + (obj[keys[i]] == null ? '' : String(obj[keys[i]])) + '\n';
      }
      let h = 0x811c9dc5;
      for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
      return ('00000000' + (h >>> 0).toString(16)).slice(-8);
    }
    function readMeta() {
      try { return JSON.parse(localStorage.getItem(META_KEY) || '{}') || {}; } catch (e) { return {}; }
    }
    function writeMeta(m) {
      try { localStorage.setItem(META_KEY, JSON.stringify(m)); } catch (e) {}
    }
    function calcLevel(total) {
      const T = [0, 100, 300, 700, 1500, 3000, 6000];
      let lv = 1;
      for (let i = 0; i < T.length; i++) { if (total >= T[i]) lv = i + 1; }
      return lv;
    }
    function maskPhone(p) {
      p = p || '';
      return p.length >= 7 ? p.slice(0, 3) + '****' + p.slice(-4) : p;
    }
    function whoText() {
      const u = (session && session.user) || {};
      return u.phone || u.phoneNumber || u.phone_number ||
             (u.user_metadata && (u.user_metadata.phone || u.user_metadata.phone_number)) ||
             u.email || '已登录用户';
    }
    function updateSyncStatus() {
      const el = document.getElementById('cloud-sync-status');
      if (!el) return;
      const meta = readMeta();
      const t = meta.lastPushAt || meta.lastPullAt;
      const time = t ? new Date(t).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }) : '';
      el.textContent = '✅ 自动同步已开启' + (time ? ' · 上次同步 ' + time : '');
    }
    async function getSession() {
      if (!cloudLoginAllowed() || !sdkReady()) return null;
      const r = await _callCloud(function () { return cloud.auth.getSession(); });
      if (r.error) return null;
      session = r.data || null;
      return session;
    }

    function _isNetErr(msg) {
      return /load failed|failed to fetch|networkerror|network error|timeout|超时|econnreset|err_failed|preflight|options/i.test(String(msg || ''));
    }
    function _friendlyCloudError(err) {
      const msg = String((err && err.message) || err || '');
      if (_isNetErr(msg)) return '网络不稳定，请检查网络后重试';
      // 短信服务商限流：同一手机号 1 分钟只能发 1 条，转成中文提示
      if (/text message per minute|too many.*(sms|message|verification)|rate.?limit|发送(过于|太)频繁|一分钟.*(短信|验证码)|1 text message/i.test(msg)) {
        return '操作太频繁：同一手机号 1 分钟只能发送 1 条验证码，请稍后再试';
      }
      return msg || '云同步失败，请稍后重试';
    }
    // 云端调用统一包装：网络类错误自动重试 1 次，业务错误原样返回。
    async function _callCloud(fn) {
      let last = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const r = await fn();
          if (!r || !r.error) return r || { data: null, error: null };
          last = r.error;
        } catch (e) {
          last = { message: String((e && e.message) || e) };
        }
        const msg = String((last && last.message) || last || '');
        if (!_isNetErr(msg) || attempt === 1) break;
        await new Promise(function (r) { setTimeout(r, 900); });
      }
      return { data: null, error: last };
    }
    // 重发冷却：发送成功或被限流后 60 秒内不可重复获取验证码
    function updateResendButton() {
      const btn = document.querySelector('#cloud-sync-panel button[onclick*="sendCode"]');
      const left = Math.max(0, Math.ceil((resendUntil - Date.now()) / 1000));
      if (left > 0) {
        if (btn) { btn.disabled = true; btn.textContent = left + 's 后重发'; }
        return;
      }
      if (resendTimer) { clearInterval(resendTimer); resendTimer = null; }
      resendUntil = 0;
      if (btn) { btn.disabled = false; btn.textContent = '获取验证码'; }
    }
    function ensureResendTimer() {
      if (resendTimer) return;
      resendTimer = setInterval(updateResendButton, 250);
    }
    function startResendCooldown() {
      resendUntil = Date.now() + RESEND_COOLDOWN_MS;
      updateResendButton();
      ensureResendTimer();
    }
    function clearResendCooldown() {
      if (resendTimer) { clearInterval(resendTimer); resendTimer = null; }
      resendUntil = 0;
    }

    // 验证码有效期提示：剩余秒数实时刷新，到期提示“已过期，请重新获取”
    function startOtpExpireTimer() {
      if (otpTimer) { clearInterval(otpTimer); otpTimer = null; }
      const update = function () {
        const tip = document.getElementById('cloud-expire-tip');
        if (!tip) return;
        if (!pendingOtp) { tip.textContent = ''; if (otpTimer) { clearInterval(otpTimer); otpTimer = null; } return; }
        const left = OTP_TTL_MS - (Date.now() - pendingOtp.sentAt);
        if (left <= 0) {
          tip.textContent = '验证码已过期，请重新获取';
          tip.style.color = '#c0392b';
          if (otpTimer) { clearInterval(otpTimer); otpTimer = null; }
          return;
        }
        tip.style.color = '#999';
        tip.textContent = '验证码 ' + Math.ceil(left / 1000) + ' 秒内有效';
      };
      update();
      otpTimer = setInterval(update, 1000);
    }

    async function sendCode(phone) {
      if (!cloudLoginAllowed()) { toast('云登录请前往 WorkBuddy 站点'); return; }
      if (!sdkReady()) { toast('云同步组件尚未加载，请检查网络'); return; }
      if (!/^1\d{10}$/.test(phone)) { toast('请输入正确的 11 位手机号'); return; }
      if (Date.now() < resendUntil) { updateResendButton(); return; }
      const btn = document.querySelector('#cloud-sync-panel button[onclick*="sendCode"]');
      if (btn && btn.disabled) return;
      if (btn) { btn.disabled = true; btn.textContent = '发送中…'; }
      const sent = await _callCloud(function () { return cloud.auth.sendOtp({ phone: phone }); });
      if (sent.error) {
        // 限流说明服务端 1 分钟内已发过：同样进入 60 秒冷却，避免继续点
        startResendCooldown();
        toast(_friendlyCloudError(sent.error));
        return;
      }
      pendingOtp = { phone: phone, verificationId: sent.data.verificationId, isExistingUser: sent.data.isExistingUser, sentAt: Date.now() };
      startResendCooldown();
      startOtpExpireTimer();
      toast('验证码已发送，' + (OTP_TTL_MS / 60000) + ' 分钟内有效');
    }

    async function login(phone, code) {
      if (!cloudLoginAllowed()) { toast('云登录请前往 WorkBuddy 站点'); return; }
      if (!pendingOtp || pendingOtp.phone !== phone) { toast('请先获取验证码'); return; }
      // 验证码 5 分钟有效期：超时拒绝登录并清除，需重新获取
      if (!pendingOtp.sentAt || Date.now() - pendingOtp.sentAt > OTP_TTL_MS) {
        pendingOtp = null;
        if (otpTimer) { clearInterval(otpTimer); otpTimer = null; }
        const tip = document.getElementById('cloud-expire-tip');
        if (tip) { tip.textContent = '验证码已过期，请重新获取'; tip.style.color = '#c0392b'; }
        toast('验证码已过期，请重新获取');
        return;
      }
      if (!sdkReady()) { toast('云同步组件尚未加载，请检查网络'); return; }
      const r = await _callCloud(function () {
        return cloud.auth.verifyOtp({
          phone: pendingOtp.phone,
          verificationId: pendingOtp.verificationId,
          isExistingUser: pendingOtp.isExistingUser,
          token: code
        });
      });
      if (r.error) { toast(_friendlyCloudError(r.error)); return; }
      pendingOtp = null;
      if (otpTimer) { clearInterval(otpTimer); otpTimer = null; }
      clearResendCooldown();
      session = r.data && r.data.user ? { user: r.data.user } : (r.data || null);
      toast('✓ 登录成功，正在同步…');
      render();
      try { await syncNow(false); } catch (e) {}
      startAuto();
      render();
      // 登录成功后自动回到首页，不停留在登录成功页
      loginReturnView = 'home';
      loginReturnTitle = null;
      setTimeout(function () { if (typeof switchView === 'function') switchView('home'); }, 50);
    }

    async function logout() {
      if (!cloudLoginAllowed() || !sdkReady()) return;
      await _callCloud(function () { return cloud.auth.signOut(); });
      session = null;
      pendingOtp = null;
      if (otpTimer) { clearInterval(otpTimer); otpTimer = null; }
      clearResendCooldown();
      try { localStorage.removeItem(META_KEY); } catch (e) {}
      toast('已退出登录');
      render();
    }

    // 上传本机到云端（quiet=静默，自动同步用）
    async function doPush(snapshot, quiet) {
      const now = new Date().toISOString();
      const q = await _callCloud(function () {
        return cloud.database.from('player_state').select('id, version').maybeSingle();
      });
      if (q.error) { if (!quiet) toast(_friendlyCloudError(q.error)); return false; }
      let r;
      if (q.data) {
        r = await _callCloud(function () {
          return cloud.database.from('player_state')
            .update({ data: snapshot, version: (q.data.version || 0) + 1, updated_at: now })
            .eq('id', q.data.id).select();
        });
      } else {
        r = await _callCloud(function () {
          return cloud.database.from('player_state')
            .insert({ data: snapshot, version: 1 }).select();
        });
      }
      if (r.error) { if (!quiet) toast(_friendlyCloudError(r.error)); return false; }
      const total = (Points.getData().total) || 0;
      const prof = { xp: total, level: calcLevel(total), updated_at: now };
      const pq = await _callCloud(function () {
        return cloud.database.from('player_profile').select('id').maybeSingle();
      });
      if (pq.data) {
        await _callCloud(function () {
          return cloud.database.from('player_profile').update(prof).eq('id', pq.data.id).select();
        });
      } else {
        await _callCloud(function () {
          return cloud.database.from('player_profile').insert(prof).select();
        });
      }
      const meta = readMeta();
      writeMeta({ hash: hashOf(snapshot), lastPushAt: now, lastPullAt: meta.lastPullAt });
      updateSyncStatus();
      if (!quiet) toast('✓ 已同步到云端');
      return true;
    }

    function doApply(cloudData, quiet) {
      const n = applyRemote(cloudData);
      updatePointsDisplay();
      // BUG-AVATAR-001：云端数据落地后必须刷新顶栏头像（inv_<UID> 装备随 applyRemote 写入），
      // 否则登录/换设备/自动拉取后头像仍停留在默认 👤，与已装备形象不一致。
      try { if (typeof updateTopAvatar === 'function') updateTopAvatar(); } catch (e) {}
      const meta = readMeta();
      writeMeta({ hash: hashOf(cloudData), lastPushAt: meta.lastPushAt, lastPullAt: new Date().toISOString() });
      updateSyncStatus();
      if (!quiet) toast('✓ 已从云端同步 ' + n + ' 项数据');
    }

    // 全自动同步：指纹判向，本机变化优先，避免云端旧数据覆盖新进度
    async function syncNow(quiet) {
      if (!session || !sdkReady() || syncing) return;
      syncing = true;
      try {
        const meta = readMeta();
        const snapshot = collectLocal();
        const localHash = hashOf(snapshot);
        const r = await _callCloud(function () {
          return cloud.database.from('player_state').select('data, version, updated_at').maybeSingle();
        });
        if (r.error) { if (!quiet) toast(_friendlyCloudError(r.error)); return; }
        if (!r.data || !r.data.data || Object.keys(r.data.data).length === 0) {
          await doPush(snapshot, quiet);       // 云端为空：上传本机
          return;
        }
        // 新设备首次登录：指纹 key 带 USER_ID，换设备后必然读不到指纹。
        // 此时 localChanged 恒为 true，若按“本机优先”会把空本机数据推到云端覆盖原进度。
        // 无指纹时直接拉取云端快照并写入指纹，后续同步再按常规指纹判向。
        if (!meta.hash) {
          doApply(r.data.data, quiet);
          return;
        }
        const cloudHash = hashOf(r.data.data);
        const localChanged = meta.hash !== localHash;
        const cloudChanged = meta.hash !== cloudHash;
        if (!localChanged && !cloudChanged) return;   // 两边都没变
        if (localChanged) {
          await doPush(snapshot, quiet);       // 本机有变化：本机优先
        } else {
          doApply(r.data.data, quiet);         // 仅云端变化：下载
        }
      } finally {
        syncing = false;
      }
    }

    function startAuto() {
      if (autoTimer) return;
      autoTimer = setInterval(function () {
        if (session && !document.hidden) syncNow(true);
      }, 8000);
      document.addEventListener('visibilitychange', function () {
        if (session) syncNow(true);
      });
      window.addEventListener('pagehide', function () {
        if (session) syncNow(true);
      });
    }

    function render() {
      const panel = document.getElementById('cloud-sync-panel');
      if (!panel) return;
      if (!cloudLoginAllowed()) {
        panel.innerHTML =
          '<div style="font-size:13px;color:#c0392b;line-height:1.7;margin-bottom:12px">' +
          '当前页面域名不支持云登录（跨域请求会被云端拒绝）。<br>请前往 WorkBuddy 站点登录，学习数据会自动同步。</div>' +
          '<a href="' + CLOUD_HOME + '" target="_blank" rel="noopener" ' +
          'style="display:inline-flex;align-items:center;justify-content:center;height:42px;padding:0 18px;' +
          'box-sizing:border-box;border:1px solid #6c63ff;border-radius:10px;background:#6c63ff;color:#fff;' +
          'font-size:14px;font-weight:600;text-decoration:none">前往云同步入口</a>';
        return;
      }
      if (!sdkReady()) {
        panel.innerHTML = '<div style="font-size:13px;color:#999">云同步组件加载失败，请联网后重试。</div>';
        return;
      }
      if (!session) {
        panel.innerHTML =
          '<div style="font-size:12px;color:#888;margin-bottom:10px;line-height:1.5">登录后自动在设备间同步积分、头像和学习进度，无需手动操作。</div>' +
          '<div style="display:flex;gap:8px;margin-bottom:8px;align-items:center">' +
          '<input id="cloud-phone" type="tel" maxlength="11" placeholder="家长手机号" ' +
          'style="flex:1;min-width:0;height:42px;padding:0 12px;box-sizing:border-box;border:1px solid #d0d8ff;border-radius:10px;font-size:14px;background:#fff">' +
          '<button type="button" onclick="CloudSync.sendCode(document.getElementById(\'cloud-phone\').value)" ' +
          'style="flex:0 0 96px;width:96px;height:42px;padding:0;box-sizing:border-box;border:1px solid #d0d8ff;border-radius:10px;background:#f0f4ff;color:#6c63ff;font-size:14px;font-weight:600;white-space:nowrap;text-align:center;cursor:pointer">获取验证码</button></div>' +
          '<div id="cloud-code-box" style="display:flex;gap:8px;align-items:center">' +
          '<input id="cloud-code" type="text" inputmode="numeric" maxlength="6" placeholder="验证码" ' +
          'style="flex:1;min-width:0;height:42px;padding:0 12px;box-sizing:border-box;border:1px solid #d0d8ff;border-radius:10px;font-size:14px;background:#fff">' +
          '<button type="button" onclick="CloudSync.login(document.getElementById(\'cloud-phone\').value,document.getElementById(\'cloud-code\').value)" ' +
          'style="flex:0 0 96px;width:96px;height:42px;padding:0;box-sizing:border-box;border:1px solid #6c63ff;border-radius:10px;background:#6c63ff;color:#fff;font-size:14px;font-weight:600;white-space:nowrap;text-align:center;cursor:pointer">登录</button></div>' +
          '<div id="cloud-expire-tip" style="font-size:12px;color:#999;margin-top:8px;min-height:16px"></div>';
        if (pendingOtp) startOtpExpireTimer();
        if (resendUntil > Date.now()) { updateResendButton(); ensureResendTimer(); }
        return;
      }
      panel.innerHTML =
        '<div style="font-size:13px;color:#333;margin-bottom:6px">✓ 已登录：' + maskPhone(whoText()) + '</div>' +
        '<div id="cloud-sync-status" style="font-size:12px;color:#52c41a;margin-bottom:8px"></div>' +
        '<div style="font-size:12px;color:#999;line-height:1.6;margin-bottom:12px">学习数据发生变化时会自动保存，换设备登录后自动恢复，无需手动上传或下载。</div>' +
        '<button type="button" onclick="CloudSync.logout()" style="height:42px;padding:0 16px;box-sizing:border-box;border:1px solid #e0e0e6;border-radius:10px;background:#f7f7f9;color:#888;font-size:14px;cursor:pointer">退出登录</button>';
      updateSyncStatus();
    }

    function bootstrap() {
      if (!cloudLoginAllowed()) { render(); return; }
      getSession().then(function () {
        if (session) { syncNow(true); startAuto(); }
        render();
      }).catch(function () { render(); });
    }
    function init() {
      if (!cloudLoginAllowed()) { render(); return; }
      let tries = 0;
      const timer = setInterval(function () {
        tries++;
        if (sdkReady() || window.__cloudSdkFailed || tries >= 40) {
          clearInterval(timer);
          bootstrap();
        }
      }, 250);
    }
    return { init: init, sendCode: sendCode, login: login, logout: logout,
             syncNow: syncNow, render: render,
             canLogin: cloudLoginAllowed, home: CLOUD_HOME };
  })();
  window.CloudSync = CloudSync;
  CloudSync.init();

  // 从云站点入口带 ?autologin=1 跳转过来时，自动打开登录页并清理参数（对用户无感知）
  (function autoOpenLoginFromUrl() {
    try {
      if (!CloudSync.canLogin()) return;
      const qs = new URLSearchParams(location.search);
      if (qs.get('autologin') !== '1') return;
      qs.delete('autologin');
      const rest = qs.toString();
      try { history.replaceState(null, '', location.pathname + (rest ? '?' + rest : '')); } catch (e) {}
      setTimeout(function () { if (typeof openLogin === 'function') openLogin(); }, 120);
    } catch (e) {}
  })();

  // 注册 Service Worker（PWA 离线支持）
  // WorkBuddy 站点要求资源带 sharecode，裸请求 sw.js 会返回「链接不完整」HTML 导致注册失败；
  // 这里透传当前 URL 的查询串（sharecode/_v），保证 sw.js 拿到正确的 JS 且版本变化时强制更新。
  if ('serviceWorker' in navigator) {
    if (navigator.serviceWorker.addEventListener) {
      navigator.serviceWorker.addEventListener('message', function (e) {
        if (e && e.data && e.data.type === 'app-reload') {
          try {
            // 当前页面版本已等于通知版本（首次安装/同版本）→ 无需重载
            var _vm = document.querySelector('meta[name="app-version"]');
            var _curVer = (_vm && _vm.getAttribute('content')) || '';
            if (_curVer && e.data.version && _curVer === e.data.version) return;
            var u = new URL(location.href);
            u.searchParams.set('_v', e.data.version || Date.now());
            if (!u.searchParams.has('sharecode')) u.searchParams.set('sharecode', 'ECJMTYB3H4');
            location.replace(u.toString());
          } catch (err) {}
        }
      });
    }
    window.addEventListener('load', function () {
      var q = new URLSearchParams(location.search);
      if (!q.has('sharecode')) q.set('sharecode', 'ECJMTYB3H4');
      var swUrl = 'sw.js?' + q.toString();
      navigator.serviceWorker.register(swUrl).then(function (reg) {
        if (reg && reg.update) reg.update().catch(function () {});
      }).catch(function (e) {
        console.warn('SW 注册失败', e);
      });
    });
  }
