from lib2 import *
def targets(port): return json.load(urllib.request.urlopen(f'http://127.0.0.1:{port}/json/list'))
def attach(port,t):
    p=Page.__new__(Page); p.port=port; p.t=t; p.ws=websocket.create_connection(t['webSocketDebuggerUrl'],timeout=30,suppress_origin=True); p.i=0
    p.cmd('Page.enable'); p.cmd('Runtime.enable'); return p
def panels(port):
    out=[]
    for t in targets(port):
        if 'wallet-panel' in t['url']:
            try: p=attach(port,t); p.ev(JS); out.append(p)
            except Exception as e: print('cannot attach',e)
    return out
def text(p,n=500): return (p.ev('document.body.innerText') or '')[:n].replace('\n',' | ')
def wait_text(p,pat,secs=25):
    import re
    for _ in range(secs*2):
        t=p.ev('document.body.innerText') or ''
        if re.search(pat,t): return True
        time.sleep(.5)
    return False
def vclick(p,re_,wait=1.5):
    return click(p,"__all().filter(e=>e.getBoundingClientRect().width>0&&new RegExp(%s).test(__txt(e))).slice(-1)[0]"%json.dumps(re_),wait)
