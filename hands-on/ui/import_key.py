# import_key.py <port> <private key> <name>: imports a public TEST key through Brave's own import screen
from lib3 import *
port=int(sys.argv[1]); w=Page(port,match='chrome://wallet/'); w.cmd('Page.bringToFront'); w.ev(JS)
nav(w,'brave://wallet/crypto/accounts/add-account/import/Ethereum',5)
click(w,"__all().filter(e=>e.tagName=='INPUT'&&e.type=='password'&&e.getBoundingClientRect().width>0)[0]",.4); w.type(sys.argv[2]); time.sleep(.6)
click(w,"__all().filter(e=>e.tagName=='INPUT'&&e.type=='text'&&e.getBoundingClientRect().width>0).slice(-1)[0]",.4); w.type(sys.argv[3]); time.sleep(.8)
w.shot('/work/shots/import.png'); vclick(w,'^(Import|Import account)$',4); print('page:',w.ev('location.href')[:140]); nav(w,'brave://wallet/crypto/accounts',4); print(text(w,700))
