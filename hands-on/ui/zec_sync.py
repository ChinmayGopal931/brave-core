# makes the test network account private from a start block, presses Sync and watches: zec_sync.py <port> <block> <tag>
from lib3 import *
from until import until
import re
port=int(sys.argv[1]); block=sys.argv[2]; tag=sys.argv[3]
w=Page(port,match='chrome://wallet/'); w.cmd('Page.bringToFront'); w.cmd('Page.navigate',url='brave://wallet/crypto/accounts/133_7_0_0/assets')
has=lambda r: until(lambda: (w.ev(JS),w.ev('__all().some(e=>e.getBoundingClientRect().width>0&&new RegExp(%s).test(__txt(e)))'%json.dumps(r)))[1])
has('^Shield account$'); time.sleep(1.5); click(w,"__find('leo-button','^Shield account')[0]",1); has('^Advanced settings'); click(w,"__find('button','^Advanced settings')[0]",.8)
inp='__all().filter(e=>e.tagName=="INPUT"&&e.getBoundingClientRect().width>0)[0]'
click(w,inp,.3); w.type(block); time.sleep(.8); print('start block typed:',w.ev(inp+'.value')); w.shot('/work/shots/%s_form.png'%tag)
click(w,"__find('leo-button','^Shield account').slice(-1)[0]",1); has('^Sync account$'); click(w,"__find('leo-button','^Sync account')[0]",.5)
t0=time.time(); out='nothing happened'; last=None
while time.time()-t0<100:
    t=(w.ev('document.body.innerText') or '').replace('\n',' | '); j=t.find('Processing'); s=t[j:j+110] if j>0 else ''
    if s and s!=last: print('%.0fs'%(time.time()-t0),s); last=s
    if 'Failed' in t: k=t.find('Failed'); out='SYNC FAILS: '+t[k:k+40]; break
    m=re.search(r'Ranges: \| (\d+) of',t)
    if m and int(m.group(1))>=2: out='SYNC MOVES ON: '+last; break
    time.sleep(.5)
w.shot('/work/shots/%s_after.png'%tag); print(out)
