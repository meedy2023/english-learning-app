# -*- coding: utf-8 -*-
"""验证线上 WorkBuddy 站点点击音频时请求指向 GitHub Pages 线上语料，而非本地 audio 目录。"""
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
print('当前域名:', ev('location.hostname'))
print('AUDIO_ORIGIN:', ev('typeof AUDIO_ORIGIN!=="undefined"?AUDIO_ORIGIN:"N/A"'))

# 用 openGrade 进入五年级学习界面
print('\n=== openGrade(五年级) ===')
print('openGrade 类型:', ev('typeof openGrade'))
ev("if(typeof openGrade==='function') openGrade('五年级');")
time.sleep(4)
print('当前视图:', ev('typeof currentView!=="undefined"?currentView:"N/A"'))
print('data-speak-word 元素数:', ev('document.querySelectorAll("[data-speak-word]").length'))
print('可见文本(前200):', str(ev('document.body.innerText'))[:200].replace('\n', ' | '))
pump()

# 逐层进入：单元 -> 单词学习页，直到出现发音元素
print('\n=== 进入单词学习页 ===')
for step in range(6):
    if ev('document.querySelectorAll("[data-speak-word]").length') > 0:
        break
    # 点第一个可能进入内容的卡片/按钮
    clicked = ev("(function(){var els=document.querySelectorAll('[onclick]');"
                 "for(var k=0;k<els.length;k++){var e=els[k];var t=(e.textContent||'');"
                 "if(t.length>1&&t.length<40&&/单元|Lesson|lesson|开始|学习|单词|→|进入|Module|M[0-9]/.test(t)){"
                 "e.click();return t.slice(0,30)}}return 'no-match'})()")
    print('  step', step, '点击:', clicked)
    time.sleep(2)
    pump()
print('data-speak-word 元素数:', ev('document.querySelectorAll("[data-speak-word]").length'))

# 触发一次发音并抓请求
print('\n=== 触发发音并抓网络请求 ===')
events.clear()
clicked = ev("(function(){var e=document.querySelector('[data-speak-word]');"
             "if(e){e.click();return e.getAttribute('data-speak-word')}return 'no-element'})()")
print('点击发音词:', clicked)
time.sleep(4)
pump()


audio_reqs = [e for e in events if e.get('method') == 'Network.requestWillBeSent'
              and '/audio/' in e.get('params', {}).get('request', {}).get('url', '')]
print('抓到 audio 请求数:', len(audio_reqs))
for e in audio_reqs[:8]:
    print('  ', e['params']['request']['url'][:170])
w.close()
