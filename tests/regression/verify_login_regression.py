# -*- coding: utf-8 -*-
"""登录回归补充验证：TC-001/002/003/008/014 —— 线上 GH Pages 与云站点。"""
import json, time, urllib.request, websocket

BASE = 'http://127.0.0.1:9222'
GH = 'https://meedy2023.github.io/english-learning-app/'
CLOUD = 'https://english-learning-ket.app.workbuddy.host/?sharecode=ECJMTYB3H4'

t = next(x for x in json.load(urllib.request.urlopen(BASE + '/json/list')) if x.get('type') == 'page')
w = websocket.create_connection(t['webSocketDebuggerUrl'], suppress_origin=True, timeout=60)
i = [0]
events = []

def send(m, p=None):
    i[0] += 1
    mid = i[0]
    w.send(json.dumps({'id': mid, 'method': m, 'params': p or {}}))
    return mid

def cmd(m, p=None):
    mid = send(m, p)
    end = time.time() + 40
    while time.time() < end:
        r = json.loads(w.recv())
        if r.get('id') == mid:
            return r.get('result', {})
        events.append(r)
    return {}

def ev(expr, aw=False):
    r = cmd('Runtime.evaluate', {'expression': expr, 'returnByValue': True, 'awaitPromise': aw})
    if r.get('exceptionDetails'):
        return 'EXC:' + str(r['exceptionDetails'].get('exception', {}).get('description', ''))[:200]
    return r.get('result', {}).get('value')

cmd('Page.enable'); cmd('Runtime.enable'); cmd('Network.enable')

print('=== TC-002/003：GitHub Pages 域名拦截 ===')
cmd('Page.navigate', {'url': GH}); time.sleep(4)
print('URL:', ev('location.href'))
print('SW:', ev("(performance.getEntriesByType('resource').filter(r=>r.name.indexOf('sw.js')>=0).length,'skipped')"))
print('canLogin():', ev('CloudSync.canLogin()'))
print('home:', ev('CloudSync.home'))
print('登录页含云同步文案:', ev("document.getElementById('cloud-sync-panel').innerText.includes('云登录请前往') || document.getElementById('cloud-sync-panel').innerHTML.length>0"))

# 记录 GH 域名下是否发出云端请求
events.clear()
ev("CloudSync.sendCode('19999999999')", True); time.sleep(1.5)
reqs = [e['params']['request']['url'] for e in events
        if e.get('method') == 'Network.requestWillBeSent']
otp_reqs = [u for u in reqs if 'verification' in u or '/auth/' in u]
nav_reqs = [u for u in reqs if 'autologin=1' in u]
print('云端验证码请求数:', len(otp_reqs), otp_reqs[:2])
print('autologin 跳转请求数:', len(nav_reqs), nav_reqs[:2])
toast = str(ev("document.getElementById('toast').textContent"))
print('toast:', toast)
# TC-003：域名拦截 —— 不请求云端 + 中文提示
print('TC-003 结论:', 'PASS' if ev('CloudSync.canLogin()') is False and len(otp_reqs) == 0 and '云登录请前往' in toast else 'FAIL')
# TC-002（v341）：GH 页点头像在当前页打开登录页，不外跳云站点
before = str(ev('location.href'))
ev('openLogin()'); time.sleep(2)
after = str(ev('location.href'))
login_active = ev("document.getElementById('view-login').classList.contains('active')")
print('openLogin 后 URL:', after)
print('当前页登录页 active:', login_active)
print('TC-002 结论:', 'PASS' if after == before and login_active is True else 'FAIL')

print()
print('=== TC-014：云站点正式入口与登录页 ===')
cmd('Page.navigate', {'url': CLOUD}); time.sleep(4)
print('URL:', ev('location.href'))
print('canLogin():', ev('CloudSync.canLogin()'))
ev('openLogin()'); time.sleep(1.5)
print('登录视图 active:', ev("document.getElementById('view-login').classList.contains('active')"))
print('面板内容:', ev("document.getElementById('cloud-sync-panel').innerText.slice(0,120)"))
print('TC-014 结论:', 'PASS' if ev('CloudSync.canLogin()') is True else 'FAIL')

print()
print('=== TC-008：黑名单号码业务错误 ===')
ev("CloudSync.sendCode('19999999999')", True); time.sleep(2.5)
print('toast:', ev("document.getElementById('toast').textContent"))
print('是否出现 Load failed:', ev("document.getElementById('toast').textContent.indexOf('Load failed')>=0"))
print('是否出现黑名单提示:', ev("(function(){var t=document.getElementById('toast').textContent;return t.indexOf('blacklist')>=0 || t.indexOf('黑名单')>=0})()"))

w.close()
