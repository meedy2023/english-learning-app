/**
 * 新设备首次登录同步方向验证（Node 运行，无浏览器/CDP 依赖）
 *
 * 运行： node tests/regression/verify_new_device_first_login.js
 *
 * 直接从 frontend/index.html 抽取 _syncKeys / CloudSync 真实源码，
 * 在 vm 沙盒中注入 mock localStorage 与 mock WorkBuddyCloud，
 * 模拟三种场景，验证首次登录是 push（覆盖云端）还是 pull（恢复云端）：
 *   1. 新设备首次登录（无 cloudsync_meta 指纹）—— 期望 pull
 *   2. 老设备、本地未变、云端有更新 —— 期望 pull
 *   3. 老设备、本地有改动 —— 期望 push
 */
'use strict';

var fs = require('fs');
var path = require('path');
var vm = require('vm');

var HTML = path.join(__dirname, '..', '..', 'frontend', 'index.html');
var html = fs.readFileSync(HTML, 'utf8') + fs.readFileSync(HTML.replace(/index\.html$/, 'app.js'), 'utf8');

function extract(text, startMarker, endMarker, tailLen) {
  var s = text.indexOf(startMarker);
  if (s < 0) throw new Error('未找到起始标记: ' + startMarker);
  var e = text.indexOf(endMarker, s);
  if (e < 0) throw new Error('未找到结束标记: ' + endMarker);
  return text.slice(s, e + tailLen);
}

var syncKeysSrc = extract(html,
  '  function _syncKeys() {',
  '\n  }\n  function exportAllData()',
  '\n  }'.length);
var cloudSyncSrc = extract(html,
  '  const CloudSync = (function () {',
  '\n  })();\n  window.CloudSync = CloudSync;',
  '\n  })();'.length);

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

// 与 CloudSync.hashOf 完全一致的指纹算法，用于给“老设备”预置合法 meta
function hashOf(obj) {
  var keys = Object.keys(obj || {}).sort();
  var s = '';
  for (var i = 0; i < keys.length; i++) {
    s += keys[i] + '=' + (obj[keys[i]] == null ? '' : String(obj[keys[i]])) + '\n';
  }
  var h = 0x811c9dc5;
  for (var j = 0; j < s.length; j++) { h ^= s.charCodeAt(j); h = Math.imul(h, 0x01000193); }
  return ('00000000' + (h >>> 0).toString(16)).slice(-8);
}
function localSnapshot(storage, uid) {
  var out = {};
  var suf = '_' + uid;
  var n = storage.length;
  for (var i = 0; i < n; i++) {
    var k = storage.key(i);
    if (!k) continue;
    if (/^(points_|progress_|review_|last_study_|wordlearn_|pk_last_|rarecord_)/.test(k) ||
        k.indexOf('tts_engine') === 0 || k === 'en_voice' || k === 'zh_voice' ||
        k === 'speech_rate' || k === 'big_font') {
      var logical = (k.indexOf(suf) >= 0 && k.slice(-suf.length) === suf) ? k.slice(0, -suf.length) : k;
      out[logical] = storage.getItem(k);
    }
  }
  return out;
}

function makeCloud(stateData, log) {
  var stateRow = stateData ? { id: 'ps1', version: 7, data: stateData } : null;
  var profileRow = null;
  function stateTable() {
    return {
      select: function () {
        return { maybeSingle: async function () { return { data: stateRow, error: null }; } };
      },
      update: function (payload) {
        return {
          eq: function () {
            return {
              select: async function () {
                log.push({ op: 'push', data: payload.data });
                if (stateRow) {
                  stateRow.data = payload.data;
                  stateRow.version = payload.version;
                  return { data: [stateRow], error: null };
                }
                return { data: [], error: null };
              }
            };
          }
        };
      },
      insert: function (payload) {
        return {
          select: async function () {
            log.push({ op: 'push-insert', data: payload.data });
            stateRow = { id: 'ps1', version: 1, data: payload.data };
            return { data: [stateRow], error: null };
          }
        };
      }
    };
  }
  function profileTable() {
    return {
      select: function () {
        return { maybeSingle: async function () { return { data: profileRow, error: null }; } };
      },
      update: function (payload) {
        return {
          eq: function () {
            return {
              select: async function () {
                profileRow = Object.assign({}, profileRow, payload);
                return { data: [profileRow], error: null };
              }
            };
          }
        };
      },
      insert: function (payload) {
        return {
          select: async function () {
            profileRow = Object.assign({ id: 'pp1' }, payload);
            return { data: [profileRow], error: null };
          }
        };
      }
    };
  }
  return {
    auth: {
      sendOtp: async function () { return { data: { verificationId: 'mock-vid', isExistingUser: true }, error: null }; },
      verifyOtp: async function () { return { data: { user: { phone: '13800138000' } }, error: null }; },
      getSession: async function () { return { data: null, error: null }; },
      signOut: async function () { return { data: null, error: null }; }
    },
    database: {
      from: function (name) {
        return name === 'player_state' ? stateTable() : profileTable();
      }
    },
    state: function () { return stateRow; }
  };
}

async function runScenario(opt) {
  var storage = makeStorage(opt.storage);
  var log = [];
  var cloud = makeCloud(opt.cloudData, log);
  var toasts = [];
  var sandbox = {
    console: console,
    localStorage: storage,
    location: { origin: 'https://english-learning-ket.app.workbuddy.host' },
    USER_ID: opt.uid,
    Points: { getData: function () { return { total: opt.localTotal || 0 }; } },
    toast: function (m) { toasts.push(m); },
    updatePointsDisplay: function () {},
    updateSyncStatus: function () {},
    switchView: function () {},
    document: {
      getElementById: function () { return null; },
      querySelector: function () { return null; },
      addEventListener: function () {},
      hidden: false
    },
    addEventListener: function () {},
    setTimeout: function () { return 0; },
    clearTimeout: function () {},
    setInterval: function () { return 0; },
    clearInterval: function () {},
    WorkBuddyCloud: { createWorkBuddyCloud: function () { return cloud; } }
  };
  sandbox.window = sandbox;
  var ctx = vm.createContext(sandbox);
  vm.runInContext(syncKeysSrc + '\n' + cloudSyncSrc + '\n  globalThis.__CS = CloudSync;', ctx, { filename: 'CloudSync.mock.js' });
  var CS = ctx.__CS;
  await CS.sendCode('13800138000');
  await CS.login('13800138000', '123456');
  return { storage: storage, log: log, cloud: cloud, toasts: toasts };
}

(async function main() {
  console.log('=== 场景 1：新设备首次登录（无指纹），云端已有 1200 积分 ===');
  var NEW_UID = 'user_newdevice01';
  var cloudPoints = JSON.stringify({ total: 1200, spent: 0 });
  var r1 = await runScenario({
    uid: NEW_UID,
    localTotal: 0,
    storage: {
      ['points_' + NEW_UID]: JSON.stringify({ total: 0, spent: 0 }),
      ['progress_' + NEW_UID]: '{}',
      'en_voice': 'en-US'
    },
    cloudData: { points: cloudPoints, progress: '{"lesson":"u5"}' }
  });
  var pushes1 = r1.log.filter(function (x) { return x.op === 'push' || x.op === 'push-insert'; });
  console.log('  同步动作: ' + (pushes1.length ? 'PUSH（上传本机）' : 'PULL（下载云端）'));
  console.log('  云端 points: ' + (r1.cloud.state().data.points || ''));
  console.log('  本机 points: ' + r1.storage.getItem('points_' + NEW_UID));
  check('新设备首次登录不应上传空本机数据', pushes1.length === 0, '实际 push ' + pushes1.length + ' 次');
  check('新设备首次登录应恢复云端 1200 积分', /"total":1200/.test(r1.storage.getItem('points_' + NEW_UID) || ''), r1.storage.getItem('points_' + NEW_UID));
  check('云端 1200 积分不应被覆盖', /"total":1200/.test(r1.cloud.state().data.points || ''), r1.cloud.state().data.points);

  console.log('\n=== 场景 2：老设备本地未变、云端更新，应 pull ===');
  var OLD_UID = 'user_olddevice01';
  var oldLocal = {
    ['points_' + OLD_UID]: JSON.stringify({ total: 10, spent: 0 }),
    ['progress_' + OLD_UID]: '{}',
    'en_voice': 'en-US'
  };
  var oldStore = makeStorage(oldLocal);
  var oldHash = hashOf(localSnapshot(oldStore, OLD_UID));
  var r2 = await runScenario({
    uid: OLD_UID,
    localTotal: 10,
    storage: Object.assign({}, oldLocal, { ['cloudsync_meta_' + OLD_UID]: JSON.stringify({ hash: oldHash, lastPushAt: new Date().toISOString() }) }),
    cloudData: { points: JSON.stringify({ total: 999, spent: 0 }), progress: '{}' }
  });
  var pushes2 = r2.log.filter(function (x) { return x.op === 'push' || x.op === 'push-insert'; });
  check('老设备本地未变时不应 push', pushes2.length === 0, '实际 push ' + pushes2.length + ' 次');
  check('老设备应拉取云端 999 积分', /"total":999/.test(r2.storage.getItem('points_' + OLD_UID) || ''), r2.storage.getItem('points_' + OLD_UID));

  console.log('\n=== 场景 3：老设备本地有改动，应 push ===');
  var changedHash = 'deadbeef';
  var r3 = await runScenario({
    uid: OLD_UID,
    localTotal: 77,
    storage: Object.assign({}, oldLocal, { ['cloudsync_meta_' + OLD_UID]: JSON.stringify({ hash: changedHash }) }),
    cloudData: { points: JSON.stringify({ total: 999, spent: 0 }), progress: '{}' }
  });
  var pushes3 = r3.log.filter(function (x) { return x.op === 'push' || x.op === 'push-insert'; });
  check('老设备本地有变化时应 push', pushes3.length === 1, '实际 push ' + pushes3.length + ' 次');
  check('push 内容应为本机最新数据', /"total":10/.test((pushes3[0] && pushes3[0].data.points) || ''), pushes3[0] && pushes3[0].data.points);

  console.log('\n=== 场景 4：新设备首次登录但云端为空，仍应 push 本机 ===');
  var EMPTY_UID = 'user_emptydevice01';
  var emptyLocal = JSON.stringify({ total: 35, spent: 0 });
  var r4 = await runScenario({
    uid: EMPTY_UID,
    localTotal: 35,
    storage: { ['points_' + EMPTY_UID]: emptyLocal, ['progress_' + EMPTY_UID]: '{}' },
    cloudData: null
  });
  var pushes4 = r4.log.filter(function (x) { return x.op === 'push' || x.op === 'push-insert'; });
  check('云端为空时新设备仍应 push', pushes4.length === 1, '实际 push ' + pushes4.length + ' 次');
  check('云端为空时本机数据不被覆盖', r4.storage.getItem('points_' + EMPTY_UID) === emptyLocal, r4.storage.getItem('points_' + EMPTY_UID));

  console.log('\n=== 汇总 ===');
  console.log('PASS=' + passed + '  FAIL=' + failed);
  if (failed > 0) {
    console.log('结论：已复现 —— 新设备首次登录会误判为“本机有变化”，把空本机数据推到云端覆盖原进度。');
    process.exitCode = 1;
  } else {
    console.log('结论：首次登录方向正确。');
  }
})().catch(function (e) {
  console.error('脚本异常: ' + (e && e.stack || e));
  process.exitCode = 2;
});
