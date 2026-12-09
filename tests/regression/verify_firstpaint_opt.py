# -*- coding: utf-8 -*-
"""CDP 验证首屏优化：FCP / 骨架屏隐藏 / 应用功能可用"""
import json, time, urllib.request, websocket, sys

URL = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8766/index.html'
LABEL = sys.argv[2] if len(sys.argv) > 2 else '新版'

tabs = json.load(urllib.request.urlopen('http://127.0.0.1:9222/json/list'))
t = next(x for x in tabs if x.get('type') == 'page')
w = websocket.create_connection(t['webSocketDebuggerUrl'], suppress_origin=True, timeout=40)
i = [0]

def cmd(m, p=None):
    i[0] += 1
    mid = i[0]
    w.send(json.dumps({'id': mid, 'method': m, 'params': p or {}}))
    while True:
        r = json.loads(w.recv())
        if r.get('id') == mid:
            return r.get('result', {})

def ev(expr):
    r = cmd('Runtime.evaluate', {'expression': expr, 'returnByValue': True, 'awaitPromise': True})
    if r.get('exceptionDetails'):
        return 'EXC:' + str(r['exceptionDetails'].get('exception', {}).get('description', ''))[:200]
    return r.get('result', {}).get('value')

cmd('Page.enable'); cmd('Runtime.enable'); cmd('Network.enable')
cmd('Network.setCacheDisabled', {'cacheDisabled': True})
cmd('Page.navigate', {'url': 'about:blank'}); time.sleep(0.4)
cmd('Page.navigate', {'url': URL}); time.sleep(4)

paint = ev("""(function(){var o={};performance.getEntriesByType('paint').forEach(function(p){o[p.name]=Math.round(p.startTime)});return o})()""")
nav = ev("""(function(){var n=performance.getEntriesByType('navigation')[0];return {responseEnd:Math.round(n.responseEnd),dcl:Math.round(n.domContentLoadedEventEnd),load:Math.round(n.loadEventEnd)}})()""")
state = ev("""(function(){return {
  skeleton: !!document.getElementById('app-skeleton'),
  gradeBtns: document.querySelectorAll('#grade-grid .grade-btn').length,
  fflate: typeof window.fflate,
  cloud: typeof window.CloudSync,
  apiShim: typeof window.fetch,
  bodyText: (document.body.innerText||'').slice(0,80)
}})()""")

print(LABEL, 'paint=', json.dumps(paint, ensure_ascii=False), 'nav=', json.dumps(nav))
print(LABEL, 'state=', json.dumps(state, ensure_ascii=False))
w.close()
