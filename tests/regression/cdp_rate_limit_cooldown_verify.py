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

def toast_text():
    return ev("(function(){var e=document.getElementById('toast');return e?e.textContent:'NO_ELEM'})()")

def resend_btn():
    return ev("""(function(){
      var b=document.querySelector('#cloud-sync-panel button[onclick*="sendCode"]');
      return b?JSON.stringify({t:b.textContent,d:b.disabled}):'NO_ELEM';
    })()""")

def goto_login():
    ev('openLogin()'); time.sleep(0.4)

cmd('Page.enable'); cmd('Runtime.enable'); cmd('Network.enable')
cmd('Network.setBlockedURLs', {'urls': ['*workbuddy-cloud-sdk*', '*jsdelivr.net*']})

MOCK = """
window.__sendOtpCalls = 0;
window.__mockRateLimit = false;
window.WorkBuddyCloud = { createWorkBuddyCloud: function(){
  return {
    auth: {
      getSession: function(){ return Promise.resolve({data:null,error:null}); },
      sendOtp: function(){
        window.__sendOtpCalls++;
        if (window.__mockRateLimit) return Promise.resolve({data:null,error:{message:'Your phone can receive up to 1 text message per minute.'}});
        return Promise.resolve({data:{verificationId:'v'+window.__sendOtpCalls,isExistingUser:true},error:null});
      },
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

print('=== 场景A：限流错误显示中文提示 + 进入冷却 ===')
goto_login()
ev('window.__mockRateLimit = true; window.__sendOtpCalls = 0; "ok"')
ev("CloudSync.sendCode('13800138000')")
time.sleep(0.8)
t1 = toast_text(); b1 = resend_btn()
print('toast:', t1)
print('按钮:', b1)
print('中文提示:', '操作太频繁' in str(t1) and '1 分钟' in str(t1))
print('进入冷却:', '后重发' in str(b1) and '"d":true' in str(b1).replace(' ', ''))
print('场景A:', 'PASS' if ('操作太频繁' in str(t1) and '后重发' in str(b1)) else 'FAIL')

print()
print('=== 场景B：冷却期间重复点击被拦截 ===')
before = ev('window.__sendOtpCalls')
ev("CloudSync.sendCode('13800138000')")
time.sleep(0.4)
after = ev('window.__sendOtpCalls')
print('sendOtp 调用次数:', before, '->', after)
print('场景B:', 'PASS' if before == after else 'FAIL')

print()
print('=== 场景C：倒计时结束后按钮恢复可点 ===')
ev('window.Date.now = function(){ return window.__realNow() + 61*1000; }; "ok"')
time.sleep(0.8)
b2 = resend_btn()
print('按钮:', b2)
print('场景C:', 'PASS' if ('获取验证码' in str(b2) and '"d":false' in str(b2).replace(' ', '')) else 'FAIL')
ev('window.Date.now = window.__realNow; "ok"')

print()
print('=== 场景D：发送成功进入冷却；render 重绘后状态保持 ===')
ev('window.__mockRateLimit = false; window.__sendOtpCalls = 0; "ok"')
goto_login()
ev("CloudSync.sendCode('13900139000')")
time.sleep(0.8)
b3 = resend_btn()
print('发送后按钮:', b3)
ev('CloudSync.render()'); time.sleep(0.3)
b4 = resend_btn()
print('重绘后按钮:', b4)
print('场景D:', 'PASS' if ('后重发' in str(b3) and '后重发' in str(b4)) else 'FAIL')

print()
print('=== 场景E：再次倒计时结束后恢复 ===')
ev('window.Date.now = function(){ return window.__realNow() + 61*1000; }; "ok"')
time.sleep(0.8)
b5 = resend_btn()
print('按钮:', b5)
print('场景E:', 'PASS' if '获取验证码' in str(b5) else 'FAIL')
ev('window.Date.now = window.__realNow; "ok"')

w.close()
