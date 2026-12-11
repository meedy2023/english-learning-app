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

cmd('Page.enable')
cmd('Runtime.enable')

def nav(url):
    cmd('Page.navigate', {'url': url})
    time.sleep(4)

print('========== 场景1：本地开发域名(localhost)点击头像正常打开登录页 ==========')
nav('http://127.0.0.1:8765/index.html')
print('origin:', ev('location.origin'))
print('canLogin:', ev('CloudSync.canLogin()'))
print('home:', ev('CloudSync.home'))
ev("openLogin()")
time.sleep(1)
print('currentView after openLogin:', ev('typeof currentView !== "undefined" ? currentView : "undef"'))
print('login view visible:', ev("document.getElementById('view-login').classList.contains('active') || getComputedStyle(document.getElementById('view-login')).display !== 'none'"))

print()
print('========== 场景2（v357）：非云域名(GitHub Pages) openLogin 不外跳，当前页开登录页 ==========')
nav('http://127.0.0.1:8765/index.html')
# openLogin 源码不应再含 autologin 外跳逻辑
src = ev('openLogin.toString()')
print('openLogin 无 autologin 跳转:', 'autologin' not in str(src))
print('openLogin 无 location.href:', 'location.href' not in str(src))
print('openLogin 含 switchView(login):', "switchView('login')" in str(src))
# 模拟非云域名，验证点击头像后当前页切到登录页且不导航
ev("""
try {
  Object.defineProperty(location, 'origin', {get:function(){return 'https://meedy2023.github.io';}, configurable:true});
} catch(e) {}
CloudSync.canLogin = function(){ return false; };
window.__navTo = null;
try {
  Object.defineProperty(location, 'href', {
    set:function(v){ window.__navTo = v; },
    get:function(){ return 'http://127.0.0.1:8765/index.html'; },
    configurable:true
  });
} catch(e) { window.__navErr = String(e); }
'ok'
""")
ev('openLogin()')
time.sleep(0.5)
print('跳转目标 __navTo（应为 None）:', ev('window.__navTo'))
print('当前页登录视图 active（应为 True）:', ev("document.getElementById('view-login').classList.contains('active')"))
print('defProp 错误:', ev('window.__navErr || "none"'))

print()
print('========== 场景3：带 ?autologin=1 打开自动进入登录页并清理参数 ==========')
nav('http://127.0.0.1:8765/index.html?autologin=1&sharecode=TEST123')
time.sleep(1)
print('URL after autologin:', ev('location.href'))
print('autologin 参数已清理:', ev('!new URLSearchParams(location.search).has("autologin")'))
print('sharecode 保留:', ev('new URLSearchParams(location.search).get("sharecode")'))
print('login view active:', ev("document.getElementById('view-login').classList.contains('active') || getComputedStyle(document.getElementById('view-login')).display !== 'none'"))

w.close()
