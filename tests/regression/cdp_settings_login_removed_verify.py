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

def ev(expr):
    r = cmd('Runtime.evaluate', {'expression': expr, 'returnByValue': True})
    if r.get('exceptionDetails'):
        return 'EXC:' + str(r['exceptionDetails'].get('exception', {}).get('description', ''))[:200]
    return r.get('result', {}).get('value')

cmd('Page.enable'); cmd('Runtime.enable')
cmd('Page.navigate', {'url': 'http://127.0.0.1:8765/index.html'})
time.sleep(3.5)

print('=== 设置页登录内容检查 ===')
ev('openSettings()')
time.sleep(0.5)
print('设置页 active:', ev("document.getElementById('view-settings').classList.contains('active')"))
print('设置页含「账号与云同步」文字:', ev("document.getElementById('view-settings').innerText.indexOf('账号与云同步') >= 0"))
print('设置页含「登录 / 云同步」文字:', ev("document.getElementById('view-settings').innerText.indexOf('登录 / 云同步') >= 0"))
print('设置页 openLogin 入口数:', ev("document.querySelectorAll('#view-settings [onclick*=\"openLogin\"]').length"))
print('设置页仍含「数据备份」(应为 False，TC-062):', ev("document.getElementById('view-settings').innerText.indexOf('数据备份') >= 0"))

print()
print('=== 顶栏 👤 入口仍在 ===')
print('顶栏 login-btn display:', ev("getComputedStyle(document.getElementById('login-btn')).display"))
print('顶栏 login-btn onclick:', ev("document.getElementById('login-btn').getAttribute('onclick')"))

w.close()
