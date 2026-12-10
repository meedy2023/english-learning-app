# -*- coding: utf-8 -*-
"""逻辑层验证：在 api-shim 加载前挂起 toefl.json，验证 grades 仍先返回、骨架先隐藏。
方法：用 addScriptToEvaluateOnNewDocument 覆盖 fetch，对 toefl.json 返回一个永不 resolve 的 Promise。
"""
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
cmd('Page.enable'); cmd('Runtime.enable'); cmd('Network.enable')
cmd('Network.setCacheDisabled', {'cacheDisabled': True})

# 注入：让 toefl.json 永不返回（模拟极慢网络），其余正常
hang = r'''(function(){
  window.__hangToefl=true;
  var of=window.fetch?window.fetch.bind(window):null;
  window.fetch=function(u,i){
    var url=String(u&&u.url||u||'');
    if(url.indexOf('toefl.json')>=0 && url.indexOf('toefl-plan')<0){
      return new Promise(function(){}); // 永不 resolve
    }
    return of?of(u,i):Promise.reject(new Error('no fetch'));
  };
  window.__probe={};
  var t0=performance.now();
  window.__pk=setInterval(function(){
    var g=document.getElementById('grade-grid');
    if(g&&g.children.length>=6&&!window.__probe.cards)window.__probe.cards=Math.round(performance.now());
    var s=document.getElementById('app-skeleton');
    if(s&&(s.style.display==='none'||!document.body.contains(s))&&!window.__probe.skGone)window.__probe.skGone=Math.round(performance.now());
    if(window.__probe.cards&&window.__probe.skGone)clearInterval(window.__pk);
  },10);
})();'''
cmd('Page.addScriptToEvaluateOnNewDocument', {'source': hang})
cmd('Page.navigate', {'url': 'http://127.0.0.1:8765/index.html?h=' + str(int(time.time()*1000))})
# 等 4 秒（toefl 永不返回，全量数据不可能完成）
for _ in range(25):
    time.sleep(0.2)
    if ev('window.__probe && window.__probe.cards && window.__probe.skGone'): break
print('=== toefl.json 永不返回（模拟极慢大文件）===')
print('年级卡就绪 + 骨架消失:', ev('JSON.stringify(window.__probe)'))
print('年级卡数:', ev("(function(){var g=document.getElementById('grade-grid');return g?g.children.length:-1;})()"))
print('当前视图:', ev("(function(){var v=document.querySelector('.view.active');return v?v.id:'none';})()"))
print('结论:', 'PASS — 首屏不依赖 toefl 大文件，秒出年级页' if ev('!!(window.__probe && window.__probe.cards && window.__probe.skGone)') else 'FAIL — 仍被大文件拖住')
cmd('Network.setCacheDisabled', {'cacheDisabled': False})
w.close()
