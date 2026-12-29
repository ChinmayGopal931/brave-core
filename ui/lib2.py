import sys,time; sys.path.insert(0,'/work/ui')
from cdp import *
def nav(p,url,wait=6):
    p.cmd('Page.navigate',url=url); time.sleep(wait); p.ev(JS)
def click(p,js,wait=.8,tries=12):
    b=None
    for _ in range(tries):
        b=p.ev("(()=>{const e="+js+";return e?__box(e):null})()")
        if b and not isinstance(b,str) and b[2]>0: break
        time.sleep(.5)
    else: print('NOT FOUND',js,b); return None
    time.sleep(.35); b=p.ev("(()=>{const e="+js+";return e?__box(e):null})()"); p.click(b[0],b[1]); time.sleep(wait); return b
def vis(p): return p.ev("__dump().split('\\n').filter(l=>!/ 0x0/.test(l)).join('\\n')")
