# -*- coding: utf-8 -*-
"""验证登录修复：网络重试、业务错误、GitHub Pages 域名拦截。"""
import json, time, urllib.request, websocket
BASE = 'http://127.0.0.1:9222'
LOCAL = 'http://127.0.0.1:8765/index.html'

tabs = json.load(urllib.request.urlopen(BASE + '/json/list'))
w = websocket.create_connection(tabs[0]['webSocketDebuggerUrl'], suppress_origin=True, timeout=90)
i = [0]

def raw_send(method, params=None):
    i[0] += 1
    mid = i[0]
    w.send(json.dumps({'id': mid, 'method': method, 'params': params or {}}))
    return mid

def call(method, params=None, collect=None):
    mid = raw_send(method, params)
    end = time.time() + 60
    while time.time() < end:
        r = json.loads(w.recv())
        if r.get('id') == mid:
            return r.get('result', {})
        if r.get('method') == 'Fetch.requestPaused':
            p = r.get('params', {})
            raw_send('Fetch.failRequest', {'requestId': p.get('requestId'), 'errorReason': 'Failed'})
        if collect is not None:
            collect.append(r)
    return {}

def ev(expr, aw=False):
    r = call('Runtime.evaluate', {'expression': expr, 'returnByValue': True,
                                  'awaitPromise': aw, 'userGesture': True})
    if r.get('exceptionDetails'):
        return {'EXC': str(r['exceptionDetails'].get('exception', {}).get('description', ''))[:500]}
    return r.get('result', {}).get('value')

MOCK = r'''(function(){
  var s={otpCalls:0,otpFail:0,verifyCalls:0,verifyFail:0,session:null};
  window.__mockState=s;
  window.WorkBuddyCloud={createWorkBuddyCloud:function(){return {
    auth:{
      getSession:function(){return Promise.resolve({data:s.session,error:null})},
      sendOtp:function(){
        s.otpCalls++;
        if(s.otpCalls<=s.otpFail) return Promise.reject(new Error('request failed before a response was received: Load failed'));
        return Promise.resolve({data:{verificationId:'v123',isExistingUser:false},error:null});
      },
      verifyOtp:function(){
        s.verifyCalls++;
        if(s.verifyCalls<=s.verifyFail) return Promise.reject(new Error('Failed to fetch'));
        s.session={user:{phone:'138****6150'}};
        return Promise.resolve({data:{user:s.session.user},error:null});
      },
      signOut:function(){s.session=null;return Promise.resolve({error:null})}
    },
    database:{from:function(){var q={
      select:function(){return q},eq:function(){return q},update:function(){return q},insert:function(){return q},
      maybeSingle:function(){return Promise.resolve({data:null,error:null})}
    };return q}}
  }}};
})();'''

TOAST_OBS = r'''(function(){
  window.__toasts=[];
  var el=document.getElementById('toast');
  if(!el) return;
  new MutationObserver(function(){window.__toasts.push(el.textContent||'')}).observe(el,{childList:true,subtree:true,characterData:true});
})();'''

call('Page.enable')
call('Runtime.enable')
call('Network.enable')
call('Fetch.enable', {'patterns': [{'urlPattern': '*workbuddy-cloud-sdk*', 'requestStage': 'Request'}]})
call('Page.addScriptToEvaluateOnNewDocument', {'source': MOCK})

print('=== 场景1：sendCode 首次网络失败，自动重试成功 ===')
call('Page.navigate', {'url': LOCAL})
time.sleep(3)
print('SDK is mock:', ev('!!(window.__mockState && window.CloudSync)'))
ev(TOAST_OBS)
ev('window.__mockState.otpCalls=0;window.__mockState.otpFail=1;window.__mockState.verifyCalls=0;window.__mockState.verifyFail=0;window.__toasts=[]')
ev("CloudSync.sendCode('13811286150')", True)
time.sleep(1.5)
print('otpCalls:', ev('window.__mockState.otpCalls'), '| toasts:', ev('JSON.stringify(window.__toasts)'))

print('\n=== 场景2：verifyOtp 首次网络失败，自动重试成功 ===')
ev('window.__mockState.otpCalls=0;window.__mockState.otpFail=0;window.__mockState.verifyCalls=0;window.__mockState.verifyFail=1;window.__toasts=[]')
ev("CloudSync.sendCode('13811286150')", True)
time.sleep(0.3)
ev("CloudSync.login('13811286150','000000')", True)
time.sleep(2)
print('verifyCalls:', ev('window.__mockState.verifyCalls'), '| toasts:', ev('JSON.stringify(window.__toasts)'))

print('\n=== 场景3：sendCode 两次都失败，显示中文提示 ===')
ev('window.__mockState.otpCalls=0;window.__mockState.otpFail=2;window.__toasts=[]')
ev("CloudSync.sendCode('13811286150')", True)
time.sleep(2.5)
print('otpCalls:', ev('window.__mockState.otpCalls'), '| toasts:', ev('JSON.stringify(window.__toasts)'))

print('\n=== 场景4：模拟 GitHub Pages 域名，拦截云登录并给入口 ===')
call('Page.addScriptToEvaluateOnNewDocument', {'source': "Object.defineProperty(Location.prototype,'origin',{get:function(){return 'https://meedy2023.github.io';},configurable:true});"})
call('Page.navigate', {'url': LOCAL})
time.sleep(3)
print('origin:', ev('location.origin'))
print('panel:', ev("document.getElementById('cloud-sync-panel').innerText.slice(0,200)"))
ev('window.__mockState.otpCalls=0;window.__toasts=[]')
ev("CloudSync.sendCode('13811286150')", True)
time.sleep(0.5)
print('otpCalls:', ev('window.__mockState.otpCalls'), '| toast:', ev("document.getElementById('toast').textContent"))

w.close()
