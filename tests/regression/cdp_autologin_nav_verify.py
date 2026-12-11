import json, time, urllib.request, websocket

TARGETS = json.load(urllib.request.urlopen('http://127.0.0.1:9222/json/list'))
t = next((x for x in TARGETS if x.get('type') == 'page'), TARGETS[0])
w = websocket.create_connection(t['webSocketDebuggerUrl'], suppress_origin=True, timeout=30)
seq = [0]
events = []

def cmd(method, params=None):
    seq[0] += 1
    mid = seq[0]
    w.send(json.dumps({'id': mid, 'method': method, 'params': params or {}}))
    while True:
        r = json.loads(w.recv())
        if r.get('id') == mid:
            return r.get('result', {})
        if r.get('method') in ('Network.requestWillBeSent', 'Page.frameNavigated'):
            events.append(r)

def ev(expr):
    r = cmd('Runtime.evaluate', {'expression': expr, 'returnByValue': True})
    return r.get('result', {}).get('value')

cmd('Page.enable'); cmd('Runtime.enable'); cmd('Network.enable')

print('========== 场景2（v354）：非云域名 openLogin 不再外跳，当前页打开登录页 ==========')
cmd('Page.navigate', {'url': 'http://127.0.0.1:8765/index.html'})
time.sleep(4)
# stub canLogin=false，并给 home 一个本地可观测的探针 URL
ev("CloudSync.canLogin = function(){ return false; }; CloudSync.home = 'http://127.0.0.1:8765/probe.html?x=1'; 'ok'")
events.clear()
ev('openLogin()')
time.sleep(3)
ev('1')  # pump 积压的 CDP 事件
navs = [e for e in events if e.get('method') == 'Network.requestWillBeSent'
        and e['params'].get('type') == 'Document'
        and ('autologin=1' in e['params']['request']['url']
             or 'probe.html' in e['params']['request']['url'])]
login_active = ev("document.getElementById('view-login').classList.contains('active')")
print('捕获到外跳导航请求数（应为 0）:', len(navs))
print('登录页 active（应为 True）:', login_active)
print('结论:', 'PASS - 非云域名点击头像不外跳、当前页打开登录页'
      if not navs and login_active is True else 'FAIL')

w.close()
