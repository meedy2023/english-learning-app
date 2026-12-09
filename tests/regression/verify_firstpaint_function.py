# -*- coding: utf-8 -*-
"""首屏改造后功能回归：PK 编解码 / 登录页 / 年级切换"""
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
    r = cmd('Runtime.evaluate', {'expression': expr, 'returnByValue': True, 'awaitPromise': True})
    if r.get('exceptionDetails'):
        return 'EXC:' + str(r['exceptionDetails'].get('exception', {}).get('description', ''))[:300]
    return r.get('result', {}).get('value')

cmd('Page.enable'); cmd('Runtime.enable')
cmd('Page.navigate', {'url': URL}); time.sleep(2.5)

r = ev("""(function(){
  var out = {};
  try {
    var obj={v:1,s:3,p:[{id:'w1',c:true},{id:'w2',c:false}],t:Date.now()};
    var code=pkEncode(obj); var back=pkDecode(code);
    out.pk = {len:code.length, ok: back && back.v===1 && back.s===3 && back.p[0].id==='w1'};
  } catch(e){ out.pk='ERR:'+e.message; }
  try {
    openLogin();
    out.login = {active: document.getElementById('view-login').classList.contains('active'),
                 hasPhone: !!document.getElementById('login-phone'),
                 hasCode: !!document.getElementById('login-code')};
    switchView('grade');
  } catch(e){ out.login='ERR:'+e.message; }
  try {
    openGrade('三年级');
    out.grade = {title: document.getElementById('topbar-title').textContent,
                 modules: document.querySelectorAll('#module-grid .module-card').length};
  } catch(e){ out.grade='ERR:'+e.message; }
  return out;
})()""")
print(json.dumps(r, ensure_ascii=False))
w.close()
