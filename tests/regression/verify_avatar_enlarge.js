/**
 * TC-078：头像区域放大（保持点击放大查看）
 * 静态校验 frontend/index.html 三处头像尺寸放大 + 点击放大灯箱功能保持：
 *  1) 商城卡片缩略图：avatarArtHtml(item, 72)、.avatar-thumb-btn 76px
 *  2) 灯箱大图：.avatar-preview-big 280px、卡片宽度 min(380px,94vw)
 *  3) 我的形象卡头像：.avatar-frame 72px + renderAvatarHtml 内联 72px
 *  4) art-stage 角标同步放大到 22px
 *  5) 点击放大功能保持：onclick=openAvatarPreview、灯箱遮罩/Esc 关闭、兑换/装备入口
 *  6) vm 真实执行 shopCardHtml，确认传入 avatarArtHtml 的尺寸为 72
 *  7) 双份一致、纯 LF、版本 v363
 * 无 CDP / 无网络 / 无本地绝对路径依赖。
 */
'use strict';
const fs = require('fs');
const vm = require('vm');
const path = require('path');
function __idx(p) { return fs.readFileSync(p, 'utf8') + fs.readFileSync(String(p).replace(/index\.html$/, 'styles.css'), 'utf8') + fs.readFileSync(String(p).replace(/index\.html$/, 'app.js'), 'utf8') + '</script>'; }

const FE = __idx(path.join(__dirname, '..', '..', 'frontend', 'index.html'));
const DC = __idx(path.join(__dirname, '..', '..', 'docs', 'index.html'));
const SW = fs.readFileSync(path.join(__dirname, '..', '..', 'frontend', 'sw.js'), 'utf8');
const VJ = fs.readFileSync(path.join(__dirname, '..', '..', 'frontend', 'version.json'), 'utf8');
let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) { pass++; console.log('  [PASS] ' + name); }
  else { fail++; console.log('  [FAIL] ' + name + (detail ? ' :: ' + detail : '')); }
}
function extractFn(src, name) {
  const start = src.indexOf('function ' + name + '(');
  if (start < 0) return null;
  let depth = 0, inStr = null, esc = false;
  for (let i = start; i < src.length; i++) {
    const c = src[i];
    if (inStr) {
      if (esc) { esc = false; continue; }
      if (c === '\\') { esc = true; continue; }
      if (c === inStr) { inStr = null; }
      continue;
    }
    if (c === '"' || c === "'" || c === '`') { inStr = c; continue; }
    if (c === '{') depth++;
    else if (c === '}') { depth--; if (depth === 0) return src.slice(start, i + 1); }
  }
  return null;
}

console.log('=== 1. 商城卡片头像缩略图放大 48→72 ===');
check('缩略图传参 avatarArtHtml(item, 72)', FE.indexOf('avatarArtHtml(item, 72)') >= 0);
check('不再使用旧的 48px 缩略图', FE.indexOf('avatarArtHtml(item, 48)') < 0);
check('.avatar-thumb-btn 放大到 76px', /\.avatar-thumb-btn\s*\{[\s\S]{0,120}?flex:0 0 76px; width:76px; height:76px;/.test(FE));

console.log('\n=== 2. 灯箱大图放大 210→280 ===');
check('.avatar-preview-big 放大到 280px', /\.avatar-preview-big\s*\{[\s\S]{0,120}?width:280px; height:280px;/.test(FE));
check('不再使用旧的 210px 大图', FE.indexOf('width:210px; height:210px') < 0);
check('灯箱卡片加宽到 min(380px,94vw)', FE.indexOf('width:min(380px,94vw)') >= 0);

console.log('\n=== 3. 我的形象卡头像放大 54→72 ===');
check('.avatar-frame 放大到 72px', /\.avatar-frame\s*\{[\s\S]{0,120}?flex:0 0 72px; width:72px; height:72px;/.test(FE));
check('默认头像字号放大到 40px', /\.avatar-frame\s*\{[\s\S]{0,160}?font-size:40px;/.test(FE));
check('renderAvatarHtml 内联头像 72px', FE.indexOf('style="width:72px;height:72px;border:3px solid') >= 0);
check('不再使用旧内联 54px', FE.indexOf('style="width:54px;height:54px;border:3px solid') < 0);

console.log('\n=== 4. 阶段角标同步放大 ===');
check('.art-stage 放大到 22px', /\.avatar-art \.art-stage\s*\{[\s\S]{0,160}?width:22px; height:22px;/.test(FE));

console.log('\n=== 5. 点击放大查看功能保持 ===');
check('缩略图 onclick 绑定 openAvatarPreview', FE.indexOf('onclick="openAvatarPreview(') >= 0);
check('缩略图 title 提示点击查看大图', FE.indexOf('title="点击查看大图"') >= 0);
check('openAvatarPreview 函数存在', FE.indexOf('function openAvatarPreview(') >= 0);
check('closeAvatarPreview 函数存在', FE.indexOf('function closeAvatarPreview(') >= 0);
check('灯箱大图使用头像资源路径', FE.indexOf('avatarArtSrc(item)') >= 0);
check('灯箱绑定点遮罩关闭', /overlay\.addEventListener\('click'/.test(FE));
check('灯箱保留兑换入口', FE.indexOf("shopBuy('${item.id}')") >= 0);
check('灯箱保留装备入口', FE.indexOf("shopEquip('${item.id}')") >= 0);

console.log('\n=== 6. vm 真实执行 shopCardHtml：传入尺寸 72 ===');
{
  const fnCard = extractFn(FE, 'shopCardHtml');
  check('抽取 shopCardHtml 成功', !!fnCard);
  let capturedSize = null;
  const SHOP_SERIES = {
    school: { label: '校园', color: '#4f9fff', soft: '#eef' }
  };
  const SHOP_RARITY = { common: { label: '普通', color: '#999' } };
  const SHOP_STAGE_BADGE = { 1: 'Ⅰ' };
  const sandbox = {
    console: console,
    SHOP_SERIES: SHOP_SERIES,
    SHOP_RARITY: SHOP_RARITY,
    SHOP_STAGE_BADGE: SHOP_STAGE_BADGE,
    shopEarnGuideHtml: function () { return ''; },
    avatarArtHtml: function (item, size) {
      capturedSize = size;
      return '<span class="avatar-art" style="width:' + size + 'px"><span class="art-face"><img class="art-img" src="avatars/' + item.id + '.webp"></span></span>';
    }
  };
  vm.createContext(sandbox);
  vm.runInContext(fnCard + '\nthis.__card = shopCardHtml;', sandbox);
  const avatarItem = {
    id: 'avatar_pixel', name: '校园小学生', category: 'avatar', series: 'school',
    stage: 1, rarity: 'common', price: 60, needLevel: 1, glyph: '✏️', art: 'avatars/avatar_pixel.webp'
  };
  const ownedState = { owned: [], equipped: { avatar: null }, level: 5, balance: 500 };
  const cardHtml = sandbox.__card(avatarItem, ownedState);
  check('shopCardHtml 传入 avatarArtHtml 尺寸=72', capturedSize === 72, '实际=' + capturedSize);
  check('卡片仍含点击放大按钮', cardHtml.indexOf('class="avatar-thumb-btn"') >= 0);
  check('卡片 onclick 指向 openAvatarPreview', cardHtml.indexOf("openAvatarPreview('avatar_pixel')") >= 0);
  check('卡片渲染的缩略图尺寸 72px', cardHtml.indexOf('width:72px') >= 0);
}

console.log('\n=== 7. 双份一致与版本 ===');
check('frontend/docs 双份逐字节一致', FE === DC);
check('frontend/index.html 纯 LF', !/\r\n/.test(FE));
check('docs/index.html 纯 LF', !/\r\n/.test(DC));
check('内嵌 app-version v363', /<meta name="app-version" content="v363">/.test(FE));
check('SW 缓存版本 v363', /english-app-v363/.test(SW));
check('version.json 版本 v363', /"version"\s*:\s*"v363"/.test(VJ));

console.log('\n==== 结果：' + pass + ' PASS / ' + fail + ' FAIL ====');
process.exit(fail ? 1 : 0);
