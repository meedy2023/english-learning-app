# -*- coding: utf-8 -*-
"""api-shim 改造后的功能回归：年级/模块/单词/KET/TOEFL/进度 全部接口。"""
import json, time, urllib.request, websocket
import sys
CDP_PORT = sys.argv[1] if len(sys.argv) > 1 else '9222'
BASE = 'http://127.0.0.1:' + CDP_PORT
t = next(x for x in json.load(urllib.request.urlopen(BASE + '/json/list')) if x.get('type') == 'page')
w = websocket.create_connection(t['webSocketDebuggerUrl'], suppress_origin=True, timeout=120)
i = [0]
def cmd(m, p=None):
    i[0] += 1; mid = i[0]
    w.send(json.dumps({'id': mid, 'method': m, 'params': p or {}}))
    while True:
        r = json.loads(w.recv())
        if r.get('id') == mid: return r.get('result', {})
def ev(e, aw=False):
    r = cmd('Runtime.evaluate', {'expression': e, 'returnByValue': True, 'awaitPromise': aw})
    if r.get('exceptionDetails'):
        return 'EXC:' + str(r['exceptionDetails'].get('exception',{}).get('description',''))[:200]
    return r.get('result', {}).get('value')
cmd('Page.enable'); cmd('Runtime.enable')
cmd('Page.navigate', {'url': 'http://127.0.0.1:8765/index.html?fn=' + str(int(time.time()*1000))})
for _ in range(60):
    time.sleep(0.2)
    if ev('document.readyState') == 'complete': break
time.sleep(1)

checks = [
    ('/api/grades', "fetch('/api/grades').then(r=>r.json()).then(d=>JSON.stringify(d))"),
    ('/api/modules?grade=三年级', "fetch('/api/modules?grade='+encodeURIComponent('三年级')).then(r=>r.json()).then(d=>'count='+(d.length||0))"),
    ('/api/words?grade=三年级', "fetch('/api/words?grade='+encodeURIComponent('三年级')).then(r=>r.json()).then(d=>'total='+(d.total||0))"),
    ('/api/search?q=apple', "fetch('/api/search?q=apple').then(r=>r.json()).then(d=>'total='+(d.total||0))"),
    ('progress 读写', "(async function(){await fetch('/api/progress/testuser/1?status=mastered',{method:'POST'});var d=await fetch('/api/progress/testuser').then(r=>r.json());return JSON.stringify(d).slice(0,80);})()"),
    ('年级切换 openGrade', "(function(){openGrade('三年级');return 'view='+(document.querySelector('.view.active')||{}).id;})()"),
    ('模块卡渲染', "(function(){return 'cards='+document.querySelectorAll('#module-grid .module-card').length;})()"),
]
print('=== api-shim 改造后功能回归 ===')
allok = True
for name, expr in checks:
    v = ev(expr, True)
    ok = v is not None and not str(v).startswith('EXC') and 'undefined' not in str(v)
    if name == 'progress 读写': ok = ok and 'mastered' in str(v) or '1' in str(v)
    print('  %-28s %s  %s' % (name, 'PASS' if ok else 'FAIL', str(v)[:90]))
    allok = allok and ok
print('总体:', 'PASS — 功能完整' if allok else 'FAIL — 有回归')
w.close()
