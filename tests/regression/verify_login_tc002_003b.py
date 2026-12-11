# -*- coding: utf-8 -*-
"""TC-002/003 b：用 URL 变化与 toast 直接判定，避免 Network 事件漏采。"""
import json, time, urllib.request, websocket

BASE = 'http://127.0.0.1:9222'
GH = 'https://meedy2023.github.io/english-learning-app/'
t = next(x for x in json.load(urllib.request.urlopen(BASE + '/json/list')) if x.get('type') == 'page')
w = websocket.create_connection(t['webSocketDebuggerUrl'], suppress_origin=True, timeout=40)
i = [0]

def cmd(m, p=None):
    i[0] += 1
    mid = i[0]
    w.send(json.dumps({'id': mid, 'method': m, 'params': p or {}}))
    end = time.time() + 30
    while time.time() < end:
        r = json.loads(w.recv())
        if r.get('id') == mid:
            return r.get('result', {})
    return {}

def ev(e):
    r = cmd('Runtime.evaluate', {'expression': e, 'returnByValue': True})
    return r.get('result', {}).get('value')

cmd('Page.enable'); cmd('Runtime.enable')
cmd('Page.navigate', {'url': GH}); time.sleep(5)
print('初始 URL:', ev('location.href'))
print('canLogin:', ev('CloudSync.canLogin()'))

# TC-002（v358）: 点头像 -> openLogin() 在当前页打开登录页，不外跳浏览器
before = ev('location.href')
ev('openLogin()'); time.sleep(2)
url_after = ev('location.href')
print('openLogin 后 URL:', url_after)
stayed = str(url_after) == str(before) and 'autologin=1' not in str(url_after)
login_active = ev("document.getElementById('view-login').classList.contains('active')")
print('当前页登录页 active:', login_active)
print('TC-002 结论:', 'PASS' if stayed and login_active is True else 'FAIL')

# 重新回 GH 测 TC-003
cmd('Page.navigate', {'url': GH}); time.sleep(5)
print('重置 URL:', ev('location.href'))
print('canLogin:', ev('CloudSync.canLogin()'))
ev("CloudSync.sendCode('19999999999')"); time.sleep(2)
toast = ev("document.getElementById('toast').textContent")
url_now = ev('location.href')
print('sendCode 后 URL:', url_now)
print('sendCode 后 toast:', toast)
print('TC-003 结论:', 'PASS' if '云登录请前往' in str(toast) and not str(url_now).startswith('https://english-learning-ket') else 'FAIL')
w.close()
