import json, time, urllib.request, websocket

TARGETS = json.load(urllib.request.urlopen('http://127.0.0.1:9222/json/list'))
t = next((x for x in TARGETS if x.get('type') == 'page'), TARGETS[0])
w = websocket.create_connection(t['webSocketDebuggerUrl'], suppress_origin=True, timeout=30)
seq = [0]

def cmd(method, params=None):
    seq[0] += 1
    mid = seq[0]
    w.send(json.dumps({'id': mid, 'method': method, 'params': params or {}}))
    while True:
        r = json.loads(w.recv())
        if r.get('id') == mid:
            return r.get('result', {})

def ev(expr, awaitp=False):
    r = cmd('Runtime.evaluate', {'expression': expr, 'returnByValue': True, 'awaitPromise': awaitp})
    if r.get('exceptionDetails'):
        return 'EXC:' + str(r['exceptionDetails'].get('exception', {}).get('description', ''))[:300]
    return r.get('result', {}).get('value')

cmd('Page.enable'); cmd('Runtime.enable'); cmd('Network.enable')
# 拦截真实 SDK CDN，避免覆盖 mock
cmd('Network.setBlockedURLs', {'urls': ['*workbuddy-cloud-sdk*', '*jsdelivr.net*']})

# 页面加载前注入 mock SDK，保证 cloud 用 mock 创建
MOCK = """
window.WorkBuddyCloud = {
  createWorkBuddyCloud: function(){
    return {
      auth: {
        getSession: function(){ return Promise.resolve({data:null,error:null}); },
        sendOtp: function(){ return Promise.resolve({data:{verificationId:'v1',isExistingUser:true},error:null}); },
        verifyOtp: function(){ return Promise.resolve({data:{user:{phone:'13800138000'}},error:null}); },
        signOut: function(){ return Promise.resolve({error:null}); }
      },
      database: {
        from: function(){ return {
          select: function(){ return this; }, update: function(){ return this; }, insert: function(){ return this; },
          eq: function(){ return this; }, maybeSingle: function(){ return Promise.resolve({data:null,error:null}); },
          then: function(res){ return Promise.resolve({data:null,error:null}).then(res); }
        }; }
      }
    };
  }
};
"""
cmd('Page.addScriptToEvaluateOnNewDocument', {'source': MOCK})
cmd('Page.navigate', {'url': 'http://127.0.0.1:8765/index.html'})
time.sleep(4)
# CDN 被拦截会置 __cloudSdkFailed=true，重置它让 mock 生效
ev('window.__cloudSdkFailed = false; "ok"')

print('=== 准备：选年级 + 进入登录页 ===')
ev("if(typeof openGrade==='function') openGrade('五年级');")
time.sleep(0.5)
ev('openLogin()')
time.sleep(0.4)
print('currentView:', ev('currentView'))

print()
print('=== 发送验证码（mock）拿 pendingOtp ===')
print('canLogin:', ev('CloudSync.canLogin()'))
print('__cloudSdkFailed:', ev('window.__cloudSdkFailed'))
print('WorkBuddyCloud:', ev('typeof window.WorkBuddyCloud'))
ev("CloudSync.sendCode('13800138000')")
time.sleep(1.5)
print('pendingOtp 就绪:', ev("typeof pendingOtp !== 'undefined' && !!pendingOtp"))
print('toast:', ev("(function(){var t=document.querySelectorAll('.toast,[class*=toast]');return t.length?t[t.length-1].innerText:'none'})()"))

print()
print('=== 登录成功 → 断言自动跳首页 ===')
ev("CloudSync.login('13800138000','123456')")
time.sleep(3)
print('登录后 currentView:', ev('currentView'))
print('首页 active:', ev("document.getElementById('view-home').classList.contains('active')"))
print('登录页 active:', ev("document.getElementById('view-login').classList.contains('active')"))
print('loginReturnView:', ev('loginReturnView'))
print('顶栏标题:', ev("document.getElementById('topbar-title').textContent"))
print('结论:', 'PASS' if ev('currentView') == 'home' else 'FAIL')

w.close()
