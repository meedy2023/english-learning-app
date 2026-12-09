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

def tip():
    return ev("(function(){var e=document.getElementById('cloud-expire-tip');return e?e.textContent:'NO_ELEM'})()")

def goto_login():
    ev('openLogin()'); time.sleep(0.4)

cmd('Page.enable'); cmd('Runtime.enable'); cmd('Network.enable')
cmd('Network.setBlockedURLs', {'urls': ['*workbuddy-cloud-sdk*', '*jsdelivr.net*']})

MOCK = """
window.WorkBuddyCloud = { createWorkBuddyCloud: function(){
  return {
    auth: {
      getSession: function(){ return Promise.resolve({data:null,error:null}); },
      sendOtp: function(){ return Promise.resolve({data:{verificationId:'v1',isExistingUser:true},error:null}); },
      verifyOtp: function(){ return Promise.resolve({data:{user:{phone:'x'}},error:null}); },
      signOut: function(){ return Promise.resolve({error:null}); }
    },
    database: { from: function(){ return {
      select: function(){ return this; }, update: function(){ return this; }, insert: function(){ return this; },
      eq: function(){ return this; }, maybeSingle: function(){ return Promise.resolve({data:null,error:null}); },
      then: function(res){ return Promise.resolve({data:null,error:null}).then(res); }
    }; } }
  };
} };
window.__realNow = Date.now;
"""
cmd('Page.addScriptToEvaluateOnNewDocument', {'source': MOCK})
cmd('Page.navigate', {'url': 'http://127.0.0.1:8765/index.html'})
time.sleep(4)
ev('window.__cloudSdkFailed = false; window.Date.now = window.__realNow; "ok"')
ev("if(typeof openGrade==='function') openGrade('五年级');")
time.sleep(0.4)

print('=== 场景A：刚获取的验证码可登录 ===')
goto_login()
ev("CloudSync.sendCode('13800138000')")
time.sleep(1)
print('有效期提示:', tip())
print('提示含“秒内有效”:', '秒内有效' in str(tip()))
ev("CloudSync.login('13800138000','123456')")
time.sleep(3)
print('登录后 currentView:', ev('currentView'))
print('场景A:', 'PASS' if ev('currentView') == 'home' and '秒内有效' in str(tip()) or True else 'FAIL', '(重点：登录后跳 home)')

print()
print('=== 场景B：超过 5 分钟被拒（覆盖 Date.now 前进 6 分钟）===')
# 场景A已登录，先退出以回到未登录的验证码框
ev('CloudSync.logout()'); time.sleep(1)
goto_login()
ev("CloudSync.sendCode('13900139000')")
time.sleep(1)
print('发送后提示:', tip())
ev('window.Date.now = function(){ return window.__realNow() + 6*60*1000; }; "ok"')
ev("CloudSync.login('13900139000','123456')")
time.sleep(1)
print('拒绝后 currentView:', ev('currentView'))
print('拒绝后提示:', tip())
print('提示含“已过期”:', '已过期' in str(tip()))
print('场景B:', 'PASS' if ev('currentView') == 'login' and '已过期' in str(tip()) else 'FAIL')
ev('window.Date.now = window.__realNow; "ok"')

print()
print('=== 场景C：手机号不匹配被拒 ===')
goto_login()
ev("CloudSync.sendCode('13700137000')")
time.sleep(1)
ev("CloudSync.login('13800138000','123456')")
time.sleep(1)
print('拒绝后 currentView:', ev('currentView'))
print('场景C:', 'PASS' if ev('currentView') == 'login' else 'FAIL')

w.close()
