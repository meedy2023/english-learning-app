# -*- coding: utf-8 -*-
"""拦截 CDN SDK 让 mock 生效，验证自动同步判向逻辑。"""
import base64, json, time, urllib.request, websocket
BASE = 'http://127.0.0.1:9222'

def ws_url():
    for t in json.load(urllib.request.urlopen(BASE + '/json/list')):
        if t['type'] == 'page' and '127.0.0.1:8765' in t['url']:
            return t['webSocketDebuggerUrl']
    raise RuntimeError('no page')

w = websocket.create_connection(ws_url(), suppress_origin=True, timeout=40)
i = [0]
pending_events = []
def send(method, params=None):
    i[0] += 1; mid = i[0]
    w.send(json.dumps({'id': mid, 'method': method, 'params': params or {}}))
    return mid
def wait_id(mid, timeout=40):
    end = time.time() + timeout
    while time.time() < end:
        r = json.loads(w.recv())
        if r.get('id') == mid:
            return r.get('result', {})
        else:
            pending_events.append(r)
    return {}
def cmd(method, params=None):
    return wait_id(send(method, params))
def ev(expr, aw=False):
    r = cmd('Runtime.evaluate', {'expression': expr, 'returnByValue': True,
                                 'awaitPromise': aw, 'userGesture': True})
    if r.get('exceptionDetails'):
        return {'EXC': str(r['exceptionDetails'].get('exception', {}).get('description', ''))[:300]}
    return r.get('result', {}).get('value')

MOCK = r'''(function(){
  var state = { table:null, profile:null, session:{user:{phone:'13800138000'}}, calls:[] };
  window.__mockState = state;
  function query(table){
    var q = { _pending:null };
    q.select = function(arg){
      state.calls.push(table+'.select');
      if (q._pending) {
        var d = q._pending; q._pending = null;
        if (table==='player_state') state.table = Object.assign({}, state.table||{}, d);
        else state.profile = Object.assign({}, state.profile||{}, d);
        return Promise.resolve({data:d, error:null});
      }
      return q;
    };
    q.maybeSingle = function(){
      state.calls.push(table+'.maybeSingle');
      var d = (table==='player_state') ? state.table : state.profile;
      if (d && Object.keys(d).length) return Promise.resolve({data:d, error:null});
      return Promise.resolve({data:null, error:null});
    };
    q.eq = function(){ return q; };
    q.update = function(o){ state.calls.push(table+'.update'); q._pending=o; return q; };
    q.insert = function(o){ state.calls.push(table+'.insert'); q._pending=o; return q; };
    return q;
  }
  window.WorkBuddyCloud = {
    createWorkBuddyCloud: function(){
      return {
        auth: {
          getSession:function(){ return Promise.resolve({data:state.session,error:null}); },
          sendOtp:function(){ return Promise.resolve({data:{verificationId:'v'},error:null}); },
          verifyOtp:function(){ return Promise.resolve({data:{user:state.session.user},error:null}); },
          signOut:function(){ state.session=null; return Promise.resolve({error:null}); }
        },
        database: { from:function(t){ return query(t); } }
      };
    }
  };
})();'''

cmd('Page.enable')
cmd('Fetch.enable', {'patterns': [{'urlPattern': '*workbuddy-cloud-sdk*', 'requestStage': 'Request'}]})
cmd('Page.addScriptToEvaluateOnNewDocument', {'source': MOCK})
cmd('Page.reload', {'ignoreCache': True})

# pump：拦截 CDN 请求返回空 JS（验证 mock 下的逻辑；真实 SDK 不加载）
body = base64.b64encode(b'/* intercepted for test */').decode()
end = time.time() + 10
while time.time() < end:
    try:
        r = json.loads(w.recv())
    except Exception:
        break
    if r.get('method') == 'Fetch.requestPaused':
        rid = r['params']['requestId']
        cmd('Fetch.fulfillRequest', {
            'requestId': rid, 'responseCode': 200,
            'responseHeaders': [{'name': 'Content-Type', 'value': 'application/javascript'}],
            'body': body
        })

print('=== 0. 基础状态 ===')
print('url:', ev('location.href'))
print('SDK=mock:', ev('window.__mockState ? "yes" : "no"'))
print('CloudSync API:', ev('Object.keys(window.CloudSync).join(",")'))
print('table after bootstrap:', ev('JSON.stringify(window.__mockState.table&&{version:window.__mockState.table.version,keys:Object.keys(window.__mockState.table.data||{})})'))
print('meta:', ev('localStorage.getItem("cloudsync_meta_"+USER_ID)'))

print('\n=== 1. 本机构造变化 → 自动上传 ===')
ev('localStorage.setItem("progress_testmarker_"+USER_ID, "v1")')
before = ev('window.__mockState.table ? window.__mockState.table.version : null')
ev('CloudSync.syncNow(true)', True)
time.sleep(1)
after = ev('window.__mockState.table ? window.__mockState.table.version : null')
print('version %s -> %s:' % (before, after))
print('云端含测试标记:', ev('window.__mockState.table && window.__mockState.table.data["progress_testmarker"]'))

print('\n=== 2. 仅云端变化 → 自动下载 ===')
cur = ev('localStorage.getItem("speech_rate")')
newval = '1.2' if cur != '1.2' else '0.8'
ev('(function(){var d=Object.assign({},window.__mockState.table.data);d.speech_rate=%s;window.__mockState.table.data=d;return true})()' % json.dumps(newval))
print('本机 speech_rate 改前:', cur, '云端设为:', newval)
ev('CloudSync.syncNow(true)', True)
time.sleep(1)
print('本机 speech_rate 改后:', ev('localStorage.getItem("speech_rate")'))

print('\n=== 3. 两边都变 → 本机优先 ===')
ev('localStorage.setItem("progress_testmarker_"+USER_ID, "v2")')  # 本机变
ev('(function(){var d=Object.assign({},window.__mockState.table.data);d.speech_rate="0.9";window.__mockState.table.data=d;return true})()')  # 云端也变
ev('CloudSync.syncNow(true)', True)
time.sleep(1)
print('云端测试标记(应=v2):', ev('window.__mockState.table.data["progress_testmarker"]'))
print('本机 speech_rate(应仍为云端上一步的值，未被v0.9覆盖):', ev('localStorage.getItem("speech_rate")'))

print('\n=== 4. render 无手动按钮 ===')
ev("switchView('login');CloudSync.render()")
time.sleep(0.3)
panel = str(ev("document.getElementById('cloud-sync-panel').innerHTML"))
print('含上传/下载按钮:', ('上传本机' in panel) or ('恢复云端' in panel))
print('含自动同步说明:', '自动' in panel)
