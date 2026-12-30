# adds a network through Brave's own settings form; decimals are passed as a number to sidestep the separate, already reported decimals bug
from lib3 import *
port=int(sys.argv[1]); vals=['',sys.argv[2],sys.argv[3],'Ether','ETH','18',sys.argv[4]]
p=Page(port,url='brave://settings/wallet/networks'); from until import until
until(lambda: (p.ev(JS),p.ev("__all().filter(e=>e.tagName=='LEO-BUTTON'&&e.getBoundingClientRect().width>0&&/^Add/.test(__txt(e.getRootNode().host||e))).length"))[1],30); time.sleep(.7); p.cmd('Page.bringToFront')
def leo(re): return "__all().filter(e=>e.tagName=='LEO-BUTTON'&&e.getBoundingClientRect().width>0&&new RegExp(%s).test(__txt(e.getRootNode().host||e)))[0]"%json.dumps(re)
b=p.ev("(()=>{const e=%s;return e?__box(e):null})()"%leo('^Add')); p.click(b[0],b[1]); time.sleep(1.5)
F="__all().filter(e=>e.tagName=='CR-INPUT'&&e.getBoundingClientRect().width>0)"
for i,v in enumerate(vals):
    if not v: continue
    b=p.ev("__box(%s[%d])"%(F,i)); p.click(b[0],b[1]); time.sleep(.3); p.type(v); time.sleep(.3)
print(p.ev(F+".map(e=>(e.label||'')+' = '+(e.value||'')).join(' | ')"))
print(p.ev("(()=>{const d=__all().filter(e=>e.tagName=='ADD-WALLET-NETWORK-DIALOG')[0]; if(!d) return 'no dialog'; const b=typeof d.currencyDecimalsValue_; d.currencyDecimalsValue_=18; return 'decimals were a '+b+', now a '+typeof d.currencyDecimalsValue_})()"))
b=p.ev("(()=>{const e=%s;return e?__box(e):null})()"%leo('^Submit'))
for t in('mousePressed','mouseReleased'):
    p.i+=1; p.ws.send(json.dumps({'id':p.i,'method':'Input.dispatchMouseEvent','params':dict(type=t,x=b[0],y=b[1],button='left',clickCount=1)}))
p.ws.settimeout(4); end=time.time()+8
while time.time()<end:
    try: m=json.loads(p.ws.recv())
    except Exception: break
    if m.get('method')=='Page.javascriptDialogOpening':
        print('dialog:',m['params']['message'][:120]); p.i+=1; p.ws.send(json.dumps({'id':p.i,'method':'Page.handleJavaScriptDialog','params':{'accept':True}}))
p.ws.settimeout(30); p.shot('/work/shots/add_hand.png')
