# creates a second Ethereum account through the accounts page
from lib3 import *
port=int(sys.argv[1]); w=Page(port,match='chrome://wallet/crypto'); w.cmd('Page.bringToFront'); w.ev(JS)
nav(w,'brave://wallet/crypto/accounts/add-account/create/Ethereum',5); 
click(w,"__all().filter(e=>e.tagName=='INPUT'&&e.type!='checkbox'&&e.getBoundingClientRect().width>0).slice(-1)[0]",.4)
w.cmd('Input.dispatchKeyEvent',type='keyDown',key='a',code='KeyA',windowsVirtualKeyCode=65,modifiers=2); w.type('Account 2'); time.sleep(.6)
print([l for l in (vis(w) or '').split('\n') if 'BUTTON' in l][-4:]); vclick(w,'^(Create|Create account|Add account)$',3); print('page:',w.ev('location.href')[:110]); w.shot('/work/shots/rel_acct2.png')
