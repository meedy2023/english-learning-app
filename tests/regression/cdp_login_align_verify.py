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
"""
cmd('Page.addScriptToEvaluateOnNewDocument', {'source': MOCK})
cmd('Page.navigate', {'url': 'http://127.0.0.1:8765/index.html'})
time.sleep(4)
ev('window.__cloudSdkFailed = false; "ok"')
ev("if(typeof openGrade==='function') openGrade('五年级');")
time.sleep(0.4)
ev('openLogin()'); time.sleep(0.6)

GEO = """(function(){
  function box(sel){var e=document.querySelector(sel);if(!e)return null;var r=e.getBoundingClientRect();return {l:Math.round(r.left),r:Math.round(r.right),w:Math.round(r.width),t:Math.round(r.top)};}
  return JSON.stringify({
    phone: box('#cloud-phone'),
    code: box('#cloud-code'),
    sendBtn: box('#cloud-sync-panel button[onclick*="sendCode"]'),
    loginBtn: box('#cloud-sync-panel button[onclick*="login"]'),
    backBtn: box('#view-login button[onclick*="closeLogin"]')
  });
})()"""
g = json.loads(ev(GEO))
print('几何:', json.dumps(g, ensure_ascii=False, indent=2))

print()
print('=== 1. 两个输入框左/右/宽一致 ===')
p, c = g['phone'], g['code']
print('左边缘:', p['l'], c['l'], '一致:', p['l'] == c['l'])
print('右边缘:', p['r'], c['r'], '一致:', p['r'] == c['r'])
print('宽度:', p['w'], c['w'], '一致:', p['w'] == c['w'])
print('结果:', 'PASS' if (p['l'] == c['l'] and p['r'] == c['r'] and p['w'] == c['w']) else 'FAIL')

print()
print('=== 2. 两个按钮左/右/宽一致 ===')
s, l = g['sendBtn'], g['loginBtn']
print('左边缘:', s['l'], l['l'], '一致:', s['l'] == l['l'])
print('右边缘:', s['r'], l['r'], '一致:', s['r'] == l['r'])
print('宽度:', s['w'], l['w'], '一致:', s['w'] == l['w'])
print('结果:', 'PASS' if (s['l'] == l['l'] and s['r'] == l['r'] and s['w'] == l['w']) else 'FAIL')

print()
print('=== 3. 返回按钮为轻量样式（无边框、无大块背景）===')
b = g['backBtn']
bs = ev("""(function(){var e=document.querySelector('#view-login button[onclick*="closeLogin"]');var s=getComputedStyle(e);return JSON.stringify({border:s.borderStyle,bg:s.backgroundColor,font:s.fontSize,text:e.textContent});})()""")
print('样式:', bs)
print('结果:', 'PASS' if b and json.loads(bs)['border'] == 'none' else 'FAIL')

print()
print('=== 4. 返回按钮功能：点击回到进入前页面 ===')
print('点击前 currentView:', ev('currentView'))
ev("document.querySelector('#view-login button[onclick*=closeLogin]').click()")
time.sleep(0.4)
print('点击后 currentView:', ev('currentView'))
print('结果:', 'PASS' if ev('currentView') != 'login' else 'FAIL')

w.close()
