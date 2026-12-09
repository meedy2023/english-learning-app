# -*- coding: utf-8 -*-
"""记录骨架屏出现/消失时刻与 FCP 的关系"""
import json, time, urllib.request, websocket, sys

URL = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8766/index.html'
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
    r = cmd('Runtime.evaluate', {'expression': expr, 'returnByValue': True})
    return r.get('result', {}).get('value')

cmd('Page.enable'); cmd('Runtime.enable'); cmd('Network.enable')
cmd('Network.setCacheDisabled', {'cacheDisabled': True})
cmd('Page.addScriptToEvaluateOnNewDocument', {'source': '''
(function(){
  window.__skSeen = 0; window.__skGone = 0;
  var ob = new MutationObserver(function(){
    var s = document.getElementById('app-skeleton');
    if (s && !window.__skSeen) window.__skSeen = Math.round(performance.now());
    if (!s && window.__skSeen && !window.__skGone) window.__skGone = Math.round(performance.now());
  });
  ob.observe(document, {childList:true, subtree:true});
})();
'''})
cmd('Page.navigate', {'url': 'about:blank'}); time.sleep(0.4)
cmd('Page.navigate', {'url': URL}); time.sleep(3)
r = ev("""(function(){var p={};performance.getEntriesByType('paint').forEach(function(x){p[x.name]=Math.round(x.startTime)});
return {seen:window.__skSeen,gone:window.__skGone,fcp:p['first-contentful-paint'],gradeBtns:document.querySelectorAll('#grade-grid .grade-btn').length}})()""")
print(json.dumps(r))
w.close()
