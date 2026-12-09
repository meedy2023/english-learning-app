# -*- coding: utf-8 -*-
"""最终验证：线上 WorkBuddy 站点真实点击发音，抓请求 URL 与响应，确认指向 GitHub Pages 线上语料。"""
import json, time, urllib.request, websocket

t = json.load(urllib.request.urlopen('http://127.0.0.1:9222/json/list'))[0]
w = websocket.create_connection(t['webSocketDebuggerUrl'], suppress_origin=True, timeout=30)
i = [0]
events = []

def cmd(m, p=None):
    i[0] += 1
    mid = i[0]
    w.send(json.dumps({'id': mid, 'method': m, 'params': p or {}}))
    while True:
        r = json.loads(w.recv())
        if r.get('id') == mid:
            return r.get('result', {})
        if r.get('method'):
            events.append(r)

def ev(e, aw=False):
    r = cmd('Runtime.evaluate', {'expression': e, 'returnByValue': True, 'awaitPromise': aw})
    if r.get('exceptionDetails'):
        return 'EXC:' + str(r['exceptionDetails'].get('exception', {}).get('description', ''))[:160]
    return r.get('result', {}).get('value')

def pump():
    w.settimeout(1)
    try:
        while True:
            r = json.loads(w.recv())
            if r.get('method'):
                events.append(r)
    except Exception:
        pass
    finally:
        w.settimeout(30)

cmd('Page.enable'); cmd('Network.enable'); cmd('Runtime.enable')
print('域名:', ev('location.hostname'), '| 视图:', ev('currentView'))
print('AUDIO_ORIGIN:', ev('AUDIO_ORIGIN'))

# 进入单词学习页（有真实单词与发音按钮）
print('\n=== 进入单词学习 ===')
ev("(function(){var els=document.querySelectorAll('[onclick]');for(var k=0;k<els.length;k++){if((els[k].textContent||'').indexOf('单词学习')>=0){els[k].click();return}}})()")
time.sleep(3)
print('视图:', ev('currentView'), '| 发音按钮数:', ev('document.querySelectorAll("[onclick*=\'speak\']").length'))
print('文本(前250):', str(ev('document.body.innerText'))[:250].replace('\n', ' | '))
pump()

# 点第一个发音按钮，抓网络
print('\n=== 点击发音按钮并抓请求 ===')
events.clear()
res = ev("(function(){var e=document.querySelector('[onclick*=\'speak\']');if(e){var o=e.getAttribute('onclick');e.click();return o}return 'no-btn'})()")
print('发音按钮 onclick:', res)
time.sleep(5)
pump()

audio_reqs = [e for e in events if e.get('method') == 'Network.requestWillBeSent'
              and '/audio/' in e.get('params', {}).get('request', {}).get('url', '')]
print('抓到 audio 请求数:', len(audio_reqs))
for e in audio_reqs[:10]:
    print('  REQ:', e['params']['request']['url'][:180])

# 响应状态
audio_resps = [e for e in events if e.get('method') == 'Network.responseReceived'
               and '/audio/' in e.get('params', {}).get('response', {}).get('url', '')]
print('抓到 audio 响应数:', len(audio_resps))
for e in audio_resps[:10]:
    r = e['params']['response']
    print('  RESP:', r.get('status'), '|', r.get('url')[:180])
w.close()
