# shows the Zcash test network in the settings and creates a test network account: zec_account.py <port>
from lib3 import *
from until import until
port=int(sys.argv[1])
def leaf(re): return '__all().filter(e=>e.children.length==0&&new RegExp(%s,"i").test(__txt(e))&&e.getBoundingClientRect().width>0)[0]'%json.dumps(re)
p=Page(port,url='brave://settings/wallet/networks')
until(lambda: (p.ev(JS),p.ev('!!('+leaf('^Zcash networks$')+')'))[1]); click(p,leaf('^Zcash networks$'),.8)
eye='''(()=>{const l=__all().filter(e=>e.children.length==0&&/zcash_testnet/.test(__txt(e)))[0]; let n=l; for(let i=0;i<5&&n;i++){n=n.parentElement||n.getRootNode().host; const b=n.querySelector(".hide-network-button"); if(b) return b;} return null})()'''
if 'off' in (p.ev(eye+'.className') or ''): click(p,eye,.6)
print('eye button:',p.ev(eye+'.className'))
w=Page(port,match='chrome://wallet/'); w.cmd('Page.bringToFront'); w.cmd('Page.navigate',url='brave://wallet/crypto/accounts/add-account/create/Zcash%20Testnet')
box='__all().filter(e=>e.tagName=="INPUT"&&e.type!="checkbox"&&e.getBoundingClientRect().width>0).slice(-1)[0]'
until(lambda: (w.ev(JS),w.ev('!!('+box+')'))[1]); time.sleep(1); click(w,box,.3)
w.cmd('Input.dispatchKeyEvent',type='keyDown',key='a',code='KeyA',windowsVirtualKeyCode=65,modifiers=2); w.type('Zcash Test Network Account 1'); time.sleep(.5)
vclick(w,'^(Create|Create account|Add account)$',1.5); print('account made:','Zcash Test Network Account 1' in w.ev('document.body.innerText'))
